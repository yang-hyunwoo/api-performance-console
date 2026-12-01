import { parseMonitoringConfig } from './monitoring-config.js';
import { isAllowedTarget } from './target-policy.js';

export async function testMonitoringConnection(raw: unknown, credentials: unknown) {
    const config = parseMonitoringConfig(raw);
    if (!config.enabled) throw new Error('모니터링을 활성화해주세요.');
    const url = new URL(config.url);
    if (!isAllowedTarget(url)) throw new Error('허용 서버에 모니터링 Origin을 등록해주세요.');
    if (config.provider === 'actuator') url.pathname = url.pathname.replace(/\/+$/, '') + '/metrics';
    const auth = credentials as Record<string, unknown> | undefined;
    const mode = auth?.mode ?? 'none';
    const headers: Record<string,string> = { Accept: config.provider === 'actuator' ? 'application/json' : 'text/plain, application/openmetrics-text' };
    const valid = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 4096 && !/[\x00-\x1f\x7f]/.test(v);
    if (mode === 'basic' && valid(auth?.username) && !auth.username.includes(':') && valid(auth?.password)) headers.Authorization = 'Basic ' + Buffer.from(`${auth.username}:${auth.password}`).toString('base64');
    else if (mode === 'bearer' && valid(auth?.token) && /^[A-Za-z0-9._~+/=-]+$/.test(auth.token)) headers.Authorization = 'Bearer ' + auth.token;
    else if (mode !== 'none') throw new Error('인증 정보를 확인해주세요.');
    if (headers.Authorization && url.protocol !== 'https:' && !['localhost','127.0.0.1','[::1]'].includes(url.hostname)) throw new Error('원격 서버 인증은 HTTPS가 필요합니다.');
    const started = Date.now();
    const signal = AbortSignal.timeout(5000);
    try {
        const response = await fetch(url, { headers, redirect: 'manual', signal });
        if (!response.ok) { await response.body?.cancel(); return { ok:false, status:response.status, message: response.status >= 300 && response.status < 400 ? '리다이렉트는 허용되지 않습니다.' : [401,403].includes(response.status) ? '인증 또는 접근 권한을 확인해주세요.' : '모니터링 HTTP 응답 오류' }; }
        const reader = response.body?.getReader();
        if (!reader) return {ok:false,message:'응답 본문이 없습니다.'};
        const decoder = new TextDecoder(); let body = '', size = 0;
        try { while (true) { const {done,value} = await reader.read(); if(done) break; size += value.byteLength; if(size > 2*1024*1024) { await reader.cancel(); return {ok:false,message:'응답 크기 제한 초과'}; } body += decoder.decode(value,{stream:true}); } body += decoder.decode(); } finally { reader.releaseLock(); }
        let ok = false;
        if (config.provider === 'actuator') { try { const parsed = JSON.parse(body); ok = Array.isArray(parsed?.names) && parsed.names.every((n:unknown)=>typeof n==='string'); } catch {} }
        else ok = /^(?:[a-zA-Z_:][a-zA-Z0-9_:]*)(?:\{[^\r\n]*\})?\s+(?:[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?|NaN|[+-]?Inf)(?:\s|$)/m.test(body);
        return {ok,status:response.status,elapsedMs:Date.now()-started,message:ok?'연결 성공':'지원되는 Metrics 응답 형식이 아닙니다.'};
    } catch { return {ok:false,message:signal.aborted?'연결 시간 초과':'서버 연결 실패'}; }
}

export async function testTargetMonitoringConnection(raw: unknown, credentials: unknown) {
    const target = parseMonitoringConfig({enabled:false,provider:'actuator',url:'',intervalSeconds:5,targets:[raw]}).targets![0];
    const mode = target.authMode ?? 'none';
    if ((credentials as {mode?:unknown}|undefined)?.mode !== mode) throw new Error('대상 인증 방식과 입력 정보가 일치하지 않습니다.');
    return testMonitoringConnection({...target,enabled:true}, credentials);
}
