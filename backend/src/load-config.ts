import { buildStressStages } from "./load-stages.js";
import type { K6TestConfig } from "./test-config.js";
export type LoadConfig = Pick<K6TestConfig,"vus"|"duration"|"loadMode"|"arrivalStartRate"|"arrivalRate"|"maxVus"|"rampUpDuration"|"holdDuration"|"rampDownDuration"|"sleepSeconds">;
export function parseLoadConfig(raw: Record<string,unknown>): LoadConfig {
 const {vus,duration,loadMode="constant",arrivalStartRate=10,arrivalRate=100,maxVus=200,rampUpDuration="30s",holdDuration="30s",rampDownDuration="30s",sleepSeconds=0}=raw;
 const integer=(v:unknown,min:number,max:number)=>typeof v==="number" && Number.isInteger(v)&&v>=min&&v<=max;
 const short=["10s","30s","1m","3m"];
 if (!integer(vus,1,1501)||!['constant','ramping','spike','stress','soak','arrival','ramping-arrival'].includes(String(loadMode))||typeof loadMode!=="string"||typeof duration!=="string"||!(loadMode==="soak"?["15m","30m","60m"]:short).includes(duration)||![rampUpDuration,holdDuration,rampDownDuration].every(v=>typeof v==="string"&&short.includes(v))||typeof sleepSeconds!=="number"||!Number.isFinite(sleepSeconds)||sleepSeconds<0||sleepSeconds>10) throw new Error("부하 설정을 확인해주세요.");
 const arrival=loadMode==="arrival"||loadMode==="ramping-arrival";
 if(arrival&&(!integer(arrivalRate,1,10000)||!integer(maxVus,Number(vus),1501)||sleepSeconds!==0)) throw new Error("유입률 및 VU 설정을 확인해주세요.");
 if(loadMode==="ramping-arrival"&&!integer(arrivalStartRate,0,Number(arrivalRate))) throw new Error("시작 유입률을 확인해주세요.");
 return {vus,duration,loadMode,rampUpDuration,holdDuration,rampDownDuration,sleepSeconds,...(arrival?{arrivalRate,maxVus,...(loadMode==="ramping-arrival"?{arrivalStartRate}:{})}:{})} as LoadConfig;
}
export function buildLoadOptions({vus,duration,loadMode,rampUpDuration,holdDuration,rampDownDuration,arrivalStartRate=10,arrivalRate=100,maxVus=200}: LoadConfig) {
 if(loadMode==="constant"||loadMode==="soak") return {vus,duration};
 const stages=[{duration:rampUpDuration,target:arrivalRate},{duration:holdDuration,target:arrivalRate},{duration:rampDownDuration,target:0}];
 if(loadMode==="arrival") return {scenarios:{load_test:{executor:"constant-arrival-rate",rate:arrivalRate,timeUnit:"1s",duration,preAllocatedVUs:vus,maxVUs:maxVus,gracefulStop:"5s"}}};
 if(loadMode==="ramping-arrival") return {scenarios:{load_test:{executor:"ramping-arrival-rate",startRate:arrivalStartRate,timeUnit:"1s",preAllocatedVUs:vus,maxVUs:maxVus,stages,gracefulStop:"5s"}}};
 return {scenarios:{load_test:{executor:"ramping-vus",startVUs:0,stages:loadMode==="stress"?buildStressStages(vus,rampUpDuration,holdDuration,rampDownDuration):[{duration:loadMode==="spike"?"1s":rampUpDuration,target:vus},{duration:holdDuration,target:vus},{duration:loadMode==="spike"?"1s":rampDownDuration,target:0}],gracefulRampDown:"5s",gracefulStop:"5s"}}};
}
