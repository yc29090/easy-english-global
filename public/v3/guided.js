// Reuse authored sentences only: no random phrase generation or inherited mastery.
export const stepNames=['必要单词','简单表达','句型组合','实际场景','独立表达','复习巩固'];
export function wordsFor(text,items){
 const tokens=[...new Set((text.toLowerCase().match(/[a-z]+(?:['’][a-z]+)*/g)||[]))];
 return tokens.map(token=>items.find(i=>i.kind==='word'&&(i.english.toLowerCase()===token||i.forms?.includes(token)))).filter(Boolean);
}
export function unitChoices(items,stage){return items.filter(i=>i.kind==='expression'&&i.stage<=stage);}
export function guidedPlan(unit,items,pattern,scene){
 const byId=new Map(items.map(i=>[i.id,i]));
 const alternatives=(pattern?.examples||[]).map(id=>byId.get(id)).filter(i=>i&&i.id!==unit.id&&i.stage<=unit.stage);
 const combinations=alternatives.length?alternatives:[unit];
 const turns=(scene?.turns||[]).map(t=>byId.get(t.itemId)).filter(Boolean);
 const practice=turns.length?turns:[unit];
 const all=[unit,...combinations,...practice];
 const vocabulary=[...new Map(all.flatMap(i=>wordsFor(i.english,items)).map(i=>[i.id,i])).values()];
 return [vocabulary.length?vocabulary:[unit],[unit],combinations,practice,[unit],[unit]];
}
export function guidedHash(unit,step=0,index=0){return '#guided/'+encodeURIComponent(unit)+'/'+step+'/'+index;}
