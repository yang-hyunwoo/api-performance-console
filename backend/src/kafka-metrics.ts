import type {Sample} from './monitoring/core/monitoring-types.js';
import type {GaugeSummary} from './cpu-threads.js';
const fields:Record<string,string>={"console_up": "up", "console_brokers": "brokers", "console_topics": "topics", "console_partitions": "partitions", "console_consumer_lag": "consumerLag", "console_under_replicated_partitions": "underReplicated", "console_offline_partitions": "offlinePartitions", "console_messages_total": "messages", "console_bytes_in_total": "receivedBytes", "console_bytes_out_total": "sentBytes", "console_produce_request_seconds": "produceSeconds", "console_fetch_request_seconds": "fetchSeconds", "console_uptime_seconds": "uptime"};
const gauges=new Set(["up", "brokers", "topics", "partitions", "consumerLag", "underReplicated", "offlinePartitions", "produceSeconds", "fetchSeconds", "uptime"]);
export function kafkaKey(name:string){const key=name.slice(6);return name.startsWith('kafka_')&&Object.hasOwn(fields,key)?fields[key]:undefined;}
export const isKafkaMetric=(name:string)=>kafkaKey(name)!==undefined;
export const kafkaMetricKind=(name:string)=>gauges.has(kafkaKey(name)??'')?'gauge':'counter';
export type KafkaSummary={gauges:Record<string,GaugeSummary>;counters:Record<string,number>;resets:number};
export class KafkaAccumulator {
 private row:KafkaSummary={gauges:{},counters:{},resets:0}; private previous=new Map<string,number>();private time=NaN;
 add(sample:Sample){const now=Date.parse(sample.capturedAt);if(!Number.isFinite(now)||now<=this.time)return;const values=new Map<string,number>(),duplicates=new Set<string>();for(const m of sample.metrics){const k=kafkaKey(m.name);if(!k||!Number.isFinite(m.value)||m.value<0)continue;if(values.has(k)||duplicates.has(k)){values.delete(k);duplicates.add(k);}else values.set(k,m.value);}
 if(values.get('up')===0){values.clear();values.set('up',0);}const seconds=(now-this.time)/1000;const restarted=values.has('uptime')&&this.previous.has('uptime')&&values.get('uptime')!<this.previous.get('uptime')!;if(restarted)this.row.resets++;
 const gauge=(k:string,v:number)=>{if(!Number.isFinite(v)||v<0)return;const old=this.row.gauges[k],samples=(old?.samples??0)+1;this.row.gauges[k]={latest:v,average:old?old.average+(v-old.average)/samples:v,peak:Math.max(old?.peak??v,v),samples,capturedAt:sample.capturedAt};};const delta=new Map<string,number>();for(const [k,v] of values){if(gauges.has(k)){gauge(k,v);continue;}const prev=this.previous.get(k);if(restarted||prev===undefined||!(seconds>0))continue;if(v<prev){this.row.resets++;continue;}delta.set(k,v-prev);this.row.counters[k]=(this.row.counters[k]??0)+v-prev;}
 const ratio=(key:string,a:number|undefined,b:number|undefined)=>{if(a!==undefined&&b!==undefined&&b>0)gauge(key,100*a/b);};for(const key of ["messages", "receivedBytes", "sentBytes"]){const d=delta.get(key);if(d!==undefined)gauge(key+'PerSecond',d/seconds);}this.previous=values;this.time=now;}
 snapshot(){return Object.keys(this.row.gauges).length||Object.keys(this.row.counters).length?structuredClone(this.row):undefined;}
}
