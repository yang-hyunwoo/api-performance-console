
import type { DockerSummary } from "./DockerPanel";

/* ========================================
   Props
======================================== */

type Props = {
    kind: string;
    summary?: DockerSummary;
};

/* ========================================
   Metric Label Utilities
======================================== */

export function extraLabel(key: string): string {
    try {
        const isPerSecond = key.endsWith("PerSecond");

        const normalizedKey = key.replace(/PerSecond$/, "");

        const [name, labels, type, unit] =
            JSON.parse(normalizedKey);

        const formattedLabels = JSON.stringify(labels);

        const formattedUnit = isPerSecond
            ? `${unit}/s`
            : unit;

        return `${name} ${formattedLabels} (${formattedUnit}, ${type})`;
    } catch {
        return key;
    }
}

/* ========================================
   Extra Monitoring Panel
======================================== */

export default function ExtraPanel({
                                       kind,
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
            <h3>{kind} 모니터링</h3>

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
                            {extraLabel(key)}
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
                    {extraLabel(key)} 증가량: {value}
                </p>
            ))}

            {/* ========================================
                Counter Reset Detection
            ======================================== */}

            <p>
                카운터 감소: {summary.resets}
            </p>
        </section>
    );
}
