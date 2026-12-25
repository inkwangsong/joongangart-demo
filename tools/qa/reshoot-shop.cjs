// 고객 화면 기획서 그림 다시 찍기 (12/22) — 관리자용 reshoot-spec.cjs와 같은 방식.
// node reshoot-shop.cjs [화면ID …] → out/reshoot/<ID>.jpg · boxes.json → python3 update_spec_fig.py B-03:B-03 …
const E=require('./env.cjs');const fs=require('fs');const W=ms=>new Promise(r=>setTimeout(r,ms));
const URL='file://'+E.ROOT+'/sheet.html';
const buy=async(p,h)=>{for(const c of ['JA504004','JA052004','JA505011']){await p.evaluate(c=>{location.hash='#/score/'+c;window.dispatchEvent(new PopStateEvent('popstate'))},c);await W(400);await h.click('.jm-acts .jm-bt','장바구니');}await h.click('.jm-toast-a');await W(500);};
const order=async(p,h)=>{await buy(p,h);await h.click('.jo-side .jm-bt','주문하기');await h.click('button','자동 입력');await h.click('.c2-go',null,1);await W(1600);await h.click('button','모두 동의');await h.click('.c2-go',null,1);await W(1300);};
const paid=async(p,h)=>{await order(p,h);await h.click('.jm-copy-ck');await h.click('.jm-agree');await h.click('.jo-side .jm-bt');await W(400);await h.click('.jm-pw-go');await W(2200);await h.click('button','내 악보함 가기');await W(500);};
const goto=h=>async p=>{await p.evaluate(h=>{location.hash=h;window.dispatchEvent(new PopStateEvent('popstate'))},h);await W(900);};
const SPEC={
 'A-03':{prep:goto('#/score/JA052001'),m:{1:['.jd-crumb'],2:['.da-pg'],3:['.da-acts .ca-bt:not(.is-main)'],4:['.da-acts .is-main'],5:['.da-bd'],6:['.da-tx h1'],7:['.da-cr > :last-child'],8:['.da-by'],10:['.da-box .jm-qty'],12:['.da-say'],13:['.da-spec'],14:['.da-code .jm-code'],15:['.da-desc'],16:['.jm-buy-h'],17:['.jm-buy-presets'],18:['.jm-buy-note'],19:['.jm-buy-total'],20:['.jm-acts .jm-bt:nth-child(1)'],21:['.jm-acts .jm-bt:nth-child(2)'],22:['.jm-acts > :nth-child(3)'],23:['.da .jm-assure'],24:['.da .jm-rng'],25:['.da .jm-bib'],26:['.da .jm-prac'],27:['.da-coll'],28:['.da-tip'],29:['.da-rel section:first-child h2'],30:['.da-rel section:nth-child(2) h2'],31:['.jd-a-use dl']}},
 'A-05':{prep:async(p,h)=>{await goto('#/book/'+encodeURIComponent('중앙성가 52집'))(p);await p.evaluate(()=>[...document.querySelectorAll('.jm-booktbl .jm-qty-add')].slice(0,2).forEach(x=>x.click()));await W(500);},m:{1:['.jm-crumb'],2:['.jm-bookhero-in'],3:['.jm-bk-bt'],4:['.jm-bk-link'],5:['.jm-booktbl thead .jm-sck'],6:['.jm-booktbl tbody tr'],7:['.jm-booktbl tbody tr[data-on="1"] td:nth-child(6) > *'],8:['.jm-selbar-in > :nth-child(1)'],9:['.jm-selbar .jm-bt:last-child'],10:['.jm-selbar .jm-bt']}},
 'A-06':{prep:goto('#/collection/easter27'),m:{1:['.ca .jm-crumb'],2:['.ca-hero h1'],3:['.ca-bt.is-main'],4:['.ca-bt:not(.is-main)'],6:['.ca-say'],7:['.ca-list'],8:['.ca-cards'],9:['.ca-when'],10:['.ca-box'],11:['.ca-who']}},
 'A-01':{prep:async()=>{},m:{1:['.jm-hero-art'],2:['.jm-hero-tabs'],3:['.jm-hero-arws'],4:['.jm-hero-tx h1'],5:['.jm-quick-r:nth-child(1) .jm-quick-g'],6:['.jm-quick-r:nth-child(2) .jm-quick-g'],7:['.jm-quick-g [data-k="more"]'],10:['.jm-up-l'],11:['.jm-now-list'],12:['.jm-now-more'],13:['.jm-hx .jm-grid'],14:['.jm-hx .jm-best'],15:['.jm-books']}},
 'A-11':{q:'?home=p',prep:async()=>{},m:{1:['.jp-ask h1'],2:['.jp-cur'],3:['.jp-res ul'],4:['.jp-all'],5:['.jp-plan h2'],6:['.jp-plan dl'],7:['.jp-picks'],8:['.jp-best ol'],9:['.jp-cards'],10:['.jp-books ul'],11:['.jp-conds'],12:['.jp-ban']}},
 'B-03':{prep:buy,m:{1:['.jo-list'],2:['.jo-list .jq'],3:['.jo-del'],4:['.jo-tot'],5:['.jo-more'],6:['.jo-side .jm-bt'],7:['.jo-bulk']}},
 'B-04':{prep:order,m:{1:['.jo-list'],2:['.jm-ftb'],3:['.jm-pays'],4:['.jm-copy'],5:['.jm-agree'],6:['.jo-side .jm-bt'],7:['.jo-need']}},
 'B-05':{prep:async(p,h)=>{await order(p,h);await h.click('.jm-copy-ck');await h.click('.jm-agree');await h.click('.jo-side .jm-bt');await W(600);},el:'.jm-pw',m:{1:['.jm-pw-now'],2:['.jm-pw-cards'],3:['.jm-pw-go'],4:['.jm-pw-h button']}},
 'C-03':{prep:async(p,h)=>{await paid(p,h);await h.click('.jl li:nth-child(1) input');await h.click('.jl li:nth-child(2) input');},m:{1:['.jl li input'],2:['.jl li'],3:['.jl-sub a'],4:['.jl-dl .jm-bt'],11:['.jl-bar']}},
};
(async()=>{const b=await E.pw.chromium.launch({executablePath:E.EXE});const out={};const ONLY=process.argv.slice(2);fs.mkdirSync('reshoot',{recursive:true});
for(const [id,sp] of Object.entries(SPEC)){if(ONLY.length&&!ONLY.includes(id))continue;
 const p=await b.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1.5});await E.fonts(p);
 const h={click:async(sel,t,last)=>{await p.evaluate(([sel,t,last])=>{const a=[...document.querySelectorAll(sel)].filter(x=>x.offsetParent&&(!t||x.innerText.includes(t)));const e=last?a.pop():a[0];if(e)e.click();else console.log('miss',sel)},[sel,t,last]);await W(450);}};
 await p.goto(URL+(sp.q||'?home=a'));await W(1800);await sp.prep(p,h);
 await p.addStyleTag({content:'.jm-hsw,.jm-toast{display:none!important}.jo-side,.jl-bar{position:static!important}'});await p.evaluate(()=>scrollTo(0,0));await W(300);
 // 바닥(회사 정보)은 A-00에 있으므로 자릅니다
 const c=sp.el?await (await p.$(sp.el)).boundingBox():{x:0,y:0,width:1440,height:await p.evaluate(()=>{const f=document.querySelector('.jm-ft, footer');return Math.round(f?f.getBoundingClientRect().top+scrollY:document.documentElement.scrollHeight)})};
 if(!sp.el){await p.setViewportSize({width:1440,height:Math.max(900,c.height)});await W(400);}   /* 화면 아래에 붙는 띠가 그림 가운데를 가리지 않게 (12/23) */
 const boxes={};for(const [n,[sel]] of Object.entries(sp.m))boxes[n]=await p.evaluate(([sel,cx,cy])=>{const e=[...document.querySelectorAll(sel)].find(x=>x.getBoundingClientRect().width>0);if(!e)return null;const r=e.getBoundingClientRect();return{x:r.left+scrollX-cx,y:r.top+scrollY-cy,w:r.width,h:r.height}},[sel,c.x,c.y]);
 await p.screenshot({path:`reshoot/${id}.jpg`,type:'jpeg',quality:82,fullPage:!sp.el,clip:c});
 out[id]={W:Math.round(c.width),H:Math.round(c.height),boxes};console.log(id,Math.round(c.height),Object.entries(boxes).filter(([,v])=>!v).map(([k])=>k).join()||'all found');await p.close();}
const f='reshoot/boxes.json';let prev={};try{prev=JSON.parse(fs.readFileSync(f,'utf8'))}catch(e){}fs.writeFileSync(f,JSON.stringify(Object.assign(prev,out),null,1));await b.close();})();
