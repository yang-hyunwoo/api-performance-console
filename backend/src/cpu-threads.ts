import type { Sample } from './monitoring-collector.js';
export type GaugeSummary = { latest:number; average:number; peak:number; samples:number; capturedAt:string };
export type CpuThreadSummary = { processCpu?:GaugeSummary; systemCpu?:GaugeSummary; cores?:GaugeSummary; live?:GaugeSummary; daemon?:GaugeSummary; jvmPeak?:GaugeSummary; states:Record<string,GaugeSummary> };
const aliases:Record<string,string> = {'process.cpu.usage':'processCpu',process_cpu_usage:'processCpu','system.cpu.usage':'systemCpu',system_cpu_usage:'systemCpu','system.cpu.count':'cores',system_cpu_count:'cores','jvm.threads.live':'live',jvm_threads_live_threads:'live','jvm.threads.daemon':'daemon',jvm_threads_daemon_threads:'daemon','jvm.threads.peak':'jvmPeak',jvm_threads_peak_threads:'jvmPeak','jvm.threads.states':'state',jvm_threads_states_threads:'state'};
export class CpuThreadAccumulator {
 private gauges=new Map<string,GaugeSummary>();
 add(sample:Sample){
  const values=new Map<string,number>(); const ambiguous=new Set<string>();
  for(const m of sample.metrics){
   let key=aliases[m.name]; if(!key||!Number.isFinite(m.value)||m.value<0||(m.labels?.statistic&&m.labels.statistic!=='VALUE'))continue;
   const cpu=key==='processCpu'||key==='systemCpu';
   if(cpu?m.value>1:!Number.isSafeInteger(m.value))continue;
   if(key==='state'){const state=m.labels?.state?.toLowerCase().replaceAll('_','-');if(!state||!['new','runnable','blocked','waiting','timed-waiting','terminated'].includes(state))continue;key='state:'+state;}
   if(values.has(key)){ambiguous.add(key);continue;} values.set(key,cpu?m.value*100:m.value);
  }
  for(const [key,value] of values){if(ambiguous.has(key))continue;const old=this.gauges.get(key);const samples=(old?.samples??0)+1;this.gauges.set(key,{latest:value,average:old?old.average+(value-old.average)/samples:value,peak:Math.max(old?.peak??value,value),samples,capturedAt:sample.capturedAt});}
 }
 snapshot():CpuThreadSummary|undefined {if(!this.gauges.size)return;const out:CpuThreadSummary={states:{}};for(const [key,v] of this.gauges){if(key.startsWith('state:'))out.states[key.slice(6)]={...v};else out[key as Exclude<keyof CpuThreadSummary,'states'>]={...v};}return out;}
}
