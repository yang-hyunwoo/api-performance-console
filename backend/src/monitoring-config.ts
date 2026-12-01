import {parseBottleneckRules} from './monitoring/core/monitoring-types.js';
import {parseCustomMetrics} from './monitoring/core/monitoring-types.js';
import type { MonitoringTarget } from './monitoring/core/monitoring-types.js';
import type { MonitoringProvider } from './monitoring/core/monitoring-types.js';
export interface MonitoringConfig {
    enabled: boolean;
    provider: MonitoringProvider;
    url: string;
    intervalSeconds: number;
    targets?: MonitoringTarget[];
}
function parseEndpoint(raw: unknown): MonitoringConfig {
    if (raw === undefined) return { enabled: false, provider: 'actuator', url: '', intervalSeconds: 5 };
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('모니터링 설정이 올바르지 않습니다.');
    const { enabled, provider, url, intervalSeconds } = raw as Record<string, unknown>;
    if (typeof enabled !== 'boolean' || (provider !== 'actuator' && provider !== 'prometheus') || typeof intervalSeconds !== 'number' || ![2,5,10,15,30,60].includes(intervalSeconds) || typeof url !== 'string' || url.length > 2048 || /[\s\\]/.test(url)) throw new Error('모니터링 설정이 올바르지 않습니다.');
    if (enabled || url) {
        try {
            const u = new URL(url);
            if (!/^https?:\/\//i.test(url) || !['http:', 'https:'].includes(u.protocol) || u.username || u.password || url.includes('?') || url.includes('#')) throw new Error();
        } catch { throw new Error('모니터링 URL은 인증 정보, 쿼리, Fragment가 없는 HTTP(S) URL이어야 합니다.'); }
    }
    return { enabled, provider, url, intervalSeconds };
}

/** Explicit targets take precedence over legacy endpoint. */
export const MAX_MONITORING_TARGETS = 32;
export function parseMonitoringConfig(raw: unknown): MonitoringConfig {
    const config = parseEndpoint(raw);
    const targets = (raw as {targets?: unknown} | undefined)?.targets;
    if (targets === undefined) return config;
    if (!Array.isArray(targets) || targets.length > MAX_MONITORING_TARGETS) throw new Error('모니터링 대상은 최대 32개입니다.');
    const ids = new Set<string>();
    config.targets = targets.map(rawTarget => {
        if (!rawTarget || typeof rawTarget !== 'object' || Array.isArray(rawTarget)) throw new Error('모니터링 대상이 올바르지 않습니다.');
        const endpoint = parseEndpoint(rawTarget);
        const {id,name,adapter,authMode} = rawTarget as Record<string,unknown>;
        if (typeof id !== 'string' || !/^[a-z0-9][a-z0-9_-]{0,63}$/.test(id) || id === 'legacy' || ids.has(id)) throw new Error('모니터링 대상 ID가 올바르지 않거나 중복됩니다.');
        if (typeof name !== 'string' || !name.trim() || name.trim() !== name || name.length > 120 || /[\x00-\x1f\x7f]/.test(name)) throw new Error('모니터링 대상 이름이 올바르지 않습니다.');
        if (typeof adapter !== 'string' || !['generic','jvm','postgres','mysql','oracle','mssql','mongodb','redis','kafka','memcached','rabbitmq','docker','windows','linux','kubernetes','nginx','apache','custom'].includes(adapter)) throw new Error('지원하지 않는 모니터링 Adapter입니다.');
        if (endpoint.provider === 'actuator' && ['postgres','mysql','oracle','mssql','mongodb','redis','kafka','memcached','rabbitmq','docker','windows','linux','kubernetes','nginx','apache','custom'].includes(adapter)) throw new Error('DB Adapter는 Prometheus 수집 방식이 필요합니다.');
        if (authMode !== undefined && authMode !== 'none' && authMode !== 'basic' && authMode !== 'bearer') throw new Error('지원하지 않는 인증 방식입니다.');
        ids.add(id);
        return {id,name,adapter,...(rawTarget.rules===undefined?{}:{rules:parseBottleneckRules(rawTarget.rules)}),...(adapter==='custom'?{customMetrics:parseCustomMetrics(rawTarget.customMetrics)}:{}),...(authMode === undefined ? {} : {authMode}),enabled:endpoint.enabled,provider:endpoint.provider,url:endpoint.url,intervalSeconds:endpoint.intervalSeconds};
    });
    return config;
}
/** Effective target list for manager; explicit empty list is intentional. */
export function resolveMonitoringTargets(raw: unknown): MonitoringTarget[] {
    const config = parseMonitoringConfig(raw);
    if (config.targets !== undefined) return config.targets;
    if (!config.enabled && !config.url) return [];
    return [{id:'legacy',name:'Legacy monitoring',adapter:'generic',enabled:config.enabled,provider:config.provider,url:config.url,intervalSeconds:config.intervalSeconds}];
}
