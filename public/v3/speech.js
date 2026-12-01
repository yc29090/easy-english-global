import {createPlayback} from '../playback.js';
/** V3 policy adapter only. The shared 1.0/2.0 playback engine is unchanged. */
export function createV3Speech(env=globalThis){
 const synth=env.speechSynthesis;let generation=0,speechId=0,watchdog=null,loading=null,notify=()=>{};
 const usVoices=()=>{try{return (synth?.getVoices?.()||[]).filter(v=>/^en-US$/i.test(v.lang));}catch{return [];}};
 const clear=()=>{env.clearTimeout(watchdog);env.clearTimeout(loading);watchdog=loading=null;};
 const proxy=synth?{
  getVoices:usVoices,addEventListener:(...args)=>synth.addEventListener?.(...args),get paused(){return synth.paused;},cancel:()=>synth.cancel(),resume:()=>synth.resume?.(),
  speak(utterance){
   const id=generation,spoken=++speechId;let settled=false;
   // No default voice or other English accent may slip through a voice-list race.
   if(!utterance.voice||!/^en-US$/i.test(utterance.voice.lang)){utterance.onerror?.({error:'voice-unavailable'});return;}
   utterance.lang='en-US';const end=utterance.onend,error=utterance.onerror;
   utterance.onstart=()=>{if(id!==generation||spoken!==speechId||settled)return;env.clearTimeout(watchdog);notify('正在播放'+(utterance.rate<1?'慢速':'正常')+'美式英语。');watchdog=env.setTimeout(()=>{if(id!==generation||spoken!==speechId||settled)return;stop();notify('播放未正常结束，请重试。');},Math.min(90000,Math.max(20000,utterance.text.split(/\s+/).length*1800/utterance.rate+8000)));};
   utterance.onend=event=>{if(id!==generation||spoken!==speechId||settled)return;settled=true;env.clearTimeout(watchdog);end?.(event);};utterance.onerror=event=>{if(id!==generation||spoken!==speechId||settled)return;settled=true;env.clearTimeout(watchdog);error?.(event);};
   watchdog=env.setTimeout(()=>{if(id!==generation||spoken!==speechId||settled)return;stop();notify('浏览器没有开始播放，请重试。');},8000);
   try{synth.speak(utterance);}catch{utterance.onerror?.({error:'synthesis-failed'});}
  }
 }:undefined;
 const engine=createPlayback({speechSynthesis:proxy,SpeechSynthesisUtterance:env.SpeechSynthesisUtterance,setTimeout:env.setTimeout.bind(env),clearTimeout:env.clearTimeout.bind(env)});
 function stop(){generation++;clear();engine.stop();}
 function play(english,{slow=false,repeat=false,onStatus=()=>{}}={}){
  stop();notify=onStatus;const id=generation;
  if(!synth||!env.SpeechSynthesisUtterance){notify('此浏览器不支持语音播放，可以阅读并自行朗读。');return;}
  if(!usVoices().length){
   notify('正在等待美式英语语音加载，加载后请再次点击播放。');const started=Date.now();
   const check=()=>{if(id!==generation)return;if(usVoices().length){notify('美式英语语音已就绪，请再次点击播放。');loading=null;return;}if(Date.now()-started>=3000){notify('没有可用的 en-US 美式英语语音；未切换其他口音。');loading=null;return;}loading=env.setTimeout(check,250);};check();return;
  }
  notify('已请求'+(slow?'慢速':'正常')+'播放。');
  engine.play({english},{slow,repeat,onPhase:phase=>{if(id===generation&&phase==='done')notify('播放结束，可以跟读或自己表达。');},onError:()=>{if(id!==generation)return;stop();notify('美式英语播放失败，请重试；未使用其他口音。');}});
 }
 return {play,stop};
}
