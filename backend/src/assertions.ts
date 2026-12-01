export type Assertion = { kind: 'status'; value: number } | { kind: 'exists'; path: string } | { kind: 'equals'; path: string; value: string | number | boolean | null };
export function parseAssertions(raw: unknown): Assertion[] {
    if (raw === undefined) return [];
    if (!Array.isArray(raw) || raw.length > 20) throw new Error('응답 검증은 최대 20개입니다.');
    return raw.map((r): Assertion => {
        if (!r || typeof r !== 'object') throw new Error('응답 검증 설정 오류');
        if (r.kind === 'status' && Number.isInteger(r.value) && r.value >= 100 && r.value <= 599) return {kind:'status',value:r.value};
        if ((r.kind === 'exists' || r.kind === 'equals') && typeof r.path === 'string' && r.path.length <= 256 && /^[\w$]+(?:\.[\w$]+)*$/.test(r.path)) {
            if (r.kind === 'exists') return {kind:'exists',path:r.path};
            if (r.value === null || typeof r.value === 'boolean' || (typeof r.value === 'number' && Number.isFinite(r.value)) || (typeof r.value === 'string' && r.value.length <= 1024)) return {kind:'equals',path:r.path,value:r.value};
        }
        throw new Error('응답 검증 설정 오류');
    });
}
export const assertionScript = `
const assertionPassed = new Counter('assertion_passed');
const assertionFailed = new Counter('assertion_failed');
function validateResponse(response, rules) {
    let json, parsed = false, attempted = false, ok = true;
    for (const rule of rules) {
        let passed = false;
        if (rule.kind === 'status') passed = response.status === rule.value;
        else {
            if (!attempted) { attempted = true; try { json = response.json(); parsed = true; } catch (_) {} }
            let value = json, exists = parsed;
            for (const key of rule.path.split('.')) {
                if (!exists || value === null || typeof value !== 'object' || !Object.prototype.hasOwnProperty.call(value,key)) { exists = false; break; }
                value = value[key];
            }
            passed = exists && (rule.kind === 'exists' || value === rule.value);
        }
        (passed ? assertionPassed : assertionFailed).add(1);
        if (!passed) ok = false;
    }
    return ok;
}
`;
