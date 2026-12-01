
import { useState } from "react";
import type { ChangeEvent } from "react";

import {
    backupRequest,
    browserBackup,
    restoreBrowser,
    validateBrowser,
} from "../../lib/api/backup";

type Scope = "history" | "projects" | "browser";

const MAX_FILE_SIZE = 50 * 1024 * 1024;
const PROJECT_BACKUP_FORMAT = "performance-projects";
const PROJECT_BACKUP_VERSION = 1;

export default function BackupSettings() {
    /* ========================================
       State
    ======================================== */

    const [scope, setScope] = useState<Scope>("history");
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState("");

    /* ========================================
       Common Task Handler
    ======================================== */

    async function task(callback: () => Promise<void>) {
        setBusy(true);
        setMessage("");

        try {
            await callback();
        } catch (error) {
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
       Backup Data
    ======================================== */

    async function createBackupData() {
        switch (scope) {
            case "browser":
                return browserBackup();

            case "history":
                return await backupRequest(
                    "/api/backup/history",
                    "POST",
                    {}
                );

            case "projects":
                return {
                    format: PROJECT_BACKUP_FORMAT,
                    version: PROJECT_BACKUP_VERSION,
                    data: await backupRequest(
                        "/api/projects",
                        "GET"
                    ),
                };
        }
    }

    /* ========================================
       Backup Download
    ======================================== */

    async function download() {
        const data = await createBackupData();

        const blob = new Blob(
            [JSON.stringify(data)],
            {
                type: "application/json",
            }
        );

        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");

        anchor.href = url;
        anchor.download = `performance-${scope}-${Date.now()}.json`;

        anchor.click();

        setTimeout(() => {
            URL.revokeObjectURL(url);
        }, 1000);

        setMessage("백업 생성 완료");
    }

    /* ========================================
       Backup Validation
    ======================================== */

    function validateBackupFile(file: File) {
        if (file.size > MAX_FILE_SIZE) {
            throw new Error(
                "최대 50MB 파일만 지원합니다."
            );
        }
    }

    /* ========================================
       Restore
    ======================================== */

    async function restore(file: File) {
        validateBackupFile(file);

        const data = JSON.parse(await file.text());

        /* 브라우저 백업 검증 */

        if (scope === "browser") {
            validateBrowser(data);
        }

        /* 프로젝트 백업 검증 */

        if (scope === "projects") {
            const isValidProjectBackup =
                data?.format === PROJECT_BACKUP_FORMAT &&
                data.version === PROJECT_BACKUP_VERSION &&
                Array.isArray(data.data?.projects);

            if (!isValidProjectBackup) {
                throw new Error("프로젝트 백업 형식 오류");
            }
        }

        /* 복원 확인 */

        const confirmMessage =
            scope === "history"
                ? "이력을 병합합니다. 기존 Run ID는 유지됩니다."
                : "기존 데이터를 덮어씁니다. 먼저 백업했는지 확인하세요.";

        if (!window.confirm(confirmMessage)) {
            return;
        }

        /* 백업 유형별 복원 */

        switch (scope) {
            case "history": {
                const result = await backupRequest(
                    "/api/backup/history",
                    "POST",
                    {
                        restore: true,
                        data,
                    }
                );

                setMessage(
                    `복원 ${result.inserted}건 / 중복 ${result.skipped}건`
                );

                break;
            }

            case "projects": {
                const current = await backupRequest(
                    "/api/projects",
                    "GET"
                );

                await backupRequest(
                    "/api/projects",
                    "PUT",
                    {
                        revision: current.revision,
                        projects: data.data.projects,
                    }
                );

                window.location.reload();

                break;
            }

            case "browser": {
                restoreBrowser(data);

                window.location.reload();

                break;
            }
        }
    }

    /* ========================================
       Event Handlers
    ======================================== */

    function handleScopeChange(
        event: ChangeEvent<HTMLSelectElement>
    ) {
        setScope(event.target.value as Scope);
    }

    function handleDownload() {
        void task(download);
    }

    function handleFileChange(
        event: ChangeEvent<HTMLInputElement>
    ) {
        const file = event.target.files?.[0];

        event.target.value = "";

        if (!file) {
            return;
        }

        void task(() => restore(file));
    }

    /* ========================================
       Render
    ======================================== */

    return (
        <section>
            <h2>백업 및 복원</h2>

            <p>
                백업에는 내부 주소와 실행 정보가 포함될 수 있습니다.
                안전한 위치에 보관하세요.
                테스트를 종료한 뒤 진행하세요.
            </p>

            {/* 백업 및 복원 대상 선택 */}
            <select
                disabled={busy}
                value={scope}
                onChange={handleScopeChange}
            >
                <option value="history">
                    실행 이력 (병합)
                </option>

                <option value="projects">
                    프로젝트 / API / 인증 프로필 설정
                </option>

                <option value="browser">
                    환경 / 저장 테스트 / Collection
                </option>
            </select>

            {/* JSON 백업 다운로드 */}
            <button
                disabled={busy}
                onClick={handleDownload}
            >
                JSON 백업
            </button>

            {/* 백업 파일 복원 */}
            <input
                aria-label="복원 파일"
                disabled={busy}
                type="file"
                accept=".json,application/json"
                onChange={handleFileChange}
            />

            {/* 처리 결과 메시지 */}
            <p role="status">
                {message}
            </p>
        </section>
    );
}
