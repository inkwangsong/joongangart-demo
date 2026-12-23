const E=require('./env.cjs');
const {chromium}=E.pw;const fonts=E.fonts;
const EXE=E.EXE;
const W=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{const b=await chromium.launch({executablePath:EXE});const p=await b.newPage({viewport:{width:1440,height:1000}});await fonts(p);const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.goto('file://'+E.ROOT+'/admin.html');await W(800);await p.click('.al-test button');await W(300);await p.click('.al-go');await W(1300);
const nav=async path=>{const [a,b,c]=path.split('/');await p.evaluate(nm=>{const e=[...document.querySelectorAll('.ad-nav .ad-g-h')].find(x=>(x.innerText||'').trim().startsWith(nm));if(e.dataset.in!=='1')e.click()},a);await W(700);
 if(b){await p.evaluate(nm=>{const e=[...document.querySelectorAll('.ad-sub button, .ad-msub button')].filter(x=>x.offsetParent).find(x=>(x.innerText||'').trim().startsWith(nm));e.click()},b);await W(700);}
 if(c) await sub(c);};
const sub=async nm=>{await p.evaluate(nm=>{const e=[...document.querySelectorAll('.ad-subtabs button')].find(x=>(x.innerText||'').trim().startsWith(nm));e.click()},nm);await W(600)};
const btn=async t=>{await p.evaluate(t=>{const e=[...document.querySelectorAll('button')].find(x=>(x.innerText||'').trim().includes(t));e.click()},t);await W(500)};
const toast=async()=>p.evaluate(()=>{const t=document.querySelector('.ad-toast');return t?t.innerText:''});
// 악보 등록에서 새 이름
await nav('악보/악보');await btn('악보 등록');await W(600);await p.evaluate(()=>[...document.querySelectorAll('.ad-fold-h')].find(x=>x.innerText.includes('권리자')).click());await W(300);
const inp=await p.$$('.ad-rights-t input.ad-in');await inp[0].fill('김하람');await W(300);
await p.evaluate(()=>document.querySelector('.ad-rights-new').scrollIntoView({block:'center'}));await p.screenshot({path:'pay1.jpg',type:'jpeg',quality:70});
// 저장은 파일이 필요하니 regPayees는 정산 화면 쪽으로 확인
await nav('정산/저작권료/받는 사람');
await p.evaluate(()=>document.getElementById('roy-payees').scrollIntoView({block:'start'}));await W(400);await p.screenshot({path:'pay2.jpg',type:'jpeg',quality:70});
await btn('예시 명단 올려 보기');console.log('bulk:',await toast());await W(300);
await p.evaluate(()=>document.getElementById('roy-payees').scrollIntoView({block:'start'}));await W(300);await p.screenshot({path:'pay3.jpg',type:'jpeg',quality:70});
await btn('권리자 추가');await p.fill('.ad-drw input.ad-in','진 선미');await p.click('.ad-drw-f .ad-bt-p');await W(400);console.log('dup:',await toast());
await p.fill('.ad-drw input.ad-in','박새봄');await p.fill('.ad-drw input[type=password]','901010');await p.click('.ad-drw-f .ad-bt-p');await W(400);console.log('add:',await toast());
// edit row 박새봄 -> merge into 진선미? test merge: open 조성은 and merge not; open 박새봄 and merge into 진선미
await p.evaluate(()=>{const tr=[...document.querySelectorAll('.ad-roy-pt tbody tr')].find(x=>x.innerText.includes('박새봄'));tr.click()});await W(500);
await p.screenshot({path:'pay4.jpg',type:'jpeg',quality:70});
await p.selectOption('.ad-roy-merge select','진선미');await btn('님으로 합치기');console.log('merge:',await toast());
// edit 진선미 stop
await p.evaluate(()=>{const tr=[...document.querySelectorAll('.ad-roy-pt tbody tr')].find(x=>x.innerText.startsWith('진선미'));tr.click()});await W(500);
await p.evaluate(()=>{[...document.querySelectorAll('.ad-drw .ad-seg button')].find(x=>x.innerText==='중지').click()});await p.click('.ad-drw-f .ad-bt-p');await W(400);console.log('stop:',await toast());
/* 12/23 — 확정한 뒤에만 보냅니다: 권리자 없는 곡 정리 → 확정 → 보내기 */await sub('이번 달');await btn('저작권료 없는 곡');await btn('확정하고 명세서');await btn('확정합니다');await btn('명에게 보내기');await W(400);console.log('send list has stop:',await p.evaluate(()=>[...document.querySelectorAll('.ad-roy-list label')].find(x=>x.innerText.includes('진선미')).innerText));
await p.keyboard.press('Escape');await W(300);await sub('받는 사람');
await p.evaluate(()=>document.getElementById('roy-payees').scrollIntoView({block:'start'}));await W(300);await p.screenshot({path:'pay5.jpg',type:'jpeg',quality:70});
await p.setViewportSize({width:390,height:844});await W(400);await p.evaluate(()=>document.getElementById('roy-payees').scrollIntoView({block:'start'}));await W(300);await p.screenshot({path:'pay6.jpg',type:'jpeg',quality:70});
console.log('sw',await p.evaluate(()=>document.documentElement.scrollWidth));
console.log('errs',errs);await b.close();})();
