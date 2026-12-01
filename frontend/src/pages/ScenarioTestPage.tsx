import { outcome as evaluateCollectionOutcome, type Outcome } from "../lib/api/collections";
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
import ExecutionLogsPanel, { type ExecutionLogs } from "../components/common/ExecutionLogsPanel";
import ExecutionEnvironmentPanel, { type ExecutionEnvironment } from "../components/common/ExecutionEnvironmentPanel";
import { RunRegression } from "../components/common/RegressionPanel";
import EnvironmentSelector from "../components/api/EnvironmentSelector";
import { readEnvironments, environmentOrigin, confirmProduction } from "../lib/api/environments";
import { useActiveTest } from "../lib/api/useActiveTest";
import ResultExport from "../components/common/ResultExport";
import { LOAD_DURATIONS, SOAK_DURATIONS, type LoadMode } from "../lib/api/load-settings";
import LoadSettings from "../components/api/LoadSettings";
import AssertionSettings from "../components/api/AssertionSettings";
import { parseAssertions, type Assertion } from "../lib/api/assertions";
import { restoreThresholds } from "../lib/api/saved-thresholds";
import ThresholdSettings from "../components/api/ThresholdSettings";
import { profileSettings } from "../lib/auth/api-profile";
import { readScenarios, writeScenarios, safeReferences, type SavedScenario } from "../lib/api/saved-scenarios";
import PageHeader from "../components/common/PageHeader";
import { useProjectStore } from "../stores/useProjectStore";
import { Link } from "react-router-dom";
import { HttpAnalysisPanel, LiveHttpChart, LiveTrendChart, LiveVuChart, LiveTpsChart } from "../components/common/TestMonitoring";
import type { HttpAnalysis } from "../types/test-monitoring";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ApiOperation, JsonValue } from "../types/api";
import { buildRequestBody } from "../lib/api/request-body";
import type { ScenarioConfig, ScenarioStep, } from "../lib/api/scenario";
import { validateScenario } from "../lib/api/scenario";
import ApiSelectorModal from "../components/api/ApiSelectorModal";
import RequestBodyEditor from "../components/api/RequestBodyEditor";
import RequestHeadersEditor, { buildRequestSettings, useRequestSettings } from "../components/api/RequestHeadersEditor";
import "./SingleApiTestPage.css";
import "./ScenarioTestPage.css";
interface ThresholdEvaluation {
  status: "PASS" | "FAIL" | "UNAVAILABLE" | "DISABLED";
  checks: Array<{
    key: string;
    label: string;
    operator: string;
    target: number;
    actual: number;
    passed: boolean;
  }>;
}
type ScenarioResult = {
  monitoring?: ArchivedRunMonitoring;
  executionLogs?: ExecutionLogs | null;
  executionEnvironment?: ExecutionEnvironment | null;
  runId?: string;
  thresholdEvaluation?: ThresholdEvaluation;
  authenticationError?: string;
  historySaved?: boolean;
  executionStatus: "completed" | "cancelled" | "error";
  metricsAvailable: boolean;
  metrics: {
    assertionPassed?: number;
    assertionFailed?: number;
    assertionFailureRate?: number;
    droppedIterations?: number;
    iterations?: number;
    csrfRequests?: number;
    httpAnalysis?: HttpAnalysis;
    totalRequests: number;
    tps?: number;
    successfulTps?: number;
    totalTransactions?: number;
    transactionSuccessRate?: number;
    rps: number;
    avgResponseTime: number;
    p95ResponseTime: number;
    p99ResponseTime?: number;
    failureRate: number;
  };
  scenarioSteps?: Array<{
    succeeded: number;
    http_failed: number;
    extraction_failed: number;
    assertion_failed?: number;
    request_failed: number;
    skipped: number;
  }>;
};
function evaluateScenarioOutcome(result: ScenarioResult, stepCount: number) {
  const { executionStatus, scenarioSteps } = result;
  if (executionStatus !== "completed") {
    return { status: "unavailable", label: "판정 불가", detail: "실행이 정상적으로 끝나지 않았습니다." };
  }
  if (!scenarioSteps || scenarioSteps.length !== stepCount || stepCount === 0) {
    return { status: "unavailable", label: "판정 불가", detail: "단계별 집계가 부족합니다." };
  }
  const failedSteps = scenarioSteps.flatMap((step, index) => step.succeeded === 0 || step.http_failed > 0 || step.request_failed > 0 ||
  step.extraction_failed > 0 || (step.assertion_failed ?? 0) > 0 || step.skipped > 0
      ? [index + 1]
      : []);
  if (failedSteps.length > 0) {
    return {
      status: "fail",
      label: "실패",
      detail: `${failedSteps.join(", ")}단계에서 성공한 요청이 없거나 실패·건너뜀이 발생했습니다. 아래 단계별 집계를 확인하세요.`,
    };
  }
  return { status: "pass", label: "통과", detail: "모든 단계가 오류나 건너뜀 없이 성공했습니다." };
}
const uid = () => `step_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
const getErrorMessage = (error: unknown) => error instanceof Error ? error.message : String(error);
function inspectResponseSample(text: string) {
  const values = new Map<string, JsonValue>();
  if (!text.trim())
    return { values, error: "" };
  let response: JsonValue;
  try {
    response = JSON.parse(text) as JsonValue;
  }
  catch {
    return { values, error: "올바른 JSON을 붙여넣어 주세요." };
  }
  const nodes = [{ path: "", value: response }];
  while (nodes.length) {
    const { path, value } = nodes.pop()!;
    if (path && value !== null && value !== "")
      values.set(path, value);
    if (value === null || typeof value !== "object" || Array.isArray(value))
      continue;
    for (const [key, child] of Object.entries(value).reverse()) {
      if (/^[a-zA-Z_$][\w$]*$/.test(key)) {
        nodes.push({ path: path ? path + "." + key : key, value: child });
      }
    }
  }
  return { values, error: values.size ? "" : "현재 경로 문법으로 추출할 수 있는 값이 없습니다." };
}
function formatSampleValue(value: JsonValue) {
  if (Array.isArray(value))
    return `배열 (${value.length}개)`;
  if (value !== null && typeof value === "object")
    return `객체 (속성 ${Object.keys(value).length}개)`;
  const json = JSON.stringify(value);
  return json.length > 160 ? json.slice(0, 160) + "…" : json;
}
export default function ScenarioTestPage({ collectionItem, onCollectionResult }: {
  collectionItem?: SavedScenario;
  onCollectionResult?: (result: Outcome) => void;
} = {}) {
  const [environments] = useState(readEnvironments);
  const [environmentId, setEnvironmentId] = useState("");
  const environment = environments.find(e => e.id === environmentId);
  const { projects, reload: reloadProjects, busy: loading, ready, error: catalogError } = useProjectStore();
  useEffect(() => { void reloadProjects(); }, [reloadProjects]);
  const hasApis = projects.some(p => p.services.some(s => s.operations.length));
  const [steps, setSteps] = useState<ScenarioStep[]>([]);
  const profileProjectId = steps.length && steps.every(s => s.projectId === steps[0].projectId) ? steps[0].projectId : undefined;
  const { settings: requestSettings, profileId, update: updateAuth } = useRequestSettings(environmentOrigin(environment, steps[0]?.baseUrl ?? ""), profileProjectId);
  const [responseSamples, setResponseSamples] = useState<Record<string, string>>({});
  const [selectedStepId, setSelectedStepId] = useState<string | null>(null);
  const [apiModalOpen, setApiModalOpen] = useState(false);
  const [name, setName] = useState("사용자 API 시나리오");
  const [vus, setVus] = useState(5);
  const [duration, setDuration] = useState("10s");
  const [sleepSeconds, setSleepSeconds] = useState(0);
  const [loadMode, setLoadMode] = useState<LoadMode>("constant");
  const [rampUpDuration, setRampUpDuration] = useState("30s");
  const [holdDuration, setHoldDuration] = useState("30s");
  const [rampDownDuration, setRampDownDuration] = useState("30s");
  const [arrivalStartRate, setArrivalStartRate] = useState("10");
  const [arrivalRate, setArrivalRate] = useState("100");
  const [maxVus, setMaxVus] = useState("200");
  const seconds = (v: string) => parseInt(v, 10) * (v.endsWith("m") ? 60 : 1);
  const durationSeconds = loadMode === "spike" ? 2 + seconds(holdDuration) : loadMode === "stress" ? 4 * (seconds(rampUpDuration) + seconds(holdDuration)) + seconds(rampDownDuration) : loadMode === "ramping" || loadMode === "ramping-arrival" ? seconds(rampUpDuration) + seconds(holdDuration) + seconds(rampDownDuration) : seconds(duration);
  const { thresholdActive, setThresholdActive, thresholdEnabled, setThresholdEnabled, thresholdAvg, setThresholdAvg, thresholdP99, setThresholdP99, thresholdP95, setThresholdP95, thresholdFailureRate, setThresholdFailureRate, thresholdTps, setThresholdTps, thresholdDropped, setThresholdDropped, thresholdRps, setThresholdRps } = useThresholdSettings();
  const activeRequestId = useRef<string | null>(null);
  const { live, liveHistory, serverHistory, targetHistory, resetLive } = useLiveMonitoring(RUNNER_URL, "scenario", activeRequestId);
  const [saved, setSaved] = useState(readScenarios);
  const [savedId, setSavedId] = useState("");
  const [saveMessage, setSaveMessage] = useState("");
  const [pendingProfile, setPendingProfile] = useState<{
    id: string;
    projectId?: string;
  } | null>(null);
  useEffect(() => {
    if (!pendingProfile || pendingProfile.projectId !== profileProjectId)
      return;
    const profile = projects.find(p => p.id === profileProjectId)?.authProfiles?.find(p => p.id === pendingProfile.id);
    if (profile)
      updateAuth(profileSettings(profile), profile.id);
    else
      updateAuth({ ...requestSettings, authMode: "none", bearerToken: "", cookie: "", headers: [] }, "");
    setPendingProfile(null);
  }, [pendingProfile, profileProjectId, projects, updateAuth, requestSettings]);
  function saveScenario() {
    try {
      if (!name.trim() || !steps.length)
        throw new Error("이름과 API 단계를 입력하세요.");
      const item: SavedScenario = {
        id: savedId || crypto.randomUUID(),
        name: name.trim(),
        vus,
        duration,
        loadMode,
        rampUpDuration,
        holdDuration,
        rampDownDuration,
        arrivalStartRate: arrivalStartRate.trim() ? Number(arrivalStartRate) : NaN,
        arrivalRate: Number(arrivalRate),
        maxVus: Number(maxVus),
        sleepSeconds: loadMode === "arrival" || loadMode === "ramping-arrival" ? 0 : sleepSeconds,
        profileId,
        thresholds: {
          thresholdEnabled,
          thresholdActive,
          thresholdP95,
          thresholdAvg,
          thresholdP99,
          thresholdFailureRate,
          thresholdRps,
          thresholdTps,
          thresholdDropped
        },
        steps: steps.map(({ assertions: _assertions, ...step }) => ({
          ...step,
          parameters: safeReferences(step.parameters),
          bodyValues: safeReferences(step.bodyValues)
        }))
      };
      const next = [...saved.filter(x => x.id !== item.id), item];
      writeScenarios(next);
      setSaved(next);
      setSavedId(item.id);
      setSaveMessage("저장했습니다. 직접 입력한 요청값과 응답 검증 조건은 저장하지 않습니다.");
    }
    catch (e) {
      setSaveMessage(getErrorMessage(e));
    }
  }
  function loadScenario(item: SavedScenario) {
    if (steps.length && !window.confirm("현재 시나리오 설정을 교체할까요?"))
      return;
    if (item.steps.some(step => !projects.some(p => p.id === step.projectId))) {
      setSaveMessage("등록된 프로젝트를 찾을 수 없습니다.");
      return;
    }
    setLoadMode(item.loadMode);
    setRampUpDuration(item.rampUpDuration);
    setHoldDuration(item.holdDuration);
    setRampDownDuration(item.rampDownDuration);
    setArrivalStartRate(String(item.arrivalStartRate ?? 10));
    setArrivalRate(String(item.arrivalRate ?? 100));
    setMaxVus(String(item.maxVus ?? 200));
    setSteps(item.steps);
    setName(item.name);
    setVus(item.vus);
    setDuration(item.duration);
    setSleepSeconds(item.sleepSeconds);
    const restored = restoreThresholds(item.thresholds);
    setThresholdEnabled(restored.thresholdEnabled);
    setThresholdActive(restored.thresholdActive);
    setThresholdP95(restored.thresholdP95);
    setThresholdAvg(restored.thresholdAvg);
    setThresholdP99(restored.thresholdP99);
    setThresholdFailureRate(restored.thresholdFailureRate);
    setThresholdRps(restored.thresholdRps);
    setThresholdTps(restored.thresholdTps);
    setThresholdDropped(restored.thresholdDropped);
    setSelectedStepId(item.steps[0]?.id ?? null);
    setResponseSamples({});
    setPreview("");
    setError("");
    setRun(null);
    resetLive();
    setRunError("");
    setSavedId(item.id);
    setPendingProfile({
      id: item.profileId,
      projectId: item.steps.every(s => s.projectId === item.steps[0]?.projectId) ? item.steps[0]?.projectId : undefined
    });
    setSaveMessage("불러왔습니다. 직접 입력값과 인증 정보를 확인하세요.");
  }
  const [running, setRunning] = useState(false);
  const collectionLoaded = useRef(false);
  useEffect(() => {
    if (collectionItem && !collectionLoaded.current && ready && !loading && !running) {
      collectionLoaded.current = true;
      loadScenario(collectionItem);
    }
  }, [collectionItem, ready, loading, running]);
  function deleteScenario() {
    if (!savedId || !window.confirm("저장된 시나리오를 삭제할까요?"))
      return;
    try {
      const next = saved.filter(x => x.id !== savedId);
      writeScenarios(next);
      setSaved(next);
      setSavedId("");
      setSaveMessage("삭제했습니다.");
    }
    catch (e) {
      setSaveMessage(getErrorMessage(e));
    }
  }
  const [error, setError] = useState("");
  const [preview, setPreview] = useState("");
  const activeTest = useActiveTest(RUNNER_URL);
  const submission = useRef(false);
  const [stopRequested, setStopRequested] = useState(false);
  const [runError, setRunError] = useState("");
  const [run, setRun] = useState<{
    config: ScenarioConfig;
    result: ScenarioResult;
  } | null>(null);
  const [monitorDuration, setMonitorDuration] = useState(10);
  const outcome = run ? evaluateScenarioOutcome(run.result, run.config.steps.length) : null;
  const selectedStep = steps.find((step) => step.id === selectedStepId) ?? null;
  const selectedStepIndex = selectedStep
      ? steps.findIndex((step) => step.id === selectedStep.id)
      : -1;
  const responseSample = selectedStep ? responseSamples[selectedStep.id] ?? "" : "";
  const sampleInspection = useMemo(() => inspectResponseSample(responseSample), [responseSample]);
  const samplePaths = [...sampleInspection.values.keys()];
  const selectedParameters = selectedStep?.operation.parameters ?? [];
  const pathParameterNames = new Set(selectedParameters.filter((parameter) => parameter.in === "path")
      .map((parameter) => parameter.name));
  const inferredPathParameters = Array.from(selectedStep?.operation.path.matchAll(/\{([^}]+)\}/g) ?? [], ([, name]) => name).filter((name) => !pathParameterNames.has(name))
      .map((name) => ({ name, in: "path" as const, required: true }));
  const previousVariables = new Map<string, string>();
  steps.slice(0, Math.max(0, selectedStepIndex)).forEach((step, index) => {
    for (const { name } of step.extract) {
      if (/^[a-zA-Z_$][\w$]*$/.test(name)) {
        previousVariables.set(name, `${index + 1}단계 ${step.operation.method} ${step.operation.path} → ${name}`);
      }
    }
  });
  function updateStep(id: string, updater: (step: ScenarioStep) => ScenarioStep) {
    setSteps((previous) => previous.map((step) => step.id === id ? updater(step) : step));
    setPreview("");
  }
  function addStep(operation: ApiOperation, targetBaseUrl = "", projectId?: string, gatewayPrefix?: string) {
    let origin: string;
    try {
      const url = new URL(targetBaseUrl);
      if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.pathname !== "/" || url.search || url.hash)
        throw new Error("Base URL은 HTTP(S) Origin이어야 합니다.");
      origin = url.origin;
    }
    catch (error) {
      setError(getErrorMessage(error));
      return;
    }
    const id = uid();
    const step: ScenarioStep = {
      id,
      projectId,
      gatewayPrefix,
      operation,
      baseUrl: origin,
      parameters: {},
      bodyValues: {},
      uniqueFields: {},
      extract: [],
    };
    setSteps((previous) => [...previous, step]);
    setSelectedStepId(id);
    setPreview("");
    setError("");
  }
  function moveStep(index: number, delta: number) {
    setSteps((previous) => {
      const next = [...previous];
      const target = index + delta;
      if (target < 0 || target >= next.length) {
        return previous;
      }
      [next[index], next[target]] = [
        next[target],
        next[index],
      ];
      return next;
    });
    setPreview("");
  }
  function removeStep(id: string) {
    const index = steps.findIndex((step) => step.id === id);
    const next = steps.filter((step) => step.id !== id);
    setSteps(next);
    setResponseSamples((previous) => {
      const samples = { ...previous };
      delete samples[id];
      return samples;
    });
    if (selectedStepId === id) {
      const replacement = next[Math.min(index, next.length - 1)] ?? null;
      setSelectedStepId(replacement?.id ?? null);
    }
    setPreview("");
  }
  function addExtractVariable(id: string) {
    const variableId = uid();
    updateStep(id, (step) => {
      const names = new Set(step.extract.map((variable) => variable.name));
      let index = 1;
      while (names.has(`var${index}`))
        index++;
      return {
        ...step,
        extract: [
          ...step.extract,
          { id: variableId, name: `var${index}`, path: "" },
        ],
      };
    });
  }
  function updateExtractVariable(stepId: string, variableId: string, change: {
    name: string;
  } | {
    path: string;
  }) {
    updateStep(stepId, (step) => ({
      ...step,
      extract: step.extract.map((variable) => variable.id === variableId ? { ...variable, ...change } : variable),
    }));
  }
  function buildConfig(): ScenarioConfig {
    if (environment &&
        steps.some(step => !environmentOrigin(environment, step.baseUrl ?? ""))) {
      throw new Error("환경에 매핑되지 않은 시나리오 대상이 있습니다.");
    }
    const criteria = [
      ["avg", thresholdAvg, 600000],
      ["p99", thresholdP99, 600000],
      ["p95", thresholdP95, 600000],
      ["failure", thresholdFailureRate, 100],
      ["rps", thresholdRps, 1000000],
      ["tps", thresholdTps, 1000000],
      ["dropped", thresholdDropped, 1000000000]
    ] as const;
    if (thresholdEnabled && (!Object.values(thresholdActive).some(Boolean) || criteria.some(([key, value, max]) => thresholdActive[key] && (String(value).trim() === "" || !Number.isFinite(Number(value)) || (key === "failure" || key === "dropped" ? Number(value) < 0 : Number(value) <= 0) || Number(value) > max || (key === "dropped" && !Number.isInteger(Number(value)))))))
      throw new Error("활성화된 성능 기준을 확인해주세요.");
    return {
      name,
      baseUrl: environmentOrigin(environment, steps[0]?.baseUrl ?? ""),
      vus,
      duration,
      loadMode,
      rampUpDuration,
      holdDuration,
      rampDownDuration,
      ...(loadMode === "arrival" || loadMode === "ramping-arrival" ? {
        arrivalStartRate: arrivalStartRate.trim() === "" ? NaN : Number(arrivalStartRate),
        arrivalRate: Number(arrivalRate),
        maxVus: Number(maxVus)
      } : {}),
      sleepSeconds: loadMode === "arrival" || loadMode === "ramping-arrival" ? 0 : sleepSeconds,
      thresholds: {
        enabled: thresholdEnabled,
        ...(thresholdEnabled && thresholdActive.p95 ? { p95Ms: Number(thresholdP95) } : {}),
        ...(thresholdEnabled && thresholdActive.avg ? { avgMs: Number(thresholdAvg) } : {}),
        ...(thresholdEnabled && thresholdActive.p99 ? { p99Ms: Number(thresholdP99) } : {}),
        ...(thresholdEnabled && thresholdActive.failure ? { failureRatePercent: Number(thresholdFailureRate) } : {}),
        ...(thresholdEnabled && thresholdActive.rps ? { minRps: Number(thresholdRps) } : {}),
        ...(thresholdEnabled && thresholdActive.tps ? { minTps: Number(thresholdTps) } : {}),
        ...(thresholdEnabled && thresholdActive.dropped ? { maxDroppedIterations: Number(thresholdDropped) } : {})
      },
      steps: steps.map((step) => {
        const extractEntries = step.extract.map(({ name, path }) => [name, path] as const);
        if (new Set(extractEntries.map(([name]) => name)).size !== extractEntries.length) {
          throw new Error(`${step.operation.method} ${step.operation.path}: 응답 변수명이 중복됩니다.`);
        }
        const path = step.operation.path.replace(/\{([^}]+)\}/g, (_, key: string) => {
          const value = step.parameters[`path:${key}`];
          if (!value) {
            throw new Error(`${step.operation.method} ${step.operation.path}: ` +
                `Path 변수 ${key}가 비어 있습니다.`);
          }
          return value;
        });
        const query: Record<string, string> = {};
        const headers: Record<string, string> = {};
        for (const parameter of step.operation.parameters ?? []) {
          if (parameter.in !== "query" &&
              parameter.in !== "header") {
            continue;
          }
          const value = step.parameters[`${parameter.in}:${parameter.name}`] ||
              (parameter.schema?.default != null
                  ? String(parameter.schema.default)
                  : "");
          if (!value && parameter.required) {
            throw new Error(`${parameter.name} 필수값을 입력하세요.`);
          }
          if (value) {
            if (parameter.in === "query") {
              query[parameter.name] = value;
            }
            else {
              headers[parameter.name] = value;
            }
          }
        }
        const authorization = step.parameters["msa:authorization"]?.trim();
        if (authorization) {
          if (Object.keys(headers).some(key => key.toLowerCase() === "authorization"))
            throw new Error("Authorization 헤더 중복");
          headers.Authorization = authorization;
        }
        let body: Record<string, JsonValue> | null = null;
        if (step.operation.requestBody) {
          const fields = step.operation.requestBodyFields ?? [];
          if (!fields.length) {
            throw new Error(`${step.operation.path}: OpenAPI Body 필드가 없습니다.`);
          }
          const variableFields = fields.filter((field) => /^\$\{[\w$.]+\}$/.test(step.bodyValues[field.name] ?? ""));
          const ordinaryFields = fields.filter((field) => !variableFields.includes(field));
          body = buildRequestBody(ordinaryFields, step.bodyValues);
          for (const field of variableFields) {
            body[field.name] = step.bodyValues[field.name];
          }
        }
        return {
          id: step.id,
          baseUrl: environmentOrigin(environment, step.baseUrl ?? ""),
          method: step.operation.method,
          path,
          query,
          headers,
          body,
          uniqueFields: (step.operation.requestBodyFields ?? [])
              .filter((field) => step.uniqueFields[field.name])
              .map((field) => field.name),
          assertions: parseAssertions(step.assertions),
          extract: Object.fromEntries(extractEntries),
        };
      }),
    };
  }
  async function runScenario() {
    if (loading || !ready || running || submission.current || activeTest.blocked)
      return;
    setRunError("");
    setRun(null);
    try {
      const config = buildConfig();
      validateScenario(config);
      const targets = [...new Set(config.steps.map(step => new URL(step.baseUrl ?? config.baseUrl).origin))];
      if (targets.some(origin => !["localhost", "127.0.0.1", "[::1]"].includes(new URL(origin).hostname)) && !window.confirm(`테스트 권한이 있는 서버인지 확인해주세요.\n대상: ${targets.join(", ")}\n실제 부하 및 데이터 변경이 발생할 수 있습니다. 실행하시겠습니까?`))
        return;
      if (!confirmProduction(environment))
        return;
      const id = crypto.randomUUID();
      resetLive();
      setMonitorDuration(durationSeconds);
      activeRequestId.current = id;
      setStopRequested(false);
      submission.current = true;
      setRunning(true);
      const response = await fetch(`${RUNNER_URL}/api/scenarios/run`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...config,
          ...buildRequestSettings(requestSettings, steps.flatMap(s => s.gatewayPrefix ? [s.gatewayPrefix] : [])),
          requestId: id,
          projectId: profileProjectId
        }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => null) as {
          message?: string;
        } | null;
        const fallback = response.status === 404
            ? "시나리오 실행 API에 연결할 수 없습니다. Express 백엔드를 재시작해주세요."
            : `시나리오 실행 요청 실패 (HTTP ${response.status})`;
        throw new Error(data?.message ?? fallback);
      }
      const result = await response.json() as ScenarioResult;
      setRun({ config, result });
      onCollectionResult?.(evaluateCollectionOutcome(result));
    }
    catch (error) {
      setRunError(getErrorMessage(error));
    }
    finally {
      submission.current = false;
      setRunning(false);
      void activeTest.refresh();
      activeRequestId.current = null;
      setStopRequested(false);
    }
  }
  async function stopScenario() {
    const requestId = activeRequestId.current;
    if (!requestId || stopRequested)
      return;
    setRunError("");
    setStopRequested(true);
    try {
      const url = `${RUNNER_URL}/api/scenarios/run/${requestId}/cancel`;
      let response = await fetch(url, { method: "POST" });
      if (response.status === 404) {
        // The stop click can arrive before Express receives the run request.
        await new Promise<void>((resolve) => window.setTimeout(resolve, 200));
        response = await fetch(url, { method: "POST" });
      }
      if (response.ok || response.status === 409)
        return;
      const data = await response.json().catch(() => null) as {
        message?: string;
      } | null;
      throw new Error(data?.message ?? `시나리오 중지 요청 실패 (HTTP ${response.status})`);
    }
    catch (error) {
      if (activeRequestId.current !== requestId)
        return;
      setRunError(getErrorMessage(error));
      setStopRequested(false);
    }
  }
  function showPreview() {
    try {
      const config = buildConfig();
      validateScenario(config);
      const settings = buildRequestSettings(requestSettings, steps.flatMap(s => s.gatewayPrefix ? [s.gatewayPrefix] : []));
      const maskHeaders = (headers: Record<string, string>) => Object.fromEntries(Object.keys(headers).map(name => [name, "<실행 화면에서 입력>"]));
      setPreview(JSON.stringify({
        ...config,
        commonHeaders: maskHeaders(settings.commonHeaders),
        generateRequestId: settings.generateRequestId,
        steps: config.steps.map(({ assertions, ...step }) => ({
          ...step,
          assertionCount: assertions?.length ?? 0,
          headers: maskHeaders(step.headers),
        })),
      }, null, 2));
      setError("");
    }
    catch (error) {
      setError(getErrorMessage(error));
      setPreview("");
    }
  }
  return (<div className="app scenario-page">

    <PageHeader title="시나리오 테스트" description="여러 API를 순서대로 연결하고 이전 응답값을 다음 요청에서 재사용합니다."/>

    <main className="container main">

      <EnvironmentSelector items={environments} id={environmentId} onChange={id => { setEnvironmentId(id); setPreview(""); }} disabled={running || activeTest.blocked}/>

      <section className="panel scenario-library">

        <h2>저장된 시나리오</h2>

        <div className="field">
          <label htmlFor="saved-scenario">시나리오 불러오기</label>
          <select id="saved-scenario" disabled={running || !ready} value={savedId} onChange={e => {
            const item = saved.find(x => x.id === e.target.value);
            if (item)
              loadScenario(item);
            else
              setSavedId("");
          }}>
            <option value="">새 저장 항목</option>
            {saved.map(item => <option key={item.id} value={item.id}>{item.name} ({item.steps.length}단계)</option>)}
          </select>
        </div>

        <div className="field">
          <label htmlFor="scenario-name">시나리오 이름</label>
          <input id="scenario-name" value={name} maxLength={120} disabled={running} onChange={e => setName(e.target.value)}/>
        </div>

        <div className="scenario-step-actions">
          <button type="button" disabled={running || !steps.length} onClick={saveScenario}>{savedId ? "변경사항 저장" : "시나리오 저장"}</button>
          <button type="button" disabled={running || !savedId} onClick={() => setSavedId("")}>다른 이름으로 저장 준비</button>
          <button type="button" disabled={running || !savedId} onClick={deleteScenario}>저장 항목 삭제</button>
        </div>

        <p className="muted">현재 브라우저에 저장합니다. 직접 입력한 요청값, 인증 정보 및 응답 샘플은 저장하지 않습니다.</p>

        {saveMessage && <p role="status">{saveMessage}</p>}

      </section>

      <section className="panel">

        <div className="scenario-builder-heading">

          <h2>시나리오 실행 순서 ({steps.length})</h2>

          <button type="button" disabled={running || loading || !ready || !hasApis} onClick={() => setApiModalOpen(true)}>+ API 추가</button>

        </div>

        {catalogError && <p role="alert">{catalogError}</p>}

        {!loading && !hasApis && <p className="muted"><Link to="/projects">프로젝트 관리</Link>에서 API 명세를 등록하세요.</p>}

        {steps.length === 0 ? (<p className="muted">
          API 추가 버튼으로 시나리오를 구성해주세요.
        </p>) : (<div className="scenario-step-list">

          {steps.map((step, index) => (<button key={step.id} type="button" className={"api-item " +
              (selectedStepId === step.id
                  ? "active"
                  : "")} aria-pressed={selectedStepId === step.id} onClick={() => setSelectedStepId(step.id)}>

                            <span className="scenario-step-number">

                                {index + 1}

                            </span>

            <span className={`method ${step.operation.method.toLowerCase()}`}>

                                {step.operation.method}

                            </span>

            <span className="scenario-step-path">

                                {step.operation.path}

              <small>

                                    {environmentOrigin(environment, step.baseUrl ?? "") || "매핑 없음"}

                                </small>

                            </span>

          </button>))}

        </div>)}

      </section>

      {apiModalOpen && <ApiSelectorModal projects={projects} disabled={running || loading} onClose={() => setApiModalOpen(false)} onSelect={(operation, target, projectId, gatewayPrefix) => { addStep(operation, target, projectId, gatewayPrefix); setApiModalOpen(false); }}/>}

      <div className="scenario-builder-grid">

        <section className="panel">

          <h2>단계별 요청 설정</h2>

          {!selectedStep && <p className="muted">설정할 API 단계를 선택해주세요.</p>}

          {selectedStep && (<div className="path-distribution">

            <div className="scenario-step-header">

              <h3>단계 {selectedStepIndex + 1} 설정</h3>

              <div className="scenario-step-actions">

                <button type="button" onClick={() => moveStep(selectedStepIndex, -1)} disabled={selectedStepIndex === 0}>
                  ↑ 위로
                </button>

                <button type="button" onClick={() => moveStep(selectedStepIndex, 1)} disabled={selectedStepIndex === steps.length - 1}>
                  ↓ 아래로
                </button>

                <button type="button" className="scenario-delete-button" onClick={() => removeStep(selectedStep.id)}>
                  삭제
                </button>

              </div>

            </div>

            <div className="selected-api">

                                <span className={`method ${selectedStep.operation.method.toLowerCase()}`}>

                                    {selectedStep.operation.method}

                                </span>

              <strong>{selectedStep.operation.path}</strong>

            </div>

            {/* Path / Query / Header */}

            {[...selectedParameters, ...inferredPathParameters]
                .filter((parameter) => ["path", "query", "header"].includes(parameter.in))
                .map((parameter) => {
                  const key = `${parameter.in}:${parameter.name}`;
                  const inputId = `${selectedStep.id}-${key}`;
                  const value = selectedStep.parameters[key] ?? "";
                  const isPath = parameter.in === "path";
                  const variable = value.match(/^\$\{([\w$]+)\}$/)?.[1];
                  const missingReferences = isPath
                      ? [...new Set(Array.from(value.matchAll(/\$\{([\w$.]+)\}/g), (match) => match[1])
                          .filter((reference) => !previousVariables.has(reference.split(".")[0])))]
                      : [];
                  const hasMissingReferences = missingReferences.length > 0;
                  const updateParameter = (nextValue: string) => updateStep(selectedStep.id, (step) => ({
                    ...step,
                    parameters: { ...step.parameters, [key]: nextValue },
                  }));
                  return (<div className="field" key={key}>

                    <label htmlFor={inputId}>
                      {parameter.name} ({parameter.in})
                      {parameter.required && <span className="required-mark"> *</span>}
                    </label>

                    <input id={inputId} value={value} placeholder={isPath ? "예: 101 또는 ${recordId}" : "고정값 또는 ${변수명}"} aria-invalid={hasMissingReferences || undefined} aria-describedby={hasMissingReferences ? `${inputId}-error` : undefined} onChange={(event) => updateParameter(event.target.value)}/>

                    {isPath && (<>
                      <label htmlFor={`${inputId}-variable`}>이전 단계 변수 선택</label>
                      <select id={`${inputId}-variable`} disabled={previousVariables.size === 0 && !variable} value={variable ?? ""} onChange={(event) => {
                        const name = event.target.value;
                        updateParameter(name ? "${" + name + "}" : "");
                      }}>

                        <option value="">

                          {variable ? "직접 입력으로 전환" : previousVariables.size ? "변수를 선택하세요" : "사용할 수 있는 변수가 없습니다"}

                        </option>

                        {variable && !previousVariables.has(variable) && (<option value={variable} disabled>{variable} (연결 끊김)</option>)}

                        {[...previousVariables].map(([name, source]) => (<option key={name} value={name}>{source}</option>))}

                      </select>
                    </>)}

                    {isPath && previousVariables.size === 0 && (<small className="muted">
                      앞 단계의 ‘응답 변수 추출’에서 변수를 추가하면 여기에 표시됩니다.
                    </small>)}

                    {hasMissingReferences && (<small id={`${inputId}-error`} className="request-preview-error" role="alert">
                      이전 단계에서 찾을 수 없는 변수 · {missingReferences.join(", ")}
                    </small>)}

                  </div>);
                })}

            <AssertionSettings rules={selectedStep.assertions ?? []} onChange={(assertions: Assertion[]) => updateStep(selectedStep.id, step => ({ ...step, assertions }))} disabled={running}/>

            {/* Request Body */}

            <div className="field">
              <label>단계별 Authorization (선택)</label>
              <input type="password" autoComplete="off" disabled={running} placeholder={"Bearer ${accessToken}"} value={selectedStep.parameters["msa:authorization"] ?? ""} onChange={e => updateStep(selectedStep.id, step => ({ ...step, parameters: { ...step.parameters, "msa:authorization": e.target.value } }))}/>
              <small className="muted">이전 단계에서 추출한 토큰을 명시적으로 전달할 수 있습니다.</small>
            </div>

            {Boolean(selectedStep.operation.requestBody) && (<div className="request-body-fields">

              <h3>단계별 API 요청 Body (JSON)</h3>

              <p className="muted">
                시나리오의 해당 단계에서 반복 전송되는 데이터입니다. 이전 응답에서 추출한 변수를 사용할 수 있습니다.
                예: {"${shop.phone}"}
              </p>

              <RequestBodyEditor fields={selectedStep.operation.requestBodyFields ?? []} values={selectedStep.bodyValues} allowVariables onChange={(key, value) => updateStep(selectedStep.id, (step) => ({
                ...step,
                bodyValues: {
                  ...step.bodyValues,
                  [key]: value,
                },
              }))} uniqueFields={selectedStep.uniqueFields} onUniqueChange={(key, value) => updateStep(selectedStep.id, (step) => ({
                ...step,
                uniqueFields: {
                  ...step.uniqueFields,
                  [key]: value,
                },
              }))}/>

            </div>)}

            {/* 응답 변수 추출 */}

            <div className="path-distribution">

              <h3>응답 변수 추출</h3>

              <div className="field">

                <label htmlFor="scenario-response-sample">응답 JSON 샘플 (선택)</label>

                <textarea id="scenario-response-sample" rows={4} maxLength={50000} value={responseSample} placeholder='예: {"id":101} 또는 {"data":{"id":101}}' onChange={(event) => {
                  const value = event.target.value;
                  setResponseSamples((previous) => ({ ...previous, [selectedStep.id]: value }));
                }}/>

                <small className="muted">
                  실제 응답을 붙여넣으면 아래에서 경로를 고를 수 있습니다. 샘플은 브라우저에서만 사용합니다.
                </small>

                {sampleInspection.error && (<small className="request-preview-error" role="status">{sampleInspection.error}</small>)}

              </div>

              {selectedStep.extract.map((variable) => {
                const sampleValue = sampleInspection.values.get(variable.path);
                return (<div className="scenario-extract-row" key={variable.id}>

                  <div className="field">

                    <label htmlFor={`${variable.id}-name`}>변수명</label>

                    <input id={`${variable.id}-name`} value={variable.name} onChange={(event) => updateExtractVariable(selectedStep.id, variable.id, {
                      name: event.target.value,
                    })}/>

                  </div>

                  <div className="field">

                    <label htmlFor={`${variable.id}-path`}>응답 JSON 경로</label>

                    <input id={`${variable.id}-path`} value={variable.path} placeholder="예: id 또는 data.id" onChange={(event) => updateExtractVariable(selectedStep.id, variable.id, {
                      path: event.target.value,
                    })}/>

                    {samplePaths.length > 0 && (<select aria-label={`${variable.name}에 사용할 샘플 응답 경로`} value={sampleValue === undefined ? "" : variable.path} onChange={(event) => updateExtractVariable(selectedStep.id, variable.id, {
                      path: event.target.value,
                    })}>

                      <option value="" disabled>샘플에서 경로 선택</option>

                      {samplePaths.map((path) => <option key={path} value={path}>{path}</option>)}

                    </select>)}

                    {samplePaths.length > 0 && variable.path && (<small className={sampleValue === undefined ? "request-preview-error" : "muted"} role="status">

                      {sampleValue === undefined
                          ? "샘플에서 이 경로의 값을 찾지 못했습니다."
                          : `샘플 추출값 · ${formatSampleValue(sampleValue)}`}

                    </small>)}

                  </div>

                  <button type="button" onClick={() => updateStep(selectedStep.id, (step) => ({
                    ...step,
                    extract: step.extract.filter(({ id }) => id !== variable.id),
                  }))}>
                    변수 삭제
                  </button>

                </div>);
              })}

              <button type="button" onClick={() => addExtractVariable(selectedStep.id)}>
                + 응답 변수 추가
              </button>

            </div>

          </div>)}

        </section>

        <section className="panel">

          <h2>공통 테스트 설정</h2>

          <p className="muted">공통 인증은 첫 단계 Origin에만 적용됩니다. 다른 Origin은 단계별 헤더를 명시하세요.</p>

          <RequestHeadersEditor key={profileProjectId ?? "direct"} projectId={profileProjectId} baseUrl={environmentOrigin(environment, steps[0]?.baseUrl ?? "")} disabled={running || !steps.length} targetOperations={steps.map(step => step.operation)} scenario/>

          <div className="path-distribution">

            <h3>부하 설정</h3>

            <LoadSettings scenario vus={vus} duration={duration} sleepSeconds={sleepSeconds} disabled={running} onVusChange={value => { setVus(Number(value)); setPreview(""); }} onDurationChange={value => { setDuration(value); setPreview(""); }} onSleepChange={value => { setSleepSeconds(value); setPreview(""); }} maxVus={1501} arrival={{
              startRate: arrivalStartRate,
              rate: arrivalRate,
              maxVus,
              onStartRate: v => { setArrivalStartRate(v); setPreview(""); },
              onRate: v => { setArrivalRate(v); setPreview(""); },
              onMax: v => { setMaxVus(v); setPreview(""); }
            }} ramping={{
              mode: loadMode,
              rampUpDuration,
              holdDuration,
              rampDownDuration,
              durationSeconds,
              onModeChange: mode => {
                setLoadMode(mode);
                const choices = mode === "soak" ? SOAK_DURATIONS : LOAD_DURATIONS;
                if (!choices.some(o => o.value === duration))
                  setDuration(choices[0].value);
                setPreview("");
              },
              onRampUpChange: v => { setRampUpDuration(v); setPreview(""); },
              onHoldChange: v => { setHoldDuration(v); setPreview(""); },
              onRampDownChange: v => { setRampDownDuration(v); setPreview(""); }
            }}/>

            <ThresholdSettings enabled={thresholdEnabled} active={thresholdActive} onActiveChange={(key, active) => setThresholdActive(old => ({ ...old, [key]: active }))} avg={thresholdAvg} p99={thresholdP99} onAvgChange={setThresholdAvg} onP99Change={setThresholdP99} p95={thresholdP95} failureRate={thresholdFailureRate} rps={thresholdRps} tps={thresholdTps} dropped={thresholdDropped} onDroppedChange={setThresholdDropped} disabled={running} onEnabledChange={setThresholdEnabled} onP95Change={setThresholdP95} onFailureRateChange={setThresholdFailureRate} onRpsChange={setThresholdRps} onTpsChange={setThresholdTps}/>

            <small className="muted">HTTP 지표는 전체 업무 요청, 성공 TPS는 전체 단계 성공 반복 기준입니다.</small>

          </div>

        </section>

      </div>

      <section className="panel scenario-execution-panel">

        <div className="scenario-execution-actions" role="group" aria-label="시나리오 실행 작업">

          <button type="button" className="scenario-action scenario-action--secondary" onClick={showPreview} disabled={running || loading || !ready || steps.length === 0}>
            시나리오 설정 검증 및 JSON 미리보기
          </button>

          <div className="scenario-execution-primary">

            <button type="button" className="scenario-action scenario-action--primary" onClick={runScenario} disabled={running || activeTest.blocked || loading || !ready || steps.length === 0}>

              {running ? "인증 검증 / 시나리오 실행 중..." : activeTest.status?.running ? "다른 테스트 실행 중" : !activeTest.available ? "서버 실행 상태 확인 중" : "시나리오 실행"}

            </button>

            {running && (<button type="button" className="scenario-action scenario-action--danger" onClick={stopScenario} disabled={stopRequested}>

              {stopRequested ? "중지 요청 중..." : "실행 중지"}

            </button>)}

          </div>

        </div>

        {running && <small className="muted">중지해도 이미 생성되거나 수정된 데이터는 남습니다.</small>}

        {runError && <p className="request-preview-error" role="alert">{runError}</p>}

        {error && (<p className="request-preview-error" role="alert">

          {error}

        </p>)}

        {preview && (<div className="request-preview">

          <div className="request-preview-header">

            <h3>시나리오 설정 JSON</h3>

            <button type="button" className="preview-copy-button" onClick={() => void navigator.clipboard.writeText(preview)}>
              복사
            </button>

          </div>

          <pre className="request-preview-code"><code>{preview}</code></pre>

        </div>)}

      </section>

      {(running || liveHistory.length > 0) && (<section className="panel live-monitor" aria-label="실시간 성능 모니터링">

        <div className="live-monitor-heading">

          <h2>실시간 성능 모니터링</h2>

          <span className="live-indicator">{running ? (stopRequested ? "중단 중" : "실행 중") : run?.result.executionStatus === "completed" ? "완료" : run?.result.executionStatus === "cancelled" ? "중단됨" : "종료됨"}</span>

        </div>

        <div className="live-monitor-grid">

          <div className="live-stat">
            <span>현재 TPS (최근 5초)</span>
            <strong>{live?.tps?.toFixed(2) ?? "—"}</strong>
          </div>

          <div className="live-stat">
            <span>성공 TPS</span>
            <strong>{live?.successfulTps?.toFixed(2) ?? "—"}</strong>
          </div>

          <div className="live-stat">
            <span>현재 RPS (최근 5초)</span>
            <strong>{live?.metricsAvailable ? live.rps.toFixed(2) : "—"}</strong>
          </div>

          <div className="live-stat">
            <span>평균 응답 시간</span>
            <strong>{live?.metricsAvailable ? `${live.avgResponseTime.toFixed(2)} ms` : "—"}</strong>
          </div>

          <div className="live-stat">
            <span>오류율</span>
            <strong>{live?.metricsAvailable ? `${live.failureRate.toFixed(2)}%` : "—"}</strong>
          </div>

          <div className="live-stat">
            <span>활성 VU (관측)</span>
            <strong>{typeof live?.activeVus === "number" ? live.activeVus : "—"}</strong>
          </div>

          <div className="live-stat">
            <span>목표 VU (설정)</span>
            <strong>{typeof live?.targetVus === "number" ? live.targetVus.toFixed(1) : "—"}</strong>
          </div>

          <div className="live-stat">
            <span>Dropped Iterations (누적)</span>
            <strong style={{ color: (live?.droppedIterations ?? 0) > 0 ? "#dc2626" : undefined }}>{live?.droppedIterations ?? "—"}</strong>
          </div>

          <div className="live-stat">
            <span>완료 Iterations (누적)</span>
            <strong>{live?.iterations ?? "—"}</strong>
          </div>

          {typeof live?.targetArrivalRate === "number" && <><div className="live-stat">
            <span>목표 유입률 (iteration/s)</span>
            <strong>{live.targetArrivalRate.toFixed(1)}</strong>
          </div><div className="live-stat">
            <span>최대 VU (설정)</span>
            <strong>{live.maxVus ?? "—"}</strong>
          </div></>}

          <div className="live-stat">
            <span>진행 시간</span>
            <strong>{live ? `${live.elapsedSeconds.toFixed(1)}초` : "—"}</strong>
          </div>

        </div>

        <div className="live-charts-grid">

          <LiveTrendChart title="Requests per second" subtitle="TRAFFIC OVERVIEW" unit="RPS" color="#2563eb" dataKey="rps" history={liveHistory} durationSeconds={monitorDuration} elapsedSeconds={live?.elapsedSeconds ?? 0}/>

          <LiveHttpChart history={liveHistory}/>

          <LiveTpsChart history={liveHistory} durationSeconds={monitorDuration} elapsedSeconds={live?.elapsedSeconds ?? 0}/>

          <LiveVuChart history={liveHistory} durationSeconds={monitorDuration} elapsedSeconds={live?.elapsedSeconds ?? 0}/>

          <LiveTrendChart title="평균 응답 시간 추이" subtitle="RESPONSE TIME" unit="ms" color="#0d9488" dataKey="avgResponseTime" history={liveHistory} durationSeconds={monitorDuration} elapsedSeconds={live?.elapsedSeconds ?? 0}/>

          <LiveTrendChart title="P95 응답 시간 추이" subtitle="95TH PERCENTILE" unit="ms" color="#7c3aed" dataKey="p95ResponseTime" history={liveHistory} durationSeconds={monitorDuration} elapsedSeconds={live?.elapsedSeconds ?? 0}/>

          <LiveTrendChart title="P99 응답 시간 추이" subtitle="99TH PERCENTILE" unit="ms" color="#9333ea" dataKey="p99ResponseTime" history={liveHistory} durationSeconds={monitorDuration} elapsedSeconds={live?.elapsedSeconds ?? 0}/>

          <LiveTrendChart title="HTTP 오류율 추이" subtitle="FAILURE RATE" unit="%" color="#e11d48" dataKey="failureRate" history={liveHistory} durationSeconds={monitorDuration} elapsedSeconds={live?.elapsedSeconds ?? 0}/>

        </div>

        <LiveTargetCharts targets={targetHistory} history={serverHistory} enabled={live?.serverMonitoring} durationSeconds={monitorDuration} elapsedSeconds={live?.elapsedSeconds ?? 0}/>

        <small className="muted">목표 VU는 설정된 부하 패턴을 기준으로 계산되며, 활성 VU는 실제 측정값입니다. 측정값이 없으면 —로 표시됩니다.</small>
        <br />

        <small className="muted">RPS·TPS는 최근 5초 기준이며, 평균 응답 시간·P95·오류율은 테스트 시작 이후 누적 통계입니다. 실시간 데이터 반영에는 약간의 지연이 발생할 수 있습니다.</small>

      </section>)}

      {activeTest.status?.running && activeTest.status.kind === "scenario" && <ExecutionLogsPanel key={activeTest.status.runId} runId={activeTest.status.runId} baseUrl={RUNNER_URL}/>}

      {run && (<section className="panel" aria-label="시나리오 실행 결과">

        <h2>시나리오 실행 결과</h2>
        <ResultExport values={[run.result]} kind="scenario"/>

        <ExecutionEnvironmentPanel environment={run.result.executionEnvironment}/>

        <ExecutionLogsPanel logs={run.result.executionLogs}/>

        {run.result.monitoring?.targets !== undefined ? <>
          <BottleneckPanel monitoring={run.result.monitoring} metrics={run.result.metrics} threshold={run.result.thresholdEvaluation}/>
          <ArchivedMonitoringPanel monitoring={run.result.monitoring} title="서버 모니터링 결과"/>
        </> : <>
          <BottleneckPanel monitoring={run.result.monitoring} metrics={run.result.metrics} threshold={run.result.thresholdEvaluation}/>
          <JvmMemoryPanel monitoring={run.result.monitoring}/>
          <JvmGcPanel gc={run.result.monitoring?.gc}/>
          <CpuThreadPanel summary={run.result.monitoring?.cpuThreads}/>
          <HikariPoolPanel summary={run.result.monitoring?.hikari}/>
          <TomcatPanel summary={run.result.monitoring?.tomcat}/><PostgresPanel summary={run.result.monitoring?.postgres}/>
        </>}

        {run.result.historySaved !== false && <RunRegression runId={run.result.runId}/>}

        {run.result.historySaved === false && <p className="request-preview-error" role="alert">이번 실행을 테스트 이력에 저장하지 못했습니다.</p>}

        <p className="muted" role="status">

          {run.result.executionStatus === "completed" ? "실행 완료" :
              run.result.executionStatus === "cancelled" ? "실행 중단" : "실행 오류"}

        </p>

        {run.result.authenticationError && <p role="alert">{run.result.authenticationError}</p>}

        {outcome && (<div className="threshold-result" role="status">

          <h3>
            시나리오 동작 판정
            <span className={`threshold-status threshold-${outcome.status}`}>

                                {outcome.label}

                            </span>
          </h3>

          <p className="muted">{outcome.detail}</p>

        </div>)}

        {run.result.metricsAvailable && (<div className="metrics">

          <div className="metric">
            <span>부하 요청</span>
            <strong>{run.result.metrics.totalRequests}</strong>
          </div>

          <div className="metric">
            <span>Dropped Iterations (미실행)</span>
            <strong>{run.result.metrics.droppedIterations ?? "—"}</strong>
          </div>

          <div className="metric">
            <span>완료 Iterations</span>
            <strong>{run.result.metrics.iterations ?? "—"}</strong>
          </div>

          <div className="metric">
            <span>CSRF 준비 요청 (부하 중)</span>
            <strong>{run.result.metrics.csrfRequests ?? "—"}</strong>
          </div>

          {([
            ["평균 TPS", run.result.metrics.tps],
            ["성공 TPS", run.result.metrics.successfulTps],
            ["총 트랜잭션", run.result.metrics.totalTransactions],
            ["트랜잭션 성공률 (%)", run.result.metrics.transactionSuccessRate]
          ] as const).map(([label, value]) => <div className="metric" key={label}>
            <span>{label}</span>
            <strong>{value?.toFixed(2) ?? "—"}</strong>
          </div>)}

          <div className="metric">
            <span>평균 RPS</span>
            <strong>{run.result.metrics.rps.toFixed(2)}</strong>
          </div>

          <div className="metric">
            <span>평균 응답 시간</span>
            <strong>{run.result.metrics.avgResponseTime.toFixed(2)} ms</strong>
          </div>

          <div className="metric">
            <span>P95 응답 시간</span>
            <strong>{run.result.metrics.p95ResponseTime.toFixed(2)} ms</strong>
          </div>

          <div className="metric">
            <span>P99 응답 시간</span>
            <strong>{run.result.metrics.p99ResponseTime?.toFixed(2) ?? "—"} ms</strong>
          </div>

          {run.result.metrics.assertionPassed !== undefined && <><div className="metric">
            <span>응답 검증 성공</span>
            <strong>{run.result.metrics.assertionPassed}</strong>
          </div><div className="metric">
            <span>응답 검증 실패</span>
            <strong>{run.result.metrics.assertionFailed}</strong>
          </div><div className="metric">
            <span>응답 검증 실패율</span>
            <strong>{run.result.metrics.assertionFailureRate?.toFixed(2)}%</strong>
          </div></>}

          <div className="metric">
            <span>HTTP 실패율</span>
            <strong>{run.result.metrics.failureRate.toFixed(2)}%</strong>
          </div>

        </div>)}

        {run.result.thresholdEvaluation && run.result.thresholdEvaluation.status !== "DISABLED" && (<div className="threshold-result">

          <h3>성능 목표 판정 <span className={`threshold-status threshold-${run.result.thresholdEvaluation.status.toLowerCase()}`}>{run.result.thresholdEvaluation.status === "UNAVAILABLE" ? "판정 불가" : run.result.thresholdEvaluation.status}</span></h3>

          {run.result.thresholdEvaluation.status === "UNAVAILABLE" && <p className="muted">테스트 중단·실행 오류 또는 결과 데이터 부족으로 판정할 수 없습니다.</p>}

          {run.result.thresholdEvaluation.checks.length > 0 && (<div className="threshold-checks">

            {run.result.thresholdEvaluation.checks.map(check => (<div className="threshold-check" key={check.key}>

              <span>{check.label}</span>

              <span>목표 {check.operator} {check.target}{check.key === "rps" ? " req/s" : ["avg", "p95", "p99"].includes(check.key) ? " ms" : check.key === "tps" ? " tx/s" : check.key === "droppedIterations" ? " 회" : "%"}</span>

              <strong>실제 {check.actual}{check.key === "rps" ? " req/s" : ["avg", "p95", "p99"].includes(check.key) ? " ms" : check.key === "tps" ? " tx/s" : check.key === "droppedIterations" ? " 회" : "%"}</strong>

              <span className={check.passed ? "threshold-pass" : "threshold-fail"}>{check.passed ? "PASS" : "FAIL"}</span>

            </div>))}

          </div>)}

        </div>)}

        <HttpAnalysisPanel analysis={run.result.metrics.httpAnalysis}/>

        {run.result.scenarioSteps ? (<ol>

          {run.result.scenarioSteps.map((step, index) => (<li key={run.config.steps[index].id}>

            <strong>{run.config.steps[index].method} {run.config.steps[index].path}</strong>

            <p className="muted">
              성공 {step.succeeded} · HTTP 실패 {step.http_failed} · 요청 처리 오류 {step.request_failed}
              {" · "}응답 검증 실패 {step.assertion_failed ?? 0}
              {" · "}응답 변수 추출 실패 {step.extraction_failed} · 변수 부족으로 건너뜀 {step.skipped}
            </p>

          </li>))}

        </ol>) : <p className="muted">단계별 집계가 없습니다.</p>}

      </section>)}

    </main>

  </div>);
}
