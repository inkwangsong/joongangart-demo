// 나머지 API — 화면 관리 · 관심 악보 · 미리보기 · 환불 요청 · 대시보드 · 매출 정산 · 다운로드 이력 · 회원 · 설정 · 올리기 · 곡집 가사
import { randomBytes } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { E, pack, maskName, maskEmail } from './core.mjs';
import { parseLyricsTxt, titleKey } from '../../lib/lyrics.mjs';

const run = promisify(execFile);
const P = '/api/admin/v1';
const SITE_KEYS = ['home', 'menu', 'banners', 'collections'];
export const SETTING_DEFAULTS = {
  company: { name: '중앙아트 J&A MUSIC', tel: '', mail: '' },
  mergeLimit: 20, wishMax: 200,
  pdfPasswordRule: 'orderNoLast6',                                   // DL-05
  royaltyRates: { '작곡': 8, '작사': 2, '작사 · 작곡': 10, '편곡': 5, '원곡': 3 },   // 역할 요율 기본값 (S-04)
  downloadWatch: { watch: 5, warn: 10 },                              // 한 곡 발급 횟수: 관찰 · 주의 기준
  best: { range: '최근 3개월', n: 5 },
};
const id = (p) => `${p}_${randomBytes(6).toString('base64url')}`;

/** 공개 면을 그림으로 — 미리보기는 원본 PDF를 내려주지 않고 그림만 보여 줍니다 */
export async function renderPreviews(storage, code, version, pdfBytes, pages) {
  const dir = await mkdtemp(join(tmpdir(), 'ja-prev-')); const keys = [];
  try {
    await writeFile(join(dir, 'in.pdf'), pdfBytes);
    for (const n of pages) {
      await run('pdftoppm', ['-r', '110', '-png', '-f', String(n), '-l', String(n), '-singlefile', join(dir, 'in.pdf'), join(dir, `p${n}`)]);
      const key = `previews/${code}/v${version}-p${n}.png`; await storage.put(key, await readFile(join(dir, `p${n}.png`))); keys.push({ page: n, key });
    }
  } finally { await rm(dir, { recursive: true, force: true }); }
  return keys;
}

export function moreRoutes(app, { db, cfg, adapters }, h) {
  const { storage } = adapters;
  const getSettings = async () => ({ ...SETTING_DEFAULTS, ...Object.fromEntries((await db.query('select key, value from settings')).map((r) => [r.key, r.value])) });
  const published = async (key) => (await db.query('select published from site_doc where key=$1', [key]))[0]?.published ?? null;

  // ══ 고객 ══
  app.get('/api/v1/home', async (c) => h.ok(c, { home: await published('home'), banners: await published('banners') }));   // 게시한 판만 (H-04)
  app.get('/api/v1/menu', async (c) => h.ok(c, await published('menu')));
  app.get('/api/v1/collections/:id', async (c) => {
    const col = ((await published('collections')) || []).find((x) => x.id === c.req.param('id')); if (!col) throw E.notFound('없는 기획전입니다');
    const scores = await db.query("select code, title, arr, price, min_copies \"minCopies\" from score where code = any($1) and status='on_sale'", [col.codes || []]);
    return h.ok(c, { ...col, scores: (col.codes || []).map((code) => scores.find((s) => s.code === code)).filter(Boolean) });
  });
  app.get('/api/v1/books/:code', async (c) => {
    const [b] = await db.query('select * from book where code=$1 and visible', [c.req.param('code')]); if (!b) throw E.notFound('없는 곡집입니다');
    const scores = await db.query("select code, title, arr, voice, price, min_copies \"minCopies\" from score where book_code=$1 and status='on_sale' order by code", [b.code]);
    return h.ok(c, { code: b.code, name: b.name, practiceFolder: b.practice_folder, scores });
  });
  /** 미리보기 — 공개 면의 그림 주소(10분). 나머지 면은 내려주지 않습니다 */
  app.get('/api/v1/scores/:code/preview', async (c) => {
    const [s] = await db.query("select code, file_version, pages, open_pages from score where code=$1 and status <> 'draft'", [c.req.param('code')]); if (!s) throw E.notFound('없는 악보입니다');
    const pages = s.open_pages.filter((n) => n >= 1 && n <= (s.pages || 0)); const urls = [];
    for (const n of pages) {
      const key = `previews/${s.code}/v${s.file_version}-p${n}.png`;
      try { await storage.get(key); } catch { const [f] = await db.query('select storage_key from score_file where score_code=$1 and version=$2', [s.code, s.file_version]); if (!f) continue; await renderPreviews(storage, s.code, s.file_version, await storage.get(f.storage_key), [n]); }
      urls.push({ page: n, url: `/api/v1/files/${pack(cfg.sessionSecret, { k: key, n: `${s.code}-p${n}.png`, t: 'png' }, cfg.urlTtlSec)}` });
    }
    return h.ok(c, { totalPages: s.pages, pages: urls, audio: null });
  });

  // 관심 악보 (W-01~07)
  const wishOf = (mid) => db.query(`select s.code, s.title, s.arr, s.price, s.min_copies "minCopies", s.status, w.price_at_add "priceAtAdd", w.at
    from wishlist w join score s on s.code=w.score_code where w.member_id=$1 order by w.at desc`, [mid]);
  app.get('/api/v1/wishlist', async (c) => h.ok(c, await wishOf((await h.member(c)).id)));
  app.put('/api/v1/wishlist/:code', async (c) => {
    const m = await h.member(c); const [s] = await db.query("select code, price from score where code=$1 and status <> 'draft'", [c.req.param('code')]); if (!s) throw E.notFound('없는 악보입니다');
    const [{ n }] = await db.query('select count(*)::int n from wishlist where member_id=$1', [m.id]); const max = (await getSettings()).wishMax;
    const [has] = await db.query('select 1 from wishlist where member_id=$1 and score_code=$2', [m.id, s.code]);
    if (!has && n >= max) throw E.rule('WISH_LIMIT', `관심 악보는 ${max}곡까지 담을 수 있습니다`);
    await db.query('insert into wishlist(member_id,score_code,price_at_add) values($1,$2,$3) on conflict do nothing', [m.id, s.code, s.price]);
    return c.body(null, 204);
  });
  app.delete('/api/v1/wishlist/:code', async (c) => { const m = await h.member(c); await db.query('delete from wishlist where member_id=$1 and score_code=$2', [m.id, c.req.param('code')]); return c.body(null, 204); });
  /** 골라서 같은 부수로 장바구니에 (W-06) — 최소 부수보다 적으면 그 곡은 최소 부수로, 판매중지 곡은 건너뜁니다 */
  app.post('/api/v1/wishlist/to-cart', async (c) => {
    const m = await h.member(c); const b = await h.body(c); const copies = Number(b.copies) || 1;
    if (!Number.isInteger(copies) || copies < 1 || copies > 999) throw E.validation('부수를 확인해 주세요', 'copies');
    const scores = await db.query('select code, status, min_copies from score where code = any($1)', [b.codes || []]); const added = []; const skipped = [];
    for (const s of scores) {
      if (s.status !== 'on_sale') { skipped.push(s.code); continue; }
      await db.query('insert into cart_item(member_id,score_code,copies) values($1,$2,$3) on conflict (member_id,score_code) do update set copies=excluded.copies', [m.id, s.code, Math.max(copies, s.min_copies)]); added.push(s.code);
    }
    return h.ok(c, { added, skipped });
  });

  /** 환불 요청 (고객) — 규칙은 관리자 환불과 같습니다 (F-01~04). 실제 환불은 관리자가 처리합니다 */
  app.post('/api/v1/orders/:orderNo/refund-requests', async (c) => {
    const m = await h.member(c); const b = await h.body(c); const [o] = await db.query('select * from orders where order_no=$1', [c.req.param('orderNo')]);
    if (!o) throw E.notFound('없는 주문입니다'); if (o.member_id !== m.id) throw E.forbidden('본인 주문만 요청할 수 있습니다');
    if (!String(b.reason || '').trim()) throw E.validation('사유를 적어 주세요', 'reason');
    const items = await db.query("select i.id, exists(select 1 from issue x where x.order_item_id=i.id) downloaded from order_item i where i.order_no=$1 and i.id = any($2) and i.status='active'", [o.order_no, b.itemIds || []]);
    if (!items.length || items.length !== (b.itemIds || []).length) throw E.validation('환불할 곡을 확인해 주세요', 'itemIds');
    if (!['paid', 'partially_refunded'].includes(o.status) || Date.now() - new Date(o.paid_at).getTime() > 7 * 86400e3) throw E.rule('REFUND_NOT_ALLOWED', '결제일로부터 7일이 지났습니다 — 파일에 문제가 있으면 고객센터로 알려 주세요');
    if (items.some((i) => i.downloaded)) throw E.rule('REFUND_NOT_ALLOWED', '다운로드한 곡은 환불할 수 없습니다 — 파일에 문제가 있으면 고객센터로 알려 주세요');
    const [r] = await db.query('insert into refund_request(order_no,member_id,item_ids,reason) values($1,$2,$3,$4) returning id', [o.order_no, m.id, b.itemIds, String(b.reason).slice(0, 500)]);
    return h.ok(c, { requestId: String(r.id), status: 'requested' }, 201);
  });
  app.get('/api/v1/jobs/:jobId', async (c) => {
    const m = await h.member(c); const [j] = await db.query('select * from job where id=$1', [c.req.param('jobId')]);
    if (!j || j.member_id !== m.id) throw E.notFound('없는 작업입니다');
    return h.ok(c, { jobId: j.id, status: j.status, result: j.result });
  });
  /** 연동 해제 (M-07 · W-07) — 이름 · 이메일 · 동의 · 관심 · 장바구니를 지웁니다. 주문 · 결제 기록은 법정 기간 동안 남습니다 */
  app.delete('/api/v1/me', async (c) => {
    const m = await h.member(c, { consent: false });
    await db.tx(async (q) => {
      for (const t of ['wishlist', 'cart_item', 'consent_log']) await q.query(`delete from ${t} where member_id=$1`, [m.id]);
      await q.query("update member set name='(연동 해제)', email='', phone=null, consent_at=null, share_to_payee=false, cafe24_id=$2 where id=$1", [m.id, `unlinked:${m.id}:${Date.now()}`]);
    });
    h.logout(c, 'jm_sid'); return c.body(null, 204);
  });

  /** 메일 반송 통지 — 보낸 것으로 적힌 명세서를 실패로 바꿉니다 (S-11) */
  app.post('/api/hooks/mail/events', async (c) => {
    const b = await h.body(c); if (!adapters.mail.verifyEvent?.(b, c.req.header('x-mail-signature')) && !cfg.dev) throw E.validation('서명이 맞지 않습니다');
    if (['bounce', 'reject', 'complaint'].includes(b.event)) await db.query("update statement_send set status='failed', error=$2 where provider_msg_id=$1", [String(b.messageId || ''), b.reason || '메일이 반송되었습니다']);
    return c.body(null, 204);
  });

  // ══ 관리자 ══
  /** 화면 관리 — 작성 중인 판을 저장하고, 게시해야 고객에게 보입니다. 지난 판으로 되돌릴 수 있습니다 */
  const siteKey = (c) => { const k = c.req.param('key'); if (!SITE_KEYS.includes(k)) throw E.notFound('없는 화면 설정입니다'); return k; };
  const siteOut = async (k) => { const [d] = await db.query('select * from site_doc where key=$1', [k]); return { key: k, draft: d?.draft ?? null, published: d?.published ?? null, version: d?.version ?? 0, publishedAt: d?.published_at ?? null, dirty: !!d && JSON.stringify(d.draft) !== JSON.stringify(d.published) }; };
  app.get(`${P}/site/:key`, async (c) => { h.admin(c); return h.ok(c, await siteOut(siteKey(c))); });
  app.put(`${P}/site/:key`, async (c) => {
    const a = h.admin(c, 'manager'); const k = siteKey(c); const { draft } = await h.body(c); if (draft == null) throw E.validation('내용이 없습니다', 'draft');
    await db.query('insert into site_doc(key,draft) values($1,$2) on conflict (key) do update set draft=excluded.draft', [k, JSON.stringify(draft)]);
    await h.audit(db, a, `site:${k}`, 'save'); return h.ok(c, await siteOut(k));
  });
  app.post(`${P}/site/:key/publish`, async (c) => {
    const a = h.admin(c, 'manager'); const k = siteKey(c); const cur = await siteOut(k); if (cur.draft == null) throw E.validation('저장한 내용이 없습니다');
    await db.tx(async (q) => {
      await q.query('update site_doc set published=draft, version=version+1, published_at=now(), published_by=$2 where key=$1', [k, a.aid]);
      await q.query('insert into site_doc_version(key,version,doc,by_admin) values($1,$2,$3,$4)', [k, cur.version + 1, JSON.stringify(cur.draft), a.aid]);
      await h.audit(q, a, `site:${k}`, 'publish', null, { version: cur.version + 1 });
    });
    return h.ok(c, await siteOut(k));
  });
  app.post(`${P}/site/:key/revert`, async (c) => {
    const a = h.admin(c, 'manager'); const k = siteKey(c); const { version } = await h.body(c);
    const [v] = await db.query('select doc from site_doc_version where key=$1 and version=$2', [k, Number(version) || 0]); if (!v) throw E.notFound('없는 판입니다');
    await db.query('update site_doc set draft=$2 where key=$1', [k, JSON.stringify(v.doc)]); await h.audit(db, a, `site:${k}`, 'revert', null, { version });
    return h.ok(c, await siteOut(k));   // 되돌린 내용은 작성 중인 판에 들어갑니다 — 다시 게시해야 보입니다
  });

  const range = (period) => { const days = { today: 1, week: 7, month: 30, year: 365 }[period] || 30; return { days, from: `now() - interval '${days} days'`, prev: `now() - interval '${days * 2} days'` }; };
  app.get(`${P}/dashboard`, async (c) => {
    h.admin(c); const r = range(c.req.query('period'));
    const sum = async (from, to) => (await db.query(`select coalesce(sum(amount),0)::int sales, count(*)::int orders from orders where paid_at >= ${from} and paid_at < ${to}`))[0];
    const cur = await sum(r.from, 'now()'); const prev = await sum(r.prev, r.from);
    const [dl] = await db.query(`select count(*)::int n from issue where at >= ${r.from}`);
    const top = await db.query(`select i.score_code code, max(i.title_at_order) title, sum(i.copies)::int copies, sum(i.amount)::int amount from order_item i join orders o on o.order_no=i.order_no
      where o.paid_at >= ${r.from} and i.status='active' group by i.score_code order by copies desc limit 5`);
    const [todo] = await db.query("select (select count(*)::int from refund_request where status='requested') refund_requests, (select count(*)::int from payee where status='active' and (email is null or birth_enc is null)) payees_need_contact, (select count(*)::int from score where status='draft') drafts");
    return h.ok(c, { period: c.req.query('period') || 'month', sales: cur.sales, orders: cur.orders, downloads: dl.n, prev: { sales: prev.sales, orders: prev.orders }, top, todo: { refundRequests: todo.refund_requests, payeesNeedContact: todo.payees_need_contact, drafts: todo.drafts } });
  });
  /** 매출 정산 (S-01~03) — 결제한 달에 더하고 환불한 달에 뺍니다. PG 입금 내역과 맞춰 보는 대사는 배치의 일입니다 */
  app.get(`${P}/settle`, async (c) => {
    h.admin(c, 'owner'); const month = c.req.query('month') || ''; if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw E.validation('정산 월은 2026-10 형식입니다', 'month');
    const [paid] = await db.query("select coalesce(sum(amount),0)::int amount, count(*)::int n from orders where paid_at is not null and to_char(paid_at at time zone 'Asia/Seoul','YYYY-MM')=$1", [month]);
    const [ref] = await db.query("select coalesce(sum(amount),0)::int amount, count(*)::int n from refund where status='done' and to_char(at at time zone 'Asia/Seoul','YYYY-MM')=$1", [month]);
    const days = await db.query("select to_char(paid_at at time zone 'Asia/Seoul','YYYY-MM-DD') d, sum(amount)::int amount, count(*)::int orders from orders where paid_at is not null and to_char(paid_at at time zone 'Asia/Seoul','YYYY-MM')=$1 group by 1 order by 1", [month]);
    return h.ok(c, { month, paid: paid.amount, paidOrders: paid.n, refunded: ref.amount, refunds: ref.n, net: paid.amount - ref.amount, days: days.map((r) => ({ day: r.d, amount: r.amount, orders: r.orders })) });
  });
  app.get(`${P}/orders/:orderNo`, async (c) => {
    h.admin(c); const [o] = await db.query('select o.*, m.name, m.email from orders o join member m on m.id=o.member_id where o.order_no=$1', [c.req.param('orderNo')]); if (!o) throw E.notFound('없는 주문입니다');
    const items = await db.query('select id, score_code code, title_at_order "titleAtOrder", unit_price "unitPrice", copies, amount, status from order_item where order_no=$1 order by id', [o.order_no]);
    const issues = await db.query('select x.id, x.order_item_id "itemId", x.kind, x.round, x.file_version "fileVersion", x.at, (select count(*)::int from download_log d where d.issue_id=x.id) downloads from issue x where x.order_item_id = any($1) order by x.id', [items.map((i) => i.id)]);
    const refunds = await db.query('select amount, kind, reason, status, at from refund where order_no=$1 order by id', [o.order_no]);
    const requests = await db.query('select id, item_ids "itemIds", reason, status, at from refund_request where order_no=$1 order by id', [o.order_no]);
    return h.ok(c, { orderNo: o.order_no, status: o.status, amount: o.amount, paidAt: o.paid_at, buyer: maskName(o.name), email: maskEmail(o.email), memberId: o.member_id, items, issues, refunds, refundRequests: requests });
  });
  /** 다운로드 이력 (DL-04) — 곡마다 발급 횟수로 정상 · 관찰 · 주의. 기준은 기본 설정에서 바꿉니다 */
  app.get(`${P}/downloads`, async (c) => {
    h.admin(c); const w = (await getSettings()).downloadWatch;
    const rows = await db.query(`select i.id "itemId", o.order_no "orderNo", i.title_at_order title, i.copies, m.name, count(x.id)::int rounds, max(x.at) "lastAt",
        (select count(distinct d.ip)::int from download_log d join issue y on y.id=d.issue_id where y.order_item_id=i.id and d.ip is not null) ips
      from order_item i join orders o on o.order_no=i.order_no join member m on m.id=o.member_id join issue x on x.order_item_id=i.id group by i.id, o.order_no, m.name order by max(x.at) desc limit 300`);
    return h.ok(c, rows.map((r) => ({ ...r, name: undefined, buyer: maskName(r.name), verdict: r.rounds >= w.warn ? '주의' : r.rounds >= w.watch ? '관찰' : '정상' })));   // 내보내는 값은 항상 가려서 (M-08)
  });
  app.get(`${P}/members`, async (c) => {
    h.admin(c, 'manager');
    const rows = await db.query('select m.id, m.name, m.email, m.consent_at "consentAt", m.created_at "linkedAt", (select count(*)::int from orders o where o.member_id=m.id and o.paid_at is not null) orders, (select coalesce(sum(amount),0)::int from orders o where o.member_id=m.id and o.paid_at is not null) amount from member m order by m.id desc limit 300');
    return h.ok(c, rows.map((m) => ({ ...m, name: maskName(m.name), email: m.email ? maskEmail(m.email) : '' })));
  });
  app.post(`${P}/members/:id{[0-9]+:reveal}`, async (c) => {     // 사유를 남기고 펼칩니다 — 누가 언제 왜 봤는지 기록 (M-08)
    const a = h.admin(c, 'manager'); const mid = parseInt(c.req.param('id'), 10); const reason = String((await h.body(c)).reason || '').trim();
    if (reason.length < 2) throw E.validation('사유를 적어 주세요', 'reason');
    const [m] = await db.query('select name, email, phone from member where id=$1', [mid]); if (!m) throw E.notFound('없는 회원입니다');
    await db.query('insert into pii_view_log(admin_id,member_id,reason) values($1,$2,$3)', [a.aid, mid, reason]);
    return h.ok(c, m);
  });
  app.get(`${P}/settings`, async (c) => { h.admin(c); return h.ok(c, await getSettings()); });
  app.patch(`${P}/settings`, async (c) => {
    const a = h.admin(c, 'owner'); const b = await h.body(c); const before = await getSettings();
    for (const k of Object.keys(b)) { if (!(k in SETTING_DEFAULTS)) throw E.validation('없는 설정입니다', k); await db.query('insert into settings(key,value) values($1,$2) on conflict (key) do update set value=excluded.value', [k, JSON.stringify(b[k])]); }
    await h.audit(db, a, 'settings', 'update', Object.fromEntries(Object.keys(b).map((k) => [k, before[k]])), b);
    return h.ok(c, await getSettings());
  });
  app.get(`${P}/integrations`, (c) => {
    h.admin(c, 'owner');
    return h.ok(c, ['cafe24', 'pg', 'mail', 'storage'].map((name) => ({ name, status: adapters[name]?.real ? 'connected' : 'fake', note: adapters[name]?.real ? '' : '개발용 가짜 — 실서비스 전에 연결해야 합니다', expiresAt: adapters[name]?.expiresAt ?? null })));
  });

  /** 올리기 — 임시 주소를 받아 그 주소로 파일을 올리고, uploadId로 악보에 연결합니다. S3에서는 putUrl이 서명된 S3 주소가 됩니다 */
  app.post(`${P}/uploads`, async (c) => {
    const a = h.admin(c, 'manager'); const b = await h.body(c); if (Number(b.size) > 20 * 1024 * 1024) throw E.rule('FILE_REJECTED', '20MB를 넘는 파일입니다');
    const uid = id('up'); await db.query('insert into upload(id,storage_key,file_name,size,by_admin) values($1,$2,$3,$4,$5)', [uid, `uploads/${uid}`, b.fileName || null, Number(b.size) || null, a.aid]);
    return h.ok(c, { uploadId: uid, putUrl: `${P}/uploads/${uid}`, expiresAt: new Date(Date.now() + 600e3).toISOString() });
  });
  app.put(`${P}/uploads/:id`, async (c) => {
    h.admin(c, 'manager'); const [u] = await db.query('select * from upload where id=$1 and not used', [c.req.param('id')]); if (!u) throw E.notFound('없는 올리기입니다');
    const bytes = Buffer.from(await c.req.arrayBuffer()); if (bytes.length > 20 * 1024 * 1024) throw E.rule('FILE_REJECTED', '20MB를 넘는 파일입니다');
    await storage.put(u.storage_key, bytes); return c.body(null, 204);
  });

  /** 곡집 가사 TXT 여러 개 → 곡으로 나눠 수록곡과 맞춘 미리보기. 저장은 apply에서 (P-12) */
  app.post(`${P}/books/:code/lyrics:import`, async (c) => {
    h.admin(c, 'manager'); const book = c.req.param('code'); const form = await c.req.parseBody({ all: true });
    const files = [form.files].flat().filter((f) => f && typeof f.text === 'function'); if (!files.length) throw E.validation('TXT 파일을 올려 주세요', 'files');
    const scores = await db.query('select code, title from score where book_code=$1', [book]); const out = [];
    for (const f of files) for (const s of parseLyricsTxt(await f.text())) {
      const hit = scores.find((x) => titleKey(x.title) === titleKey(s.title));
      out.push({ title: s.title, credit: s.credit, slides: s.slides.length, matchCode: hit?.code ?? null, text: s.slides.map((sl) => sl.join('\n')).join('\n\n') });
    }
    return h.ok(c, out);
  });
  app.post(`${P}/books/:code/lyrics:apply`, async (c) => {
    const a = h.admin(c, 'manager'); const book = c.req.param('code'); const { items = [] } = await h.body(c);
    const codes = (await db.query('select code from score where book_code=$1', [book])).map((s) => s.code); let applied = 0;
    await db.tx(async (q) => {
      for (const it of items) {
        if (!codes.includes(it.code) || !String(it.text || '').trim()) continue;
        const slides = String(it.text).split(/\n\s*\n/).filter((x) => x.trim()).length;
        await q.query('insert into score_lyrics(score_code,text,slides,updated_by) values($1,$2,$3,$4) on conflict (score_code) do update set text=excluded.text, slides=excluded.slides, updated_by=excluded.updated_by, at=now()', [it.code, String(it.text).trim(), slides, a.aid]); applied += 1;
      }
      await h.audit(q, a, `book:${book}`, 'lyrics', null, { applied });
    });
    return h.ok(c, { applied });
  });
  app.get(`${P}/payees/template.csv`, (c) => {
    h.admin(c, 'owner');
    return c.body(Buffer.from('﻿이름,이메일,생년월일(6자리),메모\r\n홍길동,gildong@example.com,800101,52집 편곡 계약\r\n', 'utf8'), 200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': "attachment; filename*=UTF-8''" + encodeURIComponent('권리자_명단_양식.csv') });
  });
}
