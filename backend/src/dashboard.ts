import { getDatabase } from './history-database.js';
import { readProjects } from './projects.js';
export function dashboard(project:string,days:number,now=new Date()) {
 if(![7,30,90,365].includes(days)||!(project==='all'||project==='unassigned'||/^[a-f0-9-]{36}$/i.test(project)))throw Error('Invalid filter');
 const db=getDatabase(), since=new Date(now.getTime()-days*86400000).toISOString(), until=now.toISOString();
 const where='finished_at >= ? AND finished_at <= ?'+(project==='all'?'':project==='unassigned'?' AND project_id IS NULL':' AND project_id = ?');
 const args=[since,until,...(project==='all'||project==='unassigned'?[]:[project])];
 const safe=(field:string)=>`CASE WHEN json_valid(${field}) THEN ${field} ELSE '{}' END`;
 const metric=(key:string)=>`CASE WHEN status='completed' AND json_type(${safe('metrics')},'$.${key}') IN ('integer','real') AND json_extract(${safe('metrics')},'$.${key}')>=0 THEN json_extract(${safe('metrics')},'$.${key}') END`;
 const verdict=`json_extract(${safe('threshold_evaluation')},'$.status')`;
 const aggregate=`count(*) AS total, count(CASE WHEN status='completed' THEN 1 END) AS completed,count(CASE WHEN status='error' THEN 1 END) AS errors,count(CASE WHEN status='cancelled' THEN 1 END) AS cancelled,count(CASE WHEN status='completed' AND ${verdict}='PASS' THEN 1 END) AS passed,count(CASE WHEN status='completed' AND ${verdict}='FAIL' THEN 1 END) AS failed,avg(${metric('rps')}) AS rps,avg(${metric('p95ResponseTime')}) AS p95`;
 const summary=db.prepare(`SELECT ${aggregate} FROM test_runs WHERE ${where}`).get(...args);
 const trend=db.prepare(`SELECT substr(finished_at,1,10) AS day,${aggregate} FROM test_runs WHERE ${where} GROUP BY day ORDER BY day`).all(...args);
 const recent=db.prepare(`SELECT run_id AS runId,project_id AS projectId,kind,status,finished_at AS finishedAt,${metric('rps')} AS rps,${metric('p95ResponseTime')} AS p95 FROM test_runs WHERE ${where} ORDER BY finished_at DESC,id DESC LIMIT 10`).all(...args);
 const names=new Map<string,string>();for(const raw of readProjects().projects){const p=raw as {id:string;name:string};names.set(p.id,p.name);}
 for(const row of db.prepare('SELECT DISTINCT project_id FROM test_runs WHERE project_id IS NOT NULL').all()){const id=String(row.project_id);if(!names.has(id))names.set(id,`삭제된 프로젝트 (${id})`);}
 return {summary,trend,recent,projects:Array.from(names,([id,name])=>({id,name}))};
}
