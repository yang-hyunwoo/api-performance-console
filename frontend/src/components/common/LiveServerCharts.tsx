import { useState } from "react";
import {
    AreaChart,
    Area,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    ResponsiveContainer,
    Legend,
} from "recharts";

import type { LiveServerPoint } from "../../types/test-monitoring";
import { extraLabel } from "./ExtraPanel";

type Series = {
    key: string;
    label: string;
};

type ChartConfig = {
    title: string;
    unit: string;
    series: Series[];
};

type ServerChartProps = ChartConfig & {
    history: LiveServerPoint[];
    end: number;
};

type Props = {
    archived?: boolean;
    history: LiveServerPoint[];
    enabled?: boolean;
    durationSeconds: number;
    elapsedSeconds: number;
};

const COLORS = ["#2563eb", "#16a34a", "#d97706", "#9333ea"];
const MAX_DIMENSIONS = 32;
const EXTRA_KINDS = ["kubernetes", "nginx", "apache", "custom"] as const;

function createChart(
    title: string,
    unit: string,
    keys: string[],
    labels: string[] = keys,
    kind?: string,
    dimension = "instance",
): ChartConfig {
    return {
        title,
        unit,
        series: keys.map((key, index) => ({
            key: kind ? JSON.stringify([kind, dimension, key]) : key,
            label: labels[index],
        })),
    };
}

/* Static chart definitions, in display order. */
const BEFORE_EXTRA_CHARTS: ChartConfig[] = [
    // memcached
    createChart(
        "Memcached Connections",
        "개",
        ["connections", "maxConnections", "items"],
        undefined,
        "memcached",
    ),
    createChart(
        "Memcached Memory",
        "bytes",
        ["usedBytes", "maxBytes"],
        undefined,
        "memcached",
    ),
    createChart(
        "Memcached Usage / Hit",
        "%",
        ["memoryUsagePercent", "connectionUsagePercent", "cacheHitPercent"],
        undefined,
        "memcached",
    ),
    createChart(
        "Memcached Commands",
        "회/s",
        ["getPerSecond", "setPerSecond", "hitsPerSecond", "missesPerSecond"],
        undefined,
        "memcached",
    ),
    createChart(
        "Memcached Evictions",
        "회/s",
        ["evictionsPerSecond", "reclaimedPerSecond"],
        undefined,
        "memcached",
    ),
    createChart(
        "Memcached Network",
        "bytes/s",
        ["receivedBytesPerSecond", "sentBytesPerSecond"],
        undefined,
        "memcached",
    ),
    createChart(
        "Memcached Up",
        "0/1",
        ["up"],
        undefined,
        "memcached",
    ),
    // linux
    createChart(
        "Linux CPU",
        "%",
        ["cpuUsagePercent"],
        undefined,
        "linux",
    ),
    createChart(
        "Linux Memory",
        "bytes",
        ["usedBytes", "maxBytes"],
        undefined,
        "linux",
    ),
    createChart(
        "Linux Usage",
        "%",
        ["memoryUsagePercent", "filesystemUsagePercent", "swapUsagePercent"],
        undefined,
        "linux",
    ),
    createChart(
        "Linux Disk",
        "bytes/s",
        ["readBytesPerSecond", "writeBytesPerSecond"],
        undefined,
        "linux",
    ),
    createChart(
        "Linux Network",
        "bytes/s",
        ["receivedBytesPerSecond", "sentBytesPerSecond"],
        undefined,
        "linux",
    ),
    createChart(
        "Linux Load",
        "ratio",
        ["load1", "load5", "load15"],
        undefined,
        "linux",
    ),
    // windows
    createChart(
        "Windows CPU",
        "%",
        ["cpuUsagePercent"],
        undefined,
        "windows",
    ),
    createChart(
        "Windows Memory",
        "bytes",
        ["usedBytes", "maxBytes"],
        undefined,
        "windows",
    ),
    createChart(
        "Windows Usage",
        "%",
        ["memoryUsagePercent", "filesystemUsagePercent", "swapUsagePercent"],
        undefined,
        "windows",
    ),
    createChart(
        "Windows Disk",
        "bytes/s",
        ["readBytesPerSecond", "writeBytesPerSecond"],
        undefined,
        "windows",
    ),
    createChart(
        "Windows Network",
        "bytes/s",
        ["receivedBytesPerSecond", "sentBytesPerSecond"],
        undefined,
        "windows",
    ),
    createChart(
        "Windows Load",
        "ratio",
        ["load1", "load5", "load15"],
        undefined,
        "windows",
    ),
];

const AFTER_EXTRA_CHARTS: ChartConfig[] = [
    // docker
    createChart(
        "Docker CPU",
        "%",
        ["cpuUsagePercent"],
        undefined,
        "docker",
    ),
    createChart(
        "Docker Memory",
        "bytes",
        ["usedBytes", "maxBytes"],
        undefined,
        "docker",
    ),
    createChart(
        "Docker Usage",
        "%",
        ["memoryUsagePercent", "filesystemUsagePercent", "swapUsagePercent"],
        undefined,
        "docker",
    ),
    createChart(
        "Docker Disk",
        "bytes/s",
        ["readBytesPerSecond", "writeBytesPerSecond"],
        undefined,
        "docker",
    ),
    createChart(
        "Docker Network",
        "bytes/s",
        ["receivedBytesPerSecond", "sentBytesPerSecond"],
        undefined,
        "docker",
    ),
    createChart(
        "Docker Load",
        "ratio",
        ["load1", "load5", "load15"],
        undefined,
        "docker",
    ),
    // rabbitmq
    createChart(
        "RabbitMQ Queue",
        "개",
        ["messages", "ready", "unacked"],
        undefined,
        "rabbitmq",
    ),
    createChart(
        "RabbitMQ Throughput",
        "회/s",
        ["publishedPerSecond", "deliveredPerSecond", "ackedPerSecond", "redeliveredPerSecond"],
        undefined,
        "rabbitmq",
    ),
    createChart(
        "RabbitMQ Connections",
        "개",
        ["connections", "channels", "consumers"],
        undefined,
        "rabbitmq",
    ),
    createChart(
        "RabbitMQ Memory",
        "bytes",
        ["memoryBytes", "memoryLimitBytes"],
        undefined,
        "rabbitmq",
    ),
    createChart(
        "RabbitMQ Memory Usage",
        "%",
        ["memoryUsagePercent"],
        undefined,
        "rabbitmq",
    ),
    // kafka
    createChart(
        "Kafka Broker / Topic",
        "개",
        ["brokers", "topics", "partitions"],
        undefined,
        "kafka",
    ),
    createChart(
        "Kafka Consumer Lag",
        "개",
        ["consumerLag"],
        undefined,
        "kafka",
    ),
    createChart(
        "Kafka Replication",
        "개",
        ["underReplicated", "offlinePartitions"],
        undefined,
        "kafka",
    ),
    createChart(
        "Kafka Messages",
        "회/s",
        ["messagesPerSecond"],
        undefined,
        "kafka",
    ),
    createChart(
        "Kafka Network",
        "bytes/s",
        ["receivedBytesPerSecond", "sentBytesPerSecond"],
        undefined,
        "kafka",
    ),
    createChart(
        "Kafka Request latency",
        "s",
        ["produceSeconds", "fetchSeconds"],
        undefined,
        "kafka",
    ),
    createChart(
        "Kafka Up",
        "0/1",
        ["up"],
        undefined,
        "kafka",
    ),
    // redis
    createChart(
        "Redis Clients",
        "개",
        ["connections", "blockedClients", "replicas"],
        undefined,
        "redis",
    ),
    createChart(
        "Redis Memory",
        "bytes",
        ["usedBytes", "maxBytes", "rssBytes"],
        undefined,
        "redis",
    ),
    createChart(
        "Redis Usage / Hit",
        "%",
        ["memoryUsagePercent", "cacheHitPercent"],
        undefined,
        "redis",
    ),
    createChart(
        "Redis Commands",
        "회/s",
        ["commandsPerSecond"],
        undefined,
        "redis",
    ),
    createChart(
        "Redis Keys / Rejected",
        "회/s",
        ["evictionsPerSecond", "expiredPerSecond", "rejectedPerSecond"],
        undefined,
        "redis",
    ),
    createChart(
        "Redis Network",
        "bytes/s",
        ["receivedBytesPerSecond", "sentBytesPerSecond"],
        undefined,
        "redis",
    ),
    createChart(
        "Redis Persistence / Link",
        "0/1",
        ["up", "rdbStatus", "aofEnabled", "aofStatus", "masterLinkUp"],
        undefined,
        "redis",
    ),
    createChart(
        "Redis Master last I/O",
        "s",
        ["masterLastIoSeconds"],
        undefined,
        "redis",
    ),
    createChart(
        "Redis Fragmentation",
        "ratio",
        ["fragmentationRatio"],
        undefined,
        "redis",
    ),
    // mongodb
    createChart(
        "MongoDB Connections",
        "개",
        ["connections", "availableConnections", "openCursors"],
        undefined,
        "mongodb",
    ),
    createChart(
        "MongoDB Operations",
        "회/s",
        ["insertPerSecond", "queryPerSecond", "updatePerSecond", "deletePerSecond", "commandPerSecond", "getmorePerSecond"],
        undefined,
        "mongodb",
    ),
    createChart(
        "MongoDB Usage",
        "%",
        ["connectionUsagePercent", "cacheUsagePercent"],
        undefined,
        "mongodb",
    ),
    createChart(
        "MongoDB Memory / Cache",
        "bytes",
        ["residentBytes", "virtualBytes", "cacheBytes", "cacheMaxBytes"],
        undefined,
        "mongodb",
    ),
    createChart(
        "MongoDB Replication Lag",
        "s",
        ["replicationLagSeconds"],
        undefined,
        "mongodb",
    ),
    createChart(
        "MongoDB Network",
        "bytes/s",
        ["receivedBytesPerSecond", "sentBytesPerSecond"],
        undefined,
        "mongodb",
    ),
    createChart(
        "MongoDB Documents",
        "회/s",
        ["documentsReturnedPerSecond", "documentsInsertedPerSecond", "documentsUpdatedPerSecond", "documentsDeletedPerSecond"],
        undefined,
        "mongodb",
    ),
    createChart(
        "MongoDB Cursor Timeout",
        "회/s",
        ["cursorTimeoutsPerSecond"],
        undefined,
        "mongodb",
    ),
    // mssql
    createChart(
        "MSSQL Connections / Blocking",
        "개",
        ["connections", "sessions", "blockedSessions"],
        undefined,
        "mssql",
    ),
    createChart(
        "MSSQL Throughput",
        "회/s",
        ["batchRequestsPerSecond", "tps", "lockWaitsPerSecond"],
        undefined,
        "mssql",
    ),
    createChart(
        "MSSQL Cache / Memory",
        "%",
        ["cacheHitPercent", "memoryUsagePercent"],
        undefined,
        "mssql",
    ),
    createChart(
        "MSSQL Memory",
        "bytes",
        ["memoryBytes", "targetMemoryBytes"],
        undefined,
        "mssql",
    ),
    createChart(
        "MSSQL Page Life",
        "s",
        ["pageLifeSeconds"],
        undefined,
        "mssql",
    ),
    createChart(
        "MSSQL Lock Wait",
        "ms",
        ["averageLockWaitMs"],
        undefined,
        "mssql",
    ),
    // oracle
    createChart(
        "Oracle 세션 / 프로세스",
        "개",
        ["activeSessions", "inactiveSessions", "sessions", "processes", "blockingSessions", "lockWaiting"],
        undefined,
        "oracle",
    ),
    createChart(
        "Oracle 사용률 / 캐시",
        "%",
        ["sessionUsagePercent", "processUsagePercent", "tablespaceUsagePercent", "cacheHitPercent", "rollbackPercent"],
        undefined,
        "oracle",
    ),
    createChart(
        "Oracle 처리량",
        "회/s",
        ["tps", "waitsPerSecond"],
        undefined,
        "oracle",
    ),
    createChart(
        "Oracle 평균 대기",
        "ms",
        ["averageWaitMs"],
        undefined,
        "oracle",
    ),
    createChart(
        "Oracle Tablespace",
        "bytes",
        ["tablespaceUsedBytes", "tablespaceCapacityBytes"],
        undefined,
        "oracle",
    ),
    // mysql
    createChart(
        "MySQL 연결 / 스레드",
        "개",
        ["connections", "running", "cached", "maxConnections"],
        ["Connected", "Running", "Cached", "Max"],
        "mysql",
    ),
    createChart(
        "MySQL QPS / 명시적 트랜잭션",
        "회/s",
        ["qps", "questionsPerSecond", "explicitTransactionsPerSecond", "slowQueriesPerSecond"],
        ["Queries", "Questions", "Commit + Rollback", "Slow queries"],
        "mysql",
    ),
    createChart(
        "MySQL 사용률 / 캐시",
        "%",
        ["connectionUsagePercent", "bufferUsagePercent", "cacheHitPercent"],
        ["Connection", "Buffer data", "Cache hit"],
        "mysql",
    ),
    createChart(
        "MySQL 잠금 대기",
        "개",
        ["lockWaiting"],
        ["Waiting"],
        "mysql",
    ),
    createChart(
        "MySQL 평균 잠금 대기",
        "ms",
        ["averageLockWaitMs"],
        ["Average"],
        "mysql",
    ),
    createChart(
        "MySQL 네트워크",
        "bytes/s",
        ["receivedBytesPerSecond", "sentBytesPerSecond"],
        ["Received", "Sent"],
        "mysql",
    ),
    // JVM
    createChart(
        "CPU",
        "%",
        ["process_cpu_usage", "system_cpu_usage"],
        ["Process", "System"],
    ),
    createChart(
        "JVM 메모리",
        "MiB",
        ["heapMiB", "nonheapMiB"],
        ["Heap", "Non-Heap"],
    ),
    createChart(
        "JVM 스레드",
        "개",
        ["jvm_threads_live", "jvm_threads_daemon", "blocked"],
        ["Live", "Daemon", "Blocked"],
    ),
    createChart(
        "GC 누적 발생량",
        "회",
        ["gcCount"],
        ["GC Count"],
    ),
    createChart(
        "GC Pause",
        "ms",
        ["gcPauseMs", "gcMaxMs"],
        ["관측 구간 누적", "시간 창 최대"],
    ),
];

function getDimensions(history: LiveServerPoint[], kind: string): string[] {
    const names = history.flatMap((point) =>
        Object.keys(point.values).flatMap((key) => {
            if (!key.startsWith("[")) {
                return [];
            }

            try {
                const [type, name] = JSON.parse(key);
                return type === kind && typeof name === "string" ? [name] : [];
            } catch {
                return [];
            }
        }),
    );

    return Array.from(new Set(names)).slice(0, MAX_DIMENSIONS);
}

function getExtraCharts(history: LiveServerPoint[]): ChartConfig[] {
    const keys = Array.from(new Set(history.flatMap((point) => Object.keys(point.values))));

    return EXTRA_KINDS.flatMap((kind) =>
        keys.filter((key) => {
            try {
                return JSON.parse(key)[0] === kind;
            } catch {
                return false;
            }
        }).slice(0, MAX_DIMENSIONS).map((key) => {
            const label = extraLabel(JSON.parse(key)[2]);
            return {
                title: `${kind} ${label}`,
                unit: "",
                series: [{ key, label }],
            };
        }),
    );
}

function ServerChart({ title, unit, series, history, end }: ServerChartProps) {
    const hasValues = history.some((point) =>
        series.some((item) => point.values[item.key] !== undefined),
    );

    if (!hasValues) {
        return null;
    }

    const data = history.map((point) => ({
        time: point.time,
        ...Object.fromEntries(series.map((item, index) => [
            `v${index}`,
            point.values[item.key] ?? null,
        ])),
    }));

    return (
        <div className="live-chart-panel">
            <h3>{title} ({unit})</h3>
            <div className="live-chart-container" role="img" aria-label={title}>
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                    <AreaChart data={data}>
                        <CartesianGrid strokeDasharray="4 5" />
                        <XAxis
                            dataKey="time"
                            type="number"
                            domain={[0, end]}
                            tickFormatter={(value) => `${Math.round(value)}초`}
                        />
                        <YAxis domain={["auto", "auto"]} />
                        <Tooltip labelFormatter={(value) => `경과 ${Number(value).toFixed(1)}초`} />
                        <Legend />
                        {series.map((item, index) => (
                            <Area
                                key={item.key}
                                dataKey={`v${index}`}
                                name={item.label}
                                stroke={COLORS[index % COLORS.length]}
                                fill="none"
                                dot={false}
                                connectNulls={false}
                                isAnimationActive={false}
                            />
                        ))}
                    </AreaChart>
                </ResponsiveContainer>
            </div>
        </div>
    );
}

export default function LiveServerCharts({
                                             history,
                                             enabled,
                                             durationSeconds,
                                             elapsedSeconds,
                                             archived = false,
                                         }: Props) {
    const [database, setDatabase] = useState("");
    const [pool, setPool] = useState("");
    const [connector, setConnector] = useState("");

    if (!enabled) {
        return null;
    }

    const end = Math.max(1, durationSeconds, Math.ceil(elapsedSeconds));
    const databases = getDimensions(history, "postgres");
    const pools = getDimensions(history, "pool");
    const connectors = getDimensions(history, "tomcat");

    const chosenDb = databases.includes(database) ? database : databases[0];
    const chosenPool = pools.includes(pool) ? pool : pools[0];
    const chosenConnector = connectors.includes(connector) ? connector : connectors[0];

    const renderChart = (config: ChartConfig) => (
        <ServerChart
            key={JSON.stringify(config.series.map((item) => item.key))}
            {...config}
            history={history}
            end={end}
        />
    );

    return (
        <section>
            <h3>{archived ? "저장된 서버 리소스 차트" : "서버 리소스 실시간 모니터링"}</h3>
            <p className="muted">
                k6와 동일한 경과 시간 기준 · 서버 수집 주기는 프로젝트 설정에 따릅니다.
                누락값은 0으로 표시하지 않습니다.
            </p>
            {!history.length && (
                <p>{archived ? "저장된 표본 없음" : "첫 서버 지표 수집 대기 중"}</p>
            )}
            {history.at(-1)?.failed && (
                <p role="status">
                    최근 서버 지표 수집 실패
                    {!archived && " · k6 테스트는 계속 진행됩니다."}
                </p>
            )}
            <div className="live-charts-grid">
                {BEFORE_EXTRA_CHARTS.map(renderChart)}
                {getExtraCharts(history).map(renderChart)}
                {AFTER_EXTRA_CHARTS.map(renderChart)}

                {/* PostgreSQL */}
                {chosenDb && (
                    <div>
                        <label>
                            PostgreSQL DB {" "}
                            <select value={chosenDb} onChange={(event) => setDatabase(event.target.value)}>
                                {databases.map((name) => <option key={name}>{name}</option>)}
                            </select>
                        </label>
                        {[
                            createChart("PostgreSQL 연결", "개", ["connections", "active"], ["Connections", "Active"], "postgres", chosenDb),
                            createChart("PostgreSQL TPS", "tx/s", ["tps"], ["TPS"], "postgres", chosenDb),
                            createChart("PostgreSQL Cache Hit", "%", ["cacheHitPercent"], ["Cache Hit"], "postgres", chosenDb),
                            createChart("PostgreSQL 세션", "개", ["idle", "idleInTransaction", "idleInTransactionAborted", "lockWaiting"], ["Idle", "Idle in transaction", "Aborted", "Lock wait"], "postgres", chosenDb),
                            createChart("PostgreSQL 사용률 / Rollback", "%", ["connectionUsagePercent", "rollbackPercent"], ["Connection usage", "Rollback"], "postgres", chosenDb),
                            createChart("PostgreSQL 장기 트랜잭션", "s", ["longTransactionSeconds", "maxTransactionSeconds"], ["All transactions", "Active transaction"], "postgres", chosenDb),
                            createChart("PostgreSQL 쿼리 처리량", "query/s", ["queriesPerSecond"], ["Queries/s"], "postgres", chosenDb),
                            createChart("PostgreSQL 평균 쿼리 시간", "ms", ["averageQueryMs"], ["Average execution"], "postgres", chosenDb),
                        ].map(renderChart)}
                    </div>
                )}

                {/* HikariCP */}
                {chosenPool && (
                    <div>
                        <label>
                            커넥션 풀 {" "}
                            <select value={chosenPool} onChange={(event) => setPool(event.target.value)}>
                                {pools.map((name) => <option key={name}>{name}</option>)}
                            </select>
                        </label>
                        {renderChart(createChart("HikariCP", "개", ["active", "idle", "pending", "max"], ["Active", "Idle", "Pending", "Max"], "pool", chosenPool))}
                    </div>
                )}

                {/* Tomcat */}
                {chosenConnector && (
                    <div>
                        <label>
                            Tomcat Connector {" "}
                            <select value={chosenConnector} onChange={(event) => setConnector(event.target.value)}>
                                {connectors.map((name) => <option key={name}>{name}</option>)}
                            </select>
                        </label>
                        {renderChart(createChart("Tomcat 스레드", "개", ["busy", "current", "config_max"], ["Busy", "Current", "Max"], "tomcat", chosenConnector))}
                    </div>
                )}
            </div>
        </section>
    );
}
