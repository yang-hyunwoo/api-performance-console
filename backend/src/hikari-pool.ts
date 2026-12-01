import type { Sample } from './monitoring-collector.js';
import type { GaugeSummary } from './cpu-threads.js';
const gauges=['active','idle','total','max','min','pending','usagePercent'] as const;
type Gauge=typeof gauges[number];
const timers=['acquire','usage','creation'] as const;
type Timer=typeof timers[number];
export type TimerSummary={count?:number;totalMs?:number;averageMs?:number;maxObservedMs?:number;resets:number};
export type PoolSummary={pool:string;gauges:Partial<Record<Gauge,GaugeSummary>>;timeouts?:number;timeoutResets:number;timers:Partial<Record<Timer,TimerSummary>>};
const gaugeNames:Record<string,Gauge>={active:'active',idle:'idle',connections:'total',max:'max',min:'min',pending:'pending'};
export const hikariNames=['hikaricp.connections',...['active','idle','max','min','pending','timeout','acquire','usage','creation'].map(x=>'hikaricp.connections.'+x)];
function normalize(name:string,stat?:string):string|undefined {
 if(name.startsWith('hikaricp.connections')) {const suffix=name.slice('hikaricp.connections'.length).replace(/^\./,'')||'connections';if(Object.hasOwn(gaugeNames,suffix)&&stat==='VALUE')return gaugeNames[suffix];if(suffix==='timeout'&&stat==='COUNT')return 'timeout';if(timers.includes(suffix as Timer)&&['COUNT','TOTAL_TIME','MAX'].includes(stat??''))return suffix+':'+stat;}
 const m=/^hikaricp_connections(?:_(active|idle|max|min|pending))?$/.exec(name);if(m)return gaugeNames[m[1]??'connections'];
 if(name==='hikaricp_connections_timeout_total')return 'timeout';
 const t=/^hikaricp_connections_(acquire|usage|creation)_seconds_(count|sum|max)$/.exec(name);if(t)return t[1]+':'+({count:'COUNT',sum:'TOTAL_TIME',max:'MAX'} as Record<string,string>)[t[2]];
}
type State={summary:PoolSummary;previous:Map<string,number>};
export class HikariAccumulator {
 private pools=new Map<string,State>();
 add(sample:Sample){
  const current=new Map<string,Map<string,number>>();const duplicates=new Set<string>();
  for(const m of sample.metrics){const pool=m.labels?.pool;const key=normalize(m.name,m.labels?.statistic);if(!pool||pool.length>128||!key||!Number.isFinite(m.value)||m.value<0)continue;if((gauges.includes(key as Gauge)||key==='timeout'||key.endsWith(':COUNT'))&&!Number.isSafeInteger(m.value))continue;let row=current.get(pool);if(!row){if(current.size>=32)continue;row=new Map();current.set(pool,row);}if(row.has(key))duplicates.add(JSON.stringify([pool,key]));else row.set(key,m.value);}
  for(const [pool,row] of current){for(const key of row.keys())if(duplicates.has(JSON.stringify([pool,key])))row.delete(key);if(!row.size)continue;let state=this.pools.get(pool);if(!state){if(this.pools.size>=32)continue;state={summary:{pool,gauges:{},timeoutResets:0,timers:{}},previous:new Map()};this.pools.set(pool,state);}const {summary:s,previous:p}=state;
   const active=row.get('active'),max=row.get('max');if(active!==undefined&&max!==undefined&&max>0)row.set('usagePercent',active/max*100);
   for(const key of gauges){const v=row.get(key);if(v===undefined)continue;const old=s.gauges[key],n=(old?.samples??0)+1;s.gauges[key]={latest:v,average:old?old.average+(v-old.average)/n:v,peak:Math.max(old?.peak??v,v),samples:n,capturedAt:sample.capturedAt};}
   const timeout=row.get('timeout'),prev=p.get('timeout');if(timeout!==undefined&&prev!==undefined){if(timeout<prev)s.timeoutResets++;else s.timeouts=(s.timeouts??0)+timeout-prev;}
   for(const timer of timers){const ck=timer+':COUNT',sk=timer+':TOTAL_TIME',mk=timer+':MAX';const c=row.get(ck),sum=row.get(sk),pc=p.get(ck),ps=p.get(sk),peak=row.get(mk);if(c===undefined&&sum===undefined&&peak===undefined)continue;const t=s.timers[timer]??={resets:0};if(peak!==undefined)t.maxObservedMs=Math.max(t.maxObservedMs??0,peak*1000);if(c!==undefined&&sum!==undefined&&pc!==undefined&&ps!==undefined){if(c<pc||sum<ps)t.resets++;else{t.count=(t.count??0)+c-pc;t.totalMs=(t.totalMs??0)+(sum-ps)*1000;t.averageMs=t.count>0?t.totalMs/t.count:undefined;}}}
   state.previous=new Map(row);
  }
  for(const [pool,state] of this.pools)if(!current.has(pool)||!current.get(pool)?.size)state.previous.clear();
 }
 snapshot():PoolSummary[]|undefined{return this.pools.size?Array.from(this.pools.values(),x=>structuredClone(x.summary)):undefined;}
}
