
import type { GaugeSummary } from "./CpuThreadPanel";

import { memcachedUnit } from "./memcached-units";

/* ========================================
   Types
======================================== */

export type MemcachedSummary = {
    gauges: Record<string, GaugeSummary>;
    counters: Record<string, number>;
    resets: number;
};

/* ========================================
   Props
======================================== */

type Props = {
    summary?: MemcachedSummary;
};

/* ========================================
   Memcached Monitoring Panel
======================================== */

export default function MemcachedPanel({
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
            <h3>Memcached 모니터링</h3>

            <p>
                인스턴스 전체 지표 · 지원 Metrics · 누락값 제외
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
                            {key} ({memcachedUnit(key)})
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
                    {key}: {value} {memcachedUnit(key)}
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
