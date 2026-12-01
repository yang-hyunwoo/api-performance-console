/** Transport-neutral contracts. Raw metrics deliberately retain legacy shape. */
export type Metric = { name: string; value: number; labels?: Record<string,string> };
export type Sample = { capturedAt: string; metrics: Metric[] };
export type MetricType = 'gauge' | 'counter' | 'histogram' | 'summary' | 'unknown';
export type MetricUnit = 'count' | 'bytes' | 'seconds' | 'milliseconds' | 'ratio' | 'percent' | 'per_second' | 'unknown';
export type MonitoringProvider = 'actuator' | 'prometheus';
export type MonitoringAuthMode = 'none' | 'basic' | 'bearer';
export type MonitoringTarget = { customMetrics?: CustomMetric[]; rules?: BottleneckRule[]; authMode?: MonitoringAuthMode; id: string; name: string; adapter: string; provider: MonitoringProvider; enabled: boolean; url: string; intervalSeconds: number };
export type MonitoringMetric = Metric & { targetId: string; capturedAt: string; type: MetricType; unit: MetricUnit };
export type MonitoringStatus = 'success' | 'partial' | 'failed';
export type MonitoringSample = { targetId: string; capturedAt: string; status: MonitoringStatus; metrics: MonitoringMetric[] };
export interface MetricsCollector { collect(signal: AbortSignal): Promise<Metric[]> }
export interface MonitoringAdapter { readonly id: string; createAggregation(target?:MonitoringTarget): import('../adapters/aggregation.js').Aggregation; normalize(sample: Sample, target: MonitoringTarget): MonitoringMetric[] }
/** Metadata is explicit: never infer counter semantics from a metric name. */
export function normalizeSample(sample: Sample, target: MonitoringTarget, describe: (metric: Metric) => {type: MetricType; unit: MetricUnit} = () => ({type:'unknown',unit:'unknown'})): MonitoringSample {
    if (!target.id || !Number.isFinite(Date.parse(sample.capturedAt))) throw new Error('Invalid monitoring sample identity');
    const metrics: MonitoringMetric[] = [];
    for (const metric of sample.metrics) {
        if (!metric.name || !Number.isFinite(metric.value)) continue;
        const {type,unit}=describe(metric);
        metrics.push({name:metric.name,value:metric.value,labels:metric.labels ? {...metric.labels}:undefined,targetId:target.id,capturedAt:sample.capturedAt,type,unit});
    }
    return {targetId:target.id,capturedAt:sample.capturedAt,status:metrics.length===0?'partial':metrics.length===sample.metrics.length?'success':'partial',metrics};
}

export type CustomMetric = {name:string; labels:Record<string,string>; type:'gauge'|'counter'; unit:string};
export function parseCustomMetrics(raw:unknown):CustomMetric[]{
 if(!Array.isArray(raw)||raw.length<1||raw.length>16)throw new Error('Custom Metrics: 1~16개 지표를 설정하세요.');
 const seen=new Set<string>();return raw.map(x=>{if(!x||typeof x!=='object')throw new Error('잘못된 Metric');const {name,labels,type,unit}=x;
 if(typeof name!=='string'||! /^[a-zA-Z_:][\w:]{0,127}$/.test(name)||(type!=='gauge'&&type!=='counter')||typeof unit!=='string'||!['count','bytes','seconds','milliseconds','ratio','percent','unknown'].includes(unit)||!labels||typeof labels!=='object'||Array.isArray(labels)||Object.keys(labels).length>8)throw new Error('잘못된 Custom Metric 설정');
 const entries=Object.entries(labels).sort(([a],[b])=>a.localeCompare(b));if(entries.some(([k,v])=>! /^[a-zA-Z_][\w]{0,63}$/.test(k)||typeof v!=='string'||v.length>128||/[\x00-\x1f\x7f]/.test(v)))throw new Error('잘못된 Label 필터');
 const key=JSON.stringify([name,entries]);if(seen.has(key))throw new Error('중복 Custom Metric');seen.add(key);return {name,labels:Object.fromEntries(entries) as Record<string,string>,type,unit};});}

export type BottleneckRule = {id:string; metric:string; statistic:'latest'|'average'|'peak'; operator:'gt'|'gte'|'lt'|'lte'; threshold:number; severity:'warning'|'critical'; minSamples:number};
export function parseBottleneckRules(raw:unknown):BottleneckRule[]{
 if(!Array.isArray(raw)||raw.length>32)throw new Error('병목 규칙은 최대 32개입니다.');
 const ids=new Set<string>();return raw.map(r=>{if(!r||typeof r!=='object'||Array.isArray(r))throw new Error('병목 규칙 오류');
 const {id,metric,statistic,operator,threshold,severity,minSamples}=r;
 if(typeof id!=='string'||! /^[a-zA-Z0-9_-]{1,64}$/.test(id)||ids.has(id)||typeof metric!=='string'||!metric.trim()||metric.length>2048||!['latest','average','peak'].includes(statistic)||!['gt','gte','lt','lte'].includes(operator)||typeof threshold!=='number'||!Number.isFinite(threshold)||!['warning','critical'].includes(severity)||!Number.isInteger(minSamples)||minSamples<1||minSamples>3600)throw new Error('병목 규칙 오류');
 ids.add(id);return {id,metric,statistic,operator,threshold,severity,minSamples};});
}
