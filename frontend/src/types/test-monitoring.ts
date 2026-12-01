export type LiveServerPoint = {time:number; values:Record<string,number>; failed:boolean};
export type LiveServerTarget = {targetId:string; name:string; adapter:string; point?:LiveServerPoint};
export interface LiveSnapshot {
    serverTargets?: LiveServerTarget[];
    serverPoint?: LiveServerPoint;
    serverMonitoring?: boolean;
    droppedIterations?: number;
    iterations?: number;
    targetArrivalRate?: number | null;
    maxVus?: number | null;
    httpRates?: Record<string, number>;
    scenarioRequestId?: string;
    tps?: number;
    successfulTps?: number;
    runId: string;
    phase: "preparing" | "running" | "cleaning";
    cancelled: boolean;
    elapsedSeconds: number;
    totalRequests: number;
    rps: number;
    avgResponseTime: number;
    p95ResponseTime?: number;
    p99ResponseTime?: number;
    activeVus?: number | null;
    targetVus?: number | null;
    failureRate: number;
    metricsAvailable: boolean;
}

export type LiveHistoryPoint = {
    httpRates?: Record<string, number>;
    tps?: number;
    successfulTps?: number;
    time: number;
    rps: number;
    avgResponseTime: number | null;
    p95ResponseTime: number | null;
    p99ResponseTime?: number | null;
    failureRate: number | null;
    activeVus: number | null;
    targetVus: number | null;
};

export interface HttpAnalysis { statuses: Record<string, number>; errors: Record<string, number>; steps: Record<string, Record<string, number>>; }
