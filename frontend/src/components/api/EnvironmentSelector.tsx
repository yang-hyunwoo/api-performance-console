
import type { Environment } from "../../lib/api/environments";

type Props = {
    items: Environment[];
    id: string;
    onChange: (id: string) => void;
    disabled: boolean;
};

export default function EnvironmentSelector({
                                                items,
                                                id,
                                                onChange,
                                                disabled,
                                            }: Props) {
    return (
        <section className="panel">
            <h2>테스트 환경</h2>

            <div className="field">
                {/* 실행 환경 선택 */}
                <label>
                    실행 환경

                    <select
                        value={id}
                        disabled={disabled}
                        onChange={(event) => {
                            onChange(event.target.value);
                        }}
                    >
                        <option value="">
                            프로젝트 기본 환경
                        </option>

                        {items.map((environment) => (
                            <option
                                key={environment.id}
                                value={environment.id}
                            >
                                {environment.name}
                                {environment.production ? " (운영)" : ""}
                            </option>
                        ))}
                    </select>
                </label>

                {/* 실행 환경 안내 */}
                <small>
                    환경별 Origin 매핑은 설정에서 관리합니다.
                    매핑되지 않은 대상은 실행할 수 없습니다.
                </small>
            </div>
        </section>
    );
}
