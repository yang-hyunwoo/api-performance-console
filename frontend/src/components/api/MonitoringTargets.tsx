
import {
    MAX_MONITORING_TARGETS,
    parseMonitoringConfig,
    type MonitoringConfig,
} from "../../lib/api/monitoring-config";

import type { MonitoringTarget } from "../../types/monitoring-core";

import MonitoringTargetConnection from "./MonitoringTargetConnection";

import "./MonitoringTargets.css";

/* ========================================
   Types
======================================== */

type Props = {
    value: MonitoringConfig;
    onChange: (value: MonitoringConfig) => void;
    disabled: boolean;
};

type CustomMetric =
    NonNullable<MonitoringTarget["customMetrics"]>[number];

type BottleneckRule =
    NonNullable<MonitoringTarget["rules"]>[number];

/* ========================================
   Constants
======================================== */

const MAX_CUSTOM_METRICS = 16;
const MAX_BOTTLENECK_RULES = 32;

const MONITORING_INTERVALS = [2, 5, 10, 15, 30, 60];

const ADAPTER_OPTIONS = [
    { value: "generic", label: "Generic" },
    { value: "jvm", label: "JVM" },
    { value: "postgres", label: "PostgreSQL" },
    { value: "mysql", label: "MySQL / MariaDB" },
    { value: "oracle", label: "Oracle" },
    { value: "mssql", label: "MSSQL" },
    { value: "mongodb", label: "MongoDB" },
    { value: "redis", label: "Redis" },
    { value: "kafka", label: "Kafka" },
    { value: "memcached", label: "Memcached" },
    { value: "rabbitmq", label: "RabbitMQ" },
    { value: "docker", label: "Docker" },
    { value: "windows", label: "Windows" },
    { value: "linux", label: "Linux" },
    { value: "kubernetes", label: "Kubernetes" },
    { value: "nginx", label: "Nginx" },
    { value: "apache", label: "Apache" },
    { value: "custom", label: "Custom Prometheus" },
];

const PROMETHEUS_ONLY_ADAPTERS = [
    "postgres",
    "mysql",
    "oracle",
    "mssql",
    "mongodb",
    "redis",
    "kafka",
    "memcached",
    "rabbitmq",
    "docker",
    "windows",
    "linux",
    "kubernetes",
    "nginx",
    "apache",
    "custom",
];

const METRIC_UNITS = [
    "count",
    "bytes",
    "seconds",
    "milliseconds",
    "ratio",
    "percent",
    "unknown",
];

const RULE_STATISTICS = [
    "latest",
    "average",
    "peak",
] as const;

const RULE_OPERATORS = [
    "gt",
    "gte",
    "lt",
    "lte",
] as const;

const RULE_SEVERITIES = [
    "warning",
    "critical",
] as const;

/* ========================================
   Default Configuration
======================================== */

function createDefaultMetric(): CustomMetric {
    return {
        name: "",
        labels: {},
        type: "gauge",
        unit: "count",
    };
}

function createDefaultRule(): BottleneckRule {
    return {
        id: crypto.randomUUID(),
        metric: "memoryUsagePercent",
        statistic: "average",
        operator: "gte",
        threshold: 85,
        severity: "warning",
        minSamples: 3,
    };
}

/* ========================================
   Monitoring Targets
======================================== */

export default function MonitoringTargets({
                                              value,
                                              onChange,
                                              disabled,
                                          }: Props) {
    const targets = value.targets ?? [];

    const activeTargetCount = targets.filter(
        (target) => target.enabled
    ).length;

    const isTargetLimitReached =
        targets.length >= MAX_MONITORING_TARGETS;

    /* ========================================
       Target Management
    ======================================== */

    function replaceTargets(nextTargets: MonitoringTarget[]) {
        onChange({
            ...value,
            targets: nextTargets,
        });
    }

    function updateTarget(
        targetId: string,
        patch: Partial<MonitoringTarget>
    ) {
        const nextTargets = targets.map((target) =>
            target.id === targetId
                ? {
                    ...target,
                    ...patch,
                }
                : target
        );

        replaceTargets(nextTargets);
    }

    function addTarget(copyLegacy = false) {
        if (isTargetLimitReached) {
            return;
        }

        const newTarget: MonitoringTarget = {
            id: crypto.randomUUID(),

            name: copyLegacy
                ? "Legacy monitoring"
                : `Target ${targets.length + 1}`,

            adapter: "generic",

            provider: copyLegacy
                ? value.provider
                : "prometheus",

            enabled: copyLegacy
                ? value.enabled
                : false,

            url: copyLegacy
                ? value.url
                : "",

            intervalSeconds: copyLegacy
                ? value.intervalSeconds
                : 5,
        };

        replaceTargets([
            ...targets,
            newTarget,
        ]);
    }

    function removeTarget(target: MonitoringTarget) {
        const confirmed = window.confirm(
            `${target.name} 대상을 삭제할까요?`
        );

        if (!confirmed) {
            return;
        }

        replaceTargets(
            targets.filter(
                (item) => item.id !== target.id
            )
        );
    }

    /* ========================================
       Adapter Settings
    ======================================== */

    function isPrometheusOnlyAdapter(adapter: string): boolean {
        return PROMETHEUS_ONLY_ADAPTERS.includes(adapter);
    }

    function handleAdapterChange(
        target: MonitoringTarget,
        adapter: string
    ) {
        const patch: Partial<MonitoringTarget> = {
            adapter,
        };

        if (adapter === "custom") {
            patch.customMetrics =
                target.customMetrics ?? [
                    createDefaultMetric(),
                ];
        }

        if (isPrometheusOnlyAdapter(adapter)) {
            patch.provider = "prometheus";
        }

        updateTarget(target.id, patch);
    }

    function handleProviderChange(
        targetId: string,
        provider: string
    ) {
        updateTarget(targetId, {
            provider:
                provider === "actuator"
                    ? "actuator"
                    : "prometheus",
        });
    }

    function handleAuthModeChange(
        targetId: string,
        mode: string
    ) {
        switch (mode) {
            case "basic":
            case "bearer":
                updateTarget(targetId, {
                    authMode: mode,
                });
                break;

            default:
                updateTarget(targetId, {
                    authMode: "none",
                });
                break;
        }
    }

    /* ========================================
       Custom Metrics Management
    ======================================== */

    function updateCustomMetric(
        target: MonitoringTarget,
        metricIndex: number,
        patch: Partial<CustomMetric>
    ) {
        const metrics = target.customMetrics ?? [];

        const nextMetrics = metrics.map((metric, index) =>
            index === metricIndex
                ? {
                    ...metric,
                    ...patch,
                }
                : metric
        );

        updateTarget(target.id, {
            customMetrics: nextMetrics,
        });
    }

    function addCustomMetric(target: MonitoringTarget) {
        const metrics = target.customMetrics ?? [];

        if (metrics.length >= MAX_CUSTOM_METRICS) {
            return;
        }

        updateTarget(target.id, {
            customMetrics: [
                ...metrics,
                createDefaultMetric(),
            ],
        });
    }

    function removeCustomMetric(
        target: MonitoringTarget,
        metricIndex: number
    ) {
        const metrics = target.customMetrics ?? [];

        updateTarget(target.id, {
            customMetrics: metrics.filter(
                (_, index) => index !== metricIndex
            ),
        });
    }

    /* ========================================
       Custom Metric Label Validation
    ======================================== */

    function parseMetricLabels(
        input: string
    ): Record<string, string> {
        const labels = JSON.parse(input);

        if (
            !labels ||
            typeof labels !== "object" ||
            Array.isArray(labels)
        ) {
            throw new Error("Invalid label JSON");
        }

        const hasInvalidValue = Object.values(labels).some(
            (value) => typeof value !== "string"
        );

        if (hasInvalidValue) {
            throw new Error("Invalid label value");
        }

        return labels;
    }

    function handleMetricLabelsBlur(
        target: MonitoringTarget,
        metric: CustomMetric,
        metricIndex: number,
        input: HTMLInputElement
    ) {
        try {
            const labels = parseMetricLabels(input.value);

            updateCustomMetric(
                target,
                metricIndex,
                { labels }
            );
        } catch {
            input.value = JSON.stringify(metric.labels);

            window.alert("Label JSON을 확인하세요.");
        }
    }

    /* ========================================
       Bottleneck Rules Management
    ======================================== */

    function updateBottleneckRule(
        target: MonitoringTarget,
        ruleIndex: number,
        patch: Partial<BottleneckRule>
    ) {
        const rules = target.rules ?? [];

        const nextRules = rules.map((rule, index) =>
            index === ruleIndex
                ? {
                    ...rule,
                    ...patch,
                }
                : rule
        );

        updateTarget(target.id, {
            rules: nextRules,
        });
    }

    function addBottleneckRule(target: MonitoringTarget) {
        const rules = target.rules ?? [];

        if (rules.length >= MAX_BOTTLENECK_RULES) {
            return;
        }

        updateTarget(target.id, {
            rules: [
                ...rules,
                createDefaultRule(),
            ],
        });
    }

    function removeBottleneckRule(
        target: MonitoringTarget,
        ruleIndex: number
    ) {
        const rules = target.rules ?? [];

        updateTarget(target.id, {
            rules: rules.filter(
                (_, index) => index !== ruleIndex
            ),
        });
    }

    /* ========================================
       Monitoring Configuration Validation
    ======================================== */

    function validateMonitoringConfig(): string {
        try {
            parseMonitoringConfig({
                ...value,

                url: value.url.trim(),

                targets: targets.map((target) => ({
                    ...target,
                    name: target.name.trim(),
                    url: target.url.trim(),
                })),
            });

            return "";
        } catch (error) {
            return error instanceof Error
                ? error.message
                : String(error);
        }
    }

    const error = validateMonitoringConfig();

    /* ========================================
       Render
    ======================================== */

    return (
        <fieldset
            className="monitoring-targets"
            disabled={disabled}
        >
            <legend>다중 모니터링 대상 (선택)</legend>

            {/* 모니터링 대상 안내 */}
            <small>
                등록된 대상은 독립적으로 수집합니다.
                다중 대상 설정이 존재하면 기존 단일 설정 대신 사용합니다.
                대상별 차트 및 이력은 후속 단계에서 지원합니다.
            </small>

            {/* ========================================
                Target Actions
            ======================================== */}

            <div className="monitoring-target-actions">
                <strong>
                    {targets.length} / {MAX_MONITORING_TARGETS}개
                    {" · "}
                    활성 {activeTargetCount}개
                </strong>

                <button
                    type="button"
                    disabled={isTargetLimitReached}
                    onClick={() => addTarget()}
                >
                    대상 추가
                </button>

                {value.url && (
                    <button
                        type="button"
                        disabled={isTargetLimitReached}
                        onClick={() => addTarget(true)}
                    >
                        기존 설정 복사
                    </button>
                )}
            </div>

            {/* 등록된 대상이 없는 경우 */}
            {targets.length === 0 && (
                <small>
                    등록된 대상이 없습니다.
                </small>
            )}

            {/* ========================================
                Monitoring Target List
            ======================================== */}

            {targets.map((target) => (
                <fieldset
                    key={target.id}
                    className="monitoring-target-card"
                >
                    <legend>
                        {target.name || "새 대상"}
                    </legend>

                    {/* 대상 활성화 및 삭제 */}
                    <div className="monitoring-target-actions">
                        <label>
                            <input
                                type="checkbox"
                                checked={target.enabled}
                                onChange={(event) => {
                                    updateTarget(target.id, {
                                        enabled: event.target.checked,
                                    });
                                }}
                            />

                            활성화
                        </label>

                        <button
                            type="button"
                            className="management-danger"
                            onClick={() => removeTarget(target)}
                        >
                            삭제
                        </button>
                    </div>

                    {/* 대상 식별자 */}
                    <small>ID: {target.id}</small>

                    {/* 대상 이름 */}
                    <label>
                        대상 이름

                        <input
                            value={target.name}
                            maxLength={120}
                            onChange={(event) => {
                                updateTarget(target.id, {
                                    name: event.target.value,
                                });
                            }}
                        />
                    </label>

                    {/* ========================================
                        Adapter Settings
                    ======================================== */}

                    <label>
                        Adapter

                        <select
                            value={target.adapter}
                            onChange={(event) => {
                                handleAdapterChange(
                                    target,
                                    event.target.value
                                );
                            }}
                        >
                            {ADAPTER_OPTIONS.map((adapter) => (
                                <option
                                    key={adapter.value}
                                    value={adapter.value}
                                >
                                    {adapter.label}
                                </option>
                            ))}
                        </select>
                    </label>

                    {/* ========================================
                        Custom Prometheus Metrics
                    ======================================== */}

                    {target.adapter === "custom" && (
                        <div>
                            {(target.customMetrics ?? []).map(
                                (metric, metricIndex) => (
                                    <fieldset key={metricIndex}>

                                        {/* Metric Name */}
                                        <label>
                                            Metric

                                            <input
                                                value={metric.name}
                                                onChange={(event) => {
                                                    updateCustomMetric(
                                                        target,
                                                        metricIndex,
                                                        {
                                                            name: event.target.value,
                                                        }
                                                    );
                                                }}
                                            />
                                        </label>

                                        {/* Metric Type */}
                                        <label>
                                            Type

                                            <select
                                                value={metric.type}
                                                onChange={(event) => {
                                                    updateCustomMetric(
                                                        target,
                                                        metricIndex,
                                                        {
                                                            type:
                                                                event.target.value === "counter"
                                                                    ? "counter"
                                                                    : "gauge",
                                                        }
                                                    );
                                                }}
                                            >
                                                <option value="gauge">
                                                    gauge
                                                </option>

                                                <option value="counter">
                                                    counter
                                                </option>
                                            </select>
                                        </label>

                                        {/* Metric Unit */}
                                        <label>
                                            Unit

                                            <select
                                                value={metric.unit}
                                                onChange={(event) => {
                                                    updateCustomMetric(
                                                        target,
                                                        metricIndex,
                                                        {
                                                            unit: event.target.value,
                                                        }
                                                    );
                                                }}
                                            >
                                                {METRIC_UNITS.map((unit) => (
                                                    <option
                                                        key={unit}
                                                        value={unit}
                                                    >
                                                        {unit}
                                                    </option>
                                                ))}
                                            </select>
                                        </label>

                                        {/* Metric Labels */}
                                        <label>
                                            Label JSON (Enter 또는 포커스 이동 시 적용)

                                            <input
                                                key={JSON.stringify(metric.labels)}
                                                defaultValue={JSON.stringify(metric.labels)}
                                                onBlur={(event) => {
                                                    handleMetricLabelsBlur(
                                                        target,
                                                        metric,
                                                        metricIndex,
                                                        event.currentTarget
                                                    );
                                                }}
                                            />
                                        </label>

                                        {/* Metric Remove */}
                                        <button
                                            type="button"
                                            onClick={() => {
                                                removeCustomMetric(
                                                    target,
                                                    metricIndex
                                                );
                                            }}
                                        >
                                            지표 삭제
                                        </button>
                                    </fieldset>
                                )
                            )}

                            {/* Metric Add */}
                            <button
                                type="button"
                                disabled={
                                    (target.customMetrics?.length ?? 0) >=
                                    MAX_CUSTOM_METRICS
                                }
                                onClick={() => {
                                    addCustomMetric(target);
                                }}
                            >
                                지표 추가
                            </button>
                        </div>
                    )}

                    {/* ========================================
                        Bottleneck Rules
                    ======================================== */}

                    <fieldset>
                        <legend>
                            사용자 병목 규칙 (Gauge 집계 키)
                        </legend>

                        <small>
                            Custom 지표는 JSON 배열 키
                            [이름, labels, type, unit]을 사용합니다.
                            Counter 초당 증가량은 키 뒤에 PerSecond를 붙입니다.
                        </small>

                        {(target.rules ?? []).map(
                            (rule, ruleIndex) => (
                                <fieldset key={rule.id}>

                                    {/* Metric Key */}
                                    <label>
                                        지표 키

                                        <input
                                            value={rule.metric}
                                            onChange={(event) => {
                                                updateBottleneckRule(
                                                    target,
                                                    ruleIndex,
                                                    {
                                                        metric: event.target.value,
                                                    }
                                                );
                                            }}
                                        />
                                    </label>

                                    {/* Statistic */}
                                    <label>
                                        집계

                                        <select
                                            value={rule.statistic}
                                            onChange={(event) => {
                                                updateBottleneckRule(
                                                    target,
                                                    ruleIndex,
                                                    {
                                                        statistic:
                                                            event.target.value as BottleneckRule["statistic"],
                                                    }
                                                );
                                            }}
                                        >
                                            {RULE_STATISTICS.map((statistic) => (
                                                <option
                                                    key={statistic}
                                                    value={statistic}
                                                >
                                                    {statistic}
                                                </option>
                                            ))}
                                        </select>
                                    </label>

                                    {/* Operator */}
                                    <label>
                                        연산자

                                        <select
                                            value={rule.operator}
                                            onChange={(event) => {
                                                updateBottleneckRule(
                                                    target,
                                                    ruleIndex,
                                                    {
                                                        operator:
                                                            event.target.value as BottleneckRule["operator"],
                                                    }
                                                );
                                            }}
                                        >
                                            {RULE_OPERATORS.map((operator) => (
                                                <option
                                                    key={operator}
                                                    value={operator}
                                                >
                                                    {operator}
                                                </option>
                                            ))}
                                        </select>
                                    </label>

                                    {/* Threshold */}
                                    <label>
                                        임계값

                                        <input
                                            type="number"
                                            step="any"
                                            value={rule.threshold}
                                            onChange={(event) => {
                                                updateBottleneckRule(
                                                    target,
                                                    ruleIndex,
                                                    {
                                                        threshold: event.target.valueAsNumber,
                                                    }
                                                );
                                            }}
                                        />
                                    </label>

                                    {/* Minimum Samples */}
                                    <label>
                                        최소 표본

                                        <input
                                            type="number"
                                            min={1}
                                            max={3600}
                                            value={rule.minSamples}
                                            onChange={(event) => {
                                                updateBottleneckRule(
                                                    target,
                                                    ruleIndex,
                                                    {
                                                        minSamples: event.target.valueAsNumber,
                                                    }
                                                );
                                            }}
                                        />
                                    </label>

                                    {/* Severity */}
                                    <label>
                                        심각도

                                        <select
                                            value={rule.severity}
                                            onChange={(event) => {
                                                updateBottleneckRule(
                                                    target,
                                                    ruleIndex,
                                                    {
                                                        severity:
                                                            event.target.value as BottleneckRule["severity"],
                                                    }
                                                );
                                            }}
                                        >
                                            {RULE_SEVERITIES.map((severity) => (
                                                <option
                                                    key={severity}
                                                    value={severity}
                                                >
                                                    {severity}
                                                </option>
                                            ))}
                                        </select>
                                    </label>

                                    {/* Rule Remove */}
                                    <button
                                        type="button"
                                        onClick={() => {
                                            removeBottleneckRule(
                                                target,
                                                ruleIndex
                                            );
                                        }}
                                    >
                                        규칙 삭제
                                    </button>
                                </fieldset>
                            )
                        )}

                        {/* Rule Add */}
                        <button
                            type="button"
                            disabled={
                                (target.rules?.length ?? 0) >=
                                MAX_BOTTLENECK_RULES
                            }
                            onClick={() => {
                                addBottleneckRule(target);
                            }}
                        >
                            규칙 추가
                        </button>
                    </fieldset>

                    {/* ========================================
                        Provider Settings
                    ======================================== */}

                    <label>
                        Provider

                        <select
                            value={target.provider}
                            onChange={(event) => {
                                handleProviderChange(
                                    target.id,
                                    event.target.value
                                );
                            }}
                        >
                            <option
                                value="actuator"
                                disabled={
                                    isPrometheusOnlyAdapter(
                                        target.adapter
                                    )
                                }
                            >
                                Spring Boot Actuator
                            </option>

                            <option value="prometheus">
                                Prometheus
                            </option>
                        </select>
                    </label>

                    {/* ========================================
                        Monitoring URL
                    ======================================== */}

                    <label>
                        URL

                        <input
                            value={target.url}
                            maxLength={2048}
                            placeholder={
                                target.provider === "actuator"
                                    ? "http://localhost:8080/actuator"
                                    : "http://localhost:9187/metrics"
                            }
                            onChange={(event) => {
                                updateTarget(target.id, {
                                    url: event.target.value,
                                });
                            }}
                        />
                    </label>

                    {/* ========================================
                        Monitoring Interval
                    ======================================== */}

                    <label>
                        수집 주기

                        <select
                            value={target.intervalSeconds}
                            onChange={(event) => {
                                updateTarget(target.id, {
                                    intervalSeconds: Number(
                                        event.target.value
                                    ),
                                });
                            }}
                        >
                            {MONITORING_INTERVALS.map((seconds) => (
                                <option
                                    key={seconds}
                                    value={seconds}
                                >
                                    {seconds}초
                                </option>
                            ))}
                        </select>
                    </label>

                    {/* ========================================
                        Authentication Settings
                    ======================================== */}

                    <label>
                        인증 방식

                        <select
                            value={target.authMode ?? "none"}
                            onChange={(event) => {
                                handleAuthModeChange(
                                    target.id,
                                    event.target.value
                                );
                            }}
                        >
                            <option value="none">
                                인증 없음
                            </option>

                            <option value="basic">
                                Basic Auth
                            </option>

                            <option value="bearer">
                                Bearer Token
                            </option>
                        </select>
                    </label>

                    {/* ========================================
                        Connection Test
                    ======================================== */}

                    <MonitoringTargetConnection
                        key={JSON.stringify([
                            target.id,
                            target.url,
                            target.provider,
                            target.authMode,
                            target.adapter,
                            target.name,
                        ])}
                        target={target}
                    />
                </fieldset>
            ))}

            {/* ========================================
                Validation Error
            ======================================== */}

            {error && (
                <small role="alert">
                    {error}
                </small>
            )}

            {/* 저장 안내 */}
            <small>
                변경 사항은 프로젝트 설정 저장 버튼으로 저장합니다.
            </small>
        </fieldset>
    );
}
