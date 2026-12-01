import {ExtraAccumulator} from '../../extra-metrics.js';
import type {MonitoringTarget} from '../core/monitoring-types.js';
import { MemcachedAccumulator } from '../../memcached-metrics.js';
import { LinuxAccumulator } from '../../linux-metrics.js';
import { WindowsAccumulator } from '../../windows-metrics.js';
import { DockerAccumulator } from '../../docker-metrics.js';
import { RabbitmqAccumulator } from '../../rabbitmq-metrics.js';
import { KafkaAccumulator } from '../../kafka-metrics.js';
import { RedisAccumulator } from '../../redis-metrics.js';
import { MongoAccumulator } from '../../mongodb-metrics.js';
import { MssqlAccumulator } from '../../mssql-metrics.js';
import { OracleAccumulator } from '../../oracle-metrics.js';
import { MysqlAccumulator } from '../../mysql-metrics.js';
import type { Sample } from '../core/monitoring-types.js';
import { PostgresAccumulator } from '../../postgres-metrics.js';
import { TomcatAccumulator } from '../../tomcat.js';
import { HikariAccumulator } from '../../hikari-pool.js';
import { CpuThreadAccumulator } from '../../cpu-threads.js';
import { GcAccumulator } from '../../jvm-gc.js';
import { memorySummary } from '../../jvm-memory.js';
import { liveServerPoint } from '../../live-server-metrics.js';
export type AggregateSummary = { kubernetes?:ReturnType<ExtraAccumulator['snapshot']>; nginx?:ReturnType<ExtraAccumulator['snapshot']>; apache?:ReturnType<ExtraAccumulator['snapshot']>; custom?:ReturnType<ExtraAccumulator['snapshot']>;  linux?: ReturnType<LinuxAccumulator['snapshot']>; windows?: ReturnType<WindowsAccumulator['snapshot']>; docker?: ReturnType<DockerAccumulator['snapshot']>; rabbitmq?: ReturnType<RabbitmqAccumulator['snapshot']>; memcached?: ReturnType<MemcachedAccumulator['snapshot']>; kafka?: ReturnType<KafkaAccumulator['snapshot']>; redis?: ReturnType<RedisAccumulator['snapshot']>; mongodb?: ReturnType<MongoAccumulator['snapshot']>; mssql?: ReturnType<MssqlAccumulator['snapshot']>; oracle?: ReturnType<OracleAccumulator['snapshot']>; mysql?: ReturnType<MysqlAccumulator['snapshot']>; postgres?: ReturnType<PostgresAccumulator['snapshot']>; tomcat?: ReturnType<TomcatAccumulator['snapshot']>; hikari?: ReturnType<HikariAccumulator['snapshot']>; cpuThreads?: ReturnType<CpuThreadAccumulator['snapshot']>; gc?: ReturnType<GcAccumulator['snapshot']>; memory: ReturnType<typeof memorySummary> };
export interface Aggregation { add(sample:Sample):void; snapshot():AggregateSummary; livePoint(sample:Sample,started:number):ReturnType<typeof liveServerPoint> }
/** Generic retains legacy mixed JVM/Postgres behavior. Explicit adapters isolate technology. */
export function createAggregation(jvm:boolean,db:boolean,mysqlEnabled=false,oracleEnabled=false,mssqlEnabled=false,mongoEnabled=false,redisEnabled=false,kafkaEnabled=false,memcachedEnabled=false,linuxEnabled=false,windowsEnabled=false,dockerEnabled=false,rabbitmqEnabled=false,extraId?:string,target?:MonitoringTarget):Aggregation {
 const extra=extraId?new ExtraAccumulator(extraId,target):undefined;
 const memcached=memcachedEnabled?new MemcachedAccumulator():undefined;
 const linux=linuxEnabled?new LinuxAccumulator():undefined;
 const windows=windowsEnabled?new WindowsAccumulator():undefined;
 const docker=dockerEnabled?new DockerAccumulator():undefined;
 const rabbitmq=rabbitmqEnabled?new RabbitmqAccumulator():undefined;
 const kafka=kafkaEnabled?new KafkaAccumulator():undefined;
 const redis=redisEnabled?new RedisAccumulator():undefined;
 const mongo=mongoEnabled?new MongoAccumulator():undefined;
 const mssql=mssqlEnabled?new MssqlAccumulator():undefined;
 const oracle=oracleEnabled?new OracleAccumulator():undefined;
 const mysql=mysqlEnabled?new MysqlAccumulator():undefined;
 const postgres=db?new PostgresAccumulator():undefined, tomcat=jvm?new TomcatAccumulator():undefined,hikari=jvm?new HikariAccumulator():undefined,cpu=jvm?new CpuThreadAccumulator():undefined,gc=jvm?new GcAccumulator():undefined;
 const samples:Sample[]=[], peaks:Record<string,number>={};
 return {
  add(sample){extra?.add(sample);linux?.add(sample);windows?.add(sample);docker?.add(sample);rabbitmq?.add(sample);memcached?.add(sample);kafka?.add(sample);redis?.add(sample);mongo?.add(sample);mssql?.add(sample);oracle?.add(sample);mysql?.add(sample);postgres?.add(sample);tomcat?.add(sample);hikari?.add(sample);cpu?.add(sample);gc?.add(sample);if(jvm&&sample.metrics.length){for(const m of memorySummary([sample]))if(m.peakUsed!==undefined)peaks[m.area]=Math.max(peaks[m.area]??0,m.peakUsed);samples.push(sample);if(samples.length>120)samples.shift();}},
  snapshot(){return {kubernetes:extraId==='kubernetes'?extra?.snapshot():undefined,nginx:extraId==='nginx'?extra?.snapshot():undefined,apache:extraId==='apache'?extra?.snapshot():undefined,custom:extraId==='custom'?extra?.snapshot():undefined,linux:linux?.snapshot(),windows:windows?.snapshot(),docker:docker?.snapshot(),rabbitmq:rabbitmq?.snapshot(),memcached:memcached?.snapshot(),kafka:kafka?.snapshot(),redis:redis?.snapshot(),mongodb:mongo?.snapshot(),mssql:mssql?.snapshot(),oracle:oracle?.snapshot(),mysql:mysql?.snapshot(),postgres:postgres?.snapshot(),tomcat:tomcat?.snapshot(),hikari:hikari?.snapshot(),cpuThreads:cpu?.snapshot(),gc:gc?.snapshot(),memory:memorySummary(samples).map(m=>({...m,peakUsed:peaks[m.area]}))};},
  livePoint(sample,started){const point=liveServerPoint(jvm?sample:{...sample,metrics:[]},started);if(!point)return;point.failed=sample.metrics.length===0;if(!point.failed){if(extraId)for(const [key,g] of Object.entries(extra?.snapshot()?.gauges??{}))if(g.capturedAt===sample.capturedAt)point.values[JSON.stringify([extraId,'instance',key])]=g.latest;for(const [key,g] of Object.entries(docker?.snapshot()?.gauges??{}))if(g.capturedAt===sample.capturedAt)point.values[JSON.stringify(['docker','instance',key])]=g.latest;for(const [key,g] of Object.entries(windows?.snapshot()?.gauges??{}))if(g.capturedAt===sample.capturedAt)point.values[JSON.stringify(['windows','instance',key])]=g.latest;for(const [key,g] of Object.entries(linux?.snapshot()?.gauges??{}))if(g.capturedAt===sample.capturedAt)point.values[JSON.stringify(['linux','instance',key])]=g.latest;for(const [key,g] of Object.entries(rabbitmq?.snapshot()?.gauges??{}))if(g.capturedAt===sample.capturedAt)point.values[JSON.stringify(['rabbitmq','instance',key])]=g.latest;for(const [key,g] of Object.entries(kafka?.snapshot()?.gauges??{}))if(g.capturedAt===sample.capturedAt)point.values[JSON.stringify(['kafka','instance',key])]=g.latest;for(const [key,g] of Object.entries(memcached?.snapshot()?.gauges??{}))if(g.capturedAt===sample.capturedAt)point.values[JSON.stringify(['memcached','instance',key])]=g.latest;for(const [key,g] of Object.entries(redis?.snapshot()?.gauges??{}))if(g.capturedAt===sample.capturedAt)point.values[JSON.stringify(['redis','instance',key])]=g.latest;for(const [key,g] of Object.entries(mongo?.snapshot()?.gauges??{}))if(g.capturedAt===sample.capturedAt)point.values[JSON.stringify(['mongodb','instance',key])]=g.latest;for(const [key,g] of Object.entries(mssql?.snapshot()?.gauges??{}))if(g.capturedAt===sample.capturedAt)point.values[JSON.stringify(['mssql','instance',key])]=g.latest;for(const [key,g] of Object.entries(oracle?.snapshot()?.gauges??{}))if(g.capturedAt===sample.capturedAt)point.values[JSON.stringify(['oracle','instance',key])]=g.latest;for(const [key,g] of Object.entries(mysql?.snapshot()?.gauges??{}))if(g.capturedAt===sample.capturedAt)point.values[JSON.stringify(['mysql','instance',key])]=g.latest;for(const row of postgres?.snapshot()??[])for(const [key,g] of Object.entries(row.gauges))if(g.capturedAt===sample.capturedAt)point.values[JSON.stringify(['postgres',row.database,key])]=g.latest;if(gc&&sample.metrics.some(m=>m.name==='jvm.gc.pause'||m.name.startsWith('jvm_gc_pause_seconds_'))){const s=gc.snapshot();if(s?.count!==undefined)point.values.gcCount=s.count;if(s?.totalPauseMs!==undefined)point.values.gcPauseMs=s.totalPauseMs;}}return point;}
 };
}
