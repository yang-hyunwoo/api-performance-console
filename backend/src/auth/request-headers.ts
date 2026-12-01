import { randomUUID } from "node:crypto";
import { isAllowedAuthOrigin, prepareCsrf } from "../csrf.js";
import { isAllowedTarget } from "../target-policy.js";
import type { K6TestConfig } from "../test-config.js";
import type { ScenarioStep } from "../scenario.js";

export interface AuthRunState { cancelled: boolean; loginAbort?: AbortController; }
function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === "object" && value !== null && !Array.isArray(value); }

async function resolveSessionHeaders(config: K6TestConfig, run: AuthRunState, headers: Record<string, string>, scenario?: ScenarioStep[]): Promise<Record<string, string>> {
    const login = config.sessionLogin!;
    const csrfHeader = login.csrfEnabled ? login.csrfHeaderName?.toLowerCase() : undefined;
    if (config.autoLogin || config.accessToken !== undefined || (login.csrfEnabled && (!csrfHeader || !login.csrfPath || !login.csrfTokenPath))) {
        throw new Error("Session 인증 설정을 확인해주세요.");
    }
    const reserved = new Set(["cookie", "authorization", ...(csrfHeader ? [csrfHeader] : [])]);
    if (Object.keys(headers).some(name => reserved.has(name)) || scenario?.some(step => Object.keys(step.headers).some(name => reserved.has(name.toLowerCase())))) {
        throw new Error("Session 자동 로그인과 직접 입력한 인증 헤더가 충돌합니다.");
    }
    const base = new URL(config.baseUrl);
    const loginBase = new URL(login.baseUrl || base.origin);
    const csrfBase = new URL(login.csrfBaseUrl || loginBase.origin);
    if (![loginBase, csrfBase].every(u => isAllowedAuthOrigin(u.origin) && u.hostname === base.hostname && u.protocol === base.protocol)) throw new Error("Session 인증은 동일 호스트 및 프로토콜의 허용 서버만 지원합니다.");
    const controller = new AbortController();
    run.loginAbort = controller;
    type Cookie = { name: string; value: string; path: string; secure: boolean; expires: number };
    const jar = new Map<string, Cookie>();
    const matches = (cookie: Cookie, url: URL) => cookie.expires > Date.now() && (!cookie.secure || url.protocol === "https:") &&
        (url.pathname === cookie.path || url.pathname.startsWith(cookie.path.endsWith("/") ? cookie.path : cookie.path + "/"));
    const cookieHeader = (url: URL) => [...jar.values()].filter(c => matches(c, url)).sort((a,b) => b.path.length - a.path.length).map(c => `${c.name}=${c.value}`).join("; ");
    function storeCookies(response: Response, url: URL) {
        for (const line of response.headers.getSetCookie()) {
            const [pair, ...attributes] = line.split(";");
            const eq = pair.indexOf("=");
            if (eq <= 0) continue;
            const name = pair.slice(0, eq).trim(), value = pair.slice(eq + 1).trim();
            if (!/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(name) || !/^[\x21\x23-\x2b\x2d-\x3a\x3c-\x5b\x5d-\x7e]*$/.test(value)) continue;
            const attrs = new Map(attributes.map(a => { const i = a.indexOf("="); return [ (i < 0 ? a : a.slice(0,i)).trim().toLowerCase(), i < 0 ? "" : a.slice(i+1).trim() ]; }));
            const domain = attrs.get("domain")?.replace(/^\./, "").toLowerCase();
            if (domain && domain !== url.hostname) continue;
            const defaultPath = url.pathname.slice(0, url.pathname.lastIndexOf("/")) || "/";
            const p = attrs.get("path");
            const cookiePath = p?.startsWith("/") ? p : defaultPath;
            const maxAge = attrs.get("max-age");
            const expiry = Date.parse(attrs.get("expires") ?? "");
            const expires = maxAge !== undefined && /^-?\d+$/.test(maxAge) ? Date.now() + Number(maxAge)*1000 : Number.isFinite(expiry) ? expiry : Infinity;
            const key = `${name}\n${cookiePath}`;
            if (expires <= Date.now()) jar.delete(key);
            else jar.set(key, { name, value, path: cookiePath, secure: attrs.has("secure"), expires });
        }
    }
    async function request(relative: string, method: "GET" | "POST", stage: string, token?: string): Promise<Response> {
        const authBase = method === "GET" ? csrfBase : loginBase;
        const url = new URL(relative, authBase);
        if (url.origin !== authBase.origin || !isAllowedTarget(url) || !["http:", "https:"].includes(url.protocol) || url.username || url.password) throw new Error("Session 인증은 동일한 허용 Origin만 허용합니다.");
        if (run.cancelled) throw new Error("테스트 시작 전 취소됨");
        const cookie = cookieHeader(url);
        const prepared = method === "POST" ? await prepareCsrf(config.csrf, method, url, cookie ? {cookie} : {}, controller.signal) : {};
        let response: Response;
        try {
            response = await fetch(url, { method, redirect: "error", signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]), headers: {
                    ...(url.origin === base.origin ? headers : {}), accept: "application/json", ...(cookie && { cookie }), ...(token && csrfHeader && { [csrfHeader]: token }), ...prepared,
                    ...(method === "POST" && { "content-type": "application/json" }), ...(config.generateRequestId && { "x-request-id": randomUUID() })
                }, ...(method === "POST" && { body: JSON.stringify(login.body) }) });
        } catch { throw new Error(`${stage} 요청 실패: 연결, 리다이렉트 또는 제한 시간(10초)을 확인해주세요.`); }
        if (!response.ok) { await response.body?.cancel().catch(() => {}); throw new Error(`${stage} 실패 (HTTP ${response.status})`); }
        storeCookies(response, url);
        return response;
    }
    async function csrf(stage: string): Promise<string> {
        const response = await request(login.csrfPath!, "GET", stage);
        let payload: unknown;
        try {
            const reader = response.body?.getReader();
            if (!reader) throw new Error();
            const chunks: Uint8Array[] = []; let size = 0;
            try { while (true) { const { done, value } = await reader.read(); if (done) break; size += value.byteLength; if (size > 1048576) { await reader.cancel(); throw new Error(); } chunks.push(value); } }
            finally { reader.releaseLock(); }
            payload = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        } catch { throw new Error(`${stage} 응답 JSON을 읽지 못했습니다.`); }
        for (const key of login.csrfTokenPath!.split(".")) {
            if (["__proto__", "prototype", "constructor"].includes(key) || !isRecord(payload) || !Object.hasOwn(payload, key)) throw new Error(`${stage} 토큰 추출 경로를 확인해주세요.`);
            payload = payload[key];
        }
        if (typeof payload !== "string" || !/^[\x21-\x7e]{1,8192}$/.test(payload)) throw new Error(`${stage} 토큰 형식이 올바르지 않습니다.`);
        return payload;
    }
    try {
        const initial = login.csrfEnabled ? await csrf("로그인 전 CSRF 조회") : undefined;
        const response = await request(login.path, "POST", "Session 로그인", initial);
        await response.body?.cancel().catch(() => {});
        const token = login.csrfEnabled ? await csrf("로그인 후 CSRF 조회") : undefined;
        // A single common Cookie header is used by k6 and cleanup; require identical scope.
        const paths = scenario ? scenario.map(step => step.path) : [config.path, ...(config.autoCleanup ? [config.cleanupPath] : [])];
        const targets = paths.map(p => new URL(p, base));
        if (!targets.length || targets.some(u => u.origin !== base.origin)) throw new Error("Session 테스트 대상 경로가 올바르지 않습니다.");
        const cookie = cookieHeader(targets[0]);
        if (!cookie || cookie.length > 8192 || targets.some(u => cookieHeader(u) !== cookie || ![...jar.values()].some(c => c.name === login.cookieName && c.value && matches(c,u)))) throw new Error("세션 쿠키가 없거나 테스트 경로별 쿠키 범위가 다릅니다.");
        return { ...headers, cookie, ...(token && csrfHeader && { [csrfHeader]: token }) };
    } finally { run.loginAbort = undefined; }
}

// Resolve authentication before starting k6; never log the login payload or response.
export async function resolveRequestHeaders(config: K6TestConfig, run: AuthRunState, scenario?: ScenarioStep[]): Promise<Record<string, string>> {
    const headers: Record<string, string> = {
        ...(config.accessToken && { authorization: `Bearer ${config.accessToken}` }),
        ...Object.fromEntries(Object.entries(config.commonHeaders ?? {}).map(([name, value]) => [name.toLowerCase(), value])),
    };
    if (config.sessionLogin) return resolveSessionHeaders(config, run, headers, scenario);
    const login = config.autoLogin;
    if (!login) return headers;
    if (Object.hasOwn(headers, "authorization") || scenario?.some(step =>
        Object.keys(step.headers).some(name => name.toLowerCase() === "authorization"))) {
        throw new Error("자동 로그인과 직접 입력한 Authorization 헤더를 함께 사용할 수 없습니다.");
    }
    const base = new URL(config.baseUrl);
    const loginBase = new URL(login.baseUrl || base.origin);
    const url = new URL(login.path, loginBase);
    if (url.origin !== loginBase.origin || !isAllowedTarget(url) ||
        !["http:", "https:"].includes(url.protocol) || url.username || url.password) {
        throw new Error("로그인 API는 테스트 대상 서버와 동일한 Origin이어야 합니다.");
    }
    const controller = new AbortController();
    run.loginAbort = controller;
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]);
    try {
        if (run.cancelled) throw new Error("테스트 시작 전 취소됨");
        const prepared = await prepareCsrf(config.csrf, "POST", url, url.origin === base.origin ? headers : {}, signal);
        let response: Response;
        try {
            response = await fetch(url, {
                method: "POST", redirect: "error", signal,
                headers: { ...prepared, "content-type": "application/json", accept: "application/json",
                    ...(config.generateRequestId && { "x-request-id": randomUUID() }) },
                body: JSON.stringify(login.body),
            });
        } catch {
            throw new Error("자동 로그인 요청 실패: 서버 연결, 리다이렉트 또는 제한 시간(10초)을 확인해주세요.");
        }
        if (!response.ok) {
            await response.body?.cancel().catch(() => {});
            throw new Error(`자동 로그인 실패 (HTTP ${response.status})`);
        }
        // Bound the response size, including chunked responses.
        let payload: unknown;
        try {
            const reader = response.body?.getReader();
            if (!reader) throw new Error();
            const chunks: Uint8Array[] = [];
            let size = 0;
            try {
                while (true) {
                    const { done, value } = await reader.read();
                    if (done) break;
                    size += value.byteLength;
                    if (size > 1024 * 1024) { await reader.cancel(); throw new Error(); }
                    chunks.push(value);
                }
            } finally { reader.releaseLock(); }
            payload = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        } catch {
            throw new Error("자동 로그인 응답을 읽을 수 없습니다. JSON 형식, 1MB 크기 제한 및 제한 시간을 확인해주세요.");
        }
        let token: unknown = payload;
        for (const key of login.tokenPath.split(".")) {
            if (["__proto__", "prototype", "constructor"].includes(key) || !isRecord(token) || !Object.hasOwn(token, key)) {
                throw new Error("자동 로그인 응답에서 Access Token 추출 경로를 찾지 못했습니다.");
            }
            token = token[key];
        }
        if (typeof token !== "string" || token.length > 8185 || !/^[A-Za-z0-9._~+\/-]+=*$/.test(token)) {
            throw new Error("자동 로그인 응답의 Access Token 형식이 올바르지 않습니다.");
        }
        return { ...headers, authorization: `Bearer ${token}` };
    } finally {
        run.loginAbort = undefined;
    }
}

