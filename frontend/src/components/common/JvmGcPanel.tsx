
import type { CSSProperties } from "react";

/* ========================================
   Types
======================================== */

type GcRow = {
 action: string;
 cause: string;

 count?: number;
 seconds?: number;
 maxSeconds?: number;
};

export type GcSummary = {
 count?: number;

 totalPauseMs?: number;
 averagePauseMs?: number;
 maxObservedPauseMs?: number;
 overheadPercent?: number;

 observedSeconds: number;
 intervals: number;
 resets: number;

 groups: GcRow[];
 cumulative: GcRow[];
};

/* ========================================
   Props
======================================== */

type Props = {
 gc?: GcSummary;
};

/* ========================================
   Constants
======================================== */

const MILLISECONDS_PER_SECOND = 1_000;
const UNKNOWN_VALUE = "—";

/* ========================================
   Styles
======================================== */

const SECTION_STYLE: CSSProperties = {
 marginBlock: 16,
};

const TABLE_STYLE: CSSProperties = {
 width: "100%",
};

/* ========================================
   Format Utilities
======================================== */

function formatMetric(
    value?: number,
    unit = ""
): string {
 if (value === undefined) {
  return UNKNOWN_VALUE;
 }

 return `${value.toFixed(2)}${unit}`;
}

function toMilliseconds(
    seconds?: number
): number | undefined {
 if (seconds === undefined) {
  return undefined;
 }

 return seconds * MILLISECONDS_PER_SECOND;
}

function createRowKey(row: GcRow): string {
 return JSON.stringify([
  row.action,
  row.cause,
 ]);
}

/* ========================================
   JVM GC Monitoring Panel
======================================== */

export default function JvmGcPanel({
                                    gc,
                                   }: Props) {
 if (!gc) {
  return null;
 }

 /* ========================================
    Render
 ======================================== */

 return (
     <section style={SECTION_STYLE}>
      <h3>JVM GC (실행 결과)</h3>

      {/* ========================================
                Collection Summary
            ======================================== */}

      <p>
       관측 구간 {formatMetric(gc.observedSeconds, "초")}
       {" · "}
       비교 구간 {gc.intervals}개
       {" · "}
       카운터 감소 {gc.resets}회
      </p>

      {/* ========================================
                GC Pause Summary
            ======================================== */}

      <p>
       GC 횟수 {gc.count ?? UNKNOWN_VALUE}
       {" · "}
       누적 Pause {formatMetric(gc.totalPauseMs, " ms")}
       {" · "}
       평균 {formatMetric(gc.averagePauseMs, " ms")}
       {" · "}
       최대 관측 {formatMetric(gc.maxObservedPauseMs, " ms")}
       {" · "}
       Pause 비율 {formatMetric(gc.overheadPercent, "%")}
      </p>

      {/* 지표 집계 기준 안내 */}
      <p>
       첫/마지막 수집 사이의 증가량입니다.
       누락 또는 초기화 구간은 제외하며
       최대값은 서버의 시간 창 지표입니다.
      </p>

      {/* ========================================
                GC Action / Cause Metrics
            ======================================== */}

      <table style={TABLE_STYLE}>
       <thead>
       <tr>
        <th>Action</th>
        <th>Cause</th>
        <th>횟수</th>
        <th>Pause (ms)</th>
       </tr>
       </thead>

       <tbody>
       {gc.groups.map((row) => (
           <tr key={createRowKey(row)}>
            <td>
             {row.action || "전체"}
            </td>

            <td>
             {row.cause || UNKNOWN_VALUE}
            </td>

            <td>
             {row.count ?? UNKNOWN_VALUE}
            </td>

            <td>
             {formatMetric(
                 toMilliseconds(row.seconds)
             )}
            </td>
           </tr>
       ))}
       </tbody>
      </table>

      {/* ========================================
                Server Cumulative Counters
            ======================================== */}

      <details>
       <summary>
        서버 누적 카운터 (마지막 수집)
       </summary>

       {gc.cumulative.map((row) => (
           <p key={createRowKey(row)}>
            {row.action || "전체"}
            {" / "}
            {row.cause || UNKNOWN_VALUE}
            {": "}
            {row.count ?? UNKNOWN_VALUE}회
            {" · "}
            {formatMetric(
                toMilliseconds(row.seconds),
                " ms"
            )}
           </p>
       ))}
      </details>
     </section>
 );
}
