import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {guidedPlan,wordsFor,stepNames} from '../public/v3/guided.js';
const {items}=JSON.parse(await readFile(new URL('../data/v3/catalog.json',import.meta.url),'utf8'));
test('all authored V3 units follow six steps with prerequisite vocabulary and canonical IDs',()=>{
 for(const unit of items.filter(i=>i.kind==='expression')){
  const pattern=items.find(i=>i.kind==='pattern'&&unit.links.includes(i.id));
  const scene=items.find(i=>i.kind==='scene'&&unit.links.includes(i.id));
  const plan=guidedPlan(unit,items,pattern,scene);
  assert.equal(plan.length,6);assert.equal(stepNames.length,6);
  assert.equal(plan[1][0].id,unit.id);assert.equal(plan[4][0].id,unit.id);
  assert.ok(plan.every(step=>step.length&&step.every(i=>items.some(original=>original.id===i.id))));
  const ids=new Set(plan[0].map(i=>i.id));
  for(const i of [...plan[1],...plan[2],...plan[3]])for(const word of wordsFor(i.english,items))assert.ok(ids.has(word.id));
 }
});
test('water unit starts with I, want, water and reuses authored alternatives',()=>{
 const unit=items.find(i=>i.id==='v3-e-water');const pattern=items.find(i=>i.id==='v3-p-want');
 const plan=guidedPlan(unit,items,pattern,null);
 assert.deepEqual(plan[0].slice(0,3).map(i=>i.english),['I','want','water']);
 assert.ok(plan[0].some(i=>i.english==='food'));assert.ok(plan[0].some(i=>i.english==='coffee'));
 assert.equal(plan[2][0].english,'I want food.');
});
