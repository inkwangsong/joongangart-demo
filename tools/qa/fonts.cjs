const fs=require('fs'),path=require('path');
const NM=require('path').join(__dirname,'node_modules')+'/';
const PT=NM+'pretendard/dist/web/';
function fsCss(pkg,fam,ws){ // fontsource: 패밀리 css 하나로 합치기
  const dir=NM+'@fontsource/'+pkg+'/';
  return ws.map(w=>fs.readFileSync(dir+w+'.css','utf8').replace(/url\(\.\/files\//g,'url(file://'+dir+'files/')).join('\n');
}
module.exports=async function(ctx){
  await ctx.route(/cdn\.jsdelivr\.net\/gh\/orioncactus\/pretendard@v1\.3\.9\/(.*)/,(r,q)=>{
    const rel=q.url().split('pretendard@v1.3.9/')[1].split('?')[0]; const f=path.join(NM+'pretendard/',rel);
    if(!fs.existsSync(f)) return r.abort();
    if(f.endsWith('.css')){ const css=fs.readFileSync(f,'utf8').replace(/url\(['"]?\.\/?(woff2?\/[^'")]+)['"]?\)/g,(m,p)=>'url(file://'+path.dirname(f)+'/'+p+')').replace(/url\(['"]?(\.\/)?([A-Za-z0-9_.-]+\.woff2?)['"]?\)/g,(m,d,p)=>'url(file://'+path.dirname(f)+'/'+p+')'); return r.fulfill({body:css,contentType:'text/css'}); }
    return r.fulfill({path:f});
  });
  const GCSS=fsCss('jetbrains-mono',null,['500','700'])+'\n'+fsCss('noto-serif-kr',null,['500','700','900']);
  await ctx.route(/fonts\.googleapis\.com\/css2/,r=>r.fulfill({body:GCSS,contentType:'text/css'}));
  await ctx.route(/fonts\.gstatic\.com/,r=>r.abort());
  await ctx.route(/cdnjs\.cloudflare\.com\/ajax\/libs\/pdf\.js\/3\.11\.174\/(.*)/,r=>r.abort());
  /* 12/20 — 시안이 PDF를 만들 때 쓰는 jsPDF · html2canvas는 CDN 대신 로컬 사본으로 */
  await ctx.route(/jspdf[@/].*jspdf\.umd\.min\.js/,r=>r.fulfill({path:NM+'jspdf/dist/jspdf.umd.min.js',contentType:'text/javascript'}));
  await ctx.route(/html2canvas[@/].*html2canvas\.min\.js/,r=>r.fulfill({path:NM+'html2canvas/dist/html2canvas.min.js',contentType:'text/javascript'}));
};
