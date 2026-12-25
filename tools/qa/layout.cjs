// 배치가 깨졌는지 (12/24 — 저작권료 화면이 옆으로 밀려났는데, 넘친 부분이 가려져 있어 다른 점검이 못 잡은 일) — node tools/qa/layout.cjs [주소] · 실패하면 종료 코드 1
// 보는 것: ① 화면 오른쪽 밖으로 나간 요소(옆으로 미는 칸 안과, 일부러 흘러넘치게 그린 B안은 제외) ② 두 줄로 쪼개진 금액 ③ 너무 좁게 눌린 글 ④ 로그인한 머리의 검색창 너비 ⑤ 너비가 눌린 아이콘
const E=require('./env.cjs');const W=ms=>new Promise(r=>setTimeout(r,ms));let bad=0;const base=process.argv[2]||'file://'+E.ROOT;
const look=p=>p.evaluate(()=>{const out=[];const vis=e=>{const r=e.getBoundingClientRect();const c=getComputedStyle(e);return r.width>1&&r.height>1&&c.visibility!=='hidden'&&Number(c.opacity)>0};
const free=e=>{for(let x=e;x&&x!==document.body;x=x.parentElement){const c=getComputedStyle(x);if(/(auto|scroll)/.test(c.overflowX)&&x.scrollWidth>x.clientWidth+1)return true;if(c.position==='fixed'||x.getAttribute('aria-hidden')==='true')return true}return false};
for(const e of document.querySelectorAll('button,input,select,textarea,h1,h2,h3,h4,b,p,td,dd,strong')){if(!vis(e)||e.closest('svg'))continue;const r=e.getBoundingClientRect();const t=(e.innerText||e.placeholder||'').trim().replace(/\s+/g,' ').slice(0,24);
if(r.right>innerWidth+2&&r.left<innerWidth*3&&!free(e)&&!e.closest('.jx'))out.push('밖으로 나감: '+t);
if(!e.children.length){const g=document.createRange();g.selectNodeContents(e);const lines=new Set([...g.getClientRects()].map(x=>Math.round(x.top/4))).size;if(/^[₩\d,]+원?$/.test(t)&&lines>1&&e.tagName!=='BUTTON')out.push('쪼개진 숫자: '+t);if(e.tagName==='P'&&t.length>12&&r.width<70)out.push('눌린 글: '+t)}}
for(const s of document.querySelectorAll('svg.lucide')){if(!s.parentElement?.offsetParent)continue;const c=getComputedStyle(s);if(c.display!=='none'&&parseFloat(c.width)<parseFloat(c.height)-1)out.push('눌린 아이콘: '+((s.closest('button,a')||s.parentElement).innerText||(s.closest('button,a')||s.parentElement).className||'').trim().slice(0,24))}
return [...new Set(out)].slice(0,4)});
(async()=>{const b=await E.pw.chromium.launch({executablePath:E.EXE});const errs=[];let n=0;const chk=async(p,w,nm)=>{n+=1;const r=await look(p);if(r.length){bad+=1;console.log(`실패 [${w}] ${nm} — ${r.join(' / ')}`)}};
const only=process.env.ONLY;   // ONLY=head — 로그인한 머리만
for(const [w,h] of only==='head'?[]:[[1440,900],[1148,802],[820,1100],[390,844]]){const p=await b.newPage({viewport:{width:w,height:h}});p.on('pageerror',e=>errs.push(e.message));await E.fonts(p);await p.goto(base+'/admin.html');await W(700);await p.click('.al-test button');await W(250);await p.click('.al-go');await W(1000);
const names=await p.evaluate(()=>[...document.querySelectorAll('.ad-nav .ad-g-h')].map(x=>x.innerText.trim().split('\n')[0]));
const nav=nm=>p.evaluate(nm=>{const e=[...document.querySelectorAll('.ad-nav .ad-g-h')].find(x=>x.innerText.trim().startsWith(nm));if(e.dataset.in!=='1')e.click()},nm);const TS='.ad-sub button, .ad-msub button';
for(const nm of names){await nav(nm);await W(350);const tabs=await p.evaluate(s=>[...document.querySelectorAll(s)].filter(x=>x.offsetParent).map(x=>x.innerText.trim().split('\n')[0]),TS);
for(const t of tabs.length?tabs:['']){const go=async()=>{if(nm!=='홈'){await nav('홈');await W(200)}await nav(nm);await W(200);if(t)for(let i=0;i<12;i++){if(await p.evaluate(([s,t])=>{const e=[...document.querySelectorAll(s)].filter(x=>x.offsetParent).find(x=>x.innerText.trim().startsWith(t));if(e)e.click();return !!e},[TS,t]))break;await W(150);if(i===11){bad+=1;console.log(`실패 [${w}] 관리자 ${nm} ${t} — 메뉴를 못 찾음`)}}await W(400)};await go();await chk(p,w,`관리자 ${nm} ${t}`);
// 화면 안의 탭 · 단계마다, 그리고 첫 줄을 열었을 때
const k=await p.evaluate(()=>document.querySelectorAll('.ad-subtabs button,.ad-poltabs button,.ad-flow-s button:not(:disabled)').length);for(let i=0;i<Math.min(k,8);i++){await p.evaluate(i=>{const e=[...document.querySelectorAll('.ad-subtabs button,.ad-poltabs button,.ad-flow-s button:not(:disabled)')][i];if(e)e.click()},i);await W(200);await chk(p,w,`관리자 ${nm} ${t} 탭 ${i+1}`)}
await go();if(await p.evaluate(()=>{const e=document.querySelector('.ad-body tbody tr, .ad-main tbody tr, tbody tr');if(e){e.click();return true}return false})){await W(450);await chk(p,w,`관리자 ${nm} ${t} 첫 줄`);await p.keyboard.press('Escape');await W(150);await p.evaluate(()=>{const e=document.querySelector('.ad-back,.ad-drw-x,[aria-label="닫기"]');if(e)e.click()});await W(200)}}}
for(const v of ['a','b','c'])for(const u of ['','#/list','#/score/JA052001','#/book/중앙성가 52집','#/collection','#/collection/easter27','#/collection/jinsunmi','#/search','#/cart','#/guide']){await p.goto(base+'/sheet.html?home='+v+u);await p.reload();await W(350);await chk(p,w,`${v.toUpperCase()}안 ${u||'홈'}`)}
await p.close()}
// 로그인한 머리 — 이름 · 아이콘에 검색창이 밀리지 않는지(12/24 — 802px에서 168px까지 눌린 것을 로그인 전 상태로만 보다가 놓침). 접힌 머리와 열린 패널도
for(const v of ['a','b','c'])for(const w of [390,744,802,1024,1133,1141,1180,1440]){const p=await b.newPage({viewport:{width:w,height:900}});p.on('pageerror',e=>errs.push(e.message));await E.fonts(p);await p.goto(base+'/sheet.html?home='+v+'#/list');await W(500);
await p.click('.jm-hd-login');await W(400);await p.evaluate(()=>[...document.querySelectorAll('.c2 button')].find(x=>x.innerText.trim()==='자동 입력').click());await W(200);await p.click('.c2-go');await W(1000);await p.click('.c2-all');await W(200);await p.click('.c2-go');await W(1000);
const box=()=>p.evaluate(()=>{const r=document.querySelector('.jm-srch-box').getBoundingClientRect();return {w:Math.round(r.width),r:Math.round(r.right),me:!!document.querySelector('.jm-hd-me')}});
for(const st of ['맨 위','스크롤 뒤']){if(st!=='맨 위'){await p.mouse.move(w/2,600);await p.mouse.wheel(0,900);await W(700)}const c=await box();await p.click('.jm-srch input');await W(450);const o=await box();await chk(p,w,`${v.toUpperCase()}안 로그인 ${st} 검색 열림`);
if(!c.me||c.w<340||o.w<Math.min(560,w-32)||o.r>w){bad+=1;console.log(`실패 [${w}] ${v.toUpperCase()}안 로그인 ${st} — 검색창 ${c.w}px · 열면 ${o.w}px · 로그인 ${c.me}`)}
await p.evaluate(()=>document.querySelector('.jm-srch-veil')?.click());await W(350)}
await p.close()}
console.log(`본 화면 ${n} · 실패 ${bad} · errs`,errs);await b.close();if(bad||errs.length)process.exit(1)})();
