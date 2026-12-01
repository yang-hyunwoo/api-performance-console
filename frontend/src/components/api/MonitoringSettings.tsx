
import { useState } from "react";
import type { CSSProperties } from "react";

import { RUNNER_URL } from "../../lib/api/runner-url";
import type { MonitoringConfig } from "../../lib/api/monitoring-config";

type Props = {
    value: MonitoringConfig;
    onChange: (value: MonitoringConfig) => void;
    disabled: boolean;
};

type AuthMode = "none" | "basic" | "bearer";

const MONITORING_TEST_URL = `${RUNNER_URL}/api/monitoring/test`;
const MONITORING_TEST_TIMEOUT = 8_000;

const MONITORING_INTERVALS = [2, 5, 10, 15, 30, 60];

const MONITORING_STYLE: CSSProperties = {
    display: "grid",
    gap: 8,
    border: "1px solid var(--border-color, #888)",
    padding: 12,
    borderRadius: 8,
};

export default function MonitoringSettings({
                                               value,
                                               onChange,
                                               disabled,
                                           }: Props) {
    /* ========================================
       State
    ======================================== */

    const [mode, setMode] = useState<AuthMode>("none");
    const [username, setUsername] = useState("");
    const [secret, setSecret] = useState("");
    const [busy, setBusy] = useState(false);
    const [result, setResult] = useState("");

    const isDisabled = disabled || busy;

    /* ========================================
       Monitoring Settings
    ======================================== */

    const monitoringUrlPlaceholder =
        value.provider === "actuator"
            ? "http://localhost:8080/actuator"
            : "http://localhost:8080/actuator/prometheus";

    function handleEnabledChange(enabled: boolean) {
        onChange({
            ...value,
            enabled,
            url: enabled ? value.url : "",
        });
    }

    function handleProviderChange(provider: string) {
        onChange({
            ...value,
            provider:
                provider === "prometheus"
                    ? "prometheus"
                    : "actuator",
        });
    }

    function handleUrlChange(url: string) {
        onChange({
            ...value,
            url,
        });
    }

    function handleIntervalChange(intervalSeconds: number) {
        onChange({
            ...value,
            intervalSeconds,
        });
    }

    /* ========================================
       Authentication Settings
    ======================================== */

    function handleAuthModeChange(nextMode: AuthMode) {
        setMode(nextMode);
        setSecret("");
        setUsername("");
        setResult("");
    }

    function createCredentials() {
        switch (mode) {
            case "basic":
                return {
                    mode,
                    username,
                    password: secret,
                };

            case "bearer":
                return {
                    mode,
                    token: secret,
                };

            default:
                return {
                    mode,
                };
        }
    }

    /* ========================================
       Connection Test
    ======================================== */

    async function connect() {
        setBusy(true);
        setResult("");

        try {
            const credentials = createCredentials();

            const response = await fetch(MONITORING_TEST_URL, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    config: value,
                    credentials,
                }),
                signal: AbortSignal.timeout(
                    MONITORING_TEST_TIMEOUT
                ),
            });

            const data = await response.json();

            const status =
                response.ok && data.ok
                    ? "성공"
                    : "실패";

            setResult(`${status}: ${data.message}`);
        } catch {
            setResult("연결 테스트 요청 실패");
        } finally {
            setBusy(false);
            setSecret("");
        }
    }

    /* ========================================
       Render
    ======================================== */

    return (
        <fieldset
            disabled={isDisabled}
            style={MONITORING_STYLE}
        >
            <legend>
                기존 단일 모니터링 (다중 설정이 없을 때 실행)
            </legend>

            {/* 모니터링 활성화 */}
            <label className="project-gateway-toggle">
                <input
                    type="checkbox"
                    checked={value.enabled}
                    onChange={(event) => {
                        handleEnabledChange(event.target.checked);
                    }}
                />

                모니터링 활성화
            </label>

            {value.enabled ? (
                <>
                    {/* ========================================
                        모니터링 수집 방식
                    ======================================== */}

                    <label htmlFor="monitor-provider">
                        수집 방식
                    </label>

                    <select
                        id="monitor-provider"
                        value={value.provider}
                        onChange={(event) => {
                            handleProviderChange(
                                event.target.value
                            );
                        }}
                    >
                        <option value="actuator">
                            Spring Boot Actuator
                        </option>

                        <option value="prometheus">
                            Prometheus Metrics Endpoint
                        </option>
                    </select>

                    {/* ========================================
                        모니터링 URL
                    ======================================== */}

                    <label htmlFor="monitor-url">
                        모니터링 URL
                    </label>

                    <input
                        id="monitor-url"
                        value={value.url}
                        maxLength={2048}
                        placeholder={monitoringUrlPlaceholder}
                        onChange={(event) => {
                            handleUrlChange(event.target.value);
                        }}
                    />

                    {/* ========================================
                        모니터링 수집 주기
                    ======================================== */}

                    <label htmlFor="monitor-interval">
                        수집 주기
                    </label>

                    <select
                        id="monitor-interval"
                        value={value.intervalSeconds}
                        onChange={(event) => {
                            handleIntervalChange(
                                Number(event.target.value)
                            );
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

                    {/* ========================================
                        연결 테스트 인증 방식
                    ======================================== */}

                    <label>
                        연결 테스트 인증 방식
                    </label>

                    <select
                        value={mode}
                        onChange={(event) => {
                            handleAuthModeChange(
                                event.target.value as AuthMode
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

                    {/* Basic Auth 사용자 이름 */}
                    {mode === "basic" && (
                        <input
                            aria-label="사용자 이름"
                            value={username}
                            autoComplete="off"
                            onChange={(event) => {
                                setUsername(event.target.value);
                            }}
                        />
                    )}

                    {/* 비밀번호 또는 Bearer Token */}
                    {mode !== "none" && (
                        <input
                            aria-label="인증 비밀값"
                            type="password"
                            value={secret}
                            autoComplete="new-password"
                            onChange={(event) => {
                                setSecret(event.target.value);
                            }}
                        />
                    )}

                    {/* ========================================
                        연결 테스트
                    ======================================== */}

                    <button
                        type="button"
                        disabled={busy || !value.url}
                        onClick={connect}
                    >
                        {busy
                            ? "연결 확인 중..."
                            : "연결 테스트"}
                    </button>

                    {/* 연결 테스트 결과 */}
                    {result && (
                        <small role="status">
                            {result}
                        </small>
                    )}

                    {/* 인증 정보 관리 안내 */}
                    <small>
                        인증 정보는 연결 테스트에만 사용하며
                        저장하지 않습니다.
                        실제 수집 인증은 백엔드 환경 변수
                        MONITORING_AUTH_프로젝트ID로 설정합니다.
                    </small>
                </>
            ) : (
                /* 모니터링 비활성화 안내 */
                <small>
                    비활성화 상태에서도 기존 k6 테스트는
                    정상적으로 이용할 수 있습니다.
                </small>
            )}
        </fieldset>
    );
}
