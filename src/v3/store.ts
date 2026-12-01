import {readFile} from 'node:fs/promises';
import type {DB} from '../db.ts';
export async function prepareV3(db:DB){
 await db.query('BEGIN');try{await db.query('SELECT pg_advisory_xact_lock(684013230)');await db.query(await readFile(new URL('../../db/v3/001_learning.sql',import.meta.url),'utf8'));await db.query('COMMIT');}catch(e){await db.query('ROLLBACK');throw e;}
}
export async function v3Ready(db:DB){try{return (await db.query("SELECT version FROM v3_schema WHERE version=1 AND to_regclass('v3_progress') IS NOT NULL AND to_regclass('v3_attempts') IS NOT NULL AND to_regclass('v3_learning_state') IS NOT NULL")).rows.length===1;}catch{return false;}}
export const modes=['listen','understand','shadow','express'] as const;
export function nextV3Progress(previous:any,mode:string,succeeded:boolean,now=Date.now()){
 const restart=previous?.state==='mastered'&&Date.parse(previous.next_review_at)<=now;
 const signals={...(restart?{}:previous?.signals||{}),[mode]:succeeded};
 const failed=Object.values(signals).some(value=>value===false);
 const mastered=!failed&&modes.every(key=>signals[key]===true);
 // A fresh review cycle needs all four self-reports again. Rapid taps cannot extend mastery intervals.
 const prior=previous?.mastery_streak||0;
 const streak=failed?0:mastered?Math.min(Math.max(1,prior+(previous?.state==='mastered'&&!restart?0:1)),5):prior;
 const minutes=failed?10:mastered?Math.min(3*2**(streak-1),30)*1440:1440;
 return {state:failed?'review':mastered?'mastered':'learning',signals,mastery_streak:streak,next_review_at:new Date(now+minutes*60000).toISOString()};
}
