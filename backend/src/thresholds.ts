import type { K6Metrics } from "./runner.js";

export type ThresholdConfig = { enabled: boolean; p95Ms?: number; avgMs?: number; p99Ms?: number; failureRatePercent?: number; minRps?: number; minTps?: number; maxDroppedIterations?: number };

export function isValidThresholds(value: unknown): value is ThresholdConfig {
    if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
    const record = value as Record<string, unknown>;
    const fields = [[record.avgMs,600000],[record.p99Ms,600000],[record.p95Ms,600000],[record.failureRatePercent,100],[record.minRps,1000000],[record.minTps,1000000],[record.maxDroppedIterations,1000000000]] as const;
    return typeof record.enabled === "boolean" && (!record.enabled || fields.some(([v])=>v!==undefined)) && fields.every(([v,max],index)=>v===undefined || (typeof v === "number" && Number.isFinite(v) && (index === 3 || index === 6 ? v>=0 : v>0) && v<=max && (index !== 6 || Number.isInteger(v))));
}

export function buildK6Thresholds(thresholds: ThresholdConfig): Record<string, string[]> {
    return {
        "http_reqs{phase:load}": [], "http_req_duration{phase:load}": [], "http_req_failed{phase:load}": [],
        "http_reqs{phase:csrf}": [], "http_req_duration{phase:csrf}": [], "http_req_failed{phase:csrf}": [],
        ...(thresholds.enabled ? {
        "http_req_duration{phase:load}": [...(thresholds.p95Ms === undefined ? [] : [`p(95)<=${thresholds.p95Ms}`]), ...(thresholds.avgMs === undefined ? [] : [`avg<=${thresholds.avgMs}`]), ...(thresholds.p99Ms === undefined ? [] : [`p(99)<=${thresholds.p99Ms}`])],
        "http_req_failed{phase:load}": thresholds.failureRatePercent === undefined ? [] : [`rate<=${thresholds.failureRatePercent / 100}`],
        "http_reqs{phase:load}": thresholds.minRps === undefined ? [] : [`rate>=${thresholds.minRps}`],
    } : {}),
    };
}

export interface ThresholdEvaluation {
    status: "PASS" | "FAIL" | "UNAVAILABLE" | "DISABLED";
    checks: Array<{ key: "avg" | "p99" | "p95" | "failureRate" | "rps" | "tps" | "droppedIterations"; label: string; operator: "<=" | "<" | ">="; target: number; actual: number; passed: boolean }>;
}

export function evaluateThresholds(config: { thresholds: ThresholdConfig }, metrics: K6Metrics, available: boolean, cancelled: boolean): ThresholdEvaluation {
    if (!config.thresholds.enabled) return { status: "DISABLED", checks: [] };
    if (!available || cancelled) return { status: "UNAVAILABLE", checks: [] };
    const t = config.thresholds;
    if (metrics.totalRequests === 0 && [t.p95Ms,t.avgMs,t.p99Ms,t.failureRatePercent,t.minRps,t.minTps].some(v=>v!==undefined)) return { status: "UNAVAILABLE", checks: [] };
    const checks: ThresholdEvaluation["checks"] = [];
    if (t.p95Ms !== undefined) checks.push({key:"p95",label:"P95 응답 시간",operator:"<=",target:t.p95Ms,actual:metrics.p95ResponseTime,passed:metrics.p95ResponseTime<=t.p95Ms});
    if (t.failureRatePercent !== undefined) checks.push({key:"failureRate",label:"HTTP 실패율",operator:"<=",target:t.failureRatePercent,actual:metrics.failureRate,passed:metrics.failureRate<=t.failureRatePercent});
    if (t.minRps !== undefined) checks.push({key:"rps",label:"평균 RPS",operator:">=",target:t.minRps,actual:metrics.rps,passed:metrics.rps>=t.minRps});
    if (t.avgMs !== undefined) {
        checks.push({ key: "avg", label: "평균 응답 시간", operator: "<=", target: t.avgMs, actual: metrics.avgResponseTime, passed: metrics.avgResponseTime <= t.avgMs });
    }
    if (t.p99Ms !== undefined) {
        if (metrics.p99ResponseTime === undefined || !Number.isFinite(metrics.p99ResponseTime)) return { status: "UNAVAILABLE", checks: [] };
        checks.push({ key: "p99", label: "P99 응답 시간", operator: "<=", target: t.p99Ms, actual: metrics.p99ResponseTime, passed: metrics.p99ResponseTime <= t.p99Ms });
    }
    if (t.minTps !== undefined) {
        if (metrics.successfulTps === undefined) return { status: "UNAVAILABLE", checks: [] };
        checks.push({ key: "tps", label: "성공 TPS", operator: ">=", target: t.minTps, actual: metrics.successfulTps, passed: metrics.successfulTps >= t.minTps });
    }
    if (t.maxDroppedIterations !== undefined) {
        const actual = metrics.droppedIterations;
        if (actual === undefined || !Number.isSafeInteger(actual) || actual < 0) return { status: "UNAVAILABLE", checks: [] };
        checks.push({key:"droppedIterations",label:"미실행 반복 횟수",operator:"<=",target:t.maxDroppedIterations,actual,passed:actual<=t.maxDroppedIterations});
    }
    if (!checks.length) return { status: "DISABLED", checks: [] };
    return { status: checks.every(c => c.passed) ? "PASS" : "FAIL", checks };
}

