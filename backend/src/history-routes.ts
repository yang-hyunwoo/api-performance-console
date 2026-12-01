import { dashboard } from "./dashboard.js";
import type { Express, Request, Response } from "express";
import { getTestHistory, getTestRun, deleteTestRuns } from "./history.js";
import { getActiveK6Run } from "./runner.js";

export function registerHistoryRoutes(app: Express): void {
    app.get("/api/dashboard", (req, res) => {
        const project = req.query.project ?? "all", days = Number(req.query.days ?? 30);
        if (typeof project !== "string" || ![7,30,90,365].includes(days) || !(project === "all" || project === "unassigned" || /^[a-f0-9-]{36}$/i.test(project))) return void res.status(400).json({message:"잘못된 필터"});
        try { res.setHeader("Cache-Control", "no-store"); res.json(dashboard(project,days)); } catch { res.status(500).json({message:"대시보드 조회 실패"}); }
    });
    app.get("/api/tests/history", (req: Request, res: Response) => {
        const { before, q, comparable, kind, status } = req.query;
        const cursor = typeof before === "string" && /^[1-9][0-9]*$/.test(before) ? Number(before) : undefined;
        if (before !== undefined && (cursor === undefined || !Number.isSafeInteger(cursor))) {
            res.status(400).json({ message: "올바른 이력 페이지가 아닙니다." });
            return;
        }

        try {
            if ((q !== undefined && (typeof q !== "string" || q.length > 160)) ||
                (comparable !== undefined && comparable !== "1") ||
                (kind !== undefined && kind !== "single" && kind !== "scenario") ||
                (status !== undefined && status !== "completed" && status !== "cancelled" && status !== "error")) {
                res.status(400).json({ message: "이력 검색 조건을 확인해주세요." });
                return;
            }
            res.json(getTestHistory(cursor, q, comparable === "1", kind, status));
        } catch (error) {
            console.error("[TEST HISTORY READ]", error);
            res.status(500).json({ message: "테스트 이력을 읽지 못했습니다." });
        }
    });

    app.get("/api/tests/history/:runId", (req: Request, res: Response) => {
        const runId = req.params.runId;
        if (typeof runId !== "string" || !/^[a-f0-9]{12}$/i.test(runId)) {
            return void res.status(400).json({ message: "올바른 실행 ID가 아닙니다." });
        }
        try {
            const run = getTestRun(runId);
            if (!run) return void res.status(404).json({ message: "실행 기록이 없습니다." });
            res.setHeader("Cache-Control", "no-store");
            res.json(run);
        } catch (error) {
            console.error("[TEST HISTORY DETAIL]", error);
            res.status(500).json({ message: "상세 이력을 읽지 못했습니다." });
        }
    });

    app.delete("/api/tests/history", (req: Request, res: Response) => {
        const ids: unknown = req.body?.runIds;
        if (!Array.isArray(ids) || ids.length === 0 || ids.length > 1000 ||
            !ids.every(id => typeof id === "string" && /^[a-f0-9]{12}$/.test(id))) {
            return void res.status(400).json({ message: "삭제할 실행 ID를 확인해주세요." });
        }
        const active = getActiveK6Run();
        if (active.running && ids.includes(active.runId)) {
            return void res.status(409).json({ message: "실행 중인 테스트는 삭제할 수 없습니다." });
        }
        try {
            res.json({ deleted: deleteTestRuns([...new Set<string>(ids)]) });
        } catch (error) {
            console.error("[TEST HISTORY DELETE]", error);
            res.status(500).json({ message: "테스트 이력을 삭제하지 못했습니다." });
        }
    });

}
