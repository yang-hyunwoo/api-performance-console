import type {Sample,MonitoringTarget,Metric} from './monitoring/core/monitoring-types.js';
import type {GaugeSummary} from './cpu-threads.js';
const specs:Record<string,Record<string,[string,boolean]>>={
 kubernetes:{kube_node_info:['nodes',false],kube_pod_info:['pods',false],kube_pod_status_phase:['pendingPods',false],kube_deployment_spec_replicas:['desiredReplicas',false],kube_deployment_status_replicas_available:['availableReplicas',false],kube_pod_container_status_restarts_total:['restarts',true],kube_node_status_condition:['notReadyNodes',false]},
 nginx:{nginx_up:['up',false],nginx_connections_active:['connections',false],nginx_connections_reading:['reading',false],nginx_connections_writing:['writing',false],nginx_connections_waiting:['waiting',false],nginx_http_requests_total:['requests',true],nginx_connections_accepted:['accepted',true],nginx_connections_handled:['handled',true]},
 apache:{apache_up:['up',false],apache_workers:['workers',false],apache_accesses_total:['requests',true],apache_sent_kilobytes_total:['sentKiB',true],apache_uptime_seconds:['uptime',false]}};
export const isExtraMetric=(n:string)=>Object.values(specs).some(s=>Object.hasOwn(s,n));
export function extraKind(id:string,n:string){return specs[id]?.[n]?.[1]?'counter' as const:'gauge' as const;}
export function extraMatches(id:string,n:string){return Object.hasOwn(specs[id]??{},n);}
export class ExtraAccumulator{
 private row:{gauges:Record<string,GaugeSummary>;counters:Record<string,number>;resets:number}={gauges:Object.create(null),counters:Object.create(null),resets:0};private prev=new Map<string,Map<string,number>>();private time=NaN;
 constructor(private id:string,private target?:MonitoringTarget){}
 add(s:Sample){const now=Date.parse(s.capturedAt);if(!Number.isFinite(now)||now<=this.time)return;const groups=new Map<string,{counter:boolean;values:Map<string,number>;bad:boolean}>();
 for(const m of s.metrics){if(!Number.isFinite(m.value))continue;let key:string,counter:boolean;const l=m.labels??{};
 if(this.id==='custom'){const i=/^custom_(\d+)$/.exec(m.name);const d=i?this.target?.customMetrics?.[Number(i[1])]:undefined;if(!d)continue;key=JSON.stringify([d.name,d.labels,d.type,d.unit]);counter=d.type==='counter';}
 else{const spec=specs[this.id]?.[m.name];if(!spec||m.value<0)continue;[key,counter]=spec;if(m.name==='kube_pod_status_phase'&&l.phase!=='Pending')continue;if(m.name==='kube_node_status_condition'&&(l.condition!=='Ready'||!['false','unknown'].includes(l.status??'')))continue;if(m.name==='apache_workers'){if(!['busy','idle'].includes(l.state??''))continue;key=l.state+'Workers';}}
 if(counter&&m.value<0)continue;const dim=this.id==='custom'?'single':JSON.stringify(Object.entries(l).sort());const g=groups.get(key)??{counter,values:new Map(),bad:false};groups.set(key,g);if(g.values.has(dim))g.bad=true;else g.values.set(dim,m.value);}
 const gauge=(k:string,v:number)=>{if(!Number.isFinite(v))return;const old=this.row.gauges[k],samples=(old?.samples??0)+1;this.row.gauges[k]={latest:v,average:old?old.average+(v-old.average)/samples:v,peak:Math.max(old?.peak??v,v),samples,capturedAt:s.capturedAt};};
 const next=new Map<string,Map<string,number>>(),seconds=(now-this.time)/1000;const down=groups.get('up')?.values;if(down&&[...down.values()].includes(0)){for(const k of groups.keys())if(k!=='up')groups.delete(k);}
 for(const [k,g] of groups){if(g.bad)continue;if(!g.counter){if(this.id!=='kubernetes'&&g.values.size!==1)continue;gauge(k,[...g.values.values()].reduce((a,v)=>a+v,0));continue;}next.set(k,g.values);const p=this.prev.get(k);if(!p||p.size!==g.values.size||!(seconds>0))continue;let delta=0,valid=true;for(const [d,v] of g.values){const old=p.get(d);if(old===undefined||v<old){valid=false;if(old!==undefined)this.row.resets++;}else delta+=v-old;}if(valid){this.row.counters[k]=(this.row.counters[k]??0)+delta;gauge(k+'PerSecond',delta/seconds);}}
 this.prev=next;this.time=now;}
 snapshot(){return Object.keys(this.row.gauges).length||Object.keys(this.row.counters).length?structuredClone(this.row):undefined;}
}
