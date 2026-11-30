import { useEffect, useState } from "react";
import "./AllowedTargetsEditor.css";

type Target = { origin: string; name: string; createdAt: string };
const URL = "http://127.0.0.1:4000/api/targets";
export default function AllowedTargetsEditor() {
    const [targets, setTargets] = useState<Target[]>([]);
    const [name, setName] = useState("");
    const [origin, setOrigin] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    async function request(method = "GET", body?: { origin: string; name?: string }) {
        if (busy) return;
        setBusy(true); setError("");
        try {
            const response = await fetch(URL, { method, ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}) });
            const data = await response.json();
            if (!response.ok || !Array.isArray(data.targets)) throw new Error(data.message ?? "서버 관리 요청 실패");
            setTargets(data.targets);
            if (method === "POST") { setName(""); setOrigin(""); }
        } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
        finally { setBusy(false); }
    }
    useEffect(() => { void request(); }, []);
    return <section className="allowed-targets">
        <h2>허용 서버 관리</h2>
        <div className="allowed-targets-content">
            <small>localhost, 127.0.0.1, ::1은 기본 허용됩니다. 권한이 있는 외부 서버만 등록하세요.</small>
            <form onSubmit={event => { event.preventDefault(); if (!busy && window.confirm("테스트 권한이 있는 서버입니까?")) void request("POST", { name, origin }); }}>
                <label>서버 이름<input required maxLength={100} value={name} onChange={e => setName(e.target.value)} disabled={busy} placeholder="개발 서버" /></label>
                <label>서버 Origin<input required type="url" maxLength={2048} value={origin} onChange={e => setOrigin(e.target.value)} disabled={busy} placeholder="https://dev.example.com" /></label>
                <button type="submit" disabled={busy}>등록</button>
            </form>
            {error && <p role="alert" className="allowed-targets-error">{error}</p>}
            <button type="button" disabled={busy} onClick={() => void request()}>목록 새로고침</button>
            {targets.length === 0 && !busy && !error && <small>등록된 외부 서버가 없습니다.</small>}
            {targets.map(target => <div className="allowed-targets-row" key={target.origin}>
                <div><strong>{target.name}</strong><small>{target.origin}</small></div>
                <button type="button" disabled={busy} onClick={() => { if (window.confirm(`${target.origin} 등록을 삭제하시겠습니까?`)) void request("DELETE", { origin: target.origin }); }}>삭제</button>
            </div>)}
        </div>
    </section>;
}
