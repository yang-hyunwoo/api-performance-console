
import type { GaugeSummary } from "./CpuThreadPanel";

import { mssqlUnit } from "./mssql-units";

/* ========================================
   Types
======================================== */

export type MssqlSummary = {
    gauges: Record<string, GaugeSummary>;
    counters: Record<string, number>;
    resets: number;
};

/* ========================================
   Props
======================================== */

type Props = {
    summary?: MssqlSummary;
};

/* ========================================
   MSSQL Monitoring Panel
======================================== */

export default function MssqlPanel({
                                       summary,
                                   }: Props) {
    if (!summary) {
        return null;
    }

    /* ========================================
       Monitoring Metrics
    ======================================== */

    const gaugeEntries = Object.entries(summary.gauges);
    const counterEntries = Object.entries(summary.counters);

    /* ========================================
       Render
    ======================================== */

    return (
        <section>
            <h3>MSSQL 모니터링</h3>

            <p>
                인스턴스 전체 지표 · 인스턴스 단위 커스텀 지표 · 누락값 제외
            </p>

            {/* ========================================
                Gauge Metrics
            ======================================== */}

            <table>
                <thead>
                <tr>
                    <th>지표</th>
                    <th>마지막</th>
                    <th>평균</th>
                    <th>최대</th>
                </tr>
                </thead>

                <tbody>
                {gaugeEntries.map(([key, gauge]) => (
                    <tr key={key}>
                        <td>
                            {key} ({mssqlUnit(key)})
                        </td>

                        <td>
                            {gauge.latest.toFixed(2)}
                        </td>

                        <td>
                            {gauge.average.toFixed(2)}
                        </td>

                        <td>
                            {gauge.peak.toFixed(2)}
                        </td>
                    </tr>
                ))}
                </tbody>
            </table>

            {/* ========================================
                Counter Metrics
            ======================================== */}

            {counterEntries.map(([key, value]) => (
                <p key={key}>
                    {key}: {value} {mssqlUnit(key)}
                </p>
            ))}

            {/* ========================================
                Counter Reset Detection
            ======================================== */}

            <p>
                카운터 초기화/감소 감지: {summary.resets}
            </p>
        </section>
    );
}
