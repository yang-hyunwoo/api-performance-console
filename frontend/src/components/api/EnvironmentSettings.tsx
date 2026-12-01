
import { useState } from "react";
import type { FormEvent } from "react";

import {
    normalizeOrigin,
    readEnvironments,
    saveEnvironments,
    type Environment,
} from "../../lib/api/environments";

export default function EnvironmentSettings() {
    /* ========================================
       State
    ======================================== */

    const [items, setItems] = useState(readEnvironments);

    const [id, setId] = useState("");
    const [name, setName] = useState("");
    const [production, setProduction] = useState(false);
    const [mapping, setMapping] = useState("");
    const [error, setError] = useState("");

    /* ========================================
       Form Management
    ======================================== */

    function edit(item?: Environment) {
        setId(item?.id ?? "");
        setName(item?.name ?? "");
        setProduction(item?.production ?? false);

        const originMapping = Object.entries(item?.origins ?? {})
            .map(([source, target]) => `${source} = ${target}`)
            .join("\n");

        setMapping(originMapping);
        setError("");
    }

    /* ========================================
       Environment Persistence
    ======================================== */

    function persist(nextItems: Environment[]) {
        saveEnvironments(nextItems);
        setItems(nextItems);

        edit();
    }

    /* ========================================
       Origin Mapping
    ======================================== */

    function parseOriginMapping(): Record<string, string> {
        const origins: Record<string, string> = {};

        const lines = mapping
            .split("\n")
            .filter((line) => line.trim());

        for (const line of lines) {
            const parts = line.split("=");

            if (parts.length !== 2) {
                throw new Error(
                    "한 줄에 기존 Origin = 대상 Origin 형식으로 입력하세요."
                );
            }

            const source = normalizeOrigin(parts[0]);

            if (
                Object.prototype.hasOwnProperty.call(
                    origins,
                    source
                )
            ) {
                throw new Error("중복 Origin입니다.");
            }

            origins[source] = normalizeOrigin(parts[1]);
        }

        return origins;
    }

    /* ========================================
       Environment Validation
    ======================================== */

    function validateEnvironment(
        origins: Record<string, string>
    ) {
        if (!name.trim() || !Object.keys(origins).length) {
            throw new Error(
                "환경 이름과 매핑을 입력하세요."
            );
        }
    }

    /* ========================================
       Environment Registration & Update
    ======================================== */

    function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();

        try {
            const origins = parseOriginMapping();

            validateEnvironment(origins);

            const item: Environment = {
                id: id || crypto.randomUUID(),
                name: name.trim(),
                production,
                origins,
            };

            const nextItems = [
                ...items.filter(
                    (environment) => environment.id !== item.id
                ),
                item,
            ];

            persist(nextItems);
        } catch (error) {
            setError(String(error));
        }
    }

    /* ========================================
       Environment Delete
    ======================================== */

    function handleDelete(environmentId: string) {
        if (!window.confirm("환경을 삭제하시겠습니까?")) {
            return;
        }

        try {
            const nextItems = items.filter(
                (environment) => environment.id !== environmentId
            );

            persist(nextItems);
        } catch (error) {
            setError(String(error));
        }
    }

    /* ========================================
       Render
    ======================================== */

    return (
        <section className="allowed-targets">
            <h2>테스트 환경 관리</h2>

            <div className="allowed-targets-content">
                {/* 테스트 환경 관리 안내 */}
                <p>
                    프로젝트의 기존 서비스 또는 Gateway Origin을
                    환경별 Origin에 매핑합니다.
                    외부 대상은 허용 서버 관리에서 별도로 등록하세요.
                </p>

                {/* 환경 등록 및 수정 폼 */}
                <form onSubmit={handleSubmit}>

                    {/* 환경 이름 */}
                    <label>
                        환경 이름

                        <input
                            required
                            maxLength={100}
                            value={name}
                            onChange={(event) => {
                                setName(event.target.value);
                            }}
                        />
                    </label>

                    {/* 운영 환경 여부 */}
                    <label>
                        <input
                            type="checkbox"
                            checked={production}
                            onChange={(event) => {
                                setProduction(event.target.checked);
                            }}
                        />

                        운영 환경
                    </label>

                    {/* Origin 매핑 */}
                    <label>
                        Origin 매핑

                        <textarea
                            required
                            rows={5}
                            value={mapping}
                            placeholder="http://localhost:8080 = https://dev-api.example.com"
                            onChange={(event) => {
                                setMapping(event.target.value);
                            }}
                        />
                    </label>

                    {/* 등록 및 수정 저장 */}
                    <button type="submit">
                        {id ? "수정 저장" : "환경 등록"}
                    </button>

                    {/* 신규 환경 입력 */}
                    <button
                        type="button"
                        onClick={() => edit()}
                    >
                        새 환경
                    </button>
                </form>

                {/* 오류 메시지 */}
                {error && (
                    <p role="alert">
                        {error}
                    </p>
                )}

                {/* 등록된 테스트 환경 목록 */}
                {items.map((environment) => (
                    <div
                        key={environment.id}
                        className="allowed-targets-row"
                    >
                        {/* 환경 정보 */}
                        <div>
                            <strong>
                                {environment.name}
                                {environment.production ? " (운영)" : ""}
                            </strong>

                            {/* Origin 매핑 목록 */}
                            {Object.entries(environment.origins).map(
                                ([source, target]) => (
                                    <small key={source}>
                                        {source} → {target}
                                    </small>
                                )
                            )}
                        </div>

                        {/* 환경 수정 */}
                        <button
                            type="button"
                            onClick={() => edit(environment)}
                        >
                            수정
                        </button>

                        {/* 환경 삭제 */}
                        <button
                            type="button"
                            onClick={() => {
                                handleDelete(environment.id);
                            }}
                        >
                            삭제
                        </button>
                    </div>
                ))}
            </div>
        </section>
    );
}
