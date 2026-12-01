import { useCallback, useEffect, useRef, useState } from "react";

type ActiveTest = { running: false } | { running: true; runId: string; kind: "single" | "scenario"; phase: "preparing" | "running" | "cleaning"; cancelled: boolean };

export function useActiveTest(baseUrl: string) {
    const [status, setStatus] = useState<ActiveTest | null>(null);
    const [available, setAvailable] = useState(false);
    const generation = useRef(0);
    const refresh = useCallback(async () => {
        const id = ++generation.current;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 3000);
        try {
            const response = await fetch(`${baseUrl}/api/tests/active`, { cache: "no-store", signal: controller.signal });
            if (!response.ok) throw new Error("status unavailable");
            const data = await response.json() as ActiveTest;
            if (typeof data.running !== "boolean") throw new Error("invalid status");
            if (generation.current === id) { setStatus(data); setAvailable(true); }
        } catch { if (generation.current === id) setAvailable(false); }
        finally { clearTimeout(timer); }
    }, [baseUrl]);
    useEffect(() => {
        void refresh();
        const timer = setInterval(() => void refresh(), 4000);
        const onFocus = () => void refresh();
        window.addEventListener("focus", onFocus);
        return () => { ++generation.current; clearInterval(timer); window.removeEventListener("focus", onFocus); };
    }, [refresh]);
    return { status, available, refresh, blocked: !available || status?.running !== false };
}
