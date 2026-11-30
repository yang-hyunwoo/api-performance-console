import PageHeader from "../components/common/PageHeader";
import { HttpAnalysisPanel, type HttpAnalysis } from "./SingleApiTestPage";
import { useEffect, useRef, useState } from "react";
import "./SingleApiTestPage.css";
import "./TestHistoryPage.css";

const HISTORY_URL = "http://127.0.0.1:4000/api/tests/history";
const dateFormat = new Intl.DateTimeFormat("ko-KR", {
    year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit",
});
const dateOnly = new Intl.DateTimeFormat("ko-KR", { year: "numeric", month: "2-digit", day: "2-digit" });
const timeOnly = new Intl.DateTimeFormat("ko-KR", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
const kindLabels = { single: "단일 API", scenario: "시나리오" };
const statusLabels = { completed: "완료", cancelled: "중지", error: "오류" };

interface HistoryRun {
    cursor: number;
    runId: string;
    kind: "single" | "scenario";
    target: string;
    requests: Array<{ method: string; path: string; origin?: string }>;
    startedAt: string;
    loadLabel: string;
    comparisonKey: string;
    status: keyof typeof statusLabels;
    metrics: {
        httpAnalysis?: HttpAnalysis;
        rps: number;
        tps?: number;
        successfulTps?: number;
        p95ResponseTime: number;
        failureRate: number;
    } | null;
}

interface HistoryPage {
    runs: HistoryRun[];
    nextBefore: number | null;
}

const compareMetrics = [
    { key: "tps", label: "평균 TPS", unit: "", deltaUnit: "" },
    { key: "successfulTps", label: "성공 TPS", unit: "", deltaUnit: "" },
    { key: "rps", label: "평균 RPS", unit: "", deltaUnit: "" },
    { key: "p95ResponseTime", label: "P95 응답 시간", unit: " ms", deltaUnit: " ms" },
    { key: "failureRate", label: "HTTP 실패율", unit: "%", deltaUnit: "%p" },
] as const;

async function readHistory(before?: number, signal?: AbortSignal, query = "", comparable = false, kind = "", status = ""): Promise<HistoryPage> {
    const url = new URL(HISTORY_URL);
    if (before !== undefined) url.searchParams.set("before", String(before));
    if (query) url.searchParams.set("q", query);
    if (comparable) url.searchParams.set("comparable", "1");
    if (kind) url.searchParams.set("kind", kind);
    if (status) url.searchParams.set("status", status);
    const response = await fetch(url, { signal });
    if (!response.ok) throw new Error("테스트 이력을 불러오지 못했습니다.");
    return response.json() as Promise<HistoryPage>;
}

function requestLabel(run: HistoryRun) {
    return run.requests.map(({ method, path, origin }) => method + " " + (origin ?? "") + path).join(" → ");
}

function runLabel(run: HistoryRun) {
    const date = dateFormat.format(new Date(run.startedAt));
    const first = run.requests[0];

    if (!first) {
        return `${date} · ${kindLabels[run.kind]}`;
    }

    const request = `${first.method} ${first.path}`;
    const shortRequest = request.length > 45
        ? request.slice(0, 42) + "..."
        : request;

    if (run.kind === "scenario") {
        return `${date} · [시나리오 ${run.requests.length}단계] ${shortRequest}`;
    }

    return `${date} · ${shortRequest}`;
}

function useRunSearch(query: string, before?: number, enabled = true) {
    const key = `${before ?? ""}:${query}`;
    const [result, setResult] = useState<{ key: string; page: HistoryPage | null }>();
    const [recent, setRecent] = useState<{ before?: number; runs: HistoryRun[] }>();

    useEffect(() => {
        if (!enabled) return;
        const controller = new AbortController();
        const timer = window.setTimeout(() => {
            void readHistory(before, controller.signal, query, true).then(page => {
                if (controller.signal.aborted) return;
                setResult({ key, page });
                if (!query) setRecent({ before, runs: page.runs });
            }).catch(() => {
                if (!controller.signal.aborted) setResult({ key, page: null });
            });
        }, query ? 200 : 0);
        return () => {
            window.clearTimeout(timer);
            controller.abort();
        };
    }, [before, enabled, key, query]);

    const current = result?.key === key ? result : undefined;
    return {
        runs: enabled ? current?.page?.runs ?? [] : [],
        recent: recent && recent.before === before ? recent.runs : [],
        pending: enabled && !current,
        failed: enabled && current?.page === null,
        hasMore: current?.page?.nextBefore != null,
    };
}

function searchHint(search: ReturnType<typeof useRunSearch>): string {
    if (search.pending) return "검색 중…";
    if (search.failed) return "검색하지 못했습니다. 검색어를 바꿔 다시 시도해주세요.";
    if (!search.runs.length) return "검색 결과가 없습니다.";
    if (search.hasMore) return "최신 30건을 표시합니다. 검색어를 더 구체적으로 입력해주세요.";
    return "";
}

function keepSelected(options: HistoryRun[], selected?: HistoryRun) {
    return selected && !options.some(run => run.runId === selected.runId) ? [selected, ...options] : options;
}

export default function TestHistoryPage() {
    const [runs, setRuns] = useState<HistoryRun[]>([]);
    const [nextBefore, setNextBefore] = useState<number | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [selectedRun, setSelectedRun] = useState<HistoryRun>();
    const [baselineRun, setBaselineRun] = useState<HistoryRun>();
    const [selectedQuery, setSelectedQuery] = useState("");
    const [baselineQuery, setBaselineQuery] = useState("");

    const [historyQuery, setHistoryQuery] = useState("");
    const [historyKind, setHistoryKind] = useState("");
    const [historyStatus, setHistoryStatus] = useState("");
    const [initialRuns, setInitialRuns] = useState<HistoryRun[]>([]);
    const requestRef = useRef<AbortController | null>(null);
    const [applied, setApplied] = useState({ query: "", kind: "", status: "" });
    const filtered = Boolean(applied.query || applied.kind || applied.status);
    const canReset = filtered || Boolean(historyQuery || historyKind || historyStatus);

    function applySearch(query: string, kind: string, status: string) {
        requestRef.current?.abort();
        setLoading(true);
        setRuns([]);
        setNextBefore(null);
        setError("");
        setApplied({ query: query.trim(), kind, status });
    }

    useEffect(() => {
        const controller = new AbortController();
        requestRef.current = controller;
        setLoading(true);
        setError("");
        setRuns([]);
        setNextBefore(null);
        void readHistory(undefined, controller.signal, applied.query, false, applied.kind, applied.status)
            .then(page => {
                if (controller.signal.aborted) return;
                setRuns(page.runs);
                setNextBefore(page.nextBefore);
                if (!applied.query && !applied.kind && !applied.status) setInitialRuns(page.runs);
            })
            .catch(() => {
                if (!controller.signal.aborted) setError("테스트 이력을 불러오지 못했습니다. Express 백엔드를 확인해주세요.");
            })
            .finally(() => {
                if (!controller.signal.aborted) setLoading(false);
            });
        return () => requestRef.current?.abort();
    }, [applied]);

    const selectedSearch = useRunSearch(selectedQuery.trim());
    const baselineSearch = useRunSearch(baselineQuery.trim());
    const initialized = useRef(false);

    // Initialize once from the unfiltered history; searches never change selections.
    useEffect(() => {
        if (initialized.current) return;
        const candidates = initialRuns.filter(run => run.status === "completed" && run.metrics !== null);
        if (!candidates.length) return;
        const target = candidates[0];
        const older = candidates.filter(run => run.cursor < target.cursor);
        initialized.current = true;
        setSelectedRun(previous => previous ?? target);
        setBaselineRun(previous => previous ?? older.find(run => run.comparisonKey === target.comparisonKey) ?? older[0]);
    }, [initialRuns]);

    const selected = selectedRun;
    const baseline = baselineRun;
    const comparisonOptions = keepSelected(selectedSearch.runs, selected)
        .filter(run => run.runId !== baseline?.runId);
    const baselineOptions = keepSelected(baselineSearch.runs, baseline)
        .filter(run => run.runId !== selected?.runId);
    const matchingRuns = baselineOptions.filter(run => run.comparisonKey === selected?.comparisonKey);
    const otherRuns = baselineOptions.filter(run => run.comparisonKey !== selected?.comparisonKey);
    const sameConditions = baseline !== undefined && baseline.comparisonKey === selected?.comparisonKey;
    const distinctRuns = Boolean(baseline && selected && baseline.runId !== selected.runId);
    const baselineMetrics = distinctRuns ? baseline?.metrics : null;
    const selectedMetrics = distinctRuns ? selected?.metrics : null;

    async function loadMore() {
        if (nextBefore === null || loading) return;
        const controller = new AbortController();
        requestRef.current = controller;
        setLoading(true);
        setError("");
        try {
            const page = await readHistory(nextBefore, controller.signal, applied.query, false, applied.kind, applied.status);
            if (controller.signal.aborted) return;
            setRuns(previous => [...previous, ...page.runs]);
            setNextBefore(page.nextBefore);
        } catch {
            if (!controller.signal.aborted) setError("이전 기록을 불러오지 못했습니다.");
        } finally {
            if (!controller.signal.aborted) setLoading(false);
        }
    }

    return (
        <div className="app history-page">
            <PageHeader title="테스트 이력" description="이전 실행과 RPS, TPS, P95 응답 시간, HTTP 실패율을 비교합니다." />
            <main className="container main">
                {error && <p className="request-preview-error" role="alert">{error}</p>}
                {(selected || baseline || selectedSearch.runs.length > 0 || baselineSearch.runs.length > 0) && (
                    <section className="panel history-comparison" aria-labelledby="history-comparison">
                        <h2 id="history-comparison">이전 실행과 비교</h2>
                        <div className="settings-grid history-search-grid">
                            <div className="field">
                                <label htmlFor="history-baseline-search">기준 실행 검색</label>
                                <input id="history-baseline-search" type="search" maxLength={160} value={baselineQuery}
                                       placeholder="기준이 될 실행 기록 검색"
                                       onChange={event => setBaselineQuery(event.target.value)} />
                                <label htmlFor="history-baseline">기준 실행</label>
                                <select id="history-baseline" value={baseline?.runId ?? ""} disabled={!baselineOptions.length}
                                        onChange={event => setBaselineRun(baselineOptions.find(run => run.runId === event.target.value))}>
                                    {!baseline && <option value="" disabled>{baselineOptions.length ? "기준 실행을 선택하세요" : "선택 가능한 완료 기록이 없습니다"}</option>}
                                    {matchingRuns.length > 0 && (
                                        <optgroup label="같은 조건">
                                            {matchingRuns.map(run => <option key={run.runId} value={run.runId}>{runLabel(run)}</option>)}
                                        </optgroup>
                                    )}
                                    {otherRuns.length > 0 && (
                                        <optgroup label="다른 조건">
                                            {otherRuns.map(run => <option key={run.runId} value={run.runId}>{runLabel(run)}</option>)}
                                        </optgroup>
                                    )}
                                </select>
                                {baselineQuery.trim() && <small className="muted" role="status">{searchHint(baselineSearch)}</small>}
                            </div>
                            <div className="field">
                                <label htmlFor="history-selected-search">비교할 실행 검색</label>
                                <input id="history-selected-search" type="search" maxLength={160} value={selectedQuery}
                                       placeholder="예: GET /api/records, 시나리오, 2026-11-22"
                                       onChange={event => setSelectedQuery(event.target.value)} />
                                <label htmlFor="history-selected">비교할 실행</label>
                                <select id="history-selected" value={selected?.runId ?? ""} onChange={event => {
                                    setSelectedRun(comparisonOptions.find(run => run.runId === event.target.value));
                                }}>
                                    {!selected && <option value="" disabled>비교할 실행을 선택하세요</option>}
                                    {comparisonOptions.map(run => <option key={run.runId} value={run.runId}>{runLabel(run)}</option>)}
                                </select>
                                {selectedQuery.trim() && <small className="muted" role="status">{searchHint(selectedSearch)}</small>}
                            </div>
                        </div>
                        {baseline && <p className="muted">기준 실행 · {baseline.target} · {baseline.loadLabel}</p>}
                        {selected && <p className="muted">비교 실행 · {selected.target} · {selected.loadLabel}</p>}
                        {!distinctRuns && <p className="muted">서로 다른 두 실행을 선택하세요.</p>}
                        {distinctRuns && baseline && !sameConditions && (
                            <div className="history-comparison-note">
                                <strong>실행 조건이 다릅니다. 변화량은 수치 차이로만 참고하세요.</strong>
                                <div>기준 실행 · {kindLabels[baseline.kind]} · {baseline.target} · {baseline.loadLabel}</div>
                            </div>
                        )}
                        {baselineMetrics && selectedMetrics && <div className="http-compare"><div><h3>기준 HTTP 분석</h3><HttpAnalysisPanel analysis={baselineMetrics.httpAnalysis}/></div><div><h3>비교 HTTP 분석</h3><HttpAnalysisPanel analysis={selectedMetrics.httpAnalysis}/></div></div>}
                        {baselineMetrics && selectedMetrics && (
                            <div className="history-table-scroll">
                                <table className="history-table">
                                    <thead><tr><th scope="col">지표</th><th scope="col" className="history-metric">기준</th><th scope="col" className="history-metric">비교</th><th scope="col" className="history-metric">변화</th></tr></thead>
                                    <tbody>
                                    {compareMetrics.map(metric => {
                                        const before = baselineMetrics[metric.key];
                                        const after = selectedMetrics[metric.key];
                                        const change = before === undefined || after === undefined ? null : Number((after - before).toFixed(2));
                                        const improved = change !== null && (["rps", "tps", "successfulTps"].includes(metric.key) ? change > 0 : change < 0);
                                        const changeStyle = !sameConditions || change === null || change === 0 ? "" : improved ? " history-badge--improved" : " history-badge--worse";
                                        return (
                                            <tr key={metric.key}>
                                                <th scope="row">{metric.label}</th>
                                                <td className="history-metric">{before === undefined ? "—" : before.toFixed(2) + metric.unit}</td>
                                                <td className="history-metric">{after === undefined ? "—" : after.toFixed(2) + metric.unit}</td>
                                                <td className="history-metric">
                                                        <span className={"history-badge" + changeStyle}>
                                                            {change === null ? "—" : (change > 0 ? "+" : "") + change.toFixed(2) + metric.deltaUnit}
                                                        </span>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </section>
                )}

                {
                    <section className="panel" aria-labelledby="history-runs">
                        <h2 id="history-runs">실행 기록</h2>
                        <form className="history-filters" onSubmit={event => {
                            event.preventDefault();
                            applySearch(historyQuery, historyKind, historyStatus);
                        }}>
                            <div className="field">
                                <label htmlFor="history-query">통합 검색</label>
                                <input id="history-query" type="search" maxLength={160} value={historyQuery}
                                       placeholder="API 경로, Method, 실행 날짜"
                                       onChange={event => setHistoryQuery(event.target.value)} />
                            </div>
                            <div className="field">
                                <label htmlFor="history-kind">테스트 유형</label>
                                <select id="history-kind" value={historyKind} onChange={event => setHistoryKind(event.target.value)}>
                                    <option value="">전체 유형</option>
                                    <option value="single">단일 API</option>
                                    <option value="scenario">시나리오</option>
                                </select>
                            </div>
                            <div className="field">
                                <label htmlFor="history-status">실행 상태</label>
                                <select id="history-status" value={historyStatus} onChange={event => setHistoryStatus(event.target.value)}>
                                    <option value="">전체 상태</option>
                                    <option value="completed">완료</option>
                                    <option value="cancelled">중지</option>
                                    <option value="error">오류</option>
                                </select>
                            </div>
                            <div className="history-filter-actions">
                                <button type="submit" className="history-submit">검색</button>
                                <button type="button" className="history-reset" disabled={!canReset} onClick={() => {
                                    setHistoryQuery(""); setHistoryKind(""); setHistoryStatus("");
                                    applySearch("", "", "");
                                }}>초기화</button>
                            </div>
                        </form>
                        {(loading) && <p className="muted" role="status">이력을 불러오는 중입니다.</p>}
                        {!loading && !error && runs.length === 0 && (
                            <p className="history-empty">{filtered ? "검색 조건에 맞는 실행 기록이 없습니다." : "저장된 실행 기록이 없습니다."}</p>
                        )}
                        {runs.length > 0 && (<>
                            <div className="history-table-scroll">
                                <table className="history-table">
                                    <thead><tr>
                                        <th scope="col">실행 시각</th>
                                        <th scope="col">테스트 유형</th>
                                        <th scope="col">대상과 요청</th>
                                        <th scope="col">상태</th><th scope="col">HTTP 분석</th>
                                        {compareMetrics.map(metric => <th key={metric.key} scope="col" className="history-metric">{metric.label}</th>)}
                                    </tr></thead>
                                    <tbody>
                                    {runs.map(run => (
                                        <tr key={run.runId}>
                                            <td>
                                                <time dateTime={run.startedAt}>
                                                    {dateOnly.format(new Date(run.startedAt))}
                                                    <small>{timeOnly.format(new Date(run.startedAt))}</small>
                                                </time>
                                            </td>
                                            <td>
                                                <span className={`history-badge history-badge--${run.kind}`}>{kindLabels[run.kind]}</span>
                                            </td>
                                            <th scope="row" className="history-request">
                                                {requestLabel(run)}
                                                <small>{run.target} · {run.loadLabel}</small>
                                            </th>
                                            <td><span className={`history-badge history-badge--${run.status}`}>{statusLabels[run.status]}</span></td>
                                            <td><details><summary>응답 분석</summary><HttpAnalysisPanel analysis={run.metrics?.httpAnalysis}/></details></td>
                                            {compareMetrics.map(metric => (
                                                <td key={metric.key} className="history-metric">{run.metrics?.[metric.key] === undefined ? "—" : run.metrics[metric.key]!.toFixed(2) + metric.unit}</td>
                                            ))}
                                        </tr>
                                    ))}
                                    </tbody>
                                </table>
                            </div>
                            {nextBefore !== null && (
                                <button className="history-more" type="button" disabled={loading} onClick={loadMore}>
                                    {loading ? "불러오는 중…" : "이전 기록 더 보기"}
                                </button>
                            )}
                        </>)}
                    </section>
                }
            </main>
        </div>
    );
}
