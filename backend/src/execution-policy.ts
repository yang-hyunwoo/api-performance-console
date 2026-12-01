import type { K6TestConfig } from './test-config.js';
import type { ScenarioStep } from './scenario.js';
import { buildStressStages } from './load-stages.js';

export class ExecutionPolicyError extends Error {}
type Policy = { environment: 'development'|'staging'|'production'; maxVus: number; maxSeconds: number; maxRate: number; allowDelete: boolean };
const defaults: Policy = {environment:'development',maxVus:1501,maxSeconds:3600,maxRate:10000,allowDelete:true};
const deny = (message:string): never => { throw new ExecutionPolicyError(message); };
function policies(raw: string|undefined): Map<string,Policy> {
    const result = new Map<string,Policy>();
    if (!raw) return result;
    try {
        const parsed: unknown = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw Error();
        for (const [origin, value] of Object.entries(parsed)) {
            const u = new URL(origin);
            if (!['http:','https:'].includes(u.protocol) || u.origin !== origin || !value || typeof value !== 'object' || Array.isArray(value)) throw Error();
            const p = value as Policy;
            if (!['development','staging','production'].includes(p.environment) || typeof p.allowDelete !== 'boolean' || ![[p.maxVus,1501],[p.maxSeconds,3600],[p.maxRate,10000]].every(([v,max])=>Number.isInteger(v)&&v>=1&&v<=max)) throw Error();
            result.set(origin,p);
        }
    } catch { deny('서버 실행 정책 설정이 올바르지 않습니다. K6_EXECUTION_POLICIES를 확인해주세요.'); }
    return result;
}
const seconds = (v:string) => parseInt(v,10)*(v.endsWith('m')?60:1);
export function plannedSeconds(c: K6TestConfig): number {
    if(c.method==='DELETE') return 180;
    if(['constant','soak','arrival'].includes(c.loadMode)) return seconds(c.duration);
    if(c.loadMode==='stress') return buildStressStages(c.vus,c.rampUpDuration,c.holdDuration,c.rampDownDuration).reduce((sum,s)=>sum+seconds(s.duration),0);
    if(c.loadMode==='spike') return 2+seconds(c.holdDuration);
    return seconds(c.rampUpDuration)+seconds(c.holdDuration)+seconds(c.rampDownDuration);
}
export function enforceExecutionPolicy(c: K6TestConfig, steps?: ScenarioStep[], raw=process.env.K6_EXECUTION_POLICIES): void {
    const configured=policies(raw);
    const resolve=(address:string): Policy=>{
        const u=new URL(address);
        const p=configured.get(u.origin) ?? (['localhost','127.0.0.1','[::1]'].includes(u.hostname)?defaults:undefined);
        if(!p) return deny(`실행 정책이 등록되지 않은 서버입니다: ${u.origin}`);
        if(p.environment==='production') return deny(`운영 환경 부하 테스트는 차단됩니다: ${u.origin}`);
        return p;
    };
    const base=resolve(c.baseUrl);
    const arrival=c.loadMode==='arrival'||c.loadMode==='ramping-arrival';
    const vus=arrival?(c.maxVus??200):c.vus;
    const rate=arrival?(c.arrivalRate??100):0;
    const duration=plannedSeconds(c);
    const targets=[{baseUrl:c.baseUrl,method:c.method},...(steps??[])];
    for(const target of targets){
        const origin=target.baseUrl??c.baseUrl;
        const p=resolve(origin);
        if(p.environment!==base.environment) deny('서로 다른 환경의 테스트 서버를 혼용할 수 없습니다.');
        if(vus>p.maxVus||duration>p.maxSeconds||rate>p.maxRate) deny(`서버 부하 제한 초과: ${new URL(origin).origin} (최대 VU ${p.maxVus}, 예정 시간 ${p.maxSeconds}초, 유입률 ${p.maxRate}회/초)`);
        if((target.method==='DELETE'||(c.method==='POST'&&c.autoCleanup))&&!p.allowDelete) deny('이 서버에서는 DELETE 및 자동 데이터 정리가 허용되지 않습니다.');
    }
    for(const origin of [c.autoLogin?.baseUrl,c.sessionLogin?.baseUrl,c.sessionLogin?.csrfBaseUrl,c.csrf?.baseUrl,...(c.csrf?.targetOrigins??[])]){
        if(origin && resolve(origin).environment!==base.environment) deny('테스트 서버와 인증·CSRF 서버의 환경이 일치하지 않습니다.');
    }
}
