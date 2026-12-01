
import { useEffect, useState } from "react";
import type { FormEvent } from "react";

import { RUNNER_URL } from "../../lib/api/runner-url";

import "./AllowedTargetsEditor.css";

type Target = {
    origin: string;
    name: string;
    createdAt: string;
};

type TargetRequest = {
    origin: string;
    name?: string;
};

const TARGETS_URL = `${RUNNER_URL}/api/targets`;

export default function AllowedTargetsEditor() {
    const [targets, setTargets] = useState<Target[]>([]);
    const [name, setName] = useState("");
    const [origin, setOrigin] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    /* API 요청 */

    async function request(
        method = "GET",
        body?: TargetRequest
    ) {
        if (busy) {
            return;
        }

        setBusy(true);
        setError("");

        try {
            const response = await fetch(TARGETS_URL, {
                method,
                ...(body
                    ? {
                        headers: {
                            "Content-Type": "application/json",
                        },
                        body: JSON.stringify(body),
                    }
                    : {}),
            });

            const data = await response.json();

            if (!response.ok || !Array.isArray(data.targets)) {
                throw new Error(
                    data.message ?? "서버 관리 요청 실패"
                );
            }

            setTargets(data.targets);

            if (method === "POST") {
                setName("");
                setOrigin("");
            }
        } catch (error) {
            setError(
                error instanceof Error
                    ? error.message
                    : String(error)
            );
        } finally {
            setBusy(false);
        }
    }

    /* 초기 데이터 조회 */

    useEffect(() => {
        void request();
    }, []);

    /* 서버 등록 */

    function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();

        if (busy) {
            return;
        }

        if (!window.confirm("테스트 권한이 있는 서버입니까?")) {
            return;
        }

        void request("POST", {
            name,
            origin,
        });
    }

    /* 서버 삭제 */

    function handleDelete(target: Target) {
        if (
            !window.confirm(
                `${target.origin} 등록을 삭제하시겠습니까?`
            )
        ) {
            return;
        }

        void request("DELETE", {
            origin: target.origin,
        });
    }

    /* 목록 새로고침 */

    function handleRefresh() {
        void request();
    }

    return (
        <section className="allowed-targets">
            <h2>허용 서버 관리</h2>

            <div className="allowed-targets-content">
                <small>
                    localhost, 127.0.0.1, ::1은 기본 허용됩니다.
                    권한이 있는 외부 서버만 등록하세요.
                </small>

                {/* 서버 등록 폼 */}
                <form onSubmit={handleSubmit}>
                    <label>
                        서버 이름

                        <input
                            required
                            maxLength={100}
                            value={name}
                            disabled={busy}
                            placeholder="개발 서버"
                            onChange={(event) => {
                                setName(event.target.value);
                            }}
                        />
                    </label>

                    <label>
                        서버 Origin

                        <input
                            required
                            type="url"
                            maxLength={2048}
                            value={origin}
                            disabled={busy}
                            placeholder="https://dev.example.com"
                            onChange={(event) => {
                                setOrigin(event.target.value);
                            }}
                        />
                    </label>

                    <button
                        type="submit"
                        disabled={busy}
                    >
                        등록
                    </button>
                </form>

                {/* 오류 메시지 */}
                {error && (
                    <p
                        role="alert"
                        className="allowed-targets-error"
                    >
                        {error}
                    </p>
                )}

                {/* 목록 새로고침 */}
                <button
                    type="button"
                    disabled={busy}
                    onClick={handleRefresh}
                >
                    목록 새로고침
                </button>

                {/* 빈 목록 안내 */}
                {targets.length === 0 && !busy && !error && (
                    <small>
                        등록된 외부 서버가 없습니다.
                    </small>
                )}

                {/* 허용 서버 목록 */}
                {targets.map((target) => (
                    <div
                        key={target.origin}
                        className="allowed-targets-row"
                    >
                        <div>
                            <strong>{target.name}</strong>
                            <small>{target.origin}</small>
                        </div>

                        <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleDelete(target)}
                        >
                            삭제
                        </button>
                    </div>
                ))}
            </div>
        </section>
    );
}
