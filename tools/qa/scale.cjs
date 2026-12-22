// 홈 A+ 운영 규모 점검 (12/22) — 시안 곡 14개를 3,000개로 늘리고, 실제 운영에서 나올 데이터(긴 곡명 · 곡집/편곡자/절기 없음 · 늘어난 절기와 편성 · 큰 금액 · 판매 0)를 넣어 화면이 버티는지 봅니다.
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
    await p.goto('file://' + file + '?home=p'); await p.waitForTimeout(1800); await p.addStyleTag({ content: '.jm-hsw{display:none!important}' });
    const t = `[${mode} ${w}]`;
    const over = () => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    ok(!errs.length, `${t} 오류 없음 ${errs}`); ok(await over() <= 0, `${t} 가로 넘침 없음`);
    if (mode === 'big') {
      const sel = p.locator('.jp-hero select');
      ok(await sel.nth(0).locator('option').count() >= 6, `${t} 절기 선택지가 데이터만큼 늘어남`);
      ok(!/피아노|총보/.test(await sel.nth(1).innerText()), `${t} 편성 선택지에 합창만`);
      await sel.nth(0).selectOption('종교개혁주일'); await sel.nth(1).selectOption('TTBB'); await p.fill('.jp-num input', '999');
      const ms = await p.evaluate(async () => { const s = document.querySelectorAll('.jp-hero select')[1]; const t0 = performance.now(); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, 'SAB'); s.dispatchEvent(new Event('change', { bubbles: true })); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); return performance.now() - t0; });
      ok(ms < 300, `${t} 3,000곡에서 조건 바꾸기 ${Math.round(ms)}ms`); ok(await over() <= 0, `${t} 가장 긴 절기 · 999명에서도 넘침 없음`);
      const cut = await p.evaluate(() => [...document.querySelectorAll('.jm-scorethumb')].filter((s) => s.getBoundingClientRect().width).flatMap((s) => [...s.querySelectorAll('text')].filter((x) => Number(x.getAttribute('font-size')) >= 28 && x.getBBox().x + x.getBBox().width > 412).map((x) => x.textContent)));
      ok(!cut.length, `${t} 썸네일 곡명이 종이 안에 있음 ${cut.slice(0, 3)}`);
    } else ok(await p.locator('.jp-best').count() === 0, `${t} 판매 0이면 순위 칸 숨김`);
    await p.screenshot({ path: `${E.OUT || '.'}/scale-${mode}-${w}.png`, fullPage: true }); await p.close();
  }
  await b.close(); console.log(bad ? `실패 ${bad}` : '모두 통과'); process.exit(bad ? 1 : 0);
})();
