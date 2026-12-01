
import type { CSSProperties } from "react";

import { analyzeRunBottlenecks } from "../../lib/bottleneck";

/* ========================================
   Types
======================================== */

type BottleneckParameters =
    Parameters<typeof analyzeRunBottlenecks>;

type Props = {
 monitoring?: BottleneckParameters[0];
 metrics?: BottleneckParameters[1];
 threshold?: BottleneckParameters[2];
};

/* ========================================
   Styles
======================================== */

const FINDING_STYLE: CSSProperties = {
 border: "1px solid currentColor",
 borderRadius: 6,
 padding: 12,
 marginBlock: 8,
};

/* ========================================
   Bottleneck Panel
======================================== */

export default function BottleneckPanel({
                                         monitoring,
                                         metrics,
                                         threshold,
                                        }: Props) {
 /* ========================================
    Bottleneck Analysis
 ======================================== */

 const result = analyzeRunBottlenecks(
     monitoring,
     metrics,
     threshold
 );

 const hasMonitoring = !!monitoring;
 const hasFailures = result.failures > 0;
 const hasFindings = result.findings.length > 0;
 const hasObservedMetrics = result.observed > 0;

 /* ========================================
    Render
 ======================================== */

 return (
     <section
         className="panel"
         aria-label="자동 병목 분석"
     >
      <h3>자동 병목 분석</h3>

      {/* 분석 결과 안내 */}
      <p>
       고정 휴리스틱 기반 의심 징후이며
       원인을 확정하지 않습니다.
       미수집 지표는 판정하지 않습니다.
      </p>

      {/* 서버 모니터링 데이터 미수집 안내 */}
      {!hasMonitoring && (
          <p>
           서버 모니터링 데이터 없음:
           API 지표만 분석합니다.
          </p>
      )}

      {/* 모니터링 수집 실패 안내 */}
      {hasFailures && (
          <p>
           수집 실패 {result.failures}회:
           분석 결과가 불완전할 수 있습니다.
          </p>
      )}

      {/* ========================================
                Monitoring Coverage
            ======================================== */}

      {result.coverage && (
          <table>
           <thead>
           <tr>
            <th>대상</th>
            <th>평가 지표</th>
            <th>수집 실패/시도</th>
            <th>탐지</th>
           </tr>
           </thead>

           <tbody>
           {result.coverage.map((target) => (
               <tr key={target.id}>
                <td>
                 {target.name}
                 {" "}
                 ({target.adapter}, {target.id})
                </td>

                <td>
                 {target.observed || "평가 불가"}
                </td>

                <td>
                 {target.failures}
                 /
                 {target.attempts ?? "—"}
                </td>

                <td>
                 {target.findings}
                </td>
               </tr>
           ))}
           </tbody>
          </table>
      )}

      {/* ========================================
                Analysis Summary
            ======================================== */}

      <p>
       평가 지표 {result.observed}개
       {" · "}
       탐지 {result.findings.length}건
      </p>

      {/* 병목 미탐지 안내 */}
      {!hasFindings && (
          <p>
           {hasObservedMetrics
               ? "관측 지표에서 기준 초과 없음 (정상 보장 아님)"
               : "분석 가능한 지표 없음"}
          </p>
      )}

      {/* ========================================
                Bottleneck Findings
            ======================================== */}

      {result.findings.map((finding) => {
       const severityLabel =
           finding.severity === "critical"
               ? "[심각]"
               : "[주의]";

       return (
           <article
               key={finding.id}
               style={FINDING_STYLE}
           >
            {/* 심각도 및 병목 제목 */}
            <strong>
             {severityLabel} {finding.title}
            </strong>

            {/* 병목 탐지 근거 */}
            <p>
             근거: {finding.evidence}
            </p>

            {/* 병목 확인 방향 */}
            <p>
             확인 방향: {finding.advice}
            </p>
           </article>
       );
      })}
     </section>
 );
}
