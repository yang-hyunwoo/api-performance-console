import { outcome, type Outcome } from "../lib/api/collections";
import ArchivedMonitoringPanel from "../components/common/ArchivedMonitoringPanel";
import type { ArchivedRunMonitoring } from "../lib/server-comparison";
import PostgresPanel from "../components/common/PostgresPanel";
import BottleneckPanel from "../components/common/BottleneckPanel";
import LiveTargetCharts from "../components/common/LiveTargetCharts";
import TomcatPanel from "../components/common/TomcatPanel";
import HikariPoolPanel from "../components/common/HikariPoolPanel";
import CpuThreadPanel from "../components/common/CpuThreadPanel";
import JvmGcPanel from "../components/common/JvmGcPanel";
import JvmMemoryPanel from "../components/common/JvmMemoryPanel";
import { RUNNER_URL } from "../lib/api/runner-url";
import { useThresholdSettings } from "../lib/api/useThresholdSettings";
import { useLiveMonitoring } from "../lib/api/useLiveMonitoring";
import { Metric, LiveVuChart, LiveTrendChart, LiveTpsChart, HttpAnalysisPanel, LiveHttpChart } from "../components/common/TestMonitoring";
import type { HttpAnalysis } from "../types/test-monitoring";
import ExecutionLogsPanel, { type ExecutionLogs } from "../components/common/ExecutionLogsPanel";
import ExecutionEnvironmentPanel, { type ExecutionEnvironment } from "../components/common/ExecutionEnvironmentPanel";
import {RunRegression} from "../components/common/RegressionPanel";
import EnvironmentSelector from "../components/api/EnvironmentSelector";
import { readEnvironments, environmentOrigin, confirmProduction } from "../lib/api/environments";
import { useActiveTest } from "../lib/api/useActiveTest";
import ResultExport from "../components/common/ResultExport";
import LoadSettings from "../components/api/LoadSettings";
import { SOAK_DURATIONS, LOAD_DURATIONS, type LoadMode } from "../lib/api/load-settings";
import AssertionSettings from "../components/api/AssertionSettings";
import { parseAssertions, type Assertion } from "../lib/api/assertions";
import { restoreThresholds } from "../lib/api/saved-thresholds";
import ThresholdSettings from "../components/api/ThresholdSettings";
import { readSingleTests, writeSingleTests, type SavedSingleTest } from "../lib/api/saved-single-tests";
import { profileSettings } from "../lib/auth/api-profile";
import { emptySettings } from "../lib/auth/request-settings";
import PageHeader from "../components/common/PageHeader";
import { apiProfileKey } from "../lib/auth/api-profile";
import { resolveRequestTarget, type TargetMode } from "../lib/api/request-target";
import { useProjectStore } from "../stores/useProjectStore";
import { Link } from "react-router-dom";
import type { MethodFilter, InputValue, JsonValue, ApiOperation } from "../types/api";
import { buildRequestBody } from "../lib/api/request-body";
import RequestBodyEditor from "../components/api/RequestBodyEditor";
import RequestHeadersEditor, { buildRequestSettings, useRequestSettings } from "../components/api/RequestHeadersEditor";
import { useEffect, useMemo, useRef, useState } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import './SingleApiTestPage.css'

interface TestMetrics {
    assertionPassed?: number; assertionFailed?: number; assertionFailureRate?: number;
    droppedIterations?: number;
    iterations?: number;
    csrfRequests?: number;
    httpAnalysis?: HttpAnalysis;
    tps?: number;
    successfulTps?: number;
    totalTransactions?: number;
    transactionSuccessRate?: number;
    totalRequests?: number;
    rps?: number;
    avgResponseTime?: number;
    p95ResponseTime?: number;
    p99ResponseTime?: number;
    failureRate?: number;
}

interface CleanupResult {
    attempted?: boolean;
    success?: boolean;
    total?: number;
    deleted?: number;
    failed?: number;
    missingIdCount?: number;
    extractionErrorCount?: number;
    malformedMarkerCount?: number;
    mismatchedRunIdCount?: number;
    duplicateIdCount?: number;
    failedIds?: Array<{ id: string; message: string; status?: number; attempts?: number }>;
    recoveryFile?: string;
    message?: string;
}

interface ThresholdEvaluation {
    status: "PASS" | "FAIL" | "UNAVAILABLE" | "DISABLED";
    checks: Array<{ key: string; label: string; operator: string; target: number; actual: number; passed: boolean }>;
}

interface TestResult {
    monitoring?: ArchivedRunMonitoring;
    executionLogs?: ExecutionLogs | null;
    executionEnvironment?: ExecutionEnvironment | null;
    runId?: string;
    authenticationError?: string;
    historySaved?: boolean;
    success: boolean;
    executionStatus?: "completed" | "cancelled" | "error";
    thresholdEvaluation?: ThresholdEvaluation;
    cancelled?: boolean;
    metrics?: TestMetrics;
    cleanupResult?: CleanupResult;
}

interface ApiErrorResponse {
    message?: string;
}


function errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}


const HTTP_METHODS: MethodFilter[] = [
    "ALL",
    "GET",
    "POST",
    "PUT",
    "PATCH",
    "DELETE",
];

const DISTRIBUTION_METHODS: string[] = [
    "PUT",
    "PATCH",
    "DELETE",
];

function parsePathIds(value: string): string[] {
    return value
        .split(/[\n,]+/)
        .map((id) => id.trim())
        .filter(Boolean);
}

export default function SingleApiTestPage({collectionItem,onCollectionResult}: {collectionItem?: SavedSingleTest;onCollectionResult?: (result:Outcome)=>void} = {}) {
    const [environments] = useState(readEnvironments);
    const [environmentId, setEnvironmentId] = useState("");
    const environment = environments.find(e => e.id === environmentId);
    const { projects, reload, busy: catalogBusy, ready, error: catalogError } = useProjectStore();
    const [projectId, setProjectId] = useState("");
    const [serviceId, setServiceId] = useState("");
    const [targetMode, setTargetMode] = useState<TargetMode>("direct");
    useEffect(() => { void reload(); }, [reload]);
    const project = projects.find(p => p.id === projectId);
    const catalog = useMemo(() => {
        const targets = new Map<ApiOperation, { id: string; name: string; baseUrl: string; operations: ApiOperation[]; gatewayPrefix?: string }>();
        const operations = project ? project.services
            .filter(service => !serviceId || service.id === serviceId)
            .flatMap(service => {
                const mode = project.gatewayUrl ? targetMode : "direct";
                const resolved = service.operations.map(operation => {
                    const target = resolveRequestTarget(project, service, mode, operation.path);
                    return { operation: { ...operation, path: target.path }, baseUrl: target.baseUrl };
                });
                const serviceOperations = resolved.map(item => item.operation);
                for (const item of resolved) {
                    targets.set(item.operation, { ...service, gatewayPrefix: mode === "gateway" ? service.gatewayPrefix : undefined, baseUrl: item.baseUrl, operations: serviceOperations });
                }
                return serviceOperations;
            }) : [];
        return { operations, targets };
    }, [project, serviceId, targetMode]);
    const { operations, targets } = catalog;
    const [searchKeyword, setSearchKeyword] = useState("");
    const [selectedMethod, setSelectedMethod] = useState<MethodFilter>("ALL");

    const [selected, setSelected] = useState<ApiOperation | null>(null);
    const selectedService = selected ? targets.get(selected) : undefined;
    const baseUrl = environmentOrigin(environment, selectedService?.baseUrl ?? "");
    const [autoCleanup, setAutoCleanup] = useState(false);
    const [parameters, setParameters] = useState<Record<string, string>>({});
    const [bodyValues, setBodyValues] = useState<Record<string, string>>({});
    const [uniqueFields, setUniqueFields] = useState<Record<string, boolean>>({});

    // PUT / PATCH / DELETE 설정
    const [pathIdMode, setPathIdMode] = useState<"same" | "distributed">("same");
    const [pathIdParameter, setPathIdParameter] = useState("");
    const [pathIdsInput, setPathIdsInput] = useState("");

    const [arrivalStartRate,setArrivalStartRate] = useState("10");
    const [arrivalRate,setArrivalRate] = useState("100");
    const [arrivalMaxVus,setArrivalMaxVus] = useState("200");
    const [vus, setVus] = useState<number | string>(5);
    const [duration, setDuration] = useState("10s");
    const [loadMode, setLoadMode] = useState<LoadMode>("constant");
    const [rampUpDuration, setRampUpDuration] = useState("30s");
    const [holdDuration, setHoldDuration] = useState("30s");
    const [rampDownDuration, setRampDownDuration] = useState("30s");
    const [sleepSeconds, setSleepSeconds] = useState(0);
    const [assertions, setAssertions] = useState<Assertion[]>([]);
    const { thresholdActive, setThresholdActive, thresholdEnabled, setThresholdEnabled, thresholdAvg, setThresholdAvg, thresholdP99, setThresholdP99, thresholdP95, setThresholdP95, thresholdFailureRate, setThresholdFailureRate, thresholdTps, setThresholdTps, thresholdDropped, setThresholdDropped, thresholdRps, setThresholdRps } = useThresholdSettings();
    const authApiKey = apiProfileKey(project?.id, selectedService?.id, selected?.method, selected?.path, selectedService?.gatewayPrefix);
    const { settings: requestSettings, profileId, update: updateAuth } = useRequestSettings(baseUrl, project?.id, "test", authApiKey);
    const [cleanupPath, setCleanupPath] = useState("");
    const [cleanupIdField, setCleanupIdField] = useState("id");
    const [cleanupPathMode, setCleanupPathMode] = useState<"openapi" | "manual">("openapi");
    const [running, setRunning] = useState(false);
    const activeTest = useActiveTest(RUNNER_URL);
    const remoteRunning = activeTest.status?.running === true;
    const submission = useRef(false);
    const [cancelling, setCancelling] = useState(false);
    const runPhase = activeTest.status?.running ? activeTest.status.phase : "";
    const { live, liveHistory, serverHistory, targetHistory, resetLive } = useLiveMonitoring(RUNNER_URL, "single");

    async function cancelTest() {
        setCancelling(true);
        try {
            const response = await fetch(`${RUNNER_URL}/api/tests/active/cancel`, { method: "POST" });
            const data = await response.json() as ApiErrorResponse;
            if (!response.ok) throw new Error(data.message ?? "중단 요청 실패");
        } catch (error) {
            setError(errorMessage(error));
        } finally {
            setCancelling(false);
        }
    }
    const [error, setError] = useState("");
    const [result, setResult] = useState<TestResult | null>(null);
    const [copied, setCopied] = useState(false);

    const selectedHttpMethod =
        selected?.method?.toUpperCase() ?? "";

    const supportsDistribution =
        DISTRIBUTION_METHODS.includes(selectedHttpMethod);

    const isDelete = selectedHttpMethod === "DELETE";

    const deleteOperations = (selectedService?.operations ?? []).filter(
        (operation) => operation.method.toUpperCase() === "DELETE"
    );

    const selectedCleanupOperation = deleteOperations.find(
        (operation) => operation.path === cleanupPath
    );

    const toSeconds = (value: string) => value.endsWith("m")
        ? Number.parseInt(value, 10) * 60 : Number.parseInt(value, 10);
    const durationSeconds = loadMode === "spike" && !isDelete ? 2 + toSeconds(holdDuration) : loadMode === "stress" && !isDelete ? 4 * (toSeconds(rampUpDuration) + toSeconds(holdDuration)) + toSeconds(rampDownDuration) : (loadMode === "ramping" || loadMode === "ramping-arrival") && !isDelete
        ? toSeconds(rampUpDuration) + toSeconds(holdDuration) + toSeconds(rampDownDuration)
        : toSeconds(duration);

    const pathParameters = (
        selected?.parameters ?? []
    ).filter((parameter) => parameter.in === "path");

    const distributed =
        supportsDistribution &&
        pathIdMode === "distributed";

    const pathIds = parsePathIds(pathIdsInput);

    const requestBodyFields =
        selected?.requestBodyFields ?? [];

    const enabledUniqueFields = requestBodyFields
        .filter(
            (field) =>
                ["string", "integer", "number"].includes(field.type) &&
                !field.enum?.length &&
                uniqueFields[field.name]
        )
        .map((field) => field.name);

    const hasUniqueFields =
        enabledUniqueFields.length > 0;

    const monitorStatus =
        running || remoteRunning
            ? live?.phase === "cleaning"
                ? "정리 중"
                : live?.cancelled
                    ? "중단 중"
                    : "실행 중"
            : result?.cancelled
                ? "중단됨"
                : result?.success
                    ? "완료"
                    : result
                        ? "실패"
                        : "종료됨";

    useEffect(() => {
        setSelected(null);
        setResult(null);
        setParameters({});
        setBodyValues({});
        setUniqueFields({});
        setPathIdsInput("");
        setPathIdParameter("");
        setPathIdMode("same");
        setAutoCleanup(false);
        setCleanupPath("");
        setCleanupIdField("id");
        setCleanupPathMode("openapi");
        resetLive();
    }, [operations]);

    function selectOperation(operation: ApiOperation) {
        const method = operation.method.toUpperCase();

        const operationPathParameters = (
            operation.parameters ?? []
        ).filter(
            (parameter) => parameter.in === "path"
        );

        const defaultPathParameter =
            operationPathParameters.find(
                (parameter) => parameter.name === "id"
            )?.name ??
            operationPathParameters[0]?.name ??
            "";

        setSavedId("");
        setAssertions([]);
        setSelected(operation);
        setParameters({});
        setBodyValues({});
        setUniqueFields({});
        setAutoCleanup(false);
        setCleanupPath("");
        setCleanupIdField("id");
        setCleanupPathMode("openapi");
        setPathIdParameter(defaultPathParameter);
        setPathIdsInput("");
        setPathIdMode(
            method === "DELETE"
                ? "distributed"
                : "same"
        );
        setResult(null);
        resetLive();
        setError("");
        setCopied(false);
    }

    const [savedTests, setSavedTests] = useState(readSingleTests);
    const [savedId, setSavedId] = useState("");
    const [savedName, setSavedName] = useState("");
    const [saveMessage, setSaveMessage] = useState("");
    const [pendingTest, setPendingTest] = useState<SavedSingleTest | null>(null);
    const [pendingAuth, setPendingAuth] = useState<SavedSingleTest | null>(null);
    function saveTest() {
        if (!selected || !selectedService || !project || !savedName.trim() || running || remoteRunning) return;
        try {
            const prefix = selectedService.gatewayPrefix ?? "";
            const path = prefix ? selected.path.slice(prefix.length) : selected.path;
            const item: SavedSingleTest = { id: savedId || crypto.randomUUID(), name: savedName.trim(), projectId:project.id, serviceId:selectedService.id, method:selected.method, path, targetMode:project.gatewayUrl ? targetMode : "direct", profileId, vus:Number(vus), duration, loadMode, arrivalStartRate:arrivalStartRate.trim()?Number(arrivalStartRate):NaN,arrivalRate:Number(arrivalRate), maxVus:Number(arrivalMaxVus), rampUpDuration, holdDuration, rampDownDuration, sleepSeconds:loadMode==="arrival"||loadMode==="ramping-arrival"?0:sleepSeconds, thresholdEnabled, thresholdActive, thresholdP95, thresholdAvg, thresholdP99, thresholdFailureRate, thresholdRps, thresholdTps, thresholdDropped, uniqueFields:Object.keys(uniqueFields).filter(k=>uniqueFields[k]) };
            const next = [...savedTests.filter(x=>x.id!==item.id),item];
            writeSingleTests(next); setSavedTests(next); setSavedId(item.id); setSaveMessage("저장했습니다. 직접 입력한 요청값, 응답 검증 조건과 자동 정리 설정은 저장하지 않습니다.");
        } catch(e) { setSaveMessage(e instanceof Error ? e.message : String(e)); }
    }
    function loadTest(item: SavedSingleTest) {
        setAssertions([]);
        if (running || remoteRunning || catalogBusy || !ready) return;
        const p = projects.find(p=>p.id===item.projectId);
        const service = p?.services.find(s=>s.id===item.serviceId);
        if (!p || !service || !service.operations.some(o=>o.method===item.method && o.path===item.path) || (item.targetMode==="gateway" && !p.gatewayUrl)) { setSaveMessage("현재 프로젝트 명세에서 저장된 API 또는 Gateway를 찾을 수 없습니다."); return; }
        if (selected && !window.confirm("현재 테스트 설정을 교체할까요?")) return;
        setProjectId(item.projectId); setServiceId(item.serviceId); setTargetMode(item.targetMode); setPendingTest(item);
    }
    useEffect(()=>{
        if (!pendingTest || projectId!==pendingTest.projectId || serviceId!==pendingTest.serviceId || targetMode!==pendingTest.targetMode) return;
        const item=pendingTest;
        const operation=operations.find(o=>{const service=targets.get(o); return service?.id===item.serviceId && o.method===item.method && o.path===(service.gatewayPrefix??"")+item.path;});
        if (!operation) {setSaveMessage("API 명세가 변경되었습니다."); setPendingTest(null); return;}
        selectOperation(operation);
        setUniqueFields(Object.fromEntries((operation.requestBodyFields??[]).filter(f=>item.uniqueFields.includes(f.name)).map(f=>[f.name,true])));
        setArrivalStartRate(String(item.arrivalStartRate ?? 10)); setArrivalRate(String(item.arrivalRate ?? 100)); setArrivalMaxVus(String(item.maxVus ?? 200)); setVus(item.vus); setDuration(item.duration); setLoadMode(item.loadMode); setRampUpDuration(item.rampUpDuration); setHoldDuration(item.holdDuration); setRampDownDuration(item.rampDownDuration); setSleepSeconds(item.sleepSeconds);
        const restored = restoreThresholds(item);
        setThresholdEnabled(restored.thresholdEnabled);
        setThresholdActive(restored.thresholdActive);
        setThresholdP95(restored.thresholdP95);
        setThresholdAvg(restored.thresholdAvg);
        setThresholdP99(restored.thresholdP99);
        setThresholdFailureRate(restored.thresholdFailureRate);
        setThresholdRps(restored.thresholdRps);
        setThresholdTps(restored.thresholdTps);
        setThresholdDropped(restored.thresholdDropped);

        setSavedId(item.id); setSavedName(item.name); setPendingTest(null); setPendingAuth(item);
        setSaveMessage("불러왔습니다. 요청값과 인증 정보를 확인하세요. 자동 정리는 해제되었습니다.");
    },[pendingTest,projectId,serviceId,targetMode,operations,targets]);
    useEffect(()=>{
        if (!pendingAuth || !selected || !baseUrl || projectId!==pendingAuth.projectId || selectedService?.id!==pendingAuth.serviceId || selected.method!==pendingAuth.method || selected.path!==(selectedService.gatewayPrefix??"")+pendingAuth.path) return;
        const profile=project?.authProfiles?.find(p=>p.id===pendingAuth.profileId);
        updateAuth(profile ? profileSettings(profile) : {...emptySettings,authMode:"none"},profile?.id??"");
        if (pendingAuth.profileId && !profile) setSaveMessage("저장된 인증 프로필이 삭제되었습니다. 인증을 다시 선택하세요.");
        setPendingAuth(null);
    },[pendingAuth,selected,baseUrl,projectId,selectedService,project,updateAuth]);
  const collectionLoaded = useRef(false);
  useEffect(()=>{if(collectionItem && !collectionLoaded.current && ready && !catalogBusy && !running && !remoteRunning){collectionLoaded.current=true;loadTest(collectionItem);}},[collectionItem,ready,catalogBusy,running,remoteRunning]);
    function deleteTest() {
        if (!savedId || running || remoteRunning || !window.confirm("저장된 테스트를 삭제할까요?")) return;
        try {const next=savedTests.filter(x=>x.id!==savedId); writeSingleTests(next); setSavedTests(next); setSavedId(""); setSaveMessage("삭제했습니다.");} catch(e){setSaveMessage(String(e));}
    }

    function updateBodyValue(name: string, value: string) {
        setBodyValues((prev) => ({
            ...prev,
            [name]: value,
        }));

        setCopied(false);
    }

    function updateUniqueField(name: string, checked: boolean) {
        setUniqueFields((prev) => ({
            ...prev,
            [name]: checked,
        }));

        setCopied(false);
    }

    const requestBodyPreview = (() => {
        if (!selected?.requestBody) {
            return null;
        }

        try {
            const body = buildRequestBody(
                requestBodyFields.map((field) => ({
                    ...field,
                    required: false,
                })),
                bodyValues
            );

            for (const field of requestBodyFields) {
                if (
                    uniqueFields[field.name] &&
                    ["string", "integer", "number"].includes(field.type) &&
                    !field.enum?.length &&
                    body[field.name] !== undefined
                ) {
                    if (field.type === "string") {
                        body[field.name] = `${body[field.name]}_runId_GLOBAL_ITER`;
                    } else {
                        body[field.name] = `${body[field.name]} + GLOBAL_ITER`;
                    }
                }
            }

            return {
                data: body,
                error: null,
            };
        } catch (e) {
            return {
                data: null,
                error: errorMessage(e),
            };
        }
    })();

    const filteredOperations = operations.filter(
        (operation) => {
            const keyword = searchKeyword
                .trim()
                .toLowerCase();

            const matchesMethod =
                selectedMethod === "ALL" ||
                operation.method.toUpperCase() ===
                selectedMethod;

            const matchesKeyword =
                !keyword ||
                [
                    operation.method,
                    operation.path,
                    operation.summary,
                    targets.get(operation)?.name,
                    ...(operation.tags ?? []),
                ].some((value) =>
                    String(value ?? "")
                        .toLowerCase()
                        .includes(keyword)
                );

            return matchesMethod && matchesKeyword;
        }
    );

    const groupedOperations = filteredOperations.reduce<
        Record<string, ApiOperation[]>
    >((groups, operation) => {
        const tag = [targets.get(operation)?.name, operation.tags?.[0] || "기타"].filter(Boolean).join(" / ");

        if (!groups[tag]) {
            groups[tag] = [];
        }

        groups[tag].push(operation);

        return groups;
    }, Object.create(null) as Record<string, ApiOperation[]>);


    async function copyRequestBody() {
        if (
            !requestBodyPreview ||
            requestBodyPreview.error
        ) {
            return;
        }

        try {
            await navigator.clipboard.writeText(
                JSON.stringify(
                    requestBodyPreview.data,
                    null,
                    2
                )
            );

            setCopied(true);
        } catch {
            setError("JSON 복사에 실패했습니다.");
        }
    }

    async function runTest() {
        if (!selected || !operations.includes(selected) || submission.current || activeTest.blocked || running || remoteRunning || catalogBusy || !ready) {
            return;
        }

        const currentMethod =
            selected.method.toUpperCase();

        const isDistributed =
            DISTRIBUTION_METHODS.includes(currentMethod) &&
            pathIdMode === "distributed";

        const ids = parsePathIds(pathIdsInput);

        // DELETE는 반드시 ID 분배 방식으로 실행
        if (
            currentMethod === "DELETE" &&
            !isDistributed
        ) {
            setError(
                "DELETE 테스트는 ID 분배 모드로 실행해야 합니다."
            );
            return;
        }

        if (isDistributed) {
            if (!pathIdParameter) {
                setError(
                    "분배할 Path Parameter를 선택해주세요."
                );
                return;
            }

            if (
                !pathParameters.some(
                    (parameter) =>
                        parameter.name === pathIdParameter
                )
            ) {
                setError(
                    "선택한 Path Parameter가 올바르지 않습니다."
                );
                return;
            }

            if (ids.length === 0) {
                setError(
                    "대상 ID를 하나 이상 입력해주세요."
                );
                return;
            }

            if (
                currentMethod === "DELETE" &&
                new Set(ids).size !== ids.length
            ) {
                setError(
                    "삭제 대상 ID 목록에 중복된 값이 있습니다."
                );
                return;
            }

            if (
                ids.some(
                    (id) =>
                        id === "." ||
                        id === ".." ||
                        id.includes("/") ||
                        id.includes("\\") ||
                        id.includes("?") ||
                        id.includes("#")
                )
            ) {
                setError(
                    "ID에 경로 구분자나 URL 제어 문자를 사용할 수 없습니다."
                );
                return;
            }
        }

        let resolvedPath = selected.path;
        const queryParams: Record<string, InputValue> = {};

        for (const parameter of selected.parameters ?? []) {
            if (
                parameter.in !== "path" &&
                parameter.in !== "query"
            ) {
                continue;
            }

            // 분배 대상 Path Parameter는
            // k6에서 요청마다 치환하도록 유지
            if (
                isDistributed &&
                parameter.in === "path" &&
                parameter.name === pathIdParameter
            ) {
                continue;
            }

            const input =
                parameters[
                    `${parameter.in}:${parameter.name}`
                    ];

            const defaultValue =
                parameter.schema?.default;

            const value: InputValue | null | undefined =
                input === undefined || input === ""
                    ? defaultValue
                    : input;

            const missing =
                value === undefined ||
                value === null ||
                String(value).trim() === "";

            if (
                missing &&
                (
                    parameter.required ||
                    parameter.in === "path"
                )
            ) {
                setError(
                    `필수 파라미터를 입력해주세요: ${parameter.name}`
                );
                return;
            }

            if (missing || value === undefined || value === null) {
                continue;
            }

            if (parameter.in === "path") {
                resolvedPath = resolvedPath.replace(
                    `{${parameter.name}}`,
                    encodeURIComponent(String(value))
                );
            } else {
                queryParams[parameter.name] = value;
            }
        }

        // 분배 대상 파라미터만 예외 처리
        const unresolvedPath = isDistributed
            ? resolvedPath.replace(
                `{${pathIdParameter}}`,
                ""
            )
            : resolvedPath;

        if (
            /\{[^}]*\}/.test(unresolvedPath)
        ) {
            setError(
                "치환되지 않은 Path Parameter가 있습니다."
            );
            return;
        }

        let parsedBody: Record<string, JsonValue> | null = null;

        if (selected.requestBody) {
            if (requestBodyFields.length === 0) {
                setError(
                    "Request Body 필드 정보를 가져오지 못했습니다. OpenAPI 스키마를 확인해주세요."
                );
                return;
            }

            try {
                parsedBody = buildRequestBody(
                    requestBodyFields,
                    bodyValues
                );
            } catch (e) {
                setError(errorMessage(e));
                return;
            }
        }

        if (currentMethod === "POST" && autoCleanup) {
            const trimmedPath = cleanupPath.trim();
            const trimmedIdField = cleanupIdField.trim();

            if (!trimmedPath.startsWith("/") || trimmedPath.startsWith("//") ||
                !trimmedPath.includes("{id}") ||
                trimmedPath.split("{id}").length !== 2 ||
                trimmedPath.includes("?") || trimmedPath.includes("#") ||
                trimmedPath.includes("\\") ||
                trimmedPath.split("/").includes("..")) {
                setError("DELETE API 경로는 /로 시작하고 {id}를 정확히 한 번 포함해야 합니다. 예: /api/animals/{id}");
                return;
            }

            if (!/^[a-zA-Z_$][\w$]*(\.[a-zA-Z_$][\w$]*)*$/.test(trimmedIdField)) {
                setError("POST 응답 ID 경로를 확인해주세요. 예: id 또는 data.id");
                return;
            }
        }

        const numericSleepSeconds = Number(sleepSeconds);

        if (!Number.isFinite(numericSleepSeconds) || numericSleepSeconds < 0 || numericSleepSeconds > 10) {
            setError("Sleep은 0~10초 사이로 설정해주세요.");
            return;
        }

        const numericVus = Number(vus);

        if (
            !Number.isInteger(numericVus) ||
            numericVus < 1 ||
            numericVus > 1501
        ) {
            setError(
                "가상 사용자 수는 1~1501 사이의 정수여야 합니다."
            );
            return;
        }

        if (currentMethod !== "DELETE" && loadMode === "ramping-arrival" && (arrivalStartRate.trim() === "" || !Number.isInteger(Number(arrivalStartRate)) || Number(arrivalStartRate)<0 || Number(arrivalStartRate)>Number(arrivalRate))) { setError("시작 유입률은 0 이상 목표 유입률 이하의 정수여야 합니다."); return; }
        if (currentMethod !== "DELETE" && (loadMode === "arrival" || loadMode === "ramping-arrival") && (!Number.isInteger(Number(arrivalRate)) || Number(arrivalRate)<1 || Number(arrivalRate)>10000 || !Number.isInteger(Number(arrivalMaxVus)) || Number(arrivalMaxVus)<numericVus || Number(arrivalMaxVus)>1501)) { setError("목표 반복 횟수와 최대 VU를 확인해주세요."); return; }
        const criteria = [
            ["avg", thresholdAvg, 600000], ["p99", thresholdP99, 600000], ["p95", thresholdP95, 600000],
            ["failure", thresholdFailureRate, 100], ["rps", thresholdRps, 1000000], ["tps", thresholdTps, 1000000], ["dropped", thresholdDropped, 1000000000]
        ] as const;
        if (thresholdEnabled && (!Object.values(thresholdActive).some(Boolean) || criteria.some(([key,value,max]) => thresholdActive[key] && (String(value).trim() === "" || !Number.isFinite(Number(value)) || (key === "failure" || key === "dropped" ? Number(value)<0 : Number(value)<=0) || Number(value)>max || (key === "dropped" && !Number.isInteger(Number(value))))))) {
            setError("활성화된 성능 기준을 하나 이상 선택하고 올바른 기준 값을 입력해주세요 (실패율과 미실행 횟수는 0 허용).");
            return;
        }

        let target: URL;
        try { target = new URL(baseUrl); } catch { setError("Base URL이 올바르지 않습니다."); return; }
        if (!["localhost", "127.0.0.1", "[::1]"].includes(target.hostname) && !window.confirm(`테스트 권한이 있는 서버인지 확인해주세요.\n대상: ${target.origin}\n실제 부하 및 데이터 변경이 발생할 수 있습니다. 실행하시겠습니까?`)) return;
        if (!confirmProduction(environment)) return;
        submission.current = true;
        setRunning(true);
        setError("");
        setResult(null);
        resetLive();

        try {
            const response = await fetch(
                `${RUNNER_URL}/api/tests`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({
                        projectId: project?.id,
                        baseUrl,
                        method: currentMethod,
                        path: resolvedPath,
                        vus: numericVus,
                        duration: currentMethod === "DELETE" ? "30s" : duration,
                        loadMode: currentMethod === "DELETE" ? "constant" : loadMode,
                        ...(currentMethod !== "DELETE" && (loadMode === "arrival" || loadMode === "ramping-arrival") ? {arrivalStartRate:Number(arrivalStartRate),arrivalRate:Number(arrivalRate),maxVus:Number(arrivalMaxVus)} : {}),
                        rampUpDuration,
                        holdDuration,
                        rampDownDuration,
                        assertions: parseAssertions(assertions),
                        thresholds: { enabled: thresholdEnabled, ...(thresholdEnabled && thresholdActive.p95 ? {p95Ms:Number(thresholdP95)} : {}), ...(thresholdEnabled && thresholdActive.avg ? {avgMs:Number(thresholdAvg)} : {}), ...(thresholdEnabled && thresholdActive.p99 ? {p99Ms:Number(thresholdP99)} : {}), ...(thresholdEnabled && thresholdActive.failure ? {failureRatePercent:Number(thresholdFailureRate)} : {}), ...(thresholdEnabled && thresholdActive.rps ? {minRps:Number(thresholdRps)} : {}), ...(thresholdEnabled && thresholdActive.tps ? {minTps:Number(thresholdTps)} : {}), ...(thresholdEnabled && thresholdActive.dropped ? {maxDroppedIterations:Number(thresholdDropped)} : {}) },
                        sleepSeconds: currentMethod === "DELETE" || (loadMode === "arrival" || loadMode === "ramping-arrival") ? 0 : numericSleepSeconds,
                        query: queryParams,
                        requestBody: parsedBody,
                        uniqueFields: enabledUniqueFields,
                        autoCleanup: currentMethod === "POST" && autoCleanup,
                        cleanupPath: currentMethod === "POST" && autoCleanup
                            ? cleanupPath.trim() : "",
                        cleanupIdField: currentMethod === "POST" && autoCleanup
                            ? cleanupIdField.trim() : "",

                        // PUT / PATCH / DELETE
                        pathIdMode: isDistributed
                            ? "distributed"
                            : "same",
                        pathIdParameter:
                            pathIdParameter || "id",
                        pathIds: isDistributed
                            ? ids
                            : [],

                        ...buildRequestSettings(requestSettings, selectedService?.gatewayPrefix ? [selectedService.gatewayPrefix] : []),
                    }),
                }
            );

            const data = (await response.json()) as TestResult & ApiErrorResponse;

            if (!response.ok) {
                if (response.status === 409) void activeTest.refresh();
                throw new Error(
                    data.message ?? "테스트 실패"
                );
            }

            setResult(data);
            onCollectionResult?.(outcome(data));
            if (data.cancelled) setError("사용자 요청으로 테스트가 중단되었습니다. 자동 정리 결과를 확인하세요.");
        } catch (e) {
            setError(errorMessage(e));
        } finally {
            submission.current = false;
            setRunning(false);
            void activeTest.refresh();
        }
    }

    const metrics: TestMetrics = result?.metrics ?? {};

    return (
        <div className="app single-api-page">
            <PageHeader title="단일 API 테스트" description="단일 API 성능 테스트 용도 입니다." />

            <main className="container main">
                <EnvironmentSelector items={environments} id={environmentId} onChange={setEnvironmentId} disabled={running || remoteRunning || activeTest.blocked} />
                <section className="panel saved-single-tests">
                    <h2>저장된 단일 API 테스트</h2>
                    <div className="field"><label htmlFor="saved-single-select">테스트 불러오기</label><select id="saved-single-select" value={savedId} disabled={!ready || catalogBusy || running || remoteRunning || !!pendingTest || !!pendingAuth} onChange={e=>{const item=savedTests.find(x=>x.id===e.target.value); if(item) loadTest(item); else setSavedId("");}}><option value="">새 저장 항목</option>{savedTests.map(x=><option key={x.id} value={x.id}>{x.name} · {x.method} {x.path}</option>)}</select></div>
                    <div className="field"><label htmlFor="saved-single-name">테스트 이름</label><input id="saved-single-name" value={savedName} maxLength={120} disabled={running || remoteRunning} onChange={e=>setSavedName(e.target.value)} placeholder="예: 매장 목록 성능 테스트" /></div>
                    <div className="saved-single-actions"><button type="button" disabled={!selected || !savedName.trim() || running || remoteRunning || !!pendingTest || !!pendingAuth} onClick={saveTest}>{savedId?"변경사항 저장":"테스트 저장"}</button><button type="button" disabled={!savedId || running || remoteRunning} onClick={()=>setSavedId("")}>다른 이름으로 저장 준비</button><button type="button" disabled={!savedId || running || remoteRunning} onClick={deleteTest}>저장 항목 삭제</button></div>
                    <small className="muted">브라우저에 저장됩니다. 직접 입력한 요청값, 계정 정보 및 자동 정리 설정은 제외됩니다.</small>
                    {saveMessage && <p role="status">{saveMessage}</p>}
                </section>
                {/* 프로젝트 연결 */}
                <section className="panel">
                    <h2>테스트 대상 선택</h2>
                    <div className="field">
                        <label>프로젝트 / 서비스</label>
                        <select aria-label="프로젝트 선택" value={projectId} disabled={catalogBusy || running || remoteRunning} onChange={e => { setProjectId(e.target.value); setServiceId(""); setTargetMode("direct"); setSelected(null); setSavedId(""); }}>
                            <option value="">프로젝트 선택</option>
                            {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                        </select>
                        {project && <select aria-label="서비스 선택" value={serviceId} disabled={catalogBusy || running || remoteRunning} onChange={e => { setServiceId(e.target.value); setSelected(null); setSavedId(""); }}>
                            <option value="">전체 서비스</option>
                            {project.services.map(s => <option key={s.id} value={s.id}>{s.name} · {s.baseUrl}</option>)}
                        </select>}
                        {project?.gatewayUrl && (
                            <select aria-label="호출 방식" value={targetMode} disabled={catalogBusy || running || remoteRunning} onChange={e => { setTargetMode(e.target.value as TargetMode); setSelected(null); setSavedId(""); }}>
                                <option value="direct">서비스 직접 호출</option>
                                <option value="gateway">API Gateway 경유</option>
                            </select>
                        )}
                        {catalogError && <p role="alert">{catalogError}</p>}
                    </div>
                    {project && <p className="muted">{project.name} · API {operations.length}개</p>}
                    {!catalogBusy && (!ready || !projects.some(p => p.services.some(s => s.operations.length))) && <p className="muted">등록된 API가 없습니다. <Link to="/projects">프로젝트 관리</Link>에서 명세를 등록하세요.</p>}
                </section>

                <div className="single-api-workspace">
                    {/* API 목록 */}
                    <section className="panel" hidden={selected !== null}>
                        <h2>
                            API 목록 (
                            {filteredOperations.length}/
                            {operations.length})
                        </h2>

                        <div className="field">
                            <div className="method-filters">
                                {HTTP_METHODS.map((method) => (
                                    <button
                                        key={method}
                                        type="button"
                                        className={
                                            `method-filter ${method.toLowerCase()} ` +
                                            (
                                                selectedMethod === method
                                                    ? "active"
                                                    : ""
                                            )
                                        }
                                        onClick={() =>
                                            setSelectedMethod(method)
                                        }
                                    >
                                        {method === "ALL"
                                            ? "전체"
                                            : method}
                                    </button>
                                ))}
                            </div>

                            <input
                                type="search"
                                value={searchKeyword}
                                onChange={(e) =>
                                    setSearchKeyword(e.target.value)
                                }
                                placeholder="Method, API 경로, 설명 검색..."
                                aria-label="API 검색"
                            />
                        </div>

                        <div className="api-list">
                            {Object.entries(groupedOperations).map(([tag, groupOperations]) => (
                                <details
                                    key={tag}
                                    className="api-group"
                                >
                                    <summary className="api-group-header">
                <span className="api-group-title">
                    <span className="api-group-arrow">▶</span>
                    {tag}
                </span>

                                        <span className="api-group-count">
                    {groupOperations.length}
                </span>
                                    </summary>

                                    <div className="api-group-items">
                                        {groupOperations.map((operation) => (
                                            <button
                                                key={`${targets.get(operation)?.id ?? "direct"}-${operation.method}-${operation.path}`}
                                                type="button"
                                                className={
                                                    "api-item " +
                                                    (selected === operation ? "active" : "")
                                                }
                                                onClick={() => selectOperation(operation)}
                                                disabled={running || remoteRunning}
                                            >
                        <span
                            className={`method ${operation.method.toLowerCase()}`}
                        >
                            {operation.method}
                        </span>

                                                <span className="api-info">
                            <strong>{operation.path}</strong>

                            <small>
                                {targets.get(operation)?.baseUrl && `${targets.get(operation)?.baseUrl} · `}{operation.summary || "설명 없음"}
                            </small>
                        </span>
                                            </button>
                                        ))}
                                    </div>
                                </details>
                            ))}

                            {filteredOperations.length === 0 && (
                                <p className="muted">
                                    {operations.length === 0
                                        ? "프로젝트와 서비스를 선택하면 API 목록이 표시됩니다."
                                        : "검색 결과가 없습니다."}
                                </p>
                            )}
                        </div>
                    </section>

                    {/* 테스트 설정 */}
                    <section className="panel" hidden={!selected}>
                        <div className="test-settings-heading">
                            <h2>테스트 설정</h2>
                            <button type="button" className="back-to-api" disabled={running || remoteRunning} onClick={() => setSelected(null)}>← API 목록</button>
                        </div>

                        {!selected ? (
                            <p className="muted">
                                왼쪽에서 테스트할 API를 선택하세요.
                            </p>
                        ) : (
                            <>
                                <div className="selected-api">
                                    <span
                                        className={
                                            `method ${selected.method.toLowerCase()}`
                                        }
                                    >
                                        {selected.method}
                                    </span>

                                    <strong>
                                        {selected.path}
                                    </strong>
                                    {selectedService && <small>{selectedService.name}</small>}
                                </div>

                                <div className="test-config-grid">
                                    <div className="test-config-column">
                                        <h3>요청 설정</h3>
                                        <RequestHeadersEditor key={authApiKey ?? project?.id ?? "direct"} apiKey={authApiKey} projectId={project?.id} baseUrl={baseUrl} disabled={running || remoteRunning} targetOperations={[selected]} />
                                        <div className="field">
                                            <label>
                                                Base URL (프로젝트 관리에서 변경)
                                            </label>

                                            <input
                                                value={baseUrl}
                                                readOnly
                                                className="readonly-input"
                                            />
                                        </div>

                                        {/* Path / Query Parameter */}
                                        {(selected.parameters ?? [])
                                            .filter(
                                                (parameter) =>
                                                    parameter.in === "query" ||
                                                    parameter.in === "path"
                                            )
                                            .map((parameter) => {
                                                const isDistributedParameter =
                                                    distributed &&
                                                    parameter.in === "path" &&
                                                    parameter.name ===
                                                    pathIdParameter;

                                                return (
                                                    <div
                                                        className="field"
                                                        key={
                                                            `${parameter.in}:${parameter.name}`
                                                        }
                                                    >
                                                        <label>
                                                            {parameter.name} (
                                                            {parameter.in === "path"
                                                                ? "Path"
                                                                : "Query"}
                                                            )

                                                            {parameter.description && (
                                                                <small className="parameter-description">
                                                                    {" "}
                                                                    ({parameter.description})
                                                                </small>
                                                            )}

                                                            {(parameter.required ||
                                                                parameter.in === "path") && (
                                                                <span className="required-mark">
                                                            {" "}*
                                                        </span>
                                                            )}

                                                            <small className="parameter-type">
                                                                {" "}
                                                                {parameter.schema?.type ??
                                                                    "string"}
                                                            </small>
                                                        </label>

                                                        <input
                                                            type={
                                                                [
                                                                    "integer",
                                                                    "number",
                                                                ].includes(
                                                                    parameter.schema?.type ?? "string"
                                                                )
                                                                    ? "number"
                                                                    : "text"
                                                            }
                                                            step={
                                                                parameter.schema?.type ===
                                                                "integer"
                                                                    ? "1"
                                                                    : "any"
                                                            }
                                                            required={
                                                                !isDistributedParameter &&
                                                                (
                                                                    parameter.required === true ||
                                                                    parameter.in === "path"
                                                                )
                                                            }
                                                            disabled={
                                                                running ||
                                                                isDistributedParameter
                                                            }
                                                            value={
                                                                isDistributedParameter
                                                                    ? ""
                                                                    : (
                                                                        parameters[
                                                                            `${parameter.in}:${parameter.name}`
                                                                            ] ?? ""
                                                                    )
                                                            }
                                                            placeholder={
                                                                isDistributedParameter
                                                                    ? "아래 ID 목록에서 자동 분배"
                                                                    : parameter.schema?.default != null
                                                                        ? String(
                                                                            parameter.schema.default
                                                                        )
                                                                        : parameter.required ||
                                                                        parameter.in === "path"
                                                                            ? "필수값을 입력하세요"
                                                                            : "선택값"
                                                            }
                                                            onChange={(e) =>
                                                                setParameters((prev) => ({
                                                                    ...prev,
                                                                    [
                                                                        `${parameter.in}:${parameter.name}`
                                                                        ]: e.target.value,
                                                                }))
                                                            }
                                                        />
                                                    </div>
                                                );
                                            })}

                                        {/* PUT / PATCH / DELETE ID 분배 */}
                                        {supportsDistribution && (
                                            <div className="path-distribution">
                                                <h3>
                                                    Path ID 테스트 설정
                                                </h3>

                                                {pathParameters.length === 0 ? (
                                                    <p className="muted">
                                                        이 API에는 Path Parameter가 없습니다.
                                                        ID 분배 기능을 사용할 수 없습니다.
                                                    </p>
                                                ) : (
                                                    <>
                                                        {!isDelete && (
                                                            <div className="field">
                                                                <label>
                                                                    테스트 방식
                                                                </label>

                                                                <select
                                                                    value={pathIdMode}
                                                                    onChange={(e) =>
                                                                        setPathIdMode(
                                                                            e.target.value as "same" | "distributed"
                                                                        )
                                                                    }
                                                                    disabled={running}
                                                                >
                                                                    <option value="same">
                                                                        동일 ID 반복
                                                                    </option>

                                                                    <option value="distributed">
                                                                        여러 ID 순환
                                                                    </option>
                                                                </select>
                                                            </div>
                                                        )}

                                                        {isDelete && (
                                                            <p className="muted">
                                                                DELETE는 각 ID를 한 번씩
                                                                삭제하는 방식으로 실행됩니다.
                                                            </p>
                                                        )}

                                                        {distributed && (
                                                            <>
                                                                <div className="field">
                                                                    <label>
                                                                        분배할 Path Parameter
                                                                    </label>

                                                                    <select
                                                                        value={pathIdParameter}
                                                                        onChange={(e) =>
                                                                            setPathIdParameter(
                                                                                e.target.value
                                                                            )
                                                                        }
                                                                        disabled={running}
                                                                    >
                                                                        {pathParameters.map(
                                                                            (parameter) => (
                                                                                <option
                                                                                    key={parameter.name}
                                                                                    value={parameter.name}
                                                                                >
                                                                                    {parameter.name}
                                                                                </option>
                                                                            )
                                                                        )}
                                                                    </select>
                                                                </div>

                                                                <div className="field">
                                                                    <label>
                                                                        {isDelete
                                                                            ? "삭제 대상 ID 목록"
                                                                            : "수정 대상 ID 목록"}
                                                                    </label>

                                                                    <textarea
                                                                        rows={4}
                                                                        value={pathIdsInput}
                                                                        onChange={(e) =>
                                                                            setPathIdsInput(
                                                                                e.target.value
                                                                            )
                                                                        }
                                                                        placeholder={
                                                                            "101,102,103,104,105"
                                                                        }
                                                                        disabled={running}
                                                                    />

                                                                    <small className="muted">
                                                                        쉼표 또는 줄바꿈으로
                                                                        구분해서 입력하세요.
                                                                    </small>
                                                                </div>

                                                                <div className="path-distribution-summary">
                                                                    <strong>
                                                                        대상 ID: {pathIds.length}개
                                                                    </strong>

                                                                    <p>
                                                                        {isDelete
                                                                            ? `총 ${pathIds.length}회 삭제 요청을 실행합니다. 각 ID는 한 번만 사용됩니다.`
                                                                            : "요청마다 ID 목록을 순환하여 사용합니다."}
                                                                    </p>
                                                                </div>

                                                                {isDelete &&
                                                                    pathIds.length > 0 &&
                                                                    new Set(pathIds).size !==
                                                                    pathIds.length && (
                                                                        <p className="request-preview-error">
                                                                            중복된 ID가 있습니다.
                                                                            DELETE는 중복 ID를
                                                                            사용할 수 없습니다.
                                                                        </p>
                                                                    )}
                                                            </>
                                                        )}
                                                    </>
                                                )}
                                            </div>
                                        )}

                                        {/* Request Body */}
                                        {Boolean(selected.requestBody) && (
                                            <div className="request-body-fields">
                                                <h3>테스트 대상 API 요청 Body (JSON)</h3>
                                                <p className="muted">실제 부하 테스트에서 반복 전송되는 데이터입니다.</p>

                                                <RequestBodyEditor
                                                    fields={requestBodyFields}
                                                    values={bodyValues}
                                                    onChange={updateBodyValue}
                                                    uniqueFields={uniqueFields}
                                                    onUniqueChange={updateUniqueField}
                                                    disabled={running}
                                                />

                                                {/* JSON 미리보기 */}
                                                {requestBodyFields.length > 0 && (
                                                    <div className="request-preview">
                                                        <div className="request-preview-header">
                                                            <h3>
                                                                테스트 요청 데이터 미리보기
                                                            </h3>

                                                            <button
                                                                type="button"
                                                                className="preview-copy-button"
                                                                onClick={copyRequestBody}
                                                                disabled={
                                                                    requestBodyPreview?.error != null
                                                                }
                                                            >
                                                                {copied
                                                                    ? "복사 완료"
                                                                    : "JSON 복사"}
                                                            </button>
                                                        </div>

                                                        {requestBodyPreview?.error ? (
                                                            <p className="request-preview-error">
                                                                {requestBodyPreview.error}
                                                            </p>
                                                        ) : (
                                                            <pre className="request-preview-code">
                                                        <code>
                                                            {JSON.stringify(
                                                                requestBodyPreview?.data ?? {},
                                                                null,
                                                                2
                                                            )}
                                                        </code>
                                                    </pre>
                                                        )}

                                                        {hasUniqueFields && (
                                                            <p className="request-preview-help">
                                                                고유값이 설정된 필드는
                                                                테스트 실행 시 runId,
                                                                VU 번호, 반복 횟수에
                                                                따라 변경됩니다.
                                                                현재 표시된 값은 예시입니다.
                                                            </p>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        )}

                                    </div>
                                    <div className="test-config-column">
                                        <h3>부하 설정</h3>
                                        {selectedHttpMethod === "POST" && (
                                            <div className="field">
                                                <label className="unique-field-option">
                                                    <input
                                                        type="checkbox"
                                                        checked={autoCleanup}
                                                        onChange={(e) =>
                                                            setAutoCleanup(e.target.checked)
                                                        }
                                                        disabled={running}
                                                    />
                                                    테스트 종료 후 생성 데이터 자동 삭제
                                                </label>

                                                {autoCleanup && (
                                                    <div className="path-distribution">
                                                        <h3>생성 데이터 자동 삭제 설정</h3>

                                                        <div className="field">
                                                            <label>DELETE API 선택 방식</label>
                                                            <select
                                                                value={cleanupPathMode}
                                                                onChange={(e) => {
                                                                    setCleanupPathMode(e.target.value as "openapi" | "manual");
                                                                    setCleanupPath("");
                                                                }}
                                                                disabled={running}
                                                            >
                                                                <option value="openapi">OpenAPI에서 선택</option>
                                                                <option value="manual">경로 직접 입력</option>
                                                            </select>
                                                        </div>

                                                        {cleanupPathMode === "openapi" ? (
                                                            <div className="field">
                                                                <label>DELETE API</label>
                                                                <select
                                                                    value={cleanupPath}
                                                                    onChange={(e) => setCleanupPath(e.target.value)}
                                                                    disabled={running}
                                                                >
                                                                    <option value="">삭제할 API를 선택하세요</option>
                                                                    {deleteOperations.map((operation) => (
                                                                        <option
                                                                            key={operation.path}
                                                                            value={operation.path}
                                                                        >
                                                                            {operation.path} {operation.summary ? `- ${operation.summary}` : ""}
                                                                        </option>
                                                                    ))}
                                                                </select>
                                                                {deleteOperations.length === 0 && (
                                                                    <p className="muted">
                                                                        OpenAPI에 DELETE API가 없습니다. 직접 입력을 선택하세요.
                                                                    </p>
                                                                )}
                                                                {selectedCleanupOperation &&
                                                                    !selectedCleanupOperation.path.includes("{id}") && (
                                                                        <p className="request-preview-error">
                                                                            선택한 DELETE API는 {'{id}'} 경로 변수가 없습니다.
                                                                            직접 입력하거나 다른 API를 선택하세요.
                                                                        </p>
                                                                    )}
                                                            </div>
                                                        ) : (
                                                            <div className="field">
                                                                <label>DELETE API 경로</label>
                                                                <input
                                                                    value={cleanupPath}
                                                                    onChange={(e) => setCleanupPath(e.target.value)}
                                                                    placeholder="/api/animals/{id}"
                                                                    disabled={running}
                                                                />
                                                            </div>
                                                        )}

                                                        <div className="field">
                                                            <label>POST 응답 ID 경로</label>
                                                            <input
                                                                value={cleanupIdField}
                                                                onChange={(e) => setCleanupIdField(e.target.value)}
                                                                placeholder="id 또는 data.id"
                                                                disabled={running}
                                                            />
                                                        </div>

                                                        <p className="muted">
                                                            POST 응답에서 생성된 ID를 수집하고, 테스트가 끝나면
                                                            선택한 DELETE API로 삭제합니다. DELETE 경로에는
                                                            {' {id} '}를 정확히 한 번 포함해야 합니다.
                                                        </p>
                                                        <p className="muted">
                                                            예: 응답이 {'{ "data": { "id": 101 } }'}이면
                                                            ID 경로는 data.id입니다. 생성 ID를 반환하지 않는
                                                            API는 이 방식으로 자동 삭제할 수 없습니다.
                                                        </p>
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                        <LoadSettings vus={vus} duration={duration} sleepSeconds={sleepSeconds}
                                            onVusChange={setVus} onDurationChange={setDuration} onSleepChange={setSleepSeconds}
                                            disabled={running || remoteRunning} maxVus={1501} deleteMode={isDelete}
                                            arrival={{startRate:arrivalStartRate,onStartRate:setArrivalStartRate,rate:arrivalRate,maxVus:arrivalMaxVus,onRate:setArrivalRate,onMax:setArrivalMaxVus}}
                                            ramping={{mode:loadMode, rampUpDuration, holdDuration, rampDownDuration, durationSeconds,
                                                onModeChange:mode=>{setLoadMode(mode); const choices = mode === "soak" ? SOAK_DURATIONS : LOAD_DURATIONS; if (!choices.some(o=>o.value===duration)) setDuration(choices[0].value);}, onRampUpChange:setRampUpDuration, onHoldChange:setHoldDuration, onRampDownChange:setRampDownDuration}} />

                                        <AssertionSettings rules={assertions} onChange={setAssertions} disabled={running || remoteRunning} />
                                        <ThresholdSettings
                                            enabled={thresholdEnabled}
                                            active={thresholdActive}
                                            onActiveChange={(key, active) => setThresholdActive(old => ({...old,[key]:active}))}
                                            avg={thresholdAvg}
                                            p99={thresholdP99}
                                            onAvgChange={setThresholdAvg}
                                            onP99Change={setThresholdP99}
                                            p95={thresholdP95}
                                            failureRate={thresholdFailureRate}
                                            rps={thresholdRps}
                                            tps={thresholdTps}
                                            dropped={thresholdDropped}
                                            onDroppedChange={setThresholdDropped}
                                            disabled={running || remoteRunning}
                                            onEnabledChange={setThresholdEnabled}
                                            onP95Change={setThresholdP95}
                                            onFailureRateChange={setThresholdFailureRate}
                                            onRpsChange={setThresholdRps}
                                            onTpsChange={setThresholdTps}
                                        />

                                    </div>
                                </div>
                                <button
                                    className="run-button"
                                    disabled={running || activeTest.blocked}
                                    onClick={runTest}
                                >
                                    {running ? "인증 검증 / k6 테스트 실행 중..." : remoteRunning ? "다른 테스트 실행 중" : !activeTest.available ? "서버 실행 상태 확인 중" : "k6 테스트 실행"}
                                </button>
                                {(running || remoteRunning) && (
                                    <>
                                        <div
                                            role="status"
                                            className={`k6-run-status ${
                                                cancelling
                                                    ? "is-cancelling"
                                                    : runPhase === "cleaning"
                                                        ? "is-cleaning"
                                                        : "is-running"
                                            }`}
                                        >
                                            {cancelling
                                                ? "테스트 중단 요청 중..."
                                                : runPhase === "cleaning"
                                                    ? "테스트 데이터 정리 중..."
                                                    : "k6 성능 테스트 실행 중"}
                                        </div>

                                        <button
                                            type="button"
                                            className="run-button cancel-button"
                                            disabled={cancelling || runPhase === "cleaning" || !activeTest.available || !remoteRunning || (activeTest.status?.running && activeTest.status.kind === "scenario")}
                                            onClick={cancelTest}
                                        >
                                            {runPhase === "cleaning"
                                                ? "테스트 데이터 정리 중..."
                                                : cancelling
                                                    ? "중단 요청 중..."
                                                    : "테스트 중단"}
                                        </button>
                                    </>
                                )}
                            </>
                        )}
                    </section>
                </div>

                {/* 실행 중 실시간 성능 모니터링 */}
                {(running || remoteRunning || live || liveHistory.length > 0) && (
                    <section className="panel live-monitor" aria-label="실시간 성능 모니터링">
                        <div className="live-monitor-heading">
                            <h2>실시간 성능 모니터링</h2>
                            <span className="live-indicator">{monitorStatus}</span>
                        </div>
                        <div className="live-monitor-grid">
                            <div className="live-stat"><span>현재 TPS (최근 5초)</span><strong>{live?.tps?.toFixed(2) ?? "—"}</strong></div>
                            <div className="live-stat"><span>성공 TPS</span><strong>{live?.successfulTps?.toFixed(2) ?? "—"}</strong></div>
                            <div className="live-stat"><span>현재 RPS (최근 5초)</span><strong>{live?.metricsAvailable ? live.rps.toFixed(2) : "—"}</strong></div>
                            <div className="live-stat"><span>평균 응답 시간</span><strong>{live?.metricsAvailable ? `${live.avgResponseTime.toFixed(2)} ms` : "—"}</strong></div>
                            <div className="live-stat"><span>오류율</span><strong>{live?.metricsAvailable ? `${live.failureRate.toFixed(2)}%` : "—"}</strong></div>
                            <div className="live-stat"><span>활성 VU (관측)</span><strong>{typeof live?.activeVus === "number" ? live.activeVus : "—"}</strong></div>
                            <div className="live-stat"><span>목표 VU (설정)</span><strong>{typeof live?.targetVus === "number" ? live.targetVus.toFixed(1) : "—"}</strong></div>
                            <div className="live-stat"><span>Dropped Iterations (누적)</span><strong style={{color: (live?.droppedIterations ?? 0) > 0 ? "#dc2626" : undefined}}>{live?.droppedIterations ?? "—"}</strong></div>
                            <div className="live-stat"><span>완료 Iterations (누적)</span><strong>{live?.iterations ?? "—"}</strong></div>
                            {typeof live?.targetArrivalRate === "number" && <><div className="live-stat"><span>목표 유입률 (iteration/s)</span><strong>{live.targetArrivalRate.toFixed(1)}</strong></div><div className="live-stat"><span>최대 VU (설정)</span><strong>{live.maxVus ?? "—"}</strong></div></>}
                            <div className="live-stat"><span>진행 시간</span><strong>{live ? `${live.elapsedSeconds.toFixed(1)}초` : "—"}</strong></div>
                        </div>
                        <div className="live-charts-grid">
                            <div className="live-chart-panel">
                                <div className="live-chart-topline">
                                    <div>
                                        <span className="live-chart-overline">TRAFFIC OVERVIEW</span>
                                        <h3>Requests per second <span>RPS</span></h3>
                                    </div>
                                    <span className="live-chart-period">
                      테스트 시간 {durationSeconds}초 · 1초 간격
                    </span>
                                </div>
                                <div className="live-chart-container" role="img" aria-label="시간에 따른 실시간 RPS 그래프">
                                    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                                        <AreaChart
                                            data={liveHistory.map(point => ({time: point.time, rps: point.rps}))}
                                            margin={{ top: 12, right: 18, bottom: 8, left: -8 }}
                                        >
                                            <defs>
                                                <linearGradient id="k6RpsFill" x1="0" y1="0" x2="0" y2="1">
                                                    <stop offset="0%" stopColor="#2563eb" stopOpacity={0.25} />
                                                    <stop offset="95%" stopColor="#2563eb" stopOpacity={0.015} />
                                                </linearGradient>
                                            </defs>
                                            <CartesianGrid stroke="#e8eef6" strokeDasharray="4 5" vertical={false} />
                                            <XAxis
                                                dataKey="time"
                                                type="number"
                                                domain={[0, Math.max(durationSeconds, Math.ceil(live?.elapsedSeconds ?? 0))]}
                                                ticks={Array.from(
                                                    { length: 6 },
                                                    (_, i) => Math.round(Math.max(durationSeconds, Math.ceil(live?.elapsedSeconds ?? 0)) / 5 * i)
                                                )}
                                                allowDataOverflow
                                                tickFormatter={(value: number) => `${value}초`}
                                                tick={{ fontSize: 11, fill: "#94a3b8" }}
                                                axisLine={false}
                                                tickLine={false}
                                                allowDecimals={false}
                                            />
                                            <YAxis
                                                tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false}
                                                width={48} domain={[0, (max: number) => Math.max(10, Math.ceil(max * 1.2))]}
                                                allowDecimals={false}
                                            />
                                            <Tooltip
                                                contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', boxShadow: '0 10px 30px rgba(15,23,42,.1)', fontSize: 12 }}
                                                labelFormatter={(value) => `경과 ${value}초`}
                                                formatter={(value) => [`${Number(value).toFixed(2)} req/s`, 'RPS']}
                                            />
                                            <Area type="monotone" dataKey="rps" name="RPS" stroke="#2563eb"
                                                  strokeWidth={3} fill="url(#k6RpsFill)" connectNulls={false}
                                                  dot={false} activeDot={{ r: 5, strokeWidth: 3, stroke: '#fff' }}
                                                  isAnimationActive={false} />
                                        </AreaChart>
                                    </ResponsiveContainer>
                                </div>
                                <div className="live-chart-footer">
                                    <span><i className="live-chart-legend-dot" /> 실시간 RPS</span>
                                    <span>테스트 진행 {live ? `${live.elapsedSeconds.toFixed(1)}초` : '대기 중'}</span>
                                </div>
                            </div>
                            <LiveHttpChart history={liveHistory} />
                            <LiveTpsChart history={liveHistory} durationSeconds={durationSeconds} elapsedSeconds={live?.elapsedSeconds ?? 0} />
                            <LiveVuChart history={liveHistory} durationSeconds={durationSeconds} elapsedSeconds={live?.elapsedSeconds ?? 0} />
                            <LiveTrendChart
                                title="평균 응답 시간 추이"
                                subtitle="RESPONSE TIME"
                                unit="ms"
                                color="#0d9488"
                                dataKey="avgResponseTime"
                                history={liveHistory}
                                durationSeconds={durationSeconds}
                                elapsedSeconds={live?.elapsedSeconds ?? 0}
                            />
                            <LiveTrendChart
                                title="P95 응답 시간 추이"
                                subtitle="95TH PERCENTILE"
                                unit="ms"
                                color="#7c3aed"
                                dataKey="p95ResponseTime"
                                history={liveHistory}
                                durationSeconds={durationSeconds}
                                elapsedSeconds={live?.elapsedSeconds ?? 0}
                            />
                            <LiveTrendChart title="P99 응답 시간 추이" subtitle="99TH PERCENTILE" unit="ms" color="#9333ea" dataKey="p99ResponseTime" history={liveHistory} durationSeconds={durationSeconds} elapsedSeconds={live?.elapsedSeconds ?? 0} />
                <LiveTrendChart
                                title="HTTP 오류율 추이"
                                subtitle="FAILURE RATE"
                                unit="%"
                                color="#e11d48"
                                dataKey="failureRate"
                                history={liveHistory}
                                durationSeconds={durationSeconds}
                                elapsedSeconds={live?.elapsedSeconds ?? 0}
                            />
                        </div>
                        <LiveTargetCharts targets={targetHistory} history={serverHistory} enabled={live?.serverMonitoring} durationSeconds={durationSeconds} elapsedSeconds={live?.elapsedSeconds ?? 0} />
                <small className="muted">목표 VU는 설정된 부하 패턴을 기준으로 계산되며, 활성 VU는 실제 측정값입니다. 측정값이 없으면 —로 표시됩니다.</small><br/>
                        <small className="muted">RPS·TPS는 최근 5초 기준이며, 평균 응답 시간·P95·오류율은 테스트 시작 이후 누적 통계입니다. 실시간 데이터 반영에는 약간의 지연이 발생할 수 있습니다.</small>
                    </section>
                )}

                {/* 에러 */}
                {error && (
                    <section className="error">
                        {error}
                    </section>
                )}

                {/* 테스트 결과 */}
                {activeTest.status?.running && activeTest.status.kind === "single" && <ExecutionLogsPanel key={activeTest.status.runId} runId={activeTest.status.runId} baseUrl={RUNNER_URL}/>}
                {result && (
                    <section className="panel">
                        <h2>테스트 결과</h2><ResultExport values={[result]} kind="single"/>
                        <ExecutionEnvironmentPanel environment={result.executionEnvironment}/>
                <ExecutionLogsPanel logs={result.executionLogs}/>
                {result.monitoring?.targets !== undefined ? <>
                    <BottleneckPanel monitoring={result.monitoring} metrics={result.metrics} threshold={result.thresholdEvaluation}/>
                    <ArchivedMonitoringPanel monitoring={result.monitoring} title="서버 모니터링 결과"/>
                </> : <>
                <BottleneckPanel monitoring={result.monitoring} metrics={result.metrics} threshold={result.thresholdEvaluation}/>
                <JvmMemoryPanel monitoring={result.monitoring}/>
                <JvmGcPanel gc={result.monitoring?.gc}/>
                <CpuThreadPanel summary={result.monitoring?.cpuThreads}/>
                <HikariPoolPanel summary={result.monitoring?.hikari}/>
                <TomcatPanel summary={result.monitoring?.tomcat}/><PostgresPanel summary={result.monitoring?.postgres}/>
                </>}
                {result.historySaved !== false && <RunRegression runId={result.runId}/>}
                {result.historySaved === false && <p className="request-preview-error" role="alert">이번 실행을 테스트 이력에 저장하지 못했습니다.</p>}

                        <div className="metrics">
                            <Metric label="평균 TPS" value={metrics.tps} suffix="tx/s" />
                            <Metric label="성공 TPS" value={metrics.successfulTps} suffix="tx/s" />
                            <Metric label="총 트랜잭션" value={metrics.totalTransactions} suffix="건" />
                            <Metric label="Dropped Iterations (미실행)" value={metrics.droppedIterations} suffix="회" />
                            <Metric label="완료 Iterations" value={metrics.iterations} suffix="회" />
                            <Metric label="CSRF 준비 요청 (부하 중)" value={metrics.csrfRequests} suffix="건" />
                            <Metric label="트랜잭션 성공률" value={metrics.transactionSuccessRate} suffix="%" />
                            <Metric
                                label="부하 요청 수"
                                value={metrics.totalRequests}
                                suffix="건"
                            />

                            <Metric
                                label="평균 RPS"
                                value={metrics.rps}
                                suffix="req/s"
                            />

                            <Metric
                                label="평균 응답 시간"
                                value={metrics.avgResponseTime}
                                suffix="ms"
                                responseTime
                            />

                            <Metric
                                label="P95 응답 시간"
                                value={metrics.p95ResponseTime}
                                suffix="ms"
                                responseTime
                            />

                            <Metric label="P99 응답 시간" value={metrics.p99ResponseTime} suffix="ms" responseTime />
                            <Metric
                                label="HTTP 실패율"
                                value={metrics.failureRate}
                                suffix="%"
                            />
                        </div>

                        {metrics.assertionPassed !== undefined && <div className="metrics"><Metric label="응답 검증 성공" value={metrics.assertionPassed} suffix="회"/><Metric label="응답 검증 실패" value={metrics.assertionFailed} suffix="회"/><Metric label="응답 검증 실패율" value={metrics.assertionFailureRate} suffix="%"/></div>}
                        <HttpAnalysisPanel analysis={metrics.httpAnalysis} />
                        <p className="muted">
                            실행 상태:{" "}
                            {result.executionStatus === "cancelled" ? "중단" : result.success ? "정상 종료" : "실행 오류"}
                        </p>
                {result.authenticationError && <p role="alert">{result.authenticationError}</p>}
                        {result.thresholdEvaluation && result.thresholdEvaluation.status !== "DISABLED" && (
                            <div className="threshold-result">
                                <h3>성능 목표 판정 <span className={`threshold-status threshold-${result.thresholdEvaluation.status.toLowerCase()}`}>{result.thresholdEvaluation.status === "UNAVAILABLE" ? "판정 불가" : result.thresholdEvaluation.status}</span></h3>
                                {result.thresholdEvaluation.status === "UNAVAILABLE" && <p className="muted">테스트 중단·실행 오류 또는 결과 데이터 부족으로 판정할 수 없습니다.</p>}
                                {result.thresholdEvaluation.checks.length > 0 && (
                                    <div className="threshold-checks">
                                        {result.thresholdEvaluation.checks.map(check => (
                                            <div className="threshold-check" key={check.key}>
                                                <span>{check.label}</span>
                                                <span>목표 {check.operator} {check.target}{check.key === "rps" ? " req/s" : ["avg", "p95", "p99"].includes(check.key) ? " ms" : check.key === "tps" ? " tx/s" : check.key === "droppedIterations" ? " 회" : "%"}</span>
                                                <strong>실제 {check.actual}{check.key === "rps" ? " req/s" : ["avg", "p95", "p99"].includes(check.key) ? " ms" : check.key === "tps" ? " tx/s" : check.key === "droppedIterations" ? " 회" : "%"}</strong>
                                                <span className={check.passed ? "threshold-pass" : "threshold-fail"}>{check.passed ? "PASS" : "FAIL"}</span>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        )}
                        {/* POST 테스트 데이터 자동 삭제 결과 */}
                        {result.cleanupResult?.attempted && (
                            <div className="field">
                                <strong>테스트 데이터 자동 삭제</strong>

                                <p className="muted">
                                    {result.cleanupResult.success
                                        ? "자동 삭제 완료"
                                        : "자동 삭제가 완료되지 않았습니다."}
                                    {result.cleanupResult.total != null && (
                                        ` 대상 ${result.cleanupResult.total}건 / 성공 ${result.cleanupResult.deleted ?? 0}건 / 실패 ${result.cleanupResult.failed ?? 0}건`
                                    )}
                                    {((result.cleanupResult.missingIdCount ?? 0) + (result.cleanupResult.extractionErrorCount ?? 0) + (result.cleanupResult.malformedMarkerCount ?? 0) + (result.cleanupResult.duplicateIdCount ?? 0)) > 0 && (
                                        <p className="muted">ID 누락 {result.cleanupResult.missingIdCount ?? 0}건 / 추출 오류 {result.cleanupResult.extractionErrorCount ?? 0}건 / 로그 파싱 오류 {result.cleanupResult.malformedMarkerCount ?? 0}건 / 중복 ID {result.cleanupResult.duplicateIdCount ?? 0}건</p>
                                    )}
                                    {!!result.cleanupResult.failedIds?.length && (
                                        <details><summary>삭제 실패 ID ({result.cleanupResult.failedIds.length}건)</summary>
                                            <pre>{JSON.stringify(result.cleanupResult.failedIds, null, 2)}</pre>
                                        </details>
                                    )}
                                    {result.cleanupResult.recoveryFile && (
                                        <p className="muted">복구 파일: {result.cleanupResult.recoveryFile} (서버 reports 폴더)</p>
                                    )}
                                    {result.cleanupResult.message && (
                                        ` (${result.cleanupResult.message})`
                                    )}
                                </p>
                            </div>
                        )}
                    </section>
                )}
            </main>
        </div>
    );
}

