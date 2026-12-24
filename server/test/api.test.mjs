// API 테스트 — QA 계획서의 P0(돈 · 권한 · 파일 · 개인정보)를 자동으로 확인합니다.
// 내장 DB(PGlite)와 가짜 PG · 메일로 돌기 때문에 설치 없이 `npm test`만 하면 됩니다.
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { parse as parseYaml } from 'yaml';
import { openDb, applySchema, config, pack, kstDate } from '../src/core.mjs';
import { devAdapters, fakeMailDown } from '../src/adapters.mjs';
import { statementMail, STATEMENT_MAIL, unknownVars } from '../../lib/statement.mjs';
import { createApp } from '../src/app.mjs';
import { seed, DEV_ADMINS } from '../db/seed.mjs';
import { watermark, statementPdf, topMargins } from '../src/pdf.mjs';
import { parseCsv } from '../../lib/csv.mjs';
import { PDFDocument, degrees, rgb } from 'pdf-lib';

let app, db, cfg, adapters;
const tmp = mkdtempSync(join(tmpdir(), 'ja-test-'));

/** 쿠키를 들고 다니는 클라이언트 */
function client() {
  const jar = {};
  const call = async (method, path, { json, body, headers = {} } = {}) => {
    const h = { ...headers, cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ') };
    if (jar.csrf) h['x-csrf-token'] = jar.csrf;
    if (json !== undefined) { h['content-type'] = 'application/json'; body = JSON.stringify(json); }
    const res = await app.request(path, { method, headers: h, body, redirect: 'manual' });
    for (const sc of res.headers.getSetCookie()) { const [kv] = sc.split(';'); const i = kv.indexOf('='); jar[kv.slice(0, i)] = kv.slice(i + 1); }
    const ct = res.headers.get('content-type') || '';
    return { status: res.status, headers: res.headers, json: ct.includes('json') ? await res.json() : null, bytes: ct.includes('json') ? null : Buffer.from(await res.arrayBuffer()) };
  };
  return { jar, get: (p, o) => call('GET', p, o), post: (p, o) => call('POST', p, o), put: (p, o) => call('PUT', p, o), patch: (p, o) => call('PATCH', p, o), del: (p, o) => call('DELETE', p, o) };
}
async function member(n, { consent = true } = {}) {
  const c = client(); const r = await c.get('/api/v1/auth/cafe24/start');     // 로그인 시작 — 이 브라우저에 일회용 값(nonce) 쿠키
  const loc = r.headers.get('location').replace('dev-member-1', `dev-member-${n}`);
  const cb = await c.get(loc); assert.equal(cb.status, 302, JSON.stringify(cb.json));
  if (consent) await c.post('/api/v1/auth/consent', { json: { terms: true, privacy: true, usage: true } });
  return c;
}
async function admin(role) {
  const a = DEV_ADMINS.find((x) => x.role === role); const c = client();
  const r = await c.post('/api/admin/v1/auth/login', { json: { email: a.email, password: a.password } }); assert.equal(r.status, 200);
  return c;
}
let keyN = 0; const idem = () => ({ 'idempotency-key': `k${++keyN}` });
async function order(c, items) { const r = await c.post('/api/v1/orders', { json: { items, agree: { digitalNoRefundAfterDownload: true } }, headers: idem() }); assert.equal(r.status, 201, JSON.stringify(r.json)); return r.json.data; }
const noti = (o, over = {}) => { const n = { orderNo: o.orderNo, tid: `T${o.orderNo}`, amount: o.amount, ...over }; return { ...n, signature: adapters.pg.sigOf(n) }; };
async function paidOrder(c, items) { const o = await order(c, items); const r = await c.post('/api/hooks/inicis/noti', { json: noti(o) }); assert.equal(r.status, 200); return o; }
const pdfText = (bytes, pw) => { const f = join(tmp, `t${Math.random()}.pdf`); writeFileSync(f, bytes); return execFileSync('pdftotext', [...(pw ? ['-upw', pw] : []), f, '-'], { stdio: ['ignore', 'pipe', 'pipe'] }).toString(); };
const pdfPages = (bytes, pw) => { const f = join(tmp, `p${Math.random()}.pdf`); writeFileSync(f, bytes); return Number(execFileSync('qpdf', [`--password=${pw}`, '--show-npages', f]).toString()); };
/** 눈으로 보이는가 — 하단 워터마크 띠를 실제로 그려, 글자가 있는 열의 비율을 봅니다.
    글꼴 글리프가 빠지면 글자는 추출되는데(pdftotext) 화면 · 인쇄에는 안 보입니다. 정상 0.9 안팎, 빠지면 0.5 안팎 */
function inkRatio(bytes, pw) {
  const f = join(tmp, `i${Math.random()}.pdf`); writeFileSync(f, bytes);
  const out = execFileSync('pdftoppm', ['-upw', pw, '-r', '150', '-gray', '-f', '1', '-l', '1', '-x', '0', '-y', String(Math.round(12 * 150 / 72)), '-W', '1240', '-H', String(Math.round(22 * 150 / 72))   /* 12/20 — 워터마크는 상단(위에서 15pt). 전: 하단 34pt 띠 */, f], { maxBuffer: 1e8 });
  const m = /^P5\s+(\d+)\s+(\d+)\s+(\d+)\s/.exec(out.subarray(0, 30).toString('latin1')); const w = +m[1]; const h = +m[2]; const px = out.subarray(m[0].length); const cols = [];
  for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) if (px[y * w + x] < 200) { cols.push(x); break; }
  return cols.length ? cols.length / (cols.at(-1) - cols[0] + 1) : 0;
}
const code = (r) => r.json?.error?.code;

before(async () => {
  cfg = { ...config({}), storageDir: tmp }; adapters = devAdapters(cfg);
  cfg.today = () => '2100-01-01';   // 정산 시험은 이번 달 · 먼 달을 확정합니다. '끝난 달만 확정' 규칙은 아래 12/23 시험에서 따로 봅니다
  db = await openDb(); await applySchema(db); await seed(db, adapters);
  app = createApp({ db, cfg, adapters });
});

test('로그인 · 동의 — 로그인 전 401, 동의 전 403, 필수 동의가 빠지면 400', async () => {
  assert.equal((await client().get('/api/v1/library')).status, 401);
  const c = await member(9, { consent: false });
  assert.equal((await c.get('/api/v1/library')).status, 403);
  const bad = await c.post('/api/v1/auth/consent', { json: { terms: true, privacy: true, usage: false } });
  assert.equal(bad.status, 400); assert.equal(bad.json.error.field, 'usage');
  assert.equal((await c.post('/api/v1/auth/consent', { json: { terms: true, privacy: true, usage: true } })).status, 200);
  assert.equal((await c.get('/api/v1/library')).status, 200);
});

test('CSRF — 헤더 없이 바꾸는 요청은 403', async () => {
  const c = await member(1); const saved = c.jar.csrf; delete c.jar.csrf;
  const r = await app.request('/api/v1/cart/items/JA052001', { method: 'PUT', headers: { cookie: `jm_sid=${c.jar.jm_sid}; csrf=${saved}`, 'content-type': 'application/json' }, body: '{"copies":1}' });
  assert.equal(r.status, 403);
});

test('주문 — 금액은 서버가 계산한다 (C-01). 화면이 보낸 가격 · 합계는 무시', async () => {
  const c = await member(1);
  const r = await c.post('/api/v1/orders', { json: { items: [{ code: 'JA052001', copies: 40, unitPrice: 1, amount: 1 }], amount: 1, agree: { digitalNoRefundAfterDownload: true } }, headers: idem() });
  assert.equal(r.status, 201); assert.equal(r.json.data.amount, 40000); assert.equal(r.json.data.items[0].unitPrice, 1000);
  assert.match(r.json.data.orderNo, new RegExp(`^${kstDate().replace(/-/g, '')}-\\d{7}$`));
});

test('주문 — 부수 규칙 (P-03) · 판매중지 (W-04) · 동의 · 같은 요청 두 번', async () => {
  const c = await member(1); const mg = await admin('manager');
  await mg.patch('/api/admin/v1/scores/JA052004', { json: { minCopies: 20 } });
  const post = (items, agree = true, headers = idem()) => c.post('/api/v1/orders', { json: { items, agree: { digitalNoRefundAfterDownload: agree } }, headers });
  let r = await post([{ code: 'JA052004', copies: 19 }]); assert.equal(r.status, 422); assert.equal(code(r), 'MIN_COPIES'); assert.equal(r.json.error.field, 'items[0].copies');
  r = await post([{ code: 'JA052001', copies: 1000 }]); assert.equal(code(r), 'MAX_COPIES');
  await mg.post('/api/admin/v1/scores/JA052011/stop');
  r = await post([{ code: 'JA052011', copies: 1 }]); assert.equal(code(r), 'SCORE_NOT_ON_SALE');
  r = await post([{ code: 'JA052001', copies: 1 }], false); assert.equal(r.status, 400);
  const h = idem(); const a = await post([{ code: 'JA052001', copies: 2 }], true, h); const b = await post([{ code: 'JA052001', copies: 2 }], true, h);
  assert.equal(a.json.data.orderNo, b.json.data.orderNo);
  await mg.post('/api/admin/v1/scores/JA052011/publish'); await mg.patch('/api/admin/v1/scores/JA052004', { json: { minCopies: 1 } });
});

test('결제 — 서명이 틀리면 400, 금액이 다르면 취소하고 422 (C-01)', async () => {
  const c = await member(1); const o = await order(c, [{ code: 'JA052001', copies: 10 }]);
  assert.equal((await c.post('/api/hooks/inicis/noti', { json: { ...noti(o), signature: 'x' } })).status, 400);
  const before = adapters.pg.canceled.length;
  const r = await c.post('/api/hooks/inicis/noti', { json: noti(o, { amount: 100 }) });
  assert.equal(r.status, 422); assert.equal(code(r), 'ORDER_AMOUNT_MISMATCH');
  assert.equal(adapters.pg.canceled.length, before + 1); assert.equal(adapters.pg.canceled.at(-1).amount, 100);
  assert.equal((await c.get(`/api/v1/orders/${o.orderNo}`)).json.data.status, 'failed');
  assert.equal((await c.get('/api/v1/library')).json.data.some((x) => x.orderNo === o.orderNo), false);
});

test('결제 — 같은 통지가 두 번 와도 한 번만 처리한다 (C-02)', async () => {
  const c = await member(1); const o = await order(c, [{ code: 'JA052001', copies: 10 }]);
  const a = await c.post('/api/hooks/inicis/noti', { json: noti(o) }); const b = await c.post('/api/hooks/inicis/return', { json: noti(o) });
  assert.equal(a.status, 200); assert.equal(b.status, 200);
  assert.equal((await db.query('select count(*)::int n from payment_event where order_no=$1', [o.orderNo]))[0].n, 1);
  assert.equal((await c.get('/api/v1/library')).json.data.filter((x) => x.orderNo === o.orderNo).length, 1);
  const other = await c.post('/api/hooks/inicis/noti', { json: noti(o, { tid: 'T-other' }) });   // 이미 결제된 주문에 다른 거래로 또 결제
  assert.equal(other.status, 409); assert.equal(code(other), 'ORDER_NOT_PENDING');
});

test('남의 것 막기 — 번호만 바꿔 불러도 403', async () => {
  const me = await member(1); const you = await member(2); const o = await paidOrder(me, [{ code: 'JA052001', copies: 5 }]);
  const item = (await me.get(`/api/v1/orders/${o.orderNo}`)).json.data.items[0].id;
  assert.equal((await you.get(`/api/v1/orders/${o.orderNo}`)).status, 403);
  let r = await you.post(`/api/v1/library/items/${item}/issue`, { json: {} }); assert.equal(r.status, 403); assert.equal(code(r), 'NOT_OWNED');
  r = await you.get(`/api/v1/library/items/${item}/lyrics.txt`); assert.equal(code(r), 'NOT_OWNED');
  r = await you.post('/api/v1/library/lyrics.txt', { json: { itemIds: [item] } }); assert.equal(code(r), 'NOT_OWNED');
  r = await you.post('/api/v1/library/merge', { json: { items: [item, item] } }); assert.equal(code(r), 'NOT_OWNED');
});

test('발급 — 모든 면 워터마크 · 여는 암호 · 회차 · 10분 주소 (L-07 · L-09 · DL-03 · DL-05)', async () => {
  const c = await member(1); const o = await paidOrder(c, [{ code: 'JA052001', copies: 40 }]);
  const ov = (await c.get(`/api/v1/orders/${o.orderNo}`)).json.data; const item = ov.items[0].id; const pw = ov.pdfPassword;   // 주문마다 무작위 6자리 (12/19)
  assert.match(pw, /^\d{6}$/);
  const r1 = await c.post(`/api/v1/library/items/${item}/issue`, { json: { kind: 'pdf' } }); assert.equal(r1.status, 200, JSON.stringify(r1.json));
  assert.equal(r1.json.data.password, pw); assert.equal(r1.json.data.round, 1); assert.equal(r1.json.data.fileName, '사랑한다 말하시네_40부.pdf');
  assert.equal((await client().get(r1.json.data.url)).status, 403, '주소만 가진 다른 브라우저는 못 받는다 (12/19)');
  assert.equal((await (await member(2)).get(r1.json.data.url)).status, 403, '다른 회원도 못 받는다');
  const f = await c.get(r1.json.data.url);   // 주소를 만든 회원의 브라우저에서 10분 동안
  assert.equal(f.status, 200); assert.equal(f.bytes.subarray(0, 5).toString(), '%PDF-');
  assert.throws(() => pdfText(f.bytes), '암호 없이는 열리지 않는다');
  const text = pdfText(f.bytes, pw);
  const l1 = `중앙아트 J&A MUSIC · 주문 ${o.orderNo} · 1회차 · 김도윤님 40부 인쇄 허용 · 재배포 및 초과 인쇄 금지`;   // 12/20 한 줄
  assert.equal(text.split(l1).length - 1, 2, '2면 모두에 한 줄');
  assert.ok(!text.includes('example.com'), '이메일은 넣지 않는다 (L-10)');
  const ink = inkRatio(f.bytes, pw);   // 한 줄일 때 약 0.79, 글리프가 빠지면 크게 떨어짐
  assert.ok(ink > 0.7, '워터마크 글자가 실제로 그려진다(글리프 누락 없음) — 12/20 한 줄이 되며 낱말 사이 빈칸이 보여 0.8 → 0.7');
  const r2 = await c.post(`/api/v1/library/items/${item}/issue`, { json: { kind: 'print' } }); assert.equal(r2.json.data.round, 2);   // 바로 인쇄도 회차가 오른다
  assert.equal((await c.get('/api/v1/library')).json.data.find((x) => x.itemId === item).rounds, 2);
  const expired = pack(cfg.sessionSecret, { k: 'x', n: 'x.pdf' }, -10);
  assert.equal((await client().get(`/api/v1/files/${expired}`)).status, 403);
  assert.equal((await client().get('/api/v1/files/garbage.token')).status, 403);
});

test('가사 TXT — BOM · CRLF · 빈 줄 = 슬라이드, 파일 안에 주문번호 · 구매자가 없다 (P-12)', async () => {
  const c = await member(1); const o = await paidOrder(c, [{ code: 'JA052001', copies: 5 }, { code: 'JA503006', copies: 20 }, { code: 'JA509003', copies: 5 }]);
  const items = (await c.get(`/api/v1/orders/${o.orderNo}`)).json.data.items;
  const one = await c.get(`/api/v1/library/items/${items[0].id}/lyrics.txt`); assert.equal(one.status, 200);
  assert.deepEqual([...one.bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf]);
  const t = one.bytes.toString('utf8').slice(1);
  assert.ok(t.startsWith('사랑한다 말하시네\r\nArr. by 진선미\r\n\r\n어두운 밤 홀로 앉아 울 때에\r\n가만히 다가와 내 이름 부르시네\r\n\r\n'));
  assert.ok(!/\r?\n\r?\n\r?\n/.test(t) && !t.replace(/\r\n/g, '').includes('\n'));
  assert.ok(!t.includes(o.orderNo) && !t.includes('김도윤'));
  const all = await c.post('/api/v1/library/lyrics.txt', { json: { itemIds: [items[1].id, items[0].id] } });   // 고른 순서대로
  const at = all.bytes.toString('utf8'); assert.ok(at.indexOf('다 이루었다') < at.indexOf('사랑한다 말하시네'));
  assert.equal((await c.get(`/api/v1/library/items/${items[2].id}/lyrics.txt`)).status, 404);   // 가사 없는 곡
  assert.equal((await client().get('/api/v1/scores/JA052001/lyrics')).json.data.slides.length > 0, true);   // 보기는 누구나
});

test('묶어 받기 — 곡마다 워터마크 · 발급 기록은 곡마다 · 곡 수 제한 (DL-07 · S-07)', async () => {
  const c = await member(1); const o = await paidOrder(c, [{ code: 'JA052001', copies: 30 }, { code: 'JA509003', copies: 12 }]);
  const ovm = (await c.get(`/api/v1/orders/${o.orderNo}`)).json.data; const items = ovm.items; const pw = ovm.pdfPassword;
  const r = await c.post('/api/v1/library/merge', { json: { items: items.map((i) => i.id), cover: true, withLyrics: true } }); assert.equal(r.status, 200, JSON.stringify(r.json));
  const f = await c.get(r.json.data.url); assert.equal(pdfPages(f.bytes, pw), 5);   // 목록 1 + 2 + 2
  const text = pdfText(f.bytes, pw); assert.ok(text.includes('30부 인쇄 허용') && text.includes('12부 인쇄 허용'));
  assert.equal(r.json.data.rounds.length, 2); assert.equal(r.json.data.lyricsMissing, 1); assert.ok(r.json.data.lyricsUrl);
  assert.equal((await db.query("select count(*)::int n from issue where kind='merge' and order_item_id = any($1)", [items.map((i) => i.id)]))[0].n, 2);
  const many = await c.post('/api/v1/library/merge', { json: { items: Array(21).fill(items[0].id) } }); assert.equal(code(many), 'MERGE_LIMIT');
});

test('관리자 권한 — 화면이 아니라 API에서 막는다 (A-01)', async () => {
  const v = await admin('viewer'); const m = await admin('manager');
  assert.equal((await client().get('/api/admin/v1/scores')).status, 401);
  assert.equal((await (await member(1)).get('/api/admin/v1/scores')).status, 401);   // 고객 세션으로는 안 된다
  assert.equal((await v.get('/api/admin/v1/scores')).status, 200);
  assert.equal((await v.patch('/api/admin/v1/scores/JA052001', { json: { price: 1 } })).status, 403);
  for (const p of ['/api/admin/v1/payees', '/api/admin/v1/royalty/2026-10']) assert.equal((await m.get(p)).status, 403);
  assert.equal((await m.post('/api/admin/v1/orders/x/refunds', { json: {}, headers: idem() })).status, 403);
});

test('관리자 로그인 — 5회 실패하면 30분 잠금 (A-04)', async () => {
  const c = client(); const body = { email: 'viewer@dev.local', password: 'wrong' };
  for (let i = 0; i < 5; i++) assert.equal((await c.post('/api/admin/v1/auth/login', { json: body })).status, 401);
  const r = await c.post('/api/admin/v1/auth/login', { json: { email: 'viewer@dev.local', password: 'dev-viewer-pw' } });
  assert.equal(r.status, 423); assert.equal(code(r), 'ADMIN_LOCKED');
  await db.query("update admin_user set fail_count=0, locked_until=null where email='viewer@dev.local'");
});

test('환불 — 다운로드한 곡은 안 되고, 하자는 되고, 순서를 지킨다 (F-01~05)', async () => {
  const c = await member(1); const ow = await admin('owner'); const o = await paidOrder(c, [{ code: 'JA052001', copies: 10 }, { code: 'JA052015', copies: 10 }]);
  const [a, b] = (await c.get(`/api/v1/orders/${o.orderNo}`)).json.data.items;
  const iss = await c.post(`/api/v1/library/items/${a.id}/issue`, { json: {} });
  const refund = (itemIds, kind, headers = idem()) => ow.post(`/api/admin/v1/orders/${o.orderNo}/refunds`, { json: { itemIds, kind }, headers });
  let r = await refund([a.id], 'normal'); assert.equal(r.status, 422); assert.equal(code(r), 'REFUND_NOT_ALLOWED');
  const n = adapters.pg.canceled.length; const h = idem();
  r = await refund([b.id], 'normal', h); assert.equal(r.status, 201); assert.equal(r.json.data.amount, 10000); assert.equal(r.json.data.orderStatus, 'partially_refunded');
  assert.equal((await refund([b.id], 'normal', h)).json.data.amount, 10000); assert.equal(adapters.pg.canceled.length, n + 1, '같은 환불 요청은 PG를 한 번만 부른다');
  r = await refund([a.id], 'defect'); assert.equal(r.status, 201); assert.equal(r.json.data.orderStatus, 'refunded');   // 하자는 다운로드했어도 (F-03)
  assert.equal((await c.get('/api/v1/library')).json.data.some((x) => x.orderNo === o.orderNo), false);   // 권한 회수
  assert.equal(code(await c.post(`/api/v1/library/items/${a.id}/issue`, { json: {} })), 'NOT_OWNED');
  assert.equal((await c.get(iss.json.data.url)).status, 404);   // 사본 폐기
  await db.query("update orders set paid_at = now() - interval '8 days' where order_no=$1", [(await paidOrder(c, [{ code: 'JA052001', copies: 1 }])).orderNo]);
  const old = (await c.get('/api/v1/orders')).json.data[0];
  r = await ow.post(`/api/admin/v1/orders/${old.orderNo}/refunds`, { json: { itemIds: [old.items[0].id], kind: 'normal' }, headers: idem() }); assert.equal(code(r), 'REFUND_NOT_ALLOWED');   // 7일 지남
});

test('악보 — 팔린 곡은 지울 수 없고, 가격을 바꿔도 지난 주문은 그대로 (P-04 · R-03)', async () => {
  const c = await member(1); const m = await admin('manager'); const o = await paidOrder(c, [{ code: 'JA504004', copies: 3 }]);
  assert.equal(code(await m.del('/api/admin/v1/scores/JA504004')), 'SCORE_HAS_SALES');
  await m.patch('/api/admin/v1/scores/JA504004', { json: { price: 2000 } });
  assert.equal((await c.get(`/api/v1/orders/${o.orderNo}`)).json.data.items[0].unitPrice, 1000);
  assert.equal((await order(c, [{ code: 'JA504004', copies: 1 }])).amount, 2000);
  await m.patch('/api/admin/v1/scores/JA504004', { json: { price: 1000 } });
  for (const bad of ['JA52001', 'GN30012', 'SG00001', 'KR052001']) {   // 12/20 — 예전 형식 · 다른 머리글자는 받지 않음
    const x = await m.post('/api/admin/v1/scores', { json: { code: bad, title: '새 곡' } }); assert.equal(x.status, 400, bad); assert.equal(x.json.error.field, 'code');
  }
  // 12/21 — 번호를 비우면 서버가 매김: 곡집 JA052 → 그 곡집 마지막 번호 + 1, 낱곡 → JA000 + 1. 곡집과 앞자리가 다르면 400
  const last = async (pre) => Number((await db.query("select max(code) m from score where code like $1", [`${pre}%`]))[0].m?.slice(5) || 0);
  const n52 = await last('JA052'); let auto = await m.post('/api/admin/v1/scores', { json: { title: '자동 번호 곡', book: 'JA052' } });
  assert.equal(auto.status, 201); assert.equal(auto.json.data.code, 'JA052' + String(n52 + 1).padStart(3, '0'));
  const n0 = await last('JA000'); auto = await m.post('/api/admin/v1/scores', { json: { title: '자동 번호 낱곡' } }); assert.equal(auto.json.data.code, 'JA000' + String(n0 + 1).padStart(3, '0'));
  const both = await Promise.all([1, 2].map(() => m.post('/api/admin/v1/scores', { json: { title: '동시 등록', book: 'JA052' } })));
  assert.deepEqual(both.map((x) => x.status), [201, 201]); assert.notEqual(both[0].json.data.code, both[1].json.data.code, '동시에 등록해도 번호가 겹치지 않음');
  const wrong = await m.post('/api/admin/v1/scores', { json: { code: 'JA501099', title: 'x', book: 'JA052' } }); assert.equal(wrong.status, 400); assert.equal(wrong.json.error.field, 'code');
  const keep = await m.patch(`/api/admin/v1/scores/${auto.json.data.code}`, { json: { code: 'JA052999', book: 'JA052', title: '이름만 바뀜' } });
  assert.equal(keep.json.data.code, auto.json.data.code, '번호는 한 번 정하면 바꾸지 않음 (12/21)');
  for (const x of [auto, ...both]) await m.del(`/api/admin/v1/scores/${x.json.data.code}`);
  await m.del(`/api/admin/v1/scores/JA052${String(n52 + 1).padStart(3, '0')}`);
  let r = await m.post('/api/admin/v1/scores', { json: { code: 'JA000901', title: '새 곡' } }); assert.equal(r.status, 201); assert.equal(r.json.data.status, 'draft');
  assert.equal((await m.post('/api/admin/v1/scores/JA000901/publish')).status, 422);   // PDF가 없으면 판매 시작 불가
  assert.equal((await client().get('/api/v1/scores/JA000901')).status, 404);           // 작성중은 고객에게 안 보임
  r = await m.post('/api/admin/v1/scores/JA000901/file', { body: Buffer.from('not a pdf'), headers: { 'content-type': 'application/pdf' } }); assert.equal(code(r), 'FILE_REJECTED');
  r = await m.post('/api/admin/v1/scores/JA000901/file', { body: readFileSync(join(tmp, 'scores/JA052001/v1.pdf')), headers: { 'content-type': 'application/pdf' } }); assert.equal(r.json.data.version, 1);
  assert.equal((await m.post('/api/admin/v1/scores/JA000901/publish')).json.data.status, 'on_sale');
  assert.equal((await m.del('/api/admin/v1/scores/JA000901')).status, 204);
});

test('권리자 — 같은 사람 막기 · 악보에서 자동 생성 · 이력 있으면 못 지움 · 생년월일은 내려주지 않음 (S-12)', async () => {
  const ow = await admin('owner');
  let r = await ow.post('/api/admin/v1/payees', { json: { name: '진 선미' } }); assert.equal(r.status, 409); assert.equal(code(r), 'PAYEE_DUPLICATE');
  r = await ow.post('/api/admin/v1/payees', { json: { name: '박새봄', email: 'saebom@example', birth: '901010' } }); assert.equal(r.status, 400);
  r = await ow.post('/api/admin/v1/payees', { json: { name: '박새봄', email: 'saebom@example.com', birth: '901010' } }); assert.equal(r.status, 201);
  assert.equal(r.json.data.hasBirth, true); assert.equal(r.json.data.contact, 'ok'); assert.ok(!JSON.stringify(r.json).includes('901010'));
  assert.ok(!(await db.query('select birth_enc from payee where id=$1', [r.json.data.id]))[0].birth_enc.includes('901010'), 'DB에도 원문이 없다');
  const id = r.json.data.id;
  r = await ow.put('/api/admin/v1/scores/JA502007/rights', { json: { rights: [{ name: '박 새봄', role: '편곡', rate: 5 }, { name: '김하람', role: '작곡', rate: 8 }] } });
  assert.deepEqual(r.json.data.newPayees, ['김하람']);   // 띄어쓰기만 다른 이름은 새로 만들지 않는다
  const list = (await ow.get('/api/admin/v1/payees')).json.data; assert.equal(list.find((p) => p.name === '김하람').contact, 'need_email'); assert.ok(list[0].contact.startsWith('need'));
  assert.equal(code(await ow.del(`/api/admin/v1/payees/${id}`)), 'PAYEE_HAS_HISTORY');
  const csv = '이름,이메일,생년월일,메모\n김하람,haram@example.com,850923,53집 편곡 계약\n새사람,new@example.com,,\n이도윤,doyun@example,,\n';
  r = await ow.post('/api/admin/v1/payees:import', { body: csv, headers: { 'content-type': 'text/csv' } });
  assert.deepEqual(r.json.data, { added: 1, updated: 1, skipped: [{ line: 4, reason: '이메일 형식' }] });
  const haram = (await ow.get('/api/admin/v1/payees')).json.data.find((p) => p.name === '김하람');
  r = await ow.post(`/api/admin/v1/payees/${haram.id}:merge`, { json: { intoId: id } }); assert.equal(r.status, 200, JSON.stringify(r.json)); assert.equal(r.json.data.movedRights, 1);
  assert.equal((await ow.get('/api/admin/v1/payees')).json.data.some((p) => p.name === '김하람'), false);
  assert.ok((await ow.get(`/api/admin/v1/payees/${id}/logs`)).json.data.some((l) => l.what.includes('합침')));
});

test('저작권료 — 계산 · 확정 뒤 고정 · 환불은 환불한 달에 차감 (S-04 · S-06)', async () => {
  await db.exec('delete from statement_send; delete from statement; delete from royalty_line; delete from royalty_payee; delete from royalty_adjust; update order_item set settled_month=null, refund_settled_month=null; delete from royalty_month; delete from download_log; delete from issue; delete from refund; delete from payment_event; delete from order_item; delete from orders;');
  const c = await member(1); const ow = await admin('owner'); const month = kstDate().slice(0, 7);
  const o = await paidOrder(c, [{ code: 'JA052001', copies: 100 }, { code: 'JA503001', copies: 50 }]);   // JA052001: 작곡 신상우 8% · 편곡 진선미 5%
  let d = (await ow.get(`/api/admin/v1/royalty/${month}`)).json.data;
  assert.equal(d.status, 'draft'); assert.equal(d.totalCopies, 150);
  const fx = JSON.parse(readFileSync(new URL('../../test/royalty.fixture.json', import.meta.url)));
  const expect = (name) => [['JA052001', 100], ['JA503001', 50]].reduce((s, [code, n]) => s + fx.rights[code].filter((r) => r.name === name).reduce((x, r) => x + Math.round(n * 1000 * r.rate / 100), 0), 0);
  for (const p of d.payees) assert.equal(p.pay, expect(p.name), p.name);
  assert.equal(d.payees.reduce((s, p) => s + p.pay, 0), d.totalPay);
  const item = (await c.get(`/api/v1/orders/${o.orderNo}`)).json.data.items[1].id;
  await ow.post(`/api/admin/v1/orders/${o.orderNo}/refunds`, { json: { itemIds: [item], kind: 'normal' }, headers: idem() });
  d = (await ow.get(`/api/admin/v1/royalty/${month}`)).json.data; assert.equal(d.totalCopies, 100);   // 같은 달 환불은 그 달에서 빠진다
  const sunmi = d.payees.find((p) => p.name === '진선미').pay;
  assert.equal((await ow.post(`/api/admin/v1/royalty/${month}/confirm`)).json.data.status, 'confirmed');
  assert.equal(code(await ow.post(`/api/admin/v1/royalty/${month}/confirm`)), 'MONTH_CONFIRMED');
  await ow.put('/api/admin/v1/scores/JA052001/rights', { json: { rights: [{ name: '진선미', role: '편곡', rate: 50 }] } });   // 확정 뒤 요율을 바꿔도
  await paidOrder(c, [{ code: 'JA052001', copies: 999 }]);                                                                   // 주문이 더 들어와도
  d = (await ow.get(`/api/admin/v1/royalty/${month}`)).json.data;
  assert.equal(d.payees.find((p) => p.name === '진선미').pay, sunmi); assert.equal(d.totalCopies, 100);                      // 확정한 달의 금액은 그대로
});

test('명세서 — 한 통에 한 사람 · 첨부는 생년월일로 잠금 · 연락처 없으면 건너뜀 · 실패 기록 (S-11 · S-12)', async () => {
  const ow = await admin('owner'); const month = kstDate().slice(0, 7);
  const d = (await ow.get(`/api/admin/v1/royalty/${month}`)).json.data; const sunmi = d.payees.find((p) => p.name === '진선미'); const sangwoo = d.payees.find((p) => p.name === '신상우');
  assert.equal(sunmi.contact, 'need_birth');
  await ow.patch(`/api/admin/v1/payees/${sunmi.id}`, { json: { birth: '800101' } });
  await ow.patch(`/api/admin/v1/payees/${sangwoo.id}`, { json: { birth: '750505', email: 'sangwoo@example.con' } });   // 주소 오타
  const before = adapters.mail.outbox.length; const h = idem();
  if (d.status !== 'confirmed') assert.equal(code(await ow.post(`/api/admin/v1/royalty/${month}/sends`, { json: { payeeIds: [sunmi.id] }, headers: idem() })), 'MONTH_NOT_CONFIRMED', '확정 동의 없이는 보내지 않는다');
  let r = await ow.post(`/api/admin/v1/royalty/${month}/sends`, { json: { payeeIds: [sunmi.id, sangwoo.id, 99999], confirmMonth: true }, headers: h });
  assert.equal(r.status, 202); assert.deepEqual({ sent: r.json.data.sent, failed: r.json.data.failed, skipped: r.json.data.skipped.length }, { sent: 1, failed: 1, skipped: 1 });
  await ow.post(`/api/admin/v1/royalty/${month}/sends`, { json: { payeeIds: [sunmi.id, sangwoo.id], confirmMonth: true }, headers: h });
  assert.equal(adapters.mail.outbox.length, before + 1, '같은 요청으로 두 번 보내지 않는다');
  const m = adapters.mail.outbox.at(-1); assert.equal(typeof m.to, 'string'); assert.ok(!m.to.includes(','));
  assert.equal(m.attachments.length, 1); assert.equal(m.attachments[0].name, `지급명세서_${month.slice(0, 4)}년${month.slice(5)}월_진선미.pdf`);
  assert.throws(() => pdfText(m.attachments[0].data)); const text = pdfText(m.attachments[0].data, '800101');
  assert.ok(text.includes('진선미 님') && !text.includes('신상우'), '자기 명세서만');
  const sends = (await ow.get(`/api/admin/v1/royalty/${month}/sends`)).json.data;
  assert.ok(sends.find((s) => s.payeeId === sangwoo.id && s.status === 'failed' && s.error));
  await ow.patch(`/api/admin/v1/payees/${sunmi.id}`, { json: { status: 'stopped' } });
  r = await ow.post(`/api/admin/v1/royalty/${month}/sends`, { json: { payeeIds: [sunmi.id] }, headers: idem() }); assert.equal(r.json.data.skipped[0].reason, 'PAYEE_STOPPED');
  const zip = await ow.get(`/api/admin/v1/royalty/${month}/statements.zip`); assert.equal(zip.bytes.readUInt32LE(0), 0x04034b50);
});

test('내보내기 · 목록 — 엑셀 수식 주입을 막고, 구매자는 가려서 내려준다 (M-08)', async () => {
  const ow = await admin('owner'); const month = kstDate().slice(0, 7); const next = `${Number(month.slice(0, 4)) + 1}-01`;
  await db.query("update score set title='=HYPERLINK(\"http://x\")' where code='JA501019'");
  await db.query("insert into orders(order_no,member_id,status,amount,agree_digital_at,paid_at) values('29990101-0000001',1,'paid',1000,now(),$1)", [`${next}-15T00:00:00+09:00`]);
  await db.query("insert into order_item(order_no,score_code,title_at_order,unit_price,copies,amount) values('29990101-0000001','JA501019','x',1000,1,1000)");
  const csv = (await ow.get(`/api/admin/v1/royalty/${next}/export.csv`)).bytes.toString('utf8');
  assert.ok(csv.includes('"\'=HYPERLINK(""http://x"")"')); assert.ok(csv.startsWith('﻿'));
  const o = (await ow.get('/api/admin/v1/orders')).json.data[0]; assert.ok(o.buyer.includes('*') && o.email.includes('*') && !o.email.startsWith('member1@'));
});


// ── 2차: 나머지 API ──
test('관심 악보 · 장바구니로 (W-01~06) · 연동 해제 (M-07)', async () => {
  const c = await member(5);
  assert.equal((await c.put('/api/v1/wishlist/JA052001')).status, 204); await c.put('/api/v1/wishlist/JA503006'); await c.put('/api/v1/wishlist/JA052001');
  let w = (await c.get('/api/v1/wishlist')).json.data; assert.equal(w.length, 2); assert.equal(w.find((x) => x.code === 'JA052001').priceAtAdd, 1000);
  const r = await c.post('/api/v1/wishlist/to-cart', { json: { codes: ['JA052001', 'JA503006'], copies: 3 } }); assert.deepEqual(r.json.data.added.sort(), ['JA052001', 'JA503006']);   // 12/20 번호 변경으로 정렬 순서가 바뀜
  const cart = (await c.get('/api/v1/cart')).json.data; assert.equal(cart.items.find((i) => i.code === 'JA503006').copies, 10, '최소 부수보다 적으면 최소 부수로'); assert.equal(cart.items.find((i) => i.code === 'JA052001').copies, 3);
  await c.del('/api/v1/wishlist/JA052001'); assert.equal((await c.get('/api/v1/wishlist')).json.data.length, 1);
  const o = await paidOrder(c, [{ code: 'JA052001', copies: 1 }]);
  assert.equal((await c.del('/api/v1/me')).status, 204); assert.equal((await c.get('/api/v1/me')).status, 401);
  const [m] = await db.query('select m.name, m.email from member m join orders o on o.member_id=m.id where o.order_no=$1', [o.orderNo]);
  assert.deepEqual(m, { name: '(연동 해제)', email: '' }, '이름 · 이메일은 지우고 주문은 남는다');
});

test('환불 요청(고객) — 본인 주문만, 다운로드한 곡은 안 됨 · 관리자 주문 상세에 보인다', async () => {
  const c = await member(1); const you = await member(2); const o = await paidOrder(c, [{ code: 'JA052001', copies: 2 }, { code: 'JA052015', copies: 2 }]);
  const [a, b] = (await c.get(`/api/v1/orders/${o.orderNo}`)).json.data.items; await c.post(`/api/v1/library/items/${a.id}/issue`, { json: {} });
  const req = (cl, itemIds) => cl.post(`/api/v1/orders/${o.orderNo}/refund-requests`, { json: { itemIds, reason: '잘못 샀습니다' }, headers: idem() });
  assert.equal((await req(you, [b.id])).status, 403); assert.equal(code(await req(c, [a.id])), 'REFUND_NOT_ALLOWED'); assert.equal((await req(c, [b.id])).status, 201);
  const d = (await (await admin('viewer')).get(`/api/admin/v1/orders/${o.orderNo}`)).json.data;
  assert.equal(d.refundRequests.length, 1); assert.equal(d.issues.length, 1); assert.ok(d.buyer.includes('*'));
});

test('미리보기 — 공개 면만 그림으로, 원본 PDF는 내려주지 않는다', async () => {
  const r = await client().get('/api/v1/scores/JA052001/preview'); assert.equal(r.status, 200); assert.equal(r.json.data.totalPages, 2); assert.deepEqual(r.json.data.pages.map((p) => p.page), [1]);
  const img = await client().get(r.json.data.pages[0].url); assert.equal(img.headers.get('content-type'), 'image/png'); assert.equal(img.bytes.subarray(1, 4).toString(), 'PNG');
});

test('컬렉션 — 절기 · 사람 · 주제를 만들고, 볼 수 있는 것만 나가고, 둘이 고치면 막는다 (A-06 · D-10)', async () => {
  const m = await admin('manager'); const v = await admin('viewer'); const U = '/api/admin/v1/collections'; const g = client(); const S = (...x) => x.map((k) => (typeof k === 'string' ? { code: k } : k));
  const bad = async (b, field) => { const r = await m.post(U, { json: b }); assert.equal(r.status, 400, JSON.stringify(b)); assert.equal(r.json.error.field, field); };
  assert.equal((await v.post(U, { json: { kind: 'theme', ko: 'x', scores: S('JA503006') } })).status, 403);
  await bad({ kind: 'mood', ko: 'x', scores: S('JA503006') }, 'kind'); await bad({ kind: 'theme', ko: '', scores: S('JA503006') }, 'ko'); await bad({ kind: 'theme', ko: 'x', scores: [] }, 'scores');
  await bad({ kind: 'person', ko: '신상우 편곡', scores: S('JA503006') }, 'person'); await bad({ kind: 'season', ko: 'x', scores: S('JA503006') }, 'season');
  await bad({ kind: 'theme', ko: 'x', scores: Array.from({ length: 13 }, (_, i) => ({ code: `JA${i}` })) }, 'scores'); await bad({ kind: 'theme', ko: 'x', scores: S('JA503006', 'JA999999') }, 'scores');
  await bad({ kind: 'theme', ko: 'x', scores: [{ code: 'JA503006', label: '가'.repeat(21) }] }, 'scores'); await bad({ kind: 'theme', ko: 'x', scores: S('JA503006'), open: '2026-12-10', close: '2026-12-01' }, 'close');
  const mk = async (b) => { const r = await m.post(U, { json: { open: '2020-01-01', ...b } }); assert.equal(r.status, 201, JSON.stringify(r.json)); return r.json.data; };
  const s1 = await mk({ kind: 'season', season: '부활절', ko: '갈보리로 가는 길', flow: true, scores: [{ code: 'JA503006', label: '성금요일 끝 순서', why: '마지막 곡입니다.' }, { code: 'JA052001' }] });
  const p1 = await mk({ kind: 'person', ko: '한 사람의 합창', person: { name: '신상우', role: '편곡', intro: '소개' }, scores: S('JA052001') });
  await mk({ kind: 'theme', ko: '나중', open: '2999-01-01', scores: S('JA503006') }); await mk({ kind: 'theme', ko: '지난', close: '2020-02-01', scores: S('JA503006') }); const h1 = await mk({ kind: 'theme', ko: '임시', hold: true, scores: [] });
  let list = (await g.get('/api/v1/collections')).json.data; assert.deepEqual(list.map((x) => x.ko), ['한 사람의 합창', '갈보리로 가는 길']); assert.equal(list[0].head, '신상우 편곡 1곡'); assert.equal(list[1].head, '중앙아트가 고른 부활절 2곡'); assert.equal(list[0].body, undefined);
  assert.deepEqual((await g.get('/api/v1/collections?kind=person')).json.data.map((x) => x.id), [p1.id]);
  const d = (await g.get(`/api/v1/collections/${s1.id}`)).json.data; assert.equal(d.flow, true); assert.deepEqual([d.scores[0].label, d.scores[0].why, d.scores[1].label], ['성금요일 끝 순서', '마지막 곡입니다.', null]);
  assert.equal((await g.get(`/api/v1/collections/${h1.id}`)).status, 404);
  assert.deepEqual((await g.get('/api/v1/scores/JA503006')).json.data.collections.map((x) => [x.ko, x.label]), [['갈보리로 가는 길', '성금요일 끝 순서']]);
  // 순서 · 상태
  const all = (await m.get(U)).json.data; assert.deepEqual(Object.fromEntries(all.map((x) => [x.ko, x.status])), { 임시: '작성중', 지난: '기간 끝남', 나중: '예약', '한 사람의 합창': '공개중', '갈보리로 가는 길': '공개중' });
  assert.equal((await m.put(`${U}/order`, { json: { ids: [s1.id] } })).status, 400); await m.put(`${U}/order`, { json: { ids: [s1.id, p1.id, ...all.map((x) => x.id).filter((x) => ![s1.id, p1.id].includes(x))] } }); assert.equal((await g.get('/api/v1/collections')).json.data[0].id, s1.id);
  // 고치기 — 먼저 저장한 쪽이 이기고, 옛 판으로 저장하면 409
  const e = (await m.get(`${U}/${s1.id}`)).json.data; const up = await m.put(`${U}/${s1.id}`, { json: { ...e, ko: '고난주간', scores: e.scores.slice(0, 1) } }); assert.equal(up.json.data.version, 2); assert.equal(up.json.data.n, 1);
  assert.equal(code(await m.put(`${U}/${s1.id}`, { json: { ...e, ko: '늦은 저장' } })), 'STALE');
  // 판매 중지한 곡만 남으면 고객에게 안 보인다
  await db.query("update score set status='stopped' where code='JA503006'"); assert.equal((await g.get(`/api/v1/collections/${s1.id}`)).status, 404); assert.equal((await m.get(`${U}/${s1.id}`)).json.data.visible, 0); await db.query("update score set status='on_sale' where code='JA503006'");
  // 사진 — JPG · PNG만
  const upl = async (bytes) => { const u = (await m.post('/api/admin/v1/uploads', { json: { fileName: 'p.jpg' } })).json.data; await m.put(u.putUrl, { body: bytes }); return u.uploadId; }; const pe = (await m.get(`${U}/${p1.id}`)).json.data;
  assert.equal(code(await m.put(`${U}/${p1.id}`, { json: { ...pe, person: { ...pe.person, photoUploadId: await upl(Buffer.from('<svg onload=1>')) } } })), 'FILE_REJECTED');
  assert.equal((await m.put(`${U}/${p1.id}`, { json: { ...pe, person: { ...pe.person, photoUploadId: await upl(Buffer.from('ffd8ffe000104a46', 'hex')) } } })).json.data.person.hasPhoto, true); assert.equal((await g.get(`/api/v1/collections/${p1.id}/photo`)).status, 200);
  for (const x of (await m.get(U)).json.data) assert.equal((await m.del(`${U}/${x.id}`)).status, 204); assert.deepEqual((await g.get('/api/v1/collections')).json.data, []);
});
test('화면 관리 — 저장만으로는 고객에게 안 보이고, 게시해야 보인다 · 되돌리기 (H-04 · N-01)', async () => {
  const m = await admin('manager'); const v = await admin('viewer');
  assert.equal((await client().get('/api/v1/menu')).json.data, null);
  assert.equal((await v.put('/api/admin/v1/site/menu', { json: { draft: [] } })).status, 403);
  await m.put('/api/admin/v1/site/menu', { json: { draft: [{ label: '찬양곡' }] } });
  assert.equal((await client().get('/api/v1/menu')).json.data, null); assert.equal((await m.get('/api/admin/v1/site/menu')).json.data.dirty, true);
  await m.post('/api/admin/v1/site/menu/publish'); assert.deepEqual((await client().get('/api/v1/menu')).json.data, [{ label: '찬양곡' }]);
  await m.put('/api/admin/v1/site/menu', { json: { draft: [{ label: '찬양곡' }, { label: '성가곡(일반)' }] } }); await m.post('/api/admin/v1/site/menu/publish');
  const r = await m.post('/api/admin/v1/site/menu/revert', { json: { version: 1 } }); assert.equal(r.json.data.draft.length, 1); assert.equal(r.json.data.published.length, 2);
  assert.equal((await m.get('/api/admin/v1/site/nope')).status, 404);
  assert.equal((await m.get('/api/admin/v1/site/collections')).status, 404);   // 12/24부터 collection 표
  assert.equal((await client().get('/api/v1/books/JA052')).json.data.scores.length > 0, true);
});

test('올리기(임시 주소 → uploadId) · 교체는 사유 필요 · 곡집 가사 한 번에 (P-05 · P-12)', async () => {
  const m = await admin('manager'); const pdf = readFileSync(join(tmp, 'scores/JA052001/v1.pdf'));
  const up = (await m.post('/api/admin/v1/uploads', { json: { fileName: 'a.pdf', size: pdf.length } })).json.data;
  assert.equal((await m.put(up.putUrl, { body: pdf, headers: { 'content-type': 'application/pdf' } })).status, 204);
  let r = await m.post('/api/admin/v1/scores/JA052004/file', { json: { uploadId: up.uploadId } }); assert.equal(r.status, 400); assert.equal(r.json.error.field, 'reason');
  const up2 = (await m.post('/api/admin/v1/uploads', { json: { fileName: 'a.pdf', size: pdf.length } })).json.data; await m.put(up2.putUrl, { body: pdf, headers: { 'content-type': 'application/pdf' } });
  r = await m.post('/api/admin/v1/scores/JA052004/file', { json: { uploadId: up2.uploadId, reason: '오탈자 수정' } }); assert.equal(r.json.data.version, 2);
  assert.equal((await m.post('/api/admin/v1/scores/JA052004/file', { json: { uploadId: up2.uploadId, reason: '오탈자 수정' } })).status, 400, '한 번 쓴 uploadId는 다시 못 쓴다');
  const fd = new FormData(); fd.append('files', new File(['﻿주님을 예배하는 것\r\nArr. by 시경환\r\n\r\n첫 줄\r\n둘째 줄\r\n\r\n셋째 줄\r\n\r\n없는 곡\r\nMusic by X\r\n\r\n가 나\r\n'], 'a.txt'));
  const res = await app.request('/api/admin/v1/books/JA052/lyrics:import', { method: 'POST', body: fd, headers: { cookie: Object.entries(m.jar).map(([k, v]) => `${k}=${v}`).join('; '), 'x-csrf-token': m.jar.csrf } });
  const list = (await res.json()).data; assert.deepEqual(list.map((x) => [x.matchCode, x.slides]), [['JA052004', 2], [null, 1]]);
  r = await m.post('/api/admin/v1/books/JA052/lyrics:apply', { json: { items: [{ code: 'JA052004', text: list[0].text }, { code: 'JA503006', text: 'x' }] } }); assert.equal(r.json.data.applied, 1, '그 곡집의 곡만');
  assert.equal((await client().get('/api/v1/scores/JA052004/lyrics')).json.data.slides.length, 2);
});

test('대시보드 · 매출 정산 · 다운로드 이력 · 회원 펼치기 · 설정 · 연동 상태', async () => {
  const ow = await admin('owner'); const mg = await admin('manager'); const month = kstDate().slice(0, 7);
  const d = (await mg.get('/api/admin/v1/dashboard?period=month')).json.data; assert.ok(d.sales > 0 && d.orders > 0 && Array.isArray(d.top) && !('todo' in d));   // 할 일은 GET /todo로 (12/19)
  assert.equal((await mg.get(`/api/admin/v1/settle?month=${month}`)).status, 403);
  const s = (await ow.get(`/api/admin/v1/settle?month=${month}`)).json.data; assert.equal(s.net, s.paid - s.refunded); assert.ok(s.days.length >= 1);
  const dl = (await mg.get('/api/admin/v1/downloads')).json.data; assert.ok(dl.length > 0 && dl.every((x) => ['정상', '관찰', '주의'].includes(x.verdict) && x.buyer.includes('*') && !('name' in x && x.name)));
  const mem = (await mg.get('/api/admin/v1/members')).json.data.find((x) => x.orders > 0); assert.ok(mem.name.includes('*'));
  assert.equal((await mg.post(`/api/admin/v1/members/${mem.id}:reveal`, { json: { reason: '' } })).status, 400);
  const rv = await mg.post(`/api/admin/v1/members/${mem.id}:reveal`, { json: { reason: '환불 문의 확인' } }); assert.ok(!rv.json.data.name.includes('*'));
  assert.equal((await db.query('select count(*)::int n from pii_view_log where member_id=$1', [mem.id]))[0].n, 1, '펼친 기록이 남는다');
  assert.equal((await ow.get('/api/admin/v1/settings')).json.data.mergeLimit, 20);
  assert.equal((await mg.patch('/api/admin/v1/settings', { json: { mergeLimit: 5 } })).status, 403);
  assert.equal((await ow.patch('/api/admin/v1/settings', { json: { wishMax: 100 } })).json.data.wishMax, 100);
  assert.equal((await ow.patch('/api/admin/v1/settings', { json: { nope: 1 } })).status, 400);
  assert.ok((await ow.get('/api/admin/v1/integrations')).json.data.every((x) => x.status === 'fake'));
  assert.ok((await ow.get('/api/admin/v1/payees/template.csv')).bytes.toString('utf8').includes('이름,이메일'));
});

test('할 일 · 소식 · 확인함 · 환불 요청 거절 (D-07 할 일 규칙 T-01~T-07)', async () => {
  const ow = await admin('owner'); const mg = await admin('manager'); const vw = await admin('viewer');
  const ids = async (cl) => (await cl.get('/api/admin/v1/todo')).json.data.items.map((x) => x.id);
  // T-03 환불 요청 — 고객이 요청하면 생깁니다. 조회만 권한에는 할 일이 없습니다
  const c = await member(3); const po = await paidOrder(c, [{ code: 'JA052001', copies: 2 }]);
  const [pi] = (await c.get(`/api/v1/orders/${po.orderNo}`)).json.data.items;
  assert.equal((await c.post(`/api/v1/orders/${po.orderNo}/refund-requests`, { json: { itemIds: [pi.id], reason: '잘못 샀습니다' }, headers: idem() })).status, 201);
  assert.ok((await ids(mg)).includes('T-03')); assert.deepEqual(await ids(vw), []);
  // T-04 주의 주문 — 다운로드 5회 초과 그리고 접속 3곳 이상 (12/19 확정: 부수와 무관한 고정 기준)
  const po2 = await paidOrder(c, [{ code: 'JA052004', copies: 2 }]); const [pi2] = (await c.get(`/api/v1/orders/${po2.orderNo}`)).json.data.items;
  assert.equal((await c.post(`/api/v1/library/items/${pi2.id}/issue`, { json: {} })).status, 200);
  const [it] = await db.query('select i.id, i.copies, x.id issue from order_item i join issue x on x.order_item_id=i.id where i.id=$1 limit 1', [pi2.id]);
  for (let k = 0; k < 6; k++) await db.query('insert into download_log(issue_id,member_id,what,ip) values($1,1,$2,$3)', [it.issue, 'pdf', `10.0.${k % 4}.1`]);
  let dl = (await mg.get('/api/admin/v1/downloads?tab=check')).json.data; const row = dl.find((x) => x.itemId === it.id);
  assert.equal(row.verdict, '주의'); assert.ok((await ids(mg)).includes('T-04'));
  assert.equal((await vw.post(`/api/admin/v1/downloads/${it.id}:ack`)).status, 403);                     // 조회만은 확인할 수 없음
  assert.equal((await mg.post(`/api/admin/v1/downloads/${it.id}:ack`)).status, 200);
  assert.ok(!(await ids(mg)).includes('T-04')); dl = (await mg.get('/api/admin/v1/downloads?tab=check')).json.data; assert.ok(!dl.some((x) => x.itemId === it.id));
  await mg.post(`/api/admin/v1/downloads/${it.id}:unack`); assert.ok((await ids(mg)).includes('T-04'));   // 확인 취소하면 다시
  // T-06 — 7일 넘게 저장만 된 작성 중 악보
  await db.query("insert into score(code,title,price,status,updated_at) values('JA998001','작성 중 시험 곡',1000,'draft',now() - interval '8 days')");
  assert.ok((await ids(mg)).includes('T-06'));
  // T-01 긴급 — 조회만 권한도 urgent로 받고, 처리 권한은 없음
  await db.query("insert into settings(key,value) values('cafe24Token',$1) on conflict (key) do update set value=excluded.value", [JSON.stringify({ failCount: 3, lastTryAt: new Date().toISOString() })]);
  const v = (await vw.get('/api/admin/v1/todo')).json.data; assert.equal(v.urgent[0].id, 'T-01'); assert.equal(v.urgent[0].canAct, false); assert.equal(v.badge, 0);
  const o = (await ow.get('/api/admin/v1/todo')).json.data; assert.equal(o.items[0].id, 'T-01'); assert.equal(o.items[0].level, 'urgent'); assert.equal(o.badge, o.items.length);
  await db.query("delete from settings where key='cafe24Token'");
  // T-03 거절하면 빠집니다
  await db.query("update refund_request set status='done' where status='requested' and order_no<>$1", [po.orderNo]);   // 다른 테스트가 남긴 요청은 정리
  const [rq] = await db.query("select id from refund_request where status='requested' and order_no=$1", [po.orderNo]);
  assert.equal((await mg.post(`/api/admin/v1/refund-requests/${rq.id}:reject`, { json: { reason: '이미 사용하신 것으로 확인됨' } })).status, 403, '거절도 환불과 같은 전체 권한 (12/19)');
  assert.equal(code(await ow.post(`/api/admin/v1/refund-requests/${rq.id}:reject`, { json: {} })), 'VALIDATION');
  assert.equal((await ow.post(`/api/admin/v1/refund-requests/${rq.id}:reject`, { json: { reason: '이미 사용하신 것으로 확인됨' } })).status, 200);
  assert.ok(!(await ids(mg)).includes('T-03'));
  // 소식 — 사람마다 읽음
  await db.query("insert into admin_news(kind,title,body,go) values('N-01','10월 정산금이 지급되었습니다','5,636,040원','settle')");
  assert.equal((await ow.get('/api/admin/v1/news')).json.data.unread, 1);
  await ow.post('/api/admin/v1/news/read', { json: { all: true } });
  assert.equal((await ow.get('/api/admin/v1/news')).json.data.unread, 0); assert.equal((await mg.get('/api/admin/v1/news')).json.data.unread, 1);
});

test('명세서 다시 보내기 · 반송 통지 · XLSX', async () => {
  const ow = await admin('owner'); const month = kstDate().slice(0, 7); const d = (await ow.get(`/api/admin/v1/royalty/${month}`)).json.data; const p = d.payees.find((x) => x.name === '신상우');
  await ow.patch(`/api/admin/v1/payees/${p.id}`, { json: { email: 'sangwoo@example.com' } });   // 주소를 고친 뒤
  const r = await ow.post(`/api/admin/v1/royalty/${month}/sends/${p.id}:retry`); assert.equal(r.status, 202, JSON.stringify(r.json)); assert.equal(r.json.data.sent, 1);
  const [row] = await db.query("select provider_msg_id from statement_send where payee_id=$1 and status='sent' order by id desc limit 1", [p.id]);
  await client().post('/api/hooks/mail/events', { json: { event: 'bounce', messageId: row.provider_msg_id, reason: '사서함이 가득 참' } });
  assert.equal((await ow.get(`/api/admin/v1/royalty/${month}`)).json.data.payees.find((x) => x.id === p.id).send.status, 'failed');
  for (const u of [`/api/admin/v1/royalty/${month}/export.xlsx`, `/api/admin/v1/royalty/${month}/payees/${p.id}/statement.xlsx`]) { const x = await ow.get(u); assert.equal(x.status, 200); assert.equal(x.bytes.subarray(0, 2).toString(), 'PK'); }
});

test('API 정의와 맞는가 — 구현한 경로가 openapi.yaml에 있다', () => {
  const spec = parseYaml(readFileSync(new URL('../../openapi.yaml', import.meta.url), 'utf8'));
  const norm = (p) => p.replace(/:(\w+)\{[^}]*?:([\w:]+)\}/g, '{$1}:$2').replace(/:(\w+)/g, '{$1}').replace(/\{[^}]+\}/g, '{}');
  const defined = new Set(Object.entries(spec.paths).flatMap(([p, ops]) => Object.keys(ops).map((m) => `${m.toUpperCase()} ${norm(p)}`)));
  const extra = new Set(['POST /api/dev/pay/{}', 'GET /api/v1/files/{}', 'GET /api/admin/v1/royalty/{}/export.csv']);   // 개발 전용 · 서명 주소 · CSV(문서는 XLSX)
  const mine = [...new Set(app.routes.filter((r) => r.method !== 'ALL').map((r) => `${r.method} ${norm(r.path)}`))];
  const missing = mine.filter((r) => !defined.has(r) && !extra.has(r));
  assert.deepEqual(missing, []);
  const todo = [...defined].filter((r) => !mine.includes(r));
  assert.deepEqual(todo, [], '정의한 동작을 모두 구현했다');
  console.log(`    구현 ${mine.length - extra.size}개 / 정의 ${defined.size}개`);
});


// ── 외부 검토(12/19) 반영 — 회귀 테스트 ──
test('검토 반영 — 로그인 위조 막기 · 세션 강제 종료 · 권한 즉시 반영 · 운영 가짜 연동 거부', async () => {
  const a = client(); const loc = (await a.get('/api/v1/auth/cafe24/start')).headers.get('location');
  const b = client(); const r = await b.get(loc); assert.equal(r.status, 400, '다른 브라우저에서 시작한 state로는 로그인되지 않는다');
  const c = await member(1); assert.equal((await c.get('/api/v1/me')).status, 200);
  const stolen = { ...c.jar }; await c.post('/api/v1/auth/logout');
  const d = client(); Object.assign(d.jar, stolen); assert.equal((await d.get('/api/v1/me')).status, 401, '로그아웃한 세션 쿠키는 바로 무효');
  const m = await admin('manager'); assert.equal((await m.get('/api/admin/v1/members')).status, 200);
  await db.query("update admin_user set role='viewer' where email='manager@dev.local'");
  assert.equal((await m.get('/api/admin/v1/members')).status, 403, '권한을 내리면 로그인한 채로도 바로 막힌다');
  await db.query("update admin_user set role='manager' where email='manager@dev.local'");
  assert.throws(() => createApp({ db, cfg: { ...cfg, dev: false }, adapters }), /가짜 연동/);
});

test('검토 반영 — 발급 실패는 다운로드로 치지 않는다 · 결제 확인 중 확정 · form 통지', async () => {
  const c = await member(3); const o = await paidOrder(c, [{ code: 'JA052004', copies: 5 }]);
  const item = (await c.get(`/api/v1/orders/${o.orderNo}`)).json.data.items[0].id;
  const [{ storage_key: sk }] = await db.query('select f.storage_key from score s join score_file f on f.score_code=s.code and f.version=s.file_version where s.code=$1', ['JA052004']);
  const orig = await adapters.storage.get(sk); await adapters.storage.put(sk, Buffer.from('not a pdf'));
  const r = await c.post(`/api/v1/library/items/${item}/issue`, { json: {} }); assert.equal(r.status, 500);
  await adapters.storage.put(sk, orig);
  const [{ n }] = await db.query('select count(*)::int n from issue where order_item_id=$1', [item]); assert.equal(n, 0, '실패한 발급은 기록이 남지 않는다');
  assert.equal((await c.get(`/api/v1/orders/${o.orderNo}`)).json.data.items[0].downloaded, false);
  assert.ok((await db.query('select 1 from issue_fail where order_item_id=$1', [item])).length, '할 일 T-07로 남는다');
  const rq = await c.post(`/api/v1/orders/${o.orderNo}/refund-requests`, { json: { itemIds: [item], reason: '열리지 않아요' } }); assert.equal(rq.status, 201, '실패했으니 환불 요청이 된다');
  assert.equal(code(await c.post(`/api/v1/orders/${o.orderNo}/refund-requests`, { json: { itemIds: [item], reason: '또' } })), 'REFUND_REQUEST_EXISTS');
  const o2 = await order(c, [{ code: 'JA052001', copies: 1 }]); await db.query("update orders set status='checking', checking_at=now() where order_no=$1", [o2.orderNo]);
  assert.equal((await c.post('/api/hooks/inicis/noti', { json: { ...noti(o2), payMethod: 'card' } })).status, 200);
  const [p2] = await db.query('select status, pay_method from orders where order_no=$1', [o2.orderNo]); assert.deepEqual([p2.status, p2.pay_method], ['paid', 'card']);
  const o3 = await order(c, [{ code: 'JA052001', copies: 2 }]); const form = new URLSearchParams(noti(o3)).toString();
  const f = await app.request('/api/hooks/inicis/noti', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: form });
  assert.equal(await f.text(), 'OK', '실제 PG 형식(form)에는 글자 OK로 답한다');
  const ret = await app.request('/api/hooks/inicis/return', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: form, redirect: 'manual' });
  assert.equal(ret.status, 302); assert.match(ret.headers.get('location'), /pay=ok/);
});

test('검토 반영 — 부분 환불은 겹치는 요청만 처리 · 환불 중 다운로드 막힘 · 묶어 받기 곡마다 기록', async () => {
  const c = await member(2); const ow = await admin('owner'); const o = await paidOrder(c, [{ code: 'JA052001', copies: 3 }, { code: 'JA052015', copies: 3 }]);
  const [a, b] = (await c.get(`/api/v1/orders/${o.orderNo}`)).json.data.items;
  await c.post(`/api/v1/orders/${o.orderNo}/refund-requests`, { json: { itemIds: [a.id], reason: '잘못 샀어요' } });
  await c.post(`/api/v1/orders/${o.orderNo}/refund-requests`, { json: { itemIds: [b.id], reason: '이것도' } });
  assert.equal((await ow.post(`/api/admin/v1/orders/${o.orderNo}/refunds`, { json: { itemIds: [a.id], kind: 'normal' }, headers: idem() })).status, 201);
  const reqs = await db.query('select item_ids, status from refund_request where order_no=$1 order by id', [o.orderNo]);
  assert.deepEqual(reqs.map((x) => x.status), ['done', 'requested'], '환불한 곡의 요청만 처리됨');
  await db.query("update order_item set status='refunding' where id=$1", [b.id]);
  assert.equal(code(await c.post(`/api/v1/library/items/${b.id}/issue`, { json: {} })), 'NOT_OWNED', '환불 중인 곡은 받을 수 없다');
  await db.query("update order_item set status='active' where id=$1", [b.id]);
  const o2 = await paidOrder(c, [{ code: 'JA052004', copies: 2 }, { code: 'JA501012', copies: 2 }]);
  const ids = (await c.get(`/api/v1/orders/${o2.orderNo}`)).json.data.items.map((x) => x.id);
  const mg = await c.post('/api/v1/library/merge', { json: { items: ids, withLyrics: false } }); assert.equal(mg.status, 200, JSON.stringify(mg.json));
  await c.get(mg.json.data.url);
  const logs = await db.query('select y.order_item_id from download_log d join issue y on y.id=d.issue_id where y.order_item_id = any($1)', [ids]);
  assert.deepEqual([...new Set(logs.map((x) => x.order_item_id))].sort(), [...ids].sort(), '묶은 곡마다 다운로드 기록');
});

test('검토 반영 — 설정 토큰 비공개 · 연동 해제 뒤 주문 구매자 보존 · 담긴 곡 삭제 · 펼치기 제한', async () => {
  const v = await admin('viewer'); const m = await admin('manager'); const ow = await admin('owner');
  await db.query("insert into settings(key,value) values('cafe24Token', $1) on conflict (key) do update set value=excluded.value", [JSON.stringify({ access: 'SECRET', failCount: 0 })]);
  assert.equal((await v.get('/api/admin/v1/settings')).status, 403);
  const st = await m.get('/api/admin/v1/settings'); assert.equal(st.status, 200); assert.ok(!JSON.stringify(st.json).includes('SECRET'), '연동 토큰은 내려주지 않는다');
  const c = await member(4); const o = await paidOrder(c, [{ code: 'JA052001', copies: 1 }]);
  assert.equal((await c.del('/api/v1/me')).status, 204);
  const d = await ow.get(`/api/admin/v1/orders/${o.orderNo}`); assert.notEqual(d.json.data.buyer, maskNameT('(연동 해제)'), '주문 때 이름이 남는다');
  await m.post('/api/admin/v1/scores', { json: { code: 'JA000909', title: '지울 곡' } });
  await db.query("update score set status='on_sale' where code='JA000909'");
  const c2 = await member(5); await c2.put('/api/v1/cart/items/JA000909', { json: { copies: 1 } }); await c2.put('/api/v1/wishlist/JA000909');
  assert.equal((await m.del('/api/admin/v1/scores/JA000909')).status, 204, '장바구니 · 관심에 담긴 미판매 곡도 지워진다');
  const keep = cfg.revealPerHour; const [{ n: used }] = await db.query("select count(*)::int n from pii_view_log v join admin_user u on u.id=v.admin_id where u.email='manager@dev.local' and v.at > now() - interval '1 hour'"); cfg.revealPerHour = used + 1;
  try {
    assert.equal((await m.post('/api/admin/v1/members/1:reveal', { json: { reason: '문의 응대' } })).status, 200);
    assert.equal(code(await m.post('/api/admin/v1/members/1:reveal', { json: { reason: '문의 응대' } })), 'REVEAL_LIMIT');
  } finally { cfg.revealPerHour = keep; }
});
const maskNameT = (n) => (n.length <= 1 ? '*' : n[0] + '*'.repeat(Math.max(1, n.length - 2)) + (n.length > 2 ? n[n.length - 1] : ''));

test('검토 반영 — 회전된 면에도 상단 워터마크(12/20 하단 → 상단) · 명세서 여러 면 · CSV 따옴표', async () => {
  const doc = await PDFDocument.create(); const pg = doc.addPage([595.28, 841.89]); pg.setRotation(degrees(90));
  pg.setMediaBox(20, 30, 595.28, 841.89);
  const out = await watermark(await doc.save(), { orderNo: '20261219-0000001', round: 1, buyer: '김도윤', copies: 10, title: 't' });
  const f = join(tmp, `rot${Math.random()}.pdf`); writeFileSync(f, out);
  const pgm = execFileSync('pdftoppm', ['-r', '72', '-gray', '-f', '1', '-l', '1', f], { maxBuffer: 1e8 });
  const mm = /^P5\s+(\d+)\s+(\d+)\s+(\d+)\s/.exec(pgm.subarray(0, 30).toString('latin1')); const w = +mm[1]; const hh = +mm[2]; const px = pgm.subarray(mm[0].length);
  const dark = (y0, y1) => { let n = 0; for (let y = y0; y < y1; y++) for (let x = 0; x < w; x++) if (px[y * w + x] < 200) n++; return n; };
  assert.ok(w > hh, '90도 회전 면은 가로로 보인다');
  assert.ok(dark(0, 40) > 50, '보이는 면의 상단에 워터마크'); assert.equal(dark(hh - 40, hh), 0, '하단(저작권 표기 자리)에는 없음');
  const lines = Array.from({ length: 80 }, (_, i) => ({ code: `JA${i}`, title: `곡 ${i}`, role: '작곡', rate: 8, copies: 1, sales: 1000, pay: 80 }));
  const st = await statementPdf({ company: '중앙아트', month: '2026년12월', issued: '2026-12-19', payee: '홍길동', lines, total: 6400 });
  const sf = join(tmp, `st${Math.random()}.pdf`); writeFileSync(sf, st);
  assert.ok(Number(execFileSync('qpdf', ['--show-npages', sf]).toString()) >= 2, '곡이 많으면 다음 면으로');
  assert.ok(pdfText(st).includes('곡 79'), '마지막 곡까지 들어간다');
  assert.deepEqual(parseCsv('이름,이메일,생년월일,메모\r\n"홍, 길동",a@b.com,800101,"메모 ""1"""\r\n'), [['이름', '이메일', '생년월일', '메모'], ['홍, 길동', 'a@b.com', '800101', '메모 "1"']]);
});

test('UX 검토 반영 — 주문 · 회원 찾기(가려서) · 쪽 나누기', async () => {
  const c = await member(6); const o = await paidOrder(c, [{ code: 'JA052001', copies: 1 }]); const ow = await admin('owner'); const mg = await admin('manager');
  let r = await ow.get(`/api/admin/v1/orders?q=${o.orderNo}`); assert.equal(r.json.data.length, 1); assert.equal(r.json.data[0].orderNo, o.orderNo); assert.equal(r.json.meta.total, 1);
  r = await ow.get(`/api/admin/v1/orders?q=member6@example.com`); assert.ok(r.json.data.every((x) => x.email.startsWith('me') && x.email.includes('*')), '찾아도 가려서');
  r = await ow.get('/api/admin/v1/orders?status=paid&size=2'); assert.ok(r.json.data.length <= 2 && r.json.meta.total >= 1);
  assert.equal(code(await ow.post('/api/admin/v1/royalty/2099-01/sends', { json: { payeeIds: [] }, headers: idem() })), 'MONTH_NOT_CONFIRMED', '확정 동의 없이 보내면 확정되지 않는다');
  assert.equal((await ow.get('/api/admin/v1/royalty/2099-01')).json.data.status, 'draft');
  r = await mg.get('/api/admin/v1/members?q=member6@example.com'); assert.equal(r.json.data.length, 1); assert.ok(r.json.data[0].email.includes('*'));
});

test('12/19 결정 — 주문별 무작위 암호(고객 · 관리자 확인) · 법인 권리자는 생년월일 없이', async () => {
  const c = await member(7); const a = await paidOrder(c, [{ code: 'JA052001', copies: 1 }]); const b = await paidOrder(c, [{ code: 'JA052001', copies: 1 }]);
  const pa = (await c.get(`/api/v1/orders/${a.orderNo}`)).json.data.pdfPassword; const pb = (await c.get(`/api/v1/orders/${b.orderNo}`)).json.data.pdfPassword;
  assert.match(pa, /^\d{6}$/); assert.ok(!(pa === a.orderNo.slice(-6) && pb === b.orderNo.slice(-6)), '주문번호에서 나오지 않는다');
  const lib = (await c.get('/api/v1/library')).json.data.find((x) => x.orderNo === a.orderNo); assert.equal(lib.pdfPassword, pa, '악보함에서 바로 보인다');
  assert.equal((await (await admin('manager')).get(`/api/admin/v1/orders/${a.orderNo}`)).json.data.pdfPassword, pa, '운영(악보·주문)도 주문 상세에서 본다');
  assert.equal((await (await admin('viewer')).get(`/api/admin/v1/orders/${a.orderNo}`)).json.data.pdfPassword, null, '조회만은 못 본다');
  const ow = await admin('owner'); const r = await ow.post('/api/admin/v1/payees', { json: { name: '(주)테스트출판', email: 'biz@example.com' } }); assert.equal(r.status, 201); assert.equal(r.json.data.contact, 'need_birth');
  const k = await ow.patch(`/api/admin/v1/payees/${r.json.data.id}`, { json: { kind: 'company' } }); assert.equal(k.json.data.contact, 'ok', '법인은 생년월일 없이 보낼 수 있다');
});

test('저작권료 이월 상계 — 0원 이하인 달은 지급 0원, 모자란 금액은 다음 수익 달에서 뺌 · 기록 남김 (S-13, 12/19)', async () => {
  const ow = await admin('owner');
  await ow.put('/api/admin/v1/scores/JA501019/rights', { json: { rights: [{ name: '이월시험', role: '작곡', rate: 10 }] } });
  await db.query("update score set title='이월 시험곡' where code='JA501019'");
  await db.query("delete from order_item where order_no='29990101-0000001'");   // 앞 시험의 2027-01 판매 — 확정한 달보다 앞이라 '지난달분'으로 함께 들어옵니다 (S-16)
  const item = async (no, copies, paidAt, refundedAt = null) => {
    await db.query("insert into orders(order_no,member_id,status,amount,agree_digital_at,paid_at) values($1,1,'paid',$2,now(),$3)", [no, copies * 1000, paidAt]);
    await db.query("insert into order_item(order_no,score_code,title_at_order,unit_price,copies,amount,status,refunded_at) values($1,'JA501019','x',1000,$2,$3,$4,$5)", [no, copies, copies * 1000, refundedAt ? 'refunded' : 'active', refundedAt]);
  };
  await item('20980115-0000001', 40, '2098-01-15T00:00:00+09:00', '2098-02-10T00:00:00+09:00');   // 1월 판매 40부 → 2월에 환불
  await item('20980120-0000002', 10, '2098-02-20T00:00:00+09:00');                                // 2월 판매 10부
  await item('20980410-0000003', 50, '2098-04-10T00:00:00+09:00');                                // 4월 판매 50부
  const who = (d) => d.payees.find((p) => p.name === '이월시험');
  let d = (await ow.post('/api/admin/v1/royalty/2098-01/confirm')).json.data; assert.equal(who(d).pay, 4000);
  d = (await ow.get('/api/admin/v1/royalty/2098-02')).json.data;
  assert.deepEqual([who(d).gross, who(d).pay, who(d).carryOut], [-3000, 0, -3000], '2월: 4,000원 환불 − 1,000원 판매 → 지급 0, 3,000원 이월');
  d = (await ow.post('/api/admin/v1/royalty/2098-02/confirm')).json.data; assert.equal(who(d).carryOut, -3000);
  d = (await ow.post('/api/admin/v1/royalty/2098-03/confirm')).json.data;
  assert.ok(d.openCarries.some((x) => x.name === '이월시험' && x.amount === -3000 && x.from === '2098-02'), '판매 없는 달에도 남은 이월을 보여 준다');
  d = (await ow.get('/api/admin/v1/royalty/2098-04')).json.data;
  assert.deepEqual([who(d).gross, who(d).carryIn, who(d).carryFrom, who(d).pay, who(d).carryOut], [5000, -3000, '2098-02', 2000, 0], '4월: 5,000 − 3,000 = 2,000원 지급');
  assert.equal(d.totalPay, d.payees.reduce((s, p) => s + p.pay, 0));
  d = (await ow.post('/api/admin/v1/royalty/2098-04/confirm')).json.data; assert.equal(who(d).pay, 2000);
  assert.equal(d.openCarries.length, 0, '갚은 뒤에는 남은 이월이 없다');
  assert.equal(code(await ow.post('/api/admin/v1/royalty/2097-12/confirm')), 'MONTH_ORDER', '뒤 달이 확정되면 앞 달은 확정 못 함');
  const pid = who(d).id;
  const logs = (await ow.get(`/api/admin/v1/payees/${pid}/logs`)).json.data.map((l) => l.what);
  assert.ok(logs.some((w) => w.includes('2098-02') && w.includes('3,000원을 다음 수익 달에서 뺍니다')));
  assert.ok(logs.some((w) => w.startsWith('2098-04') && w.includes('이월 끝')));
  const ps = await ow.patch(`/api/admin/v1/payees/${pid}`, { json: { birth: '700101', email: 'carry@example.com' } }); assert.equal(ps.status, 200);
  const pdf = await ow.get(`/api/admin/v1/royalty/2098-04/payees/${pid}/statement.pdf`);
  const t = pdfText(pdf.bytes, '700101'); assert.ok(t.includes('이월 차감') && t.includes('2098-02'), '명세서에 차감 줄');
  const csv = (await ow.get('/api/admin/v1/royalty/2098-04/export.csv')).bytes.toString('utf8'); assert.ok(csv.includes('이월 차감(2098-02부터)'));
});

test('담당자 초대 — 가입 화면 없이 owner가 초대 · 1회용 링크로 비밀번호 · 권한 변경과 중지는 바로 효력 (A-06, 12/19)', async () => {
  const ow = await admin('owner'); const mg = await admin('manager');
  assert.equal((await mg.get('/api/admin/v1/admins')).status, 403, 'owner만');
  assert.equal(code(await ow.post('/api/admin/v1/admins', { json: { name: '김직원', email: 'bad', role: 'viewer' } })), 'VALIDATION');
  const before = adapters.mail.outbox.length;
  let r = await ow.post('/api/admin/v1/admins', { json: { name: '김직원', email: 'Staff1@Joongangart.com', role: 'viewer' } });
  assert.equal(r.status, 201, JSON.stringify(r.json)); const inv = r.json.data;
  assert.equal(inv.status, 'invited'); assert.equal(inv.email, 'staff1@joongangart.com'); assert.equal(adapters.mail.outbox.length, before + 1);
  const mailText = adapters.mail.outbox.at(-1).text; assert.ok(mailText.includes(inv.devLink) && mailText.includes('조회만'));
  assert.equal(code(await ow.post('/api/admin/v1/admins', { json: { name: '김직원', email: 'staff1@joongangart.com' } })), 'IN_USE');
  const token = new URL(inv.devLink.replace('#/invite?', '?')).searchParams.get('t');
  assert.equal(code(await client().post('/api/admin/v1/auth/login', { json: { email: inv.email, password: 'whatever123' } })), 'AUTH_REQUIRED', '비밀번호를 정하기 전에는 못 들어온다');
  const s = client(); const peek = (await s.get(`/api/admin/v1/auth/invite?t=${token}`)).json.data;
  assert.deepEqual([peek.kind, peek.name, peek.role], ['invite', '김직원', 'viewer']); assert.ok(peek.email.includes('*'));
  assert.equal(code(await s.post('/api/admin/v1/auth/invite', { json: { token, password: 'short1' } })), 'VALIDATION');
  r = await s.post('/api/admin/v1/auth/invite', { json: { token, password: 'Choir2027pass' } }); assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.equal((await s.get('/api/admin/v1/orders')).status, 200, '비밀번호를 정하면 바로 로그인');
  assert.equal(code(await client().post('/api/admin/v1/auth/invite', { json: { token, password: 'Another2027x' } })), 'INVITE_USED', '링크는 한 번만');
  const s2 = client(); assert.equal((await s2.post('/api/admin/v1/auth/login', { json: { email: 'staff1@joongangart.com', password: 'Choir2027pass' } })).status, 200);
  assert.equal((await s.post('/api/admin/v1/scores', { json: { code: 'JA000901', title: 'x' } })).status, 403);
  await ow.patch(`/api/admin/v1/admins/${inv.id}`, { json: { role: 'manager' } });
  assert.equal((await s.get('/api/admin/v1/orders')).status, 401, '권한이 바뀌면 열려 있던 로그인이 끊긴다');
  await ow.patch(`/api/admin/v1/admins/${inv.id}`, { json: { status: 'disabled' } });
  assert.equal(code(await client().post('/api/admin/v1/auth/login', { json: { email: 'staff1@joongangart.com', password: 'Choir2027pass' } })), 'AUTH_REQUIRED', '사용 중지되면 못 들어온다');
  assert.equal(code(await ow.del(`/api/admin/v1/admins/${inv.id}`)), 'IN_USE', '한 번 쓴 분은 지우지 않고 중지');
  const list = (await ow.get('/api/admin/v1/admins')).json.data; const me = list.find((x) => x.isMe);
  assert.equal(list.find((x) => x.id === inv.id).status, 'disabled'); assert.ok(list.find((x) => x.id === inv.id).lastLoginAt);
  assert.equal(code(await ow.patch(`/api/admin/v1/admins/${me.id}`, { json: { role: 'viewer' } })), 'SELF');
  // 재설정 · 초대 다시 보내기 · 초대 취소
  await ow.patch(`/api/admin/v1/admins/${inv.id}`, { json: { status: 'active' } });
  r = await ow.post(`/api/admin/v1/admins/${inv.id}:resend`); assert.equal(r.json.data.kind, 'reset');
  const t2 = new URL(r.json.data.devLink.replace('#/invite?', '?')).searchParams.get('t');
  r = await ow.post('/api/admin/v1/admins', { json: { name: '박대기', email: 'wait@joongangart.com', role: 'manager' } }); const w = r.json.data;
  const old = new URL(w.devLink.replace('#/invite?', '?')).searchParams.get('t');
  r = await ow.post(`/api/admin/v1/admins/${w.id}:resend`); assert.equal(r.json.data.kind, 'invite');
  assert.equal((await client().get(`/api/admin/v1/auth/invite?t=${old}`)).json.error.code, 'INVITE_EXPIRED', '새 링크가 나가면 옛 링크는 무효');
  assert.equal((await ow.del(`/api/admin/v1/admins/${w.id}`)).status, 204);
  assert.equal((await client().post('/api/admin/v1/auth/invite', { json: { token: t2, password: 'Reset2027pass' } })).status, 200);
  const audit = await db.query("select action from audit_log where target=$1 order by id", [`admin:${inv.id}`]);
  assert.deepEqual(audit.map((x) => x.action), ['invite', 'invite_accept', 'update', 'update', 'update', 'password_reset', 'password_set']);
});

test('워터마크 한 줄 · 위 여백 검사 — 위쪽이 좁은 악보는 올릴 때 경고 (L-09, 12/20)', async () => {
  const mk = async (fromTop) => { const d = await PDFDocument.create(); const pg = d.addPage([595.28, 841.89]); pg.drawRectangle({ x: 60, y: 841.89 - fromTop - 10, width: 400, height: 10, color: rgb(0, 0, 0) }); return Buffer.from(await d.save()); };
  const wide = await topMargins(await mk(60)); const tight = await topMargins(await mk(12));
  assert.ok(wide[0].top === null || wide[0].top >= 50, JSON.stringify(wide));   // null = 위 60pt 안이 비어 있음 assert.ok(tight[0].top <= 16, JSON.stringify(tight));
  const ow = await admin('owner');
  const up = await ow.post('/api/admin/v1/scores/JA501019/file?reason=typo', { body: await mk(12), headers: { 'content-type': 'application/pdf' } });
  assert.equal(up.status, 200, JSON.stringify(up.json));
  const chk = up.json.data.checks.find((x) => x.k.startsWith('위 여백'));
  assert.equal(chk.ok, false); assert.deepEqual(chk.pages, [1]); assert.ok(chk.note.includes('겹칠 수 있습니다'));
  const marked = await watermark(await mk(60), { orderNo: '20261220-0000001', round: 1, buyer: '김도윤', copies: 3, title: 't' });
  assert.equal(pdfText(marked).split('\n').filter((l) => l.includes('중앙아트 J&A MUSIC')).length, 1, '워터마크는 한 줄');
  // 12/21 외부 검토 — 좁은 판형(옥타보보다 좁은 300pt)에 긴 단체 이름이어도 좌우로 잘리지 않음
  const nd = await PDFDocument.create(); nd.addPage([300, 500]);
  const narrow = await watermark(Buffer.from(await nd.save()), { orderNo: '20261220-0000001', round: 12, buyer: '서울중앙교회 할렐루야 찬양대 Christopher Montgomery', copies: 120, title: 't' });
  const dir = mkdtempSync(join(tmpdir(), 'wm-')); writeFileSync(join(dir, 'n.pdf'), narrow);
  const xs = [...execFileSync('pdftotext', ['-bbox', join(dir, 'n.pdf'), '-']).toString().matchAll(/xMin="([\d.]+)"[^>]*xMax="([\d.]+)"/g)].map((m) => [+m[1], +m[2]]);
  assert.ok(xs.length > 5 && Math.min(...xs.map((x) => x[0])) >= 15 && Math.max(...xs.map((x) => x[1])) <= 285, JSON.stringify(xs.slice(0, 2)) + JSON.stringify(xs.slice(-2)));
  assert.ok(pdfText(narrow).includes('초과 인쇄 금지') && pdfText(narrow).includes('중앙아트'), '양끝 글자가 모두 남음');
});

test('고객 검색 — 부분일치 · 띄어쓰기 무시 · 여러 낱말 AND · 악보번호 (12/21, 시안 searchHit과 같은 규칙)', async () => {
  const codes = async (q) => (await client().get(`/api/v1/scores?q=${encodeURIComponent(q)}&size=50`)).json.data.map((x) => x.code);
  assert.ok((await codes('말하시')).includes('JA052001'), '부분일치');
  assert.ok((await codes('사랑한다말하시네')).includes('JA052001'), '띄어쓰기 없이');
  assert.equal((await codes('ja052-001'))[0], 'JA052001', '악보번호(하이픈 · 소문자)는 맨 앞');
  assert.equal((await codes('052001'))[0], 'JA052001');
  const both = await codes('진선미 칸타타'); const jin = await codes('진선미');   // 편곡자 + 곡집 이름
  assert.ok(both.length > 0 && both.length < jin.length && both.every((c) => jin.includes(c)), '두 낱말이 모두 들어간 곡만');
  assert.ok((await codes('ja052')).every((c) => c.startsWith('JA052')), '곡집 번호 앞부분');
  const all = (await client().get('/api/v1/scores?size=50')).json.meta.total;
  assert.ok((await client().get('/api/v1/scores?q=0&size=50')).json.meta.total < all, '숫자 한 글자는 악보번호에 대 보지 않음');
});

test('C안 곡 그림 음자리표 — 자동(편성) · 관리자 지정 · 되돌리기 (12/21)', async () => {
  const m = await admin('manager');
  const card = async (code) => (await client().get(`/api/v1/scores/${code}`)).json.data;
  const s = (await client().get('/api/v1/scores?size=50')).json.data.find((x) => x.voice === 'SATB');
  assert.equal((await card(s.code)).clef, 'treble', 'SATB는 자동 높은음');
  let r = await m.patch(`/api/admin/v1/scores/${s.code}`, { json: { clef: 'bass' } });
  assert.equal(r.status, 200); assert.equal(r.json.data.clefSetting, 'bass'); assert.equal((await card(s.code)).clef, 'bass');
  r = await m.patch(`/api/admin/v1/scores/${s.code}`, { json: { clef: 'auto' } }); assert.equal(r.json.data.clefSetting, null); assert.equal((await card(s.code)).clef, 'treble');
  r = await m.patch(`/api/admin/v1/scores/${s.code}`, { json: { clef: 'alto' } }); assert.equal(r.status, 400); assert.equal(r.json.error.field, 'clef');
  r = await m.post('/api/admin/v1/scores', { json: { title: '남성 합창 시험', voice: 'TTBB' } }); assert.equal(r.json.data.clef, 'bass', 'TTBB는 자동 낮은음'); assert.equal(r.json.data.clefSetting, null);
  await m.del(`/api/admin/v1/scores/${r.json.data.code}`);
});

test('맞춤 찾기 — 절기 · 편성 · 반주 · 난이도 · 정렬이 실제로 걸린다 (12/22, 홈 A+ · A-02)', async () => {
  const list = async (q) => { const r = await client().get(`/api/v1/scores?size=100&${q}`); assert.equal(r.status, 200, JSON.stringify(r.json)); return r.json; };
  const all = (await list('')).meta.total;
  const fit = await list(`season=${encodeURIComponent('부활절')}&voice=SATB`);
  assert.ok(fit.data.length > 0 && fit.data.length < all); assert.ok(fit.data.every((x) => x.voice === 'SATB' && x.season.includes('부활절')));
  assert.equal(fit.meta.total, fit.data.length, '건수도 같은 조건으로 센다');
  const easy = await list('level=1'); assert.ok(easy.data.length > 0 && easy.data.every((x) => x.level === 1));
  const a = await list(`acc=${encodeURIComponent('무반주')}`); assert.ok(a.data.length > 0 && a.data.every((x) => x.acc === '무반주'));
  const price = (await list('sort=price')).data.map((x) => x.price); assert.deepEqual(price, [...price].sort((x, y) => x - y));
  const m = await member(1); const code = (await list('sort=title')).data.at(-1).code;
  for (let i = 0; i < 4; i++) await paidOrder(m, [{ code, copies: 999 }]); assert.equal((await list('sort=popular')).data[0].code, code, '석 달 안에 가장 많이 팔린 곡이 맨 앞');
  assert.equal((await client().get('/api/v1/scores?sort=zzz')).status, 400); assert.equal((await client().get('/api/v1/scores?level=9')).status, 400);
});

test('순위 부수 — popular에서만 sold가 나오고, 순서와 맞고, 환불하면 줄어든다 (12/23, A-01)', async () => {
  const m = await member(1); const code = (await client().get('/api/v1/scores?sort=title&size=1')).json.data[0].code;
  const sold = async () => (await client().get('/api/v1/scores?sort=popular&size=100')).json.data;
  const before = (await sold()).find((x) => x.code === code).sold || 0;
  await paidOrder(m, [{ code, copies: 150 }]); const l = await sold();
  assert.equal(l.find((x) => x.code === code).sold, before + 150);
  assert.ok(l.every((x, i) => !i || l[i - 1].sold >= x.sold), '부수가 많은 순');
  assert.ok((await client().get('/api/v1/scores?size=5')).json.data.every((x) => !('sold' in x)), '다른 정렬에는 없음');
});

test('찾기 선택지 곡 수 — 목록 건수와 맞고, 절기 · 편성이 빈 곡은 선택지에 빈 값으로 새지 않는다 (12/22, A-11)', async () => {
  const mg = await admin('manager'); const get = async () => (await client().get('/api/v1/scores/counts')).json.data;
  const d = await get(); const total = async (q) => (await client().get(`/api/v1/scores?size=1&${q}`)).json.meta.total;
  assert.equal(d.total, await total(''));
  for (const x of d.season) assert.equal(x.n, await total(`season=${encodeURIComponent(x.value)}`));
  for (const x of d.fit) assert.equal(x.n, await total(`season=${encodeURIComponent(x.season)}&voice=${encodeURIComponent(x.voice)}`));
  const s = (await client().get('/api/v1/scores?size=1&voice=SATB')).json.data[0]; const was = d.season.map((x) => x.value);
  await mg.patch(`/api/admin/v1/scores/${s.code}`, { json: { season: ['시험절기 하나', '시험절기 둘'] } });
  const e = await get(); assert.equal(e.total, d.total); assert.deepEqual(e.season.filter((x) => x.value.startsWith('시험절기')).map((x) => x.n), [1, 1], '절기가 둘이면 둘 다에서 찾힌다');
  await mg.patch(`/api/admin/v1/scores/${s.code}`, { json: { season: [] } });
  const f = await get(); assert.ok(f.season.every((x) => x.value) && f.season.every((x) => was.includes(x.value))); assert.equal(f.total, d.total);
  await mg.patch(`/api/admin/v1/scores/${s.code}`, { json: { season: s.season } });
});

test('장바구니 — 모든 곡을 같은 부수로, 최소 부수가 큰 곡은 최소 부수로 (12/22, B-03)', async () => {
  const c = await member(2); const mg = await admin('manager');
  const [x, y] = (await client().get('/api/v1/scores?size=2')).json.data.map((s) => s.code);
  await mg.patch(`/api/admin/v1/scores/${y}`, { json: { minCopies: 30 } });
  await c.put(`/api/v1/cart/items/${x}`, { json: { copies: 5 } }); await c.put(`/api/v1/cart/items/${y}`, { json: { copies: 40 } });
  const r = await c.put('/api/v1/cart/copies', { json: { copies: 24 } }); assert.equal(r.status, 200);
  const by = Object.fromEntries(r.json.data.items.map((i) => [i.code, i.copies])); assert.equal(by[x], 24); assert.equal(by[y], 30);
  assert.equal(r.json.data.amount, r.json.data.items.reduce((a, i) => a + i.amount, 0));
  for (const bad of [0, 1000, 2.5, '24']) assert.equal((await c.put('/api/v1/cart/copies', { json: { copies: bad } })).status, 400);
  await mg.patch(`/api/admin/v1/scores/${y}`, { json: { minCopies: 1 } });
  for (const k of [x, y]) await c.del(`/api/v1/cart/items/${k}`);
});

test('주문서에서 고른 결제 수단으로 결제창을 연다 · 관리자 절기 · 난이도 저장 · 홈 숫자 (12/22)', async () => {
  const c = await member(3); const code = (await client().get('/api/v1/scores?size=1')).json.data[0].code;
  const body = { items: [{ code, copies: 20 }], agree: { digitalNoRefundAfterDownload: true } };
  let r = await c.post('/api/v1/orders', { json: { ...body, payMethod: 'toss' }, headers: idem() }); assert.equal(r.status, 201); assert.equal(r.json.data.pg.payMethod, 'toss');
  assert.equal((await db.query('select pay_method from orders where order_no=$1', [r.json.data.orderNo]))[0].pay_method, 'toss');
  r = await c.post('/api/v1/orders', { json: { ...body, payMethod: 'cash' }, headers: idem() }); assert.equal(r.status, 400); assert.equal(r.json.error.field, 'payMethod');
  const mg = await admin('manager');
  r = await mg.post('/api/admin/v1/scores', { json: { title: '조건 시험곡', voice: 'SAB', acc: '무반주', season: ['성탄절'], level: 1 } });
  assert.equal(r.status, 201); assert.deepEqual([r.json.data.acc, r.json.data.season, r.json.data.level], ['무반주', ['성탄절'], 1]); const nc = r.json.data.code;
  r = await mg.patch(`/api/admin/v1/scores/${nc}`, { json: { season: ['부활절', '일반예배'], level: 3 } }); assert.deepEqual(r.json.data.season, ['부활절', '일반예배']);
  assert.equal((await mg.patch(`/api/admin/v1/scores/${nc}`, { json: { level: 7 } })).status, 400); await mg.del(`/api/admin/v1/scores/${nc}`);
  const d = (await mg.get('/api/admin/v1/dashboard?period=month')).json.data;
  assert.equal(d.months.length, 6); assert.equal(d.months.at(-1).month, kstDate().slice(0, 7)); assert.ok(d.months.at(-1).sales >= 0 && d.onSale > 0 && Array.isArray(d.byCat)); assert.equal(typeof d.prev.downloads, 'number');
  /* 달력 기준 — 이번 달 매출은 이번 달 막대와 같아야 한다. 지난달 1일 직전 주문은 견주는 값에 안 들어간다 */
  assert.equal(d.sales, d.months.at(-1).sales);
  for (const pd of ['today', 'week', 'year']) assert.equal((await mg.get(`/api/admin/v1/dashboard?period=${pd}`)).status, 200);
});

// ── 12/23 정산 마감 · 명세서 · 발송 대기열 · 지급 표시 ──
let sn = 0;
const sale = async (code, copies, paidAt, refundedAt = null) => {
  const no = `21990101-${String(++sn).padStart(7, '0')}`;
  await db.query("insert into orders(order_no,member_id,status,amount,agree_digital_at,paid_at) values($1,1,'paid',$2,now(),$3)", [no, copies * 1000, paidAt]);
  const [r] = await db.query("insert into order_item(order_no,score_code,title_at_order,unit_price,copies,amount,status,refunded_at) values($1,$2,'x',1000,$3,$4,$5,$6) returning id", [no, code, copies, copies * 1000, refundedAt ? 'refunded' : 'active', refundedAt]); return r.id;
};
const R = '/api/admin/v1/royalty';

test('확정 전 점검 — 안 끝난 달 · 권리자 없는 곡은 막고, 확정하면 늦게 온 판매는 다음 달 「지난달분」으로 (S-16 · S-17)', async () => {
  const ow = await admin('owner'); const day = cfg.today;
  await ow.put('/api/admin/v1/scores/JA501019/rights', { json: { rights: [{ name: '마감시험', role: '작곡', rate: 10 }] } });
  await db.query("update order_item set settled_month='2098-04' where settled_month is null"); await db.query("update order_item set refund_settled_month='2098-04' where refund_settled_month is null and refunded_at is not null");   // 앞 시험에서 남은 주문은 정리
  await sale('JA501019', 30, '2101-01-31T23:59:59+09:00');
  const nr = (await db.query("select s.code from score s where not exists (select 1 from score_right r where r.score_code=s.code) order by code limit 1"))[0].code; await sale(nr, 5, '2101-01-10T00:00:00+09:00');
  cfg.today = () => '2101-01-31';
  try {
    assert.equal(code(await ow.post(`${R}/2101-01/confirm`)), 'MONTH_NOT_ENDED', '그달 안에는 확정할 수 없다');
    cfg.today = () => '2101-02-01';
    const r = await ow.post(`${R}/2101-01/confirm`); assert.equal(code(r), 'RIGHTS_MISSING'); assert.ok(r.json.error.message.includes(nr), '어느 곡인지 알려 준다');
    let d = (await ow.get(`${R}/2101-01`)).json.data; const nrc = d.checks.find((x) => x.id === 'NO_RIGHTS'); assert.deepEqual([nrc.level, nrc.items[0].code, nrc.items[0].copies], ['block', nr, 5]);
    assert.ok((await ow.get('/api/admin/v1/todo')).json.data.items.some((t) => t.id === 'T-08' && t.title.includes('1월')), '할 일에 뜬다');
    assert.equal((await ow.patch(`/api/admin/v1/scores/${nr}`, { json: { noRoyalty: true } })).status, 200);
    const cf = await ow.post(`${R}/2101-01/confirm`); assert.equal(cf.status, 200, JSON.stringify(cf.json)); d = cf.json.data; assert.equal(d.status, 'confirmed'); assert.equal(d.payees.find((p) => p.name === '마감시험').pay, 3000, '1월 31일 23:59:59 판매까지');
    await sale('JA501019', 7, '2101-01-20T00:00:00+09:00');      // 확정한 뒤에야 들어온 1월 결제
    await sale('JA501019', 1, '2101-02-03T00:00:00+09:00');
    assert.equal((await ow.get(`${R}/2101-01`)).json.data.payees.find((p) => p.name === '마감시험').pay, 3000, '확정한 달은 그대로');
    cfg.today = () => '2101-03-01'; d = (await ow.get(`${R}/2101-02`)).json.data;
    assert.equal(d.payees.find((p) => p.name === '마감시험').pay, 800, '2월 = 2월 1부 + 1월에서 늦게 온 7부'); assert.equal(d.checks.find((x) => x.id === 'LATE_SALES').count, 1);
    await ow.post(`${R}/2101-02/confirm`); cfg.today = () => '2101-04-01';
    assert.equal((await ow.get(`${R}/2101-03`)).json.data.payees.length, 0, '한 번 들어간 판매는 다시 세지 않는다');
  } finally { cfg.today = day; }
});

test('동시에 두 번 확정해도 한 번만 · 실패하면 아무것도 남지 않는다', async () => {
  const ow = await admin('owner'); const day = cfg.today; cfg.today = () => '2101-05-01';
  try {
    await sale('JA501019', 10, '2101-04-05T00:00:00+09:00');
    const rs = await Promise.all([ow.post(`${R}/2101-04/confirm`), ow.post(`${R}/2101-04/confirm`)]);
    assert.deepEqual(rs.map((r) => r.status).sort(), [200, 409]);
    const [{ n }] = await db.query("select count(*)::int n from royalty_line where month='2101-04'"); assert.equal(n, 1);
    const [{ m }] = await db.query("select count(*)::int m from statement where month='2101-04'"); assert.equal(m, 1);
  } finally { cfg.today = day; }
});

test('명세서 — 확정할 때 번호를 매겨 발행 · 같은 파일 · 다시 발행은 새 번호, 금액은 그대로 (S-14)', async () => {
  const ow = await admin('owner'); const d = (await ow.get(`${R}/2101-01`)).json.data; const p = d.payees.find((x) => x.name === '마감시험');
  assert.equal(p.statement.no, `210101-${String(p.id).padStart(4, '0')}`);
  const url = `${R}/2101-01/payees/${p.id}/statement.pdf`; const one = await ow.get(url); const two = await ow.get(url);
  assert.ok(pdfText(one.bytes).includes(p.statement.no)); assert.ok(one.bytes.equals(two.bytes), '받을 때마다 같은 파일');
  const [st] = await db.query('select storage_key, sha256 from statement where no=$1', [p.statement.no]); assert.ok(st.storage_key && st.sha256.length === 64);
  assert.equal((await ow.patch(`/api/admin/v1/payees/${p.id}`, { json: { name: '마감 시험수정' } })).json.data.name, '마감 시험수정');
  assert.ok(!pdfText((await ow.get(url)).bytes).includes('시험수정'), '이름을 고쳐도 발행한 장은 그대로');
  assert.equal(code(await ow.post(`${R}/2101-01/payees/${p.id}/statement:reissue`, { json: {} })), 'VALIDATION', '사유 필요');
  const re = await ow.post(`${R}/2101-01/payees/${p.id}/statement:reissue`, { json: { reason: '이름 바로잡음' } }); assert.equal(re.status, 201); assert.equal(re.json.data.no, `${p.statement.no}-2`);
  const t = pdfText((await ow.get(url)).bytes); assert.ok(t.includes('시험수정') && t.includes('3,000원'));
  const list = (await ow.get(`/api/admin/v1/payees/${p.id}/statements`)).json.data.filter((x) => x.month === '2101-01'); assert.deepEqual(list.map((x) => [x.version, x.status]), [[2, 'issued'], [1, 'replaced']]);
});

test('메일 대기열 — 잠깐 막히면 스스로 다시 · 두 통이 함께 나가지 않음 · 문구 설정 · 나에게 먼저 (S-15)', async () => {
  const ow = await admin('owner'); const d = (await ow.get(`${R}/2101-01`)).json.data; const p = d.payees.find((x) => x.name === '마감 시험수정'); const pid = p.id;
  await ow.patch(`/api/admin/v1/payees/${pid}`, { json: { email: 'closing@example.com', birth: '690101' } });
  assert.ok((await ow.get('/api/admin/v1/todo')).json.data.items.some((t) => t.id === 'T-09'));
  assert.equal(code(await ow.patch('/api/admin/v1/settings', { json: { statementMail: { subject: 'x', body: '{이르} {안내}' } } })), 'VALIDATION', '없는 자리는 저장할 때 잡는다');
  await ow.patch('/api/admin/v1/settings', { json: { statementMail: { subject: '{정산월} 명세서 {이름}', body: '{이름} 님 {지급액}\n{안내}' } } });
  const pv = (await ow.get(`${R}/2101-01/mail-preview?payeeId=${pid}`)).json.data; assert.equal(pv.subject, '2101년 1월 명세서 마감 시험수정'); assert.ok(pv.text.includes('3,000원') && pv.text.includes('생년월일 6자리'));
  const me = (await ow.post(`${R}/2101-01/sends:test`, { json: { payeeId: pid } })).json.data; assert.equal(me.to, 'owner@dev.local' ); assert.equal(adapters.mail.outbox.at(-1).to, 'owner@dev.local');
  assert.equal((await ow.get(`${R}/2101-01/sends`)).json.data.length, 0, '시험 메일은 발송 기록에 남지 않는다');
  const n0 = adapters.mail.outbox.length; fakeMailDown.n = 1;
  let r = (await ow.post(`${R}/2101-01/sends`, { json: { payeeIds: [pid] }, headers: idem() })).json.data; assert.deepEqual([r.queued, r.sent, r.waiting], [1, 0, 1]);
  assert.equal((await ow.get(`${R}/2101-01`)).json.data.payees.find((x) => x.id === pid).send.status, 'queued');
  r = (await ow.post(`${R}/2101-01/sends`, { json: { payeeIds: [pid] }, headers: idem() })).json.data; assert.equal(r.skipped[0].reason, 'ALREADY_QUEUED');
  await app.outbox.drain(); assert.equal(adapters.mail.outbox.length, n0, '1분이 지나기 전에는 다시 보내지 않는다');
  await db.query("update statement_send set next_try_at=now() where payee_id=$1 and status='queued'", [pid]); await app.outbox.drain();
  assert.equal(adapters.mail.outbox.length, n0 + 1); const m = adapters.mail.outbox.at(-1); assert.equal(m.subject, '2101년 1월 명세서 마감 시험수정'); assert.ok(pdfText(m.attachments[0].data, '690101').includes('3,000원'));
  // 보내던 중 서버가 꺼진 줄 — 10분 뒤 이어받고, 같은 key라 한 통만 간다
  await db.query("update statement_send set status='sending', updated_at=now() - interval '11 minutes' where payee_id=$1 and status='sent'", [pid]); await app.outbox.drain();
  assert.equal(adapters.mail.outbox.length, n0 + 1); assert.equal((await ow.get(`${R}/2101-01/sends`)).json.data[0].status, 'sent');
  // 끝내 안 되면 실패로
  fakeMailDown.n = 9; await ow.post(`${R}/2101-01/sends/${pid}:retry`); for (let i = 0; i < 4; i++) { await db.query("update statement_send set next_try_at=now() where status='queued'"); await app.outbox.drain(); } fakeMailDown.n = 0;
  const last = (await ow.get(`${R}/2101-01/sends`)).json.data[0]; assert.deepEqual([last.status, last.attempt], ['failed', 4]);
  assert.deepEqual(unknownVars(STATEMENT_MAIL.subject + STATEMENT_MAIL.body), []);
  assert.ok(!statementMail({ subject: 'a\nBcc: x {이름}', body: '{안내}' }, { name: '홍', month: '2026-11', pay: 1, no: '1' }).subject.includes('\n'), '제목에 줄바꿈을 못 넣는다');
});

test('조정 · 합치기의 이월 · 지급 표시 (S-18)', async () => {
  const ow = await admin('owner'); const day = cfg.today; cfg.today = () => '2101-06-01';
  try {
    const pid = (await ow.get(`${R}/2101-04`)).json.data.payees[0].id;
    assert.equal(code(await ow.post(`${R}/2101-04/adjustments`, { json: { payeeId: pid, amount: 500, reason: '누락분' } })), 'MONTH_CONFIRMED', '확정한 달은 고치지 않는다');
    const ad = await ow.post(`${R}/2101-05/adjustments`, { json: { payeeId: pid, amount: -2500, reason: '4월 요율을 잘못 적어 더 지급한 금액' } }); assert.equal(ad.status, 201);
    let d = (await ow.get(`${R}/2101-05`)).json.data; let p = d.payees.find((x) => x.id === pid); assert.deepEqual([p.adjust, p.pay, p.carryOut], [-2500, 0, -2500], '판매가 없어도 조정이 있으면 표에 나온다');
    await sale('JA501019', 40, '2101-05-09T00:00:00+09:00'); d = (await ow.post(`${R}/2101-05/confirm`)).json.data; p = d.payees.find((x) => x.id === pid); assert.deepEqual([p.linesPay, p.gross, p.pay], [4000, 1500, 1500]);
    const t = pdfText((await ow.get(`${R}/2101-05/payees/${pid}/statement.pdf`)).bytes, '690101'); assert.ok(t.includes('금액 조정') && t.includes('요율을 잘못 적어'), '사유가 명세서에');
    assert.equal(code(await ow.del(`${R}/2101-05/adjustments/${ad.json.data.id}`)), 'MONTH_CONFIRMED');
    // 지급 표시
    assert.equal(code(await ow.post(`${R}/2101-05/paid`, { json: { payeeIds: [pid], paidOn: '2101-06-02' } })), 'VALIDATION', '앞날은 적을 수 없다');
    assert.equal((await ow.post(`${R}/2101-05/paid`, { json: { payeeIds: [pid, 99999], paidOn: '2101-06-01' } })).json.data.updated, 1);
    d = (await ow.get(`${R}/2101-05`)).json.data; assert.equal(d.payees.find((x) => x.id === pid).paidOn, '2101-06-01'); assert.equal(d.progress.paidAmount, 1500);
    assert.equal((await ow.get(R)).json.data.length > 0, true);
    // 이월이 남은 이름을 합치면 이월도 따라간다
    await ow.put('/api/admin/v1/scores/JA501019/rights', { json: { rights: [{ name: '마감시험B', role: '작곡', rate: 10 }] } });
    const id = await sale('JA501019', 20, '2101-06-05T00:00:00+09:00'); cfg.today = () => '2101-07-01'; await ow.post(`${R}/2101-06/confirm`);
    await db.query("update order_item set refunded_at='2101-07-02T00:00:00+09:00', status='refunded' where id=$1", [id]); cfg.today = () => '2101-08-01'; d = (await ow.post(`${R}/2101-07/confirm`)).json.data;
    const bid = d.payees.find((x) => x.name === '마감시험B').id; assert.equal(d.payees.find((x) => x.id === bid).carryOut, -2000);
    assert.equal((await ow.post(`/api/admin/v1/payees/${bid}:merge`, { json: { intoId: pid } })).status, 200);
    await sale('JA501019', 50, '2101-08-05T00:00:00+09:00'); cfg.today = () => '2101-09-01'; d = (await ow.get(`${R}/2101-08`)).json.data;
    assert.deepEqual(d.payees.map((x) => [x.id, x.adjust, x.pay]), [[pid, -2000, 3000]], '합친 분에게서 남은 2,000원을 뺀다'); assert.equal(d.openCarries.length, 0);
    assert.equal((await ow.get(`${R}/2101-06`)).json.data.payees[0].name, '마감시험B', '지난 달 기록은 그때 이름 그대로');
    await ow.put('/api/admin/v1/scores/JA501019/rights', { json: { rights: [{ name: '마감시험B', role: '작곡', rate: 10 }] } });
    assert.equal((await ow.get('/api/admin/v1/scores/JA501019')).json.data.rights[0].payeeId, pid, '합친 이름으로 적어도 합친 분에게 붙는다');
    assert.equal((await (await admin('manager')).get(R)).status, 403);
  } finally { cfg.today = day; }
});

test('분류 · 곡집 · 곡 상세 — 관리자가 적은 것이 고객 화면까지 그대로 간다 (D-08 · D-09 · D-11, 12/23)', async () => {
  const mg = await admin('manager'); const A = '/api/admin/v1'; const c = client();
  let r = await mg.post(`${A}/categories`, { json: { name: '어린이', intro: '주일학교 찬양', visible: true } }); assert.equal(r.status, 201, JSON.stringify(r.json)); const cid = r.json.data.id;
  assert.equal(code(await mg.post(`${A}/categories`, { json: { name: '어린이' } })), 'IN_USE'); await mg.post(`${A}/categories`, { json: { name: '2부', parentId: cid } });
  r = await mg.post(`${A}/books`, { json: { name: '중앙성가 53집', categoryId: cid, intro: '새 곡집', status: 'on_sale', shopUrl: 'https://joongangart.co.kr/' } }); assert.equal(r.json.data.code, 'JA053', '「중앙성가 n집」은 번호가 정해진다');
  assert.equal(code(await mg.post(`${A}/books`, { json: { name: '중앙성가 53집' } })), 'IN_USE'); assert.equal(code(await mg.patch(`${A}/books/JA053`, { json: { shopUrl: 'javascript:alert(1)' } })), 'VALIDATION');
  const other = (await mg.post(`${A}/books`, { json: { name: '어린이 합창집', categoryId: cid, practiceFolder: 'kids1' } })).json.data; assert.match(other.code, /^JA5\d\d$/); assert.equal(other.status, 'draft');
  const mk = async (t) => (await mg.post(`${A}/scores`, { json: { title: t, book: 'JA053', cat: '어린이' } })).json.data.code; const [x, y] = [await mk('첫째 곡'), await mk('둘째 곡')]; assert.deepEqual([x, y], ['JA053001', 'JA053002']);
  const det = { intro: '어린이 주일에', memoBy: '편곡자', memo: '천천히', key: 'F → G', durationSec: 220, bible: [{ ref: '시편 23:1', rel: 'quote' }], range: [{ part: 'S', lo: 'C4', hi: 'F#5' }], badges: ['new'], voice: 'SA', season: ['어린이주일', '일반예배'] };
  r = await mg.patch(`${A}/scores/${x}`, { json: det }); assert.equal(r.status, 200, JSON.stringify(r.json));
  for (const [k, v] of [['durationSec', -1], ['bible', [{ ref: '', rel: 'quote' }]], ['range', [{ part: 'S', lo: '도', hi: 'F5' }]], ['practiceUrl', 'x'], ['book', 'JA999']]) assert.equal((await mg.patch(`${A}/scores/${x}`, { json: { [k]: v } })).json.error.field, k, k);
  await db.query("update score set status='on_sale' where code = any($1)", [[x, y]]);
  let d = (await c.get(`/api/v1/scores/${x}`)).json.data; assert.deepEqual([d.intro, d.memo, d.key, d.durationSec, d.bible[0].ref, d.range, d.season.length], ['어린이 주일에', { by: '편곡자', text: '천천히' }, 'F → G', 220, '시편 23:1', null, 2], '확인 전 음역은 고객에게 안 보인다');
  await mg.patch(`${A}/scores/${x}`, { json: { rangeOk: true } }); assert.equal((await c.get(`/api/v1/scores/${x}`)).json.data.range[0].hi, 'F#5');
  await mg.put(`${A}/books/JA053/order`, { json: { codes: [y, x] } }); assert.equal(code(await mg.put(`${A}/books/JA053/order`, { json: { codes: [y] } })), 'VALIDATION'); await mg.patch(`${A}/books/JA053`, { json: { leadCode: x } });
  d = (await c.get('/api/v1/books/JA053')).json.data; assert.deepEqual([d.intro, d.leadCode, d.scores.map((s) => s.code)], ['새 곡집', x, [y, x]]); assert.equal((await c.get(`/api/v1/books/${other.code}`)).status, 404, '작성 중인 곡집은 안 보인다');
  // 분류 이름을 바꾸면 곡도 따라간다 · 쓰는 분류는 못 지운다
  await mg.patch(`${A}/categories/${cid}`, { json: { name: '어린이 · 청소년' } }); assert.equal((await mg.get(`${A}/scores/${x}`)).json.data.cat, '어린이 · 청소년'); assert.equal(code(await mg.del(`${A}/categories/${cid}`)), 'IN_USE');
  const cl = (await c.get('/api/v1/categories')).json.data.find((k) => k.name === '어린이 · 청소년'); assert.deepEqual([cl.count, cl.children[0].name], [2, '2부']);
  // 빠진 정보 찾기 → 한 번에 채우기
  const miss = (await mg.get(`${A}/scores?missing=season&book=JA053`)).json.data; assert.deepEqual(miss.map((s) => s.code), [y]); assert.ok(miss[0].missing.includes('voice') && miss[0].missing.includes('rights'));
  assert.equal((await mg.post(`${A}/scores:bulk`, { json: { codes: [x, y], set: { voice: 'SAB' }, addSeason: '성탄절' } })).json.data.updated, 2); assert.equal((await mg.get(`${A}/scores?missing=season&book=JA053`)).json.data.length, 0);
  assert.deepEqual((await mg.get(`${A}/scores/${x}`)).json.data.season, ['어린이주일', '일반예배', '성탄절'], '있던 절기는 남기고 더한다'); assert.equal(code(await mg.post(`${A}/scores:bulk`, { json: { codes: [x], set: { price: 1 } } })), 'VALIDATION');
  assert.equal((await mg.get(`${A}/scores?q=%25`)).json.data.length, 0, '% 같은 글자는 글자로 찾는다');
  // 미리듣기
  assert.equal(code(await mg.post(`${A}/scores/${x}/audio`, { body: Buffer.from('not mp3') })), 'FILE_REJECTED'); const mp3 = Buffer.concat([Buffer.from('ID3'), Buffer.alloc(97, 1)]); await mg.post(`${A}/scores/${x}/audio`, { body: mp3 });
  const part = await c.get(`/api/v1/scores/${x}/audio`, { headers: { range: 'bytes=10-19' } }); assert.deepEqual([part.status, part.bytes.length, part.headers.get('content-range')], [206, 10, 'bytes 10-19/100']); assert.equal((await c.get(`/api/v1/scores/${y}/audio`)).status, 404);
  assert.equal((await (await admin('viewer')).post(`${A}/books`, { json: { name: 'x' } })).status, 403);
});
