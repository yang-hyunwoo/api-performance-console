/** Local-only browser boundary; not authentication against local processes. */
export const UI_ORIGIN = 'http://localhost:5173';
export function trustedRequest(host: string | undefined, origin: string | undefined, method: string, fetchSite?: string): boolean {
    if (!host || !['127.0.0.1:4000','localhost:4000','[::1]:4000'].includes(host.toLowerCase())) return false;
    if (origin !== undefined && origin !== UI_ORIGIN) return false;
    if (fetchSite === 'cross-site' && origin !== UI_ORIGIN) return false;
    return ['GET','HEAD','OPTIONS'].includes(method) || origin === UI_ORIGIN;
}
// Do not pass arbitrary application secrets or k6 configuration overrides to the child.
export function childEnvironment(source: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
    const allowed = new Set(['PATH','SYSTEMROOT','WINDIR','COMSPEC','PATHEXT','TEMP','TMP','TMPDIR','HOME','USERPROFILE','APPDATA','LOCALAPPDATA','LANG','LC_ALL','TZ','SSL_CERT_FILE','SSL_CERT_DIR']);
    return Object.fromEntries(Object.entries(source).filter(([key,value])=>allowed.has(key.toUpperCase()) && value !== undefined));
}
export function safeErrorStatus(status: unknown): number { return status === 413 ? 413 : status === 400 ? 400 : 500; }
