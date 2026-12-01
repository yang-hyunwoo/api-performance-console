import { needsCsrf, prepareCsrf } from '../csrf.js';
import type { K6TestConfig } from '../test-config.js';
import type { ScenarioStep } from '../scenario.js';
import type { AuthRunState } from './request-headers.js';

// Only issue CSRF GETs; never replay a business mutation as a probe.
export async function validateCsrfBeforeLoad(config: K6TestConfig, run: AuthRunState, headers: Record<string,string>, scenario?: ScenarioStep[]): Promise<void> {
    const csrf = config.csrf;
    if (!csrf) return;
    const base = new URL(config.baseUrl).origin;
    const targets = scenario ?? [{method: config.method, path: config.path, baseUrl: base}];
    const checked = new Set<string>();
    const controller = new AbortController();
    run.loginAbort = controller;
    try {
        for (const step of targets) {
            if (run.cancelled) throw new Error('테스트 시작 전 취소됨');
            const origin = new URL(step.baseUrl ?? base).origin;
            if (origin !== base && !csrf.targetOrigins?.includes(origin)) continue;
            const pathname = step.path.split('?')[0];
            if (!needsCsrf(csrf, step.method, pathname)) continue;
            const target = new URL(pathname, origin);
            if (target.origin !== origin) throw new Error('CSRF 사전 검증 대상 경로 오류');
            const key = target.origin + target.pathname;
            if (checked.has(key)) continue;
            checked.add(key);
            const prepared = await prepareCsrf(csrf, step.method, target, origin === base ? headers : {}, controller.signal);
            if (!prepared[csrf.headerName.toLowerCase()]) throw new Error('CSRF 헤더 토큰 누락');
            if (!prepared.cookie?.split(/;\s*/).some(pair => pair.startsWith(csrf.cookieName + '=') && pair.length > csrf.cookieName.length + 1)) {
                throw new Error('CSRF 쿠키 누락: 쿠키 이름, Domain, Path, Secure 및 서버 Origin을 확인해주세요.');
            }
        }
    } finally { run.loginAbort = undefined; }
}
