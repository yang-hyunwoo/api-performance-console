import ArchivedMonitoringPanel from "../components/common/ArchivedMonitoringPanel";
import BottleneckPanel from "../components/common/BottleneckPanel";
import type {ArchivedRunMonitoring} from "../lib/server-comparison";
import { RUNNER_URL } from "../lib/api/runner-url";
import ExecutionLogsPanel, { type ExecutionLogs } from "../components/common/ExecutionLogsPanel";
import ExecutionEnvironmentPanel, { type ExecutionEnvironment } from "../components/common/ExecutionEnvironmentPanel";
import {RegressionPanel, type Regression} from "../components/common/RegressionPanel";
import ResultExport from "../components/common/ResultExport";
import { deleteHistoryRuns } from "../lib/api/history-delete";
import { useEffect, useState } from "react";
import { Link, useParams, useNavigate } from "react-router-dom";
import PageHeader from "../components/common/PageHeader";
import { HttpAnalysisPanel } from "../components/common/TestMonitoring";
import type { HttpAnalysis } from "../types/test-monitoring";
import "./SingleApiTestPage.css";
import "./TestHistoryPage.css";
import "./TestHistoryDetailPage.css";

const metrics = [
    ["droppedIterations", "Dropped Iterations (미실행)", "회"], ["iterations", "완료 Iterations", "회"],
    ["totalRequests", "총 HTTP 요청", "건"], ["rps", "평균 RPS", ""],
    ["avgResponseTime", "평균 응답 시간", "ms"], ["p95ResponseTime", "P95 응답 시간", "ms"],
    ["assertionPassed", "응답 검증 성공", "회"], ["assertionFailed", "응답 검증 실패", "회"], ["assertionFailureRate", "응답 검증 실패율", "%"],
    ["p99ResponseTime", "P99 응답 시간", "ms"], ["failureRate", "HTTP 실패율", "%"], ["csrfRequests", "CSRF 요청", "건"],
    ["totalTransactions", "총 트랜잭션", "건"], ["successfulTransactions", "성공 트랜잭션", "건"],
    ["failedTransactions", "실패 트랜잭션", "건"], ["tps", "평균 TPS", ""],
    ["successfulTps", "성공 TPS", ""], ["transactionSuccessRate", "트랜잭션 성공률", "%"],
] as const;
type MetricKey = typeof metrics[number][0];
const criteria = [
    ["avgMs", "avg", "평균 응답 시간", "≤", "ms"],
    ["p95Ms", "p95", "P95 응답 시간", "≤", "ms"],
    ["p99Ms", "p99", "P99 응답 시간", "≤", "ms"],
    ["failureRatePercent", "failureRate", "HTTP 실패율", "≤", "%"],
    ["maxDroppedIterations", "droppedIterations", "미실행 반복 횟수", "≤", "회"],
    ["minRps", "rps", "평균 RPS", "≥", ""],
    ["minTps", "tps", "성공 TPS", "≥", ""],
] as const;
type ThresholdConfig = { enabled: boolean } & Partial<Record<typeof criteria[number][0], number>>;
type ThresholdEvaluation = { status: "PASS" | "FAIL" | "UNAVAILABLE" | "DISABLED"; checks: Array<{key: typeof criteria[number][1]; label: string; operator: "<=" | "<" | ">="; target: number; actual: number; passed: boolean}> };
const thresholdLabels = {PASS: "PASS · 통과", FAIL: "FAIL · 미충족", UNAVAILABLE: "판정 불가", DISABLED: "미사용"};
function formatThreshold(value: unknown, unit: string) {
    return typeof value === "number" && Number.isFinite(value) ? `${value.toLocaleString("ko-KR", {maximumFractionDigits: 6})}${unit ? ` ${unit}` : ""}` : "—";
}
function ThresholdHistory({config, evaluation}: {config?: ThresholdConfig | null; evaluation?: ThresholdEvaluation | null}) {
    const status = evaluation?.status;
    return <section className="panel history-threshold-panel">
        <div className="history-threshold-heading"><h2>성능 목표 판정</h2>{status && <span className={`history-threshold-status history-threshold-status--${status.toLowerCase()}`}>{thresholdLabels[status]}</span>}</div>
        {!config && !evaluation ? <p>저장된 성능 기준 및 판정 결과가 없습니다.</p> : <>
            <p className="muted">실행 당시 저장된 기준과 판정 결과입니다. 현재 설정으로 재판정하지 않습니다.</p>
            {status === "DISABLED" || config?.enabled === false ? <p>성능 기준 자동 판정을 사용하지 않았습니다.</p> : <>
                {status === "UNAVAILABLE" && <p>실행 중단 또는 측정 데이터 부족으로 판정할 수 없습니다.</p>}
                {!evaluation && <p>저장된 판정 결과가 없습니다.</p>}
                <div className="history-threshold-scroll"><table className="history-threshold-table"><thead><tr><th scope="col">성능 지표</th><th scope="col">목표</th><th scope="col">실제</th><th scope="col">판정</th></tr></thead><tbody>
                    {criteria.map(([field,key,label,operator,unit]) => {
                        const check = evaluation?.checks?.find(item => item.key === key);
                        const target = check?.target ?? config?.[field];
                        if (target === undefined) return null;
                        const op = check ? ({"<=":"≤", "<":"<", ">=":"≥"}[check.operator]) : operator;
                        const verdict = check && status !== "UNAVAILABLE" ? (check.passed ? "PASS" : "FAIL") : null;
                        return <tr key={key}><th scope="row">{label}</th><td>{op} {formatThreshold(target, unit)}</td><td>{formatThreshold(check?.actual, unit)}</td><td>{verdict ? <span className={`history-threshold-status history-threshold-status--${verdict.toLowerCase()}`}>{verdict}</span> : "—"}</td></tr>;
                    })}
                </tbody></table></div>
            </>}
        </>}
    </section>;
}
interface Detail {
    monitoring?: ArchivedRunMonitoring | null;
    executionLogs?: ExecutionLogs | null;
    executionEnvironment?: ExecutionEnvironment | null;
    regression?: Regression;
    runId: string; kind: "single" | "scenario"; status: "completed" | "cancelled" | "error";
    target: string; startedAt: string; finishedAt: string; loadLabel: string;
    loadConfig?: {mode:string; vus:number; duration?:string; up?:string; hold?:string; down?:string; rate?:number; startRate?:number; maxVus?:number; iterations?:number; maxDuration?:string; sleepSeconds:number; distributed:boolean} | null;
    requests: Array<{method: string; path: string; origin?: string}>;
    thresholds?: ThresholdConfig | null;
    thresholdEvaluation?: ThresholdEvaluation | null;
    metrics: (Partial<Record<MetricKey, number>> & {httpAnalysis?: HttpAnalysis}) | null;
}
const statuses = {completed: "완료", cancelled: "중지", error: "오류"};
function date(value: string) { const d = new Date(value); return Number.isFinite(d.getTime()) ? d.toLocaleString("ko-KR") : "—"; }
export default function TestHistoryDetailPage() {
    const navigate = useNavigate();
    const [deleting, setDeleting] = useState(false);
    const [deleteError, setDeleteError] = useState("");
    const { runId } = useParams();
    const [result, setResult] = useState<{id: string; data?: Detail; error?: string}>();
    const [retry, setRetry] = useState(0);
    useEffect(() => {
        const controller = new AbortController();
        const id = runId ?? "";
        setResult(undefined);
        void (async () => {
            try {
                const response = await fetch(`${RUNNER_URL}/api/tests/history/${encodeURIComponent(id)}`, {signal: controller.signal});
                if (!response.ok) throw new Error(response.status === 404 ? "실행 기록이 없습니다." : "상세 이력을 불러오지 못했습니다.");
                const data = await response.json() as Detail;
                if (!controller.signal.aborted) setResult({id, data});
            } catch (error) {
                if (!controller.signal.aborted) setResult({id, error: error instanceof Error ? error.message : "조회 실패"});
            }
        })();
        return () => controller.abort();
    }, [runId, retry]);
    const current = result?.id === runId ? result : undefined;
    const run = current?.data;
    async function removeRun() {
        if (!run || deleting || !window.confirm("이 실행 기록을 삭제하시겠습니까? 복구할 수 없습니다.")) return;
        setDeleting(true); setDeleteError("");
        try { await deleteHistoryRuns([run.runId]); navigate("/history", {replace: true}); }
        catch (error) { setDeleteError(error instanceof Error ? error.message : "삭제 실패"); }
        finally { setDeleting(false); }
    }
    return <div className="app history-page history-detail-page">
        <PageHeader title="테스트 이력 상세" description="개별 실행의 부하 설정과 성능 결과를 확인합니다." action={<Link className="history-detail-link" to="/history">목록으로</Link>}/>
        <main className="container main">
            {!current && <p role="status">상세 이력을 불러오는 중입니다.</p>}
            {current?.error && <section className="panel"><p role="alert">{current.error}</p><button type="button" onClick={() => setRetry(n => n + 1)}>다시 시도</button></section>}
            {run && <><ResultExport values={[run]}/>
                <div className="history-delete-actions"><button type="button" className="history-delete-button" disabled={deleting} onClick={removeRun}>{deleting ? "삭제 중…" : "이력 삭제"}</button></div>
                {deleteError && <p role="alert">{deleteError}</p>}
                <section className="panel"><h2>실행 정보</h2><dl className="history-detail-grid">
                    <div><dt>실행 ID</dt><dd>{run.runId}</dd></div><div><dt>상태</dt><dd><span className={`history-badge history-badge--${run.status}`}>{statuses[run.status]}</span></dd></div>
                    <div><dt>유형</dt><dd>{run.kind === "single" ? "단일 API" : "시나리오"}</dd></div><div><dt>대상 서버</dt><dd>{run.target}</dd></div>
                    <div><dt>시작 시각</dt><dd>{date(run.startedAt)}</dd></div><div><dt>종료 시각</dt><dd>{date(run.finishedAt)}</dd></div>
                    <div><dt>부하 설정</dt><dd>{run.loadLabel}</dd></div>
                </dl></section>
                <section className="panel"><h2>상세 부하 설정</h2>{run.loadConfig ? <dl className="history-detail-grid">{Object.entries(run.loadConfig).map(([key,value]) => <div key={key}><dt>{({mode:"부하 방식",vus:"VU",duration:"실행 시간",up:"증가 시간",hold:"유지 시간",down:"감소 시간",rate:"목표 유입률 (회/초)",startRate:"시작 유입률 (회/초)",maxVus:"최대 VU",iterations:"반복 횟수",maxDuration:"최대 실행 시간",sleepSeconds:"반복 대기 (초)",distributed:"ID 분배"} as Record<string,string>)[key]??key}</dt><dd>{typeof value==="boolean"?(value?"사용":"미사용"):String(value)}</dd></div>)}</dl> : <p>이전 실행 기록에는 상세 설정이 없습니다. 위 부하 설정 요약을 참고하세요.</p>}</section>
                <section className="panel"><h2>요청 목록</h2><ol className="history-detail-requests">{run.requests.map((request, i) => <li key={i}><strong>{request.method}</strong> {request.origin ?? run.target}{request.path}</li>)}</ol></section>
                <section className="panel"><h2>성능 결과</h2>{run.metrics ? <dl className="history-detail-grid">{metrics.map(([key,label,unit]) => {const value = run.metrics?.[key]; return <div key={key}><dt>{label}</dt><dd>{typeof value === "number" && Number.isFinite(value) ? `${value.toLocaleString("ko-KR", {maximumFractionDigits: 2})}${unit ? ` ${unit}` : ""}` : "—"}</dd></div>;})}</dl> : <p>저장된 성능 지표가 없습니다.</p>}</section>
                <ExecutionEnvironmentPanel environment={run.executionEnvironment}/>
                <ExecutionLogsPanel logs={run.executionLogs}/>
                {run.monitoring && <ArchivedMonitoringPanel monitoring={run.monitoring}/>}
                <BottleneckPanel monitoring={run.monitoring} metrics={run.metrics} threshold={run.thresholdEvaluation}/>
                <RegressionPanel regression={run.regression}/>
                <ThresholdHistory config={run.thresholds} evaluation={run.thresholdEvaluation}/>
                <section className="panel"><h2>HTTP 및 단계별 응답</h2><HttpAnalysisPanel analysis={run.metrics?.httpAnalysis}/></section>
                <p className="muted">저장된 집계 결과만 표시합니다. 요청 본문, 인증 정보, 원본 로그 및 단계별 실행 시간은 제공하지 않습니다.</p>
            </>}
        </main>
    </div>;
}
