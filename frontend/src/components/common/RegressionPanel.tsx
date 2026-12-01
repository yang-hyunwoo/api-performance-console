
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { RUNNER_URL } from "../../lib/api/runner-url";

/* ========================================
   Types
======================================== */

type RegressionCheck = {
 key: string;
 label: string;
 mode: string;
 limit: number;

 previous: number | null;
 current: number | null;
 delta: number | null;
 percent: number | null;

 verdict: string;
};

export interface Regression {
 status: string;
 baselineRunId: string | null;
 baselineStartedAt?: string;
 reason?: string;

 checks: RegressionCheck[];
}

type RegressionState = {
 id: string;
 regression?: Regression;
 error?: boolean;
};

/* ========================================
   Props
======================================== */

type RegressionPanelProps = {
 regression?: Regression;
};

type RunRegressionProps = {
 runId?: string;
};

/* ========================================
   Constants
======================================== */

const UNKNOWN_VALUE = "—";

const REGRESSION_LABELS: Record<string, string> = {
 REGRESSION: "성능 저하",
 NO_REGRESSION: "저하 기준 미충족",
 UNAVAILABLE: "판정 불가",
 IMPROVED: "개선",
 STABLE: "기준 이내",
};

/* ========================================
   Format Utilities
======================================== */

function formatMetric(value: number | null): string {
 if (value === null) {
  return UNKNOWN_VALUE;
 }

 return value.toLocaleString("ko-KR", {
  maximumFractionDigits: 6,
 });
}

function getRegressionLabel(status: string): string {
 return REGRESSION_LABELS[status] ?? status;
}

function getMetricUnit(check: RegressionCheck): string {
 if (check.mode === "relative") {
  return "%";
 }

 if (check.key === "droppedIterations") {
  return "회";
 }

 return "%p";
}

function getMetricChange(check: RegressionCheck): number | null {
 if (check.mode === "relative") {
  return check.percent;
 }

 return check.delta;
}

function getUnavailableMessage(reason?: string): string {
 if (reason === "INCOMPLETE") {
  return "완료된 측정 결과가 없습니다.";
 }

 return "비교 가능한 이전 실행이 없습니다.";
}

/* ========================================
   Regression Panel
======================================== */

export function RegressionPanel({
                                 regression,
                                }: RegressionPanelProps) {
 if (!regression) {
  return null;
 }

 const statusLabel = getRegressionLabel(regression.status);
 const hasBaseline = Boolean(regression.baselineRunId);

 /* ========================================
    Render
 ======================================== */

 return (
     <section className="panel">
      <h2>
       성능 회귀 자동 감지 · {statusLabel}
      </h2>

      {/* 판정 기준 안내 */}
      <p className="muted">
       가장 최근의 동일 비교 키 완료 실행과 비교합니다.
       요청 본문, 인증 정보 및 서버 상태의 동일성은 보장하지 않습니다.
       Threshold와 별도 판정이며 조회 시 재계산됩니다.
      </p>

      {hasBaseline ? (
          <>
           {/* ========================================
                        Baseline Information
                    ======================================== */}

           <p>
            기준 실행:{" "}

            <Link to={`/history/${regression.baselineRunId}`}>
             {regression.baselineRunId}
            </Link>

            {" "}

            {regression.baselineStartedAt &&
                new Date(
                    regression.baselineStartedAt
                ).toLocaleString("ko-KR")}
           </p>

           {/* ========================================
                        Regression Metrics
                    ======================================== */}

           <div className="history-threshold-scroll">
            <table className="history-threshold-table">
             <thead>
             <tr>
              <th>지표</th>
              <th>기준</th>
              <th>현재</th>
              <th>변화량</th>
              <th>저하 기준</th>
              <th>판정</th>
             </tr>
             </thead>

             <tbody>
             {regression.checks.map((check) => {
              const unit = getMetricUnit(check);
              const change = getMetricChange(check);
              const verdict = getRegressionLabel(
                  check.verdict
              );

              return (
                  <tr key={check.key}>
                   <th scope="row">
                    {check.label}
                   </th>

                   <td>
                    {formatMetric(check.previous)}
                   </td>

                   <td>
                    {formatMetric(check.current)}
                   </td>

                   <td>
                    {formatMetric(change)} {unit}
                   </td>

                   <td>
                    {check.limit}{unit}
                   </td>

                   <td>
                    {verdict}
                   </td>
                  </tr>
              );
             })}
             </tbody>
            </table>
           </div>
          </>
      ) : (
          /* 비교 가능한 기준 실행이 없는 경우 */
          <p>
           {getUnavailableMessage(regression.reason)}
          </p>
      )}
     </section>
 );
}

/* ========================================
   Run Regression
======================================== */

export function RunRegression({
                               runId,
                              }: RunRegressionProps) {
 /* ========================================
    State
 ======================================== */

 const [state, setState] = useState<RegressionState>();

 /* ========================================
    Fetch Regression
 ======================================== */

 useEffect(() => {
  if (!runId) {
   return;
  }

  const currentRunId = runId;
  const controller = new AbortController();

  const requestUrl =
      `${RUNNER_URL}/api/tests/history/` +
      encodeURIComponent(currentRunId);

  async function fetchRegression() {
   try {
    const response = await fetch(requestUrl, {
     signal: controller.signal,
    });

    if (!response.ok) {
     throw new Error(`HTTP ${response.status}`);
    }

    const data = await response.json();

    if (controller.signal.aborted) {
     return;
    }

    setState({
     id: currentRunId,
     regression: data.regression,
    });
   } catch {
    if (controller.signal.aborted) {
     return;
    }

    setState({
     id: currentRunId,
     error: true,
    });
   }
  }

  void fetchRegression();

  // 실행 ID 변경 또는 컴포넌트 해제 시 요청 취소
  return () => {
   controller.abort();
  };
 }, [runId]);

 /* ========================================
    Validation
 ======================================== */

 if (!runId) {
  return null;
 }

 /* ========================================
    Loading State
 ======================================== */

 if (state?.id !== runId) {
  return (
      <p role="status">
       성능 회귀 판정 조회 중…
      </p>
  );
 }

 /* ========================================
    Error State
 ======================================== */

 if (state.error) {
  return (
      <p role="alert">
       성능 회귀 판정을 조회하지 못했습니다.
      </p>
  );
 }

 /* ========================================
    Render
 ======================================== */

 return (
     <RegressionPanel
         regression={state.regression}
     />
 );
}
