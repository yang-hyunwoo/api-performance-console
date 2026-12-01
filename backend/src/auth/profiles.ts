import { validateLoginTemplate } from "./login-template.js";
function record(v: unknown): v is Record<string, unknown> { return !!v && typeof v === 'object' && !Array.isArray(v); }
function name(v: unknown): v is string { return typeof v === 'string' && v.trim() === v && v.length > 0 && v.length <= 120; }
function url(v: unknown, origin: boolean): boolean {
    if (typeof v !== 'string' || v.length > 2048) return false;
    try { const u = new URL(v); return ['http:', 'https:'].includes(u.protocol) && !u.username && !u.password && !u.hash && (!origin || v === u.origin); } catch { return false; }
}
// Strict allowlist: credentials and arbitrary header values must never enter the catalog.
export function validateProfiles(value: unknown) {
    if (!Array.isArray(value) || value.length > 50) throw new Error('인증 프로필은 최대 50개입니다.');
    const ids = new Set<string>(), names = new Set<string>();
    function fields(v: unknown, allowed: string[]): asserts v is Record<string, unknown> {
        if (!record(v) || Object.keys(v).some(k => !allowed.includes(k))) throw new Error('인증 프로필에 저장할 수 없는 필드가 있습니다.');
    }
    const str = (v: unknown) => typeof v === 'string' && v.length <= 2048 && !/[\r\n]/.test(v);
    const optionalOrigin = (v: unknown) => v === undefined || v === '' || url(v, true);
    const strings = (v: unknown) => v === undefined || (Array.isArray(v) && v.length <= 100 && v.every(str));
    for (const p of value) {
        fields(p, ['id','name','settings']);
        if (typeof p.id !== 'string' || !/^[a-f0-9-]{36}$/i.test(p.id) || ids.has(p.id) || !name(p.name) || names.has(p.name)) throw new Error('인증 프로필 이름 또는 ID가 올바르지 않습니다.');
        ids.add(p.id); names.add(p.name);
        const a = p.settings;
        fields(a, ['csrf','authMode','autoLogin','sessionLogin','generateRequestId']);
        if (!['none','manual','auto','cookie','session'].includes(String(a.authMode)) || typeof a.generateRequestId !== 'boolean') throw new Error('인증 방식이 올바르지 않습니다.');
        const c = a.csrf, j = a.autoLogin, t = a.sessionLogin;
        fields(c, ['policy','paths','targetOrigins','baseUrl','enabled','path','tokenSource','cookieName','tokenPath','headerName']);
        fields(j, ['baseUrl','path','tokenPath','bodyTemplate']);
        fields(t, ['baseUrl','csrfBaseUrl','path','cookieName','csrfEnabled','csrfPath','csrfTokenPath','csrfHeaderName','bodyTemplate']);
        validateLoginTemplate(j.bodyTemplate);
        validateLoginTemplate(t.bodyTemplate);
        if (typeof c.enabled !== 'boolean' || !['cookie','json'].includes(String(c.tokenSource)) || (c.policy !== undefined && !['unsafe','selected'].includes(String(c.policy))) || !strings(c.paths) || !strings(c.targetOrigins) || (Array.isArray(c.targetOrigins) && !c.targetOrigins.every(v => url(v,true))) || !optionalOrigin(c.baseUrl) || !optionalOrigin(j.baseUrl) || !optionalOrigin(t.baseUrl) || !optionalOrigin(t.csrfBaseUrl) || typeof t.csrfEnabled !== 'boolean' || ![c.path,c.cookieName,c.tokenPath,c.headerName,j.path,j.tokenPath,t.path,t.cookieName,t.csrfPath,t.csrfTokenPath,t.csrfHeaderName].every(str)) throw new Error('인증 프로필 설정이 올바르지 않습니다.');
    }
}
