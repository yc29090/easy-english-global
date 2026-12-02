import {test,expect} from '@playwright/test';
const password='V3-fixture-only9!Example',origin='http://127.0.0.1:3200';
async function login(page:any,role='admin'){const r=await page.request.post('/api/auth/login',{headers:{Origin:origin},data:{email:'v3-'+role+'@example.invalid',password}});expect(r.ok()).toBeTruthy();}
test('administrator can learn freely, save one canonical record, review early, refresh and sign back in',async({page})=>{
 await page.addInitScript(()=>{const w=window as any;w.__v3Calls=[];w.__v3Utterances=[];w.__v3Cancels=0;class Utterance{text:string;constructor(text:string){this.text=text;}}Object.defineProperty(w,'SpeechSynthesisUtterance',{configurable:true,value:Utterance});Object.defineProperty(w,'speechSynthesis',{configurable:true,value:{getVoices:()=>[{lang:'en-GB',name:'British',localService:true},{lang:'en-US',name:'US online',localService:false}],paused:false,addEventListener(){},cancel(){w.__v3Cancels++;},speak(u:any){w.__v3Utterances.push(u);w.__v3Calls.push({text:u.text,rate:u.rate,lang:u.lang,voice:u.voice?.lang});u.onstart?.();}}});});
 await login(page);await page.goto('/v3');await expect(page.getByRole('heading',{name:/从一句简单英语/})).toBeVisible();
 await expect(page.locator('.home-options a')).toHaveCount(2);await expect(page.getByRole('navigation',{name:'自主学习'}).getByRole('link')).toHaveCount(5);
 for(const width of [360,390,430]){await page.setViewportSize({width,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();}
 await page.getByRole('button',{name:'第二阶段 · 会交流',exact:true}).click();await page.getByRole('link',{name:'单词学习',exact:true}).click();await expect(page.getByRole('button',{name:'第二阶段 · 会交流',exact:true})).toHaveAttribute('aria-pressed','true');await page.getByRole('link',{name:'学习首页',exact:true}).click();
 await page.goto('/v3#lesson/v3-w-water');await expect(page.locator('.lesson-copy')).toHaveCount(0);
 await page.getByRole('button',{name:'正常播放',exact:true}).first().click();expect(await page.evaluate(()=>(window as any).__v3Calls.at(-1).voice)).toBe('en-GB');
 await page.getByRole('button',{name:'慢速播放',exact:true}).first().click();expect(await page.evaluate(()=>(window as any).__v3Calls.at(-1).rate)).toBe(.55);
 await page.getByRole('button',{name:'重复播放',exact:true}).first().click();expect(await page.evaluate(()=>(window as any).__v3Calls.at(-1).rate)).toBe(.55);
 await page.evaluate(()=>(window as any).__v3Utterances.at(-1).onend());await page.getByRole('button',{name:'停止',exact:true}).first().click();const stopped=await page.evaluate(()=>(window as any).__v3Calls.length);await page.waitForTimeout(1700);expect(await page.evaluate(()=>(window as any).__v3Calls.length)).toBe(stopped);
 await page.getByRole('button',{name:'正常播放',exact:true}).first().click();expect(await page.evaluate(()=>(window as any).__v3Calls.at(-1).rate)).toBe(1);await page.getByRole('button',{name:'重复播放',exact:true}).first().click();await page.evaluate(()=>{const old=(window as any).__v3Utterances.at(-1);window.dispatchEvent(new Event('pagehide'));old.onend();});const hidden=await page.evaluate(()=>(window as any).__v3Calls.length);await page.waitForTimeout(1700);expect(await page.evaluate(()=>(window as any).__v3Calls.length)).toBe(hidden);
 await page.getByRole('button',{name:'显示中文意思'}).click();await expect(page.locator('.lesson-copy[lang="zh-CN"]')).toContainText('水');await page.getByRole('button',{name:'显示英文参考'}).click();await expect(page.locator('.lesson-copy[lang="en"]')).toHaveText('water');await page.locator('.word-gloss').first().click();await expect(page.locator('#message')).toContainText('水');
 for(const name of ['我听懂了','我明白意思','我已跟读','我能自己说']){await page.getByRole('button',{name,exact:true}).click();await expect(page.locator('#message')).toContainText('已保存');}
 await expect(page.locator('[data-progress-label]')).toContainText('已掌握');await page.reload();await expect(page.locator('[data-progress-label]')).toContainText('已掌握');
 await page.goto('/v3#lesson/v3-e-water');await page.getByRole('button',{name:'还不会说',exact:true}).click();await expect(page.locator('#message')).toContainText('已保存');await expect(page.locator('[data-progress-label]')).toContainText('待复习');
 await page.getByRole('link',{name:'复习中心',exact:true}).click();await expect(page.locator('.catalog')).toContainText('我想要水');await page.getByRole('link',{name:'主动提前复习全部已学'}).click();await expect(page.locator('.catalog article')).toHaveCount(2);
 await page.goto('/v3#lesson/v3-s-restaurant');await expect(page.locator('.turn')).toHaveCount(4);await page.locator('.turn details summary').first().click();await expect(page.locator('.turn').first()).toContainText('I want water.');
 await page.getByRole('link',{name:'查看词义、关联和已保存进度'}).first().click();await expect(page.locator('[data-progress-label]')).toContainText('待复习');
 const progress=await(await page.request.get('/api/v3/progress')).json();expect(progress.progress.filter((r:any)=>r.item_id==='v3-e-water')).toHaveLength(1);expect((await(await page.request.get('/api/progress')).json()).progress).toHaveLength(0);
 await page.request.post('/api/auth/logout',{headers:{Origin:origin,'Content-Type':'application/json'},data:{}});await login(page);await page.goto('/v3#lesson/v3-e-water');await expect(page.locator('[data-progress-label]')).toContainText('待复习');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
});
test('anonymous and normal users cannot load V3 HTML, assets or APIs',async({page})=>{
 for(const path of ['/v3','/v3/app.js','/v3/styles.css','/v3/speech.js','/api/v3/catalog','/api/v3/progress'])expect((await page.request.get(path,{maxRedirects:0})).status()).toBe(path==='/v3'?302:401);
 await login(page,'user');for(const path of ['/v3','/v3/app.js','/v3/styles.css','/v3/speech.js','/api/v3/catalog','/api/v3/access'])expect((await page.request.get(path)).status()).toBe(403);
 expect((await page.request.post('/api/v3/attempts',{headers:{Origin:origin},data:{role:'admin',item_id:'v3-e-water',mode:'express',succeeded:true,request_id:crypto.randomUUID()}})).status()).toBe(403);
});
test('guided onboarding saves exact step, hides independent answer and never inherits mastery',async({page})=>{
 await login(page,'guide');await page.goto('/v3');
 await expect(page.locator('.home-actions > a')).toContainText('开始新内容');
 await expect(page.getByText('零基础从这里开始')).toBeVisible();
 await page.evaluate(()=>scrollTo(0,document.body.scrollHeight));
 await page.getByRole('link',{name:/开始新内容/}).click();
 await expect(page.locator('.guided-progress')).toContainText('1/6');
 await expect(page.locator('.lesson-copy[lang="en"]')).toHaveText('I');
 expect(await page.evaluate(()=>scrollY)).toBe(0);
 await page.getByRole('link',{name:'下一步',exact:true}).click();
 await expect(page.locator('.lesson-copy[lang="en"]')).toHaveText('want');
 await expect.poll(async()=> (await(await page.request.get('/api/v3/progress')).json()).lastGuided?.index).toBe(1);
 await page.getByRole('link',{name:'返回学习首页',exact:false}).click();
 await expect(page.locator('.home-actions > a')).toContainText('继续上次学习');
 await page.getByRole('link',{name:/继续上次学习/}).click();await page.reload();
 await expect(page.locator('.lesson-copy[lang="en"]')).toHaveText('want');
 const progress=await(await page.request.get('/api/v3/progress')).json();expect(progress.progress).toHaveLength(0);
 await page.goto('/v3#guided/v3-e-water/4/0');await expect(page.locator('.lesson-copy[lang="en"]')).toHaveCount(0);
 await page.getByRole('button',{name:'显示英文参考',exact:true}).click();await expect(page.locator('.lesson-copy[lang="en"]')).toHaveText('I want water.');
 await page.getByRole('button',{name:'还不会说',exact:true}).click();await expect(page.locator('#message')).toContainText('已保存');
 await page.reload();await expect(page.locator('.guided-progress')).toContainText('5/6');await expect(page.locator('[data-progress-label]')).toContainText('待复习');
});

test('V3 logged-out entry offers existing login and returns administrator to V3',async({page})=>{
 await page.goto('/v3#new');
 await expect(page).toHaveURL(/login=1&next=v3/);
 await expect(page.locator('#auth-form')).toBeVisible();
 await page.locator('#auth-form input[name="email"]').fill('v3-admin@example.invalid');
 await page.locator('#auth-form input[name="password"]').fill(password);
 await page.locator('#auth-form button').click();
 await expect(page).toHaveURL(/\/v3/);
 await expect(page.locator('.guided-progress')).toBeVisible();
 await page.request.post('/api/auth/logout',{headers:{Origin:origin,'Content-Type':'application/json'},data:{}});
 await login(page,'user');await page.goto('/v3');
 await expect(page.getByRole('heading',{name:'3.0目前仅供管理员测试'})).toBeVisible();
});
