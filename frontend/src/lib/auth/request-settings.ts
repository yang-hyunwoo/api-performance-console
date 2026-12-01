import { loginTemplateFields, renderLoginTemplate } from "./login-template";
export type HeaderField = {
    id: string;
    name: string;
    value: string;
};

export type AuthMode = "none" | "manual" | "auto" | "cookie" | "session";

export type AutoLoginSettings = {
    baseUrl?: string;
    path: string;
    body: string;
    bodyTemplate?: string;
    templateValues?: Record<string, string>;
    tokenPath: string;
};

export type SessionLoginSettings = {
    baseUrl?: string;
    csrfBaseUrl?: string;
    path: string;
    body: string;
    bodyTemplate?: string;
    templateValues?: Record<string, string>;
    cookieName: string;
    csrfEnabled: boolean;
    csrfPath: string;
    csrfTokenPath: string;
    csrfHeaderName: string;
};

export type CsrfSettings = { policy?: "unsafe" | "selected"; paths?: string[]; targetOrigins?: string[]; baseUrl?: string; enabled: boolean; path: string; tokenSource: "cookie" | "json"; cookieName: string; tokenPath: string; headerName: string };

export type RequestSettings = {
    csrf: CsrfSettings;
    authMode: AuthMode;
    autoLogin: AutoLoginSettings;
    bearerToken: string;
    cookie: string;
    sessionLogin: SessionLoginSettings;
    headers: HeaderField[];
    generateRequestId: boolean;
};

export const emptySettings: RequestSettings = {
    csrf: { enabled: false, path: "/api/auth/v1/csrf", tokenSource: "cookie", cookieName: "XSRF-TOKEN", tokenPath: "token", headerName: "X-XSRF-TOKEN" },
    authMode: "manual",
    autoLogin: { path: "", body: "", tokenPath: "accessToken" },
    bearerToken: "",
    cookie: "",
    sessionLogin: { path: "", body: "", cookieName: "JSESSIONID", csrfEnabled: true,
        csrfPath: "", csrfTokenPath: "token", csrfHeaderName: "X-CSRF-TOKEN" },
    headers: [],
    generateRequestId: false
};

function normalizeAuthOrigin(value?: string) { return value?.trim() ? new URL(value.trim()).origin : undefined; }

function validateAuthOrigin(value?: string) {
    if (!value?.trim()) return;
    const u = new URL(value.trim());
    if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password || u.pathname !== '/' || u.search || u.hash) throw new Error("인증 서버는 HTTP(S) Origin만 입력해주세요.");
}

function validateAutoLogin(login: AutoLoginSettings) {
    validateAuthOrigin(login.baseUrl);
    const path = login.path.trim();
    if (!path.startsWith("/") || path.startsWith("//") || /[\\?#\s]/.test(path) ||
        path.split("/").some(segment => segment === "." || segment === "..")) {
        throw new Error("로그인 API의 상대 경로를 입력해주세요.");
    }
    let body: unknown;
    try { body = JSON.parse(login.body); } catch {
        throw new Error("로그인 요청 Body는 올바른 JSON이어야 합니다.");
    }
    function unresolved(v: unknown): boolean { return typeof v === "string" ? /\$\{[A-Za-z_][A-Za-z0-9_]*\}/.test(v) : !!v && typeof v === "object" && Object.values(v).some(unresolved); }
    if (unresolved(body)) throw new Error("로그인 Body의 템플릿 변수를 실제 값으로 변경해주세요.");
    if (!body || typeof body !== "object" || Array.isArray(body)) {
        throw new Error("로그인 요청 Body는 JSON 객체여야 합니다.");
    }
    if (!/^[a-zA-Z_$][\w$]*(\.[a-zA-Z_$][\w$]*)*$/.test(login.tokenPath.trim()) ||
        login.tokenPath.trim().split(".").some(part => ["__proto__", "constructor", "prototype"].includes(part))) {
        throw new Error("Access Token 추출 경로를 확인해주세요.");
    }
}

function validateSessionLogin(login: SessionLoginSettings) {
    validateAuthOrigin(login.baseUrl);
    validateAuthOrigin(login.csrfBaseUrl);
    validateAutoLogin({ path: login.path, body: login.body, tokenPath: "token" });
    const headerName = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/;
    if (!headerName.test(login.cookieName.trim())) throw new Error("세션 쿠키 이름을 확인해주세요.");
    if (login.csrfEnabled) {
        validateAutoLogin({ path: login.csrfPath, body: "{}", tokenPath: login.csrfTokenPath });
        const name = login.csrfHeaderName.trim().toLowerCase();
        if (!headerName.test(name) || /^(cookie|authorization|host|content-length|transfer-encoding|connection|x-request-id|content-type|upgrade|te|trailer|keep-alive|proxy-.*)$/.test(name)) {
            throw new Error("CSRF 헤더 이름을 확인해주세요.");
        }
    }
}

export function buildRequestSettings(settings: RequestSettings, gatewayPrefixes: string[] = []) {
    const resolve = <T extends AutoLoginSettings | SessionLoginSettings>(login: T): T => {
        if (!login.bodyTemplate) return login;
        const values = login.templateValues ?? {};
        const missing = loginTemplateFields(login.bodyTemplate).filter(name => !Object.prototype.hasOwnProperty.call(values, name) || !values[name]);
        if (missing.length) throw new Error("로그인 필수 입력값: " + missing.join(", "));
        return { ...login, body: renderLoginTemplate(login.bodyTemplate, values) };
    };
    if (settings.authMode === "auto") settings = { ...settings, autoLogin: resolve(settings.autoLogin) };
    if (settings.authMode === "session") settings = { ...settings, sessionLogin: resolve(settings.sessionLogin) };
    const headers = new Map<string, string>();
    if (settings.csrf.enabled) {
        validateAuthOrigin(settings.csrf.baseUrl);
        if (settings.csrf.policy === "selected" && !(settings.csrf.paths ?? []).some(p => p.trim())) throw new Error("CSRF 적용 경로를 입력해주세요.");
        for (const origin of settings.csrf.targetOrigins ?? []) if (origin.trim()) validateAuthOrigin(origin.trim());
        validateAutoLogin({ path: settings.csrf.path, body: "{}", tokenPath: settings.csrf.tokenSource === "json" ? settings.csrf.tokenPath : "token" });
        if (settings.authMode === "session" && settings.sessionLogin.csrfEnabled) throw new Error("Session CSRF와 독립 CSRF를 동시에 사용할 수 없습니다.");
        if (settings.authMode === "cookie") throw new Error("독립 CSRF 사용 시 Cookie 직접 입력 대신 자동 쿠키 관리를 사용해주세요.");
    }
    if (settings.authMode === "auto") {
        validateAutoLogin(settings.autoLogin);

    }
    if (settings.authMode === "session") {
        validateSessionLogin(settings.sessionLogin);
    }
    if (settings.authMode === "cookie") {
        const cookie = settings.cookie.trim();
        if (!cookie || /[\x00-\x1f\x7f]/.test(cookie) || !cookie.split(";").every(part => /^[^=;\s]+=[^;]*$/.test(part.trim()))) {
            throw new Error("Cookie를 name=value 형식으로 입력해주세요.");
        }
        headers.set("cookie", cookie);
    }
    const token = settings.authMode === "manual" ? settings.bearerToken.trim() : "";

    if (token) {
        headers.set(
            "authorization",
            /^Bearer\s/i.test(token)
                ? token
                : "Bearer " + token
        );
    }

    for (const field of settings.headers) {
        const name = field.name.trim().toLowerCase();

        if (!name && !field.value) continue;

        if (!name || !field.value.trim()) {
            throw new Error(
                "공통 헤더의 이름과 값을 입력해주세요."
            );
        }

        if (settings.authMode === "auto" && name === "authorization") {
            throw new Error("자동 로그인과 Authorization 헤더 직접 입력은 함께 사용할 수 없습니다.");
        }

        if (settings.authMode === "session" && (
            name === "cookie" || name === "authorization" ||
            (settings.sessionLogin.csrfEnabled &&
                name === settings.sessionLogin.csrfHeaderName.trim().toLowerCase())
        )) {
            throw new Error("Session 자동 로그인과 인증 헤더 직접 입력은 함께 사용할 수 없습니다.");
        }

        if (settings.csrf.enabled && (name === "cookie" || name === settings.csrf.headerName.trim().toLowerCase())) throw new Error("독립 CSRF와 공통 헤더가 충돌합니다.");
        if (headers.has(name)) {
            throw new Error(
                "공통 헤더 이름이 중복됩니다: " + name
            );
        }

        headers.set(name, field.value.trim());
    }

    if (
        settings.generateRequestId &&
        headers.has("x-request-id")
    ) {
        throw new Error(
            "X-Request-ID를 직접 지정하거나 자동 생성 중 하나를 선택해주세요."
        );
    }

    return {
        ...(settings.csrf.enabled ? { csrf: { ...settings.csrf, paths: settings.csrf.paths?.map(p => p.trim()).filter(Boolean), gatewayPrefixes: [...new Set(gatewayPrefixes.filter(Boolean))], targetOrigins: settings.csrf.targetOrigins?.filter(p => p.trim()).map(p => new URL(p.trim()).origin), baseUrl: normalizeAuthOrigin(settings.csrf.baseUrl), path: settings.csrf.path.trim(), cookieName: settings.csrf.cookieName.trim(), tokenPath: settings.csrf.tokenPath.trim(), headerName: settings.csrf.headerName.trim() } } : {}),
        commonHeaders: Object.fromEntries(headers),
        generateRequestId: settings.generateRequestId,
        ...(settings.authMode === "auto" ? {
            autoLogin: {
                baseUrl: normalizeAuthOrigin(settings.autoLogin.baseUrl),
                path: settings.autoLogin.path.trim(),
                body: JSON.parse(settings.autoLogin.body) as Record<string, unknown>,
                tokenPath: settings.autoLogin.tokenPath.trim(),
            },
        } : {}),
        ...(settings.authMode === "session" ? {
            sessionLogin: {
                baseUrl: normalizeAuthOrigin(settings.sessionLogin.baseUrl),
                csrfBaseUrl: normalizeAuthOrigin(settings.sessionLogin.csrfBaseUrl),
                path: settings.sessionLogin.path.trim(),
                body: JSON.parse(settings.sessionLogin.body) as Record<string, unknown>,
                cookieName: settings.sessionLogin.cookieName.trim(),
                csrfEnabled: settings.sessionLogin.csrfEnabled,
                ...(settings.sessionLogin.csrfEnabled ? {
                    csrfPath: settings.sessionLogin.csrfPath.trim(),
                    csrfTokenPath: settings.sessionLogin.csrfTokenPath.trim(),
                    csrfHeaderName: settings.sessionLogin.csrfHeaderName.trim(),
                } : {}),
            },
        } : {}),
    };
}

