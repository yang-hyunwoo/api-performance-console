import type { Metric, Sample } from './monitoring-collector.js';
export function summarizeMemory(metrics: Metric[]) {
    const areas = ['heap','nonheap'] as const;
    return areas.flatMap(area => {
        const pools = new Map<string, {id:string; used?:number; max?:number; committed?:number}>();
        for (const m of metrics) {
            const kind = /^(?:jvm\.memory\.|jvm_memory_)(used|max|committed)(?:_bytes)?$/.exec(m.name)?.[1] as 'used'|'max'|'committed'|undefined;
            if (!kind || m.labels?.area !== area || !m.labels.id || !Number.isFinite(m.value)) continue;
            const p = pools.get(m.labels.id) ?? {id:m.labels.id};
            p[kind] = m.value >= 0 ? m.value : undefined; pools.set(p.id,p);
        }
        const rows = [...pools.values()]; if (!rows.length) return [];
        const sum = (k:'used'|'max'|'committed') => rows.every(p=>p[k]!==undefined) ? rows.reduce((s,p)=>s+p[k]!,0) : undefined;
        const used=sum('used'), max=sum('max'), committed=sum('committed');
        return [{area,used,max,committed,usagePercent:used!==undefined&&max!==undefined&&max>0?used/max*100:undefined,pools:rows}];
    });
}
export function memorySummary(samples: Sample[]) {
    return (['heap','nonheap'] as const).flatMap(area=>{
        const observed=samples.flatMap(s=>summarizeMemory(s.metrics).filter(m=>m.area===area));
        if(!observed.length)return [];
        const used=observed.flatMap(m=>m.used===undefined?[]:[m.used]);
        return [{...observed[observed.length-1],peakUsed:used.length?Math.max(...used):undefined}];
    });
}
