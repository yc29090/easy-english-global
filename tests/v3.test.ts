import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {catalog,validateV3} from '../src/v3/content.ts';
import {authorizeV3,v3Access} from '../src/v3/access.ts';
import {prepareV3,v3Ready,nextV3Progress,modes} from '../src/v3/store.ts';
import {learningV3} from '../src/v3/api.ts';
import {prepareDatabase} from '../src/setup.ts';
import {createApplication} from '../src/http.ts';
import {api} from '../src/api.ts';
import {digest,hashPassword} from '../src/security.ts';
import {isolatedDatabase} from './test-db.ts';
test('V3 editorial models are bilingual, canonical, linked and keep complex levels optional',()=>{
 assert.equal(catalog.items.filter(i=>i.kind==='word'&&!i.supportOnly).length,70);assert.equal(catalog.items.filter(i=>i.kind==='expression').length,40);
 const water=catalog.items.find(i=>i.id==='v3-e-water')!;assert.equal(water.english,'I want water.');assert.ok(water.shortForms?.includes('Water, please.'));assert.equal(catalog.items.find(i=>i.id==='v3-e-go')!.english,"Let's go.");assert.ok(catalog.items.some(i=>i.english==='play'));
 for(const item of catalog.items){assert.ok(item.review.reviewer);assert.ok(item.reason);if(item.kind==='expression')assert.ok(item.variants!.every(v=>v.english&&v.chinese));if(item.free&&item.kind==='scene')for(const turn of item.turns!)assert.equal(catalog.items.find(i=>i.id===turn.itemId)?.free,true);}
 const bad=structuredClone(catalog);bad.items[0].links=['nonexistent'];assert.throws(()=>validateV3(bad),/relation/);
});
test('V3 reused modern vocabulary includes all 850 core words and 18 operators',async()=>{
 const core=JSON.parse(await readFile(new URL('../data/ogden/curriculum.json',import.meta.url),'utf8'));
 const words=new Set(catalog.items.filter(i=>i.kind==='word').map(i=>i.english.toLowerCase()));
 assert.equal(core.items.filter((i:any)=>i.kind==='word'&&words.has(i.english.toLowerCase())).length,850);
 for(const word of ['come','get','give','go','keep','let','make','put','seem','take','be','do','have','say','see','send','may','will'])assert.ok(words.has(word));
});
test('V3 gates are closed by default and independent from membership levels',()=>{
 assert.equal(v3Access({}),'off');assert.throws(()=>v3Access({V3_ACCESS:'public'}),/owner acceptance/);
 assert.equal(v3Access({V3_ACCESS:'public',V3_RELEASE_ACCEPTED:'true'}),'public');
 const admin={role:'admin',membership:'free'};assert.throws(()=>authorizeV3(admin),e=>(e as any).status===404);assert.throws(()=>authorizeV3(null,'admin'),e=>(e as any).status===401);
 for(const membership of ['free','trial','lifetime'])assert.throws(()=>authorizeV3({role:'user',membership},'admin'),e=>(e as any).status===403);
 assert.equal(authorizeV3(admin,'admin').full,true);assert.equal(admin.membership,'free');
 assert.equal(authorizeV3({role:'user',membership:'trial',trial_until:'2000-01-01'},'public').full,false);assert.equal(authorizeV3({role:'user',membership:'trial',trial_until:'2099-01-01'},'public').full,true);assert.equal(authorizeV3({role:'user',membership:'lifetime'},'public').full,true);
});
test('V3 mastery needs all four outcomes; failure and long absence retain review',()=>{
 let p:any;const now=Date.now();for(const mode of modes){p=nextV3Progress(p,mode,true,now);if(mode!=='express')assert.notEqual(p.state,'mastered');}
 assert.equal(p.state,'mastered');assert.equal(p.mastery_streak,1);assert.equal(nextV3Progress(p,'listen',true,now).mastery_streak,1);
 const failed=nextV3Progress(p,'express',false,now);assert.equal(failed.state,'review');assert.equal(nextV3Progress(failed,'listen',true,now).state,'review');
 assert.equal(nextV3Progress(p,'listen',true,Date.parse(p.next_review_at)+1).state,'learning');
});
test('V3 real DB/HTTP isolation: assets, APIs, idempotency, replay, old records and membership stay protected',async()=>{
 const {db,cleanup}=await isolatedDatabase();let server:ReturnType<typeof createApplication>|undefined;
 try{
  await prepareDatabase(db);assert.equal(await v3Ready(db),false);await prepareV3(db);await prepareV3(db);assert.equal(await v3Ready(db),true);
  const users:any[]=[];const password='V3-integration-only9!Example';
  for(const [role,membership] of [['admin','free'],['admin','lifetime'],['user','lifetime'],['user','trial'],['user','free']]){const id=randomUUID();const user=(await db.query("INSERT INTO users(id,email,password_hash,role,membership,trial_until) VALUES($1,$2,$3,$4,$5,now()+interval '5 days') RETURNING *",[id,id+'@example.invalid',await hashPassword(password),role,membership])).rows[0];const raw=randomUUID();await db.query("INSERT INTO sessions VALUES($1,$2,now()+interval '1 day')",[digest(raw),id]);users.push({...user,raw});}
  const owner=users[0];const material=(await db.query('SELECT id FROM materials LIMIT 1')).rows[0].id;await db.query("INSERT INTO progress(user_id,material_id,status,next_review_at) VALUES($1,$2,'mastered',now()+interval '5 days')",[owner.id,material]);
  await db.query("INSERT INTO ogden_items(id,kind,version,payload,review_status) VALUES('v3-test-old-word','word',1,'{}','draft')");await db.query("INSERT INTO ogden_progress(user_id,item_id,status,next_review_at) VALUES($1,'v3-test-old-word','learned',now())",[owner.id]);
  await db.query('INSERT INTO orders(id,user_id) VALUES($1,$2)',[randomUUID(),owner.id]);
  const snapshots=async()=>{const result:any={};for(const table of ['users','orders','progress','ogden_progress','materials','scenes','curriculum_dialogues'])result[table]=(await db.query('SELECT * FROM '+table+' ORDER BY 1')).rows;return JSON.stringify(result);};
  const before=await snapshots();
  const config={production:true,appUrl:'http://localhost',port:3200,mockCheckout:false,manualPayment:false,mailProvider:'disabled' as const,mailFrom:'',v3Access:'admin' as 'off'|'admin'|'public'};
  const pool={query:db.query.bind(db),connect:async()=>({query:db.query.bind(db),release:()=>{}})};server=createApplication(pool,config,async()=>{});
  await new Promise<void>(r=>server!.listen(0,'127.0.0.1',r));const address=server.address();assert.ok(address&&typeof address!=='string');const base='http://127.0.0.1:'+address.port;config.appUrl=base;
  const get=(path:string,user?:any,headers:any={})=>fetch(base+path,{headers:{...(user?{Cookie:'ee_session='+user.raw}:{}),...headers},redirect:'manual'});
  const write=(path:string,user:any,body:any)=>fetch(base+path,{method:'POST',headers:{Origin:base,'Content-Type':'application/json',Cookie:'ee_session='+user.raw},body:JSON.stringify(body)});
  for(const path of ['/v3','/v3/app.js','/v3/speech.js','/v3/styles.css','/api/v3/access','/api/v3/catalog','/api/v3/progress']){assert.equal((await get(path)).status,path==='/v3'?302:401,path);for(const user of users.slice(2))assert.equal((await get(path,user)).status,403,path);assert.equal((await get(path,owner)).status,200,path);}
  const entry=await get('/v3');assert.equal(entry.headers.get('location'),'/?version=classic&login=1&next=v3');assert.match(await(await get('/v3',users[2])).text(),/3.0目前仅供管理员测试/);
  const login=await write('/api/auth/login',owner,{email:owner.email,password});assert.equal(login.status,200);const newSession=login.headers.get('set-cookie')!.split(';')[0];assert.equal((await fetch(base+'/v3',{headers:{Cookie:newSession}})).status,200);
  const savedPosition={item_id:'v3-w-want',guided:{unit:'v3-e-water',step:0,index:1}};
  const putResume=(user:any,body:any)=>fetch(base+'/api/v3/resume',{method:'PUT',headers:{Origin:base,'Content-Type':'application/json',Cookie:'ee_session='+user.raw},body:JSON.stringify(body)});
  assert.equal((await putResume(owner,savedPosition)).status,200);
  assert.deepEqual((await(await get('/api/v3/progress',owner)).json()).lastGuided,savedPosition.guided);
  assert.equal((await(await get('/api/v3/progress',users[1])).json()).lastGuided,null);
  assert.equal((await putResume(owner,{...savedPosition,guided:{...savedPosition.guided,step:6}})).status,400);
  assert.equal((await(await get('/api/v3/progress',owner)).json()).progress.length,0);
  assert.equal((await get('/v3/guided.js',users[2])).status,403);
  const response=await get('/api/v3/catalog',owner);assert.equal((await get('/api/v3/catalog',owner,{'If-None-Match':response.headers.get('etag')})).status,304);
  const attempt={request_id:randomUUID(),item_id:'v3-e-water',mode:'listen',succeeded:true,variant_level:1};
  assert.equal((await write('/api/v3/attempts',users[2],{...attempt,role:'admin'})).status,403);assert.equal((await write('/api/v3/attempts',owner,{...attempt,item_id:material})).status,404);
  for(const mode of modes){const request={...attempt,mode,request_id:randomUUID(),user_id:users[1].id,state:'mastered'};assert.equal((await write('/api/v3/attempts',owner,request)).status,200);assert.equal((await write('/api/v3/attempts',owner,request)).status,200);assert.equal((await write('/api/v3/attempts',owner,{...request,succeeded:false})).status,409);}
  const stored=(await (await get('/api/v3/progress',owner)).json()).progress;assert.equal(stored.length,1);assert.equal(stored[0].state,'mastered');assert.equal((await db.query('SELECT count(*)::int AS n FROM v3_attempts')).rows[0].n,4);
  assert.equal((await (await get('/api/v3/progress',users[1])).json()).progress.length,0);await prepareV3(db);assert.deepEqual((await (await get('/api/v3/progress',owner)).json()).progress,stored);
  assert.equal((await write('/api/orders/confirm',owner,{id:randomUUID()})).status,403);
  config.v3Access='public';for(const user of users.slice(2))assert.equal((await get('/api/v3/catalog',user)).status,200);assert.equal((await get('/api/v3/item?id=v3-e-email',users[4])).status,403);assert.equal((await get('/api/v3/item?id=v3-e-email',users[2])).status,200);assert.equal((await get('/api/v3/item?id=v3-s-restaurant',users[4])).status,200);assert.equal((await get('/')).status,302);
  config.v3Access='admin';await db.query('DELETE FROM v3_schema WHERE version=1');assert.equal((await get('/health')).status,200,'Preview failures cannot take down the original service');assert.equal((await (await get('/api/v3/health',owner)).json()).ok,false);await db.query('INSERT INTO v3_schema(version) VALUES(1)');
  config.v3Access='off';assert.equal((await get('/v3',owner)).status,404);assert.equal((await get('/api/v3/catalog',owner)).status,404);assert.equal((await get('/')).status,200);assert.equal((await get('/health')).status,200);
  assert.equal(await snapshots(),before,'No original user, membership, order, curriculum or legacy progress may change');
 }finally{if(server){server.closeAllConnections();await new Promise<void>(r=>server!.close(()=>r()));}await cleanup();}
});
test('real PostgreSQL concurrent V3 results count once and preserve independent competency signals',{skip:!process.env.TEST_DATABASE_URL&&'Requires independent PostgreSQL connections; covered by existing CI'},async()=>{
 const {db,cleanup}=await isolatedDatabase();const {default:pg}=await import('pg');const pool=new pg.Pool({connectionString:process.env.TEST_DATABASE_URL,max:3});
 try{
  await prepareDatabase(db);await prepareV3(db);const schema=(await db.query('SELECT current_schema() AS name')).rows[0].name;assert.match(schema,/^ee_runtime_[a-f0-9]+$/);
  const user=(await db.query("INSERT INTO users(id,email,password_hash,role) VALUES($1,$2,'not-a-login-credential','admin') RETURNING *",[randomUUID(),randomUUID()+'@example.invalid'])).rows[0];
  async function save(body:any){const client=await pool.connect();try{await client.query('SET search_path TO '+schema);return await learningV3({db:client,user,access:'admin',method:'POST',path:'/api/v3/attempts',body});}finally{client.release();}}
  const body={request_id:randomUUID(),item_id:'v3-e-water',mode:'listen',succeeded:true};await Promise.all([save(body),save(body),save(body)]);
  assert.equal((await db.query('SELECT count(*)::int AS n FROM v3_attempts')).rows[0].n,1);
  await Promise.all(['understand','shadow','express'].map(mode=>save({...body,mode,request_id:randomUUID()})));
  const result=(await db.query('SELECT state,signals FROM v3_progress WHERE user_id=$1',[user.id])).rows[0];assert.equal(result.state,'mastered');assert.ok(modes.every(mode=>result.signals[mode]===true));assert.equal((await db.query('SELECT count(*)::int AS n FROM v3_attempts')).rows[0].n,4);
 }finally{await pool.end();await cleanup();}
});
