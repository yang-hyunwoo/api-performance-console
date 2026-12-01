import {extraKind,extraMatches} from '../../extra-metrics.js';
import { isMemcachedMetric, memcachedMetricKind } from '../../memcached-metrics.js';
import { isLinuxMetric, linuxMetricKind } from '../../linux-metrics.js';
import { isWindowsMetric, windowsMetricKind } from '../../windows-metrics.js';
import { isDockerMetric, dockerMetricKind } from '../../docker-metrics.js';
import { isRabbitmqMetric, rabbitmqMetricKind } from '../../rabbitmq-metrics.js';
import { isKafkaMetric, kafkaMetricKind } from '../../kafka-metrics.js';
import { isRedisMetric, redisMetricKind } from '../../redis-metrics.js';
import { isMongoMetric, mongoMetricKind } from '../../mongodb-metrics.js';
import { isMssqlMetric, mssqlMetricKind } from '../../mssql-metrics.js';
import { isOracleMetric, oracleMetricKind } from '../../oracle-metrics.js';
import { isMysqlMetric, mysqlMetricKind } from '../../mysql-metrics.js';
import { createAggregation } from './aggregation.js';
import { AdapterRegistry } from '../core/collector-registry.js';
import { normalizeSample, type Metric, type MetricType, type MetricUnit, type MonitoringAdapter } from '../core/monitoring-types.js';
import { isPostgresMetric, postgresMetricKind } from '../../postgres-metrics.js';
type Description={type:MetricType;unit:MetricUnit};
const unknown:Description={type:'unknown',unit:'unknown'};
const gauge=(unit:MetricUnit):Description=>({type:'gauge',unit});
const counter=(unit:MetricUnit):Description=>({type:'counter',unit});
function postgres(m:Metric):Description {
    if(!isPostgresMetric(m.name)) return unknown;
    const unit=m.name==='pg_stat_database_temp_bytes'?'bytes':/duration|seconds/.test(m.name)?'seconds':'count';
    return postgresMetricKind(m.name)==='gauge'?gauge(unit):counter(unit);
}
function jvm(m:Metric):Description {
    if (/^(process|system)[._]cpu[._]usage$/.test(m.name)) return gauge('ratio');
    if (/^jvm(?:\.memory\.(?:used|max|committed)|_memory_(?:used|max|committed)_bytes)$/.test(m.name)) return gauge('bytes');
    if (/^(?:system[._]cpu[._]count|jvm\.threads\.(?:live|daemon|peak|states)|jvm_threads_(?:live|daemon|peak|states)_threads)$/.test(m.name)) return gauge('count');
    if(m.name==='jvm.gc.pause') { if(m.labels?.statistic==='COUNT')return counter('count'); if(m.labels?.statistic==='TOTAL_TIME')return counter('seconds'); if(m.labels?.statistic==='MAX')return gauge('seconds'); }
    if(m.name==='jvm_gc_pause_seconds_count')return counter('count');
    if(m.name==='jvm_gc_pause_seconds_sum')return counter('seconds');
    if(m.name==='jvm_gc_pause_seconds_max')return gauge('seconds');
    return unknown;
}
function adapter(id:string,describe:(m:Metric)=>Description):MonitoringAdapter {return {id,createAggregation:()=>createAggregation(id==='generic'||id==='jvm',id==='generic'||id==='postgres',id==='mysql',id==='oracle',id==='mssql',id==='mongodb',id==='redis',id==='kafka',id==='memcached',id==='linux',id==='windows',id==='docker',id==='rabbitmq'),normalize:(sample,target)=>normalizeSample(id==='linux'?{...sample,metrics:sample.metrics.filter(m=>isLinuxMetric(m.name))}:id==='windows'?{...sample,metrics:sample.metrics.filter(m=>isWindowsMetric(m.name))}:id==='docker'?{...sample,metrics:sample.metrics.filter(m=>isDockerMetric(m.name))}:id==='rabbitmq'?{...sample,metrics:sample.metrics.filter(m=>isRabbitmqMetric(m.name))}:id==='memcached'?{...sample,metrics:sample.metrics.filter(m=>isMemcachedMetric(m.name))}:id==='kafka'?{...sample,metrics:sample.metrics.filter(m=>isKafkaMetric(m.name))}:id==='redis'?{...sample,metrics:sample.metrics.filter(m=>isRedisMetric(m.name))}:id==='mongodb'?{...sample,metrics:sample.metrics.filter(m=>isMongoMetric(m.name))}:id==='mysql'?{...sample,metrics:sample.metrics.filter(m=>isMysqlMetric(m.name))}:id==='oracle'?{...sample,metrics:sample.metrics.filter(m=>isOracleMetric(m.name))}:id==='mssql'?{...sample,metrics:sample.metrics.filter(m=>isMssqlMetric(m.name))}:sample,target,describe).metrics};}
export function createDefaultAdapterRegistry():AdapterRegistry {
    const registry=new AdapterRegistry();
    registry.register('generic',()=>adapter('generic',()=>unknown));
    registry.register('jvm',()=>adapter('jvm',jvm));
    registry.register('postgres',()=>adapter('postgres',postgres));
    registry.register('mysql',()=>adapter('mysql',m=>({type:mysqlMetricKind(m.name),unit:m.name.includes('bytes_')?'bytes':m.name.endsWith('lock_time')?'milliseconds':m.name.endsWith('uptime')?'seconds':'count'})));
    registry.register('oracle',()=>adapter('oracle',m=>({type:oracleMetricKind(m.name),unit:m.name.includes('_bytes')?'bytes':m.name.includes('_seconds')?'seconds':'count'})));
    registry.register('mssql',()=>adapter('mssql',m=>({type:mssqlMetricKind(m.name),unit:m.name.endsWith('_ratio')?'percent':m.name.includes('_bytes')?'bytes':m.name.includes('_seconds')?'seconds':'count'})));
    registry.register('mongodb',()=>adapter('mongodb',m=>({type:mongoMetricKind(m.name),unit:m.name.includes('_bytes')?'bytes':m.name.includes('_seconds')?'seconds':'count'})));
    registry.register('redis',()=>adapter('redis',m=>({type:redisMetricKind(m.name),unit:m.name.includes('_bytes')?'bytes':m.name.includes('seconds')?'seconds':m.name.endsWith('_ratio')?'ratio':'count'})));
    registry.register('memcached',()=>adapter('memcached',m=>({type:memcachedMetricKind(m.name),unit:m.name.includes('bytes')?'bytes':m.name.includes('seconds')?'seconds':'count'})));
    registry.register('kafka',()=>adapter('kafka',m=>({type:kafkaMetricKind(m.name),unit:m.name.includes('bytes')?'bytes':m.name.includes('seconds')?'seconds':'count'})));
    registry.register('rabbitmq',()=>adapter('rabbitmq',m=>({type:rabbitmqMetricKind(m.name),unit:m.name.includes('bytes')||m.name.endsWith('_res_limit')?'bytes':'count'})));
    registry.register('linux',()=>adapter('linux',m=>({type:linuxMetricKind(m.name),unit:m.name.includes('bytes')?'bytes':m.name.includes('seconds')||m.name.includes('time')?'seconds':'count'})));
    registry.register('windows',()=>adapter('windows',m=>({type:windowsMetricKind(m.name),unit:m.name.includes('bytes')?'bytes':m.name.includes('seconds')||m.name.includes('time')?'seconds':'count'})));
    registry.register('docker',()=>adapter('docker',m=>({type:dockerMetricKind(m.name),unit:m.name.includes('bytes')?'bytes':m.name.includes('seconds')||m.name.includes('time')?'seconds':'count'})));
    for(const id of ['kubernetes','nginx','apache','custom'])registry.register(id,()=>({id,createAggregation:target=>createAggregation(false,false,false,false,false,false,false,false,false,false,false,false,false,id,target),normalize:(sample,target)=>normalizeSample({...sample,metrics:sample.metrics.filter(m=>id==='custom'?/^custom_\d+$/.test(m.name):extraMatches(id,m.name))},target,m=>({type:id==='custom'?(target.customMetrics?.[Number(m.name.slice(7))]?.type??'unknown'):extraKind(id,m.name),unit:'unknown'})).metrics}));
    return registry;
}
