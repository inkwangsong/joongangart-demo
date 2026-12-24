// 배치가 깨졌는지 (12/24 — 저작권료 화면이 옆으로 밀려났는데, 넘친 부분이 가려져 있어 다른 점검이 못 잡은 일) — node tools/qa/layout.cjs [주소] · 실패하면 종료 코드 1
// 보는 것: ① 화면 오른쪽 밖으로 나간 요소(옆으로 미는 칸 안과, 일부러 흘러넘치게 그린 B안은 제외) ② 두 줄로 쪼개진 금액 ③ 너무 좁게 눌린 글
const E=require('./env.cjs');const W=ms=>new Promise(r=>setTimeout(r,ms));let bad=0;const base=process.argv[2]||'file://'+E.ROOT;
const look=p=>p.evaluate(()=>{const out=[];const vis=e=>{const r=e.getBoundingClientRect();const c=getComputedStyle(e);return r.width>1&&r.height>1&&c.visibility!=='hidden'&&Number(c.opacity)>0};
const free=e=>{for(let x=e;x&&x!==document.body;x=x.parentElement){const c=getComputedStyle(x);if(/(auto|scroll)/.test(c.overflowX)&&x.scrollWidth>x.clientWidth+1)return true;if(c.position==='fixed'||x.getAttribute('aria-hidden')==='true')return true}return false};
for(const e of document.querySelectorAll('button,input,select,textarea,h1,h2,h3,h4,b,p,td,dd,strong')){if(!vis(e)||e.closest('svg'))continue;const r=e.getBoundingClientRect();const t=(e.innerText||e.placeholder||'').trim().replace(/\s+/g,' ').slice(0,24);
if(r.right>innerWidth+2&&r.left<innerWidth*3&&!free(e)&&!e.closest('.jx'))out.push('밖으로 나감: '+t);
if(!e.children.length){const g=document.createRange();g.selectNodeContents(e);const lines=new Set([...g.getClientRects()].map(x=>Math.round(x.top/4))).size;if(/^[₩\d,]+원?$/.test(t)&&lines>1&&e.tagName!=='BUTTON')out.push('쪼개진 숫자: '+t);if(e.tagName==='P'&&t.length>12&&r.width<70)out.push('눌린 글: '+t)}}
return [...new Set(out)].slice(0,4)});
(async()=>{const b=await E.pw.chromium.launch({executablePath:E.EXE});const errs=[];let n=0;const chk=async(p,w,nm)=>{n+=1;const r=await look(p);if(r.length){bad+=1;console.log(`실패 [${w}] ${nm} — ${r.join(' / ')}`)}};
for(const [w,h] of [[1440,900],[1148,802],[820,1100],[390,844]]){const p=await b.newPage({viewport:{width:w,height:h}});p.on('pageerror',e=>errs.push(e.message));await E.fonts(p);await p.goto(base+'/admin.html');await W(700);await p.click('.al-test button');await W(250);await p.click('.al-go');await W(1000);
const names=await p.evaluate(()=>[...document.querySelectorAll('.ad-nav .ad-g-h')].map(x=>x.innerText.trim().split('\n')[0]));
const nav=nm=>p.evaluate(nm=>{const e=[...document.querySelectorAll('.ad-nav .ad-g-h')].find(x=>x.innerText.trim().startsWith(nm));if(e.dataset.in!=='1')e.click()},nm);const TS='.ad-sub button, .ad-msub button';
for(const nm of names){await nav(nm);await W(350);const tabs=await p.evaluate(s=>[...document.querySelectorAll(s)].filter(x=>x.offsetParent).map(x=>x.innerText.trim().split('\n')[0]),TS);
for(const t of tabs.length?tabs:['']){const go=async()=>{await nav(nm);if(t){await p.evaluate(([s,t])=>[...document.querySelectorAll(s)].filter(x=>x.offsetParent).find(x=>x.innerText.trim().startsWith(t)).click(),[TS,t])}await W(400)};await go();await chk(p,w,`관리자 ${nm} ${t}`);
// 화면 안의 탭 · 단계마다, 그리고 첫 줄을 열었을 때
const k=await p.evaluate(()=>document.querySelectorAll('.ad-subtabs button,.ad-poltabs button,.ad-flow-s button:not(:disabled)').length);for(let i=0;i<Math.min(k,8);i++){await p.evaluate(i=>{const e=[...document.querySelectorAll('.ad-subtabs button,.ad-poltabs button,.ad-flow-s button:not(:disabled)')][i];if(e)e.click()},i);await W(200);await chk(p,w,`관리자 ${nm} ${t} 탭 ${i+1}`)}
await go();if(await p.evaluate(()=>{const e=document.querySelector('.ad-body tbody tr, .ad-main tbody tr, tbody tr');if(e){e.click();return true}return false})){await W(450);await chk(p,w,`관리자 ${nm} ${t} 첫 줄`);await p.keyboard.press('Escape');await W(150);await p.evaluate(()=>{const e=document.querySelector('.ad-back,.ad-drw-x,[aria-label="닫기"]');if(e)e.click()});await W(200)}}}
for(const v of ['a','b','c'])for(const u of ['','#/list','#/score/JA052001','#/book/중앙성가 52집','#/collection','#/collection/easter27','#/collection/jinsunmi','#/search','#/cart','#/guide']){await p.goto(base+'/sheet.html?home='+v+u);await p.reload();await W(350);await chk(p,w,`${v.toUpperCase()}안 ${u||'홈'}`)}
await p.close()}
console.log(`본 화면 ${n} · 실패 ${bad} · errs`,errs);await b.close();if(bad||errs.length)process.exit(1)})();
