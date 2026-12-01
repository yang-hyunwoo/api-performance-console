
import type { CSSProperties } from "react";

import type { GaugeSummary } from "./CpuThreadPanel";

/* ========================================
   Types
======================================== */

export type TomcatSummary = {
    connector: string;
    gauges: Record<string, GaugeSummary>;

    requests?: number;
    errors?: number;
    timedRequests?: number;

    totalMs?: number;
    averageMs?: number;
    maxObservedMs?: number;

    resets: number;
};

/* ========================================
   Props
======================================== */

type Props = {
    summary?: TomcatSummary[];
};

/* ========================================
   Constants
======================================== */

const UNKNOWN_VALUE = "—";

/* ========================================
   Styles
======================================== */

const SECTION_STYLE: CSSProperties = {
    marginBlock: 16,
};

const CONNECTOR_CONTAINER_STYLE: CSSProperties = {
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
        return UNKNOWN_VALUE;
    }

    return value.toLocaleString(undefined, {
        maximumFractionDigits: 2,
    });
}

function formatMetricLabel(key: string): string {
    if (key === "usagePercent") {
        return "스레드 사용률 (%)";
    }

    return key;
}

/* ========================================
   Tomcat Monitoring Panel
======================================== */

export default function TomcatPanel({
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
            <h3>Tomcat 모니터링 (실행 결과)</h3>

            <p>
                사용률은 Busy / Max 기준입니다.
                요청 및 오류는 연속 관측 구간의 증가량이며
                전체 서버 트래픽을 포함합니다.
            </p>

            {/* ========================================
                Connector Monitoring Metrics
            ======================================== */}

            {summary.map((connector) => {
                const gaugeEntries = Object.entries(
                    connector.gauges
                );

                return (
                    <div
                        key={connector.connector}
                        style={CONNECTOR_CONTAINER_STYLE}
                    >
                        <h4>
                            {connector.connector}
                        </h4>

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
                            </tr>
                            </thead>

                            <tbody>
                            {gaugeEntries.map(([key, gauge]) => (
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
                                </tr>
                            ))}
                            </tbody>
                        </table>

                        {/* ========================================
                            Request Metrics
                        ======================================== */}

                        <p>
                            요청: {formatMetric(connector.requests)}건
                            {" / "}
                            오류: {formatMetric(connector.errors)}건
                            {" / "}
                            카운터 감소: {connector.resets}회
                        </p>

                        {/* ========================================
                            Processing Time Metrics
                        ======================================== */}

                        <p>
                            평균 처리 시간:{" "}
                            {formatMetric(connector.averageMs)} ms
                            {" / "}
                            최대 관측 처리 시간:{" "}
                            {formatMetric(connector.maxObservedMs)} ms
                            {" / "}
                            시간 집계 요청:{" "}
                            {formatMetric(connector.timedRequests)}건
                        </p>
                    </div>
                );
            })}
        </section>
    );
}
