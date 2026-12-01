import { getDatabase } from "./history-database.js";
import { evaluateRegression } from "./regression.js";
import { createHash } from "node:crypto";
import type { ThresholdConfig, ThresholdEvaluation } from "./thresholds.js";
import type { K6ExecutionResult } from "./runner.js";
import type { ScenarioStep } from "./scenario.js";
import type { K6TestConfig } from "./test-config.js";

export function saveTestRun(
    config: K6TestConfig,
    result: K6ExecutionResult,
    startedAt: string,
    scenario?: ScenarioStep[],
    projectId?: string,
): void {
    const kind = scenario ? "scenario" : "single";
    const target = new URL(config.baseUrl).origin;
    const requests = (scenario ?? [config]).map(({ method, path, baseUrl }) => ({ method, path, ...(baseUrl && new URL(baseUrl).origin !== target ? { origin: new URL(baseUrl).origin } : {}) }));
    const distributed = !scenario && config.pathIdMode === "distributed";
    const load = !scenario && config.method === "DELETE"
        ? { mode: "iterations" as const, iterations: config.pathIds.length, maxDuration: "3m" }
        : config.loadMode === "ramping-arrival" ? {mode:"ramping-arrival" as const, startRate:config.arrivalStartRate, rate:config.arrivalRate, maxVus:config.maxVus, up:config.rampUpDuration, hold:config.holdDuration, down:config.rampDownDuration}
        : config.loadMode === "arrival" ? {mode:"arrival" as const, duration:config.duration, rate:config.arrivalRate, maxVus:config.maxVus}
        : config.loadMode === "spike"
            ? { mode: "spike" as const, up: "1s", hold: config.holdDuration, down: "1s" }
            : config.loadMode === "stress"
            ? { mode: "stress" as const, up: config.rampUpDuration, hold: config.holdDuration, down: config.rampDownDuration }
            : config.loadMode === "ramping"
            ? { mode: "ramping" as const, up: config.rampUpDuration, hold: config.holdDuration, down: config.rampDownDuration }
            : { mode: config.loadMode === "soak" ? "soak" as const : "constant" as const, duration: config.duration };
    const vus = load.mode === "iterations" ? Math.min(config.vus, load.iterations) : config.vus;
    const loadLabel = (load.mode === "ramping" || load.mode === "spike" || load.mode === "stress")
        ? `${load.mode === "spike" ? "Spike · " : load.mode === "stress" ? "Stress · 4단계 · " : ""}${vus} VU · 증가 ${load.up} / 유지 ${load.hold} / 감소 ${load.down} · 반복 대기 ${config.sleepSeconds}초`
        : load.mode === "iterations"
            ? `${vus} VU · ${load.iterations}회 · 최대 ${load.maxDuration}`
            : load.mode === "ramping-arrival" ? `Ramping Arrival · ${load.startRate}→${load.rate}→0회/초 · ${vus}~${load.maxVus} VU · ${load.up}/${load.hold}/${load.down}`
            : load.mode === "arrival" ? `Arrival · ${load.rate}회/초 · ${vus}~${load.maxVus} VU · ${load.duration}`
            : `${load.mode === "soak" ? "Soak · " : ""}${vus} VU · ${load.duration} · 반복 대기 ${config.sleepSeconds}초`;
    const loadConfig = { ...load, vus, distributed, sleepSeconds: load.mode === "iterations" || load.mode === "arrival" || load.mode === "ramping-arrival" ? 0 : config.sleepSeconds };
    const comparisonKey = createHash("sha256").update(JSON.stringify({
        kind, target, requests, vus, load, distributed, sleepSeconds: config.sleepSeconds,
        ...((config.assertions?.length || scenario?.some(s => s.assertions?.length)) ? { assertions: config.assertions, stepAssertions: scenario?.map(s => s.assertions ?? []) } : {}),
    })).digest("hex");

    // Persist only the supported numeric criteria, never arbitrary request fields.
    const { enabled, avgMs, p95Ms, p99Ms, failureRatePercent, minRps, minTps, maxDroppedIterations } = config.thresholds;
    const thresholdConfig: ThresholdConfig = { enabled, avgMs, p95Ms, p99Ms, failureRatePercent, minRps, minTps, maxDroppedIterations };
    const thresholdEvaluation: ThresholdEvaluation = !enabled
        ? { status: "DISABLED", checks: [] }
        : result.executionStatus !== "completed" || !result.metricsAvailable
            ? { status: "UNAVAILABLE", checks: [] }
            : result.thresholdEvaluation;

    getDatabase().prepare(`
        INSERT INTO test_runs (
            run_id, kind, target, requests, started_at, finished_at, load_label, comparison_key, status, metrics, threshold_config, threshold_evaluation, load_config, execution_environment, execution_logs, server_monitoring, project_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(run_id) DO NOTHING
    `).run(
        result.runId, kind, target, JSON.stringify(requests), startedAt, new Date().toISOString(),
        loadLabel, comparisonKey, result.executionStatus, result.metricsAvailable ? JSON.stringify(result.metrics) : null,
        JSON.stringify(thresholdConfig), JSON.stringify(thresholdEvaluation), JSON.stringify(loadConfig), result.executionEnvironment ? JSON.stringify(result.executionEnvironment) : null, result.executionLogs ? JSON.stringify(result.executionLogs) : null,
        serializeMonitoring(result.monitoring), projectId ?? null,
    );
}

// Persist only normalized summaries and projected chart points, not raw samples or credentials.
export function serializeMonitoring(m: K6ExecutionResult["monitoring"]): string | null {
    if (!m) return null;
    const summary = ({kubernetes,nginx,apache,custom,linux,windows,docker,rabbitmq,memcached,kafka,redis,mongodb,mssql,oracle,mysql,postgres,tomcat,hikari,cpuThreads,gc,memory,failures,attempts,intervalSeconds,timeline,timelineTruncated}: Omit<NonNullable<K6ExecutionResult["monitoring"]>, "samples" | "targets">) => ({kubernetes,nginx,apache,custom,linux,windows,docker,rabbitmq,memcached,kafka,redis,mongodb,mssql,oracle,mysql,postgres,tomcat,hikari,cpuThreads,gc,memory,failures,attempts,intervalSeconds,timeline,timelineTruncated});
    return JSON.stringify({...summary(m), ...(m.targets === undefined ? {} : {targets: m.targets.map(t => ({targetId:t.targetId,name:t.name,adapter:t.adapter,provider:t.provider,rules:t.rules,...summary(t)}))})});
}
interface HistoryRow {
    server_monitoring?: string | null;
    project_id?: string | null;
    id: number;
    run_id: string;
    kind: "single" | "scenario";
    target: string;
    requests: string;
    started_at: string;
    finished_at: string;
    load_label: string;
    load_config: string | null;
    execution_environment: string | null;
    execution_logs?: string | null;
    comparison_key: string;
    status: K6ExecutionResult["executionStatus"];
    metrics: string | null;
    threshold_config: string | null;
    threshold_evaluation: string | null;
}

export function getTestHistory(before?: number, query = "", comparable = false, kind?: HistoryRow["kind"], status?: HistoryRow["status"]) {
    const limit = 30;
    const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const searchable = `lower(concat_ws(' ', run_id, target, requests, load_label, started_at,
        datetime(started_at, 'localtime'), kind,
        CASE kind WHEN 'single' THEN '단일 API' ELSE '시나리오' END))`;
    const matches = terms.map(() => ` AND instr(${searchable}, ?) > 0`).join("");
    const completed = comparable ? " AND status = 'completed' AND metrics IS NOT NULL" : "";
    const filters = `${kind ? " AND kind = ?" : ""}${status ? " AND status = ?" : ""}`;
    const rows = getDatabase().prepare(`
        SELECT id, project_id, run_id, kind, target, requests, started_at, finished_at, load_label, load_config, execution_environment, comparison_key, status, metrics, threshold_config, threshold_evaluation FROM test_runs WHERE id < ?${completed}${matches}${filters} ORDER BY id DESC LIMIT ?
    `).all(before ?? Number.MAX_SAFE_INTEGER, ...terms, ...(kind ? [kind] : []), ...(status ? [status] : []), limit + 1) as unknown as HistoryRow[];
    const runs = rows.slice(0, limit).map(toHistoryRun);
    return { runs, nextBefore: rows.length > limit ? rows[limit - 1].id : null };
}

function toHistoryRun(row: HistoryRow) {
    return {
        cursor: row.id,
        projectId: row.project_id ?? null,
        runId: row.run_id,
        kind: row.kind,
        target: row.target,
        requests: JSON.parse(row.requests) as Array<{ method: string; path: string }>,
        startedAt: row.started_at,
        finishedAt: row.finished_at,
        loadLabel: row.load_label,
        loadConfig: row.load_config == null ? null : JSON.parse(row.load_config),
        executionEnvironment: row.execution_environment == null ? null : JSON.parse(row.execution_environment) as K6ExecutionResult["executionEnvironment"],
        comparisonKey: row.comparison_key,
        status: row.status,
        thresholds: row.threshold_config === null ? null : JSON.parse(row.threshold_config) as ThresholdConfig,
        thresholdEvaluation: row.threshold_evaluation === null ? null : JSON.parse(row.threshold_evaluation) as ThresholdEvaluation,
        metrics: row.metrics === null ? null : JSON.parse(row.metrics) as K6ExecutionResult["metrics"],
    };
}

export function getTestRun(runId: string) {
    const row = getDatabase().prepare("SELECT * FROM test_runs WHERE run_id = ?").get(runId) as unknown as HistoryRow | undefined;
    if (!row) return null;
    const run = toHistoryRun(row);
    const baseline = row.status === "completed" && run.metrics ? getDatabase().prepare(`SELECT * FROM test_runs WHERE comparison_key = ? AND status = 'completed' AND metrics IS NOT NULL AND id < ? AND finished_at <= ? ORDER BY id DESC LIMIT 1`).get(row.comparison_key, row.id, row.started_at) as unknown as HistoryRow | undefined : undefined;
    const previous = baseline ? toHistoryRun(baseline) : null;
    const regression = previous?.metrics && run.metrics ? { ...evaluateRegression(previous.metrics, run.metrics), baselineRunId: previous.runId, baselineStartedAt: previous.startedAt } : {status: "UNAVAILABLE", checks: [], baselineRunId: null, reason: row.status !== "completed" || !run.metrics ? "INCOMPLETE" : "NO_BASELINE"};
    return {...run, regression, monitoring: row.server_monitoring ? JSON.parse(row.server_monitoring) : null, executionLogs: row.execution_logs ? JSON.parse(row.execution_logs) as K6ExecutionResult["executionLogs"] : null};
}

export function deleteTestRuns(runIds: string[]): number {
    const db = getDatabase();
    db.exec("BEGIN IMMEDIATE");
    try {
        const statement = db.prepare("DELETE FROM test_runs WHERE run_id = ?");
        let deleted = 0;
        for (const id of runIds) deleted += Number(statement.run(id).changes);
        db.exec("COMMIT");
        return deleted;
    } catch (error) {
        db.exec("ROLLBACK");
        throw error;
    }
}
