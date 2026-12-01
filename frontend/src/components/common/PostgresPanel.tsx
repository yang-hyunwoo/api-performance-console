
import type { GaugeSummary } from "./CpuThreadPanel";

/* ========================================
   Types
======================================== */

export type PostgresSummary = {
    database: string;
    gauges: Record<string, GaugeSummary>;
    counters: Record<string, number>;
    resets: number;
};

/* ========================================
   Props
======================================== */

type Props = {
    summary?: PostgresSummary[];
};

/* ========================================
   Metric Utilities
======================================== */

function postgresUnit(key: string): string {
    if (key.endsWith("Percent")) {
        return "%";
    }

    if (key.endsWith("Seconds")) {
        return "s";
    }

    if (key.endsWith("Ms")) {
        return "ms";
    }

    if (key === "tps") {
        return "tx/s";
    }

    if (key === "queriesPerSecond") {
        return "query/s";
    }

    if (key === "tempBytes") {
        return "bytes";
    }

    return "개";
}

/* ========================================
   PostgreSQL Monitoring Panel
======================================== */

export default function PostgresPanel({
                                          summary,
                                      }: Props) {
    if (!summary?.length) {
        return null;
    }

    /* ========================================
       Render
    ======================================== */

    return (
        <section>
            <h3>PostgreSQL 모니터링</h3>

            <p>
                DB 전체 트래픽 기준
                {" · "}
                카운터는 연속 관측 구간 증가량
                {" · "}
                미수집 값은 표시하지 않습니다.
            </p>

            {/* ========================================
                Database Monitoring Metrics
            ======================================== */}

            {summary.map((database) => {
                const gaugeEntries = Object.entries(database.gauges);
                const counterEntries = Object.entries(database.counters);

                return (
                    <div key={database.database}>
                        <h4>
                            {database.database}
                        </h4>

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
                                        {key} ({postgresUnit(key)})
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
                                {key}: {value} {postgresUnit(key)}
                            </p>
                        ))}

                        {/* ========================================
                            Counter Reset Detection
                        ======================================== */}

                        <p>
                            카운터 감소 감지: {database.resets}
                        </p>
                    </div>
                );
            })}
        </section>
    );
}
