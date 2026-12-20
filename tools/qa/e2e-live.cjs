const E=require('./env.cjs');
const {chromium}=E.pw;const fonts=E.fonts;const fs=require('fs');
const EXE=E.EXE;
const W=ms=>new Promise(r=>setTimeout(r,ms));const B='http://localhost:3111';
(async()=>{const b=await chromium.launch({executablePath:EXE});const ctx=await b.newContext({viewport:{width:1280,height:900},acceptDownloads:true});const p=await ctx.newPage();await fonts(p);
const errs=[];p.on('pageerror',e=>errs.push(e.message));const log=[];p.on('response',r=>{if(r.url().includes('/api/'))log.push(r.request().method()+' '+r.url().replace(B,'').slice(0,60)+' '+r.status())});
const click=async(t,sel='button, a')=>{const ok=await p.evaluate(([t,sel])=>{const e=[...document.querySelectorAll(sel)].filter(x=>x.offsetParent!==null&&(x.innerText||'').trim().includes(t)).pop();if(e){e.click();return true}return false},[t,sel]);await W(700);return ok};
const shot=n=>p.screenshot({path:`${E.OUT}/e2e_${n}.jpg`,type:'jpeg',quality:60});
await p.goto(B+'/sheet.html#/score/JA052001');await W(2500);
console.log('toast:',await p.evaluate(()=>document.body.innerText.includes('개발 서버에 연결')));
console.log('buy',await click('바로 구매'));await W(500);await shot(1);
await click('자동 입력');await p.click('.c2-go');await W(1800);
// 동의 화면: 모두 동의 → 다음
await p.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.innerText.includes('모두 동의'));b&&b.click()});await W(300);
await p.evaluate(()=>{const b=[...document.querySelectorAll('.c2-go')].pop();b&&b.click()});await W(2500);await shot(2);
console.log('user shown:',await p.evaluate(()=>document.body.innerText.includes('김도윤')));
// 주문서: 필수 동의 체크 후 결제하기
await p.click('.jm-copy-ck[data-on="0"]');await p.click('.jm-agree[data-on="0"]');await W(300);
await p.locator('button:has-text("결제하기")').last().click();await W(800);await shot(3);
await p.evaluate(()=>{const b=document.querySelector('.jm-pw-go');b&&b.click()});await W(500);
await p.evaluate(()=>{const b=document.querySelector('.jm-pw-go');b&&b.click()});await W(4000);await shot(4);
console.log('done page:',await p.evaluate(()=>(document.body.innerText.match(/\d{8}-\d{7}/)||[])[0]));
await p.goto(B+'/sheet.html#/library');await W(2500);await shot(5);
const lib=await p.evaluate(()=>document.body.innerText.includes('사랑한다 말하시네'));console.log('library has song (after reload → 세션 복원):',lib);
// 가사 TXT
const [d1]=await Promise.all([p.waitForEvent('download',{timeout:8000}),p.evaluate(()=>document.querySelector('.jm-lb-ly').click())]);await d1.saveAs('/tmp/e2e.txt');
// 다운로드
await p.evaluate(()=>{const b=[...document.querySelectorAll('button')].filter(x=>x.offsetParent!==null&&/^다운로드|PDF 받기|받기$/.test(x.innerText.trim()));console.log(b.length);(b[0]||[...document.querySelectorAll('button')].find(x=>x.innerText.includes('다운로드'))).click()});await W(800);await shot(6);
const [d2]=await Promise.all([p.waitForEvent('download',{timeout:15000}),p.evaluate(()=>{[...document.querySelectorAll('.jm-md-acts button')].find(x=>x.innerText.includes('PDF 다운로드')).click()})]);await d2.saveAs('/tmp/e2e.pdf');console.log('pdf name',d2.suggestedFilename());await W(1500);await shot(7);
await b.close().catch(()=>{});fs.writeFileSync('/tmp/e2e.log',log.join('\n'));console.log(log.slice(-8).join('\n'));console.log('errs',errs)})();
