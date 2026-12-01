import {createPlayback} from '../playback.js';
/** Same native discovery, voice selection, fallback and timing as 2.0; only adapt V3 messages. */
export function createV3Speech(env=globalThis){
 const playback=createPlayback(env);let generation=0;
 function stop(){generation++;playback.stop();}
 function play(text,{slow=false,repeat=false,onStatus=()=>{}}={}){
  if(typeof text!=='string'||!text.trim())return false;
  const active=++generation;let failed=false;
  const tell=message=>{if(active===generation)try{onStatus(message);}catch{}};
  playback.play({english:text},{slow,repeat,onPhase:phase=>{
   if(phase==='listen')tell(`已请求${slow?'慢速播放（0.55）':'正常播放（1.0）'}；沿用2.0播放模式，实际发声和语速由设备决定。`);
   else if(phase==='pause')tell('本次播放请求结束，稍后按所选语速重复。');
   else tell('播放请求结束，可以跟读或自己表达；实际听感请自行核实。');
  },onError:()=>{failed=true;tell('语音播放模式暂不可用，请重试；未接入额外TTS服务。');}});
  return !failed;
 }
 return {play,stop};
}
