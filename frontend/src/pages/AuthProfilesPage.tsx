import PageHeader from "../components/common/PageHeader";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import RequestHeadersEditor from "../components/api/RequestHeadersEditor";
import { useProjectStore } from "../stores/useProjectStore";
import "./ManagementPages.css";

export default function AuthProfilesPage() {
    const { projects, ready, busy, error, reload } = useProjectStore();
    const [projectId, setProjectId] = useState("");
    useEffect(() => { if (!ready) void reload(); }, [ready, reload]);
    const project = projects.find(p => p.id === projectId);
    return <div className="management-page auth-profiles-page">
        <PageHeader title="인증 프로필 관리" description="프로젝트별 인증 및 CSRF 설정을 등록합니다." action={<Link className="management-link" to="/projects">프로젝트 관리</Link>} />
        <div className="management-body">
        <p style={{ marginBottom: 12 }}>로그인 본문, 토큰, 쿠키 및 공통 헤더는 테스트 화면에서만 입력합니다.</p>
        <section className="management-panel project-service-editor">
            <label htmlFor="auth-profile-project">프로젝트</label>
            <select id="auth-profile-project" value={projectId} disabled={!ready || busy} onChange={e => setProjectId(e.target.value)}>
                <option value="">프로젝트 선택</option>
                {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <button type="button" disabled={busy} onClick={() => void reload()}>목록 새로고침</button>

            {error && <p role="alert">{error}</p>}
        </section>
        {!project && <div className="management-empty">프로젝트를 선택하면 인증 프로필을 등록하거나 수정할 수 있습니다.</div>}
        {project && <section className="management-panel management-auth-panel">
            <RequestHeadersEditor key={project.id} projectId={project.id} baseUrl={project.gatewayUrl || project.services[0]?.baseUrl || "http://localhost"} disabled={busy} profileManagement />
        </section>}
    </div>
    </div>;
}
