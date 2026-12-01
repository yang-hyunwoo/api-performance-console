import type {Sample} from './monitoring/core/monitoring-types.js';
import type {GaugeSummary} from './cpu-threads.js';
const fields:Record<string,string>={"node_memory_MemTotal_bytes": "maxBytes", "node_memory_MemAvailable_bytes": "availableBytes", "node_memory_SwapTotal_bytes": "swapMaxBytes", "node_memory_SwapFree_bytes": "swapFreeBytes", "node_load1": "load1", "node_load5": "load5", "node_load15": "load15", "node_boot_time_seconds": "boot", "node_cpu_seconds_total": "cpu", "node_disk_read_bytes_total": "readBytes", "node_disk_written_bytes_total": "writeBytes", "node_network_receive_bytes_total": "receivedBytes", "node_network_transmit_bytes_total": "sentBytes", "node_filesystem_size_bytes": "fsMaxBytes", "node_filesystem_avail_bytes": "fsAvailableBytes"};
const counters=new Set(["cpu", "readBytes", "writeBytes", "receivedBytes", "sentBytes"]);
export const isLinuxMetric=(name:string)=>Object.hasOwn(fields,name);
export const linuxMetricKind=(name:string)=>counters.has(fields[name])?'counter':'gauge';
export type LinuxSummary={gauges:Record<string,GaugeSummary>;counters:Record<string,number>;resets:number};
export class LinuxAccumulator {
 private row:LinuxSummary={gauges:{},counters:{},resets:0};private previous=new Map<string,number>();private time=NaN;private boot:number|undefined;
 add(sample:Sample){const now=Date.parse(sample.capturedAt);if(!Number.isFinite(now)||now<=this.time)return;
 const groups=new Map<string,Map<string,number>>(),bad=new Set<string>();
 const selected=sample.metrics.filter(m=>isLinuxMetric(m.name));
 
 for(const m of selected){const k=fields[m.name];if(k==='cpu'&&['guest','guest_nice'].includes(m.labels?.mode??''))continue;if(!Number.isFinite(m.value)||m.value<0)continue;const l=m.labels??{};
 const dim=JSON.stringify([l.cpu??l.core??'',l.mode??'',l.device??l.volume??l.nic??l.interface??'',l.mountpoint??'']);
 const g=groups.get(k)??new Map<string,number>();groups.set(k,g);if(g.has(dim)){bad.add(k);}else g.set(dim,m.value);}
 for(const k of bad)groups.delete(k);
 const gauge=(k:string,v:number)=>{if(!Number.isFinite(v)||v<0)return;const old=this.row.gauges[k],samples=(old?.samples??0)+1;this.row.gauges[k]={latest:v,average:old?old.average+(v-old.average)/samples:v,peak:Math.max(old?.peak??v,v),samples,capturedAt:sample.capturedAt};};
 const single=(k:string)=>{const g=groups.get(k);return g?.size===1?[...g.values()][0]:undefined;};
 const boot=single('boot'),restart=boot!==undefined&&this.boot!==undefined&&boot!==this.boot;if(restart)this.row.resets++;this.boot=boot;
 if(boot!==undefined&&now/1000>=boot)gauge('uptime',now/1000-boot);
 const next=new Map<string,number>(),seconds=(now-this.time)/1000;
 for(const [k,g] of groups){if(counters.has(k)){let sum=0,idle=0,valid=!restart&&seconds>0;const prefix=k+':';if([...this.previous.keys()].filter(x=>x.startsWith(prefix)).length!==g.size)valid=false;
 for(const [dim,v] of g){const key=prefix+dim,p=this.previous.get(key);next.set(key,v);if(p===undefined||v<p){valid=false;if(p!==undefined&&v<p)this.row.resets++;}else{sum+=v-p;if(JSON.parse(dim)[1]==='idle')idle+=v-p;}}
 if(valid){if(k==='cpu'){if(sum>0&&[...g.keys()].some(d=>JSON.parse(d)[1]==='idle'))gauge('cpuUsagePercent',100*(sum-idle)/sum);}else{gauge(k+'PerSecond',sum/seconds);this.row.counters[k]=(this.row.counters[k]??0)+sum;}}}else if(k!=='boot'&&!k.startsWith('fs')){const v=single(k);if(v!==undefined)gauge(k,v);}}
 const max=single('maxBytes'),avail=single('availableBytes'),used=single('usedBytes')??(max!==undefined&&avail!==undefined&&max>=avail?max-avail:undefined);if(used!==undefined){if(single('usedBytes')===undefined)gauge('usedBytes',used);if(max!==undefined&&max>0&&max<2**60)gauge('memoryUsagePercent',100*used/max);}
 const swap=single('swapMaxBytes'),free=single('swapFreeBytes');if(swap!==undefined&&free!==undefined&&swap>0&&free<=swap)gauge('swapUsagePercent',100*(swap-free)/swap);
 const fs=groups.get('fsMaxBytes'),fa=groups.get('fsAvailableBytes');if(fs&&fa){const ratios=[...fs].flatMap(([d,v])=>{const a=fa.get(d);return v>0&&a!==undefined&&a<=v?[100*(v-a)/v]:[];});if(ratios.length)gauge('filesystemUsagePercent',Math.max(...ratios));}
 this.previous=next;this.time=now;}
 snapshot(){return Object.keys(this.row.gauges).length||Object.keys(this.row.counters).length?structuredClone(this.row):undefined;}
}
