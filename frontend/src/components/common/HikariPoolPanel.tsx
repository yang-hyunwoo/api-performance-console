
import type { CSSProperties } from "react";

import type { GaugeSummary } from "./CpuThreadPanel";

/* ========================================
   Types
======================================== */

type TimerSummary = {
 count?: number;
 totalMs?: number;
 averageMs?: number;
 maxObservedMs?: number;
 resets: number;
};

export type PoolSummary = {
 pool: string;

 gauges: Partial<Record<string, GaugeSummary>>;

 timeouts?: number;
 timeoutResets: number;

 timers: Partial<Record<string, TimerSummary>>;
};

/* ========================================
   Props
======================================== */

type Props = {
 summary?: PoolSummary[];
};

/* ========================================
   Styles
======================================== */

const SECTION_STYLE: CSSProperties = {
 marginBlock: 16,
};

const POOL_CONTAINER_STYLE: CSSProperties = {
 overflowX: "auto",
 marginBlock: 12,
};

const TABLE_STYLE: CSSProperties = {
 width: "100%",
};

/* ========================================
   Format Utilities
======================================== */

function formatMetric(value?: number): string {
 if (value === undefined) {
  return "—";
 }

 return value.toLocaleString(undefined, {
  maximumFractionDigits: 2,
 });
}

function formatMetricLabel(key: string): string {
 if (key === "usagePercent") {
  return "사용률 (%)";
 }

 return key;
}

/* ========================================
   HikariCP Connection Pool Panel
======================================== */

export default function HikariPoolPanel({
                                         summary,
                                        }: Props) {
 if (!summary?.length) {
  return null;
 }

 /* ========================================
    Render
 ======================================== */

 return (
     <section style={SECTION_STYLE}>
      <h3>HikariCP 커넥션 풀 (실행 결과)</h3>

      {/* 지표 집계 기준 안내 */}
      <p>
       사용률은 Active / Max 기준입니다.
       평균과 최대는 관측 표본 기준이며
       타임아웃과 시간은 연속 수집 구간의 증가량입니다.
       누락 및 초기화 구간은 제외됩니다.
      </p>

      {/* ========================================
                Connection Pools
            ======================================== */}

      {summary.map((pool) => {
       const gaugeEntries = Object.entries(pool.gauges);
       const timerEntries = Object.entries(pool.timers);

       return (
           <div
               key={pool.pool}
               style={POOL_CONTAINER_STYLE}
           >
            {/* 커넥션 풀 이름 */}
            <h4>{pool.pool}</h4>

            {/* ========================================
                            Gauge Metrics
                        ======================================== */}

            <table style={TABLE_STYLE}>
             <thead>
             <tr>
              <th>지표</th>
              <th>마지막</th>
              <th>평균</th>
              <th>관측 최대</th>
              <th>표본</th>
              <th>마지막 수집</th>
             </tr>
             </thead>

             <tbody>
             {gaugeEntries.map(([key, gauge]) => {
              if (!gauge) {
               return null;
              }

              return (
                  <tr key={key}>
                   <td>
                    {formatMetricLabel(key)}
                   </td>

                   <td>
                    {formatMetric(gauge.latest)}
                   </td>

                   <td>
                    {formatMetric(gauge.average)}
                   </td>

                   <td>
                    {formatMetric(gauge.peak)}
                   </td>

                   <td>
                    {gauge.samples}
                   </td>

                   <td>
                    {new Date(
                        gauge.capturedAt
                    ).toLocaleTimeString()}
                   </td>
                  </tr>
              );
             })}
             </tbody>
            </table>

            {/* ========================================
                            Connection Timeout
                        ======================================== */}

            <p>
             획득 타임아웃: {formatMetric(pool.timeouts)}회
             {" / "}
             카운터 초기화: {pool.timeoutResets}회
            </p>

            {/* ========================================
                            Timer Metrics
                        ======================================== */}

            <table style={TABLE_STYLE}>
             <thead>
             <tr>
              <th>타이머</th>
              <th>횟수</th>
              <th>누적 ms</th>
              <th>평균 ms</th>
              <th>관측 창 최대 ms</th>
              <th>초기화</th>
             </tr>
             </thead>

             <tbody>
             {timerEntries.map(([key, timer]) => {
              if (!timer) {
               return null;
              }

              return (
                  <tr key={key}>
                   <td>{key}</td>

                   <td>
                    {formatMetric(timer.count)}
                   </td>

                   <td>
                    {formatMetric(timer.totalMs)}
                   </td>

                   <td>
                    {formatMetric(timer.averageMs)}
                   </td>

                   <td>
                    {formatMetric(timer.maxObservedMs)}
                   </td>

                   <td>
                    {timer.resets}
                   </td>
                  </tr>
              );
             })}
             </tbody>
            </table>
           </div>
       );
      })}
     </section>
 );
}
