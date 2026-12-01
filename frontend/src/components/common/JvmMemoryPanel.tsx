
import type { CSSProperties } from "react";

import type { BottleneckRule } from "../../types/monitoring-core";

// JVM & Application
import type { GcSummary } from "./JvmGcPanel";
import type { CpuThreadSummary } from "./CpuThreadPanel";
import type { PoolSummary } from "./HikariPoolPanel";
import type { TomcatSummary } from "./TomcatPanel";

// Database
import type { PostgresSummary } from "./PostgresPanel";
import type { MysqlSummary } from "./MysqlPanel";
import type { OracleSummary } from "./OraclePanel";
import type { MssqlSummary } from "./MssqlPanel";
import type { MongoSummary } from "./MongoPanel";

// Cache
import type { RedisSummary } from "./RedisPanel";
import type { MemcachedSummary } from "./MemcachedPanel";

// Message Broker
import type { KafkaSummary } from "./KafkaPanel";
import type { RabbitmqSummary } from "./RabbitmqPanel";

// Infrastructure
import type { DockerSummary } from "./DockerPanel";
import type { LinuxSummary } from "./LinuxPanel";
import type { WindowsSummary } from "./WindowsPanel";

/* ========================================
   Memory Types
======================================== */

type MemoryPoolSummary = {
    id: string;
    used?: number;
    max?: number;
    committed?: number;
};

type MemoryAreaSummary = {
    area: string;

    used?: number;
    max?: number;
    committed?: number;

    usagePercent?: number;
    peakUsed?: number;

    pools: MemoryPoolSummary[];
};

/* ========================================
   Monitoring Types
======================================== */

export type JvmMonitoring = {
    // Bottleneck Rules
    rules?: BottleneckRule[];

    // Collection Status
    failures: number;

    // JVM
    memory?: MemoryAreaSummary[];
    gc?: GcSummary;
    cpuThreads?: CpuThreadSummary;

    // Application
    hikari?: PoolSummary[];
    tomcat?: TomcatSummary[];

    // Database
    postgres?: PostgresSummary[];
    mysql?: MysqlSummary;
    oracle?: OracleSummary;
    mssql?: MssqlSummary;
    mongodb?: MongoSummary;

    // Cache
    redis?: RedisSummary;
    memcached?: MemcachedSummary;

    // Message Broker
    kafka?: KafkaSummary;
    rabbitmq?: RabbitmqSummary;

    // Infrastructure
    linux?: LinuxSummary;
    windows?: WindowsSummary;
    docker?: DockerSummary;

    // Extra Monitoring
    kubernetes?: DockerSummary;
    nginx?: DockerSummary;
    apache?: DockerSummary;
    custom?: DockerSummary;
};

/* ========================================
   Props
======================================== */

type Props = {
    monitoring?: JvmMonitoring;
};

/* ========================================
   Constants
======================================== */

const BYTES_PER_MIB = 1024 ** 2;
const UNKNOWN_VALUE = "—";

/* ========================================
   Styles
======================================== */

const SECTION_STYLE: CSSProperties = {
    marginBlock: 16,
};

const TABLE_STYLE: CSSProperties = {
    width: "100%",
};

/* ========================================
   Format Utilities
======================================== */

function formatMemory(bytes?: number): string {
    if (bytes === undefined) {
        return UNKNOWN_VALUE;
    }

    const value = bytes / BYTES_PER_MIB;

    return `${value.toFixed(2)} MiB`;
}

function formatUsagePercent(value?: number): string {
    if (value === undefined) {
        return UNKNOWN_VALUE;
    }

    return `${value.toFixed(1)}%`;
}

function formatMemoryArea(area: string): string {
    return area === "heap"
        ? "Heap"
        : "Non-Heap";
}

/* ========================================
   JVM Memory Monitoring Panel
======================================== */

export default function JvmMemoryPanel({
                                           monitoring,
                                       }: Props) {
    if (!monitoring?.memory?.length) {
        return null;
    }

    const memoryAreas = monitoring.memory;

    /* ========================================
       Render
    ======================================== */

    return (
        <section style={SECTION_STYLE}>
            <h3>JVM 메모리 (실행 결과)</h3>

            {/* 지표 집계 기준 안내 */}
            <p>
                최대 사용량은 수집 시점 기준입니다.
                미지원 값은 —로 표시합니다.
                수집 실패: {monitoring.failures}회
            </p>

            {/* ========================================
                Memory Areas
            ======================================== */}

            {memoryAreas.map((memory) => (
                <div key={memory.area}>
                    {/* Heap / Non-Heap 구분 */}
                    <h4>
                        {formatMemoryArea(memory.area)}
                    </h4>

                    {/* ========================================
                        Memory Usage Summary
                    ======================================== */}

                    <p>
                        사용 {formatMemory(memory.used)}
                        {" / "}
                        최대 {formatMemory(memory.max)}
                        {" · "}
                        확보 {formatMemory(memory.committed)}
                        {" · "}
                        사용률 {formatUsagePercent(memory.usagePercent)}
                        {" · "}
                        최대 관측 {formatMemory(memory.peakUsed)}
                    </p>

                    {/* ========================================
                        Memory Pool Metrics
                    ======================================== */}

                    <table style={TABLE_STYLE}>
                        <thead>
                        <tr>
                            <th>Memory Pool</th>
                            <th>Used</th>
                            <th>Committed</th>
                            <th>Max</th>
                        </tr>
                        </thead>

                        <tbody>
                        {memory.pools.map((pool) => (
                            <tr key={pool.id}>
                                {/* 메모리 풀 이름 */}
                                <td>
                                    {pool.id}
                                </td>

                                {/* 사용 중인 메모리 */}
                                <td>
                                    {formatMemory(pool.used)}
                                </td>

                                {/* 확보된 메모리 */}
                                <td>
                                    {formatMemory(pool.committed)}
                                </td>

                                {/* 최대 메모리 */}
                                <td>
                                    {formatMemory(pool.max)}
                                </td>
                            </tr>
                        ))}
                        </tbody>
                    </table>
                </div>
            ))}
        </section>
    );
}
