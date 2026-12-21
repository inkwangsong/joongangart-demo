/* 긴 지급 명세서(곡 70개)가 줄 경계에서 여러 장으로 나뉘는지 (12/21) — node tools/qa/stmt-long.cjs */
const E=require('./env.cjs');const F=require('./fonts.cjs');const fs=require('fs');
(async()=>{const b=await E.pw.chromium.launch({executablePath:E.EXE});const ctx=await b.newContext();await F(ctx);
const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(String(e)));
await p.goto('file://'+E.ROOT+'/admin.html');await p.waitForTimeout(1000);
const rows=Array.from({length:70},(_,i)=>`<tr><td>JA052${String(i+1).padStart(3,'0')}</td><td>시험 곡 ${i+1}</td><td>작곡</td><td>10%</td><td>3부</td><td>3,000원</td><td>300원</td></tr>`).join('');
const html=`<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;font:13px/1.7 sans-serif}.pg{max-width:800px;margin:20px auto;padding:44px 46px;background:#fff}td{padding:6px;border-bottom:1px solid #ddd}</style></head><body><section class="pg"><h1>저작권료 지급 명세서</h1><table class="hd"><tr><td>권리자</td></tr></table><h3>곡별 내역</h3><table>${rows}</table><p>안내 문구</p><footer>바닥글</footer></section></body></html>`;
const arr=await p.evaluate(async(h)=>Array.from(await window.__jaStmtPdf(h,'700101')),html);
const out=require('path').join(__dirname,'out','stmt-long.pdf');fs.mkdirSync(require('path').dirname(out),{recursive:true});fs.writeFileSync(out,Buffer.from(arr));
const n=Number(require('child_process').execFileSync('qpdf',['--password=700101','--show-npages',out]).toString().trim());
console.log('pages',n,'errs',errs);if(n<2||errs.length){console.error('FAIL');process.exit(1)}await b.close()})();
