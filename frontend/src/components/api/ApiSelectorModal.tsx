
import { useEffect, useRef, useState } from "react";

import {
    resolveRequestTarget,
    type TargetMode,
} from "../../lib/api/request-target";

import type { Project } from "../../stores/useProjectStore";
import type { ApiOperation } from "../../types/api";

import "./ApiSelectorModal.css";

const METHODS = [
    "ALL",
    "GET",
    "POST",
    "PUT",
    "PATCH",
    "DELETE",
];

type Props = {
    projects: Project[];
    onSelect: (
        operation: ApiOperation,
        baseUrl?: string,
        projectId?: string,
        gatewayPrefix?: string
    ) => void;
    onClose: () => void;
    disabled?: boolean;
};

type ApiTarget = {
    id: string;
    baseUrl: string;
    name: string;
    gatewayPrefix?: string;
};

export default function ApiSelectorModal({
                                             projects,
                                             onSelect,
                                             onClose,
                                             disabled,
                                         }: Props) {
    /* ========================================
       State & Ref
    ======================================== */

    const dialog = useRef<HTMLDialogElement>(null);

    const [projectId, setProjectId] = useState(
        projects[0]?.id ?? ""
    );

    const [serviceId, setServiceId] = useState("");
    const [targetMode, setTargetMode] = useState<TargetMode>("direct");
    const [keyword, setKeyword] = useState("");
    const [method, setMethod] = useState("ALL");

    /* ========================================
       Project & Service
    ======================================== */

    const project = projects.find(
        (project) => project.id === projectId
    );

    const services =
        project?.services.filter(
            (service) => !serviceId || service.id === serviceId
        ) ?? [];

    /* ========================================
       API Request Target
    ======================================== */

    const targets = new Map<ApiOperation, ApiTarget>();

    const operations = project
        ? services.flatMap((service) =>
            service.operations.map((operation) => {
                const target = resolveRequestTarget(
                    project,
                    service,
                    project.gatewayUrl ? targetMode : "direct",
                    operation.path
                );

                const resolvedOperation = {
                    ...operation,
                    path: target.path,
                };

                targets.set(resolvedOperation, {
                    ...service,
                    baseUrl: target.baseUrl,
                    gatewayPrefix:
                        project.gatewayUrl && targetMode === "gateway"
                            ? service.gatewayPrefix
                            : undefined,
                });

                return resolvedOperation;
            })
        )
        : [];

    /* ========================================
       Dialog Lifecycle
    ======================================== */

    useEffect(() => {
        const element = dialog.current;

        if (element && !element.open) {
            element.showModal();
        }

        return () => {
            if (element?.open) {
                element.close();
            }
        };
    }, []);

    /* ========================================
       API Filtering
    ======================================== */

    const searchKeyword = keyword.trim().toLowerCase();

    const filteredOperations = operations.filter((operation) => {
        const matchesMethod =
            method === "ALL" ||
            operation.method.toUpperCase() === method;

        const searchableValues = [
            operation.method,
            operation.path,
            operation.summary,
            targets.get(operation)?.name,
            ...(operation.tags ?? []),
        ];

        const matchesKeyword = searchableValues.some((value) =>
            String(value ?? "")
                .toLowerCase()
                .includes(searchKeyword)
        );

        return matchesMethod && matchesKeyword;
    });

    /* ========================================
       API Grouping
    ======================================== */

    const groups = new Map<string, ApiOperation[]>();

    for (const operation of filteredOperations) {
        const target = targets.get(operation);

        const tag = [
            target?.name,
            operation.tags?.[0] || "기타",
        ]
            .filter(Boolean)
            .join(" / ");

        groups.set(tag, [
            ...(groups.get(tag) ?? []),
            operation,
        ]);
    }

    /* ========================================
       Event Handlers
    ======================================== */

    function handleProjectChange(nextProjectId: string) {
        setProjectId(nextProjectId);
        setServiceId("");
        setTargetMode("direct");
    }

    function handleApiSelect(operation: ApiOperation) {
        const target = targets.get(operation);

        onSelect(
            operation,
            target?.baseUrl,
            project?.id,
            target?.gatewayPrefix
        );
    }

    /* ========================================
       Render
    ======================================== */

    return (
        <dialog
            ref={dialog}
            className="api-selector-modal"
            aria-label="API 선택"
            onCancel={(event) => {
                event.preventDefault();
                onClose();
            }}
        >
            {/* Modal Header */}
            <div className="api-selector-heading">
                <h2>
                    API 선택 ({filteredOperations.length}/{operations.length})
                </h2>

                <button
                    type="button"
                    onClick={onClose}
                >
                    닫기
                </button>
            </div>

            {/* API Filters */}
            <div className="field">

                {/* 프로젝트 선택 */}
                <select
                    aria-label="프로젝트"
                    value={projectId}
                    onChange={(event) => {
                        handleProjectChange(event.target.value);
                    }}
                >
                    <option value="">
                        프로젝트 선택
                    </option>

                    {projects.map((project) => (
                        <option
                            key={project.id}
                            value={project.id}
                        >
                            {project.name}
                        </option>
                    ))}
                </select>

                {/* 서비스 선택 */}
                {project && (
                    <select
                        aria-label="서비스"
                        value={serviceId}
                        onChange={(event) => {
                            setServiceId(event.target.value);
                        }}
                    >
                        <option value="">
                            전체 서비스
                        </option>

                        {project.services.map((service) => (
                            <option
                                key={service.id}
                                value={service.id}
                            >
                                {service.name}
                            </option>
                        ))}
                    </select>
                )}

                {/* API 호출 방식 */}
                {project?.gatewayUrl && (
                    <select
                        aria-label="호출 방식"
                        value={targetMode}
                        onChange={(event) => {
                            setTargetMode(
                                event.target.value as TargetMode
                            );
                        }}
                    >
                        <option value="direct">
                            서비스 직접 호출
                        </option>

                        <option value="gateway">
                            API Gateway 경유
                        </option>
                    </select>
                )}

                {/* HTTP Method 필터 */}
                <div className="method-filters">
                    {METHODS.map((item) => (
                        <button
                            key={item}
                            type="button"
                            className={
                                `method-filter ${item.toLowerCase()} ${
                                    method === item ? "active" : ""
                                }`
                            }
                            onClick={() => setMethod(item)}
                        >
                            {item === "ALL" ? "전체" : item}
                        </button>
                    ))}
                </div>

                {/* API 검색 */}
                <input
                    autoFocus
                    type="search"
                    aria-label="API 검색"
                    value={keyword}
                    placeholder="API 경로, 설명 검색"
                    onChange={(event) => {
                        setKeyword(event.target.value);
                    }}
                />
            </div>

            {/* API List */}
            <div className="api-list">
                {Array.from(groups, ([tag, items]) => (
                    <details
                        key={tag}
                        className="api-group"
                    >
                        {/* API Group Header */}
                        <summary className="api-group-header">
                            <span className="api-group-title">
                                <span
                                    className="api-group-arrow"
                                    aria-hidden="true"
                                >
                                    ▶
                                </span>

                                {tag}
                            </span>

                            <span className="api-group-count">
                                {items.length}
                            </span>
                        </summary>

                        {/* API Group Items */}
                        <div className="api-group-items">
                            {items.map((operation) => {
                                const target = targets.get(operation);

                                return (
                                    <button
                                        key={`${target?.id}-${operation.method}-${operation.path}`}
                                        type="button"
                                        className="api-item"
                                        disabled={disabled}
                                        onClick={() => {
                                            handleApiSelect(operation);
                                        }}
                                    >
                                        <span
                                            className={`method ${operation.method.toLowerCase()}`}
                                        >
                                            {operation.method}
                                        </span>

                                        <span className="api-info">
                                            <strong>
                                                {operation.path}
                                            </strong>

                                            <small>
                                                {target?.baseUrl &&
                                                    `${target.baseUrl} · `}

                                                {operation.summary || "설명 없음"}
                                            </small>
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    </details>
                ))}

                {/* 검색 결과 없음 */}
                {filteredOperations.length === 0 && (
                    <p className="muted">
                        검색 결과가 없습니다.
                    </p>
                )}
            </div>
        </dialog>
    );
}
