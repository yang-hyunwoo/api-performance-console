import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useProjectStore } from '../../stores/useProjectStore';
import { useOpenApiStore } from '../../stores/useOpenApiStore';
import './ProjectServiceEditor.css';
export default function ProjectServiceEditor({disabled=false,manage=false}:{disabled?:boolean;manage?:boolean}){
 const {projects, reload, busy, error}=useProjectStore(); const [pid,setPid]=useState('');
 const [sid,setSid]=useState(''); const loading=useOpenApiStore(s=>s.loading);
 useEffect(()=>{void reload();},[reload]);
 const project=projects.find(p=>p.id===pid);
 return <div className="project-service-editor"><label>등록된 프로젝트 / 서비스</label>
 {!manage&&<><select aria-label="프로젝트 선택" value={pid} disabled={disabled||busy||loading} onChange={e=>{setPid(e.target.value);setSid('');useOpenApiStore.setState({operations:[],source:null});}}><option value="">프로젝트 선택</option>{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>
 <select aria-label="서비스 선택" value={sid} disabled={disabled||busy||loading||!project} onChange={e=>{const s=project?.services.find(s=>s.id===e.target.value);setSid(e.target.value);if(!s)useOpenApiStore.setState({operations:[],source:null});if(s)useOpenApiStore.setState({importMode:s.importMode,openApiUrl:s.openApiUrl,baseUrl:s.baseUrl,operations:s.operations,source:s.source});}}><option value="">서비스 선택</option>{project?.services.map(s=><option key={s.id} value={s.id}>{s.name} · {s.baseUrl}</option>)}</select></>}{error&&<p role="alert">{error}</p>}</div>;
}
