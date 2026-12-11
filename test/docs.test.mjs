// 기획 문서(docs.html) 검사 — 문서끼리 가리키는 번호와 링크가 실제로 있는가
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../docs.html', import.meta.url), 'utf8');
const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ');
const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));

test('문서 안 링크가 모두 제자리를 가리킨다', () => {
  const ALIAS = new Set(['screen', 'review']);   // 예전 주소 — 화면 스크립트가 새 문서로 보냅니다
  const go = [...html.matchAll(/data-go="([^"]+)"/g)].map((m) => m[1]).filter((g) => !ids.has(g) && !ALIAS.has(g));
  const hash = [...html.matchAll(/href="#([^"]+)"/g)].map((m) => m[1]).filter((h) => !ids.has(h));
  assert.deepEqual([...new Set(go)], [], 'data-go'); assert.deepEqual([...new Set(hash)], [], 'href="#…"');
});

test('왼쪽 메뉴의 문서가 모두 있고, 표지의 문서 수와 같다', () => {
  const docs = [...html.matchAll(/<article class="doc-sec" id="([^"]+)">/g)].map((m) => m[1]).filter((d) => d !== 'hub');
  const menu = [...html.matchAll(/data-go="([^"]+)" data-sec="\1"/g)].map((m) => m[1]).filter((d) => d !== 'hub');
  assert.deepEqual(menu.sort(), [...docs].sort());
  assert.match(html, new RegExp(`문서<b>${docs.length}종</b>`));
});

test('요구사항 · 기능 · 정책 번호 — 인용한 번호는 정의된 번호다', () => {
  const defined = (cls) => new Set([...html.matchAll(new RegExp(`<td data-l="ID"><div><span class="pl-id ${cls}[^"]*">([A-Z]+-\\d+)</span>`, 'g'))].map((m) => m[1]));
  const req = defined('pl-req'); const fn = defined('pl-fn');
  const pol = new Set([...html.matchAll(/<div class="pol-n">([A-Z]{1,2}-\d+)<\/div>/g)].map((m) => m[1]));
  assert.ok(req.size >= 40 && fn.size >= 40 && pol.size >= 90, `정의 수가 이상합니다: REQ ${req.size} · FN ${fn.size} · 정책 ${pol.size}`);
  const cited = (cls) => new Set([...html.matchAll(new RegExp(`<span class="pl-id ${cls}">([A-Z]+-\\d+)</span>`, 'g'))].map((m) => m[1]));
  assert.deepEqual([...cited('pl-req')].filter((x) => !req.has(x)), [], 'REQ');
  assert.deepEqual([...cited('pl-fn')].filter((x) => !fn.has(x)), [], 'FN');
  assert.deepEqual([...cited('pl-pol')].filter((x) => !pol.has(x) && !/^D-\d+$/.test(x)), [], '정책');
});

test('화면 번호 — 인용한 화면(A-03 · D-17)이 상세 기획서에 있다', () => {
  const screens = new Set([...html.matchAll(/<div class="scr" id="([A-D]-\d{2})">/g)].map((m) => m[1]));
  assert.ok(screens.size >= 40, `화면 ${screens.size}개`);
  const cited = new Set([...html.matchAll(/class="sref" href="#([A-D]-\d{2})"/g)].map((m) => m[1]));
  assert.deepEqual([...cited].filter((x) => !screens.has(x)), []);
});

test('문서 이름 · 장 번호 인용이 실제 장을 가리킨다', () => {
  // 합친 문서의 부(part) 이름도 그대로 인용되므로, 부마다 장 수를 센다
  const parts = {};
  const re = /<div class="part" id="[^"]+"><span class="part-k">[^<]*<\/span><h2 class="part-t">([^<]+)<\/h2>|<header class="doc-head">[\s\S]*?<h1>([^<]+)<\/h1>|<span class="no" data-doc="[^"]+">(\d+)<\/span>/g;
  let cur = null;
  for (const m of html.matchAll(re)) { if (m[1] || m[2]) { cur = (m[1] || m[2]).trim(); parts[cur] = 0; } else if (cur) parts[cur] = Math.max(parts[cur], Number(m[3])); }
  const bad = [];
  for (const [name, n] of Object.entries(parts)) {
    for (const m of text.matchAll(new RegExp(`${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*(\\d{1,2})(?:~(\\d{1,2}))?\\s*장`, 'g'))) {
      const hi = Number(m[2] || m[1]); if (hi > n) bad.push(`${m[0]} (최대 ${n}장)`);
    }
  }
  assert.deepEqual(bad, []);
});
