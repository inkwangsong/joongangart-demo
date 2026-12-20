// 아이패드 13인치(세로 1032×1376 · 가로 1376×1032) 점검 — 미리보기 · 공유 · 로그인 · 연동 동의 · 주문 · 결제창 · 다운로드 창을 찍고, 모달이 열린 동안 뒤 페이지가 고정되는지 잽니다 (12/19)
// 사용: node tools/qa/ipad.cjs [p|l] → /tmp/ip-*.png
const E = require('./env.cjs'); const { chromium } = E.pw;
const W = (ms) => new Promise((r) => setTimeout(r, ms));
const clickText = (p, re, sel = 'button') => p.evaluate(([re, sel]) => { const r = new RegExp(re); const e = [...document.querySelectorAll(sel)].filter((x) => x.offsetParent !== null).find((x) => r.test(x.textContent.trim())); if (e) { e.click(); return true; } return false; }, [re, sel]);
(async () => {
  const b = await chromium.launch({ executablePath: E.EXE }); const errs = []; const only = process.argv[2];
  for (const [w, h, o] of [[1032, 1376, 'p'], [1376, 1032, 'l']]) {
    if (only && only !== o) continue;
    const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: true });
    const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(String(e)));
    const shot = (n) => p.screenshot({ path: `/tmp/ip-${o}-${n}.png` });
    await p.goto('file://' + E.ROOT + '/sheet.html#/cat/찬양곡'); await W(1200);
    await p.evaluate(() => window.scrollTo(0, 600)); await W(300);
    await p.click('.jm-pv-bt'); await W(900); await shot('pv');
    const lock = await p.evaluate(() => ({ pos: document.body.style.position, top: document.body.style.top }));
    await p.mouse.wheel(0, 800); await W(300);
    const y1 = await p.evaluate(() => window.scrollY);
    await p.keyboard.press('Escape'); await W(400);
    const y2 = await p.evaluate(() => window.scrollY);
    console.log(o, 'lock', lock, 'scrollY in modal', y1, 'after close', y2);
    await p.evaluate(() => { location.hash = '#/score/JA052001'; }); await W(1000); await shot('detail');
    await clickText(p, '^공유'); await W(400); await shot('share'); await p.keyboard.press('Escape');
    await clickText(p, '^바로 구매'); await W(900); await shot('buy1');
    await clickText(p, '^로그인|로그인하고'); await W(800);
    await clickText(p, '자동 입력'); await W(200); await clickText(p, '^로그인$', '.c2 button'); await W(1500); await shot('afterlogin');
    await clickText(p, '아래 내용에 모두 동의'); await W(200); await clickText(p, '동의하고 시작하기'); await W(1000); await clickText(p, '^바로 구매'); await W(1000); await shot('order');
    await p.click('.jm-copy-ck'); await p.click('.jm-agree'); await W(200);
    await p.evaluate(() => { const e = [...document.querySelectorAll('.jm-mid button')].pop(); e.scrollIntoView(); e.click(); }); await W(900); await shot('pg');
    await clickText(p, '^다음$', '.jm-pw button'); await W(500); await shot('pg2');
    for (let i = 0; i < 4; i++) { const ok = await clickText(p, '결제|인증|확인|다음', '.jm-pw button'); await W(900); if (!(await p.$('.jm-pw'))) break; }
    await shot('done');
    await p.evaluate(() => { location.hash = '#/library'; }); await W(1000); await shot('lib');
    await clickText(p, '^다운로드'); await W(900); await shot('down');
    await ctx.close();
  }
  console.log('errs', errs); await b.close();
})();
