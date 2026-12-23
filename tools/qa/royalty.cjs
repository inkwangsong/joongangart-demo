const E=require('./env.cjs');
const {chromium}=E.pw;const fonts=E.fonts;
const EXE=E.EXE;
const AU='file://'+E.ROOT+'/admin.html';const W=ms=>new Promise(r=>setTimeout(r,ms));const fs=require('fs');
(async()=>{const b=await chromium.launch({executablePath:EXE});const ctx=await b.newContext({viewport:{width:1440,height:1000},acceptDownloads:true});const p=await ctx.newPage();await fonts(p);const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.goto(AU);await W(800);await p.click('.al-test button');await W(300);await p.click('.al-go');await W(1300);
const nav=async path=>{const [a,b,c]=path.split('/');await p.evaluate(nm=>{const e=[...document.querySelectorAll('.ad-nav .ad-g-h')].find(x=>(x.innerText||'').trim().startsWith(nm));if(e.dataset.in!=='1')e.click()},a);await W(700);
 if(b){await p.evaluate(nm=>{const e=[...document.querySelectorAll('.ad-sub button, .ad-msub button')].filter(x=>x.offsetParent).find(x=>(x.innerText||'').trim().startsWith(nm));e.click()},b);await W(700);}
 if(c) await sub(c);};
const sub=async nm=>{await p.evaluate(nm=>{const e=[...document.querySelectorAll('.ad-subtabs button')].find(x=>(x.innerText||'').trim().startsWith(nm));e.click()},nm);await W(600)};
const btn=async t=>{await p.evaluate(t=>{const e=[...document.querySelectorAll('button')].find(x=>(x.innerText||'').trim().includes(t));e.click()},t);await W(500)};
await nav('정산/저작권료');
await p.screenshot({path:'roy1.jpg',type:'jpeg',quality:70});
// zip
const [dl]=await Promise.all([p.waitForEvent('download'),(async()=>{await btn('파일 다운로드');await btn('사람별 파일')})()]);await dl.saveAs(E.OUT+'/roy.zip');
// 12/23 — 점검(권리자 없는 곡) → 확정 · 발행 → 보내기 → 실패한 분 주소 고쳐 다시. 전(기록): 확정 없이 바로 「메일로 보내기」
await btn('저작권료 없는 곡');await btn('확정하고 명세서');await btn('확정합니다');await btn('명에게 보내기');await W(400);await p.screenshot({path:'roy2.jpg',type:'jpeg',quality:70});
await p.evaluate(()=>{const e=[...document.querySelectorAll('.ad-drw-f button')].pop();e.click()});await W(1500);
await p.fill('.ad-flow-fix[data-k=fail] input','jiyeol.hong@example.com');await btn('고치고 다시 보내기');await W(1500);
await sub('발송 기록');await p.screenshot({path:'roy4.jpg',type:'jpeg',quality:70,fullPage:false});
// one person row expand
await sub('이번 달');
await p.evaluate(()=>{const tr=[...document.querySelectorAll('.ad-roy-r')][0];tr.click()});await W(400);
await p.evaluate(()=>document.querySelector('.ad-roy-one').scrollIntoView({block:'center'}));await W(300);await p.screenshot({path:'roy5.jpg',type:'jpeg',quality:70});
await p.setViewportSize({width:390,height:844});await W(400);await p.screenshot({path:'roy6.jpg',type:'jpeg',quality:70});
console.log('errs',errs);await b.close();})();
