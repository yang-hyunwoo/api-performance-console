import {memcachedUnit} from '../components/common/memcached-units';
import {linuxUnit} from '../components/common/linux-units';
import {windowsUnit} from '../components/common/windows-units';
import {dockerUnit} from '../components/common/docker-units';
import {rabbitmqUnit} from '../components/common/rabbitmq-units';
import {kafkaUnit} from '../components/common/kafka-units';
import {redisUnit} from '../components/common/redis-units';
import {mongoUnit} from '../components/common/mongo-units';
import {mssqlUnit} from '../components/common/mssql-units';
import {oracleUnit} from '../components/common/oracle-units';
import {mysqlUnit} from '../components/common/mysql-units';
import type { JvmMonitoring } from '../components/common/JvmMemoryPanel';
import type { LiveServerPoint } from '../types/test-monitoring';
import { validMetric } from './history-comparison';
export type ArchivedMonitoring=JvmMonitoring & {timeline:LiveServerPoint[];attempts:number;intervalSeconds:number;timelineTruncated:boolean};
export type ArchivedTarget = ArchivedMonitoring & {targetId:string;name:string;adapter:string;provider:string};
export type ArchivedRunMonitoring = ArchivedMonitoring & {targets?:ArchivedTarget[]};
export function monitoringPairs(a?:ArchivedRunMonitoring|null,b?:ArchivedRunMonitoring|null){
 const entries=(m?:ArchivedRunMonitoring|null)=>m?.targets!==undefined?m.targets.map(t=>({key:JSON.stringify([t.targetId,t.adapter,t.provider]),label:`${t.name} (${t.targetId} / ${t.adapter} / ${t.provider})`,data:t as ArchivedMonitoring})):m?[{key:'legacy',label:'기존 단일 모니터링',data:m as ArchivedMonitoring}]:[];
 const x=new Map(entries(a).map(t=>[t.key,t])),y=new Map(entries(b).map(t=>[t.key,t]));
 return [...new Set([...x.keys(),...y.keys()])].map(key=>({key,label:y.get(key)?.label??x.get(key)!.label,a:x.get(key)?.data,b:y.get(key)?.data}));
}
type Entry={label:string;unit:string;value:number};
export function flattenMonitoring(m?:ArchivedMonitoring|null){
 const out=new Map<string,Entry>();
 const put=(parts:string[],unit:string,value:unknown)=>{if(validMetric(value)||(parts[0]==='custom'&&typeof value==='number'&&Number.isFinite(value)))out.set(JSON.stringify(parts),{label:parts.join(' / '),unit,value});};
 const gauge=(parts:string[],unit:string,g?:{average:number;peak:number})=>{put([...parts,'평균'],unit,g?.average);put([...parts,'최대 관측'],unit,g?.peak);};
 const c=m?.cpuThreads;
 gauge(['CPU','Process'],'%',c?.processCpu);gauge(['CPU','System'],'%',c?.systemCpu);
 gauge(['Thread','Live'],'개',c?.live);gauge(['Thread','Daemon'],'개',c?.daemon);
 for(const [name,g] of Object.entries(c?.states??{}))gauge(['Thread',name],'개',g);
 for(const a of m?.memory??[]){put(['Memory',a.area,'마지막'],'MiB',a.used===undefined?undefined:a.used/1048576);put(['Memory',a.area,'최대 관측'],'MiB',a.peakUsed===undefined?undefined:a.peakUsed/1048576);}
 put(['GC','발생량'],'회',m?.gc?.count);put(['GC','평균 Pause'],'ms',m?.gc?.averagePauseMs);put(['GC','누적 Pause'],'ms',m?.gc?.totalPauseMs);put(['GC','Overhead'],'%',m?.gc?.overheadPercent);
 for(const p of m?.hikari??[]){for(const [k,g] of Object.entries(p.gauges))gauge(['HikariCP',p.pool,k],k==='usagePercent'?'%':'개',g);put(['HikariCP',p.pool,'Timeout'],'회',p.timeouts);for(const [k,t] of Object.entries(p.timers))put(['HikariCP',p.pool,k,'평균'],'ms',t?.averageMs);}
 for(const p of m?.tomcat??[]){for(const [k,g] of Object.entries(p.gauges))gauge(['Tomcat',p.connector,k],k==='usagePercent'?'%':'개',g);put(['Tomcat',p.connector,'요청'],'회',p.requests);put(['Tomcat',p.connector,'오류'],'회',p.errors);put(['Tomcat',p.connector,'평균 처리 시간'],'ms',p.averageMs);}
 for(const p of m?.postgres??[]){for(const [k,g] of Object.entries(p.gauges))gauge(['PostgreSQL',p.database,k],k.endsWith('Percent')?'%':k==='tps'?'tx/s':k==='queriesPerSecond'?'query/s':k.endsWith('Seconds')?'s':k.endsWith('Ms')?'ms':'개',g);for(const [k,v] of Object.entries(p.counters))put(['PostgreSQL',p.database,k],k==='tempBytes'?'bytes':k==='queryExecSeconds'?'s':'회',v);}
 if(m?.oracle){for(const [k,g] of Object.entries(m.oracle.gauges))gauge(['Oracle',k],oracleUnit(k),g);for(const [k,v] of Object.entries(m.oracle.counters))put(['Oracle',k],oracleUnit(k),v);}
 if(m?.memcached){for(const [k,g] of Object.entries(m.memcached.gauges))gauge(['Memcached',k],memcachedUnit(k),g);for(const [k,v] of Object.entries(m.memcached.counters))put(['Memcached',k],memcachedUnit(k),v);}
 if(m?.linux){for(const [k,g] of Object.entries(m.linux.gauges))gauge(['Linux',k],linuxUnit(k),g);for(const [k,v] of Object.entries(m.linux.counters))put(['Linux',k],linuxUnit(k),v);}
 if(m?.windows){for(const [k,g] of Object.entries(m.windows.gauges))gauge(['Windows',k],windowsUnit(k),g);for(const [k,v] of Object.entries(m.windows.counters))put(['Windows',k],windowsUnit(k),v);}
 for(const kind of ['kubernetes','nginx','apache','custom'] as const){const p=m?.[kind];if(p){for(const [k,g] of Object.entries(p.gauges))gauge([kind,k],'',g);for(const [k,v] of Object.entries(p.counters))put([kind,k],'',v);}}
 if(m?.docker){for(const [k,g] of Object.entries(m.docker.gauges))gauge(['Docker',k],dockerUnit(k),g);for(const [k,v] of Object.entries(m.docker.counters))put(['Docker',k],dockerUnit(k),v);}
 if(m?.rabbitmq){for(const [k,g] of Object.entries(m.rabbitmq.gauges))gauge(['RabbitMQ',k],rabbitmqUnit(k),g);for(const [k,v] of Object.entries(m.rabbitmq.counters))put(['RabbitMQ',k],rabbitmqUnit(k),v);}
 if(m?.kafka){for(const [k,g] of Object.entries(m.kafka.gauges))gauge(['Kafka',k],kafkaUnit(k),g);for(const [k,v] of Object.entries(m.kafka.counters))put(['Kafka',k],kafkaUnit(k),v);}
 if(m?.redis){for(const [k,g] of Object.entries(m.redis.gauges))gauge(['Redis',k],redisUnit(k),g);for(const [k,v] of Object.entries(m.redis.counters))put(['Redis',k],redisUnit(k),v);}
 if(m?.mongodb){for(const [k,g] of Object.entries(m.mongodb.gauges))gauge(['MongoDB',k],mongoUnit(k),g);for(const [k,v] of Object.entries(m.mongodb.counters))put(['MongoDB',k],mongoUnit(k),v);}
 if(m?.mssql){for(const [k,g] of Object.entries(m.mssql.gauges))gauge(['Mssql',k],mssqlUnit(k),g);for(const [k,v] of Object.entries(m.mssql.counters))put(['Mssql',k],mssqlUnit(k),v);}
 if(m?.mysql){for(const [k,g] of Object.entries(m.mysql.gauges))gauge(['MySQL / MariaDB',k],mysqlUnit(k),g);for(const [k,v] of Object.entries(m.mysql.counters))put(['MySQL / MariaDB',k],mysqlUnit(k),v);}
 return out;
}
export function serverComparison(a?:ArchivedMonitoring|null,b?:ArchivedMonitoring|null){const x=flattenMonitoring(a),y=flattenMonitoring(b);return [...new Set([...x.keys(),...y.keys()])].map(key=>{const before=x.get(key),after=y.get(key),entry=before??after!;const delta=before&&after?after.value-before.value:null;const percent=delta!==null&&before&&before.value>0?delta/before.value*100:null;return {key,label:entry.label,unit:entry.unit,before:before?.value,after:after?.value,delta,percent:percent!==null&&Number.isFinite(percent)?percent:null};});}
export function timelineKeys(a:LiveServerPoint[],b:LiveServerPoint[]){return [...new Set([...a,...b].flatMap(p=>Object.keys(p.values)))].sort();}
export function comparisonSeries(points:LiveServerPoint[],key:string){return points.filter(p=>validMetric(p.time)).map(p=>({time:p.time,value:!p.failed&&(validMetric(p.values[key])||(key.startsWith('["custom",')&&Number.isFinite(p.values[key])))?p.values[key]:null})).sort((a,b)=>a.time-b.time);}
