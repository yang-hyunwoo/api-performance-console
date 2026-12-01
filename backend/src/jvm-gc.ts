import type { Metric, Sample } from './monitoring-collector.js';
type Row={action:string;cause:string;count?:number;seconds?:number;maxSeconds?:number};
function rows(metrics:Metric[]):Map<string,Row>{
 const out=new Map<string,Row>();
 for(const m of metrics){
  const kind=m.name==='jvm.gc.pause'?({COUNT:'count',TOTAL_TIME:'seconds',MAX:'maxSeconds'} as const)[m.labels?.statistic as 'COUNT'|'TOTAL_TIME'|'MAX']:({jvm_gc_pause_seconds_count:'count',jvm_gc_pause_seconds_sum:'seconds',jvm_gc_pause_seconds_max:'maxSeconds'} as const)[m.name as 'jvm_gc_pause_seconds_count'|'jvm_gc_pause_seconds_sum'|'jvm_gc_pause_seconds_max'];
  if(!['count','seconds','maxSeconds'].includes(kind)||!Number.isFinite(m.value)||m.value<0)continue;
  const action=m.labels?.action??'',cause=m.labels?.cause??'',key=JSON.stringify([action,cause]);
  const row=out.get(key)??{action,cause}; row[kind]=m.value;out.set(key,row);
 }
 if(out.size>1)out.delete(JSON.stringify(['','']));
 return out;
}
export class GcAccumulator {
 private previous?:Map<string,Row>; private first?:number;private last?:number;private totals=new Map<string,Row>();private latest=new Map<string,Row>();private peak?:number;private intervals=0;private resets=0;
 add(sample:Sample){
  const current=rows(sample.metrics), time=Date.parse(sample.capturedAt);if(!Number.isFinite(time))return;if(!current.size){this.previous=undefined;return;}
  if(this.last!==undefined&&time<=this.last)return;
  this.first??=time;this.last=time;this.latest=current;
  for(const [key,row] of current){
   if(row.maxSeconds!==undefined)this.peak=Math.max(this.peak??0,row.maxSeconds);
   const old=this.previous?.get(key);if(!old||row.count===undefined||row.seconds===undefined||old.count===undefined||old.seconds===undefined)continue;
   if(row.count<old.count||row.seconds<old.seconds){this.resets++;continue;}
   if(!this.totals.has(key)&&this.totals.size>=256)continue;
   const total=this.totals.get(key)??{action:row.action,cause:row.cause,count:0,seconds:0};total.count!+=row.count-old.count;total.seconds!+=row.seconds-old.seconds;this.totals.set(key,total);
  }
  if(this.previous)this.intervals++;this.previous=current;
 }
 snapshot(){if(!this.latest.size)return undefined;
  const groups=[...this.totals.values()], count=groups.length?groups.reduce((s,r)=>s+r.count!,0):undefined, seconds=groups.length?groups.reduce((s,r)=>s+r.seconds!,0):undefined;
  const observedSeconds=(this.last!-this.first!)/1000;
  const cumulative=[...this.latest.values()];
  return {count,totalPauseMs:seconds===undefined?undefined:seconds*1000,averagePauseMs:count&&seconds!==undefined?seconds*1000/count:undefined,maxObservedPauseMs:this.peak===undefined?undefined:this.peak*1000,overheadPercent:seconds!==undefined&&observedSeconds>0?seconds/observedSeconds*100:undefined,observedSeconds,intervals:this.intervals,resets:this.resets,groups,cumulative};
 }
}
