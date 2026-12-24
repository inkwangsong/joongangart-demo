// A 컬렉션 — 제안 순서 · 한 번에 담기 · 볼 수 없는 주소 · 관리자의 부르는 때와 고른 이유 (12/24) — node tools/qa/collection.cjs · 실패하면 종료 코드 1
const E=require('./env.cjs');const W=ms=>new Promise(r=>setTimeout(r,ms));let bad=0;const ok=(c,m)=>{if(!c)bad+=1;console.log((c?'통과 ':'실패 ')+m)};
(async()=>{const b=await E.pw.chromium.launch({executablePath:E.EXE});const errs=[];
for(const [w,h] of [[1440,900],[1024,1366],[820,1180],[390,844],[320,640]]){const p=await b.newPage({viewport:{width:w,height:h}});p.on('pageerror',e=>errs.push(e.message));await E.fonts(p);
const open=async id=>{await p.goto('file://'+E.ROOT+'/sheet.html?home=a#/collection/'+id);await p.reload();await W(700)};const n=s=>p.evaluate(s=>{const e=document.querySelector(s);return e?Number(e.innerText.replace(/\D/g,'')):null},s);
await open('passion27');ok((await p.evaluate(()=>[...document.querySelectorAll('.ca-when')].map(x=>x.innerText).join(' > ')))==='종려주일 입례 > 성목요일 > 성금요일 전주 > 성금요일 끝 순서',`[${w}] 부르는 순서`);
ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`[${w}] 옆으로 넘치지 않음`);
const cut=await p.evaluate(()=>[...document.querySelectorAll('.ca-tx,.ca-card-tx,.ca-hero-tx,.ca-box')].filter(e=>e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!=='contents').length);ok(cut===0,`[${w}] 글이 잘리지 않음`);
const cov=await p.evaluate(()=>[...document.querySelectorAll('.ca-card')].filter(c=>{const t=c.querySelector('.ca-card-tx em').getBoundingClientRect();return [...c.querySelectorAll('.ca-card-pg>span')].some(s=>{const r=s.getBoundingClientRect();return r.left<t.left+90&&r.top<t.bottom-1&&r.right>t.left})}).length);ok(cov===0,`[${w}] 다른 컬렉션 카드에서 악보가 글을 가리지 않음`);
ok(await n('.ca-sum b')===80000,`[${w}] 20부 네 곡 합계`);
await p.fill('.ca-q input','5');await W(150);ok(await n('.ca-sum b')===30000,`[${w}] 5부면 10부부터인 두 곡은 10부로`);
await p.evaluate(()=>document.querySelectorAll('.ca-box li input')[2].click());await W(150);ok(await n('.ca-sum b')===25000,`[${w}] 한 곡 빼면 합계도 줄어듦`);
await p.click('.ca-add');await W(200);await p.click('.ca-add');await W(700);const t=await p.evaluate(()=>document.body.innerText);ok(t.includes('겟세마네의 기도')&&!t.includes('골고다 언덕 위에')&&t.includes('25,000원'),`[${w}] 장바구니에 고른 곡만`);
await open('nope');ok((await p.evaluate(()=>document.body.innerText)).includes('지금은 볼 수 없는 컬렉션입니다'),`[${w}] 없는 주소`);
await open('easy26');ok(await p.evaluate(()=>document.querySelector('.ca-list').dataset.flow)==='0',`[${w}] 순서 없는 묶음은 선을 긋지 않음`);
await p.evaluate(()=>document.querySelector('.ca-card').click());await W(700);ok(await p.evaluate(()=>scrollY===0&&document.querySelector('.ca-hero h1').innerText==='이 산 위에'),`[${w}] 다른 컬렉션으로 가면 맨 위부터`);await p.close()}
// 관리자
const p=await b.newPage({viewport:{width:1440,height:1000}});p.on('pageerror',e=>errs.push(e.message));await E.fonts(p);await p.goto('file://'+E.ROOT+'/admin.html');await W(800);await p.click('.al-test button');await W(300);await p.click('.al-go');await W(1200);
const go=async()=>{await p.evaluate(()=>{const e=[...document.querySelectorAll('.ad-nav .ad-g-h')].find(x=>x.innerText.trim().startsWith('악보'));if(e.dataset.in!=='1')e.click()});await W(400);await p.evaluate(()=>[...document.querySelectorAll('.ad-nav button')].find(x=>x.innerText.trim()==='컬렉션').click());await W(500);await p.evaluate(()=>[...document.querySelectorAll('tbody tr')].find(x=>x.innerText.includes('이 산 위에')).click());await W(500)};
await go();await p.fill('.ad-cnote input','종려주일 첫 순서');ok((await p.evaluate(()=>document.querySelector('.ad-cprev em').innerText))==='종려주일 첫 순서','관리자 — 적는 대로 미리보기에 나옴');
await p.screenshot({path:'coll-admin.png',fullPage:true});await p.evaluate(()=>[...document.querySelectorAll('.ad-save button')].pop().click());await W(500);await go();ok(await p.inputValue('.ad-cnote input')==='종려주일 첫 순서','관리자 — 저장 뒤 다시 열어도 그대로');
console.log('errs',errs);await b.close();if(bad||errs.length)process.exit(1)})();
