
import { useState } from "react";

import { RUNNER_URL } from "../../lib/api/runner-url";
import type { MonitoringTarget } from "../../types/monitoring-core";

type Props = {
    target: MonitoringTarget;
};

const MONITORING_TARGET_TEST_URL =
    `${RUNNER_URL}/api/monitoring/target/test`;

const CONNECTION_TIMEOUT = 8_000;
const MAX_CREDENTIAL_LENGTH = 4096;

export default function MonitoringTargetConnection({
                                                       target,
                                                   }: Props) {
    /* ========================================
       State
    ======================================== */

    const [username, setUsername] = useState("");
    const [secret, setSecret] = useState("");
    const [busy, setBusy] = useState(false);
    const [result, setResult] = useState("");

    /* ========================================
       Authentication Settings
    ======================================== */

    const mode = target.authMode ?? "none";

    const isBasicAuth = mode === "basic";
    const requiresCredentials = mode !== "none";

    const isConnectDisabled =
        busy ||
        !target.url.trim() ||
        (requiresCredentials && !secret) ||
        (isBasicAuth && !username);

    /* ========================================
       Credential Configuration
    ======================================== */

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

            const response = await fetch(
                MONITORING_TARGET_TEST_URL,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({
                        target: {
                            ...target,
                            name: target.name.trim(),
                            url: target.url.trim(),
                        },
                        credentials,
                    }),
                    signal: AbortSignal.timeout(
                        CONNECTION_TIMEOUT
                    ),
                    cache: "no-store",
                }
            );

            const data = await response.json();

            const status =
                response.ok && data.ok
                    ? "성공"
                    : "실패";

            const elapsedMessage =
                typeof data.elapsedMs === "number"
                    ? ` (${data.elapsedMs}ms)`
                    : "";

            setResult(
                `${status}: ${data.message}${elapsedMessage}`
            );
        } catch {
            setResult("연결 테스트 요청 실패");
        } finally {
            setBusy(false);
            setSecret("");
            setUsername("");
        }
    }

    /* ========================================
       Render
    ======================================== */

    return (
        <fieldset
            disabled={busy}
            className="monitoring-target-card"
        >
            <legend>대상별 연결 테스트</legend>

            {/* Basic Auth 사용자 이름 */}
            {isBasicAuth && (
                <label>
                    사용자 이름

                    <input
                        autoComplete="off"
                        value={username}
                        maxLength={MAX_CREDENTIAL_LENGTH}
                        onChange={(event) => {
                            setUsername(event.target.value);
                        }}
                    />
                </label>
            )}

            {/* 비밀번호 또는 Bearer Token */}
            {requiresCredentials && (
                <label>
                    인증 비밀값

                    <input
                        type="password"
                        autoComplete="new-password"
                        value={secret}
                        maxLength={MAX_CREDENTIAL_LENGTH}
                        onChange={(event) => {
                            setSecret(event.target.value);
                        }}
                    />
                </label>
            )}

            {/* 연결 테스트 실행 */}
            <button
                type="button"
                disabled={isConnectDisabled}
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
                비밀값은 이번 연결 테스트에만 사용합니다.
                실제 수집 인증은 백엔드 대상별 환경 변수로 설정합니다.
            </small>
        </fieldset>
    );
}
