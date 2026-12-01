import { normalizeSavedLoad, validSavedLoad, type LoadMode } from "./load-settings";
import { validSavedThresholds, restoreThresholds, type SavedThresholds } from "./saved-thresholds";
import type { TargetMode } from './request-target';
export type SavedSingleTest = SavedThresholds & { id:string; name:string; projectId:string; serviceId:string; method:string; path:string; targetMode:TargetMode; profileId:string; vus:number; duration:string; loadMode:LoadMode; arrivalStartRate?:number; arrivalRate?:number; maxVus?:number; rampUpDuration:string; holdDuration:string; rampDownDuration:string; sleepSeconds:number; uniqueFields:string[] };
const KEY = 'api-performance:saved-single-tests:v1';
export function validSingleTest(value: unknown): value is SavedSingleTest {
 if (!value || typeof value !== 'object') return false;
 const x = value as SavedSingleTest;
 return validSavedThresholds(x) && [x.id,x.name,x.projectId,x.serviceId,x.method,x.path,x.profileId,x.thresholdTps].every(v=>typeof v==='string') && !!x.id && !!x.name.trim() && !!x.projectId && !!x.serviceId && ['GET','POST','PUT','PATCH','DELETE'].includes(x.method) && x.path.startsWith('/') && ['direct','gateway'].includes(x.targetMode) && validSavedLoad(normalizeSavedLoad(x)) && typeof x.thresholdEnabled==='boolean' && Array.isArray(x.uniqueFields) && x.uniqueFields.every(v=>typeof v==='string');
}
// Explicit allowlist: never serialize request values or authentication settings.
function clean(x: SavedSingleTest): SavedSingleTest {
 const {id,name,projectId,serviceId,method,path,targetMode,profileId,vus,duration,loadMode,rampUpDuration,holdDuration,rampDownDuration,sleepSeconds,uniqueFields}= {...x,...normalizeSavedLoad(x)};
 return {id,name,projectId,serviceId,method,path,targetMode,profileId,vus,duration,loadMode,rampUpDuration,holdDuration,rampDownDuration,sleepSeconds,...((loadMode === "arrival" || loadMode === "ramping-arrival") ? {arrivalRate:x.arrivalRate,maxVus:x.maxVus}:{}),...(loadMode === "ramping-arrival" ? {arrivalStartRate:x.arrivalStartRate}:{}),...restoreThresholds(x),uniqueFields};
}
export function readSingleTests(): SavedSingleTest[] { try { const x=JSON.parse(localStorage.getItem(KEY)??'[]'); return Array.isArray(x)?x.filter(validSingleTest).map(clean):[]; } catch { return []; } }
export function writeSingleTests(items: SavedSingleTest[]) { if (!items.every(validSingleTest)) throw new Error('저장할 테스트 설정이 올바르지 않습니다.'); localStorage.setItem(KEY,JSON.stringify(items.map(clean))); }
