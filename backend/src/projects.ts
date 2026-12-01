import { parseMonitoringConfig } from "./monitoring-config.js";
import { validateProfiles } from "./auth/profiles.js";
import { mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
const dir = path.resolve('data');
const file = path.join(dir, 'projects.json');
function record(v: unknown): v is Record<string, unknown> { return !!v && typeof v === 'object' && !Array.isArray(v); }
function name(v: unknown): v is string { return typeof v === 'string' && v.trim() === v && v.length > 0 && v.length <= 120; }
function url(v: unknown, origin: boolean): boolean {
    if (typeof v !== 'string' || v.length > 2048) return false;
    try { const u = new URL(v); return ['http:', 'https:'].includes(u.protocol) && !u.username && !u.password && !u.hash && (!origin || v === u.origin); } catch { return false; }
}
export function readProjects(): { revision: number; projects: unknown[] } {
    try { return JSON.parse(readFileSync(file, 'utf8')); } catch (e) { if ((e as NodeJS.ErrnoException).code === 'ENOENT') return { revision: 0, projects: [] }; throw e; }
}
export function saveProjects(raw: unknown) {
    if (!record(raw) || !Number.isSafeInteger(raw.revision) || !Array.isArray(raw.projects) || raw.projects.length > 100) throw new Error('프로젝트 데이터가 올바르지 않습니다.');
    const ids = new Set<string>(); const names = new Set<string>();
    function id(v: unknown): boolean { if (typeof v !== 'string' || !/^[a-f0-9-]{36}$/i.test(v) || ids.has(v)) return false; ids.add(v); return true; }
    for (const p of raw.projects) {
        if (!record(p) || !id(p.id) || !name(p.name) || names.has(p.name) || !Array.isArray(p.services) || p.services.length > 100) throw new Error('프로젝트 정보가 올바르지 않습니다.');
        if (p.gatewayUrl !== undefined && !url(p.gatewayUrl, true)) {
            throw new Error('Gateway URL은 HTTP(S) Origin이어야 합니다.');
        }
        if (p.monitoring !== undefined) p.monitoring = parseMonitoringConfig(p.monitoring);
        if (p.authProfiles !== undefined) validateProfiles(p.authProfiles);
        names.add(p.name); const serviceNames = new Set<string>();
        for (const s of p.services) {
            if (!record(s) || !id(s.id) || !name(s.name) || serviceNames.has(s.name) || !url(s.baseUrl, true) || !['url','json'].includes(String(s.importMode)) || (s.importMode === 'url' && !url(s.openApiUrl, false)) || typeof s.source !== 'string' || !Array.isArray(s.operations) || s.operations.length > 10000) throw new Error('서비스 정보가 올바르지 않습니다.');
            if (s.gatewayPrefix !== undefined && (typeof s.gatewayPrefix !== 'string' ||
                s.gatewayPrefix.length > 512 || !/^(?:\/[A-Za-z0-9_~.-]+)*$/.test(s.gatewayPrefix) ||
                s.gatewayPrefix.split('/').some(part => part === '.' || part === '..'))) {
                throw new Error('Gateway 경로 Prefix가 올바르지 않습니다.');
            }
            serviceNames.add(s.name);
            for (const op of s.operations) if (!record(op) || !['GET','POST','PUT','PATCH','DELETE'].includes(String(op.method)) || typeof op.path !== 'string' || !op.path.startsWith('/') || op.path.startsWith('//')) throw new Error('API 명세가 올바르지 않습니다.');
        }
    }
    const current = readProjects();
    if (current.revision !== raw.revision) return null;
    const next = { revision: current.revision + 1, projects: raw.projects };
    const data = JSON.stringify(next); if (Buffer.byteLength(data) > 20 * 1024 * 1024) throw new Error('프로젝트 저장 용량은 20MB 이하입니다.');
    mkdirSync(dir, { recursive: true }); const tmp = `${file}.${randomUUID()}.tmp`;
    writeFileSync(tmp, data, { mode: 0o600 }); renameSync(tmp, file); return next;
}
