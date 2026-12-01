
import {
    loginTemplateFields,
    renderLoginTemplate,
} from "../../lib/auth/login-template";

type Props = {
    template: string;
    values: Record<string, string>;
    disabled?: boolean;
    prefix: string;
    onClear: () => void;
    onChange: (
        values: Record<string, string>,
        body: string
    ) => void;
};

const PUBLIC_FIELD_PATTERN =
    /^(email|username|user_?id|login_?id|account|phone)$/i;

export default function LoginTemplateFields({
                                                template,
                                                values,
                                                disabled,
                                                prefix,
                                                onClear,
                                                onChange,
                                            }: Props) {
    /* ========================================
       Template Validation
    ======================================== */

    let fields: string[];

    try {
        fields = loginTemplateFields(template);
    } catch {
        return (
            <p role="alert">
                로그인 Body 템플릿이 올바르지 않습니다.
                인증 프로필 관리에서 수정해주세요.
            </p>
        );
    }

    /* ========================================
       Credential Settings
    ======================================== */

    const hasValues = Object.values(values).some(Boolean);

    function isSecretField(name: string): boolean {
        return !PUBLIC_FIELD_PATTERN.test(name);
    }

    function getFieldValue(name: string): string {
        return Object.prototype.hasOwnProperty.call(values, name)
            ? values[name]
            : "";
    }

    /* ========================================
       Event Handlers
    ======================================== */

    function handleFieldChange(name: string, value: string) {
        const nextValues = {
            ...values,
            [name]: value,
        };

        const body = renderLoginTemplate(
            template,
            nextValues
        );

        onChange(nextValues, body);
    }

    /* ========================================
       Render
    ======================================== */

    return (
        <div className="login-template-fields">
            <strong>사전 로그인 계정 정보</strong>

            {/* 로그인 계정 정보 입력 필드 */}
            {fields.map((name, index) => {
                const secret = isSecretField(name);
                const id = `${prefix}-credential-${index}`;

                return (
                    <div
                        key={name}
                        className="field"
                    >
                        <label htmlFor={id}>
                            {name}

                            <span className="required-mark">
                                *
                            </span>
                        </label>

                        <input
                            id={id}
                            type={secret ? "password" : "text"}
                            autoComplete="off"
                            spellCheck={false}
                            disabled={disabled}
                            value={getFieldValue(name)}
                            onChange={(event) => {
                                handleFieldChange(
                                    name,
                                    event.target.value
                                );
                            }}
                        />
                    </div>
                );
            })}

            {/* 입력할 템플릿 변수가 없는 경우 */}
            {fields.length === 0 && (
                <small>
                    입력할 변수가 없는 템플릿입니다.
                </small>
            )}

            {/* 계정 정보 초기화 */}
            <button
                type="button"
                disabled={disabled || !hasValues}
                onClick={onClear}
            >
                계정 정보 초기화
            </button>

            {/* 계정 정보 재사용 안내 */}
            <small className="muted">
                동일 프로필과 로그인 대상에서 계정 정보를 재사용합니다.
                새로고침하면 초기화됩니다.
            </small>
        </div>
    );
}
