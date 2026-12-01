import { resolveRequestHeaders } from './request-headers.js';
import { needsCsrf } from '../csrf.js';
import type { K6TestConfig } from '../test-config.js';

// Reuse the actual pre-login flow; no business request or k6 execution.
export async function verifyLogin(config: K6TestConfig) {
    const start = Date.now();
    const login = config.sessionLogin ?? config.autoLogin!;
    const loginUrl = new URL(login.path, login.baseUrl || config.baseUrl);
    const csrfApplied = Boolean(config.sessionLogin?.csrfEnabled || needsCsrf(config.csrf, 'POST', loginUrl.pathname));
    await resolveRequestHeaders(config, { cancelled: false });
    return { ok: true, mode: config.sessionLogin ? 'session' : 'jwt', csrfApplied, elapsedMs: Date.now() - start };
}
