const E=require('./env.cjs');
const {chromium}=E.pw;const fonts=E.fonts;
const EXE=E.EXE;
const W=ms=>new Promise(r=>setTimeout(r,ms));
const URL=process.argv[2]||'file://'+E.ROOT+'/admin.html';
(async()=>{const b=await chromium.launch({executablePath:EXE});
for(const vw of [1440,390]){
const p=await b.newPage({viewport:{width:vw,height:900}});await fonts(p);const errs=[];p.on('pageerror',e=>errs.push('PE '+e.message));p.on('console',m=>{if(m.type()==='error')errs.push('CE '+m.text())});
await p.goto(URL);await W(800);await p.click('.al-test button');await W(300);await p.click('.al-go');await W(1200);
const nav=async nm=>{await p.evaluate(nm=>{const e=[...document.querySelectorAll('.ad-nav .ad-g-h')].find(x=>(x.innerText||'').trim().startsWith(nm));if(e.dataset.in!=='1')e.click()},nm);await W(500)};
const tab=async nm=>{await p.evaluate(nm=>{const e=[...document.querySelectorAll('.ad-sub button, .ad-msub button, .ad-subtabs button')].filter(x=>x.offsetParent).find(x=>x.innerText.trim().startsWith(nm));e.click()},nm);await W(500)};
const H=()=>p.evaluate(()=>document.documentElement.scrollHeight);
const SW=()=>p.evaluate(()=>document.documentElement.scrollWidth);
const names=await p.evaluate(()=>[...document.querySelectorAll('.ad-nav .ad-g-h')].map(x=>x.innerText.trim().split('\n')[0]));
console.log(vw,'menu',names.join(' | '));
const out=[];
for(const nm of names){await nav(nm);const tabs=await p.evaluate(()=>[...document.querySelectorAll('.ad-sub button, .ad-msub button')].filter(x=>x.offsetParent).map(x=>x.innerText.trim().split('\n')[0]));
  if(!tabs.length) out.push(`${nm}:${await H()}${(await SW())>vw?'!넘침':''}`);
  for(const t of tabs){await tab(t);out.push(`${nm}/${t}:${await H()}${(await SW())>vw?'!넘침':''}`);}
}
console.log(out.join('  '));
if(vw===1440){
 await nav('홈');await p.screenshot({path:'shots_ux/home.png'});
 // 알림 판(할 일)에서 연락처 없는 권리자로 이동 — 12/19 전에는 홈 「오늘 할 일」 목록에서 눌렀음
 await p.click('.ad-ico[aria-label^="알림"]');await W(500);await p.evaluate(()=>{[...document.querySelectorAll('.ad-al-b button')].find(x=>x.innerText.includes('연락처'))?.click()});await W(600);
 console.log('jump->', await p.evaluate(()=>document.querySelector('.ad-top b')?.innerText+' / '+document.querySelector('.ad-subtabs button[data-on="1"]')?.innerText));
 await p.screenshot({path:'shots_ux/roy_payees.png'});
 await tab('이번 달');await p.screenshot({path:'shots_ux/roy_month.png',fullPage:true});console.log('roy month h',await H());
 await tab('발송 기록');await p.screenshot({path:'shots_ux/roy_log.png'});
 await p.goto(URL+'?urgent=1');await W(800);await p.click('.al-test button');await W(300);await p.click('.al-go');await W(1200);await p.evaluate(()=>{[...document.querySelectorAll('.ad-urgent button')].find(x=>x.innerText.includes('다시 연결'))?.click()});await W(600);
 console.log('jump2->', await p.evaluate(()=>document.querySelector('.ad-pol [data-on="1"], .ad-tabs button[data-on="1"]')?.innerText));
 await nav('악보');await p.evaluate(()=>{[...document.querySelectorAll('button')].find(x=>x.innerText.trim()==='악보 등록')?.click()});await W(800);
 console.log('editor h',await H());await p.screenshot({path:'shots_ux/editor.png',fullPage:true});
 // open folds
 await p.evaluate(()=>document.querySelectorAll('.ad-sh-b').forEach(b=>b.click()));await W(400);console.log('editor open h',await H());
 // help toggle
 await nav('악보');const n1=await p.evaluate(()=>document.querySelectorAll('.ad-note-x').length);
 await nav('정산');await tab('저작권료');const n1b=await p.evaluate(()=>document.querySelectorAll('.ad-note-x').length);console.log('roy notes',n1b);await p.click('.ad-help-b');await W(300);const n2=await p.evaluate(()=>document.querySelectorAll('.ad-note-x').length);
 await p.click('.ad-help-b');await W(300);const n3=await p.evaluate(()=>document.querySelectorAll('.ad-note-x').length);
 console.log('help notes',n1,n2,n3);
 await p.click('.ad-note-x');await W(300);console.log('after close',await p.evaluate(()=>document.querySelectorAll('.ad-note-x').length));
 await nav('주문');await nav('정산');await tab('저작권료');console.log('stays closed',await p.evaluate(()=>document.querySelectorAll('.ad-note-x').length));
}else{await nav('홈');await p.screenshot({path:'shots_ux/m_home.png'});}
console.log('errors',errs);await p.close();}
await b.close();})();
