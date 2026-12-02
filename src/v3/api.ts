import type {DB} from '../db.ts';
import {HttpError,requireValue} from '../security.ts';
import {authorizeV3,type V3Access} from './access.ts';
import {catalog,itemById} from './content.ts';
import {modes,nextV3Progress,v3Ready} from './store.ts';
type Input={db:DB;user:any;access?:V3Access;method:string;path:string;body:any;query?:URLSearchParams};
export async function learningV3(c:Input){
 const entitlement=authorizeV3(c.user,c.access),{db,method,path,body:b}=c;
 const allowed=(id:string)=>{const item=itemById.get(id);if(!item)throw new HttpError(404,'教材不存在');if(!entitlement.full&&!item.free)throw new HttpError(403,'沿用现有会员权限，不另收费');return item;};
 if(method==='GET'&&path==='/api/v3/access')return {...entitlement,ready:await v3Ready(db),ownerId:c.user.id,role:c.user.role,membership:c.user.membership,trialUntil:c.user.trial_until||null,additionalChargeCny:0,aiAvailable:false};
 if(method==='GET'&&path==='/api/v3/health')return {ok:await v3Ready(db)};
 if(method==='GET'&&path==='/api/v3/catalog')return {version:catalog.version,title:catalog.title,slogan:catalog.slogan,glossary:catalog.glossary,items:catalog.items.filter(i=>entitlement.full||i.free).map(({id,kind,english,chinese,stage,forms,supportOnly,links})=>({id,kind,english,chinese,stage,forms,supportOnly,links:links.filter(id=>entitlement.full||itemById.get(id)?.free)}))};
 if(method==='GET'&&path==='/api/v3/item'){
  const item=allowed(c.query?.get('id')||'');return {item:{...item,links:item.links.filter(id=>entitlement.full||itemById.get(id)?.free),examples:item.examples?.filter(id=>entitlement.full||itemById.get(id)?.free),turns:item.turns?.map(turn=>{const line=allowed(turn.itemId);return {...turn,english:line.english,chinese:line.chinese};})}};
 }
 if(method==='GET'&&path==='/api/v3/progress'){
  const progress=(await db.query('SELECT item_id,state,signals,next_review_at,mastery_streak,updated_at FROM v3_progress WHERE user_id=$1',[c.user.id])).rows.filter(p=>itemById.has(p.item_id)&&(entitlement.full||itemById.get(p.item_id)?.free));
  const state=(await db.query('SELECT last_item_id FROM v3_learning_state WHERE user_id=$1',[c.user.id])).rows[0];
  let saved:any;try{saved=JSON.parse(state?.last_item_id||'null');}catch{/* Legacy plain item IDs remain valid. */}
  const lastId=saved?.v===1?saved.item_id:state?.last_item_id;
  const visible=lastId&&itemById.has(lastId)&&(entitlement.full||itemById.get(lastId)?.free);
  return {ownerId:c.user.id,progress,lastItemId:visible?lastId:null,lastGuided:visible&&saved?.v===1?saved.guided:null};
 }
 if(method==='PUT'&&path==='/api/v3/resume'){
  allowed(b.item_id);
  if(b.guided!==undefined){requireValue(b.guided&&typeof b.guided.unit==='string'&&Number.isInteger(b.guided.step)&&b.guided.step>=0&&b.guided.step<6&&Number.isInteger(b.guided.index)&&b.guided.index>=0&&b.guided.index<200,'学习位置格式不正确');requireValue(allowed(b.guided.unit).kind==='expression','学习单元格式不正确');}
  const saved=b.guided?JSON.stringify({v:1,item_id:b.item_id,guided:b.guided}):b.item_id;
  await db.query('INSERT INTO v3_learning_state(user_id,last_item_id) VALUES($1,$2) ON CONFLICT(user_id) DO UPDATE SET last_item_id=$2,updated_at=now()',[c.user.id,saved]);return {ok:true};
 }
 if(method==='POST'&&path==='/api/v3/attempts'){
  allowed(b.item_id);requireValue(typeof b.request_id==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(b.request_id)&&modes.includes(b.mode)&&typeof b.succeeded==='boolean'&&[1,2,3].includes(b.variant_level??1),'练习结果格式不正确');
  await db.query('BEGIN');try{
   await db.query('INSERT INTO v3_learning_state(user_id) VALUES($1) ON CONFLICT DO NOTHING',[c.user.id]);await db.query('SELECT user_id FROM v3_learning_state WHERE user_id=$1 FOR UPDATE',[c.user.id]);
   const seen=(await db.query('SELECT item_id,mode,succeeded,variant_level FROM v3_attempts WHERE user_id=$1 AND request_id=$2',[c.user.id,b.request_id])).rows[0];
   if(seen){if(seen.item_id!==b.item_id||seen.mode!==b.mode||seen.succeeded!==b.succeeded||seen.variant_level!==(b.variant_level??1))throw new HttpError(409,'同一请求编号不能用于不同结果');await db.query('COMMIT');return {ok:true,replayed:true};}
   const previous=(await db.query('SELECT state,signals,next_review_at,mastery_streak FROM v3_progress WHERE user_id=$1 AND item_id=$2',[c.user.id,b.item_id])).rows[0];
   const next=nextV3Progress(previous,b.mode,b.succeeded);
   await db.query('INSERT INTO v3_attempts(user_id,request_id,item_id,mode,succeeded,variant_level) VALUES($1,$2,$3,$4,$5,$6)',[c.user.id,b.request_id,b.item_id,b.mode,b.succeeded,b.variant_level??1]);
   await db.query('INSERT INTO v3_progress(user_id,item_id,state,signals,next_review_at,mastery_streak) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(user_id,item_id) DO UPDATE SET state=$3,signals=$4,next_review_at=$5,mastery_streak=$6,updated_at=now()',[c.user.id,b.item_id,next.state,JSON.stringify(next.signals),next.next_review_at,next.mastery_streak]);
   await db.query('COMMIT');return {ok:true,progress:next};
  }catch(e){await db.query('ROLLBACK');throw e;}
 }
 if(path==='/api/v3/assist')return {available:false,reason:'尚未接入获准的AI服务。可以使用已审核教材和预设场景，不会产生模型调用。'};
 throw new HttpError(404,'Not found');
}
