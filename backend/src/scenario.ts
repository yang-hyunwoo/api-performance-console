import { parseLoadConfig, buildLoadOptions, type LoadConfig } from "./load-config.js";
import { assertionScript, parseAssertions, type Assertion } from "./assertions.js";
import { buildK6Thresholds } from "./thresholds.js";
import { requestHeadersScript } from "./auth/k6-headers.js";
import type { K6TestConfig } from "./test-config.js";

export interface ScenarioStep {
    assertions?: Assertion[];
    baseUrl?: string;
    method: K6TestConfig["method"];
    path: string;
    query: Record<string, string>;
    headers: Record<string, string>;
    body: Record<string, unknown> | null;
    uniqueFields: string[];
    extract: Record<string, string>;
}

const variableName = "[a-zA-Z_$][\\w$]*";
const variablePath = variableName + "(?:\\." + variableName + ")*";
const identifier = new RegExp("^" + variableName + "$");
const jsonPath = new RegExp("^" + variablePath + "$");
const references = new RegExp("\\$\\{(" + variablePath + ")\\}", "g");

function isRecord(value: unknown): value is Record<string, unknown> {
    return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isStringRecord(value: unknown): value is Record<string, string> {
    return isRecord(value) && Object.values(value).every(item => typeof item === "string");
}

function validateReferences(value: unknown, available: Set<string>): void {
    if (typeof value === "string") {
        const remaining = value.replace(references, (_, reference: string) => {
            if (!available.has(reference.split(".")[0])) {
                throw new Error("이전 단계에 없는 변수: " + reference);
            }
            return "";
        });
        if (remaining.includes("${")) throw new Error("변수 참조 형식을 확인해주세요.");
    } else if (Array.isArray(value)) {
        for (const item of value) validateReferences(item, available);
    } else if (isRecord(value)) {
        for (const item of Object.values(value)) validateReferences(item, available);
    }
}

export function parseScenario(
    raw: unknown,
    isAllowedTarget: (url: URL) => boolean,
    isValidPath: (path: unknown) => path is string,
    methods: readonly K6TestConfig["method"][],
): LoadConfig & { baseUrl: string; steps: ScenarioStep[] } {
    if (!isRecord(raw) || typeof raw.baseUrl !== "string") throw new Error("Base URL을 입력해주세요.");
    const url = new URL(raw.baseUrl);
    if (!isAllowedTarget(url)) throw new Error("허용되지 않은 테스트 Origin입니다. 허용 서버 관리에서 등록해주세요.");

    const load = parseLoadConfig(raw);
    const { steps } = raw;
    if (!Array.isArray(steps) || steps.length < 1 || steps.length > 50) {
        throw new Error("시나리오에 1~50개 API를 추가해주세요.");
    }

    const available = new Set<string>();
    const parsedSteps = steps.map((step: unknown, index): ScenarioStep => {
        try {
            if (!isRecord(step)) throw new Error("단계 설정을 확인해주세요.");
            const method = methods.find(candidate => candidate === step.method);
            const { path, query, headers, body, uniqueFields, extract } = step;
            if (!method || !isValidPath(path) || !isStringRecord(query) || !isStringRecord(headers) ||
                (body !== null && !isRecord(body)) || !isStringRecord(extract) ||
                !Array.isArray(uniqueFields) || !uniqueFields.every(field => typeof field === "string")) {
                throw new Error("메서드, 요청 경로, 헤더 및 본문을 확인해주세요.");
            }
            if (Object.keys(headers).some(name => /^(host|content-length|transfer-encoding|connection)$/i.test(name))) {
                throw new Error("Host 및 연결 제어 헤더는 설정할 수 없습니다.");
            }
            validateReferences([path, query, headers, body], available);
            if (/[{}]/.test(path.replace(references, ""))) {
                throw new Error("모든 Path 파라미터를 입력해주세요.");
            }
            for (const [name, path] of Object.entries(extract)) {
                if (!identifier.test(name) || !jsonPath.test(path)) {
                    throw new Error("응답 변수명과 JSON 경로를 확인해주세요.");
                }
                available.add(name);
            }
            const target = new URL(typeof step.baseUrl === "string" ? step.baseUrl : url.origin);
            if (!isAllowedTarget(target) || target.pathname !== "/" || target.search || target.hash) throw new Error("허용되지 않은 단계 Origin입니다.");
            return { baseUrl: target.origin, method, path, query, headers, body, uniqueFields, extract, assertions: parseAssertions(step.assertions) };
        } catch (error) {
            throw new Error(`단계 ${index + 1}: ${error instanceof Error ? error.message : String(error)}`);
        }
    });
    return { baseUrl: url.origin, ...load, steps: parsedSteps };
}

export const stepOutcomes = ["succeeded", "http_failed", "extraction_failed", "assertion_failed", "skipped", "request_failed"] as const;

export function generateScenarioScript(
    baseUrl: string,
    vus: number,
    duration: string,
    steps: ScenarioStep[],
    runId: string,
    sleepSeconds: number,
    thresholds: K6TestConfig["thresholds"] = { enabled: false },
    load: LoadConfig = parseLoadConfig({vus,duration,sleepSeconds}),
): string {
    const k6Thresholds = buildK6Thresholds(thresholds);
    return String.raw`
import { sleep } from "k6";
import http from "k6/http";
http.setResponseCallback(http.expectedStatuses({ min: 200, max: 299 }));
import exec from "k6/execution";
import { Counter } from "k6/metrics";

${assertionScript}
const txSuccess = new Counter("transaction_succeeded");
const txFailure = new Counter("transaction_failed");
const BASE_URL = ${JSON.stringify(baseUrl)};
const RUN_ID = ${JSON.stringify(runId)};
const SLEEP_SECONDS = ${sleepSeconds};
const STEPS = JSON.parse(${JSON.stringify(JSON.stringify(steps.map(({ headers, assertions, ...step }) => step)))});
const HEADERS = JSON.parse(__ENV.SCENARIO_HEADERS);
const STEP_ASSERTIONS = JSON.parse(__ENV.RESPONSE_ASSERTIONS || "[]");
${requestHeadersScript}
const REFERENCE = ${references};
const OUTCOMES = ${JSON.stringify(stepOutcomes)};
const counters = STEPS.map((_, index) => Object.fromEntries(
    OUTCOMES.map(outcome => [outcome, new Counter("scenario_step_" + (index + 1) + "_" + outcome)])
));

export const options = { ...${JSON.stringify(buildLoadOptions(load))}, maxRedirects: 0, summaryTrendStats: ["avg", "min", "med", "max", "p(90)", "p(95)", "p(99)"], thresholds: ${JSON.stringify(k6Thresholds)} };

function getPath(root, path) {
    for (const name of path.split(".")) {
        if (root === null || typeof root !== "object" || !Object.prototype.hasOwnProperty.call(root, name)) return undefined;
        root = root[name];
    }
    return root;
}

class MissingVariable extends Error {}

function resolveText(text, variables, mode) {
    return text.replace(REFERENCE, (_, name) => {
        const value = getPath(variables, name);
        if (value === undefined || value === null) throw new MissingVariable(name);
        if (typeof value === "object") throw new Error("A scalar value is required");
        if (mode === "path") {
            const segment = String(value);
            if (!segment || segment === "." || segment === ".." || /[\/\\%]/.test(segment)) {
                throw new Error("Invalid path segment");
            }
            return encodeURIComponent(segment);
        }
        return String(value);
    });
}

function resolveBody(value, variables) {
    if (typeof value === "string") {
        const match = value.match(/^\$\{([^}]+)\}$/);
        if (match) {
            const resolved = getPath(variables, match[1]);
            if (resolved === undefined || resolved === null) throw new MissingVariable(match[1]);
            return resolved;
        }
        return resolveText(value, variables);
    }
    if (Array.isArray(value)) return value.map(item => resolveBody(item, variables));
    if (value && typeof value === "object") {
        return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, resolveBody(item, variables)]));
    }
    return value;
}

export default function () {
    let txOk = true;
    const variables = Object.create(null);
    const jars = Object.create(null);
    const multiOrigin = STEPS.some(step => (step.baseUrl || BASE_URL) !== BASE_URL);
    for (let index = 0; index < STEPS.length; index++) {
        const step = STEPS[index];
        const outcomes = counters[index];
        const extracted = Object.entries(step.extract);
        let outcome = "request_failed";
        try {
            const path = resolveText(step.path, variables, "path");
            if (!path.startsWith("/") || path.startsWith("//")) throw new Error("Invalid request path");
            const query = Object.entries(step.query).map(([key, value]) =>
                encodeURIComponent(key) + "=" + encodeURIComponent(resolveText(value, variables))
            ).join("&");
            const stepHeaders = Object.fromEntries(Object.entries(HEADERS[index]).map(([key, value]) =>
                [key.toLowerCase(), resolveText(value, variables)]
            ));
            const origin = step.baseUrl || BASE_URL;
            const headers = { ...(origin === BASE_URL ? COMMON_HEADERS : {}), ...stepHeaders };
            if (multiOrigin && !jars[origin]) jars[origin] = new http.CookieJar();
            if (__ENV.GENERATE_REQUEST_ID === "1" && !Object.hasOwn(stepHeaders, "x-request-id")) {
                headers["x-request-id"] = crypto.randomUUID();
            }
            const body = resolveBody(step.body, variables);
            if (body !== null) {
                if (!Object.keys(headers).some(key => key.toLowerCase() === "content-type")) {
                    headers["Content-Type"] = "application/json";
                }
                for (const field of step.uniqueFields) {
                    if (!Object.prototype.hasOwnProperty.call(body, field)) continue;
                    const value = body[field];
                    if (typeof value === "string") body[field] = value + "_" + RUN_ID + "_" + exec.scenario.iterationInTest;
                    else if (typeof value === "number" && Number.isSafeInteger(value + exec.scenario.iterationInTest)) {
                        body[field] = value + exec.scenario.iterationInTest;
                    }
                }
            }
            if (origin === BASE_URL || (CSRF && (CSRF.targetOrigins || []).includes(origin))) applyCsrf(step.method, origin, path, headers, multiOrigin ? jars[origin] : http.cookieJar());
            const response = http.request(step.method, origin + path + (query ? "?" + query : ""),
                body === null ? null : JSON.stringify(body), {
                    headers, ...(multiOrigin ? { jar: jars[origin] } : {}), redirects: 0, responseType: (extracted.length || (STEP_ASSERTIONS[index] || []).some(r => r.kind !== "status")) ? "text" : "none",
                    tags: { phase: "load", name: "scenario_step_" + (index + 1) },
                });
            checkAuthenticationResponse(response);
            const assertionsOk = validateResponse(response, STEP_ASSERTIONS[index] || []);
            if (response.status < 200 || response.status >= 300) {
                outcome = "http_failed";
            } else if (!assertionsOk) {
                outcome = "assertion_failed";
            } else {
                outcome = "succeeded";
                if (extracted.length) {
                    outcome = "extraction_failed";
                    const json = response.json();
                    const values = extracted.map(([name, path]) => [name, getPath(json, path)]);
                    if (values.every(([, value]) => value !== null && value !== undefined && value !== "")) {
                        outcome = "succeeded";
                        for (const [name, value] of values) variables[name] = value;
                    }
                }
            }
        } catch (error) {
            if (error instanceof MissingVariable) outcome = "skipped";
        } finally {
            if (outcome !== "succeeded") {
                txOk = false;
                for (const [name] of extracted) delete variables[name];
            }
            outcomes[outcome].add(1);
        }
    }
    (txOk ? txSuccess : txFailure).add(1);
    if (SLEEP_SECONDS > 0) sleep(SLEEP_SECONDS);
}
`;
}
