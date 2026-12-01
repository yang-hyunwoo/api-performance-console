import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { LiveHistoryPoint, HttpAnalysis } from "../../types/test-monitoring";
const CHART_MARGIN = { top: 12, right: 18, bottom: 8, left: -8 };
const AXIS_TICK = { fontSize: 11, fill: "#94a3b8" };
interface LiveChartProps {
    history: LiveHistoryPoint[];
    durationSeconds: number;
    elapsedSeconds: number;
}
interface MetricProps {
    label: string;
    value?: number | null;
    suffix?: string;
    responseTime?: boolean;
}
export function Metric({ label, value, suffix = "", responseTime = false, }: MetricProps) {
    const status = responseTime
        ? getResponseStatus(value)
        : null;
    return (<div className={`metric ${status?.className ?? ""}`}>
        <span>{label}</span>
        <strong>{value ?? "-"}{" "}{value != null ? suffix : ""}</strong>
        {status && (
            (
                <small className="metric-status">{status.label}</small>
            )
        )}
    </div>);
}
const FAST_RESPONSE_MS = 100;
const WARNING_RESPONSE_MS = 300;
function getResponseStatus(value: number | null | undefined): {
    label: string;
    className: string;
} | null {
    if (value == null) {
        return null;
    }
    if (value <= FAST_RESPONSE_MS) {
        return {
            label: "빠름",
            className: "fast",
        };
    }
    if (value <= WARNING_RESPONSE_MS) {
        return {
            label: "주의",
            className: "warning",
        };
    }
    return {
        label: "느림",
        className: "slow",
    };
}
export function LiveVuChart({ history, durationSeconds, elapsedSeconds }: LiveChartProps) {
    const maxSecond = Math.max(1, durationSeconds, Math.ceil(elapsedSeconds));
    const data = history.map(point => ({ time: point.time, targetVus: point.targetVus, activeVus: point.activeVus }));
    return <div className="live-chart-panel">
        <div className="live-chart-topline">
            <div>
                <span className="live-chart-overline">LOAD PROFILE</span>
                <h3>목표 VU / 활성 VU <span>VU</span></h3>
            </div>
            <span className="live-chart-period">설정 목표와 관측값 비교</span>
        </div>
        <div
            className="live-chart-container"
            role="img"
            aria-label="목표 VU 및 관측 활성 VU 그래프"
        >
            <ResponsiveContainer
                width="100%"
                height="100%"
                minWidth={0}
            >
                <AreaChart data={data} margin={CHART_MARGIN}>
                    <CartesianGrid
                        stroke="#e8eef6"
                        strokeDasharray="4 5"
                        vertical={false}
                    />
                    <XAxis
                        dataKey="time"
                        type="number"
                        domain={[0, maxSecond]}
                        tickFormatter={(v: number) => `${Math.round(v)}초`}
                        tick={AXIS_TICK}
                        axisLine={false}
                        tickLine={false}
                    />
                    <YAxis
                        domain={[0, 'auto']}
                        allowDecimals={false}
                        width={48}
                        tick={AXIS_TICK}
                        axisLine={false}
                        tickLine={false}
                    />
                    <Tooltip labelFormatter={(v) => `경과 ${Number(v).toFixed(1)}초`} formatter={(v, name) => [`${Number(v).toFixed(1)} VU`, name]} />
                    <Area
                        type="linear"
                        dataKey="targetVus"
                        name="목표 VU"
                        stroke="#2563eb"
                        strokeWidth={2}
                        fill="#2563eb"
                        fillOpacity={0.06}
                        dot={false}
                        isAnimationActive={false}
                    />
                    <Area
                        type="stepAfter"
                        dataKey="activeVus"
                        name="관측 활성 VU"
                        stroke="#f97316"
                        strokeWidth={2}
                        fill="none"
                        dot={false}
                        connectNulls={false}
                        isAnimationActive={false}
                    />
                </AreaChart>
            </ResponsiveContainer>
        </div>
        <div className="live-chart-footer">파란색: 설정 목표 · 주황색: k6 관측값 (없으면 미표시)</div>
    </div>;
}
export function LiveTrendChart({ title, subtitle, unit, color, dataKey, history, durationSeconds, elapsedSeconds }: {
    title: string;
    subtitle: string;
    unit: string;
    color: string;
    dataKey: "rps" | "avgResponseTime" | "p95ResponseTime" | "p99ResponseTime" | "failureRate";
    history: LiveHistoryPoint[];
    durationSeconds: number;
    elapsedSeconds: number;
}) {
    const maxSecond = Math.max(1, durationSeconds, Math.ceil(elapsedSeconds));
    const data = history.map(point => ({
        time: point.time,
        value: point[dataKey],
    }));
    return (<div className="live-chart-panel">
        <div className="live-chart-topline">
            <div>
                <span className="live-chart-overline">{subtitle}</span>
                <h3>
                    {title}
                    <span>{unit}</span>
                </h3>
            </div>
            <span className="live-chart-period">테스트 시간 {maxSecond}초 · 1초 간격</span>
        </div>
        <div
            className="live-chart-container"
            role="img"
            aria-label={title}
        >
            <ResponsiveContainer
                width="100%"
                height="100%"
                minWidth={0}
            >
                <AreaChart data={data} margin={CHART_MARGIN}>
                    <CartesianGrid
                        stroke="#e8eef6"
                        strokeDasharray="4 5"
                        vertical={false}
                    />
                    <XAxis
                        dataKey="time"
                        type="number"
                        domain={[0, maxSecond]}
                        ticks={Array.from({ length: 6 }, (_, i) => Math.round(maxSecond * i / 5))}
                        tickFormatter={(value: number) => `${value}초`}
                        tick={AXIS_TICK}
                        axisLine={false}
                        tickLine={false}
                        allowDecimals={false}
                    />
                    <YAxis
                        tick={AXIS_TICK}
                        axisLine={false}
                        tickLine={false}
                        width={48}
                        domain={[0, dataKey === "failureRate" ? 100 : "auto"]}
                        tickFormatter={(value: number) => `${value}`}
                    />
                    <Tooltip
                        labelFormatter={(value) => `경과 ${value}초`}
                        formatter={(value) => [`${Number(value).toFixed(2)} ${unit}`, title]}
                        contentStyle={{ borderRadius: 12, border: "1px solid #e2e8f0", fontSize: 12 }}
                    />
                    <Area
                        type="monotone"
                        dataKey="value"
                        name={title}
                        stroke={color}
                        strokeWidth={3}
                        fill={color}
                        fillOpacity={0.10}
                        connectNulls={false}
                        dot={false}
                        activeDot={{ r: 5 }}
                        isAnimationActive={false}
                    />
                </AreaChart>
            </ResponsiveContainer>
        </div>
    </div>);
}
export function LiveTpsChart({ history, durationSeconds, elapsedSeconds }: LiveChartProps) {
    const maxSecond = Math.max(1, durationSeconds, Math.ceil(elapsedSeconds));
    return <div className="live-chart-panel">
        <div className="live-chart-topline">
            <div>
                <span className="live-chart-overline">TRANSACTION THROUGHPUT</span>
                <h3>전체 TPS / 성공 TPS</h3>
            </div>
            <span className="live-chart-period">최근 5초 기준</span>
        </div>
        <div
            className="live-chart-container"
            role="img"
            aria-label="전체 및 성공 TPS 그래프"
        >
            <ResponsiveContainer
                width="100%"
                height="100%"
                minWidth={0}
            >
                <AreaChart data={history} margin={CHART_MARGIN}>
                    <CartesianGrid
                        stroke="#e8eef6"
                        strokeDasharray="4 5"
                        vertical={false}
                    />
                    <XAxis
                        dataKey="time"
                        type="number"
                        domain={[0, maxSecond]}
                        tickFormatter={(v: number) => `${Math.round(v)}초`}
                        tick={AXIS_TICK}
                        axisLine={false}
                        tickLine={false}
                    />
                    <YAxis
                        domain={[0, 'auto']}
                        width={48}
                        tick={AXIS_TICK}
                        axisLine={false}
                        tickLine={false}
                    />
                    <Tooltip labelFormatter={v => `경과 ${v}초`} formatter={(v, name) => [`${Number(v).toFixed(2)} TPS`, name]} />
                    <Area
                        type="linear"
                        dataKey="tps"
                        name="전체 TPS"
                        stroke="#2563eb"
                        fill="#2563eb"
                        fillOpacity={0.08}
                        dot={false}
                        isAnimationActive={false}
                    />
                    <Area
                        type="linear"
                        dataKey="successfulTps"
                        name="성공 TPS"
                        stroke="#16a34a"
                        strokeDasharray="5 3"
                        fill="none"
                        dot={false}
                        isAnimationActive={false}
                    />
                </AreaChart>
            </ResponsiveContainer>
        </div>
        <div className="live-chart-footer">파란색: 전체 TPS · 녹색 점선: 성공 TPS</div>
    </div>;
}
const HTTP_GROUPS = ["1xx", "2xx", "3xx", "4xx", "5xx", "network", "unknown"];
const HTTP_COLORS = ["#64748b", "#16a34a", "#2563eb", "#d97706", "#dc2626", "#9333ea", "#94a3b8"];
const HTTP_STATUS_NAMES: Record<string, string> = { "0": "No Response", "200": "OK", "201": "Created", "202": "Accepted", "204": "No Content", "301": "Moved Permanently", "302": "Found", "304": "Not Modified", "400": "Bad Request", "401": "Unauthorized", "403": "Forbidden", "404": "Not Found", "409": "Conflict", "422": "Unprocessable Content", "429": "Too Many Requests", "500": "Internal Server Error", "502": "Bad Gateway", "503": "Service Unavailable", "504": "Gateway Timeout" };
function compareStatusCounts([codeA, countA]: [
    string,
    number
], [codeB, countB]: [
    string,
    number
]): number {
    return countB - countA || codeA.localeCompare(codeB, undefined, { numeric: true });
}
export function HttpAnalysisPanel({ analysis }: {
    analysis?: HttpAnalysis;
}) {
    if (!analysis)
        return <p className="muted">HTTP 응답 분석 데이터 없음</p>;
    const rows = Object.entries(analysis.statuses).sort(compareStatusCounts);
    const total = rows.reduce((sum, [, n]) => sum + n, 0);
    const group = (code: string) => code === "0" ? "network" : /^[1-5][0-9]{2}$/.test(code) ? code[0] + "xx" : "unknown";
    return <div className="http-analysis">
        <h3>HTTP 응답 분석 · {total.toLocaleString()}건</h3>
        <div className="http-groups">
            {HTTP_GROUPS.map((g,i)=>(
                <div key={g}>
                    <span>{g === "network" ? "연결 오류" : g === "unknown" ? "미분류" : g}</span>
                    <strong style={{ color: HTTP_COLORS[i] }}>{rows.filter(([c])=>group(c)===g).reduce((sum,[,n])=>sum+n,0).toLocaleString()}</strong>
                </div>
            ))}
        </div>
        <h4>상태 코드별 응답 분포</h4>
        {rows.map(([code,n])=>(
            <div className="http-status-row" key={code}>
                <span>{code}{HTTP_STATUS_NAMES[code] ?? ""}</span>
                <strong>{n.toLocaleString()}건 · {total ? (n/total*100).toFixed(2) : "0"}%</strong>
                <div className="http-bar">
                    <div style={{ width: `${total ? n / total * 100 : 0}%`, background: HTTP_COLORS[HTTP_GROUPS.indexOf(group(code))] }} />
                </div>
            </div>
        ))}
        <h4>오류 코드 상세</h4>
        {Object.keys(analysis.errors).length ? (
            <table className="http-error-table">
                <thead>
                <tr>
                    <th>HTTP 상태</th>
                    <th>k6 오류 코드</th>
                    <th>횟수</th>
                </tr>
                </thead>
                <tbody>
                {Object.entries(analysis.errors).sort(compareStatusCounts).map(([key,n])=>{const [status,error]=key.split(":");return (
                    <tr key={key}>
                        <td>{status}{HTTP_STATUS_NAMES[status] ?? ""}</td>
                        <td>{error === "unknown" ? "—" : error}</td>
                        <td>{n.toLocaleString()}</td>
                    </tr>
                )})}
                </tbody>
            </table>
        ) : (
            <p className="muted">4xx, 5xx 및 연결 오류 없음</p>
        )}
        {Object.entries(analysis.steps).sort(([a],[b])=>Number(a)-Number(b)).map(([step,counts])=>(
            <div key={step}>
                <h4>시나리오 {step}단계</h4>
                <p>{Object.entries(counts).sort(compareStatusCounts).map(([c,n])=>`${c}: ${n.toLocaleString()}건`).join(" · ")}</p>
            </div>
        ))}
        <p className="muted">HTTP 상태와 비즈니스 성공 여부는 다를 수 있습니다. 응답 본문은 수집하지 않습니다.</p>
    </div>;
}
export function LiveHttpChart({ history }: {
    history: LiveHistoryPoint[];
}) {
    return <div className="live-chart-panel">
        <h3>실시간 HTTP 응답 추이</h3>
        <div className="live-chart-container">
            <ResponsiveContainer
                width="100%"
                height="100%"
                minWidth={0}
            >
                <AreaChart data={history.map(p => ({ time: p.time, ...p.httpRates }))}>
                    <CartesianGrid strokeDasharray="4 5" />
                    <XAxis
                        dataKey="time"
                        type="number"
                        tickFormatter={(v: number) => `${v}초`}
                    />
                    <YAxis />
                    <Tooltip />
                    {HTTP_GROUPS.map((g,i)=>(
                        <Area
                            key={g}
                            dataKey={g}
                            name={g}
                            stroke={HTTP_COLORS[i]}
                            fill="none"
                            dot={false}
                            isAnimationActive={false}
                        />
                    ))}
                </AreaChart>
            </ResponsiveContainer>
        </div>
        <div className="live-chart-footer">최근 5초 구간 · req/s</div>
    </div>;
}
