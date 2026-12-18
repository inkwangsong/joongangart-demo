const E=require('./env.cjs');
const {chromium}=E.pw;const fonts=E.fonts;
const EXE=E.EXE;
const W=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{const b=await chromium.launch({executablePath:EXE});
for(const vw of [1440,390]){
const p=await b.newPage({viewport:{width:vw,height:900}});await fonts(p);const errs=[];p.on('pageerror',e=>errs.push('PE '+e.message));p.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource|net::ERR/.test(m.text()))errs.push('CE '+m.text().slice(0,150))});
await p.goto('file://'+E.ROOT+'/admin.html');await W(800);await p.click('.al-test button');await W(300);await p.click('.al-go');await W(1200);
const names=await p.evaluate(()=>[...document.querySelectorAll('.ad-nav .ad-g-h')].map(x=>x.innerText.trim().split('\n')[0]).filter(Boolean));
const res=[];
for(const nm of names){await p.evaluate(nm=>{const e=[...document.querySelectorAll('.ad-nav .ad-g-h')].find(x=>(x.innerText||'').trim().startsWith(nm));e&&e.dataset.in!=='1'&&e.click()},nm);await W(700);
 // click first row/open in each page, then try 'back'
 const sw=await p.evaluate(()=>document.documentElement.scrollWidth);
 await p.evaluate(()=>{const r=document.querySelector('.ad-roy-r, .ad-tbl tbody tr, .ad-blk-h');r&&r.click()});await W(500);
 await p.evaluate(()=>{const b=document.querySelector('.ad-back, .ad-qa-x');b&&b.click()});await W(300);
 res.push(nm+(sw>vw?`(넘침 ${sw})`:''));}
// banner edit back
await p.evaluate(()=>{const e=[...document.querySelectorAll('.ad-sub button, .ad-msub button, .ad-nav .ad-g-h')].find(x=>x.innerText.trim().startsWith('화면 관리'));e&&e.click()});await W(700);
console.log(vw,res.join(' · '));console.log('errors',errs);await p.close();}
// shop
const p=await b.newPage({viewport:{width:1440,height:900}});const errs=[];p.on('pageerror',e=>errs.push('PE '+e.message));p.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource|net::ERR/.test(m.text()))errs.push('CE '+m.text().slice(0,150))});
await p.goto('file://'+E.ROOT+'/sheet.html');await W(1200);
const links=await p.evaluate(()=>[...document.querySelectorAll('header a, header button, nav a, nav button')].length);
for(let i=0;i<Math.min(links,40);i++){await p.evaluate(i=>{const e=[...document.querySelectorAll('header a, header button, nav a, nav button')][i];if(e&&!e.target)e.click()},i);await W(300);}
console.log('shop clicked',links,'errors',errs);await b.close();})();
