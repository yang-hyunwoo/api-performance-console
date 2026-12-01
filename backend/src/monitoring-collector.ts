import {isExtraMetric,extraMatches} from './extra-metrics.js';
import { isMemcachedMetric } from './memcached-metrics.js';
import { isLinuxMetric } from './linux-metrics.js';
import { isWindowsMetric } from './windows-metrics.js';
import { isDockerMetric } from './docker-metrics.js';
import { isRabbitmqMetric } from './rabbitmq-metrics.js';
import { isKafkaMetric } from './kafka-metrics.js';
import { isRedisMetric } from './redis-metrics.js';
import { isMongoMetric } from './mongodb-metrics.js';
import { isMssqlMetric } from './mssql-metrics.js';
import { isOracleMetric } from './oracle-metrics.js';
import { isMysqlMetric } from './mysql-metrics.js';
import { resolveTargetAuthorization } from './monitoring/core/target-auth.js';
import type { MonitoringTarget } from './monitoring/core/monitoring-types.js';
import { CollectorRegistry, normalizeWithAdapter } from './monitoring/core/collector-registry.js';
import { isPostgresMetric } from './postgres-metrics.js';
import { liveServerPoint } from './live-server-metrics.js';
import { tomcatNames } from './tomcat.js';
import { hikariNames } from './hikari-pool.js';
import { createDefaultAdapterRegistry } from './monitoring/adapters/builtin.js';
import type { Aggregation } from './monitoring/adapters/aggregation.js';
import type { MonitoringAdapter } from './monitoring/core/monitoring-types.js';
import { parseMonitoringConfig, type MonitoringConfig } from './monitoring-config.js';
import { isAllowedTarget } from './target-policy.js';
import { readProjects } from './projects.js';
import type { Metric, Sample, MetricsCollector } from './monitoring/core/monitoring-types.js';
export type { Metric, Sample, MetricsCollector } from './monitoring/core/monitoring-types.js';
export class NoopCollector implements MetricsCollector { async collect() { return []; } }
export function parsePrometheus(body: string, target?: MonitoringTarget): Metric[] {
    const result: Metric[] = [];
    for (const line of body.split(/\r?\n/)) {
        const m = /^([a-zA-Z_:][\w:]*)(?:\{((?:[^"}\\]|"(?:[^"\\]|\\.)*")*)\})?\s+([^\s]+)(?:\s+\d+)?\s*$/.exec(line);
        if (!m) continue;
        const value = Number(m[3]); if (!Number.isFinite(value)) continue;
        const labels: Record<string,string> = Object.create(null);
        if(target?.adapter==='custom'){
            const all:Record<string,string>=Object.create(null);for(const l of (m[2]??'').matchAll(/([a-zA-Z_][\w]*)="((?:[^"\\]|\\.)*)"/g))all[l[1]]=l[2].replace(/\\([n"\\])/g,(_,c)=>c==='n'?'\n':c);
            for(const [i,d] of (target.customMetrics??[]).entries())if(d.name===m[1]&&Object.entries(d.labels).every(([k,v])=>all[k]===v))result.push({name:'custom_'+i,value});
            if(result.length>256)throw new Error('Custom Metric series limit');continue;
        }
        // Keep only operational dimensions; arbitrary labels may contain secrets.
        for (const label of (m[2] ?? '').matchAll(/([a-zA-Z_][\w]*)="((?:[^"\\]|\\.)*)"/g)) {
            if (['area','id','pool','name','state','action','cause','datname','command','status','cpu','core','mode','device','volume','nic','interface','mountpoint','namespace','pod','node','deployment','container','phase','condition','status'].includes(label[1])) labels[label[1]] = label[2].slice(0,128);
        }
        if (target && ['kubernetes','nginx','apache'].includes(target.adapter) && !extraMatches(target.adapter,m[1])) continue;
        if (isExtraMetric(m[1]) || isLinuxMetric(m[1]) || isWindowsMetric(m[1]) || isDockerMetric(m[1]) || isRabbitmqMetric(m[1]) || isMemcachedMetric(m[1]) || isKafkaMetric(m[1]) || isRedisMetric(m[1]) || isMongoMetric(m[1]) || isMssqlMetric(m[1]) || isOracleMetric(m[1]) || isMysqlMetric(m[1]) || isPostgresMetric(m[1]) || /^(jvm_|process_cpu_|system_cpu_|hikaricp_|tomcat_|process_uptime_)/.test(m[1])) result.push({name:m[1],value,labels});
        if (result.length > 256 && target && ['kubernetes','nginx','apache'].includes(target.adapter)) throw new Error('Metric series limit');
        if (result.length >= 256 && !(target && ['kubernetes','nginx','apache'].includes(target.adapter))) break;
    }
    return result;
}
async function read(url: URL, signal: AbortSignal, accept: string, authorization?: string): Promise<string> {
    if (!isAllowedTarget(url)) throw new Error('모니터링 대상 미허용');
    if (authorization && url.protocol !== 'https:' && !['localhost','127.0.0.1','[::1]'].includes(url.hostname)) throw new Error('HTTPS 필요');
    const response = await fetch(url,{signal:AbortSignal.any([signal,AbortSignal.timeout(5000)]),redirect:'manual',headers:{Accept:accept,...(authorization?{Authorization:authorization}:{})}});
    if (!response.ok) { await response.body?.cancel(); throw new Error('모니터링 HTTP 오류'); }
    const reader = response.body?.getReader(); if (!reader) throw new Error('응답 없음');
    const decoder = new TextDecoder(); let size=0, body='';
    try { while(true) { const {done,value}=await reader.read(); if(done) break; size+=value.byteLength; if(size>2*1024*1024){await reader.cancel();throw new Error('응답 제한');} body+=decoder.decode(value,{stream:true}); } return body+decoder.decode(); } finally {reader.releaseLock();}
}
export class PrometheusCollector implements MetricsCollector {
    constructor(private config: MonitoringConfig, private authorization?: string) {}
    async collect(signal: AbortSignal) { return parsePrometheus(await read(new URL(this.config.url),signal,'text/plain',this.authorization),this.config as MonitoringTarget); }
}
const names=[...hikariNames,'process.cpu.usage','system.cpu.usage','system.cpu.count','jvm.threads.live','jvm.threads.daemon','jvm.threads.peak','jvm.threads.states','jvm.gc.pause','jvm.memory.used','jvm.memory.max','jvm.memory.committed',...tomcatNames];
export class ActuatorCollector implements MetricsCollector {
    constructor(private config: MonitoringConfig, private authorization?: string) {}
    async collect(signal: AbortSignal): Promise<Metric[]> {
        const base=new URL(this.config.url); base.pathname=base.pathname.replace(/\/+$/,'')+'/metrics';
        const index=JSON.parse(await read(base,signal,'application/json',this.authorization));
        if(!Array.isArray(index.names)) throw new Error('잘못된 Metrics 응답');
        const result: Metric[]=[];
        for(const name of names.filter(n=>index.names.includes(n))) {
            if(signal.aborted) return result;
            const url=new URL(base); url.pathname+='/'+name;
            try { const data=JSON.parse(await read(url,signal,'application/json',this.authorization));
                if(name.startsWith('tomcat.')) {
                    const connectors=data.availableTags?.find((t:any)=>t.tag==='name')?.values;
                    if(Array.isArray(connectors)) for(const connector of connectors.slice(0,32)) {
                        if(typeof connector!=='string'||!connector||connector.length>128)continue;
                        const detailUrl=new URL(url);detailUrl.searchParams.append('tag','name:'+connector);
                        try {const detail=JSON.parse(await read(detailUrl,signal,'application/json',this.authorization));for(const m of detail.measurements??[])if(['VALUE','COUNT','TOTAL_TIME','MAX'].includes(m.statistic)&&typeof m.value==='number'&&Number.isFinite(m.value))result.push({name,value:m.value,labels:{name:connector,statistic:m.statistic}});}catch{if(signal.aborted)return result;}
                    }
                    continue;
                }
                if(name.startsWith('hikaricp.connections')) {
                    const pools=data.availableTags?.find((t:any)=>t.tag==='pool')?.values;
                    if(Array.isArray(pools)) for(const pool of pools.slice(0,32)) {
                        if(typeof pool!=='string'||!pool||pool.length>128)continue;
                        const detailUrl=new URL(url);detailUrl.searchParams.append('tag','pool:'+pool);
                        try {const detail=JSON.parse(await read(detailUrl,signal,'application/json',this.authorization));for(const m of detail.measurements??[])if(['VALUE','COUNT','TOTAL_TIME','MAX'].includes(m.statistic)&&typeof m.value==='number'&&Number.isFinite(m.value))result.push({name,value:m.value,labels:{pool,statistic:m.statistic}});}catch{if(signal.aborted)return result;}
                    }
                    continue;
                }
                if(name==='jvm.threads.states') {
                    const states=data.availableTags?.find((t:any)=>t.tag==='state')?.values;
                    if(Array.isArray(states)) for(const state of states.slice(0,6)) {
                        if(typeof state!=='string'||!['new','runnable','blocked','waiting','timed-waiting','terminated'].includes(state.toLowerCase().replaceAll('_','-')))continue;
                        const detailUrl=new URL(url);detailUrl.searchParams.append('tag','state:'+state);
                        try {const detail=JSON.parse(await read(detailUrl,signal,'application/json',this.authorization));const value=detail.measurements?.find((m:any)=>m.statistic==='VALUE')?.value;if(typeof value==='number'&&Number.isFinite(value))result.push({name,value,labels:{state}});} catch {if(signal.aborted)throw new Error('수집 중단');}
                    }
                }
                if(name==='jvm.gc.pause') {
                    const actions=data.availableTags?.find((t:any)=>t.tag==='action')?.values;
                    if(Array.isArray(actions)) for(const action of actions.slice(0,8)) {
                        if(typeof action!=='string'||action.length>128)continue;
                        const a=new URL(url);a.searchParams.append('tag','action:'+action);
                        const detail=JSON.parse(await read(a,signal,'application/json',this.authorization));
                        const causes=detail.availableTags?.find((t:any)=>t.tag==='cause')?.values;
                        if(Array.isArray(causes)) for(const cause of causes.slice(0,8)) {
                            if(typeof cause!=='string'||cause.length>128)continue;
                            const c=new URL(a);c.searchParams.append('tag','cause:'+cause);
                            const d=JSON.parse(await read(c,signal,'application/json',this.authorization));
                            for(const m of d.measurements??[]) if(['COUNT','TOTAL_TIME','MAX'].includes(m.statistic)&&typeof m.value==='number'&&Number.isFinite(m.value))result.push({name,value:m.value,labels:{action,cause,statistic:m.statistic}});
                        }
                    }
                }
                if(name.startsWith('jvm.memory.')) {
                    const tags = Array.isArray(data.availableTags) ? data.availableTags : [];
                    const areas = tags.find((t:any)=>t.tag==='area')?.values;
                    if(Array.isArray(areas)) for(const area of areas.filter((v:unknown)=>v==='heap'||v==='nonheap')) {
                        const areaUrl=new URL(url); areaUrl.searchParams.append('tag','area:'+area);
                        const detail=JSON.parse(await read(areaUrl,signal,'application/json',this.authorization));
                        const ids=detail.availableTags?.find((t:any)=>t.tag==='id')?.values;
                        if(Array.isArray(ids)) for(const id of ids.slice(0,32)) {
                            if(typeof id!=='string'||id.length>128)continue;
                            const poolUrl=new URL(areaUrl);poolUrl.searchParams.append('tag','id:'+id);
                            const pool=JSON.parse(await read(poolUrl,signal,'application/json',this.authorization));
                            const value=pool.measurements?.find((m:any)=>m.statistic==='VALUE')?.value;
                            if(typeof value==='number'&&Number.isFinite(value))result.push({name,value,labels:{area,id}});
                        }
                    }
                }
                if(Array.isArray(data.measurements)) for(const m of data.measurements.slice(0,16)) if(typeof m.value==='number'&&Number.isFinite(m.value)&&typeof m.statistic==='string'&&/^[A-Z_]{1,32}$/.test(m.statistic)) result.push({name,value:m.value,labels:{statistic:m.statistic}});
            } catch { if(signal.aborted) return result; }
        }
        return result;
    }
}
export function createDefaultCollectorRegistry(): CollectorRegistry {
    const registry = new CollectorRegistry();
    registry.register('actuator', (config, auth) => new ActuatorCollector(config, auth));
    registry.register('prometheus', (config, auth) => new PrometheusCollector(config, auth));
    return registry;
}
const adapterRegistry = createDefaultAdapterRegistry();
const collectorRegistry = createDefaultCollectorRegistry();
export function createCollector(config: MonitoringConfig, authorization?: string): MetricsCollector {
    return !config.enabled ? new NoopCollector() : collectorRegistry.create(config, authorization);
}
// Secrets are supplied by the runner process environment, never project JSON or request history.
export function projectMonitoring(projectId: unknown): MonitoringManager | undefined {
    if(typeof projectId!=='string'||! /^[a-f0-9-]{36}$/i.test(projectId)) return;
    const project=readProjects().projects.find(p=>!!p&&typeof p==='object'&&(p as {id?:unknown}).id===projectId) as {monitoring?:unknown}|undefined;
    const config=parseMonitoringConfig(project?.monitoring); return createProjectMonitoring(projectId,config);
}
export function createProjectMonitoring(projectId:string, config:MonitoringConfig): MonitoringManager | undefined {
    if(config.targets !== undefined) {
        const entries=config.targets.filter(t=>t.enabled).map(target=>{
            let collector:MetricsCollector;
            try { collector=createCollector(target,resolveTargetAuthorization(projectId,target)); }
            catch { collector={async collect(){throw new Error("모니터링 인증 또는 설정 오류");}}; }
            return {target,service:new MonitoringService(collector,target.intervalSeconds*1000,target)};
        });
        return entries.length ? new MonitoringManager(entries) : undefined;
    }
    if(!config.enabled) return;
    const key='MONITORING_AUTH_'+projectId.replaceAll('-','_').toUpperCase();
    const auth=process.env[key];
    const collector = auth && !/^(?:Basic [A-Za-z0-9+/=]+|Bearer [A-Za-z0-9._~+/=-]+)$/.test(auth) ? {async collect(){throw new Error('모니터링 인증 설정 오류');}} : createCollector(config,auth);
    return new MonitoringManager([],new MonitoringService(collector,config.intervalSeconds*1000));
}
export class MonitoringService {
    private latestAttempt?: Sample;
    private timeline: NonNullable<ReturnType<typeof liveServerPoint>>[] = [];
    private attempts=0;
    private loadStart=0;
    private recordPoint(){
        this.attempts++;
        const point=this.livePoint(this.loadStart);
        if(point){this.timeline.push(point);if(this.timeline.length>3600)this.timeline.shift();}
    }
    livePoint(started:number){return this.latestAttempt && this.aggregation.livePoint(this.latestAttempt,started);}
    private controller=new AbortController(); private timer?: ReturnType<typeof setTimeout>; private started=false;
    private samples: Sample[]=[]; private failures=0;
    private adapter: MonitoringAdapter; private aggregation: Aggregation;
    constructor(private collector: MetricsCollector,private intervalMs: number,private target:MonitoringTarget={id:'legacy',name:'Legacy',adapter:'generic',provider:'prometheus',enabled:true,url:'',intervalSeconds:intervalMs/1000}) {
        this.adapter=adapterRegistry.create(target.adapter);this.aggregation=this.adapter.createAggregation(target);
    }
    start(loadStart=Date.now()){ if(this.started||this.controller.signal.aborted)return; this.loadStart=loadStart; this.started=true; void this.tick(); }
    private accept(sample:Sample){this.aggregation.add(sample);this.latestAttempt=sample;if(sample.metrics.length){this.samples.push(sample);if(this.samples.length>120)this.samples.shift();}else this.failures++;}
    private async tick(){
        try {const signal=AbortSignal.any([this.controller.signal,AbortSignal.timeout(Math.min(this.intervalMs,15000))]);const metrics=await this.collector.collect(signal);if(signal.aborted)throw new Error('수집 중단');if(!this.controller.signal.aborted){const sample={capturedAt:new Date().toISOString(),metrics};const normalized=normalizeWithAdapter(this.adapter,sample,this.target);this.accept({capturedAt:normalized.capturedAt,metrics:normalized.metrics.map(({name,value,labels})=>({name,value,labels}))});}}
        catch {if(!this.controller.signal.aborted)this.accept({capturedAt:new Date().toISOString(),metrics:[]});}
        finally {if(!this.controller.signal.aborted){this.recordPoint();this.timer=setTimeout(()=>void this.tick(),this.intervalMs);this.timer.unref?.();}}
    }
    stop(){this.controller.abort();clearTimeout(this.timer);}
    snapshot(){return {...this.aggregation.snapshot(),timeline:this.timeline.slice(),attempts:this.attempts,intervalSeconds:this.intervalMs/1000,timelineTruncated:this.attempts>this.timeline.length,samples:this.samples.slice(),failures:this.failures};}
}

/** Each target owns its timer, abort controller and accumulators. Never merge raw metrics. */
export class MonitoringManager {
    constructor(private entries: {target:MonitoringTarget;service:MonitoringService}[],private legacy?:MonitoringService) {}
    start(started=Date.now()){this.legacy?.start(started);for(const {service} of this.entries)service.start(started);}
    stop(){this.legacy?.stop();for(const {service} of this.entries)service.stop();}
    livePoint(started:number){return this.legacy?.livePoint(started);}
    liveTargets(started:number){return this.entries.map(({target,service})=>({targetId:target.id,name:target.name,adapter:target.adapter,point:service.livePoint(started)}));}
    snapshot(){
        const targets=this.entries.map(({target,service})=>{const {samples,...summary}=service.snapshot();return {targetId:target.id,name:target.name,adapter:target.adapter,provider:target.provider,rules:structuredClone(target.rules),...summary};});
        const legacy=this.legacy?.snapshot();
        return {...(legacy??{kubernetes:undefined,nginx:undefined,apache:undefined,custom:undefined,linux:undefined,windows:undefined,docker:undefined,rabbitmq:undefined,memcached:undefined,kafka:undefined,redis:undefined,mongodb:undefined,mssql:undefined,oracle:undefined,mysql:undefined,postgres:undefined,tomcat:undefined,hikari:undefined,cpuThreads:undefined,gc:undefined,memory:[],samples:[],timeline:[],attempts:0,intervalSeconds:0,timelineTruncated:false,failures:targets.reduce((n,t)=>n+t.failures,0)}),...(this.legacy?{}:{targets})};
    }
}
