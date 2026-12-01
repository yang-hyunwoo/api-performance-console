
import { useId } from "react";

import "./ThresholdSettings.css";

/* ========================================
   Types
======================================== */

export type ThresholdKey =
    | "avg"
    | "p99"
    | "tps"
    | "p95"
    | "failure"
    | "rps"
    | "dropped";

type ThresholdField = {
    key: ThresholdKey;
    label: string;
    value: string | number;
    min: number;
    max: number;
    step: string | number;
    change: (value: string) => void;
};

/* ========================================
   Props
======================================== */

export interface ThresholdSettingsProps {
    enabled: boolean;
    disabled?: boolean;

    active: Record<ThresholdKey, boolean>;

    avg: string;
    p95: number | string;
    p99: string;

    failureRate: number | string;

    rps: number | string;
    tps: string;
    dropped: string;

    onEnabledChange: (value: boolean) => void;

    onActiveChange: (
        key: ThresholdKey,
        active: boolean
    ) => void;

    onAvgChange: (value: string) => void;
    onP95Change: (value: string) => void;
    onP99Change: (value: string) => void;

    onFailureRateChange: (value: string) => void;

    onRpsChange: (value: string) => void;
    onTpsChange: (value: string) => void;
    onDroppedChange: (value: string) => void;
}

/* ========================================
   Constants
======================================== */

const MAX_RESPONSE_TIME = 600_000;
const MAX_FAILURE_RATE = 100;
const MAX_THROUGHPUT = 1_000_000;
const MAX_DROPPED_ITERATIONS = 1_000_000_000;

/* ========================================
   Threshold Settings
======================================== */

export default function ThresholdSettings(
    props: ThresholdSettingsProps
) {
    const id = useId();

    /* ========================================
       Threshold Field Configuration
    ======================================== */

    const fields: ThresholdField[] = [
        {
            key: "avg",
            label: "평균 응답 시간 상한 (ms, 선택)",
            value: props.avg,
            min: 1,
            max: MAX_RESPONSE_TIME,
            step: "any",
            change: props.onAvgChange,
        },
        {
            key: "p99",
            label: "P99 상한 (ms, 선택)",
            value: props.p99,
            min: 1,
            max: MAX_RESPONSE_TIME,
            step: "any",
            change: props.onP99Change,
        },
        {
            key: "tps",
            label: "최소 성공 TPS (선택)",
            value: props.tps,
            min: 0.01,
            max: MAX_THROUGHPUT,
            step: "any",
            change: props.onTpsChange,
        },
        {
            key: "p95",
            label: "P95 상한 (ms)",
            value: props.p95,
            min: 1,
            max: MAX_RESPONSE_TIME,
            step: 1,
            change: props.onP95Change,
        },
        {
            key: "failure",
            label: "실패율 상한 (%, 이하)",
            value: props.failureRate,
            min: 0,
            max: MAX_FAILURE_RATE,
            step: 0.01,
            change: props.onFailureRateChange,
        },
        {
            key: "dropped",
            label: "미실행 반복 횟수 상한 (회)",
            value: props.dropped,
            min: 0,
            max: MAX_DROPPED_ITERATIONS,
            step: 1,
            change: props.onDroppedChange,
        },
        {
            key: "rps",
            label: "최소 RPS",
            value: props.rps,
            min: 0.01,
            max: MAX_THROUGHPUT,
            step: 0.01,
            change: props.onRpsChange,
        },
    ];

    /* ========================================
       Render
    ======================================== */

    return (
        <div className="threshold-config">

            {/* Threshold 자동 판정 활성화 */}
            <label className="threshold-toggle">
                <input
                    type="checkbox"
                    checked={props.enabled}
                    disabled={props.disabled}
                    onChange={(event) => {
                        props.onEnabledChange(
                            event.target.checked
                        );
                    }}
                />

                <strong>
                    성공 조건 (Threshold) 자동 판정
                </strong>
            </label>

            {/* ========================================
                Threshold Fields
            ======================================== */}

            {props.enabled && (
                <div className="threshold-grid">
                    {fields.map((field) => {
                        const isActive =
                            props.active[field.key];

                        const isDisabled =
                            props.disabled || !isActive;

                        return (
                            <div
                                key={field.key}
                                className="threshold-field"
                            >
                                {/* 개별 임계값 활성화 */}
                                <label className="threshold-toggle">
                                    <input
                                        type="checkbox"
                                        checked={isActive}
                                        disabled={props.disabled}
                                        onChange={(event) => {
                                            props.onActiveChange(
                                                field.key,
                                                event.target.checked
                                            );
                                        }}
                                    />

                                    {field.label}
                                </label>

                                {/* 임계값 입력 */}
                                <input
                                    id={`${id}-${field.key}`}
                                    type="number"
                                    min={field.min}
                                    max={field.max}
                                    step={field.step}
                                    value={field.value}
                                    aria-label={field.label}
                                    disabled={isDisabled}
                                    onChange={(event) => {
                                        field.change(
                                            event.target.value
                                        );
                                    }}
                                />
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
