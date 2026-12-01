import type { MonitoringConfig } from "../lib/api/monitoring-config";
import { RUNNER_URL } from "../lib/api/runner-url";
import { create } from 'zustand';
import type { ApiOperation } from '../types/api';
const ROOT = `${RUNNER_URL}/api`;
export interface Service { id: string; name: string; baseUrl: string; openApiUrl: string; importMode: 'url' | 'json'; source: string; operations: ApiOperation[]; gatewayPrefix?: string; }
import type { RequestSettings } from '../lib/auth/request-settings';
export interface AuthProfile { id: string; name: string; settings: Pick<RequestSettings, 'csrf' | 'authMode' | 'generateRequestId'> & { autoLogin: Omit<RequestSettings['autoLogin'], 'body'>; sessionLogin: Omit<RequestSettings['sessionLogin'], 'body'> }; }
export interface Project { monitoring?: MonitoringConfig; authProfiles?: AuthProfile[]; id: string; name: string; gatewayUrl?: string; services: Service[]; }
interface Catalog { revision: number; projects: Project[]; }
interface State extends Catalog { busy: boolean; ready: boolean; error: string; reload: () => Promise<void>; change: (fn: (projects: Project[]) => Project[]) => Promise<void>; }
async function request<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await fetch(ROOT + path, init); const data = await res.json();
    if (!res.ok) throw new Error(data.message || `HTTP ${res.status}`); return data as T;
}
export function origin(value: string) { const u = new URL(value); if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password || u.pathname !== '/' || u.search || u.hash) throw new Error('Base URL은 HTTP(S) Origin이어야 합니다.'); return u.origin; }
export async function importSpec(service: Service, file?: File): Promise<Service> {
    if (service.importMode === 'json' && !file) throw new Error('JSON 파일을 다시 선택해주세요.');
    if (file && file.size > 10 * 1024 * 1024) throw new Error('JSON은 최대 10MB입니다.');
    const data = file ? await request<{operations: ApiOperation[]}>('/openapi/import', {method:'POST', headers:{'Content-Type':'application/json'},body:(await file.text()).replace(/^\uFEFF/, '')}) : await request<{operations: ApiOperation[]}>('/openapi?url=' + encodeURIComponent(service.openApiUrl));
    if (!Array.isArray(data.operations)) throw new Error('API 목록이 올바르지 않습니다.');
    return {...service, baseUrl: origin(service.baseUrl), operations:data.operations, source:file?.name ?? service.openApiUrl};
}
export const useProjectStore = create<State>((set,get) => ({ revision:0, projects:[], busy:false, ready:false, error:'',
    reload: async () => { if(get().busy) return; set({busy:true,error:''}); try {set({...await request<Catalog>('/projects'),ready:true});} catch(e){set({error:String(e)});} finally{set({busy:false});} },
    change: async fn => { if(get().busy || !get().ready) throw new Error('프로젝트 목록을 먼저 불러오세요.'); set({busy:true,error:''}); try {const {revision,projects}=get(); set(await request<Catalog>('/projects',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision,projects:fn(projects)})}));} catch(e){set({error:String(e)}); throw e;} finally{set({busy:false});} }
}));
