import { RUNNER_URL } from "../../lib/api/runner-url";
import LoginVerification from "./LoginVerification";
import LoginTemplateFields from "./LoginTemplateFields";
import { readApiProfile, writeApiProfile } from "../../lib/auth/api-profile";
import { type CsrfSettings, type HeaderField, type AuthMode, type AutoLoginSettings, type SessionLoginSettings } from "../../lib/auth/request-settings";
import { useRequestSettings } from "../../lib/auth/RequestSettingsContext";
export { buildRequestSettings } from "../../lib/auth/request-settings";
export type { RequestSettings } from "../../lib/auth/request-settings";
export { RequestSettingsProvider, useRequestSettings } from "../../lib/auth/RequestSettingsContext";
import {
    useEffect,
    useId,
    useRef,
    useState
} from "react";

import { AlertTriangle, Eye, EyeOff } from "lucide-react";

import "./RequestHeadersEditor.css";
import { Link } from "react-router-dom";
import { useAuthProfiles } from "../../lib/auth/useAuthProfiles";

/**
 * 인증 및 공통 헤더 설정
 */
export default function RequestHeadersEditor({
                                                 baseUrl, projectId,
                                                 disabled,
                                                 targetOperations = [],
                                                 scenario = false, profileManagement = false, apiKey
                                             }: {
    baseUrl: string;
    projectId?: string;
    disabled: boolean;
    targetOperations?: readonly { method: string; path: string }[];
    scenario?: boolean;
    profileManagement?: boolean;
    apiKey?: string;
}) {
    const { settings, update, clear, profileId, clearLoginCredentials, key: settingsKey } = useRequestSettings(baseUrl, projectId, profileManagement ? "management" : "test", apiKey);
    useEffect(() => { if (apiKey) return () => clear(settingsKey); }, [apiKey, clear, settingsKey]);
    const { project, busy, profile, profileName, setProfileName, profileError, resetProfile, saveProfile, applyProfile, deleteProfile } = useAuthProfiles(projectId, settings, update, apiKey, profileManagement ? undefined : profileId);
    const [bindingMessage, setBindingMessage] = useState("");
    const fieldPrefix = useId();
    const [advanced, setAdvanced] = useState(false);
    const [detectBusy, setDetectBusy] = useState(false);
    const [detectMessage, setDetectMessage] = useState("");
    const latest = useRef({settings, baseUrl, projectId});
    latest.current = {settings, baseUrl, projectId};
    const detect = async () => {
        const snapshot = latest.current;
        setDetectBusy(true); setDetectMessage("");
        try {
            const origin = snapshot.settings.csrf.baseUrl?.trim() || new URL(snapshot.baseUrl).origin;
            const response = await fetch(`${RUNNER_URL}/api/auth/csrf/detect`, {method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({origin,path:snapshot.settings.csrf.path.trim()}), signal:AbortSignal.timeout(15000)});
            const result = await response.json();
            if (!response.ok) throw new Error(result.message || "CSRF 감지 실패");
            if (latest.current.settings !== snapshot.settings || latest.current.projectId !== snapshot.projectId || latest.current.baseUrl !== snapshot.baseUrl) throw new Error("설정이 변경되었습니다. 다시 감지해주세요.");
            const r = result.recommendation;
            update({...snapshot.settings, csrf:{...snapshot.settings.csrf, tokenSource:r.tokenSource, tokenPath:r.tokenPath, cookieName:r.cookieName, headerName:r.headerName}});
            setDetectMessage(result.message + " 추천값을 입력했습니다. 저장 전 확인해주세요.");
        } catch (error) { setDetectMessage(error instanceof Error ? error.message : "CSRF 감지 실패"); }
        finally { setDetectBusy(false); }
    };
    const showDetails = profileManagement || advanced;
    const authLabels: Record<AuthMode, string> = { none: "인증 없음", manual: "Bearer 토큰", auto: "자동 로그인 (JWT)", cookie: "Cookie", session: "자동 로그인 (Session)" };
    const loginPath = settings.authMode === "auto"
        ? settings.autoLogin.path.trim()
        : settings.authMode === "session" ? settings.sessionLogin.path.trim() : "";
    const matchingSteps = targetOperations.flatMap((operation, index) =>
        loginPath && operation.method.toUpperCase() === "POST" &&
        operation.path === loginPath ? [index + 1] : []
    );


    // Bearer Token 표시 상태
    const [visibleTokenUrl, setVisibleTokenUrl] =
        useState<string | null>(null);

    const showBearerToken = visibleTokenUrl === baseUrl;
    const [hiddenBodyUrl, setHiddenBodyUrl] =
        useState<string | null>(null);
    const showLoginBody = hiddenBodyUrl !== baseUrl;
    const editAutoLogin = (change: Partial<AutoLoginSettings>) =>
        update({ ...settings, autoLogin: { ...settings.autoLogin, ...change } });
    const editSessionLogin = (change: Partial<SessionLoginSettings>) =>
        update({ ...settings, sessionLogin: { ...settings.sessionLogin, ...change } });
    const changeAuthMode = (authMode: AuthMode) => {
        setVisibleTokenUrl(null);
        setHiddenBodyUrl(null);

        update({
            ...settings,
            authMode
        });
    };

    // 개별 Header 표시 상태
    const [visibleHeaders, setVisibleHeaders] =
        useState<Record<string, boolean>>({});

    /**
     * 헤더 수정
     */
    const editHeader = (
        id: string,
        change: Partial<Pick<HeaderField, "name" | "value">>
    ) => {
        update({
            ...settings,
            headers: settings.headers.map(field =>
                field.id === id
                    ? { ...field, ...change }
                    : field
            ),
        });
    };

    /**
     * 헤더 추가
     */
    const addHeader = () => {
        update({
            ...settings,
            headers: [
                ...settings.headers,
                {
                    id: crypto.randomUUID(),
                    name: "",
                    value: "",
                },
            ],
        });
    };

    /**
     * 헤더 삭제
     */
    const removeHeader = (id: string) => {
        update({
            ...settings,
            headers: settings.headers.filter(
                field => field.id !== id
            ),
        });

        setVisibleHeaders(previous => {
            const next = { ...previous };
            delete next[id];
            return next;
        });
    };

    /**
     * 헤더 값 표시 및 숨김 전환
     */
    const toggleHeaderVisibility = (id: string) => {
        setVisibleHeaders(previous => ({
            ...previous,
            [id]: !previous[id],
        }));
    };

    return (
        <div className="path-distribution request-headers-editor">
            <h3>인증·공통 헤더</h3>
            {project && <div className="field">
                <label>프로젝트 인증 프로필 ({project.name})</label>
                <select
                    disabled={disabled || busy}
                    value={profile?.id ?? ""}
                    onChange={e => { const p = project.authProfiles?.find(x => x.id === e.target.value); if (p) { applyProfile(p); setAdvanced(false); } else { resetProfile(); setAdvanced(!profileManagement); } }}
                >
                    <option value="">{profileManagement ? "새 프로필" : "직접 설정"}</option>
                    {(project.authProfiles ?? []).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
                {profileManagement ? <><input
                    aria-label="프로필 이름"
                    placeholder="관리자 웹 / 사용자 웹 / 모바일"
                    value={profileName}
                    disabled={disabled || busy}
                    onChange={e => setProfileName(e.target.value)}
                />
                    <div className="management-profile-actions"><button
                        className="management-primary"
                        type="button"
                        disabled={disabled || busy}
                        onClick={() => void saveProfile()}
                    >{profile ? "프로필 수정" : "프로필 저장"}</button> {profile && <button
                        className="management-danger"
                        type="button"
                        disabled={disabled || busy}
                        onClick={() => void deleteProfile()}
                    >삭제</button>}</div>
                    <small>토큰, 쿠키, 로그인 본문, 공통 헤더는 저장하지 않습니다. 프로필 적용 후 다시 입력하세요.</small>
                    {profileError && <p role="alert">{profileError}</p>}</> : <><Link to="/projects/auth-profiles">인증 프로필 관리</Link>{apiKey && <div><button
                    type="button"
                    disabled={disabled || busy || !profile}
                    onClick={() => { try { if (profile) writeApiProfile(apiKey, profile.id); setBindingMessage("이 API의 기본 인증 프로필을 저장했습니다."); } catch { setBindingMessage("브라우저 저장소에 저장할 수 없습니다."); } }}
                >이 API의 기본 프로필로 저장</button> <button
                    type="button"
                    disabled={disabled || busy}
                    onClick={() => { try { writeApiProfile(apiKey, ""); resetProfile(); setBindingMessage("기본 프로필 연결을 해제했습니다."); } catch { setBindingMessage("연결 해제 실패"); } }}
                >연결 해제</button><small>{bindingMessage || (readApiProfile(apiKey) ? "저장된 기본 프로필 연결 있음" : "기본 프로필 미등록")}</small></div>}</>}
            </div>}

            {!profileManagement && <div className="request-auth-summary">
                <strong>{authLabels[settings.authMode]}</strong>
                <small>CSRF 자동 처리: {settings.csrf.enabled ? (settings.csrf.policy === "selected" ? "지정 경로" : "모든 변경 요청") : "미사용"}{settings.authMode === "session" && settings.sessionLogin.csrfEnabled ? " · 로그인 CSRF 사용" : ""}</small>
                <small>요청 ID 자동 생성: {settings.generateRequestId ? "사용" : "미사용"}</small>
                <button
                    type="button"
                    className="request-header-button"
                    aria-expanded={advanced}
                    onClick={() => setAdvanced(v => !v)}
                >{advanced ? "고급 설정 닫기" : "고급 설정 열기"}</button>
                {advanced && <small>변경 사항은 현재 테스트 설정에만 적용되며 저장된 프로필은 수정되지 않습니다.</small>}
            </div>}
            {showDetails && <div className="field">
                <label htmlFor={fieldPrefix + "-auth-mode"}>인증 방식</label>
                <select
                    id={fieldPrefix + "-auth-mode"}
                    value={settings.authMode}

                    disabled={disabled}
                    onChange={event => changeAuthMode(event.target.value as AuthMode)}
                >
                    <option value="none">인증 없음 (자동 인증 미적용)</option>
                    <option value="manual">Bearer 토큰 직접 입력</option>
                    <option value="auto">자동 로그인 (JWT)</option>
                    <option value="cookie">Cookie 직접 입력</option>
                    <option value="session">자동 로그인 (Session)</option>
                </select>
            </div>}

            {matchingSteps.length > 0 && (
                <div className="request-login-warning" role="status">
                    <AlertTriangle size={18} aria-hidden="true" />
                    <div>
                        <strong>{scenario
                            ? `시나리오 ${matchingSteps.join(", ")}단계와 사전 로그인 API가 동일합니다.`
                            : "테스트 대상 API와 사전 로그인 API가 동일합니다."}</strong>
                        <p>사전 로그인과 실제 부하 요청은 별도로 실행됩니다.</p>
                        <p>{settings.authMode === "session"
                            ? "로그인 자체를 측정할 때는 사전 로그인 필요 여부와 CSRF 및 세션 쿠키 조건을 확인해주세요."
                            : "로그인 자체의 성능을 측정하려면 인증 없음으로 변경하는 것을 권장합니다."}</p>
                    </div>
                </div>
            )}

            {/* Bearer Token */}
            {!profileManagement && settings.authMode === "manual" && (
                <div className="field">
                    <label htmlFor={fieldPrefix + "-bearer"}>
                        Bearer 토큰
                    </label>

                    <div className="request-secret-input">
                        <input

                            id={fieldPrefix + "-bearer"}

                            type={showBearerToken ? "text" : "password"}

                            autoComplete="off"

                            spellCheck={false}

                            value={settings.bearerToken}

                            onChange={event =>
                                update({
                                    ...settings,
                                    bearerToken: event.target.value,
                                })
                            }

                            disabled={disabled}

                        />

                        <button

                            type="button"

                            className="request-secret-toggle"

                            aria-label={
                                showBearerToken
                                    ? "Bearer 토큰 숨기기"
                                    : "Bearer 토큰 보기"
                            }

                            title={
                                showBearerToken
                                    ? "토큰 숨기기"
                                    : "토큰 보기"
                            }

                            onClick={() =>
                                setVisibleTokenUrl(
                                    showBearerToken ? null : baseUrl
                                )
                            }

                        >
                            {showBearerToken ? (
                                <EyeOff size={18} />
                            ) : (
                                <Eye size={18} />
                            )}
                        </button>
                    </div>

                    <small className="muted">
                        같은 대상 서버의 단일 API 테스트와
                        시나리오에서 공유합니다.
                    </small>
                </div>

            )}

            {settings.authMode === "auto" && (
                <div className="request-auto-login">
                    {showDetails && <>
                        <div className="field"><label>로그인 서버 Origin (선택)</label><input
                            value={settings.autoLogin.baseUrl ?? ""}
                            placeholder="미입력 시 테스트 서버"
                            disabled={disabled}
                            onChange={event => editAutoLogin({ baseUrl: event.target.value })}
                        /></div>
                        <div className="field">
                            <label htmlFor={fieldPrefix + "-login-path"}>사전 로그인 API 경로</label>
                            <div className="request-login-path">
                                <span>POST</span>
                                <input
                                    id={fieldPrefix + "-login-path"}
                                    value={settings.autoLogin.path}

                                    placeholder="/api/auth/login"
                                    disabled={disabled}

                                    onChange={event => editAutoLogin({ path: event.target.value })}
                                />
                            </div>
                        </div>
                    </>}
                    {profileManagement && <div className="field">
                        <label htmlFor={fieldPrefix + "-body-template"}>로그인 Body 템플릿 (JSON)</label>
                        <textarea
                            id={fieldPrefix + "-body-template"}
                            rows={6}
                            autoComplete="off"
                            spellCheck={false}

                            value={settings.autoLogin.bodyTemplate ?? ""}
                            disabled={disabled}

                            placeholder={'{\n  "email": "${email}",\n  "password": "${password}"\n}'}

                            onChange={event => editAutoLogin({ bodyTemplate: event.target.value })}
                        />
                        <small className="muted">실제 계정 정보는 저장하지 마세요. 문자열 값은 {"${변수명}"} 형식으로 입력하고 테스트 화면에서 자동 생성된 입력창에 실제 값을 입력하세요. 숫자, boolean, null도 사용할 수 있습니다.</small>
                    </div>}
                    {!profileManagement && settings.autoLogin.bodyTemplate && <LoginTemplateFields
                        template={settings.autoLogin.bodyTemplate}
                        values={settings.autoLogin.templateValues ?? {}}
                        disabled={disabled}
                        prefix={fieldPrefix}
                        onClear={clearLoginCredentials}
                        onChange={(templateValues, body) => editAutoLogin({ templateValues, body })}
                    />}
                    {!profileManagement && !settings.autoLogin.bodyTemplate && <div className="field">
                        <div className="request-login-body-label">
                            <label htmlFor={fieldPrefix + "-login-body"}>
                                사전 로그인 요청 Body (JSON)
                            </label>

                            <button

                                type="button"

                                className="request-header-button request-body-toggle"

                                onClick={() =>
                                    setHiddenBodyUrl(
                                        showLoginBody ? baseUrl : null
                                    )
                                }

                                aria-expanded={showLoginBody}

                            >
                                {showLoginBody ? (
                                    <EyeOff size={16} />
                                ) : (
                                    <Eye size={16} />
                                )}

                                {showLoginBody ? "숨기기" : "보기 / 편집"}
                            </button>
                        </div>

                        <small className="request-body-description">테스트 시작 전 1회 전송하며 부하 측정에는 포함되지 않습니다.</small>
                        {showLoginBody ? (
                            <textarea

                                id={fieldPrefix + "-login-body"}

                                rows={6}

                                autoComplete="off"

                                spellCheck={false}

                                value={settings.autoLogin.body}

                                disabled={disabled}

                                placeholder={
                                    '{\n  "email": "",\n  "password": ""\n}'
                                }

                                onChange={event =>
                                    editAutoLogin({
                                        body: event.target.value
                                    })
                                }

                            />
                        ) : (
                            <div className="request-login-body-hidden">
                                {settings.autoLogin.body
                                    ? "••••••••••••••••"
                                    : "입력된 사전 로그인 요청 Body가 없습니다."}
                            </div>
                        )}
                    </div>}
                    {showDetails && <>
                        <div className="field">
                            <label htmlFor={fieldPrefix + "-token-path"}>Access Token 추출 경로</label>
                            <input
                                id={fieldPrefix + "-token-path"}
                                value={settings.autoLogin.tokenPath}

                                placeholder="data.accessToken"
                                disabled={disabled}

                                onChange={event => editAutoLogin({ tokenPath: event.target.value })}
                            />
                            <small className="muted">예: accessToken 또는 data.accessToken</small>
                        </div>
                    </>}
                    <p className="request-login-notice">테스트 시작 전 1회 로그인하고 발급받은 토큰을 공통 Authorization 헤더에 적용합니다.</p>
                </div>
            )}

            {!profileManagement && settings.authMode === "cookie" && (
                <div className="field">
                    <label htmlFor={fieldPrefix + "-cookie"}>Cookie</label>
                    <div className="request-secret-input">
                        <input
                            id={fieldPrefix + "-cookie"}
                            type={showBearerToken ? "text" : "password"}

                            autoComplete="off"
                            spellCheck={false}
                            value={settings.cookie}
                            disabled={disabled}

                            placeholder="JSESSIONID=..."
                            onChange={event => update({ ...settings, cookie: event.target.value })}
                        />
                        <button
                            type="button"
                            className="request-secret-toggle"
                            aria-label={showBearerToken ? "Cookie 숨기기" : "Cookie 보기"}

                            onClick={() => setVisibleTokenUrl(showBearerToken ? null : baseUrl)}
                        >
                            {showBearerToken ? <EyeOff size={18} /> : <Eye size={18} />}
                        </button>
                    </div>
                    <small className="muted">CSRF가 필요한 요청은 공통 헤더에 CSRF 토큰을 추가해주세요.</small>
                </div>
            )}

            {settings.authMode === "session" && (
                <div className="request-auto-login">
                    {showDetails && <>
                        <div className="field"><label>로그인 서버 Origin (선택)</label><input
                            value={settings.sessionLogin.baseUrl ?? ""}
                            placeholder="미입력 시 테스트 서버"
                            disabled={disabled}
                            onChange={event => editSessionLogin({ baseUrl: event.target.value })}
                        /></div>
                        <div className="field">
                            <label htmlFor={fieldPrefix + "-login-path"}>사전 로그인 API 경로</label>
                            <div className="request-login-path">
                                <span>POST</span>
                                <input
                                    id={fieldPrefix + "-login-path"}
                                    value={settings.sessionLogin.path}

                                    placeholder="/api/session/login"
                                    disabled={disabled}

                                    onChange={event => editSessionLogin({ path: event.target.value })}
                                />
                            </div>
                        </div>
                    </>}
                    {profileManagement && <div className="field">
                        <label htmlFor={fieldPrefix + "-body-template"}>로그인 Body 템플릿 (JSON)</label>
                        <textarea
                            id={fieldPrefix + "-body-template"}
                            rows={6}
                            autoComplete="off"
                            spellCheck={false}

                            value={settings.sessionLogin.bodyTemplate ?? ""}
                            disabled={disabled}

                            placeholder={'{\n  "email": "${email}",\n  "password": "${password}"\n}'}

                            onChange={event => editSessionLogin({ bodyTemplate: event.target.value })}
                        />
                        <small className="muted">실제 계정 정보는 저장하지 마세요. 문자열 값은 {"${변수명}"} 형식으로 입력하고 테스트 화면에서 자동 생성된 입력창에 실제 값을 입력하세요. 숫자, boolean, null도 사용할 수 있습니다.</small>
                    </div>}
                    {!profileManagement && settings.sessionLogin.bodyTemplate && <LoginTemplateFields
                        template={settings.sessionLogin.bodyTemplate}
                        values={settings.sessionLogin.templateValues ?? {}}
                        disabled={disabled}
                        prefix={fieldPrefix}
                        onClear={clearLoginCredentials}
                        onChange={(templateValues, body) => editSessionLogin({ templateValues, body })}
                    />}
                    {!profileManagement && !settings.sessionLogin.bodyTemplate && <div className="field">
                        <div className="request-login-body-label">
                            <label htmlFor={fieldPrefix + "-login-body"}>
                                사전 로그인 요청 Body (JSON)
                            </label>

                            <button

                                type="button"

                                className="request-header-button request-body-toggle"

                                onClick={() =>
                                    setHiddenBodyUrl(
                                        showLoginBody ? baseUrl : null
                                    )
                                }

                                aria-expanded={showLoginBody}

                            >
                                {showLoginBody ? (
                                    <EyeOff size={16} />
                                ) : (
                                    <Eye size={16} />
                                )}

                                {showLoginBody ? "숨기기" : "보기 / 편집"}
                            </button>
                        </div>

                        <small className="request-body-description">테스트 시작 전 1회 전송하며 부하 측정에는 포함되지 않습니다.</small>
                        {showLoginBody ? (
                            <textarea

                                id={fieldPrefix + "-login-body"}

                                rows={6}

                                autoComplete="off"

                                spellCheck={false}

                                value={settings.sessionLogin.body}

                                disabled={disabled}

                                placeholder={
                                    '{\n  "email": "",\n  "password": ""\n}'
                                }

                                onChange={event =>
                                    editSessionLogin({
                                        body: event.target.value
                                    })
                                }

                            />
                        ) : (
                            <div className="request-login-body-hidden">
                                {settings.sessionLogin.body
                                    ? "••••••••••••••••"
                                    : "입력된 사전 로그인 요청 Body가 없습니다."}
                            </div>
                        )}
                    </div>}
                    {showDetails && <>
                        <div className="field">
                            <label htmlFor={fieldPrefix + "-cookie-name"}>세션 쿠키 이름</label>
                            <input
                                id={fieldPrefix + "-cookie-name"}
                                value={settings.sessionLogin.cookieName}

                                disabled={disabled}
                                onChange={event => editSessionLogin({ cookieName: event.target.value })}
                            />
                        </div>
                        <div className="request-csrf-settings">
                            <label className="unique-field-option">
                                <input
                                    type="checkbox"
                                    checked={settings.sessionLogin.csrfEnabled}
                                    disabled={disabled}

                                    onChange={event => editSessionLogin({ csrfEnabled: event.target.checked })}
                                />
                                CSRF 보호 사용
                            </label>
                            {settings.sessionLogin.csrfEnabled && (
                                <>
                                    {([
                                        ["csrfBaseUrl", "Session CSRF 서버 Origin (선택)", "미입력 시 로그인 서버"],
                                        ["csrfPath", "CSRF 조회 API 경로 (GET)", "/api/session/csrf"],
                                        ["csrfTokenPath", "CSRF 토큰 추출 경로", "token"],
                                        ["csrfHeaderName", "CSRF 헤더 이름", "X-CSRF-TOKEN"]
                                    ] as const).map(([key, label, placeholder]) => (
                                        <div className="field" key={key}>
                                            <label htmlFor={fieldPrefix + key}>{label}</label>
                                            <input
                                                id={fieldPrefix + key}
                                                value={settings.sessionLogin[key] ?? ""}
                                                placeholder={placeholder}

                                                disabled={disabled}
                                                onChange={event => editSessionLogin({ [key]: event.target.value })}
                                            />
                                        </div>
                                    ))}
                                </>
                            )}
                        </div>
                    </>}
                    <p className="request-login-notice">테스트 시작 전 1회 로그인하고 세션 쿠키를 모든 VU에 적용합니다. CSRF 사용 시 로그인 전후에 토큰을 조회합니다. 인증 준비 시간은 부하 측정에서 제외됩니다.</p>
                </div>
            )}

            {showDetails && <>
                <div className="request-csrf-settings">
                    <label className="unique-field-option">
                        <input
                            type="checkbox"
                            checked={settings.csrf.enabled}
                            disabled={disabled}

                            onChange={event => update({ ...settings, csrf: { ...settings.csrf, enabled: event.target.checked } })}
                        />
                        CSRF 자동 처리
                    </label>
                    {settings.csrf.enabled && <>
                        <div className="field"><label>호출 정책</label><select
                            value={settings.csrf.policy ?? "unsafe"}
                            disabled={disabled}
                            onChange={event => update({...settings, csrf: {...settings.csrf, policy: event.target.value as "unsafe" | "selected"}})}
                        ><option value="unsafe">모든 변경 요청 (관리자 웹)</option><option value="selected">지정 경로만 (사용자 웹)</option></select></div>
                        {settings.csrf.policy === "selected" && <div className="field"><label>CSRF 적용 경로 (쉼표 구분, 서비스 원본 경로 · Gateway Prefix 자동 적용)</label><input
                            value={(settings.csrf.paths ?? []).join(",")}
                            disabled={disabled}
                            onChange={event => update({...settings, csrf: {...settings.csrf, paths: event.target.value.split(",")}})}
                        /></div>}
                        <div className="field"><label>추가 시나리오 CSRF 대상 Origin (쉼표 구분)</label><input
                            value={(settings.csrf.targetOrigins ?? []).join(",")}
                            disabled={disabled}
                            onChange={event => update({...settings, csrf: {...settings.csrf, targetOrigins: event.target.value.split(",")}})}
                        /></div>
                        <div className="field"><label>CSRF 서버 Origin (선택)</label><input
                            value={settings.csrf.baseUrl ?? ""}
                            placeholder="미입력 시 테스트 서버"
                            disabled={disabled}
                            onChange={event => update({ ...settings, csrf: { ...settings.csrf, baseUrl: event.target.value } })}
                        /></div>
                        <div className="field">
                            <label>토큰 추출 방식</label>
                            <select
                                value={settings.csrf.tokenSource}
                                disabled={disabled}

                                onChange={event => update({ ...settings, csrf: { ...settings.csrf, tokenSource: event.target.value as CsrfSettings["tokenSource"] } })}
                            >
                                <option value="cookie">Cookie</option>
                                <option value="json">JSON</option>
                            </select>
                        </div>
                        {([ ["path", "CSRF 조회 경로 (GET)"], [settings.csrf.tokenSource === "cookie" ? "cookieName" : "tokenPath", "토큰 이름 / 추출 경로"], ["headerName", "CSRF 헤더 이름"] ] as const).map(([key, label]) => (
                            <div className="field" key={key}>
                                <label htmlFor={fieldPrefix + "-csrf-" + key}>{label}</label>
                                <input
                                    id={fieldPrefix + "-csrf-" + key}
                                    value={settings.csrf[key]}
                                    disabled={disabled}

                                    onChange={event => update({ ...settings, csrf: { ...settings.csrf, [key]: event.target.value } })}
                                />
                            </div>
                        ))}
                        <button
                            type="button"
                            disabled={disabled || detectBusy}
                            onClick={() => void detect()}
                        >{detectBusy ? "응답 분석 중..." : "CSRF 응답 분석 및 추천"}</button>
                        {detectMessage && <small role="status">{detectMessage}</small>}
                        <small>현재 테스트 대상 서버에서 토큰을 발급합니다. GET 요청에는 적용하지 않습니다.</small>
                    </>}
                </div>
            </>}
            {profileManagement && (settings.authMode === "auto" || settings.authMode === "session") && <LoginVerification
                key={JSON.stringify([projectId, profile?.id, baseUrl, settings.authMode, settings.autoLogin.baseUrl, settings.autoLogin.path, settings.autoLogin.bodyTemplate, settings.autoLogin.tokenPath, settings.sessionLogin.baseUrl, settings.sessionLogin.path, settings.sessionLogin.bodyTemplate, settings.sessionLogin.cookieName, settings.sessionLogin.csrfEnabled, settings.sessionLogin.csrfPath, settings.sessionLogin.csrfBaseUrl, settings.sessionLogin.csrfTokenPath, settings.sessionLogin.csrfHeaderName, settings.csrf])}
                settings={settings}
                baseUrl={baseUrl}
                disabled={disabled || busy}
            />}
            {!profileManagement && (advanced || settings.headers.length > 0) && <><h4 className="request-common-header-title">공통 헤더</h4>
                {/* Custom Headers */}
                {settings.headers.map((field, index) => {
                    const isVisible = !!visibleHeaders[field.id];

                    return (
                        <div
                            className="request-header-row"
                            key={field.id}
                        >
                            {/* Header Name */}
                            <div className="field">
                                <label htmlFor={field.id + "-name"}>
                                    헤더 이름 {index + 1}
                                </label>

                                <input

                                    id={field.id + "-name"}

                                    value={field.name}

                                    placeholder="예: X-API-Key"

                                    onChange={event =>
                                        editHeader(field.id, {
                                            name: event.target.value,
                                        })
                                    }

                                    disabled={disabled}

                                />
                            </div>

                            {/* Header Value */}
                            <div className="field">
                                <label htmlFor={field.id + "-value"}>
                                    헤더 값 {index + 1}
                                </label>

                                <div className="request-secret-input">
                                    <input

                                        id={field.id + "-value"}

                                        type={
                                            isVisible
                                                ? "text"
                                                : "password"
                                        }

                                        autoComplete="off"

                                        spellCheck={false}

                                        value={field.value}

                                        onChange={event =>
                                            editHeader(field.id, {
                                                value: event.target.value,
                                            })
                                        }

                                        disabled={disabled}

                                    />

                                    <button

                                        type="button"

                                        className="request-secret-toggle"

                                        aria-label={
                                            isVisible
                                                ? `헤더 값 ${index + 1} 숨기기`
                                                : `헤더 값 ${index + 1} 보기`
                                        }

                                        title={
                                            isVisible
                                                ? "헤더 값 숨기기"
                                                : "헤더 값 보기"
                                        }

                                        onClick={() =>
                                            toggleHeaderVisibility(
                                                field.id
                                            )
                                        }

                                    >
                                        {isVisible ? (
                                            <EyeOff size={18} />
                                        ) : (
                                            <Eye size={18} />
                                        )}
                                    </button>
                                </div>
                            </div>

                            {/* Header 삭제 */}
                            <button

                                type="button"

                                className="request-header-button request-header-button--remove"

                                disabled={disabled}

                                onClick={() => removeHeader(field.id)}

                            >
                                헤더 삭제
                            </button>
                        </div>
                    );
                })}

                {/* Header 추가 */}
                <div className="request-header-actions">
                    <button

                        type="button"

                        className="request-header-button"

                        disabled={disabled}

                        onClick={addHeader}

                    >
                        헤더 추가
                    </button>
                </div>

            </>}
            {/* Request ID 자동 생성 */}
            {showDetails && <label className="unique-field-option">
                <input

                    type="checkbox"

                    checked={settings.generateRequestId}

                    disabled={disabled}

                    onChange={event =>
                        update({
                            ...settings,
                            generateRequestId: event.target.checked,
                        })
                    }

                />

                요청마다 X-Request-ID 자동 생성
            </label>}
        </div>
    );
}

