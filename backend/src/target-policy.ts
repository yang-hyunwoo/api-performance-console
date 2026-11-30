import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const directory = path.resolve(".local");
let database: DatabaseSync | undefined;
function db(): DatabaseSync {
    if (database) return database;
    mkdirSync(directory, { recursive: true });
    const connection = new DatabaseSync(path.join(directory, "allowed-targets.sqlite"));
    try {
        connection.exec(`PRAGMA busy_timeout = 5000;
            CREATE TABLE IF NOT EXISTS allowed_targets (
                origin TEXT PRIMARY KEY, name TEXT NOT NULL, created_at TEXT NOT NULL
            );`);
        database = connection;
        return connection;
    } catch (error) { connection.close(); throw error; }
}
export function isHttpUrl(url: URL): boolean {
    return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password;
}
function isLocal(url: URL): boolean {
    return ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
}
export function isAllowedTarget(url: URL): boolean {
    return isHttpUrl(url) && (isLocal(url) || !!db().prepare("SELECT 1 FROM allowed_targets WHERE origin = ?").get(url.origin));
}
export function listTargets() {
    return db().prepare("SELECT origin, name, created_at AS createdAt FROM allowed_targets ORDER BY name, origin").all();
}
export function normalizeOrigin(value: unknown): string {
    if (typeof value !== "string" || value.length > 2048) throw new Error("서버 주소를 확인해주세요.");
    const url = new URL(value.trim());
    if (!isHttpUrl(url) || url.pathname !== "/" || url.search || url.hash) throw new Error("HTTP(S) Origin만 입력해주세요. 경로, 쿼리, 인증 정보는 제외합니다.");
    if (isLocal(url)) throw new Error("로컬 서버는 기본 허용됩니다.");
    return url.origin;
}
export function addTarget(origin: string, name: string): boolean {
    return Number(db().prepare("INSERT INTO allowed_targets(origin,name,created_at) VALUES(?,?,?) ON CONFLICT(origin) DO NOTHING").run(origin,name,new Date().toISOString()).changes) === 1;
}
export function removeTarget(origin: string): boolean {
    return Number(db().prepare("DELETE FROM allowed_targets WHERE origin = ?").run(origin).changes) === 1;
}
