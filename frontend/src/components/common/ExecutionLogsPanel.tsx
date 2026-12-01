
import { useEffect, useState } from "react";
import type { CSSProperties } from "react";

/* ========================================
   Types
======================================== */

export interface ExecutionLogs {
    stdout: string;
    stderr: string;
    truncated: boolean;
}

type LogFilter = "all" | "stdout" | "stderr";

type LogSnapshot = {
    id: string;
    logs: ExecutionLogs;
};

/* ========================================
   Props
======================================== */

type Props = {
    logs?: ExecutionLogs | null;
    runId?: string;
    baseUrl?: string;
};

/* ========================================
   Constants
======================================== */

const POLLING_INTERVAL = 1_500;
const REQUEST_TIMEOUT = 3_000;

/* ========================================
   Styles
======================================== */

const DETAILS_STYLE: CSSProperties = {
    margin: "12px 0",
};

const LOG_CONTENT_STYLE: CSSProperties = {
    maxHeight: 320,
    overflow: "auto",
    whiteSpace: "pre-wrap",
    overflowWrap: "anywhere",
};

/* ========================================
   Log Utilities
======================================== */

function formatLogs(
    logs: ExecutionLogs | null,
    filter: LogFilter
): string {
    if (!logs) {
        return "";
    }

    if (filter === "all") {
        return `[stdout]\n${logs.stdout}\n[stderr]\n${logs.stderr}`;
    }

    return logs[filter];
}

/* ========================================
   Execution Logs Panel
======================================== */

export default function ExecutionLogsPanel({
                                               logs,
                                               runId,
                                               baseUrl,
                                           }: Props) {
    /* ========================================
       State
    ======================================== */

    const [snapshot, setSnapshot] =
        useState<LogSnapshot | null>(null);

    const [filter, setFilter] =
        useState<LogFilter>("all");

    const [message, setMessage] = useState("");
    const [unavailable, setUnavailable] = useState(false);

    /* ========================================
       Live Log Polling
    ======================================== */

    useEffect(() => {
        if (!runId || !baseUrl) {
            return;
        }

        const activeRunId = runId;

        const logsUrl =
            `${baseUrl}/api/tests/active/` +
            `${encodeURIComponent(activeRunId)}/logs`;

        let stopped = false;

        let timer: ReturnType<typeof setTimeout> | undefined;
        let controller: AbortController | undefined;

        async function poll() {
            const requestController = new AbortController();

            controller = requestController;

            const timeout = setTimeout(() => {
                requestController.abort();
            }, REQUEST_TIMEOUT);

            try {
                const response = await fetch(logsUrl, {
                    signal: requestController.signal,
                    cache: "no-store",
                });

                if (!response.ok) {
                    throw new Error(
                        `로그 조회 실패: HTTP ${response.status}`
                    );
                }

                const data =
                    (await response.json()) as ExecutionLogs;

                if (!stopped) {
                    setSnapshot({
                        id: activeRunId,
                        logs: data,
                    });

                    setUnavailable(false);
                }
            } catch {
                if (!stopped) {
                    setUnavailable(true);
                }
            } finally {
                clearTimeout(timeout);

                if (!stopped) {
                    timer = setTimeout(
                        poll,
                        POLLING_INTERVAL
                    );
                }
            }
        }

        void poll();

        /* ========================================
           Polling Cleanup
        ======================================== */

        return () => {
            stopped = true;

            clearTimeout(timer);
            controller?.abort();
        };
    }, [runId, baseUrl]);

    /* ========================================
       Log Data
    ======================================== */

    const isLive = Boolean(runId);

    const snapshotLogs =
        snapshot?.id === runId
            ? snapshot?.logs ?? null
            : null;

    const data = logs ?? snapshotLogs;

    const text = formatLogs(data, filter);

    /* ========================================
       Event Handlers
    ======================================== */

    function handleFilterChange(value: LogFilter) {
        setFilter(value);
    }

    async function handleCopyLogs() {
        try {
            await navigator.clipboard.writeText(text);

            setMessage("복사 완료");
        } catch {
            setMessage("복사 실패");
        }
    }

    /* ========================================
       Render
    ======================================== */

    return (
        <details
            style={DETAILS_STYLE}
            open={isLive ? true : undefined}
        >
            <summary>
                k6 실행 로그 {isLive ? "(실시간)" : ""}
            </summary>

            {/* 실시간 로그 연결 실패 안내 */}
            {unavailable && isLive && (
                <p role="status">
                    실시간 로그 연결이 끊겼습니다.
                    마지막 수집 내용을 표시합니다.
                </p>
            )}

            {/* ========================================
                Execution Logs
            ======================================== */}

            {!data ? (
                <p>
                    저장된 로그가 없거나 수집 대기 중입니다.
                </p>
            ) : (
                <>
                    {/* 로그 필터 */}
                    <label>
                        로그 필터

                        <select
                            value={filter}
                            onChange={(event) => {
                                handleFilterChange(
                                    event.target.value as LogFilter
                                );
                            }}
                        >
                            <option value="all">
                                전체
                            </option>

                            <option value="stdout">
                                stdout
                            </option>

                            <option value="stderr">
                                stderr
                            </option>
                        </select>
                    </label>

                    {" "}

                    {/* 로그 복사 */}
                    <button
                        type="button"
                        onClick={handleCopyLogs}
                    >
                        복사
                    </button>

                    {" "}

                    <span role="status">
                        {message}
                    </span>

                    {/* 로그 용량 제한 안내 */}
                    {data.truncated && (
                        <p>
                            용량 제한으로 일부 로그가
                            생략되었습니다.
                        </p>
                    )}

                    {/* 로그 출력 */}
                    <pre style={LOG_CONTENT_STYLE}>
                        {text || "로그 없음"}
                    </pre>
                </>
            )}
        </details>
    );
}
