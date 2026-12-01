export type Environment = { id: string; name: string; production: boolean; origins: Record<string,string> };
const KEY = 'performance-environments-v1';
export function normalizeOrigin(value: string): string {
    const u = new URL(value.trim());
    if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password || u.pathname !== '/' || u.search || u.hash) throw new Error('HTTP(S) Origin만 입력하세요.');
    return u.origin;
}
export function readEnvironments(): Environment[] {
    try { const data: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]'); if (!Array.isArray(data)) return [];
        return data.filter((e): e is Environment => !!e && typeof e.id === 'string' && typeof e.name === 'string' && typeof e.production === 'boolean' && !!e.origins && typeof e.origins === 'object' && !Array.isArray(e.origins) && Object.entries(e.origins).every(([k,v]) => {try{return normalizeOrigin(k)===k && typeof v==='string' && normalizeOrigin(v)===v;}catch{return false;}}));
    } catch { return []; }
}
export function saveEnvironments(items: Environment[]) { localStorage.setItem(KEY, JSON.stringify(items)); }
export function environmentOrigin(env: Environment | undefined, source: string): string {
    if (!env || !source) return source;
    try {
        const origin = normalizeOrigin(source);
        return Object.prototype.hasOwnProperty.call(env.origins, origin) ? env.origins[origin] : '';
    } catch { return ''; }
}
export function confirmProduction(env: Environment | undefined) {
    if (!env?.production) return true;
    window.alert(`운영 환경 ${env.name}에서는 부하 테스트를 실행할 수 없습니다.`);
    return false;
}
