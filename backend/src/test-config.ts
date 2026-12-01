import type { Assertion } from "./assertions.js";
import type { ThresholdConfig } from "./thresholds.js";
import type { CsrfConfig } from "./csrf.js";
export const ALLOWED_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;
export const DISTRIBUTION_METHODS = ["PUT", "PATCH", "DELETE"] as const;


export type HttpMethod = (typeof ALLOWED_METHODS)[number];
type PathIdMode = "same" | "distributed";
export type JsonObject = Record<string, unknown>;

export interface AutoLoginConfig {
    baseUrl?: string;
    path: string;
    body: JsonObject;
    tokenPath: string;
}

export interface SessionLoginConfig {
    baseUrl?: string;
    csrfBaseUrl?: string;
    path: string;
    body: JsonObject;
    cookieName: string;
    csrfEnabled: boolean;
    csrfPath?: string;
    csrfTokenPath?: string;
    csrfHeaderName?: string;
}

export interface K6TestConfig {
    baseUrl: string;
    method: HttpMethod;
    path: string;
    vus: number;
    duration: "10s" | "30s" | "1m" | "3m" | "15m" | "30m" | "60m";
    loadMode: "constant" | "ramping" | "spike" | "stress" | "soak" | "arrival" | "ramping-arrival";
    arrivalStartRate?: number;
    arrivalRate?: number;
    maxVus?: number;
    rampUpDuration: "10s" | "30s" | "1m" | "3m";
    holdDuration: "10s" | "30s" | "1m" | "3m";
    rampDownDuration: "10s" | "30s" | "1m" | "3m";
    query: JsonObject;
    requestBody: JsonObject | null;
    uniqueFields: string[];
    sleepSeconds: number;
    pathIds: Array<string | number>;
    pathIdParameter: string;
    pathIdMode: PathIdMode;
    autoCleanup: boolean;
    cleanupPath: string;
    cleanupIdField: string;
    accessToken?: string;
    autoLogin?: AutoLoginConfig;
    sessionLogin?: SessionLoginConfig;
    csrf?: CsrfConfig;
    commonHeaders?: Record<string, string>;
    generateRequestId?: boolean;
    assertions?: Assertion[];
    thresholds: ThresholdConfig;
}

