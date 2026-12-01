import type { LiveServerPoint, LiveServerTarget } from '../../types/test-monitoring';
export type TargetHistory = Omit<LiveServerTarget,'point'> & {history:LiveServerPoint[]};
export const TARGET_HISTORY_LIMIT=3600;
export function mergeTargetHistory(previous:TargetHistory[], targets:LiveServerTarget[]):TargetHistory[]{
    const old=new Map(previous.map(t=>[t.targetId,t]));
    const seen=new Set<string>();
    return targets.slice(0,32).flatMap(t=>{
        if(!t || typeof t.targetId!=='string'||seen.has(t.targetId))return [];
        seen.add(t.targetId);
        const history=old.get(t.targetId)?.history??[];
        const p=t.point;
        const valid=p&&Number.isFinite(p.time)&&p.time>=0&&typeof p.failed==='boolean'&&p.values&&typeof p.values==='object'&&!Array.isArray(p.values);
        const next=valid&&(!history.length||p.time>history[history.length-1].time)?[...history,{time:p.time,failed:p.failed,values:p.failed?{}:Object.fromEntries(Object.entries(p.values).filter(([,v])=>Number.isFinite(v)))}].slice(-TARGET_HISTORY_LIMIT):history;
        return [{targetId:t.targetId,name:t.name,adapter:t.adapter,history:next}];
    });
}
