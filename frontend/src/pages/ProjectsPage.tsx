import MonitoringTargets from "../components/api/MonitoringTargets";
import MonitoringSettings from "../components/api/MonitoringSettings";
import { parseMonitoringConfig } from "../lib/api/monitoring-config";
import PageHeader from "../components/common/PageHeader";
import { Link } from "react-router-dom";
import { useEffect, useState } from 'react';
import { importSpec, origin, useProjectStore } from '../stores/useProjectStore';
import type { Service } from '../stores/useProjectStore';
import { useOpenApiStore } from '../stores/useOpenApiStore';
import './ManagementPages.css';

const blank = (): Service => ({
 id: crypto.randomUUID(),
 name: '',
 baseUrl: 'http://localhost:8080',
 openApiUrl: 'http://localhost:8080/v3/api-docs',
 importMode: 'url',
 source: '',
 operations: [],
});

export default function ProjectsPage() {
 const { projects, busy, ready, error, reload, change } = useProjectStore();
 const legacy = useOpenApiStore(state => state.services);

 const [monitoring, setMonitoring] = useState(() => parseMonitoringConfig(undefined));
 const [pid, setPid] = useState('');
 const [projectName, setProjectName] = useState('');
 const [gatewayEnabled, setGatewayEnabled] = useState(false);
 const [gatewayUrl, setGatewayUrl] = useState('');
 const [draft, setDraft] = useState<Service>(blank);
 const [file, setFile] = useState<File>();
 const [working, setWorking] = useState(false);
 const [message, setMessage] = useState('');

 const project = projects.find(p => p.id === pid);
 const blocked = busy || working || !ready;

 useEffect(() => {
  void reload();
 }, [reload]);

 async function act(fn: () => Promise<void>) {
  setWorking(true);
  setMessage('');
  try {
   await fn();
  } catch (e) {
   setMessage(String(e));
  } finally {
   setWorking(false);
  }
 }

 function selectProject(id: string) {
  setPid(id);
  const selected = projects.find(p => p.id === id);
  setMonitoring(parseMonitoringConfig(selected?.monitoring));
  setProjectName(selected?.name ?? '');
  setGatewayEnabled(Boolean(selected?.gatewayUrl));
  setGatewayUrl(selected?.gatewayUrl ?? '');
  setDraft(blank());
  setFile(undefined);
 }

 function saveProject() {
  void act(async () => {
   const id = project?.id ?? crypto.randomUUID();
   const name = projectName.trim();
   const savedMonitoring = parseMonitoringConfig({...monitoring, url: monitoring.url.trim(), targets: monitoring.targets?.map(t => ({...t, name:t.name.trim(), url:t.url.trim()}))});
   const savedGatewayUrl = gatewayEnabled ? origin(gatewayUrl.trim()) : undefined;
   await change(ps => project
       ? ps.map(p => p.id === id ? { ...p, name, monitoring: savedMonitoring, gatewayUrl: savedGatewayUrl } : p)
       : [...ps, { id, name, monitoring: savedMonitoring, gatewayUrl: savedGatewayUrl, services: [] }]);
   setPid(id);
  });
 }

 function deleteProject() {
  if (!confirm('프로젝트와 모든 서비스를 삭제할까요?')) return;
  void act(async () => {
   await change(ps => ps.filter(p => p.id !== pid));
   setPid('');
   setMonitoring(parseMonitoringConfig(undefined));
   setProjectName('');
   setGatewayEnabled(false);
   setGatewayUrl('');
   setDraft(blank());
  });
 }

 function importLegacy() {
  void act(async () => {
   await change(ps => {
    const next = ps.map(p => ({ ...p, services: [...p.services] }));
    for (const old of legacy) {
     let p = next.find(p => p.name === old.project);
     if (!p) {
      p = { id: crypto.randomUUID(), name: old.project, services: [] };
      next.push(p);
     }
     if (!p.services.some(s => s.name === old.name)) {
      p.services.push({ ...old, id: crypto.randomUUID() });
     }
    }
    return next;
   });
   setMessage('기존 명세 가져오기 완료 (동일 이름은 건너뜀)');
  });
 }

 function updateService(service: Service) {
  return change(ps => ps.map(p => p.id === pid
      ? {
       ...p,
       services: p.services.some(s => s.id === service.id) ? p.services.map(s => s.id === service.id ? service : s) : [...p.services, service],
      }
      : p));
 }

 function refreshAll() {
  if (!project) return;
  void act(async () => {
   const updated: Service[] = [];
   const failures: string[] = [];
   for (const service of project.services) {
    if (service.importMode === 'json') continue;
    try {
     updated.push(await importSpec(service));
    } catch (e) {
     failures.push(`${service.name}: ${String(e)}`);
    }
   }
   if (updated.length) {
    await change(ps => ps.map(p => p.id === pid
        ? {
         ...p,
         services: p.services.map(s => updated.find(u => u.id === s.id) ?? s),
        }
        : p));
   }
   setMessage(`${updated.length}개 갱신 / JSON 제외${failures.length ? ' / 실패: ' + failures.join('; ') : ''}`);
  });
 }

 function editService(service: Service) {
  setDraft({ ...service });
  setFile(undefined);
 }

 function newService() {
  setDraft(blank());
  setFile(undefined);
 }

 function refreshService(service: Service) {
  void act(async () => {
   const updated = await importSpec(service);
   await updateService(updated);
   if (draft.id === service.id) setDraft(previous => ({ ...previous, operations: updated.operations, source: updated.source }));
   setMessage(`${service.name} 명세 갱신 완료 (${updated.operations.length}개 API)`);
  });
 }

 function deleteService(service: Service) {
  if (!confirm('서비스를 삭제할까요?')) return;
  void act(async () => {
   await change(ps => ps.map(p => p.id === pid
       ? { ...p, services: p.services.filter(s => s.id !== service.id) }
       : p));
   if (draft.id === service.id) setDraft(blank());
  });
 }

 function changeBaseUrl(baseUrl: string) {
  setDraft(prev => ({
   ...prev,
   baseUrl,
   ...(prev.importMode === 'url'
       ? { openApiUrl: baseUrl.trim() ? baseUrl.trim().replace(/\/+$/, '') + '/v3/api-docs' : '' }
       : {}),
  }));
 }

 function changeImportMode(value: string) {
  setDraft({ ...draft, importMode: value === 'json' ? 'json' : 'url' });
  setFile(undefined);
 }

 function saveService() {
  if (!project) return;
  void act(async () => {
   const old = project.services.find(s => s.id === draft.id);
   const gatewayPrefix = (draft.gatewayPrefix ?? '').trim().replace(/\/+$/, '');
   if (!/^(?:\/[A-Za-z0-9_~.-]+)*$/.test(gatewayPrefix) ||
       gatewayPrefix.split('/').some(part => part === '.' || part === '..')) {
    throw new Error('Gateway Prefix는 /auth 같은 상대 경로여야 합니다.');
   }
   const normalized = {
    ...draft,
    gatewayPrefix,
    name: draft.name.trim(),
    baseUrl: origin(draft.baseUrl),
   };
   const keep = old && old.importMode === 'json' && draft.importMode === 'json' && !file;
   const saved = keep ? normalized : await importSpec(normalized, file);
   await updateService(saved);
   setDraft(saved);
   setFile(undefined);
   setMessage('서비스 저장 완료');
  });
 }

 return (
     <div className="management-page projects-page">
      <PageHeader title="프로젝트 관리" description="단일 서버는 서비스 하나, MSA는 여러 서비스를 등록하세요." action={<Link className="management-link" to="/projects/auth-profiles">인증 프로필 관리</Link>} />
        <div className="management-body">

      <section className="management-panel project-service-editor">
       <h2>프로젝트 설정</h2>
       <button disabled={busy || working} onClick={() => void reload()}>
        저장 목록 새로고침
       </button>
       <label htmlFor="project-select">프로젝트 선택</label>
       <select id="project-select" value={pid} disabled={blocked} onChange={e => selectProject(e.target.value)}>
        <option value="">새 프로젝트</option>
        {projects.map(p => (
            <option key={p.id} value={p.id}>{p.name}</option>
        ))}
       </select>
       <label htmlFor="project-name">프로젝트명</label>
       <input
           id="project-name"
           placeholder="프로젝트 이름 입력"
           aria-label="프로젝트명"
           value={projectName}
           onChange={e => setProjectName(e.target.value)}
           disabled={blocked}
       />
       <label className="project-gateway-toggle">
        <input type="checkbox" checked={gatewayEnabled} disabled={blocked}
               onChange={e => setGatewayEnabled(e.target.checked)} />
        API Gateway 사용
       </label>
       {gatewayEnabled && (
           <>
            <label htmlFor="project-gateway-url">Gateway Base URL</label>
            <input id="project-gateway-url" value={gatewayUrl} disabled={blocked}
                   placeholder="http://localhost:8080"
                   onChange={e => setGatewayUrl(e.target.value)} />
            <small>허용 서버 관리에도 Gateway Origin을 등록해주세요.</small>
           </>
       )}
       <MonitoringSettings key={pid} value={monitoring} onChange={setMonitoring} disabled={blocked} />
       <MonitoringTargets value={monitoring} onChange={setMonitoring} disabled={blocked} />
       <div className="project-service-fields">
        <button className="management-primary" disabled={blocked || !projectName.trim() || (gatewayEnabled && !gatewayUrl.trim())} onClick={saveProject}>
         {project ? '프로젝트 설정 저장' : '프로젝트 추가'}
        </button>
        {project && (
            <button className="management-danger" disabled={blocked} onClick={deleteProject}>프로젝트 삭제</button>
        )}
       </div>
       {legacy.length > 0 && (
           <button disabled={blocked} onClick={importLegacy}>
            기존 브라우저 저장 명세 가져오기
           </button>
       )}
      </section>

      {project && (
          <>
           <section className="management-panel project-service-editor">
            <h2>{project.name} · 서비스 {project.services.length}개</h2>
            <p>Gateway: {project.gatewayUrl ?? "미사용"}</p>
            <button
                disabled={blocked || !project.services.some(s => s.importMode === 'url')}
                onClick={refreshAll}
            >
             프로젝트 전체 URL 명세 갱신
            </button>
            {project.services.map(service => (
                <div className="management-service-row" key={service.id}><div className="management-service-info">
                 <strong>{service.name}</strong>
                 <span>{service.baseUrl} · {service.operations.length} APIs</span>
                 {project.gatewayUrl && <span>Gateway Prefix: {service.gatewayPrefix || "없음"}</span>}
                 </div><div className="project-service-fields"><button disabled={blocked} onClick={() => editService(service)}>수정</button>
                 <button
                     disabled={blocked || service.importMode === 'json'}
                     onClick={() => refreshService(service)}
                 >
                  명세 갱신
                 </button>
                 <button className="management-danger" disabled={blocked} onClick={() => deleteService(service)}>삭제</button></div>
                </div>
            ))}
            <button disabled={blocked} onClick={newService}>새 서비스</button>
           </section>

           <section className="management-panel project-service-editor">
            <h2>서비스 등록 / 수정</h2>
            <label htmlFor="service-name">서비스명</label>
            <input
                id="service-name" value={draft.name}
                disabled={blocked}
                onChange={e => setDraft({ ...draft, name: e.target.value })}
            />
            <label htmlFor="service-base-url">Base URL</label>
            <input
                id="service-base-url" value={draft.baseUrl}
                disabled={blocked}
                onChange={e => changeBaseUrl(e.target.value)}
            />
            {project.gatewayUrl && (
                <>
                 <label htmlFor="service-gateway-prefix">Gateway 경로 Prefix (선택)</label>
                 <input id="service-gateway-prefix" value={draft.gatewayPrefix ?? ''}
                        placeholder="/auth" disabled={blocked}
                        onChange={e => setDraft({ ...draft, gatewayPrefix: e.target.value })} />
                 <small>외부 경로가 서비스 경로와 동일하면 비워두세요.</small>
                </>
            )}
            <label htmlFor="service-import-mode">명세 가져오기 방식</label>
            <select id="service-import-mode"
                value={draft.importMode}
                disabled={blocked}
                onChange={e => changeImportMode(e.target.value)}
            >
             <option value="url">Swagger URL</option>
             <option value="json">JSON 파일</option>
            </select>
            {draft.importMode === 'url' ? (
                <input
                    aria-label="Swagger URL"
                    value={draft.openApiUrl}
                    disabled={blocked}
                    onChange={e => setDraft({ ...draft, openApiUrl: e.target.value })}
                />
            ) : (
                <input
                    type="file"
                    accept=".json,application/json"
                    disabled={blocked}
                    onChange={e => setFile(e.target.files?.[0])}
                />
            )}
            {draft.importMode === "json" && <small>기존 JSON 명세를 갱신하려면 새 파일을 선택한 후 저장하세요.</small>}
            <button className="management-primary" disabled={blocked || !draft.name.trim()} onClick={saveService}>
             명세 가져오기 및 서비스 저장
            </button>
           </section>
          </>
      )}
      {(message || error) && (
          <p role="alert" style={{ whiteSpace: 'pre-wrap' }}>{message || error}</p>
      )}
     </div>
    </div>
 );
}
