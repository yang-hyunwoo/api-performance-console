import type { MonitoringTarget } from './monitoring-types.js';
import { createHash } from 'node:crypto';
/** Bind secrets to project, target and endpoint; URL edits require a new secret. */
export function targetAuthKey(projectId: string, target: MonitoringTarget): string {
    if (!/^[a-f0-9-]{36}$/i.test(projectId) || !/^[a-z0-9][a-z0-9_-]{0,63}$/.test(target.id)) throw new Error('모니터링 대상 식별 오류');
    const digest = createHash('sha256').update(JSON.stringify([projectId,target.id,target.provider,target.url])).digest('hex').toUpperCase();
    return 'MONITORING_AUTH_TARGET_' + digest;
}
export function resolveTargetAuthorization(projectId: string, target: MonitoringTarget, env: NodeJS.ProcessEnv = process.env): string | undefined {
    const mode = target.authMode ?? 'none';
    if (mode === 'none') return undefined;
    const url = new URL(target.url);
    if (url.protocol !== 'https:' && !['localhost','127.0.0.1','[::1]'].includes(url.hostname)) throw new Error('원격 서버 인증은 HTTPS가 필요합니다.');
    const auth = env[targetAuthKey(projectId,target)];
    if (!auth || auth.length > 12000 || !(mode === 'basic' ? /^Basic [A-Za-z0-9+/=]+$/ : /^Bearer [A-Za-z0-9._~+/=-]+$/).test(auth)) throw new Error('대상별 모니터링 인증 환경 변수를 확인해주세요.');
    return auth;
}
