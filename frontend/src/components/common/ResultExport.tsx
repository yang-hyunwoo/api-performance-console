
import { useState } from "react";
import type { CSSProperties } from "react";

import { downloadResults } from "../../lib/export/results";

/* ========================================
   Types
======================================== */

type ExportFormat = "csv" | "json" | "html";

/* ========================================
   Props
======================================== */

type Props = {
    values: unknown[];
    kind?: string;
    label?: string;
    disabled?: boolean;
};

/* ========================================
   Styles
======================================== */

const CONTAINER_STYLE: CSSProperties = {
    display: "flex",
    gap: 8,
    alignItems: "center",
    flexWrap: "wrap",
    marginBlock: 12,
};

/* ========================================
   Result Export
======================================== */

export default function ResultExport({
                                         values,
                                         kind,
                                         label = "결과 내보내기",
                                         disabled = false,
                                     }: Props) {
    /* ========================================
       State
    ======================================== */

    const [error, setError] = useState("");

    /* ========================================
       Derived State
    ======================================== */

    const resultCount = values.length;
    const isExportDisabled = disabled || resultCount === 0;

    /* ========================================
       Event Handlers
    ======================================== */

    function handleExport(format: ExportFormat): void {
        try {
            setError("");

            downloadResults(values, format, kind);
        } catch {
            setError("파일 내보내기에 실패했습니다.");
        }
    }

    /* ========================================
       Render
    ======================================== */

    return (
        <div
            role="group"
            aria-label={label}
            style={CONTAINER_STYLE}
        >
            {/* 결과 건수 */}
            <span>
                {label} ({resultCount}건)
            </span>

            {/* CSV 내보내기 */}
            <button
                type="button"
                disabled={isExportDisabled}
                onClick={() => handleExport("csv")}
            >
                CSV 내보내기
            </button>

            {/* JSON 내보내기 */}
            <button
                type="button"
                disabled={isExportDisabled}
                onClick={() => handleExport("json")}
            >
                JSON 내보내기
            </button>

            {/* HTML 보고서 내보내기 */}
            <button
                type="button"
                disabled={isExportDisabled}
                onClick={() => handleExport("html")}
            >
                HTML 보고서
            </button>

            {/* 내보내기 오류 메시지 */}
            {error && (
                <span role="alert">
                    {error}
                </span>
            )}
        </div>
    );
}
