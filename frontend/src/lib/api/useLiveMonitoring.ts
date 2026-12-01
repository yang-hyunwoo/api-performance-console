import { mergeTargetHistory, type TargetHistory } from "./target-history";
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type { LiveSnapshot, LiveHistoryPoint, LiveServerPoint } from "../../types/test-monitoring";

export function useLiveMonitoring(baseUrl: string, kind: "single" | "scenario", requestId?: RefObject<string | null>) {
    const [live, setLive] = useState<LiveSnapshot | null>(null);
    const [liveHistory, setLiveHistory] = useState<LiveHistoryPoint[]>([]);
    const [serverHistory,setServerHistory]=useState<LiveServerPoint[]>([]);
    const [targetHistory,setTargetHistory]=useState<TargetHistory[]>([]);
    const liveRunId = useRef<string | null>(null);
    const resetLive = useCallback(() => {
        setLive(null);
        setLiveHistory([]);
        setServerHistory([]);
        setTargetHistory([]);
        liveRunId.current = null;
    }, []);
    useEffect(() => {
        const events = new EventSource(`${baseUrl}/api/tests/events`);
        events.onmessage = event => {
            try {
                const snapshot = JSON.parse(event.data) as LiveSnapshot | null;
                if (!snapshot) return;
                if (kind === "scenario") {
                    if (!requestId?.current || snapshot.scenarioRequestId !== requestId.current) return;
                } else {
                    if (snapshot.scenarioRequestId) return;
                }
                if (liveRunId.current !== snapshot.runId) {
                    liveRunId.current = snapshot.runId;
                    setLiveHistory([]);
                    setServerHistory([]);
                    setTargetHistory([]);
                }
                setLive(snapshot);
                if (Array.isArray(snapshot.serverTargets)) setTargetHistory(previous=>mergeTargetHistory(previous,snapshot.serverTargets!));
                if (snapshot.phase !== "running") return;
                const point=snapshot.serverPoint;
                if(point) setServerHistory(previous=>previous.length && previous[previous.length-1].time>=point.time ? previous : [...previous,point].slice(-3600));
                setLiveHistory(previous => [...previous, {
                    httpRates: snapshot.httpRates, time: snapshot.elapsedSeconds, rps: snapshot.rps,
                    tps: snapshot.tps, successfulTps: snapshot.successfulTps,
                    avgResponseTime: snapshot.metricsAvailable ? snapshot.avgResponseTime : null,
                    p95ResponseTime: snapshot.metricsAvailable ? (kind === "single" ? (typeof snapshot.p95ResponseTime === "number" ? snapshot.p95ResponseTime : null) : snapshot.p95ResponseTime ?? null) : null,
                    p99ResponseTime: snapshot.metricsAvailable ? snapshot.p99ResponseTime ?? null : null,
                    failureRate: snapshot.metricsAvailable ? snapshot.failureRate : null,
                    activeVus: kind === "single" ? (typeof snapshot.activeVus === "number" ? snapshot.activeVus : null) : snapshot.activeVus ?? null,
                    targetVus: kind === "single" ? (typeof snapshot.targetVus === "number" ? snapshot.targetVus : null) : snapshot.targetVus ?? null,
                }].slice(-3600));
            } catch { /* Ignore malformed SSE frames */ }
        };
        return () => events.close();
    }, [baseUrl, kind, requestId]);
    return { live, liveHistory, serverHistory, targetHistory, resetLive };
}
