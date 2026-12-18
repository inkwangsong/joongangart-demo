const E=require('./env.cjs');
const {chromium}=E.pw;const fonts=E.fonts;
const EXE=E.EXE;
const W=ms=>new Promise(r=>setTimeout(r,ms));const fs=require('fs');
const URL='file://'+E.ROOT+'/admin.html';
// finder: [selector, textStartsWith?] → bounding box in page px
const SPEC={
 'D-00-2':{vh:900,full:false,prep:async(p,h)=>{await h.nav('악보');},
   m:{5:['.ad-side .ad-brand, .ad-side > :first-child'],6:['.ad-srch'],7:['.ad-ico[aria-label^="알림"]'],9:['.ad-nav'],16:['.ad-sub'],17:['.ad-help-b']}},
 'D-07':{vh:900,full:true,prep:async(p,h)=>{await h.nav('홈');},
   m:{1:['.ad-dashbar .ad-seg'],2:['.ad-card-n'],3:['.ad-ph b','월별 매출'],4:['.ad-ph b','분류별 매출'],5:['.ad-note b','부활절'],6:['.ad-panel .ad-ph .ad-bt-p','악보 등록'],7:['.ad-ph b','최근 등록한 악보'],8:['.ad-todo-h b']}},
 'D-01':{vh:900,full:true,prep:async(p,h)=>{await h.nav('악보');await p.evaluate(()=>{const r=document.querySelector('.ad-tbl tbody tr');r.click()});await W(900);
     const fi=await p.$('input[type=file][accept*="pdf"]');if(fi&&require('fs').existsSync(E.ROOT+'/server/var/scores/WF01002/v1.pdf')){await fi.setInputFiles(E.ROOT+'/server/var/scores/WF01002/v1.pdf');await W(3500);}
     await p.evaluate(()=>{document.querySelectorAll('.ad-sh-b[aria-expanded="false"]').forEach(b=>b.click())});await W(300);
     await p.evaluate(()=>{const f=[...document.querySelectorAll('.ad-fold-h')].find(x=>x.innerText.includes('권리자 ·'));if(f&&f.getAttribute('aria-expanded')!=='true')f.click()});await W(400);},
   m:{1:['.ad-sh b','악보 파일'],3:['button','파일 교체'],4:['.ad-note b','미리보기로 공개할'],5:['.ad-fold-h b','미리듣기'],6:['.ad-lb','곡명'],7:['.ad-lb','수록 곡집'],8:['button','새 곡집'],9:['.ad-lb','분류'],10:['button','새 분류'],
      11:['.ad-lb','권리자'],12:['.ad-rng-h b'],13:['.ad-fold-h b','성경 본문'],15:['.ad-lb','편성'],17:['.ad-lb','곡 소개'],19:['.ad-lb','판매가'],20:['.ad-lb','최소 구매'],21:['.ad-fold-h b','표시 뱃지'],22:['.ad-lb','상품 코드'],23:['.ad-sh b','변경 이력'],
      27:['button','판매 중지'],28:['button','삭제'],29:['button','복제해서'],30:['.ad-more-l b'],31:['.ad-fold-h b','권리자 ·']}},
 'D-17':{vh:900,full:true,prep:async(p,h)=>{await h.nav('정산');await h.tab('저작권료');
     await p.evaluate(()=>{[...document.querySelectorAll('.ad-fold-h')].filter(x=>/명세서에 넣을|그래프로/.test(x.innerText)).forEach(x=>x.click())});await W(400);},
   m:{1:['.ad-note b','따로 적어'],2:['.ad-ph b','권리자에게 줄 명세'],3:['button','넣지 않음'],4:['button','이메일까지'],8:['.ad-roy-top .ad-seg'],9:['.ad-cards'],10:['.ad-ph b','지급액이 많은'],11:['button','엑셀 다운로드'],12:['button','지급 명세서 만들기'],13:['.ad-ph b','권리자별 지급액'],15:['.ad-mbox-h','종이 주문'],30:['.ad-subtabs'],31:['.ad-fold-h b','명세서에 넣을'],32:['.ad-fold-h b','그래프로']}},
};
(async()=>{const b=await chromium.launch({executablePath:EXE});const out={};
for(const [id,sp] of Object.entries(SPEC)){
 const p=await b.newPage({viewport:{width:1440,height:sp.vh},deviceScaleFactor:1.5});await fonts(p);
 await p.goto(URL);await W(800);await p.click('.al-test button');await W(300);await p.click('.al-go');await W(1300);
 const h={nav:async nm=>{await p.evaluate(nm=>{{const e=[...document.querySelectorAll('.ad-nav .ad-g-h')].find(x=>(x.innerText||'').trim().startsWith(nm));if(e.dataset.in!=='1')e.click()}},nm);await W(700)},
   tab:async nm=>{await p.evaluate(nm=>{[...document.querySelectorAll('.ad-sub button, .ad-msub button')].filter(x=>x.offsetParent).find(x=>(x.innerText||'').trim().startsWith(nm)).click()},nm);await W(700)}};
 await sp.prep(p,h);await p.mouse.move(0,0);await W(300);
 let H=sp.vh;
 if(sp.full){for(let i=0;i<3;i++){H=await p.evaluate(()=>document.documentElement.scrollHeight);await p.setViewportSize({width:1440,height:H});await W(500);}
   H=await p.evaluate(()=>document.documentElement.scrollHeight);await p.setViewportSize({width:1440,height:H});await W(400);}
 const boxes={};
 for(const [n,[sel,tx]] of Object.entries(sp.m)){
  boxes[n]=await p.evaluate(([sel,tx])=>{const els=[...document.querySelectorAll(sel)].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&(!tx||(e.innerText||'').trim().startsWith(tx)||(tx.length>3&&(e.innerText||'').trim().includes(tx)&&e.children.length<4))});
   const e=els[0];if(!e)return null;const r=e.getBoundingClientRect();return {x:r.left+scrollX,y:r.top+scrollY,w:r.width,h:r.height}},[sel,tx]);
 }
 // sticky top bar: full-page screenshot keeps it at top; fine
 await p.screenshot({path:`reshoot/${id}.jpg`,type:'jpeg',quality:80,fullPage:false});
 out[id]={W:1440,H,boxes};console.log(id,H,Object.entries(boxes).filter(([k,v])=>!v).map(([k])=>k).join(',')||'all found');
 await p.close();}
fs.writeFileSync('reshoot/boxes.json',JSON.stringify(out,null,1));await b.close();})();
