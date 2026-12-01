export type TestRef={kind:'single'|'scenario';id:string};
export type Collection={id:string;projectId:string;name:string;stopOnFailure:boolean;items:TestRef[]};
export type Outcome={status:'passed'|'failed'|'cancelled';runId?:string};
export type CollectionRun={id:string;collectionId:string;projectId:string;name:string;startedAt:string;finishedAt?:string;items:TestRef[];stopOnFailure:boolean;results:Outcome[]};
const key='api-performance:collections:v1', historyKey=key+':runs';
export function cleanCollection(x:Collection):Collection {
 if(!x||typeof x.id!=='string'||!x.id||typeof x.projectId!=='string'||!x.projectId||typeof x.name!=='string'||!x.name.trim()||x.name.length>120||typeof x.stopOnFailure!=='boolean'||!Array.isArray(x.items)||x.items.length>100||x.items.some(i=>!i||!['single','scenario'].includes(i.kind)||typeof i.id!=='string'||!i.id))throw Error('Collection 설정이 올바르지 않습니다.');
 return {id:x.id,projectId:x.projectId,name:x.name.trim(),stopOnFailure:x.stopOnFailure,items:x.items.map(({kind,id})=>({kind,id}))};
}
export function readCollections():Collection[]{try{return (JSON.parse(localStorage.getItem(key)??'[]') as Collection[]).map(cleanCollection);}catch{return [];}}
export function writeCollections(xs:Collection[]){localStorage.setItem(key,JSON.stringify(xs.map(cleanCollection)));}
export function readCollectionRuns():CollectionRun[]{try{const x=JSON.parse(localStorage.getItem(historyKey)??'[]');return Array.isArray(x)?x:[];}catch{return [];}}
export function saveCollectionRun(run:CollectionRun){localStorage.setItem(historyKey,JSON.stringify([run,...readCollectionRuns().filter(x=>x.id!==run.id)].slice(0,100)));}
export function outcome(r:{runId?:string;success?:boolean;executionStatus?:string;cancelled?:boolean;thresholdEvaluation?:{status:string};metrics?:{failureRate?:number;assertionFailed?:number}}):Outcome{return {runId:r.runId,status:r.cancelled||r.executionStatus==='cancelled'?'cancelled':r.executionStatus!=='completed'||r.success===false||['FAIL','UNAVAILABLE'].includes(r.thresholdEvaluation?.status??'')||(r.metrics?.failureRate??0)>0||(r.metrics?.assertionFailed??0)>0?'failed':'passed'};}
export function advance(run:CollectionRun,result:Outcome):CollectionRun{if(run.finishedAt||run.results.length>=run.items.length)throw Error('종료된 Collection 실행입니다.');const results=[...run.results,result];return {...run,results,finishedAt:results.length===run.items.length||result.status==='cancelled'||(run.stopOnFailure&&result.status==='failed')?new Date().toISOString():undefined};}
