
import type { GaugeSummary } from "./CpuThreadPanel";

import { mysqlUnit } from "./mysql-units";

/* ========================================
   Types
======================================== */

export type MysqlSummary = {
    gauges: Record<string, GaugeSummary>;
    counters: Record<string, number>;
    resets: number;
};

/* ========================================
   Props
======================================== */

type Props = {
    summary?: MysqlSummary;
};

/* ========================================
   MySQL / MariaDB Monitoring Panel
======================================== */

export default function MysqlPanel({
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
            <h3>MySQL / MariaDB 모니터링</h3>

            <p>
                인스턴스 전체 지표
                {" · "}
                명시적 COMMIT/ROLLBACK만 집계 (전체 TPS 아님)
                {" · "}
                누락값 제외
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
                            {key} ({mysqlUnit(key)})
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
                    {key}: {value} {mysqlUnit(key)}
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
