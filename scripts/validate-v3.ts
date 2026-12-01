import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {catalog,itemById} from '../src/v3/content.ts';
const audit=JSON.parse(await readFile(new URL('../data/v3/legacy-review.json',import.meta.url),'utf8'));
const keys=new Set();for(const row of audit.records){const key=row.version+':'+row.sourceId;if(keys.has(key)||!['retain','prioritize-replacement','reposition','retire'].includes(row.action)||!row.reason||(row.canonicalId&&!itemById.has(row.canonicalId)))throw new Error('Invalid legacy review inventory');keys.add(key);}
const counts=Object.fromEntries(['word','expression','pattern','scene'].map(kind=>[kind,catalog.items.filter(i=>i.kind===kind).length]));
console.log(JSON.stringify({v3:counts,variantModels:catalog.items.reduce((sum,i)=>sum+(i.variants?.length||0),0),legacyInventory:audit.records.length,pendingLegacyReview:audit.records.filter((r:any)=>r.review==='pending-individual-review').length,publication:'not approved for public release'}));

const legacy:any[]=[];
for(const file of ['data/curriculum.json','data/ogden/curriculum.json']){
 const bytes=await readFile(new URL('../'+file,import.meta.url));if(createHash('sha256').update(bytes).digest('hex')!==audit.sourceHashes[file])throw new Error('Legacy source changed; review inventory must be reconciled');
 const data=JSON.parse(bytes.toString());if(file.includes('/ogden/'))legacy.push(...data.items.map((i:any)=>'2.0:'+i.id));else legacy.push(...[...data.materials,...data.scenes,...data.dialogues].map((i:any)=>'1.0:'+i.id));
}
if(legacy.length!==keys.size||legacy.some(key=>!keys.has(key)))throw new Error('Legacy inventory coverage is incomplete');
