import { ExecutionPolicyError } from "./execution-policy.js";
import { parseAssertions } from "./assertions.js";
import { isValidThresholds } from "./thresholds.js";
import { isAllowedTarget } from "./target-policy.js";
import type { Express, Request, Response } from "express";
import { parseScenario } from "./scenario.js";
import { K6RunConflictError, executeK6, getActiveK6Logs, getActiveK6Run, cancelActiveK6Run } from "./runner.js";
import { ALLOWED_METHODS, DISTRIBUTION_METHODS, type JsonObject, type K6TestConfig } from "./test-config.js";
import { isRecord, isValidRequestSettings, isValidRelativePath, isValidCleanupPath, isValidCleanupIdField, errorMessage, isTestConfig } from "./request-validation.js";

export function registerExecutionRoutes(app: Express): void {
    app.get("/api/tests/active/:runId/logs", (req: Request, res: Response) => {
        const id = req.params.runId;
        const logs = typeof id === "string" ? getActiveK6Logs(id) : null;
        res.setHeader("Cache-Control", "no-store");
        if (!logs) return void res.status(404).json({message: "실행 중인 로그가 없습니다."});
        res.json(logs);
    });

    app.get("/api/tests/active", (_req: Request, res: Response) => {
        res.setHeader("Cache-Control", "no-store");
        res.json(getActiveK6Run());
    });

    app.post("/api/tests/active/cancel", (_req: Request, res: Response) => {
        const status = cancelActiveK6Run(undefined, "single");
        if (status === "not-running") return void res.status(404).json({ message: "실행 중인 테스트가 없습니다." });
        if (status === "cleaning") return void res.status(409).json({ message: "테스트 데이터 정리 중에는 중단할 수 없습니다." });
        res.status(202).json({ message: "중단 요청을 접수했습니다.", status });
    });

    function isScenarioRequestId(value: unknown): value is string {
        return typeof value === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
    }

    app.post("/api/scenarios/run/:requestId/cancel", (req: Request, res: Response) => {
        const requestId = req.params.requestId;
        if (!isScenarioRequestId(requestId)) {
            res.status(400).json({ message: "시나리오 실행 ID가 올바르지 않습니다." });
            return;
        }

        const status = cancelActiveK6Run(requestId);
        if (status === "not-running") {
            res.status(404).json({ message: "중지할 시나리오 실행이 없습니다." });
            return;
        }
        if (status === "cleaning") {
            res.status(409).json({ message: "시나리오 실행이 끝났으며 결과를 집계하고 있습니다." });
            return;
        }
        res.status(202).json({ status });
    });

    app.post("/api/scenarios/run", async (req: Request, res: Response) => {
        if (getActiveK6Run().running) {
            res.status(409).json({ code: "TEST_ALREADY_RUNNING", message: "이미 k6 테스트가 실행 중입니다.", active: getActiveK6Run() });
            return;
        }

        const raw: unknown = req.body;
        if (!isRecord(raw) || !isValidRequestSettings(raw)) {
            res.status(400).json({ message: "인증·공통 헤더 설정을 확인해주세요." });
            return;
        }
        const { requestId, commonHeaders, generateRequestId, autoLogin, sessionLogin, csrf } = raw;
        if (requestId !== undefined && !isScenarioRequestId(requestId)) {
            res.status(400).json({ message: "시나리오 실행 ID가 올바르지 않습니다." });
            return;
        }

        let scenario: ReturnType<typeof parseScenario>;
        try {
            scenario = parseScenario(raw, isAllowedTarget, isValidRelativePath, ALLOWED_METHODS);
        } catch (error) {
            res.status(400).json({ message: errorMessage(error) });
            return;
        }

        const thresholds = raw.thresholds ?? { enabled: false };
        if (!isValidThresholds(thresholds)) {
            res.status(400).json({ message: "성능 기준 설정을 확인해주세요." });
            return;
        }
        const { steps, ...load } = scenario;
        try {
            const result = await executeK6({
                ...load, method: "GET", path: "/scenario",
                query: {}, requestBody: null, uniqueFields: [], commonHeaders, generateRequestId, autoLogin, sessionLogin, csrf,
                pathIds: [], pathIdParameter: "id", pathIdMode: "same",
                autoCleanup: false, cleanupPath: "", cleanupIdField: "id",
                thresholds: thresholds as K6TestConfig["thresholds"],
            }, steps, requestId, raw.projectId);
            res.json(result);
        } catch (error) {
            if (error instanceof ExecutionPolicyError) {
                res.status(403).json({ code: "EXECUTION_POLICY_DENIED", message: error.message });
                return;
            }
            if (error instanceof K6RunConflictError) {
                res.status(409).json({ code: "TEST_ALREADY_RUNNING", message: error.message, active: getActiveK6Run() });
                return;
            }
            console.error("[K6 SCENARIO ERROR]", error);
            res.status(500).json({ message: "테스트 실행 중 오류가 발생했습니다." });
        }
    });

    app.post("/api/tests", async (req: Request, res: Response) => {
        try {
            if (getActiveK6Run().running) {
                res.status(409).json({ code: "TEST_ALREADY_RUNNING", message: "이미 k6 테스트가 실행 중입니다.", active: getActiveK6Run() });
                return;
            }
            const raw: unknown = req.body;
            if (!isRecord(raw)) {
                res.status(400).json({ message: "테스트 설정이 올바르지 않습니다." });
                return;
            }
            const candidate: JsonObject = {
                ...raw,
                method: typeof raw.method === "string" ? raw.method.toUpperCase() : raw.method,
                query: raw.query === undefined ? {} : raw.query,
                requestBody: raw.requestBody === undefined ? null : raw.requestBody,
                uniqueFields: raw.uniqueFields === undefined ? [] : raw.uniqueFields,
                sleepSeconds: raw.sleepSeconds === undefined ? 0 : raw.sleepSeconds,
                loadMode: raw.loadMode === undefined ? "constant" : raw.loadMode,
                rampUpDuration: raw.rampUpDuration === undefined ? "30s" : raw.rampUpDuration,
                holdDuration: raw.holdDuration === undefined ? "30s" : raw.holdDuration,
                rampDownDuration: raw.rampDownDuration === undefined ? "30s" : raw.rampDownDuration,
                thresholds: raw.thresholds === undefined ? { enabled: false, p95Ms: 500, failureRatePercent: 1, minRps: 100 } : raw.thresholds,
                pathIds: raw.pathIds === undefined ? [] : raw.pathIds,
                pathIdParameter: raw.pathIdParameter === undefined ? "id" : raw.pathIdParameter,
                pathIdMode: raw.pathIdMode === undefined ? "same" : raw.pathIdMode,
                autoCleanup: raw.autoCleanup === undefined ? false : raw.autoCleanup,
                cleanupPath: raw.cleanupPath === undefined ? "" : raw.cleanupPath,
                cleanupIdField: raw.cleanupIdField === undefined ? "id" : raw.cleanupIdField,
            };

            if (!isValidRequestSettings(candidate)) {
                res.status(400).json({ message: "인증·공통 헤더 설정을 확인해주세요." });
                return;
            }
            if (!isTestConfig(candidate)) {
                res.status(400).json({ message: "테스트 설정이 올바르지 않습니다." });
                return;
            }
            const config = { ...candidate, assertions: parseAssertions(candidate.assertions) };
            // 명시된 cleanupIdField를 generator.ts에 전달합니다.
            let parsed: URL;
            try {
                parsed = new URL(config.baseUrl);
            } catch {
                res.status(400).json({ message: "Base URL이 올바르지 않습니다." });
                return;
            }
            if (!isAllowedTarget(parsed)) {
                res.status(400).json({ message: "허용되지 않은 테스트 Origin입니다. 허용 서버 관리에서 등록해주세요." });
                return;
            }
            const distributed = DISTRIBUTION_METHODS.some(m => m === config.method) &&
                config.pathIdMode === "distributed";
            if (config.method === "DELETE" && !distributed) {
                res.status(400).json({ message: "DELETE는 ID 분배 모드로 실행해야 합니다." });
                return;
            }
            if (distributed) {
                if (config.pathIds.length === 0) {
                    res.status(400).json({ message: "분배할 ID를 하나 이상 입력해주세요." });
                    return;
                }
                if (!config.path.includes(`{${config.pathIdParameter}}`)) {
                    res.status(400).json({ message: `Path에 {${config.pathIdParameter}} 파라미터가 없습니다.` });
                    return;
                }
                if (config.pathIds.some(id => {
                    const value = String(id);
                    return value === "." || value === ".." || /[/?#\\]/.test(value);
                })) {
                    res.status(400).json({ message: "ID에 경로 구분자나 URL 제어 문자를 사용할 수 없습니다." });
                    return;
                }
            }
            if (config.method === "DELETE" && new Set(config.pathIds.map(String)).size !== config.pathIds.length) {
                res.status(400).json({ message: "DELETE 대상 ID 목록에 중복된 값이 있습니다." });
                return;
            }
            if (config.method === "DELETE" && config.loadMode !== "constant") {
                res.status(400).json({ message: "DELETE 테스트는 단계별 부하 모드를 지원하지 않습니다." });
                return;
            }
            const shouldCleanup = config.method === "POST" && config.autoCleanup;
            if (shouldCleanup) {
                if (!isValidCleanupPath(config.cleanupPath)) {
                    res.status(400).json({ message: "DELETE API 경로가 올바르지 않습니다. 예: /api/animals/{id}" });
                    return;
                }
                if (!isValidCleanupIdField(config.cleanupIdField)) {
                    res.status(400).json({ message: "생성 리소스 ID 경로를 확인해주세요. 예: id 또는 data.id" });
                    return;
                }
                if (config.cleanupPath === config.path) {
                    res.status(400).json({ message: "POST API와 DELETE API 경로를 구분해주세요." });
                    return;
                }
            }
            const result = await executeK6({
                ...config,
                baseUrl: parsed.origin,
                autoCleanup: shouldCleanup,
                cleanupPath: shouldCleanup ? config.cleanupPath : "",
            }, undefined, undefined, raw.projectId);
            res.json(result);
        } catch (error: unknown) {
            if (error instanceof ExecutionPolicyError) {
                res.status(403).json({ code: "EXECUTION_POLICY_DENIED", message: error.message });
                return;
            }
            if (error instanceof K6RunConflictError) {
                res.status(409).json({ code: "TEST_ALREADY_RUNNING", message: error.message, active: getActiveK6Run() });
                return;
            }
            console.error("[K6 ERROR]", error);
            res.status(500).json({ message: "테스트 실행 중 오류가 발생했습니다." });
        }
    });

}
