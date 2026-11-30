import { isAllowedTarget } from '../target-policy.js';
import { isAllowedAuthOrigin, isValidCsrf } from '../csrf.js';

export async function detectCsrf(origin: unknown, path: unknown) {
    if (typeof origin !== 'string' || !isAllowedAuthOrigin(origin) || typeof path !== 'string' || path.length > 2048 || !/^\/(?!\/)[A-Za-z0-9/_-]+$/.test(path)) throw new Error('허용된 서버 Origin 및 CSRF 조회 경로를 입력해주세요.');
    const url = new URL(path, origin);
    if (!isAllowedTarget(url)) throw new Error('허용되지 않은 서버입니다.');
    const res = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(10000), headers: { accept: 'application/json' } });
    if (!res.ok) { await res.body?.cancel(); throw new Error(`CSRF 조회 실패 (HTTP ${res.status})`); }
    const cookies = res.headers.getSetCookie().map(line => line.split(';')[0].split('=')[0].trim()).filter(name => /csrf/i.test(name));
    const cookieName = cookies.length === 1 ? cookies[0] : 'XSRF-TOKEN';
    const reader = res.body?.getReader();
    const chunks: Uint8Array[] = []; let size = 0;
    if (reader) try { while (true) { const {done,value} = await reader.read(); if (done) break; size += value.byteLength; if (size > 1048576) { await reader.cancel(); throw new Error('CSRF 응답 크기 초과'); } chunks.push(value); } } finally { reader.releaseLock(); }
    let body: unknown; try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { /* cookie-only response */ }
    const candidates: {tokenPath:string; headerName:string}[] = [];
    function walk(value: unknown, prefix = '', depth = 0) {
        if (!value || typeof value !== 'object' || Array.isArray(value) || depth > 6) return;
        const obj = value as Record<string,unknown>;
        for (const [key, val] of Object.entries(obj)) {
            if (!/^[A-Za-z_$][\w$]*$/.test(key) || ['constructor','prototype','__proto__'].includes(key)) continue;
            const p = prefix ? `${prefix}.${key}` : key;
            if (/^(token|csrfToken|xsrfToken)$/i.test(key) && typeof val === 'string' && val.length && !/[\x00-\x1f\x7f]/.test(val)) candidates.push({tokenPath:p, headerName: typeof obj.headerName === 'string' ? obj.headerName : 'X-XSRF-TOKEN'});
            else walk(val,p,depth+1);
        }
    }
    walk(body);
    if (candidates.length > 1 || cookies.length > 1) throw new Error('토큰 후보가 여러 개입니다. 수동 설정해주세요.');
    if (!candidates.length && !cookies.length) throw new Error('CSRF 토큰 후보를 찾지 못했습니다. 수동 설정해주세요.');
    const recommendation = {tokenSource: candidates.length ? 'json' : 'cookie', cookieName, tokenPath: candidates[0]?.tokenPath ?? 'token', headerName: candidates[0]?.headerName ?? 'X-XSRF-TOKEN'};
    if (!isValidCsrf({...recommendation, enabled:true, path, baseUrl:origin})) throw new Error('감지된 설정이 유효하지 않습니다.');
    return {recommendation, message: candidates.length ? 'JSON 토큰을 우선 추천합니다. 헤더 및 쿠키 이름은 실제 서버 설정과 확인해주세요.' : 'CSRF 쿠키 후보를 발견했습니다. 원본 토큰 헤더를 허용하는 서버인지 확인해주세요.'};
}
