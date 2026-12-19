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
const [dl]=await Promise.all([p.waitForEvent('download'),btn('사람별 파일')]);await dl.saveAs(E.OUT+'/roy.zip');
await btn('메일로 보내기');await W(400);await p.screenshot({path:'roy2.jpg',type:'jpeg',quality:70});
await p.evaluate(()=>{const g=document.querySelector('.ad-roy-gate input');if(g&&!g.checked)g.click()});await W(200);/* 12/19 확정 동의 */await p.evaluate(()=>{const e=[...document.querySelectorAll('.ad-drw-f button')].pop();e.click()});await W(1500);
await sub('발송 기록');
await p.screenshot({path:'roy3.jpg',type:'jpeg',quality:70});
// fix address and resend
await sub('발송 기록');await btn('주소 고치기');await p.fill('.ad-drw input[inputmode=email]','jiyeol.hong@example.com');await p.click('.ad-drw-f .ad-bt-p');await W(400);
await p.evaluate(()=>{const tr=[...document.querySelectorAll('tr')].find(x=>x.innerText.includes('홍지열')&&x.innerText.includes('다시 보내기'));[...tr.querySelectorAll('button')].pop().click()});await W(500);
await p.evaluate(()=>{const g=document.querySelector('.ad-roy-gate input');if(g&&!g.checked)g.click()});await W(200);/* 12/19 확정 동의 */await p.evaluate(()=>{const e=[...document.querySelectorAll('.ad-drw-f button')].pop();e.click()});await W(1500);
await sub('발송 기록');
await p.screenshot({path:'roy4.jpg',type:'jpeg',quality:70,fullPage:false});
// one person row expand
await sub('이번 달');
await p.evaluate(()=>{const tr=[...document.querySelectorAll('.ad-roy-r')][0];tr.click()});await W(400);
await p.evaluate(()=>document.querySelector('.ad-roy-one').scrollIntoView({block:'center'}));await W(300);await p.screenshot({path:'roy5.jpg',type:'jpeg',quality:70});
await p.setViewportSize({width:390,height:844});await btn('메일로 보내기');await W(400);await p.screenshot({path:'roy6.jpg',type:'jpeg',quality:70});
console.log('errs',errs);await b.close();})();
