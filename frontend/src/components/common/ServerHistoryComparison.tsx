
import { useEffect, useState } from "react";
import type { CSSProperties } from "react";

import {
 LineChart,
 Line,
 XAxis,
 YAxis,
 Tooltip,
 Legend,
 CartesianGrid,
 ResponsiveContainer,
} from "recharts";

import { RUNNER_URL } from "../../lib/api/runner-url";

import {
 serverComparison,
 timelineKeys,
 comparisonSeries,
 monitoringPairs,
 type ArchivedRunMonitoring,
} from "../../lib/server-comparison";

/* ========================================
   Types
======================================== */

type ComparisonState = {
 a?: ArchivedRunMonitoring | null;
 b?: ArchivedRunMonitoring | null;
 error?: boolean;
};

/* ========================================
   Props
======================================== */

type Props = {
 baseline: string;
 target: string;
 sameConditions: boolean;
};

/* ========================================
   Constants
======================================== */

const UNKNOWN_VALUE = "—";

const DEFAULT_METRIC = "process_cpu_usage";

const BASELINE_COLOR = "#64748b";
const TARGET_COLOR = "#2563eb";

/* ========================================
   Styles
======================================== */

const TABLE_WRAPPER_STYLE: CSSProperties = {
 overflowX: "auto",
};

const TABLE_STYLE: CSSProperties = {
 width: "100%",
};

const CHART_CONTAINER_STYLE: CSSProperties = {
 height: 300,
};

/* ========================================
   Format Utilities
======================================== */

function formatMetric(
    value: number | null | undefined
): string {
 if (value == null) {
  return UNKNOWN_VALUE;
 }

 return value.toLocaleString(undefined, {
  maximumFractionDigits: 2,
 });
}

function formatSignedMetric(
    value: number | null
): string {
 if (value === null) {
  return UNKNOWN_VALUE;
 }

 const prefix = value > 0 ? "+" : "";

 return `${prefix}${formatMetric(value)}`;
}

function formatCollectionSummary(
    monitoring?: ArchivedRunMonitoring | null
): string {
 if (!monitoring) {
  return "미수집";
 }

 return (
     `수집 ${monitoring.attempts}회 / ` +
     `실패 ${monitoring.failures}회 / ` +
     `${monitoring.intervalSeconds}초`
 );
}

/* ========================================
   API Utilities
======================================== */

async function fetchRunMonitoring(
    runId: string,
    signal: AbortSignal
): Promise<ArchivedRunMonitoring | null> {
 const requestUrl =
     `${RUNNER_URL}/api/tests/history/` +
     encodeURIComponent(runId);

 const response = await fetch(requestUrl, {
  signal,
 });

 if (!response.ok) {
  throw new Error(`HTTP ${response.status}`);
 }

 const data = await response.json();

 return data.monitoring as ArchivedRunMonitoring | null;
}

/* ========================================
   Server History Comparison
======================================== */

export default function ServerHistoryComparison({
                                                 baseline,
                                                 target,
                                                 sameConditions,
                                                }: Props) {
 /* ========================================
    State
 ======================================== */

 const [state, setState] = useState<ComparisonState>({});

 const [selectedTargetKey, setSelectedTargetKey] = useState("");

 const [loading, setLoading] = useState(true);

 const [selectedMetric, setSelectedMetric] =
     useState(DEFAULT_METRIC);

 /* ========================================
    Fetch Monitoring Data
 ======================================== */

 useEffect(() => {
  const controller = new AbortController();

  setLoading(true);
  setState({});

  async function loadMonitoringData(): Promise<void> {
   try {
    const [
     baselineMonitoring,
     targetMonitoring,
    ] = await Promise.all([
     fetchRunMonitoring(
         baseline,
         controller.signal
     ),
     fetchRunMonitoring(
         target,
         controller.signal
     ),
    ]);

    if (controller.signal.aborted) {
     return;
    }

    setState({
     a: baselineMonitoring,
     b: targetMonitoring,
    });
   } catch {
    if (controller.signal.aborted) {
     return;
    }

    setState({
     error: true,
    });
   } finally {
    if (!controller.signal.aborted) {
     setLoading(false);
    }
   }
  }

  void loadMonitoringData();

  return () => {
   controller.abort();
  };
 }, [baseline, target]);

 /* ========================================
    Loading State
 ======================================== */

 if (loading) {
  return (
      <p role="status">
       서버 지표 비교 데이터 조회 중…
      </p>
  );
 }

 /* ========================================
    Error State
 ======================================== */

 if (state.error) {
  return (
      <p role="alert">
       서버 지표를 불러오지 못했습니다.
      </p>
  );
 }

 /* ========================================
    Monitoring Data Validation
 ======================================== */

 if (!state.a && !state.b) {
  return (
      <p>
       두 실행 모두 저장된 서버 지표가 없습니다.
      </p>
  );
 }

 /* ========================================
    Monitoring Target Selection
 ======================================== */

 const targetPairs = monitoringPairs(
     state.a,
     state.b
 );

 const selectedPair =
     targetPairs.find(
         (pair) => pair.key === selectedTargetKey
     ) ?? targetPairs[0];

 if (!selectedPair) {
  return (
      <p>
       저장된 모니터링 대상이 없습니다.
      </p>
  );
 }

 const {
  a: baselineMonitoring,
  b: targetMonitoring,
 } = selectedPair;

 /* ========================================
    Comparison Metrics
 ======================================== */

 const comparisonRows = serverComparison(
     baselineMonitoring,
     targetMonitoring
 );

 const hasComparisonRows = comparisonRows.length > 0;

 const isTimelineTruncated =
     baselineMonitoring?.timelineTruncated ||
     targetMonitoring?.timelineTruncated;

 /* ========================================
    Timeline Metrics
 ======================================== */

 const baselineTimeline =
     baselineMonitoring?.timeline ?? [];

 const targetTimeline =
     targetMonitoring?.timeline ?? [];

 const availableMetricKeys = timelineKeys(
     baselineTimeline,
     targetTimeline
 );

 const activeMetric = availableMetricKeys.includes(
     selectedMetric
 )
     ? selectedMetric
     : availableMetricKeys[0];

 /* ========================================
    Chart Series
 ======================================== */

 const baselineSeries = activeMetric
     ? comparisonSeries(
         baselineTimeline,
         activeMetric
     )
     : [];

 const targetSeries = activeMetric
     ? comparisonSeries(
         targetTimeline,
         activeMetric
     )
     : [];

 const chartEndTime = Math.max(
     1,
     baselineSeries.at(-1)?.time ?? 0,
     targetSeries.at(-1)?.time ?? 0
 );

 /* ========================================
    Event Handlers
 ======================================== */

 function handleTargetChange(key: string): void {
  setSelectedTargetKey(key);
 }

 function handleMetricChange(key: string): void {
  setSelectedMetric(key);
 }

 /* ========================================
    Render
 ======================================== */

 return (
     <section className="server-history-comparison">
      <h3>서버 리소스 비교</h3>

      {/* ========================================
                Monitoring Target Selector
            ======================================== */}

      <label>
       비교 대상{" "}

       <select
           value={selectedPair.key}
           onChange={(event) =>
               handleTargetChange(event.target.value)
           }
       >
        {targetPairs.map((pair) => (
            <option
                key={pair.key}
                value={pair.key}
            >
             {pair.label}
            </option>
        ))}
       </select>
      </label>

      {/* ========================================
                Comparison Information
            ======================================== */}

      <p>
       대상 ID, Adapter, Provider가 같은 경우에만 비교합니다.
       동일 ID의 서버 주소 변경 여부는 확인할 수 없습니다.
      </p>

      <p className="muted">
       리소스 증감은 개선·저하로 자동 판정하지 않습니다.
       서버 사양, 트래픽, 수집 범위 및 설정 차이를 확인하세요.
      </p>

      {!sameConditions && (
          <p>
           실행 조건 불일치: 수치 차이만 참고하세요.
          </p>
      )}

      {/* ========================================
                Collection Summary
            ======================================== */}

      <p>
       기준: {formatCollectionSummary(baselineMonitoring)}
       {" · "}
       비교: {formatCollectionSummary(targetMonitoring)}
      </p>

      {isTimelineTruncated && (
          <p>
           일부 시계열이 보관 한도로 잘렸습니다.
          </p>
      )}

      <p>
       누적 횟수는 관측 기간에 영향을 받으며,
       0 기준 증감률 및 미측정값은 —로 표시합니다.
      </p>

      {/* ========================================
                Comparison Metrics Table
            ======================================== */}

      <div style={TABLE_WRAPPER_STYLE}>
       <table style={TABLE_STYLE}>
        <thead>
        <tr>
         <th>지표</th>
         <th>단위</th>
         <th>기준</th>
         <th>비교</th>
         <th>차이</th>
         <th>증감률 (%)</th>
        </tr>
        </thead>

        <tbody>
        {comparisonRows.map((row) => {
         const deltaUnit =
             row.delta !== null &&
             row.unit === "%"
                 ? " %p"
                 : "";

         return (
             <tr key={row.key}>
              <td>
               {row.label}
              </td>

              <td>
               {row.unit}
              </td>

              <td>
               {formatMetric(row.before)}
              </td>

              <td>
               {formatMetric(row.after)}
              </td>

              <td>
               {formatSignedMetric(row.delta)}
               {deltaUnit}
              </td>

              <td>
               {formatSignedMetric(row.percent)}
              </td>
             </tr>
         );
        })}
        </tbody>
       </table>
      </div>

      {!hasComparisonRows && (
          <p>
           비교할 집계 지표가 없습니다.
          </p>
      )}

      {/* ========================================
                Timeline Comparison
            ======================================== */}

      {activeMetric && (
          <>
           {/* 시계열 지표 선택 */}
           <label>
            시계열 지표{" "}

            <select
                value={activeMetric}
                onChange={(event) =>
                    handleMetricChange(event.target.value)
                }
            >
             {availableMetricKeys.map((key) => (
                 <option
                     key={key}
                     value={key}
                 >
                  {key}
                 </option>
             ))}
            </select>
           </label>

           {/* 시계열 비교 차트 */}
           <div style={CHART_CONTAINER_STYLE}>
            <ResponsiveContainer
                width="100%"
                height="100%"
            >
             <LineChart>
              <CartesianGrid
                  strokeDasharray="4 4"
              />

              <XAxis
                  dataKey="time"
                  type="number"
                  domain={[0, chartEndTime]}
                  tickFormatter={(value) =>
                      `${value}초`
                  }
              />

              <YAxis
                  domain={[0, "auto"]}
              />

              <Tooltip
                  labelFormatter={(value) =>
                      `${value}초`
                  }
              />

              <Legend />

              {/* 기준 실행 시계열 */}
              <Line
                  data={baselineSeries}
                  dataKey="value"
                  name="기준"
                  stroke={BASELINE_COLOR}
                  dot={false}
                  connectNulls={false}
                  isAnimationActive={false}
              />

              {/* 비교 실행 시계열 */}
              <Line
                  data={targetSeries}
                  dataKey="value"
                  name="비교"
                  stroke={TARGET_COLOR}
                  dot={false}
                  connectNulls={false}
                  isAnimationActive={false}
              />
             </LineChart>
            </ResponsiveContainer>
           </div>

           <p>
            각 실행 시작 기준 경과 시간.
            보간 없이 실제 표본을 표시합니다.
           </p>
          </>
      )}
     </section>
 );
}
