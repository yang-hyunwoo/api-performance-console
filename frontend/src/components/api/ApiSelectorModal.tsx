import { resolveRequestTarget, type TargetMode } from "../../lib/api/request-target";
import type { Project } from "../../stores/useProjectStore";
import { useEffect, useRef, useState } from "react";
import type { ApiOperation } from "../../types/api";
import "./ApiSelectorModal.css";

const METHODS = ["ALL", "GET", "POST", "PUT", "PATCH", "DELETE"];

type Props = {
    operations: ApiOperation[];
    projects?: Project[];
    onSelect: (operation: ApiOperation, baseUrl?: string, projectId?: string, gatewayPrefix?: string) => void;
    onClose: () => void;
    disabled?: boolean;
};

export default function ApiSelectorModal({ operations: currentOperations, projects = [], onSelect, onClose, disabled }: Props) {
    const [pid, setPid] = useState(currentOperations.length ? "" : projects[0]?.id ?? "");
    const [sid, setSid] = useState("");
    const [targetMode, setTargetMode] = useState<TargetMode>("direct");
    const project = projects.find(p => p.id === pid);
    const services = project?.services.filter(s => !sid || s.id === sid) ?? [];
    const targets = new Map<ApiOperation, {baseUrl: string; name: string; gatewayPrefix?: string}>();
    const operations = project ? services.flatMap(s => s.operations.map(op => { const target = resolveRequestTarget(project, s, project.gatewayUrl ? targetMode : "direct", op.path); const copy = {...op, path: target.path}; targets.set(copy, {...s, gatewayPrefix: project.gatewayUrl && targetMode === "gateway" ? s.gatewayPrefix : undefined, baseUrl: target.baseUrl}); return copy; })) : currentOperations;
    const dialog = useRef<HTMLDialogElement>(null);
    const [keyword, setKeyword] = useState("");
    const [method, setMethod] = useState("ALL");
    useEffect(() => {
        const element = dialog.current;
        if (element && !element.open) element.showModal();
        return () => { if (element?.open) element.close(); };
    }, []);
    const filtered = operations.filter(op =>
        (method === "ALL" || op.method.toUpperCase() === method) &&
        [op.method, op.path, op.summary, targets.get(op)?.name, ...(op.tags ?? [])].some(value =>
            String(value ?? "").toLowerCase().includes(keyword.trim().toLowerCase())));
    const groups = new Map<string, ApiOperation[]>();
    for (const op of filtered) {
        const tag = [targets.get(op)?.name, op.tags?.[0] || "기타"].filter(Boolean).join(" / ");
        groups.set(tag, [...(groups.get(tag) ?? []), op]);
    }
    return (
        <dialog ref={dialog} className="api-selector-modal" aria-label="API 선택"
                onCancel={event => { event.preventDefault(); onClose(); }}>
            <div className="api-selector-heading">
                <h2>API 선택 ({filtered.length}/{operations.length})</h2>
                <button type="button" onClick={onClose}>닫기</button>
            </div>
            <div className="field">
                <select aria-label="프로젝트" value={pid} onChange={e => {setPid(e.target.value);setSid("");setTargetMode("direct");}}><option value="">현재 직접 불러온 명세</option>{projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
                {project && <select aria-label="서비스" value={sid} onChange={e=>setSid(e.target.value)}><option value="">전체 서비스</option>{project.services.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select>}
                {project?.gatewayUrl && (
                    <select aria-label="호출 방식" value={targetMode} onChange={e => setTargetMode(e.target.value as TargetMode)}>
                        <option value="direct">서비스 직접 호출</option>
                        <option value="gateway">API Gateway 경유</option>
                    </select>
                )}
                <div className="method-filters">
                    {METHODS.map(item => <button key={item} type="button"
                                                 className={`method-filter ${item.toLowerCase()} ${method === item ? "active" : ""}`}
                                                 onClick={() => setMethod(item)}>{item === "ALL" ? "전체" : item}</button>)}
                </div>
                <input autoFocus type="search" aria-label="API 검색" value={keyword}
                       onChange={event => setKeyword(event.target.value)} placeholder="API 경로, 설명 검색" />
            </div>
            <div className="api-list">
                {Array.from(groups, ([tag, items]) => <details key={tag} className="api-group">
                    <summary className="api-group-header">
                        <span className="api-group-title">
                            <span className="api-group-arrow" aria-hidden="true">▶</span>
                            {tag}
                        </span>
                        <span className="api-group-count">{items.length}</span>
                    </summary>
                    <div className="api-group-items">
                        {items.map(op => <button key={`${op.method}-${op.path}`} type="button" className="api-item"
                                                 disabled={disabled} onClick={() => onSelect(op, targets.get(op)?.baseUrl, project?.id, targets.get(op)?.gatewayPrefix)}>
                            <span className={`method ${op.method.toLowerCase()}`}>{op.method}</span>
                            <span className="api-info"><strong>{op.path}</strong><small>{targets.get(op)?.baseUrl && `${targets.get(op)?.baseUrl} · `}{op.summary || "설명 없음"}</small></span>
                        </button>)}
                    </div>
                </details>)}
                {!filtered.length && <p className="muted">검색 결과가 없습니다.</p>}
            </div>
        </dialog>
    );
}
