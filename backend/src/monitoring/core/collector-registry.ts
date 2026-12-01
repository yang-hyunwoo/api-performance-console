import type { MetricsCollector, MonitoringAdapter, MonitoringProvider, MonitoringTarget, Sample } from './monitoring-types.js';
import { normalizeSample } from './monitoring-types.js';
import type { MonitoringConfig } from '../../monitoring-config.js';
export type CollectorFactory = (config: MonitoringConfig, authorization?: string) => MetricsCollector;
export type AdapterFactory = () => MonitoringAdapter;
class Registry<T> {
    private entries = new Map<string,T>();
    register(id:string, factory:T): void {
        if (!/^[a-z][a-z0-9_-]{0,63}$/.test(id)) throw new Error('Invalid monitoring registry ID');
        if (this.entries.has(id)) throw new Error(`Duplicate monitoring registration: ${id}`);
        this.entries.set(id,factory);
    }
    protected resolve(id:string):T { const entry=this.entries.get(id); if (!entry) throw new Error('Unsupported monitoring registration'); return entry; }
    list():string[] { return [...this.entries.keys()]; }
}
export class CollectorRegistry extends Registry<CollectorFactory> {
    create(config:MonitoringConfig, authorization?:string):MetricsCollector { return this.resolve(config.provider)(config,authorization); }
    supports(provider:MonitoringProvider):boolean { return this.list().includes(provider); }
}
export class AdapterRegistry extends Registry<AdapterFactory> {
    create(id:string):MonitoringAdapter { const adapter=this.resolve(id)(); if(adapter.id!==id) throw new Error('Adapter identity mismatch'); return adapter; }
}
export function normalizeWithAdapter(adapter:MonitoringAdapter,sample:Sample,target:MonitoringTarget) {
    if(adapter.id!==target.adapter) throw new Error('Adapter target mismatch');
    const metrics=adapter.normalize(sample,target);
    const base=normalizeSample(sample,target);
    if(metrics.some(m=>m.targetId!==target.id||m.capturedAt!==sample.capturedAt||!m.name||!Number.isFinite(m.value))) throw new Error('Invalid adapter output');
    return {...base,metrics,status:base.status==='success'&&metrics.length===sample.metrics.length?'success' as const:'partial' as const};
}
