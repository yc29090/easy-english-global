import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
export type V3Item={id:string;kind:'word'|'expression'|'pattern'|'scene';english:string;chinese:string;stage:number;free:boolean;links:string[];forms?:string[];supportOnly?:boolean;variants?:{level:number;english:string;chinese:string}[];shortForms?:string[];aliases?:string[];examples?:string[];note?:string;turns?:{role:'a'|'b';itemId:string}[];roles?:Record<string,string>;review:{reviewer:string;status:string;criteria:string[]};decision:string;reason:string};
export type V3Catalog={version:string;title:string;slogan:string;glossary?:Record<string,string>;items:V3Item[]};
export function validateV3(data:V3Catalog){
 if(!data.version||!Array.isArray(data.items)||!data.items.length)throw new Error('V3 catalog is empty');
 const ids=new Set<string>(),texts=new Set<string>();
 for(const item of data.items){
  if(!/^v3-[weps]-[a-z][a-z0-9-]*$/.test(item.id)||ids.has(item.id)||!['word','expression','pattern','scene'].includes(item.kind)||!item.english.trim()||!item.chinese.trim()||![1,2,3].includes(item.stage)||typeof item.free!=='boolean'||!item.review?.reviewer||!item.reason)throw new Error('Invalid V3 editorial record');
  const key=item.kind+':'+item.english.toLowerCase().replace(/\s+/g,' ').trim();if(texts.has(key))throw new Error('Duplicate V3 lesson');ids.add(item.id);texts.add(key);
  if(item.kind==='expression'&&(item.variants?.length!==3||item.variants.some((v,i)=>v.level!==i+1||!v.english.trim()||!v.chinese.trim())||item.variants[0].english!==item.english||item.variants[0].chinese!==item.chinese))throw new Error('Missing bilingual expression levels');
 }
 for(const item of data.items){for(const id of [...item.links,...(item.examples||[]),...(item.turns||[]).map(t=>t.itemId)])if(!ids.has(id))throw new Error('Broken V3 lesson relation');if(item.kind==='scene'&&(!item.turns?.some(t=>t.role==='a')||!item.turns.some(t=>t.role==='b')||item.turns.some(t=>!['a','b'].includes(t.role)||data.items.find(i=>i.id===t.itemId)?.kind!=='expression'||(item.free&&!data.items.find(i=>i.id===t.itemId)?.free))))throw new Error('A scene needs two roles');}
 return data;
}
export const catalog=validateV3(JSON.parse(await readFile(new URL('../../data/v3/catalog.json',import.meta.url),'utf8')));
// Reuse the published modern core lexicon, with independent V3 state and no V2 writes.
const core=JSON.parse(await readFile(new URL('../../data/ogden/curriculum.json',import.meta.url),'utf8'));
for(const word of core.items.filter((i:any)=>i.kind==='word')){
 const existing=catalog.items.find(i=>i.kind==='word'&&i.english.toLowerCase()===word.english.toLowerCase());
 if(existing)continue;
 catalog.items.push({id:'v3-w-'+word.id,kind:'word',english:word.english,chinese:word.chinese,stage:1,free:false,links:[],supportOnly:true,forms:Object.entries(core.wordForms||{}).filter(([,base])=>base===word.english.toLowerCase()).map(([form])=>form),review:{reviewer:'existing-modern-core-developer-review',status:'reused; independent human review pending',criteria:['Reuse published modern core vocabulary; not historical Ogden original']},decision:'retain',reason:'复用现有现代850词教材，不生成新释义；3.0学习记录独立保存。'});
}
export const contentHash=createHash('sha256').update(JSON.stringify(catalog)).digest('hex');
export const itemById=new Map(catalog.items.map(item=>[item.id,item]));
