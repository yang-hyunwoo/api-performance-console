
import { useId } from "react";

import {
    LOAD_DURATIONS,
    SOAK_DURATIONS,
    LOAD_SLEEP_SECONDS,
    type ConstantLoadSettings,
    type RampingLoadSettings,
} from "../../lib/api/load-settings";

import "./LoadSettings.css";

type ArrivalSettings = {
    rate: string;
    startRate: string;
    maxVus: string;
    onStartRate: (value: string) => void;
    onRate: (value: string) => void;
    onMax: (value: string) => void;
};

interface Props extends ConstantLoadSettings {
    onVusChange: (value: string) => void;
    onDurationChange: (value: string) => void;
    onSleepChange: (value: number) => void;
    disabled?: boolean;
    maxVus?: number;
    deleteMode?: boolean;
    scenario?: boolean;
    ramping?: RampingLoadSettings;
    arrival?: ArrivalSettings;
}

export default function LoadSettings({
                                         vus,
                                         duration,
                                         sleepSeconds,
                                         onVusChange,
                                         onDurationChange,
                                         onSleepChange,
                                         disabled,
                                         maxVus,
                                         deleteMode,
                                         scenario,
                                         ramping,
                                         arrival,
                                     }: Props) {
    const id = useId();

    /* ========================================
       Load Mode
    ======================================== */

    const isRampingArrival =
        !deleteMode && ramping?.mode === "ramping-arrival";

    const isArrival =
        isRampingArrival ||
        (!deleteMode && ramping?.mode === "arrival");

    const ramp =
        (!isArrival || isRampingArrival) &&
        !deleteMode &&
        ramping &&
        ramping.mode !== "constant" &&
        ramping.mode !== "soak"
            ? ramping
            : undefined;

    const isSoak =
        !deleteMode && ramping?.mode === "soak";

    const isSpike =
        ramp?.mode === "spike";

    const hasRampStages =
        ramp?.mode === "ramping" ||
        ramp?.mode === "stress" ||
        isRampingArrival;

    /* ========================================
       Duration Options
    ======================================== */

    const durationOptions = LOAD_DURATIONS.map((option) => (
        <option
            key={option.value}
            value={option.value}
        >
            {option.label}
        </option>
    ));

    const soakDurationOptions = SOAK_DURATIONS.map((option) => (
        <option
            key={option.value}
            value={option.value}
        >
            {option.label}
        </option>
    ));

    /* ========================================
       Ramp Stage Settings
    ======================================== */

    const rampStages = ramp
        ? [
            {
                label: "Ramp-up",
                value: ramp.rampUpDuration,
                onChange: ramp.onRampUpChange,
            },
            {
                label: "유지",
                value: ramp.holdDuration,
                onChange: ramp.onHoldChange,
            },
            {
                label: "Ramp-down",
                value: ramp.rampDownDuration,
                onChange: ramp.onRampDownChange,
            },
        ]
        : [];

    /* ========================================
       Load Mode Handler
    ======================================== */

    function handleModeChange(value: string) {
        if (!ramping) {
            return;
        }

        switch (value) {
            case "ramping-arrival":
            case "arrival":
            case "soak":
            case "stress":
            case "spike":
            case "ramping":
                ramping.onModeChange(value);
                break;

            default:
                ramping.onModeChange("constant");
                break;
        }
    }

    /* ========================================
       Display Labels
    ======================================== */

    function getDurationLabel(): string {
        if (deleteMode) {
            return "실행 방식";
        }

        if (ramp) {
            return "전체 실행 시간";
        }

        return "실행 시간";
    }

    function getRampDescription(): string {
        if (ramp?.mode === "stress") {
            return "최대 VU의 25%, 50%, 75%, 100% 순서로 증가 및 유지 후 감소 (각 단계별 시간 적용)";
        }

        if (isRampingArrival) {
            return `${arrival?.startRate} → ${arrival?.rate} → 유지 → 0 회/초`;
        }

        return `0 → 최대 ${vus || 0} VU → 유지 → 0 VU (k6 ramping-vus)`;
    }

    const arrivalDescription = scenario
        ? "전체 시나리오 반복 시작률이며 HTTP 요청 수와 다릅니다. Sleep은 적용하지 않습니다."
        : "반복 시작률을 제어하며 Sleep은 적용하지 않습니다.";

    const sleepLabel = scenario
        ? "반복 사이 대기 시간 (초)"
        : "요청 간 대기 시간 (Sleep)";

    const sleepDescription = scenario
        ? "전체 단계를 한 번 실행한 뒤 기다리는 시간입니다. 0이면 바로 다음 반복을 시작합니다."
        : "각 VU가 요청을 완료한 후 다음 요청 전 대기합니다. 기본값은 0초입니다.";

    /* ========================================
       Render
    ======================================== */

    return (
        <div className="load-settings">

            {/* ========================================
                부하 테스트 방식
            ======================================== */}

            {!deleteMode && ramping && (
                <div className="field">
                    <label htmlFor={`${id}-mode`}>
                        부하 테스트 방식
                    </label>

                    <select
                        id={`${id}-mode`}
                        value={ramping.mode}
                        disabled={disabled}
                        onChange={(event) => {
                            handleModeChange(event.target.value);
                        }}
                    >
                        <option value="constant">
                            고정 VU
                        </option>

                        <option value="ramping">
                            단계별 부하 (Ramp-up / 유지 / Ramp-down)
                        </option>

                        <option value="spike">
                            급증 부하 (Spike)
                        </option>

                        <option value="stress">
                            한계 부하 (Stress)
                        </option>

                        <option value="soak">
                            장시간 부하 (Soak)
                        </option>

                        {arrival && (
                            <>
                                <option value="arrival">
                                    고정 유입률 (Arrival Rate)
                                </option>

                                <option value="ramping-arrival">
                                    단계별 유입률 (Ramping Arrival Rate)
                                </option>
                            </>
                        )}
                    </select>
                </div>
            )}

            {/* ========================================
                기본 부하 설정
            ======================================== */}

            <div className="settings-grid">

                {/* 가상 사용자 수 */}
                <div className="field">
                    <label htmlFor={`${id}-vus`}>
                        {isArrival
                            ? "사전 할당 VU"
                            : "가상 사용자 (VU)"}
                    </label>

                    <input
                        id={`${id}-vus`}
                        type="number"
                        min={1}
                        max={maxVus}
                        value={vus}
                        disabled={disabled}
                        onChange={(event) => {
                            onVusChange(event.target.value);
                        }}
                    />
                </div>

                {/* 실행 시간 */}
                <div className="field">
                    <label htmlFor={`${id}-duration`}>
                        {getDurationLabel()}
                    </label>

                    {deleteMode || ramp ? (
                        <input
                            id={`${id}-duration`}
                            readOnly
                            className="readonly-input"
                            value={
                                deleteMode
                                    ? "ID별 1회 요청"
                                    : `${ramp?.durationSeconds}초`
                            }
                        />
                    ) : (
                        <select
                            id={`${id}-duration`}
                            value={duration}
                            disabled={disabled}
                            onChange={(event) => {
                                onDurationChange(event.target.value);
                            }}
                        >
                            {isSoak
                                ? soakDurationOptions
                                : durationOptions}
                        </select>
                    )}
                </div>
            </div>

            {/* ========================================
                Soak Test
            ======================================== */}

            {isSoak && (
                <small className="muted">
                    일정한 VU를 장시간 유지합니다.
                    테스트 서버와 디스크 사용량을 확인하세요.
                </small>
            )}

            {/* ========================================
                Spike Test
            ======================================== */}

            {isSpike && ramp && (
                <>
                    <small className="muted">
                        0 → 최대 {vus || 0} VU (1초)
                        → 유지 ({ramp.holdDuration})
                        → 0 VU (1초)
                    </small>

                    <div className="field">
                        <label htmlFor={`${id}-spike-hold`}>
                            급증 유지 시간
                        </label>

                        <select
                            id={`${id}-spike-hold`}
                            value={ramp.holdDuration}
                            disabled={disabled}
                            onChange={(event) => {
                                ramp.onHoldChange(event.target.value);
                            }}
                        >
                            {durationOptions}
                        </select>
                    </div>
                </>
            )}

            {/* ========================================
                Ramp-up / Hold / Ramp-down
            ======================================== */}

            {hasRampStages && ramp && (
                <div className="ramp-stages">
                    {rampStages.map((stage, index) => (
                        <div
                            key={stage.label}
                            className="field"
                        >
                            <label htmlFor={`${id}-stage-${index}`}>
                                {stage.label}
                            </label>

                            <select
                                id={`${id}-stage-${index}`}
                                value={stage.value}
                                disabled={disabled}
                                onChange={(event) => {
                                    stage.onChange(event.target.value);
                                }}
                            >
                                {durationOptions}
                            </select>
                        </div>
                    ))}

                    <small className="muted">
                        {getRampDescription()}
                    </small>
                </div>
            )}

            {/* ========================================
                Arrival Rate Settings
            ======================================== */}

            {isArrival && arrival && (
                <div className="settings-grid">

                    {/* 시작 반복 횟수 */}
                    {isRampingArrival && (
                        <div className="field">
                            <label htmlFor={`${id}-start-rate`}>
                                초당 시작 반복 횟수
                            </label>

                            <input
                                id={`${id}-start-rate`}
                                type="number"
                                min={0}
                                max={Number(arrival.rate)}
                                value={arrival.startRate}
                                disabled={disabled}
                                onChange={(event) => {
                                    arrival.onStartRate(
                                        event.target.value
                                    );
                                }}
                            />
                        </div>
                    )}

                    {/* 목표 반복 횟수 */}
                    <div className="field">
                        <label htmlFor={`${id}-rate`}>
                            초당 목표 반복 횟수
                        </label>

                        <input
                            id={`${id}-rate`}
                            type="number"
                            min={1}
                            max={10000}
                            value={arrival.rate}
                            disabled={disabled}
                            onChange={(event) => {
                                arrival.onRate(event.target.value);
                            }}
                        />
                    </div>

                    {/* 최대 VU */}
                    <div className="field">
                        <label htmlFor={`${id}-max`}>
                            최대 VU
                        </label>

                        <input
                            id={`${id}-max`}
                            type="number"
                            min={Number(vus)}
                            max={1501}
                            value={arrival.maxVus}
                            disabled={disabled}
                            onChange={(event) => {
                                arrival.onMax(event.target.value);
                            }}
                        />
                    </div>

                    <small className="muted">
                        {arrivalDescription}
                    </small>
                </div>
            )}

            {/* ========================================
                Sleep Settings
            ======================================== */}

            {!deleteMode && !isArrival && (
                <div className="field">
                    <label htmlFor={`${id}-sleep`}>
                        {sleepLabel}
                    </label>

                    <select
                        id={`${id}-sleep`}
                        value={sleepSeconds}
                        disabled={disabled}
                        onChange={(event) => {
                            onSleepChange(
                                Number(event.target.value)
                            );
                        }}
                    >
                        {LOAD_SLEEP_SECONDS.map((seconds) => (
                            <option
                                key={seconds}
                                value={seconds}
                            >
                                {seconds === 0
                                    ? "0초 — 대기 없이 최대 처리량 측정"
                                    : `${seconds}초`}
                            </option>
                        ))}
                    </select>

                    <small className="muted">
                        {sleepDescription}
                    </small>
                </div>
            )}
        </div>
    );
}
