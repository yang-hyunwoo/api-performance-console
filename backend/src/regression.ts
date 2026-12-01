const rules = [
 ['avgResponseTime','평균 응답 시간','relative',1,10], ['p95ResponseTime','P95 응답 시간','relative',1,10], ['p99ResponseTime','P99 응답 시간','relative',1,10], ['rps','RPS','relative',-1,10], ['successfulTps','성공 TPS','relative',-1,10], ['failureRate','HTTP 실패율','absolute',1,1], ['assertionFailureRate','응답 검증 실패율','absolute',1,1], ['droppedIterations','미실행 반복 횟수','absolute',1,1],
] as const;
const valid = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
export function evaluateRegression(before: object, after: object) {
 const a = before as Record<string,unknown>, b = after as Record<string,unknown>;
 const checks = rules.map(([key,label,mode,direction,limit]) => {
  const previous = a[key], current = b[key];
  const delta = valid(previous) && valid(current) ? current - previous : null;
  const percent = delta !== null && valid(previous) && previous > 0 ? delta / previous * 100 : null;
  const change = mode === 'relative' ? percent : delta;
  const verdict = change === null || !Number.isFinite(change) ? 'UNAVAILABLE' : change * direction >= limit - 1e-9 ? 'REGRESSION' : change * direction <= -limit + 1e-9 ? 'IMPROVED' : 'STABLE';
  return {key,label,mode,limit,previous:valid(previous)?previous:null,current:valid(current)?current:null,delta,percent:percent !== null && Number.isFinite(percent)?percent:null,verdict};
 });
 return {status: checks.some(c=>c.verdict==='REGRESSION')?'REGRESSION':checks.some(c=>c.verdict!=='UNAVAILABLE')?'NO_REGRESSION':'UNAVAILABLE',checks};
}
