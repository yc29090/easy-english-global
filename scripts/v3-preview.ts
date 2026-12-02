// Synthetic local-only preview. It never reads .env or DATABASE_URL.
import {PGlite} from '@electric-sql/pglite';
import {randomUUID} from 'node:crypto';
import {createApplication} from '../src/http.ts';
import {prepareDatabase} from '../src/setup.ts';
import {prepareV3} from '../src/v3/store.ts';
import {hashPassword} from '../src/security.ts';
import type {DB} from '../src/db.ts';
if(process.env.NODE_ENV==='production'||process.env.DATABASE_URL)throw new Error('V3 fixture refuses production or external databases');
const host='127.0.0.1',port=3200,engine=new PGlite();
const db:DB={query:async(sql,values)=>{if(!values&&sql.includes(';')){await engine.exec(sql);return {rows:[]};}const r=await engine.query(sql,values);return {rows:r.rows as any[],rowCount:r.affectedRows};}};
await prepareDatabase(db);await prepareV3(db);
// These are test-only fixture accounts in volatile memory, never production defaults.
for(const role of ['admin','user','guide'])await db.query('INSERT INTO users(id,email,password_hash,role) VALUES($1,$2,$3,$4)',[randomUUID(),'v3-'+role+'@example.invalid',await hashPassword('V3-fixture-only9!Example'),role==='guide'?'admin':role]);
const pool={query:db.query.bind(db),connect:async()=>({query:db.query.bind(db),release:()=>{}})};
const server=createApplication(pool,{production:false,appUrl:'http://'+host+':'+port,port,mockCheckout:false,mailProvider:'disabled',mailFrom:'',v3Access:'admin'},async()=>{});
server.listen(port,host,()=>console.log('V3 synthetic fixture ready on loopback; no production database, payments or mail.'));
for(const signal of ['SIGTERM','SIGINT'])process.on(signal,()=>{server.closeAllConnections();server.close(()=>{void engine.close().then(()=>process.exit(0));});});
