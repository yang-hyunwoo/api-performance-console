
import type { CSSProperties } from "react";

/* ========================================
   Types
======================================== */

export type GaugeSummary = {
 latest: number;
 average: number;
 peak: number;
 samples: number;
 capturedAt: string;
};

export type CpuThreadSummary = {
 processCpu?: GaugeSummary;
 systemCpu?: GaugeSummary;
 cores?: GaugeSummary;

 live?: GaugeSummary;
 daemon?: GaugeSummary;
 jvmPeak?: GaugeSummary;

 states: Record<string, GaugeSummary>;
};

type MetricRow = [
 name: string,
 gauge: GaugeSummary | undefined,
 unit: string,
];

/* ========================================
   Props
======================================== */

type Props = {
 summary?: CpuThreadSummary;
};

/* ========================================
   Styles
======================================== */

const SECTION_STYLE: CSSProperties = {
 marginBlock: 16,
};

const TABLE_WRAPPER_STYLE: CSSProperties = {
 overflowX: "auto",
};

const TABLE_STYLE: CSSProperties = {
 width: "100%",
};

/* ========================================
   Format Utilities
======================================== */

function formatMetric(value: number, unit: string): string {
 const formattedValue = value.toLocaleString(
     undefined,
     {
      maximumFractionDigits: 2,
     }
 );

 return `${formattedValue}${unit}`;
}

/* ========================================
   CPU / JVM Thread Panel
======================================== */

export default function CpuThreadPanel({
                                        summary,
                                       }: Props) {
 if (!summary) {
  return null;
 }

 /* ========================================
    Metric Rows
 ======================================== */

 const rows: MetricRow[] = [
  [
   "Process CPU",
   summary.processCpu,
   "%",
  ],
  [
   "System CPU",
   summary.systemCpu,
   "%",
  ],
  [
   "논리 CPU 수",
   summary.cores,
   "",
  ],
  [
   "Live Thread",
   summary.live,
   "",
  ],
  [
   "Daemon Thread",
   summary.daemon,
   "",
  ],
  [
   "JVM Peak Thread (서버 누적 최대)",
   summary.jvmPeak,
   "",
  ],

  // JVM Thread 상태별 지표
  ...Object.entries(summary.states).map(
      ([state, gauge]): MetricRow => [
       state,
       gauge,
       "",
      ]
  ),
 ];

 /* ========================================
    Render
 ======================================== */

 return (
     <section style={SECTION_STYLE}>
      <h3>CPU / JVM Thread (실행 결과)</h3>

      {/* 지표 집계 기준 안내 */}
      <p>
       평균은 유효 표본의 산술평균이며
       최대값은 관측된 표본 기준입니다.
       마지막 값의 수집 시각은 지표별로
       다를 수 있습니다.
      </p>

      {/* ========================================
                CPU / JVM Thread Metrics
            ======================================== */}

      <div style={TABLE_WRAPPER_STYLE}>
       <table style={TABLE_STYLE}>
        <thead>
        <tr>
         <th>지표</th>
         <th>마지막 값</th>
         <th>평균</th>
         <th>관측 최대</th>
         <th>표본 수</th>
         <th>마지막 수집</th>
        </tr>
        </thead>

        <tbody>
        {rows.map(([name, gauge, unit]) => {
         if (!gauge) {
          return null;
         }

         return (
             <tr key={name}>
              {/* 지표 이름 */}
              <td>{name}</td>

              {/* 마지막 수집값 */}
              <td>
               {formatMetric(
                   gauge.latest,
                   unit
               )}
              </td>

              {/* 평균값 */}
              <td>
               {formatMetric(
                   gauge.average,
                   unit
               )}
              </td>

              {/* 관측 최대값 */}
              <td>
               {formatMetric(
                   gauge.peak,
                   unit
               )}
              </td>

              {/* 수집 표본 수 */}
              <td>
               {gauge.samples}
              </td>

              {/* 마지막 수집 시각 */}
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
      </div>
     </section>
 );
}
