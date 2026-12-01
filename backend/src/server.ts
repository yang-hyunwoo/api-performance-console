import { UI_ORIGIN, trustedRequest, safeErrorStatus } from "./security.js";
import express from "express";
import cors from "cors";
import { registerManagementRoutes } from "./management-routes.js";
import { registerEventsRoutes } from "./events-routes.js";
import { registerHistoryRoutes } from "./history-routes.js";
import { registerExecutionRoutes } from "./execution-routes.js";
export type { K6TestConfig, AutoLoginConfig, SessionLoginConfig } from "./test-config.js";

const app = express();

app.disable("x-powered-by");
app.use((req, res, next) => {
    res.set("Cache-Control", "no-store");
    res.set("X-Content-Type-Options", "nosniff");
    res.set("Referrer-Policy", "no-referrer");
    if (!trustedRequest(req.get("Host"), req.get("Origin"), req.method, req.get("Sec-Fetch-Site"))) {
        res.status(403).json({message:"허용되지 않은 로컬 요청입니다."}); return;
    }
    next();
});
app.use(cors({ origin: UI_ORIGIN }));
app.use((req, res, next) => {
    const limit = req.path === "/api/backup/history" ? "50mb" : req.method === "PUT" && req.path === "/api/projects" ? "20mb" : req.method === "POST" && req.path === "/api/openapi/import" ? "10mb" : "1mb";
    express.json({ limit })(req, res, next);
});

const PORT = 4000;
const HOST = "127.0.0.1";
registerManagementRoutes(app);
registerEventsRoutes(app);
registerHistoryRoutes(app);
registerExecutionRoutes(app);

app.use((error: {status?:number}, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (res.headersSent) { next(error); return; }
    const status = safeErrorStatus(error?.status);
    res.status(status).json({message: status === 413 ? "요청 용량 초과" : status === 400 ? "잘못된 요청 형식" : "서버 처리 오류"});
});
app.listen(PORT, HOST, () => {
    console.log(`K6 Runner: http://${HOST}:${PORT}`);
});

