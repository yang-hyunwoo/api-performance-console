import { isAllowedTarget } from "./target-policy.js";

export function isAllowedAuthOrigin(value: unknown): boolean {
    if (value === undefined) return true;
    if (typeof value !== "string" || value.length > 2048) return false;
    try { const u = new URL(value); return u.pathname === "/" && !u.search && !u.hash && isAllowedTarget(u); } catch { return false; }
}

export interface CsrfConfig {
    enabled: true;
    policy?: "unsafe" | "selected";
    paths?: string[];
    gatewayPrefixes?: string[];
    targetOrigins?: string[];
    baseUrl?: string;
    path: string;
    tokenSource: "cookie" | "json";
    cookieName: string;
    tokenPath: string;
    headerName: string;
}

export function isValidCsrf(value: unknown): value is CsrfConfig {
    if (!value || typeof value !== "object") return false;
    const c = value as CsrfConfig;
    const name = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/;
    return (c.policy === undefined || c.policy === "unsafe" || c.policy === "selected") &&
        (c.paths === undefined || (Array.isArray(c.paths) && c.paths.length <= 50 && c.paths.every(p => typeof p === "string" && /^\/(?!\/)[A-Za-z0-9/_-]+$/.test(p)))) &&
        (c.policy !== "selected" || !!c.paths?.length) &&
        (c.gatewayPrefixes === undefined || (Array.isArray(c.gatewayPrefixes) && c.gatewayPrefixes.length <= 50 && c.gatewayPrefixes.every(p => typeof p === "string" && /^(?:\/[A-Za-z0-9_~.-]+)+$/.test(p) && !p.split("/").some(s => s === "." || s === "..")))) &&
        (c.targetOrigins === undefined || (Array.isArray(c.targetOrigins) && c.targetOrigins.length <= 50 && c.targetOrigins.every(o => typeof o === "string" && isAllowedAuthOrigin(o)))) && isAllowedAuthOrigin(c.baseUrl) && c.enabled === true && typeof c.path === "string" && /^\/(?!\/)[A-Za-z0-9/_-]+$/.test(c.path) &&
        (c.tokenSource === "cookie" || c.tokenSource === "json") &&
        typeof c.cookieName === "string" && name.test(c.cookieName) &&
        typeof c.tokenPath === "string" && /^[A-Za-z_$][\w$]*(\.[A-Za-z_$][\w$]*)*$/.test(c.tokenPath) &&
        !c.tokenPath.split(".").some(p => ["constructor", "prototype", "__proto__"].includes(p)) &&
        typeof c.headerName === "string" && name.test(c.headerName) &&
        !/^(cookie|authorization|host|content-length|transfer-encoding|connection|content-type|x-request-id|upgrade|te|trailer|keep-alive|proxy-.*)$/i.test(c.headerName);
}

export function matchesCsrfPath(c: CsrfConfig, pathname: string): boolean {
    return !!c.paths?.some(path => pathname === path || (c.gatewayPrefixes ?? []).some(prefix => pathname === prefix + path));
}

export function needsCsrf(c: CsrfConfig | undefined, method: string, pathname: string): c is CsrfConfig {
    return !!c && ["POST", "PUT", "PATCH", "DELETE"].includes(method) && (c.policy !== "selected" || matchesCsrfPath(c, pathname));
}

// Conservative cookie scope: exact host, protocol and matching path only.
export async function prepareCsrf(c: CsrfConfig | undefined, method: string, target: URL, headers: Record<string,string>, signal: AbortSignal): Promise<Record<string,string>> {
    if (!needsCsrf(c, method, target.pathname)) return headers;
    const url = new URL(c.path, c.baseUrl || target.origin);
    if (!isAllowedTarget(url)) throw new Error("CSRF 서버가 허용되지 않았습니다.");
    const sameHost = url.hostname === target.hostname && url.protocol === target.protocol;
    const response = await fetch(url, { redirect: "error", signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]), headers: { accept: "application/json", ...(sameHost && headers.cookie ? { cookie: headers.cookie } : {}) } });
    if (!response.ok) { await response.body?.cancel(); throw new Error(`CSRF 조회 실패 (HTTP ${response.status})`); }
    const cookies = new Map<string,string>();
    for (const pair of (headers.cookie || "").split(/;\s*/)) { const i = pair.indexOf("="); if (i > 0) cookies.set(pair.slice(0,i), pair.slice(i+1)); }
    let cookieToken: string | undefined;
    for (const line of response.headers.getSetCookie()) {
        const [pair, ...attrs] = line.split(";"); const i = pair.indexOf("="); if (i <= 0) continue;
        const name = pair.slice(0,i).trim(), value = pair.slice(i+1).trim();
        const attributes = Object.fromEntries(attrs.map(a => { const [k,...v] = a.trim().split("="); return [k.toLowerCase(),v.join("=")]; }));
        if (attributes.domain && attributes.domain.replace(/^\./, "").toLowerCase() !== url.hostname) continue;
        if (Object.hasOwn(attributes,"secure") && url.protocol !== "https:") continue;
        if (attributes["max-age"] !== undefined && Number(attributes["max-age"]) <= 0) { cookies.delete(name); continue; }
        if (attributes.expires && Date.parse(attributes.expires) <= Date.now()) { cookies.delete(name); continue; }
        const path = attributes.path?.startsWith("/") ? attributes.path : url.pathname.slice(0,url.pathname.lastIndexOf("/")) || "/";
        const matches = (p: string) => p === path || p.startsWith(path.endsWith("/") ? path : path + "/");
        if (name === c.cookieName && matches(url.pathname)) cookieToken = value;
        if (sameHost && matches(target.pathname)) cookies.set(name,value);
    }
    let token: unknown = cookieToken ?? (sameHost ? cookies.get(c.cookieName) : undefined);
    if (c.tokenSource === "json") { const reader = response.body?.getReader(); if (!reader) throw new Error("CSRF 응답 없음"); const chunks: Uint8Array[] = []; let size = 0; try { while(true) { const {done,value} = await reader.read(); if(done) break; size += value.byteLength; if(size > 1048576) { await reader.cancel(); throw new Error("CSRF 응답 크기 초과"); } chunks.push(value); } } finally { reader.releaseLock(); } token = JSON.parse(Buffer.concat(chunks).toString("utf8")); for(const key of c.tokenPath.split(".")) token = token && typeof token === "object" && Object.hasOwn(token,key) ? (token as Record<string,unknown>)[key] : undefined; }
    else await response.body?.cancel();
    if (typeof token !== "string" || !token || /[\x00-\x1f\x7f]/.test(token)) throw new Error("CSRF 토큰 누락 또는 오류: 토큰 추출 방식 및 경로를 확인해주세요.");
    const result: Record<string,string> = {...headers, [c.headerName.toLowerCase()]: token};
    delete result.cookie;
    if (cookies.size) result.cookie = [...cookies].map(([k,v]) => k+"="+v).join("; ");
    return result;
}

export const csrfScript = String.raw`
const CSRF = JSON.parse(__ENV.CSRF_SETTINGS || "null");
function applyCsrf(method, origin, pathname, headers, jar) {
    if (!CSRF || !["POST", "PUT", "PATCH", "DELETE"].includes(method) || (CSRF.policy === "selected" && !(CSRF.paths || []).some(path => pathname === path || (CSRF.gatewayPrefixes || []).some(prefix => pathname === prefix + path)))) return;
    const url = (CSRF.baseUrl || origin).replace(/\/+$/, "") + CSRF.path;
    let response;
    try { response = http.get(url, { jar, headers: headers.cookie && (!CSRF.baseUrl || CSRF.baseUrl === origin) ? { cookie: headers.cookie } : {}, redirects: 0, responseType: "text", tags: { name: "csrf_prepare", phase: "csrf" } }); } catch (_) { abortAuthentication("CSRF request failed"); return; }
    if (response.status < 200 || response.status >= 300) { abortAuthentication("CSRF HTTP " + response.status); return; }
    let token;
    if (CSRF.tokenSource === "cookie") token = jar.cookiesForURL(url)[CSRF.cookieName]?.[0];
    else { try { token = CSRF.tokenPath.split(".").reduce((v, key) => v && v[key], response.json()); } catch (_) { abortAuthentication("CSRF JSON invalid"); return; } }
    if (typeof token !== "string" || !token || /[\x00-\x1f\x7f]/.test(token)) { abortAuthentication("CSRF token missing or invalid"); return; }
    headers[CSRF.headerName.toLowerCase()] = token;
    if (headers.cookie) {
        const merged = Object.fromEntries(headers.cookie.split(/;\s*/).map(pair => [pair.slice(0,pair.indexOf("=")),pair.slice(pair.indexOf("=")+1)]));
        for (const [name, values] of Object.entries(jar.cookiesForURL(origin + pathname))) if (values.length) merged[name] = values[0];
        headers.cookie = Object.entries(merged).map(([name,value]) => name + "=" + value).join("; ");
    }
}
`;
