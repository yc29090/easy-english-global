import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createV3Speech} from '../public/v3/speech.js';
import {createOgdenSpeech} from '../public/ogden/speech.js';
function fixture(factory,voices){let list=voices,listener;const calls=[],timers=new Map(),messages=[];let timerId=0,cancels=0;const env={setTimeout:fn=>{timers.set(++timerId,fn);return timerId;},clearTimeout:id=>timers.delete(id),SpeechSynthesisUtterance:class{constructor(text){this.text=text;}},speechSynthesis:{getVoices:()=>list,addEventListener:(_,fn)=>listener=fn,cancel(){cancels++;},speak:u=>calls.push(u)}};return {env,calls,timers,messages,player:factory(env),setVoices(v){list=v;listener?.();},get cancels(){return cancels;}};}
const play=(f,options={})=>f.player.play('water',{...options,onStatus:s=>f.messages.push(s),notify:s=>f.messages.push(s)});
const request=u=>({text:u.text,voice:u.voice?.lang,lang:u.lang,rate:u.rate,pitch:u.pitch,volume:u.volume});
test('V3 and V2 make identical native requests for local, online, unspecified, fallback and empty lists',()=>{
 for(const voices of [[{lang:'en-US',localService:true}],[{lang:'en-US',localService:false}],[{lang:'en-US'}],[{lang:'en-GB',localService:true},{lang:'en-US',localService:false}],[{lang:'en-AU'}],[{lang:'en-CA'}],[{lang:'zh-CN'}],[]]){
  const a=fixture(createV3Speech,voices),b=fixture(createOgdenSpeech,voices);play(a);play(b);assert.equal(a.calls.length,1);assert.deepEqual(request(a.calls[0]),request(b.calls[0]));assert.equal(a.calls[0].rate,1);if(voices.length===1&&voices[0].lang==='zh-CN')assert.equal(a.calls[0].voice,undefined);
 }
});
test('V3 follows V2 on delayed voices and preserves the synchronous user-click request',()=>{
 const a=fixture(createV3Speech,[]),b=fixture(createOgdenSpeech,[]);play(a);play(b);assert.deepEqual(request(a.calls[0]),request(b.calls[0]));for(const f of [a,b]){f.setVoices([{lang:'en-US',localService:false}]);play(f,{slow:true});}assert.deepEqual(request(a.calls[1]),request(b.calls[1]));assert.equal(a.calls[1].rate,.55);
});
test('V3 normal, slow, repeats, stop and stale callbacks follow V2',()=>{
 for(const factory of [createV3Speech,createOgdenSpeech]){const f=fixture(factory,[{lang:'en-US'}]);play(f);const old=f.calls[0];play(f,{slow:true,repeat:true});assert.equal(f.calls[1].rate,.55);old.onend();assert.equal(f.timers.size,0);f.calls[1].onend();assert.equal(f.timers.size,1);const repeat=[...f.timers.values()][0];f.timers.clear();repeat();assert.equal(f.calls[2].rate,.55);f.player.stop();const count=f.calls.length,messages=f.messages.length;f.calls[2].onend();repeat();assert.equal(f.calls.length,count);assert.equal(f.messages.length,messages);assert.equal(f.timers.size,0);assert.ok(f.cancels);}
});
test('V3 reports native errors and unsupported synthesis without claiming audible success',()=>{
 const f=fixture(createV3Speech,[{lang:'en-US'}]);play(f);f.calls[0].onerror();assert.match(f.messages.at(-1),/暂不可用/);const count=f.messages.length;f.player.stop();f.calls[0].onerror();assert.equal(f.messages.length,count);
 const messages=[];assert.equal(createV3Speech({setTimeout,clearTimeout}).play('water',{onStatus:s=>messages.push(s)}),false);assert.match(messages.at(-1),/暂不可用/);
 const source=readFileSync(new URL('../public/v3/app.js',import.meta.url),'utf8');assert.match(source,/pagehide.*speech.stop/);assert.match(source,/visibilitychange.*document.hidden.*speech.stop/);assert.ok(!source.includes('只选择 en-US'));
});
