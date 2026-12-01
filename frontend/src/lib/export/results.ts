import { flattenMonitoring, monitoringPairs, type ArchivedRunMonitoring } from "../server-comparison";
import { analyzeRunBottlenecks } from "../bottleneck";

// Export only explicitly selected result fields;
// never serialize request configuration.

const environmentLabels = {capturedAt:"환경 수집 시각", platform:"실행 OS", osRelease:"OS 버전", architecture:"CPU 아키텍처", cpuModel:"CPU 모델", logicalCores:"논리 코어 수", availableParallelism:"사용 가능 병렬도", totalMemoryBytes:"전체 RAM(bytes)", freeMemoryBytes:"가용 RAM(bytes)", nodeVersion:"Node.js 버전", k6Version:"k6 버전"} as const;

const metricKeys = [
    'assertionPassed', 'assertionFailed', 'assertionFailureRate',
    'totalRequests',
    'rps',
    'avgResponseTime',
    'p95ResponseTime',
    'p99ResponseTime',
    'failureRate',
    'csrfRequests',
    'iterations',
    'droppedIterations',
    'totalTransactions',
    'successfulTransactions',
    'failedTransactions',
    'tps',
    'successfulTps',
    'transactionSuccessRate',
] as const;

const loadKeys = [
    'mode',
    'vus',
    'duration',
    'up',
    'hold',
    'down',
    'rate',
    'startRate',
    'maxVus',
    'iterations',
    'maxDuration',
    'sleepSeconds',
    'distributed',
] as const;

const thresholdKeys = [
    'enabled',
    'avgMs',
    'p95Ms',
    'p99Ms',
    'failureRatePercent',
    'minRps',
    'minTps',
    'maxDroppedIterations',
] as const;

// CSV 기본 정보 컬럼
const basicLabels: Record<string, string> = {
    runId: '실행 ID',
    kind: '테스트 유형',
    status: '실행 상태',
    startedAt: '시작 시간',
    finishedAt: '종료 시간',
    loadLabel: '부하 테스트 설정',
    historySaved: '이력 저장 여부',
    metricsAvailable: '측정 데이터 존재 여부',
    success: '실행 성공 여부',
    cancelled: '실행 중단 여부',
};

// CSV 성능 지표 컬럼
const metricLabels: Record<string, string> = {
    assertionPassed: "응답 검증 성공 횟수", assertionFailed: "응답 검증 실패 횟수", assertionFailureRate: "응답 검증 실패율(%)",
    totalRequests: '총 요청 수',
    rps: '초당 요청 수(RPS)',
    avgResponseTime: '평균 응답 시간(ms)',
    p95ResponseTime: 'P95 응답 시간(ms)',
    p99ResponseTime: 'P99 응답 시간(ms)',
    failureRate: 'HTTP 실패율(%)',
    csrfRequests: 'CSRF 요청 수',
    iterations: '완료 반복 횟수',
    droppedIterations: '미실행 반복 횟수',
    totalTransactions: '총 트랜잭션 수',
    successfulTransactions: '성공 트랜잭션 수',
    failedTransactions: '실패 트랜잭션 수',
    tps: '초당 트랜잭션 수(TPS)',
    successfulTps: '초당 성공 트랜잭션 수',
    transactionSuccessRate: '트랜잭션 성공률(%)',
};

// CSV 부하 설정 컬럼
const loadLabels: Record<string, string> = {
    mode: '부하 테스트 유형',
    vus: '가상 사용자 수(VU)',
    duration: '테스트 실행 시간',
    up: '부하 증가 시간',
    hold: '부하 유지 시간',
    down: '부하 감소 시간',
    rate: '목표 유입률(회/초)',
    startRate: '초기 유입률(회/초)',
    maxVus: '최대 가상 사용자 수(VU)',
    iterations: '설정 반복 횟수',
    maxDuration: '최대 실행 시간',
    sleepSeconds: '반복 대기 시간(초)',
    distributed: '분산 실행 여부',
};

// CSV 성능 기준 컬럼
const thresholdLabels: Record<string, string> = {
    enabled: '성능 기준 사용 여부',
    avgMs: '기준 평균 응답 시간(ms)',
    p95Ms: '기준 P95 응답 시간(ms)',
    p99Ms: '기준 P99 응답 시간(ms)',
    failureRatePercent: '기준 HTTP 실패율(%)',
    minRps: '최소 RPS 기준',
    minTps: '최소 성공 TPS 기준',
    maxDroppedIterations: '최대 미실행 반복 횟수(회)',
};

// CSV 자동 정리 결과 컬럼
const cleanupLabels: Record<string, string> = {
    attempted: '자동 정리 시도 여부',
    success: '자동 정리 성공 여부',
    total: '정리 대상 수',
    deleted: '삭제 성공 수',
    failed: '삭제 실패 수',
    missingIdCount: 'ID 누락 수',
    extractionErrorCount: 'ID 추출 오류 수',
    duplicateIdCount: '중복 ID 수',
};

const scenarioStepLabels: Record<string, string> = {
    succeeded: '성공 횟수',
    http_failed: 'HTTP 실패 횟수',
    assertion_failed: '응답 검증 실패 횟수',
    extraction_failed: '변수 추출 실패 횟수',
    request_failed: '요청 실패 횟수',
    skipped: '실행 생략 횟수',
};

const testKindLabels: Record<string, string> = {
    single: '단일 API 테스트',
    single_api: '단일 API 테스트',
    scenario: '시나리오 테스트',
};

const statusLabels: Record<string, string> = {
    success: '성공',
    succeeded: '성공',
    completed: '완료',
    failed: '실패',
    failure: '실패',
    error: '오류',
    cancelled: '중단',
    canceled: '중단',
    running: '실행 중',
    pending: '대기 중',
    passed: '통과',
    pass: '통과',
    fail: '실패',
    skipped: '생략',
    disabled: '비활성화',
    enabled: '활성화',
    unavailable: '측정 불가',
    not_available: '측정 불가',
    not_evaluated: '미평가',
    not_configured: '미설정',
    unknown: '알 수 없음',
};

const loadModeLabels: Record<string, string> = {
    constant: '고정 부하',
    constant_vu: '고정 부하',
    constant_vus: '고정 부하',
    ramping: '점진적 부하',
    ramping_vu: '점진적 부하',
    ramping_vus: '점진적 부하',
    spike: '급증 부하',
    stress: '한계 부하',
    soak: '장시간 부하',
    arrival: '고정 유입률',
    ramping_arrival: '점진적 유입률',
    iterations: '반복 횟수 기반',
    constant_arrival_rate: '고정 유입률',
    ramping_arrival_rate: '점진적 유입률',
    shared_iterations: '공유 반복 실행',
    per_vu_iterations: 'VU별 반복 실행',
};

// 실제 백엔드 ThresholdEvaluation.checks의 키와 단위
const thresholdCheckLabels: Record<string, string> = {
    avg: '평균 응답 시간(ms)',
    p95: 'P95 응답 시간(ms)',
    p99: 'P99 응답 시간(ms)',
    failure_rate: 'HTTP 실패율(%)',
    dropped_iterations: '미실행 반복 횟수(회)',
    rps: '초당 요청 수(RPS)',
    tps: '초당 성공 트랜잭션 수(TPS)',
};

// CSV 전용 이력 부하 설명 한글화 (원본 JSON 유지)
function translateLoadLabel(value: unknown): unknown {
    if (typeof value !== 'string') return value;
    const prefixes: Record<string, string> = {
        'Ramping Arrival': '점진적 유입률',
        Arrival: '고정 유입률',
        Spike: '급증 부하',
        Stress: '한계 부하',
        Soak: '장시간 부하',
    };
    return value.replace(/^(Ramping Arrival|Arrival|Spike|Stress|Soak)(?=\s*·)/, key => prefixes[key]);
}

// 공통 객체 변환
const obj = (v: unknown): Record<string, unknown> =>
    v && typeof v === 'object'
        ? v as Record<string, unknown>
        : {};

// 허용된 필드만 추출
function pick(v: unknown, keys: readonly string[]) {
    const source = obj(v);

    return Object.fromEntries(
        keys
            .filter(k =>
                ['string', 'number', 'boolean'].includes(typeof source[k]) &&
                (
                    typeof source[k] !== 'number' ||
                    Number.isFinite(source[k])
                )
            )
            .map(k => [k, source[k]])
    );
}

// 유효한 숫자 집계 데이터만 추출
function counts(v: unknown) {
    return Object.fromEntries(
        Object.entries(obj(v)).filter(
            ([, n]) =>
                typeof n === 'number' &&
                Number.isFinite(n)
        )
    );
}

// 영문 상태값 및 유형 정규화
function normalizeKey(value: string): string {
    return value
        .trim()
        .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
        .replace(/[\s-]+/g, '_')
        .toLowerCase();
}

// CSV 전용 값 한글화
function translate(
    value: unknown,
    labels: Record<string, string>,
): unknown {
    if (typeof value !== 'string') {
        return value;
    }

    const key = normalizeKey(value);

    return Object.prototype.hasOwnProperty.call(labels, key)
        ? labels[key]
        : value;
}

// CSV 전용 Boolean 한글화
function formatCsvValue(value: unknown): unknown {
    if (typeof value === 'boolean') {
        return value ? '예' : '아니오';
    }

    return value;
}

// CSV 전용 객체 키 한글화
function translateObject(
    value: unknown,
    labels: Record<string, string>,
): Record<string, unknown> {
    return Object.fromEntries(
        Object.entries(obj(value)).map(([key, val]) => [
            Object.prototype.hasOwnProperty.call(labels, key)
                ? labels[key]
                : key,
            formatCsvValue(val),
        ])
    );
}

// JSON 및 CSV 공통 내보내기 데이터 추출
export function exportRecord(value: unknown, kind?: string) {
    const r = obj(value);
    const m = obj(r.metrics);
    const a = obj(m.httpAnalysis);
    const t = obj(r.thresholdEvaluation);

    return {
        ...pick(r, [
            'runId',
            'startedAt',
            'finishedAt',
            'loadLabel',
            'historySaved',
            'metricsAvailable',
            'success',
            'cancelled',
        ]),

        kind: kind ?? (
            typeof r.kind === 'string'
                ? r.kind
                : undefined
        ),

        status:
            typeof r.executionStatus === 'string'
                ? r.executionStatus
                : typeof r.status === 'string'
                    ? r.status
                    : undefined,

        executionEnvironment: r.executionEnvironment ? pick(r.executionEnvironment, Object.keys(environmentLabels)) : null,

        loadConfig: r.loadConfig
            ? pick(r.loadConfig, loadKeys)
            : null,

        thresholds: r.thresholds
            ? pick(r.thresholds, thresholdKeys)
            : null,

        metrics:
            r.metricsAvailable === false || !r.metrics
                ? null
                : {
                    ...pick(m, metricKeys),

                    httpAnalysis: m.httpAnalysis
                        ? {
                            statuses: counts(a.statuses),
                            errors: counts(a.errors),
                            steps: Object.fromEntries(
                                Object.entries(obj(a.steps))
                                    .map(([k, v]) => [k, counts(v)])
                            ),
                        }
                        : null,
                },

        thresholdEvaluation: r.thresholdEvaluation
            ? {
                ...pick(t, ['status']),

                checks: Array.isArray(t.checks)
                    ? t.checks.map(c =>
                        pick(c, [
                            'key',
                            'operator',
                            'target',
                            'actual',
                            'passed',
                        ])
                    )
                    : [],
            }
            : null,

        scenarioSteps: Array.isArray(r.scenarioSteps)
            ? r.scenarioSteps.map(s =>
                pick(s, [
                    'succeeded',
                    'http_failed',
                    'assertion_failed',
                    'extraction_failed',
                    'request_failed',
                    'skipped',
                ])
            )
            : null,

        cleanup: r.cleanupResult
            ? pick(r.cleanupResult, [
                'attempted',
                'success',
                'total',
                'deleted',
                'failed',
                'missingIdCount',
                'extractionErrorCount',
                'duplicateIdCount',
            ])
            : null,
    };
}

// CSV 전용 행 데이터 생성
function createCsvRow(
    record: ReturnType<typeof exportRecord>,
): Record<string, unknown> {
    const row: Record<string, unknown> = {};

    const source = obj(record);
    const metrics = obj(record.metrics);
    const loadConfig = obj(record.loadConfig);
    const thresholds = obj(record.thresholds);
    const evaluation = obj(record.thresholdEvaluation);
    const cleanup = obj(record.cleanup);
    const httpAnalysis = obj(metrics.httpAnalysis);

    // 1. 기본 실행 정보
    for (const [key, label] of Object.entries(basicLabels)) {
        let value = source[key];

        if (key === 'kind') {
            value = translate(value, testKindLabels);
        }

        if (key === 'status') {
            value = translate(value, statusLabels);
        }

        if (key === 'loadLabel') {
            value = translateLoadLabel(value);
        }

        row[label] = formatCsvValue(value);
    }

    for (const [key, label] of Object.entries(environmentLabels)) {
        row[label] = obj(record.executionEnvironment)[key];
    }

    // 2. 성능 측정 지표
    for (const key of metricKeys) {
        row[metricLabels[key]] = metrics[key];
    }

    // 3. 부하 테스트 설정
    for (const key of loadKeys) {
        let value = loadConfig[key];

        if (key === 'mode') {
            value = translate(value, loadModeLabels);
        }

        row[loadLabels[key]] = formatCsvValue(value);
    }

    // 4. 성능 기준 설정
    for (const key of thresholdKeys) {
        row[thresholdLabels[key]] =
            formatCsvValue(thresholds[key]);
    }

    // 5. 성능 기준 평가 결과
    row['성능 기준 평가 결과'] = translate(
        evaluation.status,
        statusLabels,
    );

    if (Array.isArray(evaluation.checks)) {
        row['성능 기준 상세 결과'] = evaluation.checks.map(check => {
            const c = obj(check);

            return {
                '측정 항목': translate(
                    c.key,
                    thresholdCheckLabels,
                ),
                '비교 연산자': c.operator,
                '목표값': c.target,
                '실제 측정값': c.actual,
                '통과 여부': formatCsvValue(c.passed),
            };
        });
    } else {
        row['성능 기준 상세 결과'] = null;
    }

    // 6. HTTP 상태 코드 및 오류 집계
    row['HTTP 상태 코드별 집계'] =
        httpAnalysis.statuses ?? null;

    row['HTTP 오류 유형별 집계'] =
        httpAnalysis.errors ?? null;

    row['단계별 HTTP 집계'] =
        httpAnalysis.steps ?? null;

    // 7. 시나리오 단계별 결과
    row['시나리오 단계별 결과'] =
        Array.isArray(record.scenarioSteps)
            ? record.scenarioSteps.map((step, index) => ({
                '단계': index + 1,
                ...translateObject(step, scenarioStepLabels),
            }))
            : null;

    // 8. 테스트 데이터 자동 정리 결과
    for (const [key, label] of Object.entries(cleanupLabels)) {
        row[label] = formatCsvValue(cleanup[key]);
    }

    return row;
}

// CSV 특수문자 및 Formula Injection 방지
export function csvCell(value: unknown): string {
    let s =
        value == null
            ? ''
            : typeof value === 'object'
                ? JSON.stringify(value)
                : String(value);

    if (
        typeof value !== 'number' &&
        /^[\s\u0000-\u001f]*[=+\-@]/.test(s)
    ) {
        s = "'" + s;
    }

    return '"' + s.replace(/"/g, '""') + '"';
}

// Standalone HTML: no scripts, external resources or raw request data.
export function escapeHtml(value: unknown): string {
    return String(value ?? '측정 없음').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
}
export function serializeHtmlReport(values: unknown[], kind?: string): string {
    const e = escapeHtml;
    const table = (rows: [string, unknown][]) => rows.length ? `<table><thead><tr><th>항목</th><th>결과</th></tr></thead><tbody>${rows.map(([k,v])=>`<tr><th scope="row">${e(k)}</th><td>${e(typeof v === 'object' && v !== null ? JSON.stringify(v) : v)}</td></tr>`).join('')}</tbody></table>` : '<p>측정 없음</p>';
    const sections = values.map((value,i)=>{
        const record = exportRecord(value,kind), row = createCsvRow(record);
        const m = obj(record.metrics);
        const cards = ['totalRequests','rps','avgResponseTime','p95ResponseTime','p99ResponseTime','failureRate'].map(k=>`<div class="metric"><span>${e(metricLabels[k])}</span><strong>${e(m[k])}</strong></div>`).join('');
        const monitoring = obj(value).monitoring as ArchivedRunMonitoring | undefined;
        const targets = monitoringPairs(monitoring).map(pair=>{
            const target = pair.a!;
            const entries = [...flattenMonitoring(target).values()].map(x=>[x.label,`${x.value} ${x.unit}`] as [string,unknown]);
            return `<h4>${e(pair.label)}</h4>${table([['수집 시도',target.attempts],['수집 실패',target.failures],...entries])}`;
        }).join('');
        const analysis = analyzeRunBottlenecks(monitoring,record.metrics,record.thresholdEvaluation?.status && typeof record.thresholdEvaluation.status==='string' ? {status:record.thresholdEvaluation.status}:undefined);
        const findings = analysis.findings.map(x=>`<li><strong>${e(x.severity)} · ${e(x.title)}</strong><p>${e(x.evidence)} — ${e(x.advice)}</p></li>`).join('');
        return `<article><h2>실행 ${i+1} · ${e(row['테스트 유형'])}</h2><div class="metrics">${cards}</div><h3>실행 상세 및 성능 기준</h3>${table(Object.entries(row))}<h3>서버 모니터링</h3>${targets||'<p>저장된 모니터링 데이터 없음</p>'}<h3>병목 분석</h3><p>평가 지표 ${e(analysis.observed)}개 · 수집 실패 ${e(analysis.failures)}회. 이상 징후는 원인 확정을 의미하지 않습니다.</p>${findings?`<ul>${findings}</ul>`:'<p>탐지된 규칙 없음 (미측정 지표는 평가하지 않음)</p>'}</article>`;
    }).join('');
    return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"><title>성능 테스트 보고서</title><style>body{font:15px/1.6 system-ui,sans-serif;color:#172334;background:#f1f5f9;margin:0}main{max-width:1100px;margin:auto;padding:24px}article{background:white;padding:24px;margin:20px 0;border:1px solid #dbe3ed;border-radius:10px}h1,h2,h3,h4{line-height:1.3}table{border-collapse:collapse;width:100%;table-layout:fixed}th,td{text-align:left;border-bottom:1px solid #dbe3ed;padding:8px;overflow-wrap:anywhere}th{width:36%;font-weight:600}thead{background:#e8eef5}.metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px}.metric{border:1px solid #dbe3ed;padding:12px;border-radius:6px}.metric span{display:block;font-size:13px}.metric strong{font-size:24px;overflow-wrap:anywhere}@media print{body{background:white}main{padding:0}article{border:0;padding:0;break-before:page}article:first-of-type{break-before:auto}tr,.metric{break-inside:avoid}thead{display:table-header-group}}</style></head><body><main><h1>성능 테스트 보고서</h1><p>생성 시각 (UTC): ${e(new Date().toISOString())} · ${values.length}건</p><p>선택된 실행 결과 기준. 요청 설정, 인증값 및 원본 로그는 포함하지 않습니다.</p>${sections||'<p>실행 결과 없음</p>'}</main></body></html>`;
}

// CSV / JSON 직렬화
export function serializeResults(
    values: unknown[],
    format: 'csv' | 'json' | 'html',
    kind?: string,
) {
    if (format === 'html') return serializeHtmlReport(values, kind);
    const records = values.map(v => exportRecord(v, kind));

    // JSON은 기존 영문 구조 유지
    if (format === 'json') {
        return JSON.stringify(
            {
                schemaVersion: 1,
                exportedAt: new Date().toISOString(),
                runs: records,
            },
            null,
            2,
        );
    }

    // CSV만 한글 컬럼 및 한글 상태값 적용
    const rows = records.map(createCsvRow);

    // 데이터가 없어도 동일한 컬럼 구조 유지
    const columns = Object.keys(
        rows[0] ?? createCsvRow(exportRecord({}))
    );

    return '\uFEFF' + [
        columns.map(csvCell).join(','),

        ...rows.map(row =>
            columns
                .map(column => csvCell(row[column]))
                .join(',')
        ),
    ].join('\r\n');
}

// CSV / JSON 파일 다운로드
export function downloadResults(
    values: unknown[],
    format: 'csv' | 'json' | 'html',
    kind?: string,
) {
    if (!values.length) {
        return;
    }

    const blob = new Blob(
        [serializeResults(values, format, kind)],
        {
            type: format === 'csv'
                ? 'text/csv;charset=utf-8'
                : format === 'html' ? 'text/html;charset=utf-8' : 'application/json;charset=utf-8',
        },
    );

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');

    a.href = url;

    const timestamp = new Date()
        .toISOString()
        .replace(/[:.]/g, '-');

    a.download = format === 'csv'
        ? `성능테스트-결과-${timestamp}.csv`
        : format === 'html' ? `test-report-${timestamp}.html` : `test-results-${timestamp}.json`;

    document.body.appendChild(a);

    try {
        a.click();
    } finally {
        a.remove();

        window.setTimeout(
            () => URL.revokeObjectURL(url),
            1000,
        );
    }
}
