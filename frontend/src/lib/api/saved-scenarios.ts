import { validSavedThresholds, restoreThresholds, type SavedThresholds } from "./saved-thresholds";
import { normalizeSavedLoad, validSavedLoad, type SavedLoadConfig } from "./load-settings";
import type { ScenarioStep } from './scenario';
export type SavedScenario = SavedLoadConfig & {id:string; name:string; profileId:string; steps:ScenarioStep[]; thresholds?:SavedThresholds};
const KEY = 'api-performance:saved-scenarios:v1';
export function safeReferences(values: Record<string,string>): Record<string,string> {
  return Object.fromEntries(Object.entries(values).filter(([,v]) => /^(?:Bearer )?\$\{[\w$.]+\}$/.test(v)));
}
export function readScenarios(): SavedScenario[] {
  try { const data = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(data) ? data.filter(x => x && validSavedLoad(normalizeSavedLoad(x)) && typeof x.id === 'string' && typeof x.name === 'string' && (x.thresholds===undefined || validSavedThresholds(x.thresholds)) && Array.isArray(x.steps) && x.steps.length && x.steps.every((s:ScenarioStep) => s && s.operation && typeof s.operation.path === 'string' && typeof s.operation.method === 'string' && s.parameters && s.bodyValues && s.uniqueFields && Array.isArray(s.extract))).map(x=>({...x,steps:x.steps.map(({assertions: _assertions,...step}:ScenarioStep)=>step),...normalizeSavedLoad(x)})) : []; } catch { return []; }
}
export function writeScenarios(items: SavedScenario[]) { if (items.some(item=>!validSavedLoad(normalizeSavedLoad(item)) || (item.thresholds!==undefined && !validSavedThresholds(item.thresholds)))) throw new Error("부하 설정 또는 성능 기준 저장값이 올바르지 않습니다."); localStorage.setItem(KEY, JSON.stringify(items.map(item => (({id,name,profileId,steps,thresholds})=>({id,name,profileId,steps:steps.map(({assertions: _assertions,...step})=>step),...normalizeSavedLoad(item),thresholds:restoreThresholds(thresholds)}))(item)))); }
