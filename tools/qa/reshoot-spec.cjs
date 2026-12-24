const E=require('./env.cjs');
const {chromium}=E.pw;const fonts=E.fonts;
const EXE=E.EXE;
const W=ms=>new Promise(r=>setTimeout(r,ms));const fs=require('fs');
const URL='file://'+E.ROOT+'/admin.html';
// finder: [selector, textStartsWith?] → bounding box in page px
const SPEC={
 // q: 주소 뒤에 붙일 값 — ?urgent=1 이면 긴급 띠(D-00 18)가 보입니다
 'D-00-2':{vh:900,full:false,q:'?urgent=1',prep:async(p,h)=>{await h.nav('악보');},
   m:{5:['.ad-side .ad-brand, .ad-side > :first-child'],6:['.ad-srch'],7:['.ad-ico[aria-label^="알림"]'],9:['.ad-nav'],16:['.ad-sub'],17:['.ad-help-b'],18:['.ad-urgent']}},
 'D-00-3':{vh:900,full:false,q:'?urgent=1',prep:async(p,h)=>{await h.nav('홈');await p.click('.ad-ico[aria-label^="알림"]');await W(600);},
   m:{18:['.ad-urgent'],19:['.ad-al']}},
 'D-07':{vh:900,full:true,prep:async(p,h)=>{await h.nav('홈');},
   m:{1:['.ad-hd .ad-seg'],2:['.ad-sales-l'],3:['.ad-sales-r'],4:['.ad-half > :first-child'],5:['.ad-next'],6:['.ad-panel .ad-ph .ad-bt-p','악보 등록'],7:['.ad-ph b','최근 등록한 악보'],8:['.ad-do']}},
 'D-01':{vh:900,full:true,prep:async(p,h)=>{await h.nav('악보');await p.evaluate(()=>{const r=document.querySelector('.ad-tbl tbody tr');r.click()});await W(900);
     const fi=await p.$('input[type=file][accept*="pdf"]');if(fi&&require('fs').existsSync(E.ROOT+'/server/var/scores/JA506002/v1.pdf')){await fi.setInputFiles(E.ROOT+'/server/var/scores/JA506002/v1.pdf');await W(3500);}
     await p.evaluate(()=>{document.querySelectorAll('.ad-sh-b[aria-expanded="false"]').forEach(b=>b.click())});await W(300);
     await p.evaluate(()=>{const f=[...document.querySelectorAll('.ad-fold-h')].find(x=>x.innerText.includes('권리자 ·'));if(f&&f.getAttribute('aria-expanded')!=='true')f.click()});await W(400);},
   m:{1:['.ad-sh b','악보 파일'],3:['button','파일 교체'],4:['.ad-note b','미리보기로 공개할'],5:['.ad-fold-h b','미리듣기'],6:['.ad-lb','곡명'],7:['.ad-lb','수록 곡집'],8:['button','새 곡집'],9:['.ad-lb','분류'],10:['button','새 분류'],
      11:['.ad-lb','권리자'],12:['.ad-rng-h b'],13:['.ad-fold-h b','성경 본문'],15:['.ad-lb','편성'],17:['.ad-lb','곡 소개'],19:['.ad-lb','판매가'],20:['.ad-lb','최소 구매'],21:['.ad-fold-h b','표시 뱃지'],22:['.ad-lb','상품 코드'],23:['.ad-sh b','변경 이력'],
      27:['button','판매 중지'],28:['button','삭제'],29:['button','복제해서'],30:['.ad-more-l b'],31:['.ad-fold-h b','권리자 ·']}},
 // 12/23 — 한 달의 순서(점검 → 확정 · 발행 → 메일 → 지급). D-17은 점검 단계, D-17-2는 확정하고 보낸 뒤 메일 단계
 'D-17':{vh:900,full:true,prep:async(p,h)=>{await h.nav('정산');await h.tab('저작권료');
     await p.evaluate(()=>{[...document.querySelectorAll('.ad-fold-h')].filter(x=>/명세서에 넣을|그래프로/.test(x.innerText)).forEach(x=>x.click())});await W(400);},
   m:{2:['.ad-ph b','권리자에게 줄 명세'],3:['button','넣지 않음'],4:['button','이메일까지'],8:['.ad-roy-ms'],9:['.ad-flow-h'],10:['.ad-ph b','지급액이 많은'],11:['button','파일 다운로드'],13:['.ad-ph b','권리자별 지급액'],15:['.ad-mbox-h','종이 주문'],30:['.ad-subtabs'],31:['.ad-fold-h b','명세서에 넣을'],32:['.ad-fold-h b','그래프로'],
      33:['.ad-flow-s'],34:['.ad-flow-fix[data-k="block"]'],35:['.ad-flow-fix[data-k="warn"]'],40:['.ad-roy-flt']}},
 'D-17-2':{vh:900,full:false,prep:async(p,h)=>{const btn=async t=>{await p.evaluate(t=>[...document.querySelectorAll('button')].filter(x=>x.offsetParent&&!x.disabled).find(x=>x.innerText.includes(t)).click(),t);await W(400)};
     await h.nav('정산');await h.tab('저작권료');await btn('저작권료 없는 곡');await btn('확정하고 명세서');await btn('확정합니다');await btn('명에게 보내기');await p.evaluate(()=>[...document.querySelectorAll('.ad-drw-f button')].pop().click());await W(6500);},
   m:{33:['.ad-flow-s'],37:['.ad-flow-fix[data-k="fail"]'],35:['.ad-flow-fix[data-k="warn"]'],13:['.ad-ph b','권리자별 지급액'],40:['.ad-roy-flt']}},
 // 12/19 추가 — 왼쪽 메뉴가 바뀐 뒤 D-02~D-16 다시 찍기
 'D-02':{vh:900,full:false,prep:async(p,h)=>{await h.nav('주문');await h.tab('주문');},
   m:{1:['.ad-tbl tbody tr'],3:['.ad-tbl'],4:['button','재발급'],5:['button','환불'],7:['button','엑셀 다운로드']}},
 // D-02-2: 첫 주문 줄을 눌러 주문 상세 서랍을 연 모습 (D-02의 두 번째 그림)
 'D-02-2':{vh:900,full:false,prep:async(p,h)=>{await h.nav('주문');await h.tab('주문');await p.evaluate(()=>[...document.querySelectorAll('.ad-tbl tbody tr')].find(r=>r.innerText.includes('0000010')).click());await W(900);},
   m:{1:['.ad-drw-p'],4:['.ad-drw-f button','재발급'],5:['.ad-drw-f button','환불'],8:['.ad-reqbox']}},
 'D-03':{vh:900,full:true,prep:async(p,h)=>{await h.nav('화면 관리');await h.tab('홈 편성');
     await p.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.innerText.includes('배너 관리하기')).click());await W(700);
     await p.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.innerText.trim()==='수정').click());await W(900);},
   m:{1:['button','배너 목록'],3:['.ad-sh b','형식'],4:['.ad-lb','이름표 설명'],5:['.ad-lb','제목'],6:['.ad-lb','설명'],7:['.ad-lb','버튼 문구'],8:['.ad-lb','배경 색'],9:['b','통이미지'],
      11:['.ad-hspec-mini'],12:['.ad-lb','누르면 이동'],13:['.ad-lb','노출 기간'],14:['.ad-save-r']}},
 'D-04':{vh:900,full:true,prep:async(p,h)=>{await h.nav('정산');await h.tab('매출');},
   m:{1:['.ad-cards'],2:['.ad-ph b','월별 정산액'],3:['.ad-tbl'],4:['button','엑셀 다운로드']}},
 'D-05':{vh:900,full:true,prep:async(p,h)=>{await h.nav('회원');},
   m:{1:['.ad-mem-q'],2:['.ad-seg'],3:['.ad-tbl'],4:['button','보기'],5:['button','펼치기'],6:['.ad-ph b','개인정보 열람']}},
 'D-06':{vh:900,full:true,prep:async(p,h)=>{await h.nav('화면 관리');await h.tab('메뉴');},
   m:{1:['.ad-ph b','상단 메뉴'],2:['.ad-lb','이름'],3:['.ad-lb','연결'],4:['.ad-lb','노출 기간'],5:['.ad-lb','NEW'],6:['.ad-mn-snb-h'],7:['.ad-poltabs button','서비스 탭'],8:['.ad-save-r']}},
 'D-08':{vh:900,full:true,prep:async(p,h)=>{await h.nav('악보');await h.tab('악보');await p.evaluate(()=>[...document.querySelectorAll('tbody input[type=checkbox]')].slice(0,2).forEach(x=>x.click()));await W(400);},
   m:{1:['.ad-tabs'],2:['.ad-find'],3:['button','악보 등록'],4:['.ad-tbl'],5:['button','수정'],6:['button','복제'],8:['.ad-tabs-miss'],9:['.ad-bulk']}},
 // D-09: 서랍을 다 보이게 높이 1500. 2(곡집 등록)는 서랍에 가려 표시 안 함
 'D-09':{vh:1500,full:false,prep:async(p,h)=>{await h.nav('악보');await h.tab('곡집');await p.evaluate(()=>document.querySelector('.ad-tbl tbody tr').click());await W(900);},
   m:{1:['.ad-tbl'],3:['.ad-lb','곡집명'],4:['.ad-lb','분류'],5:['.ad-lb','표지'],6:['.ad-lb','소개 문구'],7:['.ad-lb','대표곡'],8:['.ad-lb','실물 곡집'],9:['.ad-lb','파트연습실'],
      10:['.ad-lb','수록곡 순서'],11:['.ad-lb','상태'],12:['button','곡집 삭제'],13:['button','저장하고 닫기']}},
 'D-10':{vh:1000,full:true,prep:async(p,h)=>{await h.nav('악보');await h.tab('컬렉션');await p.evaluate(()=>[...document.querySelectorAll('tbody tr')].find(r=>r.innerText.includes('진선미')).click());await W(2200);},
   m:{5:['.ad-ckind'],7:['.ad-cwho'],8:['.ad-cphoto'],9:['[data-f=ko]'],10:['[data-f=lead]'],11:['[data-f=body]'],12:['.ad-mood'],13:['[data-f=close]'],14:['[data-f=head]'],15:['.ad-add'],16:['.ad-cflow'],17:['.ad-cnote'],18:['.ad-collv'],19:['.ad-save-r']}},
 'D-11':{vh:900,full:true,prep:async(p,h)=>{await h.nav('악보');await h.tab('분류');await p.evaluate(()=>document.querySelector('.ad-set').click());await W(600);},
   m:{1:['.ad-poltabs'],2:['.ad-blk-h'],3:['button','분류 추가'],4:['.ad-blk-a > :last-child'],5:['.ad-lb','영문 표기'],6:['.ad-lb','하위 분류'],7:['.ad-poltabs button','편성'],8:['.ad-poltabs button','절기']}},
 'D-12':{vh:900,full:true,prep:async(p,h)=>{await h.nav('주문');await h.tab('다운로드 이력');},
   m:{1:['.ad-tabs'],2:['.ad-tbl'],3:['th','주문자'],4:['button','이름 펼치기'],5:['.ad-note','주의는'],6:['button','엑셀 다운로드'],7:['th','확인']}},
 'D-13':{vh:900,full:true,prep:async(p,h)=>{await h.nav('화면 관리');await h.tab('홈 편성');},
   m:{1:['.ad-blk-n b','메인 배너'],2:['.ad-blk-n b','바로 찾기'],5:['.ad-blk-n b','베스트 순위'],6:['.ad-blk-n b','이번 절기'],8:['.ad-blk-n b','곡집으로 찾기'],9:['.ad-srchset-h b','추천 검색어'],10:['.ad-srchset-h b','제외할 검색어'],11:['.ad-save-r']}},
 'D-14':{vh:900,full:true,prep:async(p,h)=>{await h.nav('화면 관리');await h.tab('이용안내');},
   m:{1:['.ad-sh b','3단계'],2:['.ad-sh b','자주 묻는'],3:['.ad-save-r']}},
 'D-15':{vh:900,full:false,prep:async(p,h)=>{await h.nav('화면 관리');await h.tab('약관');},
   m:{1:['.ad-poltabs'],2:['textarea.ad-in'],4:['button','고객 화면에서'],5:['button','수정 이력'],6:['.ad-save-l'],7:['.ad-save-r']}},
 'D-16':{vh:900,full:true,prep:async(p,h)=>{await h.nav('설정');},
   m:{1:['.ad-poltabs button','사업자'],2:['.ad-poltabs button','결제 수단'],3:['.ad-poltabs button','워터마크'],7:['.ad-poltabs button','PDF 보호'],12:['.ad-poltabs button','파일 규격'],14:['.ad-poltabs button','이상 감지'],15:['.ad-poltabs button','공유 미리보기'],
      16:['.ad-poltabs button','연동 상태'],17:['.ad-poltabs button','담당자'],18:['.ad-save-r']}},
};
(async()=>{const b=await chromium.launch({executablePath:EXE});const out={};
// 인자로 화면 ID를 주면 그것만 찍음 (예: node reshoot-spec.cjs D-02 D-03)
const ONLY=process.argv.slice(2);
for(const [id,sp] of Object.entries(SPEC)){if(ONLY.length&&!ONLY.includes(id))continue;
 const p=await b.newPage({viewport:{width:1440,height:sp.vh},deviceScaleFactor:1.5});await fonts(p);
 await p.goto(URL+(sp.q||''));await W(800);await p.click('.al-test button');await W(300);await p.click('.al-go');await W(1300);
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
let prev={};try{prev=JSON.parse(fs.readFileSync('reshoot/boxes.json','utf8'))}catch(e){}
fs.writeFileSync('reshoot/boxes.json',JSON.stringify(Object.assign(prev,out),null,1));await b.close();})();
