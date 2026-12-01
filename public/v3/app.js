import {createV3Speech} from './speech.js';
const root=document.querySelector('#app'),message=document.querySelector('#message');
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const speech=createV3Speech(),details=new Map();let catalog,access,records=[],lastItemId=null,generation=0,busy=false,stage=1,variant=1,english=false,chinese=false,selectedRole='a',slowPlayback=false;
let retry=null;
const tell=text=>{message.textContent=text;};
async function request(path,method='GET',body){const response=await fetch('/api/v3/'+path,{method,credentials:'same-origin',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined});const data=await response.json();if(!response.ok){const error=new Error(data.error||'请求失败，请重试。');error.status=response.status;throw error;}return data;}
const map=()=>new Map(catalog.items.map(item=>[item.id,item]));
const progress=id=>records.find(p=>p.item_id===id);
const due=p=>p&&Date.parse(p.next_review_at)<=Date.now();
const label=id=>{const p=progress(id);return !p?'未学习':due(p)?'待复习':({learning:'学习中',mastered:'已掌握',review:'待复习'})[p.state];};
const badge=id=>`<span class="state" data-state="${esc(due(progress(id))?'review':progress(id)?.state||'new')}">${label(id)}</span>`;
const href=id=>'#lesson/'+encodeURIComponent(id);
function englishText(text){
 const words=catalog.items.filter(i=>i.kind==='word');
 return text.split(/([A-Za-z]+(?:['’][A-Za-z]+)*)/g).map(token=>{const key=token.toLowerCase().replaceAll('’',"'");const word=words.find(w=>w.english.toLowerCase()===key)||words.find(w=>w.forms?.includes(key));return word||catalog.glossary?.[key]?`<button type="button" class="word-gloss" data-gloss="${esc(key)}" aria-label="${esc(token)}：查看释义">${esc(token)}</button>`:esc(token);}).join('');
}

function nav(){return '<div class="secondary"><a href="#">学习首页</a><a href="#words">单词学习</a><a href="#expressions">短句学习</a><a href="#patterns">句型组合</a><a href="#scenes">场景学习</a><a href="#review">复习中心</a></div>';}
function stagePicker(){return `<div class="levels" role="group" aria-label="自由选择学习阶段">${['能表达','会交流','表达得更好'].map((text,i)=>`<button data-stage="${i+1}" aria-pressed="${stage===i+1}">第${i+1}阶段 · ${text}</button>`).join('')}</div>`;}
function cards(items,showEnglish=true){return items.length?`<div class="catalog">${items.map(item=>`<article><a href="${href(item.id)}">${esc(item.chinese)}</a>${showEnglish?`<small lang="en">${esc(item.english)}</small>`:''}${item.supportOnly?'<small>例句辅助词 · 不必先背</small>':''}${badge(item.id)}</article>`).join('')}</div>`:'<p class="panel">当前没有对应内容，可以选择其他阶段或自由学习。</p>';}
function home(){const resume=map().get(lastItemId),first=catalog.items.find(i=>i.id==='v3-w-water')||catalog.items[0];return `<section class="hero"><span class="tag">${access.adminPreview?'管理员独立测试 · 不影响旧版记录':'一个现有账号，无需重复购买会员'}</span><h1>先能表达，<br>再逐步表达得更好。</h1><p>先用简单英语让别人听懂。无需打卡，不限每天数量，也不用先学复杂语法。</p><div class="actions"><a class="button primary" href="${href(resume?.id||first.id)}">继续上次学习${resume?' · '+esc(resume.chinese):''}</a><a class="button" href="#new">开始新内容</a><a class="button" href="#review">开始复习</a></div></section>${nav()}<p class="note">学习顺序只是建议：单词 → 简单表达 → 句型 → 场景。你可以自由选择，随时跳过。</p><p class="quiet">AI辅助尚未启用，不会自动调用模型或产生费用。</p>`;}
function library(kind,title){const filtered=catalog.items.filter(i=>i.kind===kind&&i.stage<=stage);return `${nav()}<h1>${title}</h1>${stagePicker()}<label>搜索已开放内容<input id="search" type="search" placeholder="英文或中文"></label><div id="results">${cards(filtered)}</div>`;}
async function getItem(id){if(!details.has(id))details.set(id,(await request('item?id='+encodeURIComponent(id))).item);return details.get(id);}
function currentText(item){return item.kind==='pattern'?map().get(item.examples?.[0])?.english||item.english:item.variants?.find(v=>v.level===variant)?.english||item.english;}
function controls(text){return `<div class="actions"><button data-play="${esc(text)}">正常播放</button><button data-play="${esc(text)}" data-slow>慢速播放</button><button data-play="${esc(text)}" data-repeat>重复播放</button><button data-stop>停止</button></div>`;}
function signals(item){const p=progress(item.id);return `<section class="panel"><h2>自己感受进步</h2><p>每项由你自评，不是AI能力评分。听懂、理解、跟读和自己表达都有成功记录后，才会显示已掌握；这指本条核心意思，不代表已掌握所有高层说法。</p>${[['listen','我听懂了','还没听懂'],['understand','我明白意思','还没明白'],['shadow','我已跟读','还需练习'],['express','我能自己说','还不会说']].map(([mode,yes,no])=>`<div class="result-row"><p>${({listen:'听',understand:'理解',shadow:'跟读',express:'主动表达'})[mode]}：${p?.signals?.[mode]===true?'已记录成功':p?.signals?.[mode]===false?'还需练习':'尚未记录'}</p><div class="actions"><button data-result="${mode}" data-success="true">${yes}</button><button data-result="${mode}" data-success="false">${no}</button></div></div>`).join('')}<p data-progress-label>${badge(item.id)}${p?' · 下次复习：'+esc(new Date(p.next_review_at).toLocaleString('zh-CN')):''}</p></section>`;}
function lesson(item){const chosen=item.variants?.find(v=>v.level===variant),zh=chosen?.chinese||(item.kind==='pattern'?map().get(item.examples?.[0])?.chinese:undefined)||item.chinese,related=item.links.map(id=>map().get(id)).filter(node=>node&&node.stage<=Math.max(item.stage,variant));
 const base=`${nav()}<span class="tag">第${item.stage}阶段 · 可自由跳过</span><h1>${item.kind==='scene'?esc(item.chinese):'先听，再试着表达'}</h1>${badge(item.id)}<p class="note">先听一听，再查看意思，跟读后试着自己说。步骤可跳过，数量由你决定。</p>`;
 if(item.kind==='scene')return base+`<label>我练习的角色<select id="practice-role"><option value="a" ${selectedRole==='a'?'selected':''}>A · ${esc(item.roles.a)}</option><option value="b" ${selectedRole==='b'?'selected':''}>B · ${esc(item.roles.b)}</option></select></label><p>先听伙伴的台词，轮到自己的角色时尝试回答，再展开参考。不会录音，也不自动评分。</p>${item.turns.map(turn=>`<section class="turn" data-role="${turn.role}"><strong>角色${turn.role.toUpperCase()}${turn.role===selectedRole?' · 轮到我说':''}</strong><p>${esc(turn.chinese)}</p>${turn.role===selectedRole?`<details><summary>查看参考英语</summary><p lang="en">${englishText(turn.english)}</p>${controls(turn.english)}</details>`:`<p lang="en">${englishText(turn.english)}</p>${controls(turn.english)}`}<a href="${href(turn.itemId)}">查看词义、关联和已保存进度</a></section>`).join('')}<p>场景复用同一表达ID，台词在其他入口的记录不会重复统计；场景整体能力需另行自评，不自动掌握全部台词。</p>${signals(item)}`;
 return base+`<section class="panel"><h2>先听英语</h2>${controls(currentText(item))}<p class="note quiet">沿用2.0浏览器语音选择与回退，可能使用其他英语口音或在线语音；本站不接入额外TTS服务。实际发声和慢速效果请用设备听感确认。</p><div class="actions"><button data-reveal="zh" aria-pressed="${chinese}">${chinese?'隐藏':'显示'}中文意思</button><button data-reveal="en" aria-pressed="${english}">${english?'隐藏':'显示'}英文参考</button></div>${chinese?`<p class="lesson-copy" lang="zh-CN">${esc(zh)}</p>`:''}${english?`<p class="lesson-copy" lang="en">${englishText(currentText(item))}</p>`:''}${item.note?`<p class="note">${esc(item.note)}</p>`:''}${item.shortForms?.length?`<details><summary>同一个意思，也可以简短地说</summary>${item.shortForms.map(text=>`<p lang="en">${esc(text)}</p>${controls(text)}`).join('')}</details>`:''}${item.variants?`<p><span class="tag">先掌握第一层就够用</span></p><details><summary>第二、三阶段：以后再表达得更好</summary><div class="levels">${item.variants.map(v=>`<button data-variant="${v.level}" aria-pressed="${variant===v.level}">第${v.level}层 · ${esc(v.chinese)}</button>`).join('')}</div><p class="note">更高层是扩展或更礼貌的说法，不是开口的前提。</p></details>`:''}</section>${item.kind==='pattern'?`<h2>只使用已编写的自然例句</h2>${cards((item.examples||[]).map(id=>map().get(id)).filter(Boolean),english)}`:''}${signals(item)}<h2>放到表达和场景里</h2><p>点击内容查看同一份已保存进度；不会自动把关联教材标为已掌握。</p>${cards(related,english)}`;
}
async function loadProgress(){const data=await request('progress');if(data.ownerId!==access.ownerId){speech.stop();details.clear();records=[];throw new Error('账号已改变，请刷新页面重新读取');}records=data.progress;lastItemId=data.lastItemId;}
async function render(){const id=++generation;speech.stop();tell('');let route;try{route=decodeURIComponent(location.hash.slice(1));}catch{root.innerHTML=nav();tell('链接格式不正确，请从学习入口重新选择。');return;}
 try{
  if(route.startsWith('lesson/')){const item=await getItem(route.slice(7));if(id!==generation)return;root.innerHTML=lesson(item);bind(item);await request('resume','PUT',{item_id:item.id});if(id===generation)lastItemId=item.id;return;}
  if(!route)root.innerHTML=home();
  else if(route==='new')root.innerHTML=nav()+'<h1>从最简单的内容开始</h1>'+stagePicker()+cards(catalog.items.filter(i=>i.stage<=stage&&['word','expression'].includes(i.kind)).slice(0,12));
  else if(route==='review'||route.startsWith('review?')){const all=new URLSearchParams(location.hash.split('?')[1]||'').get('all')==='true';const sorted=[...records].filter(p=>all||p.state==='review'||due(p)).sort((a,b)=>Number(b.state==='review')-Number(a.state==='review')||Date.parse(a.next_review_at)-Date.parse(b.next_review_at));root.innerHTML=nav()+'<h1>复习中心</h1><p>未掌握和到期内容优先，没有强制每日任务。</p><a class="button" href="#review?all=true">主动提前复习全部已学</a>'+cards(sorted.map(p=>map().get(p.item_id)).filter(Boolean));}

  else{const kinds={words:['word','单词学习'],expressions:['expression','简单表达'],patterns:['pattern','句型组合'],scenes:['scene','生活场景']};const entry=Object.hasOwn(kinds,route)?kinds[route]:null;root.innerHTML=entry?library(...entry):home();}
  bind();
 }catch(error){if(id===generation){tell(error.message);root.innerHTML=nav()+'<p class="panel">内容读取未完成，已有记录不会被清除。可以重试或返回首页。</p>';}}
}
function bind(item){
 root.querySelectorAll('[data-gloss]').forEach(button=>button.onclick=()=>{const key=button.dataset.gloss,word=catalog.items.find(i=>i.kind==='word'&&(i.english.toLowerCase()===key||i.forms?.includes(key)));tell((button.textContent||key)+' · '+(catalog.glossary?.[key]||word?.chinese||'请结合整句中文理解'));});
 root.querySelectorAll('[data-play]').forEach(button=>button.onclick=()=>{const repeat=button.hasAttribute('data-repeat');if(!repeat)slowPlayback=button.hasAttribute('data-slow');speech.play(button.dataset.play,{slow:slowPlayback,repeat,onStatus:tell});});root.querySelectorAll('[data-stop]').forEach(button=>button.onclick=()=>{speech.stop();tell('已停止播放。');});
 root.querySelectorAll('[data-stage]').forEach(button=>button.onclick=()=>{stage=Number(button.dataset.stage);void render();});
 root.querySelectorAll('[data-variant]').forEach(button=>button.onclick=()=>{variant=Number(button.dataset.variant);speech.stop();root.innerHTML=lesson(item);bind(item);});
 root.querySelectorAll('[data-reveal]').forEach(button=>button.onclick=()=>{if(button.dataset.reveal==='en')english=!english;else chinese=!chinese;root.innerHTML=lesson(item);bind(item);});
 root.querySelector('#practice-role')?.addEventListener('change',event=>{selectedRole=event.target.value;speech.stop();root.innerHTML=lesson(item);bind(item);});
 const search=root.querySelector('#search');if(search)search.oninput=()=>{const kinds={words:'word',expressions:'expression',patterns:'pattern',scenes:'scene'},kind=kinds[location.hash.slice(1)],query=search.value.toLowerCase();root.querySelector('#results').innerHTML=cards(catalog.items.filter(i=>i.kind===kind&&i.stage<=stage&&(i.english+' '+i.chinese).toLowerCase().includes(query)));};
 root.querySelectorAll('[data-result]').forEach(button=>button.onclick=async()=>{
  if(busy)return;busy=true;root.querySelectorAll('[data-result]').forEach(b=>b.disabled=true);tell('正在保存自评，尚未确认。');
  const current=generation;
  const key=item.id+':'+button.dataset.result+':'+button.dataset.success+':'+variant;
  if(retry?.key!==key)retry={key,payload:{request_id:crypto.randomUUID(),item_id:item.id,mode:button.dataset.result,succeeded:button.dataset.success==='true',variant_level:variant}};
  try{await request('attempts','POST',retry.payload);retry=null;await loadProgress();if(current!==generation)return;root.innerHTML=lesson(item);bind(item);tell('3.0练习记录已保存。旧版记录未改变。');}
  catch(error){if(current!==generation)return;tell('保存尚未确认：'+error.message+'。可重试，同一请求不会重复计数。');}
  finally{busy=false;root.querySelectorAll('[data-result]').forEach(b=>b.disabled=false);}
 });
}
window.addEventListener('hashchange',()=>{variant=1;english=false;chinese=false;void render();});window.addEventListener('pagehide',()=>speech.stop());document.addEventListener('visibilitychange',()=>{if(document.hidden)speech.stop();});
try{access=await request('access');if(!access.ready)throw new Error('3.0测试数据尚未就绪，原有版本可以继续使用。');catalog=await request('catalog');await loadProgress();document.querySelector('#admin-version-links').hidden=!(access.adminPreview||access.role==='admin');document.querySelector('#access-label').textContent=access.adminPreview?'管理员测试 · 未向公众开放':'现有会员权益继续有效';await render();}catch(error){root.innerHTML=`<h1>简单英语3.0</h1><p>${esc(error.message)}</p><a class="button primary" href="/?login=1">使用现有账号登录</a>`;}
