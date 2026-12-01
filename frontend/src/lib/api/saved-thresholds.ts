import type { ThresholdKey } from '../../components/api/ThresholdSettings';
export type SavedThresholds = { thresholdEnabled: boolean; thresholdActive?: Partial<Record<ThresholdKey,boolean>>; thresholdP95: number|string; thresholdAvg?: string; thresholdP99?: string; thresholdFailureRate: number|string; thresholdRps: number|string; thresholdTps: string; thresholdDropped?: string };
const keys: ThresholdKey[] = ['avg','p99','tps','p95','failure','rps','dropped'];
export function validSavedThresholds(x: SavedThresholds): boolean {
 if (typeof x.thresholdEnabled !== 'boolean') return false;
 if (x.thresholdActive !== undefined && (!x.thresholdActive || !keys.every(k=>k==='dropped' && x.thresholdActive?.[k]===undefined || typeof x.thresholdActive?.[k]==='boolean'))) return false;
 if (x.thresholdDropped !== undefined && (typeof x.thresholdDropped !== "string" || !Number.isInteger(Number(x.thresholdDropped)) || Number(x.thresholdDropped)<0 || Number(x.thresholdDropped)>1000000000)) return false;
 return [x.thresholdP95,x.thresholdFailureRate,x.thresholdRps,x.thresholdAvg??'',x.thresholdP99??'',x.thresholdTps].every(v=> (typeof v==='string'||typeof v==='number') && (v==='' || (Number.isFinite(Number(v)) && Number(v)>=0))) && [x.thresholdAvg??'',x.thresholdP99??'',x.thresholdTps].every(v=>typeof v==='string');
}
export function restoreThresholds(x?: SavedThresholds): Required<SavedThresholds> & {thresholdActive: Record<ThresholdKey,boolean>} {
 return {thresholdEnabled:x?.thresholdEnabled??false,thresholdActive:Object.fromEntries(keys.map(k=>[k,x?.thresholdActive?.[k]??(k==='dropped'?false:k==='avg'?!!x?.thresholdAvg:k==='p99'?!!x?.thresholdP99:k==='tps'?!!x?.thresholdTps:true)])) as Record<ThresholdKey,boolean>,thresholdP95:x?.thresholdP95??500,thresholdAvg:x?.thresholdAvg??'',thresholdP99:x?.thresholdP99??'',thresholdFailureRate:x?.thresholdFailureRate??1,thresholdRps:x?.thresholdRps??100,thresholdTps:x?.thresholdTps??'',thresholdDropped:x?.thresholdDropped??'0'};
}
