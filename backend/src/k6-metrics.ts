import { createReadStream } from "node:fs";
import { createInterface } from "node:readline";
type JsonRecord = Record<string, unknown>;
function isRecord(value: unknown): value is JsonRecord { return value !== null && typeof value === "object" && !Array.isArray(value); }
interface MetricValues {
    values?: MetricValues;
    count?: number;
    rate?: number;
    avg?: number;
    "p(95)"?: number;
    "p(99)"?: number;
    value?: number;
    passes?: number;
    fails?: number;
}

export interface K6Summary {
    metrics?: Record<string, MetricValues>;
}

export type StatusCounts = Record<string, number>;
interface HttpAnalysis { statuses: StatusCounts; errors: StatusCounts; steps: Record<string, StatusCounts>; }
function newHttpAnalysis(): HttpAnalysis { return { statuses: {}, errors: {}, steps: {} }; }
export function increment(counts: StatusCounts, key: string, value: number) { counts[key] = (counts[key] ?? 0) + value; }
export function isLoadPoint(data: JsonRecord): boolean { return isRecord(data.tags) && data.tags.phase === "load"; }
function recordHttp(analysis: HttpAnalysis, data: JsonRecord, value: number): string {
    const tags = isRecord(data.tags) ? data.tags : {};
    const raw = String(tags.status ?? "");
    const status = /^(0|[1-5][0-9]{2})$/.test(raw) ? raw : "unknown";
    increment(analysis.statuses, status, value);
    const step = /^scenario_step_([1-9][0-9]?)$/.exec(String(tags.name ?? ""));
    if (step && Number(step[1]) <= 50) increment(analysis.steps[step[1]] ??= {}, status, value);
    const errorCode = String(tags.error_code ?? "");
    if (status === "0" || /^[45]/.test(status)) increment(analysis.errors, status + ":" + (/^[0-9]{1,6}$/.test(errorCode) ? errorCode : "unknown"), value);
    return status;
}
export async function readHttpAnalysis(filePath: string): Promise<HttpAnalysis> {
    const analysis = newHttpAnalysis();
    const input = createReadStream(filePath, {encoding: "utf8"});
    const lines = createInterface({input, crlfDelay: Infinity});
    try { for await (const line of lines) {
        let item: unknown; try { item = JSON.parse(line); } catch { continue; }
        if (isRecord(item) && item.type === "Point" && item.metric === "http_reqs" && isRecord(item.data) && typeof item.data.value === "number" && Number.isFinite(item.data.value) && isLoadPoint(item.data)) recordHttp(analysis, item.data, item.data.value);
    } } finally { lines.close(); input.destroy(); }
    return analysis;
}

export interface K6Metrics {
    droppedIterations?: number;
    iterations?: number;
    csrfRequests?: number;
    httpAnalysis?: HttpAnalysis;
    totalTransactions?: number;
    successfulTransactions?: number;
    failedTransactions?: number;
    tps?: number;
    successfulTps?: number;
    transactionSuccessRate?: number;
    assertionPassed?: number;
    assertionFailed?: number;
    assertionFailureRate?: number;
    totalRequests: number;
    rps: number;
    avgResponseTime: number;
    p95ResponseTime: number;
    p99ResponseTime?: number;
    failureRate: number;
}
export function metricValues(value: K6Summary["metrics"], key: string): MetricValues {
    const entry = value?.[key];
    if (!entry) return {};
    if ("values" in entry) return entry.values ?? {};
    return entry;
}


function transactionMetrics(ok: number, fail: number, okRate: number, failRate: number) {
    const total = ok + fail;
    return { totalTransactions: total, successfulTransactions: ok, failedTransactions: fail,
        tps: Number((okRate + failRate).toFixed(2)), successfulTps: Number(okRate.toFixed(2)),
        transactionSuccessRate: total ? Number((ok / total * 100).toFixed(2)) : undefined };
}
export function extractMetrics(summary: K6Summary): K6Metrics {
    const metrics = summary.metrics;
    const requests = metricValues(metrics, "http_reqs{phase:load}");
    const duration = metricValues(metrics, "http_req_duration{phase:load}");
    const failed = metricValues(metrics, "http_req_failed{phase:load}");

    const failureRate =
        failed.rate ??
        failed.value ??
        (
            failed.passes != null &&
            failed.fails != null
                ? failed.passes /
                (failed.passes + failed.fails || 1)
                : 0
        );

    const ok = metricValues(metrics, "transaction_succeeded");
    const fail = metricValues(metrics, "transaction_failed");
    const ap = metricValues(metrics, "assertion_passed").count ?? 0;
    const af = metricValues(metrics, "assertion_failed").count ?? 0;
    return {
        ...(ap + af > 0 ? { assertionPassed: ap, assertionFailed: af, assertionFailureRate: af / (ap + af) * 100 } : {}),
        ...transactionMetrics(ok.count ?? 0, fail.count ?? 0, ok.rate ?? 0, fail.rate ?? 0),
        droppedIterations: metricValues(metrics, "dropped_iterations").count ?? 0,
        iterations: metricValues(metrics, "iterations").count,
        csrfRequests: metricValues(metrics, "http_reqs{phase:csrf}").count ?? 0,
        totalRequests: requests.count ?? 0,
        rps: Number(
            (requests.rate ?? 0).toFixed(2)
        ),
        avgResponseTime: Number(
            (duration.avg ?? 0).toFixed(2)
        ),
        p95ResponseTime: Number(
            (duration["p(95)"] ?? 0).toFixed(2)
        ),
        p99ResponseTime: typeof duration["p(99)"] === "number" && Number.isFinite(duration["p(99)"]) ? Number(duration["p(99)"].toFixed(2)) : undefined,
        failureRate: failureRate * 100,
    };
}

// k6 --out json 파일은 JSON 배열이 아닌 줄 단위 JSON(JSONL)입니다.
// 강제 종료로 summary가 생성되지 않았을 때 이미 기록된 샘플을 집계합니다.
// p95 계산에 사용하는 샘플은 메모리 보호를 위해 최대 200,000개로 제한합니다.
const MAX_DURATION_SAMPLES = 200_000;

export async function extractMetricsFromJsonStream(
    filePath: string,
    elapsedSeconds: number
): Promise<K6Metrics | null> {
    let droppedIterations = 0, iterations = 0;
    let totalRequests = 0;
    let csrfRequests = 0;
    let txOk = 0, txFail = 0, ap = 0, af = 0;
    let durationCount = 0;
    let durationSum = 0;
    let failureCount = 0;
    let failureSamples = 0;
    const durations: number[] = [];

    const input = createReadStream(filePath, { encoding: "utf8" });
    const lines = createInterface({ input, crlfDelay: Infinity });

    try {
        for await (const line of lines) {
            if (!line.trim()) continue;
            let item: unknown;
            try {
                item = JSON.parse(line);
            } catch {
                // 프로세스가 종료되면서 마지막 JSON 줄이 잘릴 수 있습니다.
                continue;
            }
            if (!isRecord(item) || item.type !== "Point" || !isRecord(item.data)) continue;
            const value = item.data.value;
            if (typeof value !== "number" || !Number.isFinite(value)) continue;

            if (item.metric === "http_reqs" && isRecord(item.data.tags) && item.data.tags.phase === "csrf") csrfRequests += value;
            if (typeof item.metric === "string" && item.metric.startsWith("http_") && !isLoadPoint(item.data)) continue;
            if (item.metric === "dropped_iterations") droppedIterations += value;
            else if (item.metric === "iterations") iterations += value;
            else if (item.metric === "assertion_passed") ap += value;
            else if (item.metric === "assertion_failed") af += value;
            else if (item.metric === "transaction_succeeded") txOk += value;
            else if (item.metric === "transaction_failed") txFail += value;
            else if (item.metric === "http_reqs") {
                totalRequests += value;
            } else if (item.metric === "http_req_duration") {
                durationCount++;
                durationSum += value;
                if (durations.length < MAX_DURATION_SAMPLES) {
                    durations.push(value);
                } else {
                    // Reservoir sampling으로 p95 표본을 메모리 상한 내에서 유지합니다.
                    const index = Math.floor(Math.random() * durationCount);
                    if (index < MAX_DURATION_SAMPLES) durations[index] = value;
                }
            } else if (item.metric === "http_req_failed") {
                failureSamples++;
                if (value > 0) failureCount++;
            }
        }
    } finally {
        lines.close();
        input.destroy();
    }

    if (ap === 0 && af === 0 && droppedIterations === 0 && iterations === 0 && totalRequests === 0 && durationCount === 0 && failureSamples === 0 && csrfRequests === 0 && txOk === 0 && txFail === 0) {
        return null;
    }

    durations.sort((a, b) => a - b);
    const p95Index = Math.max(0, Math.ceil(durations.length * 0.95) - 1);
    return {
        ...(ap + af > 0 ? { assertionPassed: ap, assertionFailed: af, assertionFailureRate: af / (ap + af) * 100 } : {}),
        ...transactionMetrics(txOk, txFail, txOk / Math.max(elapsedSeconds, .001), txFail / Math.max(elapsedSeconds, .001)),
        droppedIterations, iterations,
        csrfRequests,
        totalRequests,
        rps: Number((totalRequests / Math.max(elapsedSeconds, 0.001)).toFixed(2)),
        avgResponseTime: Number((durationCount ? durationSum / durationCount : 0).toFixed(2)),
        p95ResponseTime: Number((durations[p95Index] ?? 0).toFixed(2)),
        p99ResponseTime: durations.length ? Number(durations[Math.ceil(durations.length * .99) - 1].toFixed(2)) : undefined,
        failureRate: failureSamples ? (failureCount / failureSamples) * 100 : 0,
    };
}

