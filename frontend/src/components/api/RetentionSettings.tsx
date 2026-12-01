
import { useState } from "react";

import { backupRequest } from "../../lib/api/backup";

/* ========================================
   Types
======================================== */

type RetentionAction =
    | "preview"
    | "apply"
    | "stats"
    | "compact";

type Preview = {
    total: number;
    candidates: number;
    deleted: number;
    remaining: number;
};

/* ========================================
   Constants
======================================== */

const RETENTION_API_PATH = "/api/retention";

const MAX_RETENTION_DAYS = 3650;
const MAX_RETENTION_RUNS = 100_000;

/* ========================================
   Retention Settings
======================================== */

export default function RetentionSettings() {
    /* ========================================
       State
    ======================================== */

    const [days, setDays] = useState(0);
    const [maxRuns, setMaxRuns] = useState(0);

    const [preview, setPreview] = useState<Preview>();

    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState("");

    /* ========================================
       Retention API Request
    ======================================== */

    async function run(action: RetentionAction) {
        setBusy(true);
        setMessage("");

        try {
            const result = await backupRequest(
                RETENTION_API_PATH,
                "POST",
                {
                    action,
                    policy: {
                        days,
                        maxRuns,
                    },
                    expected: preview?.candidates,
                    confirm:
                        action === "apply" ||
                        action === "compact",
                }
            );

            if (action === "preview") {
                setPreview(result);
                return;
            }

            setPreview(undefined);

            if (action === "apply") {
                setMessage(
                    `삭제 ${result.deleted}건 / ` +
                    `남은 이력 ${result.remaining}건`
                );

                return;
            }

            setMessage(
                `할당 ${result.allocatedBytes} bytes / ` +
                `재사용 가능 ${result.reusableBytes} bytes`
            );
        } catch (error) {
            setPreview(undefined);

            setMessage(
                error instanceof Error
                    ? error.message
                    : "처리 실패"
            );
        } finally {
            setBusy(false);
        }
    }

    /* ========================================
       Retention Policy Handlers
    ======================================== */

    function handleDaysChange(value: string) {
        setDays(Number(value));
        setPreview(undefined);
    }

    function handleMaxRunsChange(value: string) {
        setMaxRuns(Number(value));
        setPreview(undefined);
    }

    /* ========================================
       Retention Action Handlers
    ======================================== */

    function handlePreview() {
        void run("preview");
    }

    function handleApply() {
        const confirmed = window.confirm(
            "실행 이력과 모니터링 데이터가 영구 삭제됩니다. 계속할까요?"
        );

        if (!confirmed) {
            return;
        }

        void run("apply");
    }

    function handleStats() {
        void run("stats");
    }

    function handleCompact() {
        const confirmed = window.confirm(
            "SQLite 저장 공간을 재정리합니다. 계속할까요?"
        );

        if (!confirmed) {
            return;
        }

        void run("compact");
    }

    /* ========================================
       Render
    ======================================== */

    return (
        <section className="allowed-targets">
            <h2>데이터 보관 정책</h2>

            {/* 데이터 보관 정책 안내 */}
            <p>
                SQLite 실행 이력만 정리합니다.
                0은 제한 없음이며 자동 삭제하지 않습니다.
                먼저 백업하세요.
            </p>

            {/* ========================================
                Retention Policy
            ======================================== */}

            <label>
                보관 일수

                <input
                    type="number"
                    min={0}
                    max={MAX_RETENTION_DAYS}
                    value={days}
                    disabled={busy}
                    onChange={(event) => {
                        handleDaysChange(event.target.value);
                    }}
                />
            </label>

            <label>
                최대 보관 건수

                <input
                    type="number"
                    min={0}
                    max={MAX_RETENTION_RUNS}
                    value={maxRuns}
                    disabled={busy}
                    onChange={(event) => {
                        handleMaxRunsChange(event.target.value);
                    }}
                />
            </label>

            {/* ========================================
                Retention Preview
            ======================================== */}

            <button
                type="button"
                disabled={busy}
                onClick={handlePreview}
            >
                삭제 미리보기
            </button>

            {preview && (
                <p>
                    전체 {preview.total}건
                    {" / "}
                    삭제 예정 {preview.candidates}건

                    <button
                        type="button"
                        disabled={busy || !preview.candidates}
                        onClick={handleApply}
                    >
                        정리 실행
                    </button>
                </p>
            )}

            {/* ========================================
                SQLite Storage Management
            ======================================== */}

            <p>
                <button
                    type="button"
                    disabled={busy}
                    onClick={handleStats}
                >
                    저장 공간 조회
                </button>

                {" "}

                <button
                    type="button"
                    disabled={busy}
                    onClick={handleCompact}
                >
                    저장 공간 정리 (VACUUM)
                </button>
            </p>

            {/* ========================================
                Operation Result
            ======================================== */}

            <p role="status">
                {message}
            </p>
        </section>
    );
}
