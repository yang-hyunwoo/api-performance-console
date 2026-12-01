import type { Express, Request, Response } from "express";
import { subscribeK6Metrics } from "./runner.js";

export function registerEventsRoutes(app: Express): void {
    app.get("/api/tests/events", (req: Request, res: Response) => {
        res.status(200);
        res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
        res.setHeader("Cache-Control", "no-cache, no-transform");
        res.setHeader("Connection", "keep-alive");
        res.flushHeaders();
        res.write(": connected\n\n");
        const unsubscribe = subscribeK6Metrics(snapshot => {
            if (!res.writableEnded) res.write(`data: ${JSON.stringify(snapshot)}\n\n`);
        });
        const keepalive = setInterval(() => {
            if (!res.writableEnded) res.write(": keepalive\n\n");
        }, 15000);
        req.on("close", () => { clearInterval(keepalive); unsubscribe(); });
    });

}
