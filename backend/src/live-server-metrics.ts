import type { Sample } from './monitoring-collector.js';
import { summarizeMemory } from './jvm-memory.js';
export type LiveServerPoint = { time: number; values: Record<string, number>; failed: boolean };
export function liveServerPoint(sample: Sample, started: number): LiveServerPoint | undefined {
    const time = (Date.parse(sample.capturedAt)-started)/1000;
    if (!Number.isFinite(time) || time<0) return;
    const values: Record<string,number> = Object.create(null);
    const put=(key:string,value:number|undefined)=>{if(value!==undefined&&Number.isFinite(value)&&value>=0) values[key]=value;};
    for(const m of summarizeMemory(sample.metrics)) put(m.area+'MiB',m.used===undefined?undefined:m.used/1048576);
    const seen=new Set<string>();
    for(const m of sample.metrics){
        const n=m.name.replaceAll('.','_'); let key:string|undefined; let value=m.value;
        if(n==='process_cpu_usage'||n==='system_cpu_usage'){if(value>1)continue;key=n;value*=100;}
        else if(/^jvm_threads_(live|daemon|peak)(?:_threads)?$/.test(n)) key=n.replace(/_threads$/,'');
        else if(/^jvm_threads_states(?:_threads)?$/.test(n)&&m.labels?.state?.toLowerCase()==='blocked')key='blocked';
        else if(/^hikaricp_connections_(active|idle|pending|max)$/.test(n)&&m.labels?.pool)key=JSON.stringify(['pool',m.labels.pool,n.split('_').pop()]);
        else if(/^tomcat_threads_(busy|current|config_max)$/.test(n)&&m.labels?.name)key=JSON.stringify(['tomcat',m.labels.name,n.replace('tomcat_threads_','')]);
        if(!key)continue;
        if(seen.has(key)){delete values[key];continue;}seen.add(key);put(key,value);
    }
    for(const m of sample.metrics){if(m.name==='jvm_gc_pause_seconds_max'||(m.name==='jvm.gc.pause'&&m.labels?.statistic==='MAX')){if(Number.isFinite(m.value)&&m.value>=0)values.gcMaxMs=Math.max(values.gcMaxMs??0,m.value*1000);}}
    return {time,values,failed:sample.metrics.length===0};
}
