import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createV3Speech} from '../public/v3/speech.js';
function fixture(voices){let list=voices;const calls=[],timers=new Map();let timerId=0;const events=[];const env={setTimeout:fn=>{timers.set(++timerId,fn);return timerId;},clearTimeout:id=>timers.delete(id),SpeechSynthesisUtterance:class{constructor(text){this.text=text;}},speechSynthesis:{getVoices:()=>list,addEventListener(){},cancel(){},speak:u=>{calls.push(u);u.onstart?.();}}};return {env,calls,timers,events,player:createV3Speech(env),setVoices:v=>list=v};}
test('V3 only delegates en-US including online voices, normal=1 slow=.55 and stops repeated requests',()=>{
 const f=fixture([{lang:'en-GB',localService:true},{lang:'en-US',localService:false}]);f.player.play('water',{onStatus:s=>f.events.push(s)});assert.equal(f.calls[0].voice.lang,'en-US');assert.equal(f.calls[0].rate,1);f.player.play('water',{slow:true,repeat:true});assert.equal(f.calls[1].rate,.55);f.calls[1].onend();assert.ok(f.timers.size);f.player.stop();assert.equal(f.timers.size,0);
});
test('V3 never falls back to other accents or a non-English default when US is absent',()=>{
 for(const lang of ['en-GB','en-AU','en-CA','zh-CN']){const f=fixture([{lang}]);f.player.play('water',{onStatus:s=>f.events.push(s)});assert.equal(f.calls.length,0);f.player.stop();assert.equal(f.timers.size,0);}
});
test('V3 delayed voices require a fresh click; old start/error callbacks cannot revive stopped speech',()=>{
 const f=fixture([]);f.player.play('water',{onStatus:s=>f.events.push(s)});f.setVoices([{lang:'en-US'}]);[...f.timers.values()][0]();assert.equal(f.calls.length,0);assert.match(f.events.at(-1),/再次点击/);f.player.play('water',{onStatus:s=>f.events.push(s)});const old=f.calls[0];f.player.stop();const before=f.events.length;old.onstart();old.onerror();assert.equal(f.events.length,before);
});
test('V3 native failures and a missing start event show errors, not playback success',()=>{
 const f=fixture([{lang:'en-US'}]);f.env.speechSynthesis.speak=u=>{f.calls.push(u);};f.player.play('water',{onStatus:s=>f.events.push(s)});[...f.timers.values()][0]();assert.match(f.events.at(-1),/没有开始播放/);const previous=f.events.length;f.calls[0].onstart();assert.equal(f.events.length,previous);
 f.player.play('water',{onStatus:s=>f.events.push(s)});const u=f.calls.at(-1);u.onerror({error:'network'});assert.match(f.events.at(-1),/播放失败/);const after=f.events.length;u.onstart();assert.equal(f.events.length,after);
});
