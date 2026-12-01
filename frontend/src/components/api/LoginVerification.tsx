
import { useState } from "react";

import { RUNNER_URL } from "../../lib/api/runner-url";

import {
    buildRequestSettings,
    type RequestSettings,
} from "../../lib/auth/request-settings";

import LoginTemplateFields from "./LoginTemplateFields";

type Props = {
    settings: RequestSettings;
    baseUrl: string;
    disabled: boolean;
};

type VerificationResult = {
    ok: boolean;
    message: string;
};

const LOGIN_VERIFY_URL = `${RUNNER_URL}/api/auth/login/verify`;
const LOGIN_VERIFY_TIMEOUT = 60_000;

export default function LoginVerification({
                                              settings,
                                              baseUrl,
                                              disabled,
                                          }: Props) {
    /* ========================================
       State
    ======================================== */

    const [values, setValues] = useState<Record<string, string>>({});
    const [body, setBody] = useState("");
    const [targetPath, setTargetPath] = useState("/");
    const [busy, setBusy] = useState(false);

    const [result, setResult] =
        useState<VerificationResult | null>(null);

    /* ========================================
       Authentication Settings
    ======================================== */

    const isSessionMode = settings.authMode === "session";
    const isDisabled = busy || disabled;

    const login = isSessionMode
        ? settings.sessionLogin
        : settings.autoLogin;

    /* ========================================
       Request Configuration
    ======================================== */

    function createRequestConfig() {
        const candidate = {
            ...login,
            body,
            templateValues: values,
        };

        return buildRequestSettings({
            ...settings,
            headers: [],
            bearerToken: "",
            cookie: "",

            ...(isSessionMode
                ? {
                    sessionLogin:
                        candidate as RequestSettings["sessionLogin"],
                }
                : {
                    autoLogin:
                        candidate as RequestSettings["autoLogin"],
                }),
        });
    }

    /* ========================================
       Login Verification
    ======================================== */

    async function verify() {
        if (isDisabled) {
            return;
        }

        setResult(null);
        setBusy(true);

        try {
            const origin = new URL(baseUrl).origin;
            const config = createRequestConfig();

            const confirmed = window.confirm(
                "실제 로그인 요청을 1회 전송합니다. " +
                "로그인 제한이나 세션 생성이 발생할 수 있습니다. " +
                "계속하시겠습니까?"
            );

            if (!confirmed) {
                return;
            }

            const response = await fetch(LOGIN_VERIFY_URL, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    ...config,
                    baseUrl: origin,
                    path: targetPath,
                }),
                signal: AbortSignal.timeout(LOGIN_VERIFY_TIMEOUT),
            });

            const data = await response.json();

            if (!response.ok || data.ok !== true) {
                throw new Error(
                    data.message || "로그인 검증 실패"
                );
            }

            /* 인증 방식별 검증 결과 */

            const authMessage =
                data.mode === "session"
                    ? "세션 쿠키 확인"
                    : "Access Token 추출 성공";

            const csrfMessage =
                data.csrfApplied
                    ? "로그인 CSRF 처리 완료"
                    : "로그인 CSRF 미적용";

            setResult({
                ok: true,
                message: [
                    "로그인 성공",
                    authMessage,
                    csrfMessage,
                    `${data.elapsedMs} ms`,
                ].join(" · "),
            });
        } catch (error) {
            setResult({
                ok: false,
                message:
                    error instanceof Error
                        ? error.message
                        : "로그인 검증 실패",
            });
        } finally {
            setBusy(false);
        }
    }

    /* ========================================
       Credential Handlers
    ======================================== */

    function handleClearCredentials() {
        setValues({});
        setBody("");
        setResult(null);
    }

    function handleCredentialsChange(
        nextValues: Record<string, string>,
        nextBody: string
    ) {
        setValues(nextValues);
        setBody(nextBody);
        setResult(null);
    }

    function handleBodyChange(value: string) {
        setBody(value);
        setResult(null);
    }

    function handleTargetPathChange(value: string) {
        setTargetPath(value);
        setResult(null);
    }

    /* ========================================
       Render
    ======================================== */

    return (
        <div className="login-verification">
            <h4>로그인 검증</h4>

            {/* 로그인 검증 안내 */}
            <small className="muted">
                현재 편집 설정으로 실제 로그인만 검증합니다.
                계정 정보는 이 화면에만 유지되며 저장되지 않습니다.
            </small>

            {/* 로그인 계정 정보 및 Body 설정 */}
            {login.bodyTemplate ? (
                <LoginTemplateFields
                    template={login.bodyTemplate}
                    values={values}
                    disabled={isDisabled}
                    prefix="verify-login"
                    onClear={handleClearCredentials}
                    onChange={handleCredentialsChange}
                />
            ) : (
                <div className="field">
                    <label htmlFor="verify-body">
                        로그인 Body (JSON)
                    </label>

                    <textarea
                        id="verify-body"
                        autoComplete="off"
                        value={body}
                        disabled={isDisabled}
                        onChange={(event) => {
                            handleBodyChange(event.target.value);
                        }}
                    />
                </div>
            )}

            {/* 세션 쿠키 적용 대상 경로 */}
            {isSessionMode && (
                <div className="field">
                    <label htmlFor="verify-path">
                        세션 쿠키 적용 대상 경로 (요청하지 않음)
                    </label>

                    <input
                        id="verify-path"
                        value={targetPath}
                        disabled={isDisabled}
                        onChange={(event) => {
                            handleTargetPathChange(
                                event.target.value
                            );
                        }}
                    />
                </div>
            )}

            {/* 로그인 검증 실행 */}
            <button
                type="button"
                disabled={isDisabled}
                onClick={() => void verify()}
            >
                {busy
                    ? "로그인 검증 중..."
                    : "로그인 검증 실행"}
            </button>

            {/* 로그인 검증 결과 */}
            {result && (
                <p
                    role="status"
                    className={
                        result.ok
                            ? "login-verification-success"
                            : "request-preview-error"
                    }
                >
                    {result.message}
                </p>
            )}
        </div>
    );
}
