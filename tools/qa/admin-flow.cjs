// 관리자 업무가 끝까지 이어지는지 (12/23) — 악보 등록 · 저장 → 목록 → 정산 점검 → 확정 · 발행 → 메일 → 지급 표시 → 다시 와도 그대로
// 사용: node tools/qa/admin-flow.cjs → out/aflow-*.jpg · 실패하면 종료 코드 1
const E=require('./env.cjs');const W=ms=>new Promise(r=>setTimeout(r,ms));let bad=0;const ok=(c,m)=>{if(!c)bad+=1;console.log((c?'통과 ':'실패 ')+m)};
(async()=>{const b=await E.pw.chromium.launch({executablePath:E.EXE});const p=await b.newPage({viewport:{width:1440,height:1000}});await E.fonts(p);const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.goto('file://'+E.ROOT+'/admin.html');await W(800);await p.click('.al-test button');await W(300);await p.click('.al-go');await W(1200);
const go=async(a,c)=>{await p.evaluate(nm=>{const e=[...document.querySelectorAll('.ad-nav .ad-g-h')].find(x=>(x.innerText||'').trim().startsWith(nm));if(e.dataset.in!=='1')e.click()},a);await W(500);await p.evaluate(nm=>{const e=[...document.querySelectorAll('.ad-sub button')].filter(x=>x.offsetParent).find(x=>(x.innerText||'').trim().startsWith(nm));e&&e.click()},c);await W(500)};
const btn=async t=>{const r=await p.evaluate(t=>{const e=[...document.querySelectorAll('button')].filter(x=>x.offsetParent&&!x.disabled).find(x=>(x.innerText||'').trim().includes(t));if(e)e.click();return !!e},t);if(!r)ok(false,'버튼 없음: '+t);await W(400)};
const body=()=>p.evaluate(()=>document.querySelector('.ad-body,.ad-main,main,body').innerText);const toast=()=>p.evaluate(()=>(document.querySelector('.ad-toast')||{}).innerText||'');
const rights=async()=>{await p.evaluate(()=>{const f=[...document.querySelectorAll('.ad-fold-h')].find(x=>x.innerText.includes('권리자'));if(f&&f.getAttribute('aria-expanded')==='false')f.click()});await W(300)};
// 1. 빠진 정보 → 한 번에 채우기 → 되돌리기
await go('악보','악보');const n0=await p.evaluate(()=>document.querySelector('.ad-tabs-miss').innerText);await btn('빠진 정보 있음');await p.screenshot({path:'aflow-1.jpg',type:'jpeg',quality:80});
await p.evaluate(()=>document.querySelectorAll('tbody input[type=checkbox]')[0].click());await W(200);await p.selectOption('.ad-bulk select >> nth=1','성탄절');await p.screenshot({path:'aflow-2.jpg',type:'jpeg',quality:80});await btn('곡에 적용');ok((await toast()).includes('절기'),'한 번에 절기 채우기: '+await toast());
await btn('빠진 정보 있음');
// 2. 악보 수정 → 권리자 · 가격 저장 → 다시 열면 그대로
await p.fill('.ad-find input','그 밤에');await W(300);await p.evaluate(()=>document.querySelector('tbody tr').click());await W(600);
await rights();
await p.fill('.ad-rights-t input[list]','새로운이');await p.screenshot({path:'aflow-3.jpg',type:'jpeg',quality:80});await btn('변경사항 저장');ok((await toast()).includes('새 권리자 새로운이'),'저장하면 새 권리자가 명단에: '+await toast());
await p.fill('.ad-find input','새로운이');await W(300);ok((await p.evaluate(()=>document.querySelectorAll('tbody tr').length))===1,'권리자 이름으로 악보를 찾는다');await p.evaluate(()=>document.querySelector('tbody tr').click());await W(600);
await rights();ok(await p.evaluate(()=>document.querySelector('.ad-rights-t input[list]').value)==='새로운이','다시 열어도 권리자가 남아 있다');ok((await body()).includes('권리자 작곡 새로운이 8%'),'변경 이력에 남는다');
// 3. 복제하면 규칙에 맞는 새 번호
await btn('복제해서 새로 만들기');ok(/JA000\d{3}/.test(await p.evaluate(()=>document.querySelector('tbody tr .ad-code').innerText)),'사본은 새 상품코드: '+await p.evaluate(()=>document.querySelector('tbody tr .ad-code').innerText));
// 4. 정산 — 권리자가 채워졌으니 바로 확정 단계
await go('정산','저작권료');ok(await p.evaluate(()=>document.querySelector('.ad-flow').dataset.step)==='confirm','권리자를 채우면 점검을 지나 확정 단계');ok((await body()).includes('새로운이'),'새 권리자가 정산 표에 나온다');
await btn('확정하고 명세서');await btn('확정합니다');ok(await p.evaluate(()=>document.querySelector('.ad-flow').dataset.step)==='mail','확정하면 메일 단계');
await btn('명에게 보내기');await p.evaluate(()=>[...document.querySelectorAll('.ad-drw-f button')].pop().click());await W(1300);ok((await toast()).includes('1명은 실패'),'실패를 알린다: '+await toast());await p.screenshot({path:'aflow-4.jpg',type:'jpeg',quality:80});
await p.fill('.ad-flow-fix[data-k=fail] input','jiyeol.hong@example.com');await btn('고치고 다시 보내기');await W(1200);ok(!(await p.$('.ad-flow-fix[data-k=fail]')),'주소를 고치면 그분께만 다시');
await btn('지급 표시하러 가기');await btn('지급했습니다');await go('주문','주문');await go('정산','저작권료');ok((await p.evaluate(()=>document.querySelector('.ad-flow-s li:last-child').dataset.ok))==='1','다른 화면에 다녀와도 지급 표시가 남는다');await p.screenshot({path:'aflow-5.jpg',type:'jpeg',quality:80});
// 5. 확정한 달은 요율을 바꿔도 그대로
const pay=()=>p.evaluate(()=>[...document.querySelectorAll('.ad-roy-r')].find(x=>x.innerText.startsWith('새로운이')).innerText.replace(/\s+/g,' '));const a=await pay();await go('악보','악보');await p.fill('.ad-find input','새로운이');await W(300);await p.evaluate(()=>[...document.querySelectorAll('tbody tr')].find(x=>x.innerText.includes('JA000004')).click());await W(600);
await rights();await p.fill('.ad-rights-t .ad-money input','50');await btn('변경사항 저장');await go('정산','저작권료');ok(a===await pay(),'확정한 달 금액은 요율을 바꿔도 그대로');
// 6. 할 일에서 사라진다
ok(!(await p.evaluate(()=>[...document.querySelectorAll('.ad-nav button')].map(x=>x.innerText).join(' '))).includes('확정할 수'),'할 일 정리');
// 7. 곡집 · 컬렉션 · 설정 — 고치고 다른 메뉴에 다녀와도 남는다
await go('악보','곡집');await p.evaluate(()=>document.querySelector('tbody tr').click());await W(500);await p.fill('.ad-drw input.ad-in','중앙성가 52집 개정판');await btn('저장하고 닫기');await go('악보','악보');await p.fill('.ad-find input','JA052001');await W(300);ok((await body()).includes('중앙성가 52집 개정판'),'곡집 이름을 바꾸면 수록곡에도');
await go('악보','컬렉션');await p.evaluate(()=>[...document.querySelectorAll('tbody tr')].find(x=>x.innerText.includes('적은 인원으로')).click());await W(500);ok((await body()).includes('나는 네 아버지라'),'컬렉션마다 자기 수록곡이 열린다');
await p.evaluate(()=>{const i=[...document.querySelectorAll('input.ad-in')].find(x=>x.value==='적은 인원으로');const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;set.call(i,'작은 성가대');i.dispatchEvent(new Event('input',{bubbles:true}))});await W(200);await p.evaluate(()=>document.querySelector('.ad-save .ad-bt-p').click());await W(400);await go('주문','주문');await go('악보','컬렉션');ok((await body()).includes('작은 성가대'),'컬렉션 저장이 남는다');
console.log('errs',errs);if(bad||errs.length)process.exit(1);await b.close()})();
