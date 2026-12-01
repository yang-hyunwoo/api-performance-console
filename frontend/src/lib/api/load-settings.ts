export type LoadMode = "constant" | "ramping" | "spike" | "stress" | "soak" | "arrival" | "ramping-arrival";
export interface ConstantLoadSettings { vus: number | string; duration: string; sleepSeconds: number }
export interface RampingLoadSettings { mode: LoadMode; rampUpDuration: string; holdDuration: string; rampDownDuration: string; durationSeconds: number; onModeChange: (mode: LoadMode) => void; onRampUpChange: (value: string) => void; onHoldChange: (value: string) => void; onRampDownChange: (value: string) => void }
export const LOAD_DURATIONS = [{value:"10s",label:"10초"},{value:"30s",label:"30초"},{value:"1m",label:"1분"},{value:"3m",label:"3분"}] as const;
export const SOAK_DURATIONS = [{value:"15m",label:"15분"},{value:"30m",label:"30분"},{value:"60m",label:"1시간"}] as const;
export const LOAD_SLEEP_SECONDS = [0,0.5,1,2,3,5,10] as const;

export interface SavedLoadConfig { vus:number; duration:string; loadMode:LoadMode; rampUpDuration:string; holdDuration:string; rampDownDuration:string; sleepSeconds:number; arrivalStartRate?:number; arrivalRate?:number; maxVus?:number }
export function normalizeSavedLoad(x: Partial<SavedLoadConfig>): SavedLoadConfig {
 const mode=x.loadMode??"constant";
 const arrival=mode==="arrival"||mode==="ramping-arrival";
 return {vus:x.vus!,duration:x.duration!,loadMode:mode,rampUpDuration:x.rampUpDuration??"30s",holdDuration:x.holdDuration??"30s",rampDownDuration:x.rampDownDuration??"30s",sleepSeconds:arrival?0:x.sleepSeconds??0,...(arrival?{arrivalRate:x.arrivalRate,maxVus:x.maxVus}:{}),...(mode==="ramping-arrival"?{arrivalStartRate:x.arrivalStartRate}:{})};
}
export function validSavedLoad(x: SavedLoadConfig): boolean {
 const int=(v:unknown,min:number,max:number)=>typeof v==="number"&&Number.isInteger(v)&&v>=min&&v<=max;
 const short=LOAD_DURATIONS.map(v=>v.value as string);
 const arrival=x.loadMode==="arrival"||x.loadMode==="ramping-arrival";
 return ["constant","ramping","spike","stress","soak","arrival","ramping-arrival"].includes(x.loadMode)&&int(x.vus,1,1501)&&(x.loadMode==="soak"?SOAK_DURATIONS.map(v=>v.value as string):short).includes(x.duration)&&[x.rampUpDuration,x.holdDuration,x.rampDownDuration].every(v=>short.includes(v))&&Number.isFinite(x.sleepSeconds)&&x.sleepSeconds>=0&&x.sleepSeconds<=10&&(!arrival||(int(x.arrivalRate,1,10000)&&int(x.maxVus,x.vus,1501)&&x.sleepSeconds===0))&&(x.loadMode!=="ramping-arrival"||int(x.arrivalStartRate,0,x.arrivalRate!));
}
