// 홈 A(배너형) 운영 규모 점검 (12/23 — 12/22에는 A+ 용이었고, A+는 채택하지 않아 ?home=p 로 기록만) — 시안 곡 14개를 3,000개로 늘리고, 실제 운영에서 나올 데이터(긴 곡명 · 곡집/편곡자/절기 없음 · 늘어난 절기와 편성 · 큰 금액 · 판매 0)를 넣어 화면이 버티는지 봅니다.
// 사용: node tools/qa/scale.cjs → out/scale-<상황>-<폭>.png · 실패하면 종료 코드 1. sheet.html은 건드리지 않습니다.
const E = require('./env.cjs'); const fs = require('fs'); const path = require('path');
const { build } = require(path.join(E.ROOT, 'node_modules/esbuild'));
const BIG = `
const __T = ['주', '은혜로우신 하나님의 크신 사랑을 찬양하며 온 땅이 노래하네', '하나님의 어린양', '내 영혼이 은총 입어 중한 죄짐 벗고 보니 슬픔 많은 이 세상도 천국으로 화하도다', 'Gloria in excelsis Deo (대영광송)', '부활하신주님을찬양하라할렐루야아멘'];
const __S = ['부활절', '성탄절', '일반예배', '종교개혁주일', '성령강림절', '감사절', undefined];
const __V = ['SATB', 'SAB', 'SSA', 'TTBB', '피아노', '총보', undefined];
if (window.__scale === 'zero') PRODUCTS.forEach((p) => { p.sales = 0; });
if (window.__scale === 'big') for (let i = 0; i < 3000; i += 1) {
  const b = PRODUCTS[i % 14];
  PRODUCTS.push({ ...b, id: 1000 + i, code: 'JA9' + String(i).padStart(5, '0'), title: __T[i % 6] + (i % 6 === 0 ? '' : ' ' + i), book: i % 5 === 0 ? undefined : b.book, arr: i % 7 === 0 ? '' : b.arr,
    season: __S[i % 7], voice: __V[(i * 3 + (i / 7 | 0)) % 7], acc: i % 11 ? b.acc : undefined, level: i % 13 ? b.level : undefined, price: i % 9 ? b.price : 15000, sales: i % 4 ? 5000 - i : 0, badges: i > 2900 ? ['new'] : [], move: '—', range: b.range });
}
`;
(async () => {
  let src = fs.readFileSync(path.join(E.ROOT, 'src/shop.jsx'), 'utf8').replace('export default function JoongangArtDigitalSheet', 'function JoongangArtDigitalSheet');
  const put = (a, b) => { if (!src.includes(a)) throw new Error('자리를 못 찾음: ' + a); src = src.replace(a, b); };
  put('const QUICK_CONDS = ', BIG + 'const QUICK_CONDS = ');
  put("  { k: '일반예배', d: '연중 주일 예배', date: null },", "  { k: '일반예배', d: '연중 주일 예배', date: null },\n  { k: '종교개혁주일', d: '', date: '2027-10-31' }, { k: '성령강림절', d: '', date: '2027-05-16' }, { k: '감사절', d: '', date: '2027-11-21' },");
  put('function fillDate(t) {', `if (window.__scale === 'big') HERO_SLIDES.push(
    { ...HERO_SLIDES[0], id: 'x4', tone: 'green', kicker: 'NEW · 창립기념주일과 임직식에 부르는 찬양', t1: '은혜로우신 하나님의 크신 사랑을', t2: '「온 땅이 노래하는 창립기념 감사 칸타타」' },
    { ...HERO_SLIDES[2], id: 'x5', tone: 'gold', cta: '오케스트라 총보와 파트보 모두 보기' });\nfunction fillDate(t) {`);
  src += "\nimport { createRoot } from 'react-dom/client';\ncreateRoot(document.getElementById('root')).render(<JoongangArtDigitalSheet />);\n";
  const r = await build({ stdin: { contents: src, resolveDir: path.join(E.ROOT, 'src'), loader: 'jsx' }, bundle: true, minify: true, format: 'iife', target: 'es2019', jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' }, write: false });
  const html = fs.readFileSync(path.join(E.ROOT, 'sheet.html'), 'utf8'); const a = html.indexOf('<script>'); const z = html.lastIndexOf('</script>');
  const file = path.join(E.ROOT, '.build/scale.html'); fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, html.slice(0, a) + '<script>' + r.outputFiles[0].text + html.slice(z));
  const b = await E.pw.chromium.launch({ executablePath: E.EXE }); let bad = 0;
  const ok = (c, m) => { if (!c) { bad += 1; } console.log((c ? '통과 ' : '실패 ') + m); };
  for (const mode of ['big', 'zero']) for (const w of [1440, 820, 390]) {
    const p = await b.newPage({ viewport: { width: w, height: 900 } }); await E.fonts(p); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    await p.addInitScript((m) => { window.__scale = m; }, mode);
    await p.goto('file://' + file + '?home=a'); await p.waitForTimeout(1500); await p.addStyleTag({ content: '.jm-hsw{display:none!important}' });
    const t = `[${mode} ${w}]`;
    const over = () => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    ok(!errs.length, `${t} 오류 없음 ${errs}`); ok(await over() <= 0, `${t} 가로 넘침 없음`);
    if (mode === 'big') {
      ok(await p.locator('.jm-hero-tabs button').count() === 5, `${t} 배너 5장`);
      for (let i = 0; i < 4; i += 1) { await p.click('.jm-hero-arws button:last-child'); await p.waitForTimeout(120); ok(await over() <= 0, `${t} 배너 ${i + 2} 넘침 없음`); }
      await p.waitForTimeout(700); await p.screenshot({ path: `${E.OUT || '.'}/scale-hero5-${w}.png` });
      ok(await p.locator('.jm-quick-r').first().locator('button').count() >= 6, `${t} 절기 단추가 데이터만큼 늘어남`);
      const cut = await p.evaluate(() => [...document.querySelectorAll('.jm-hx .jm-scorethumb')].filter((s) => s.getBoundingClientRect().width).flatMap((s) => [...s.querySelectorAll('text')].filter((x) => Number(x.getAttribute('font-size')) >= 28 && x.getBBox().x + x.getBBox().width > 412).map((x) => x.textContent)));
      ok(!cut.length, `${t} 썸네일 곡명이 종이 안에 있음 ${cut.slice(0, 3)}`);
      const lap = await p.evaluate(() => [...document.querySelectorAll('.jm-hx .jm-best li')].filter((li) => { const r = (q) => li.querySelector(q).getBoundingClientRect(); const a = r('.jm-best-p'); const b = r('.jm-best-acts'); return a.right > b.left + 1 && a.left < b.right && a.bottom > b.top + 1 && a.top < b.bottom - 1; }).length);
      ok(!lap, `${t} 순위 가격과 버튼이 겹치지 않음 ${lap}`);
    } else ok(await p.locator('.jm-hx-band').count() === 0, `${t} 판매 0이면 순위 칸 숨김`);
    await p.screenshot({ path: `${E.OUT || '.'}/scale-${mode}-${w}.png`, fullPage: true }); await p.close();
  }
  await b.close(); console.log(bad ? `실패 ${bad}` : '모두 통과'); process.exit(bad ? 1 : 0);
})();
