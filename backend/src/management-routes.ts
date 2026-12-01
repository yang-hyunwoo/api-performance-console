import {retention,parseRetention,storageStats,compactHistory} from './retention.js';
import { exportHistory, restoreHistory } from './backup.js';
import { testMonitoringConnection, testTargetMonitoringConnection } from "./monitoring-connection.js";
import { verifyLogin } from "./auth/verify.js";
import { detectCsrf } from "./auth/csrf-detect.js";
import { isAllowedAuthOrigin } from "./csrf.js";
import { readProjects, saveProjects } from "./projects.js";
import { isAllowedTarget, listTargets, normalizeOrigin, addTarget, removeTarget } from "./target-policy.js";
import type { Express, Request, Response } from "express";
import { parseOperations, parseImportedOpenApi } from "./openapi.js";
import { getActiveK6Run } from "./runner.js";
import { type K6TestConfig } from "./test-config.js";
import { isRecord, isValidRequestSettings, isValidRelativePath, errorMessage } from "./request-validation.js";

export function registerManagementRoutes(app: Express): void {
    app.post('/api/retention', (req,res)=>{
        res.set('Cache-Control','no-store');
        if(req.get('Origin')!=='http://localhost:5173'||!req.is('application/json')){res.status(403).json({message:'허용되지 않은 요청'});return;}
        if(getActiveK6Run().running){res.status(409).json({message:'테스트 종료 후 진행해주세요.'});return;}
        try{const action=req.body?.action;if(action==='stats'){res.json(storageStats());return;}if(action==='compact'&&req.body.confirm===true){res.json(compactHistory());return;}if(action!=='preview'&&action!=='apply')throw Error('잘못된 작업');if(action==='apply'&&(!Number.isSafeInteger(req.body.expected)||req.body.confirm!==true))throw Error('삭제 확인 필요');res.json(retention(parseRetention(req.body.policy),action==='apply',Date.now(),req.body.expected));}catch{res.status(400).json({message:'보관 정책 처리 실패. 미리보기 또는 설정을 확인하세요.'});}
    });
    app.post('/api/backup/history', (req,res)=>{
        res.set('Cache-Control','no-store');
        if(req.get('Origin')!=='http://localhost:5173'||!req.is('application/json')) {res.status(403).json({message:'허용되지 않은 요청'});return;}
        if(getActiveK6Run().running){res.status(409).json({message:'테스트 종료 후 진행해주세요.'});return;}
        try {res.json(req.body?.restore===true?restoreHistory(req.body.data):exportHistory());}catch{res.status(400).json({message:'백업 처리 실패: 파일 형식 또는 저장 상태를 확인하세요.'});}
    });
    app.post("/api/monitoring/test", async (req, res) => {
        res.set("Cache-Control", "no-store");
        if (req.get("Origin") !== "http://localhost:5173" || !req.is("application/json")) { res.status(403).json({message:"허용된 로컬 UI에서만 실행할 수 있습니다."}); return; }
        if (getActiveK6Run().running) { res.status(409).json({message:"테스트 종료 후 실행해주세요."}); return; }
        try { res.json(await testMonitoringConnection(req.body?.config, req.body?.credentials)); }
        catch (error) { res.status(400).json({message: errorMessage(error)}); }
    });
    app.post("/api/monitoring/target/test", async (req, res) => {
        res.set("Cache-Control", "no-store");
        if (req.get("Origin") !== "http://localhost:5173" || !req.is("application/json")) { res.status(403).json({message:"허용된 로컬 UI에서만 실행할 수 있습니다."}); return; }
        if (getActiveK6Run().running) { res.status(409).json({message:"테스트 종료 후 실행해주세요."}); return; }
        try { res.json(await testTargetMonitoringConnection(req.body?.target, req.body?.credentials)); }
        catch (error) { res.status(400).json({message: errorMessage(error)}); }
    });
    app.get("/api/health", (_req: Request, res: Response) => {
        res.json({ status: "OK" });
    });

    // Browser mutations require the trusted local UI origin and JSON content.
    app.get("/api/targets", (_req: Request, res: Response) => {
        try { res.json({ targets: listTargets() }); }
        catch { res.status(500).json({ message: "허용 서버 목록 조회 실패" }); }
    });
    app.post("/api/targets", (req: Request, res: Response) => {
        if (req.get("Origin") !== "http://localhost:5173" || !req.is("application/json")) {
            res.status(403).json({ message: "허용된 로컬 UI에서만 등록할 수 있습니다." }); return;
        }
        if (getActiveK6Run().running) { res.status(409).json({ message: "테스트 종료 후 변경해주세요." }); return; }
        let origin: string;
        const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
        try { origin = normalizeOrigin(req.body?.origin); if (!name || name.length > 100) throw new Error("서버 이름은 1~100자입니다."); }
        catch (error) { res.status(400).json({ message: errorMessage(error) }); return; }
        try {
            if (!addTarget(origin, name)) { res.status(409).json({ message: "이미 등록된 서버입니다." }); return; }
            res.status(201).json({ targets: listTargets() });
        } catch { res.status(500).json({ message: "허용 서버 저장 실패" }); }
    });
    app.delete("/api/targets", (req: Request, res: Response) => {
        if (req.get("Origin") !== "http://localhost:5173" || !req.is("application/json")) {
            res.status(403).json({ message: "허용된 로컬 UI에서만 삭제할 수 있습니다." }); return;
        }
        if (getActiveK6Run().running) { res.status(409).json({ message: "테스트 종료 후 변경해주세요." }); return; }
        let origin: string;
        try { origin = normalizeOrigin(req.body?.origin); }
        catch (error) { res.status(400).json({ message: errorMessage(error) }); return; }
        try { removeTarget(origin); res.json({ targets: listTargets() }); }
        catch { res.status(500).json({ message: "허용 서버 삭제 실패" }); }
    });

    app.get("/api/projects", (_req, res) => {
        try { res.json(readProjects()); } catch { res.status(500).json({ message: "프로젝트 파일을 읽지 못했습니다." }); }
    });
    app.put("/api/projects", (req, res) => {
        if (req.get("Origin") !== "http://localhost:5173" || !req.is("application/json")) { res.status(403).json({ message: "허용된 로컬 UI에서만 저장할 수 있습니다." }); return; }
        if (getActiveK6Run().running) { res.status(409).json({ message: "테스트 종료 후 변경해주세요." }); return; }
        try {
            const result = saveProjects(req.body);
            if (!result) { res.status(409).json({ message: "다른 화면에서 변경되었습니다. 새로고침 후 다시 시도해주세요." }); return; }
            res.json(result);
        } catch (error) { res.status(400).json({ message: errorMessage(error) }); }
    });

    app.post("/api/auth/login/verify", async (req, res) => {
        res.set("Cache-Control", "no-store");
        if (req.get("Origin") !== "http://localhost:5173" || !req.is("application/json")) { res.status(403).json({message:"허용된 로컬 UI에서만 실행할 수 있습니다."}); return; }
        const raw: unknown = req.body;
        if (!isRecord(raw) || !isValidRequestSettings(raw) || (!raw.autoLogin && !raw.sessionLogin) || typeof raw.baseUrl !== "string" || !isAllowedAuthOrigin(raw.baseUrl) || !isValidRelativePath(raw.path)) {
            res.status(400).json({message:"로그인 검증 설정 또는 허용 서버를 확인해주세요."}); return;
        }
        try {
            const config = { baseUrl: raw.baseUrl, path: raw.path, autoLogin: raw.autoLogin, sessionLogin: raw.sessionLogin, csrf: raw.csrf, commonHeaders: raw.commonHeaders, generateRequestId: raw.generateRequestId } as K6TestConfig;
            res.json(await verifyLogin(config));
        } catch (error) {
            // Only return known resolver diagnostics, never arbitrary upstream content.
            const message = error instanceof Error ? error.message : "";
            const safe = /^(자동 로그인|Session |세션 쿠키|로그인 전 CSRF|로그인 후 CSRF|CSRF 조회 실패|CSRF 토큰 누락|CSRF 서버가)/.test(message);
            res.status(400).json({message: safe ? message : "인증 검증 실패: CSRF 설정, 서버 연결 및 응답 형식을 확인해주세요."});
        }
    });

    app.post("/api/auth/csrf/detect", async (req, res) => {
        if (req.get("Origin") !== "http://localhost:5173" || !req.is("application/json")) { res.status(403).json({message:"허용된 로컬 UI에서만 실행할 수 있습니다."}); return; }
        try { res.json(await detectCsrf(req.body?.origin, req.body?.path)); }
        catch (error) { res.status(400).json({message: errorMessage(error)}); }
    });

    app.get("/api/openapi", async (req: Request, res: Response) => {
        try {
            const source = req.query.url;
            if (typeof source !== "string") {
                res.status(400).json({ message: "OpenAPI URL이 필요합니다." });
                return;
            }
            let url: URL;
            try {
                url = new URL(source);
            } catch {
                res.status(400).json({ message: "OpenAPI URL이 올바르지 않습니다." });
                return;
            }
            if (!isAllowedTarget(url)) {
                res.status(400).json({ message: "허용되지 않은 OpenAPI Origin입니다. 허용 서버 관리에서 등록해주세요." });
                return;
            }
            const response = await fetch(url, {
                redirect: "error",
                signal: AbortSignal.timeout(5000),
            });
            if (!response.ok) throw new Error(`OpenAPI HTTP ${response.status}`);
            const spec: unknown = await response.json();
            if (!isRecord(spec)) throw new Error("OpenAPI 명세 형식이 올바르지 않습니다.");
            const info = isRecord(spec.info) ? spec.info : {};
            res.json({
                title: typeof info.title === "string" ? info.title : "API",
                operations: parseOperations(spec),
            });
        } catch (error: unknown) {
            console.error("[OPENAPI ERROR]", error);
            res.status(500).json({ message: errorMessage(error) });
        }
    });

    app.post("/api/openapi/import", (req: Request, res: Response) => {
        try {
            res.json(parseImportedOpenApi(req.body));
        } catch (error) {
            res.status(400).json({ message: errorMessage(error) });
        }
    });

    // Live metrics: SSE; EventSource automatically reconnects.
}
