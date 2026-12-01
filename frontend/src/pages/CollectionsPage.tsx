import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import PageHeader from '../components/common/PageHeader';
import { useProjectStore } from '../stores/useProjectStore';
import { readSingleTests } from '../lib/api/saved-single-tests';
import { readScenarios } from '../lib/api/saved-scenarios';
import { readCollections, writeCollections, readCollectionRuns, saveCollectionRun, advance, type Collection, type CollectionRun, type Outcome, type TestRef } from '../lib/api/collections';
import SingleApiTestPage from './SingleApiTestPage';
import ScenarioTestPage from './ScenarioTestPage';
import './ManagementPages.css';
import './CollectionsPage.css';

const statusLabel = { passed: '통과', failed: '실패', cancelled: '취소' };
export default function CollectionsPage() {
 const { projects, reload, busy, error: projectError } = useProjectStore();
 useEffect(() => { void reload(); }, [reload]);
 const [project, setProject] = useState('');
 const [rows, setRows] = useState(readCollections);
 const [selectedId, setSelectedId] = useState('');
 const [search, setSearch] = useState('');
 const [draft, setDraft] = useState<Collection | null>(null);
 const [run, setRun] = useState<CollectionRun | null>(null);
 const [result, setResult] = useState<Outcome | null>(null);
 const [error, setError] = useState('');
 const [tab, setTab] = useState<'items' | 'history'>('items');
 const active = !!run && !run.finishedAt;
 const current = active ? run?.items[run.results.length] : undefined;
 const singles = readSingleTests().filter(x => x.projectId === project);
 const scenarios = readScenarios().filter(x => x.steps.length && x.steps.every(s => s.projectId === project));
 const lookup = (ref: TestRef) => ref.kind === 'single' ? singles.find(x => x.id === ref.id) : scenarios.find(x => x.id === ref.id);
 const projectRows = rows.filter(x => x.projectId === project);
 const visible = projectRows.filter(x => x.name.toLowerCase().includes(search.trim().toLowerCase()));
 const selected = projectRows.find(x => x.id === selectedId);
 const history = readCollectionRuns().filter(x => x.projectId === project);
 const selectedHistory = history.filter(x => x.collectionId === selectedId);
 const persist = (next: Collection[], id: string) => {
  try { writeCollections(next); setRows(next); setSelectedId(id); setDraft(null); setError(''); }
  catch (e) { setError(String(e)); }
 };
 const commit = (next: CollectionRun) => {
  try { saveCollectionRun(next); setRun(next); setResult(null); setError(''); }
  catch (e) { setError(String(e)); }
 };
 const renderItem = (ref: TestRef, index: number, editing = false) => {
  const single = ref.kind === 'single' ? singles.find(x => x.id === ref.id) : undefined;
  return <div className="cc-test" key={index}>
   <span className="cc-number">{index + 1}</span>
   <span className="cc-kind" data-kind={single?.method ?? ref.kind}>{single?.method ?? (ref.kind === 'scenario' ? '시나리오' : 'API')}</span>
   <div className="cc-test-name"><strong>{lookup(ref)?.name ?? '삭제된 테스트'}</strong>{single && <small>{single.path}</small>}</div>
   {editing && draft && <div className="cc-actions">{[-1, 1].map(d => <button key={d} aria-label={d < 0 ? '위로 이동' : '아래로 이동'} disabled={index + d < 0 || index + d >= draft.items.length} onClick={() => { const items = [...draft.items]; [items[index], items[index + d]] = [items[index + d], items[index]]; setDraft({ ...draft, items }); }}>{d < 0 ? '↑' : '↓'}</button>)}<button onClick={() => setDraft({ ...draft, items: draft.items.filter((_, i) => i !== index) })}>제거</button></div>}
  </div>;
 };
 return <div className="collections-page">
  <PageHeader title="테스트 Collection" description="저장된 테스트를 그룹으로 관리하고 순서대로 실행합니다." />
  <div className="cc-body">
   <div className="management-page cc-manager">
    {(error || projectError) && <p role="alert">{error || projectError}</p>}
    <section className="cc-toolbar cc-panel">
     <label>프로젝트<select value={project} disabled={active || busy} onChange={e => { setProject(e.target.value); setSelectedId(''); setSearch(''); setDraft(null); setRun(null); setResult(null); setError(''); setTab('items'); }}><option value="">프로젝트 선택</option>{projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
     <button className="management-primary" disabled={!project || active} onClick={() => { setDraft({ id: crypto.randomUUID(), projectId: project, name: '', stopOnFailure: true, items: [] }); setError(''); }}>+ Collection 생성</button>
    </section>
    <div className="cc-stats">{[['Collection', projectRows.length], ['등록된 테스트', projectRows.reduce((n, x) => n + x.items.length, 0)], ['실행 이력', history.length]].map(([label, count]) => <div className="cc-panel" key={label}><small>{label}</small><strong>{count}<span>건</span></strong></div>)}</div>
    <div className="cc-workspace">
     <section className="cc-panel cc-list"><div className="cc-heading"><h2>Collection 목록</h2><small>{visible.length}건</small></div><div className="cc-search"><input aria-label="Collection 검색" placeholder="Collection 이름 검색" value={search} onChange={e => setSearch(e.target.value)} /></div>
      {visible.length ? visible.map(x => <button className="cc-list-item" key={x.id} aria-pressed={selectedId === x.id} disabled={active} onClick={() => { setSelectedId(x.id); setDraft(null); setTab('items'); setError(''); }}><span><strong>{x.name}</strong><small>테스트 {x.items.length}개 · {x.stopOnFailure ? '실패 시 중단' : '실패 시 계속'}</small></span><span aria-hidden="true">›</span></button>) : <div className="cc-empty">{!project ? '프로젝트를 선택하세요.' : search ? '검색 결과가 없습니다.' : '등록된 Collection이 없습니다.'}</div>}
     </section>
     <section className="cc-panel cc-detail">
      {draft && !active ? <><div className="cc-heading"><h2>{rows.some(x => x.id === draft.id) ? 'Collection 수정' : 'Collection 생성'}</h2></div><div className="cc-content cc-editor"><label>Collection 이름<input maxLength={120} value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} placeholder="이름 입력" /></label><label className="cc-check"><input type="checkbox" checked={draft.stopOnFailure} onChange={e => setDraft({ ...draft, stopOnFailure: e.target.checked })} /> 실패 시 중단</label><label>테스트 추가<select value="" disabled={draft.items.length >= 100} onChange={e => { const [kind, ...parts] = e.target.value.split(':'); const id = parts.join(':'); if (id && draft.items.length < 100) setDraft({ ...draft, items: [...draft.items, { kind: kind as TestRef['kind'], id }] }); }}><option value="">저장된 테스트 선택</option>{singles.map(x => <option key={'s' + x.id} value={'single:' + x.id}>API: {x.name}</option>)}{scenarios.map(x => <option key={'c' + x.id} value={'scenario:' + x.id}>시나리오: {x.name}</option>)}</select></label><h3>실행 순서 ({draft.items.length}/100)</h3>{draft.items.length ? draft.items.map((x, i) => renderItem(x, i, true)) : <div className="cc-empty">테스트를 추가하세요.</div>}<div className="cc-actions cc-footer"><button onClick={() => setDraft(null)}>취소</button><button className="management-primary" disabled={!draft.name.trim()} onClick={() => persist([...rows.filter(x => x.id !== draft.id), draft], draft.id)}>저장</button></div></div></> : selected ? <><div className="cc-heading cc-detail-head"><div><h2>{selected.name}</h2><small>{selected.stopOnFailure ? '실패 시 중단' : '실패 시 계속'}</small></div><div className="cc-actions"><button disabled={active} onClick={() => setDraft(structuredClone(selected))}>수정</button><button className="management-danger" disabled={active} onClick={() => { if (confirm('삭제할까요?')) persist(rows.filter(x => x.id !== selected.id), ''); }}>삭제</button><button className="management-primary" disabled={active || !selected.items.length || selected.items.some(x => !lookup(x))} onClick={() => commit({ id: crypto.randomUUID(), collectionId: selected.id, projectId: project, name: selected.name, startedAt: new Date().toISOString(), items: selected.items, stopOnFailure: selected.stopOnFailure, results: [] })}>순차 실행 시작</button></div></div><div className="cc-tabs"> <button aria-pressed={tab === 'items'} onClick={() => setTab('items')}>실행 순서 ({selected.items.length})</button><button aria-pressed={tab === 'history'} onClick={() => setTab('history')}>실행 이력 ({selectedHistory.length})</button></div><div className="cc-content">{tab === 'items' ? <>{selected.items.some(x => !lookup(x)) && <p role="alert">삭제되거나 다른 프로젝트에 속한 테스트가 있습니다.</p>}{selected.items.length ? selected.items.map((x, i) => renderItem(x, i)) : <div className="cc-empty">등록된 테스트가 없습니다.</div>}</> : selectedHistory.length ? selectedHistory.map(x => <details className="cc-history" key={x.id}><summary><span>{new Date(x.startedAt).toLocaleString('ko-KR')}</span><span>{x.finishedAt ? '종료' : '미완료'} · {x.results.length}/{x.items.length}</span></summary>{x.results.map((r, i) => <div className="cc-history-row" key={i}><span>{i + 1}. {statusLabel[r.status]}</span>{r.runId && <Link to={'/history/' + encodeURIComponent(r.runId)}>상세 결과</Link>}</div>)}</details>) : <div className="cc-empty">실행 이력이 없습니다.</div>}</div></> : <div className="cc-empty cc-placeholder">왼쪽 목록에서 Collection을 선택하세요.</div>}
     </section>
    </div>
   </div>
   {run && <section className="cc-run"><div className="management-page cc-panel cc-content"><div className="cc-heading"><h2>{run.name} · 실행 진행</h2><strong>{run.results.length}/{run.items.length}</strong></div><progress max={run.items.length || 1} value={run.results.length} /><p>{run.finishedAt ? '실행 종료' : `현재 테스트: ${current ? lookup(current)?.name ?? '삭제됨' : '없음'}`}</p>{result && active && <div className="cc-actions"><strong>{statusLabel[result.status]}</strong><button className="management-primary" onClick={() => commit(advance(run, result))}>결과 확정 / 다음 단계</button></div>}{active && <button className="management-danger" onClick={() => { if (confirm('Collection을 종료할까요? 실행 중인 k6는 기존 테스트 화면에서 먼저 중단하세요.')) commit({ ...run, finishedAt: new Date().toISOString() }); }}>Collection 종료</button>}</div>{active && current && !result && (lookup(current) ? current.kind === 'single' ? <SingleApiTestPage key={run.id + ':' + run.results.length} collectionItem={singles.find(x => x.id === current.id)} onCollectionResult={setResult} /> : <ScenarioTestPage key={run.id + ':' + run.results.length} collectionItem={scenarios.find(x => x.id === current.id)} onCollectionResult={setResult} /> : <p role="alert">저장된 테스트를 찾을 수 없습니다. Collection을 종료하세요.</p>)}</section>}
  </div>
 </div>;
}
