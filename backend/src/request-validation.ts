import { parseLoadConfig } from "./load-config.js";
import { parseAssertions } from "./assertions.js";
import { isValidThresholds } from "./thresholds.js";
import { isAllowedAuthOrigin, isValidCsrf } from "./csrf.js";
import { ALLOWED_METHODS, type JsonObject, type K6TestConfig, type AutoLoginConfig, type SessionLoginConfig } from "./test-config.js";
export function isRecord(value: unknown): value is JsonObject {
    return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isValidAutoLogin(value: unknown): value is AutoLoginConfig {
    if (!isRecord(value)) return false;
    const { path, body, tokenPath } = value;
    return isAllowedAuthOrigin(value.baseUrl) && isValidRelativePath(path) && path.length <= 2048 &&
        !/[\s{}\x00-\x1f\x7f]/.test(path) && !/%2e/i.test(path) &&
        isRecord(body) && Buffer.byteLength(JSON.stringify(body), "utf8") <= 65536 &&
        isValidCleanupIdField(tokenPath);
}

function isValidSessionLogin(value: unknown): value is SessionLoginConfig {
    if (!isRecord(value)) return false;
    const { path, body, cookieName, csrfEnabled, csrfPath, csrfTokenPath, csrfHeaderName } = value;
    if (!isAllowedAuthOrigin(value.baseUrl) || !isAllowedAuthOrigin(value.csrfBaseUrl) || !isValidAutoLogin({ path, body, tokenPath: "token" }) ||
        typeof cookieName !== "string" || cookieName.length > 100 ||
        !/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(cookieName) ||
        typeof csrfEnabled !== "boolean") return false;
    if (!csrfEnabled) return [csrfPath, csrfTokenPath, csrfHeaderName].every(v => v === undefined || typeof v === "string");
    return isValidAutoLogin({ path: csrfPath, body: {}, tokenPath: csrfTokenPath }) &&
        typeof csrfHeaderName === "string" && csrfHeaderName.length <= 100 &&
        /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(csrfHeaderName) &&
        !/^(cookie|authorization|host|content-length|transfer-encoding|connection|x-request-id|content-type|upgrade|te|trailer|keep-alive|proxy-.*)$/i.test(csrfHeaderName);
}

export function isValidRequestSettings(value: JsonObject): value is JsonObject & Pick<K6TestConfig, "commonHeaders" | "generateRequestId" | "autoLogin" | "sessionLogin" | "csrf"> {
    const { commonHeaders, generateRequestId, autoLogin, accessToken, sessionLogin, csrf } = value;
    if (csrf !== undefined && (!isValidCsrf(csrf) || (isValidSessionLogin(sessionLogin) && sessionLogin.csrfEnabled))) return false;
    if (autoLogin !== undefined && (!isValidAutoLogin(autoLogin) || accessToken !== undefined)) return false;
    if (sessionLogin !== undefined && (!isValidSessionLogin(sessionLogin) || autoLogin !== undefined || accessToken !== undefined)) return false;
    if (generateRequestId !== undefined && typeof generateRequestId !== "boolean") return false;
    if (commonHeaders === undefined) return true;
    if (!isRecord(commonHeaders) || JSON.stringify(commonHeaders).length > 16000) return false;

    const names = new Set<string>();
    const entries = Object.entries(commonHeaders);
    if (entries.length > 32) return false;
    for (const [name, headerValue] of entries) {
        const normalized = name.toLowerCase();
        if (!/^[!#$%&'*+.^_`|~0-9a-z-]+$/.test(normalized) || normalized.length > 100 ||
            /^(host|content-length|transfer-encoding|connection|proxy-.*|upgrade|te|trailer|keep-alive)$/.test(normalized) ||
            names.has(normalized) || (csrf !== undefined && (normalized === "cookie" || normalized === csrf.headerName.toLowerCase())) || (generateRequestId && normalized === "x-request-id") ||
            (autoLogin !== undefined && normalized === "authorization") ||
            (sessionLogin !== undefined && (normalized === "cookie" || normalized === "authorization" ||
                (sessionLogin.csrfEnabled && normalized === sessionLogin.csrfHeaderName?.toLowerCase()))) ||
            typeof headerValue !== "string" || headerValue.length > 8192 || /[\x00-\x1f\x7f]/.test(headerValue)) {
            return false;
        }
        names.add(normalized);
    }
    return true;
}



export function isValidRelativePath(path: unknown): path is string {
    if (typeof path !== "string" || !path.startsWith("/") ||
        path.startsWith("//") || path.includes("\\") ||
        path.includes("?") || path.includes("#") || path.length > 2048 || /[\x00-\x20\x7f]/.test(path)) {
        return false;
    }
    if (/%(?:2f|5c|3f|23|0[0-9a-f]|1[0-9a-f]|7f)/i.test(path)) return false;
    if (path.split("/").some(segment => /^(?:\.|%2e){1,2}$/i.test(segment))) return false;
    return true;
}

export function isValidCleanupPath(path: unknown): path is string {
    if (!isValidRelativePath(path)) return false;
    const matches = path.match(/\{id\}/g) ?? [];
    if (matches.length !== 1) return false;
    return !/[{}]/.test(path.replace("{id}", ""));
}

export function isValidCleanupIdField(field: unknown): field is string {
    return typeof field === "string" && field.length > 0 && field.length <= 200 &&
        /^[a-zA-Z_$][a-zA-Z0-9_$]*(\.[a-zA-Z_$][a-zA-Z0-9_$]*)*$/.test(field) &&
        !field.split(".").some(part => ["__proto__", "prototype", "constructor"].includes(part));
}
export function errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : "알 수 없는 오류가 발생했습니다.";
}

export function isTestConfig(value: unknown): value is K6TestConfig {
    if (!isRecord(value)) return false;
    try { parseLoadConfig(value); parseAssertions(value.assertions); } catch { return false; }
    const { baseUrl, method, path, query, requestBody,
        uniqueFields, pathIds, pathIdParameter, pathIdMode,
        autoCleanup, cleanupPath, cleanupIdField, accessToken, thresholds } = value;
    return typeof baseUrl === "string" &&
        typeof method === "string" && ALLOWED_METHODS.some(m => m === method.toUpperCase()) &&
        isValidRelativePath(path) &&
        isRecord(query) && (requestBody === null || isRecord(requestBody)) &&
        Array.isArray(uniqueFields) && uniqueFields.every(f => typeof f === "string" && f.length > 0) &&
        Array.isArray(pathIds) && pathIds.every(id => (typeof id === "string" || (typeof id === "number" && Number.isSafeInteger(id))) && String(id).trim() !== "") &&
        (pathIdMode === "same" || pathIdMode === "distributed") &&
        typeof pathIdParameter === "string" && /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(pathIdParameter) &&
        typeof autoCleanup === "boolean" && typeof cleanupPath === "string" &&
        typeof cleanupIdField === "string" &&
        (accessToken === undefined || typeof accessToken === "string") && isValidThresholds(thresholds) && isValidRequestSettings(value);
}

