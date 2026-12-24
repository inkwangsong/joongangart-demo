// 나머지 API — 화면 관리 · 관심 악보 · 미리보기 · 환불 요청 · 대시보드 · 매출 정산 · 다운로드 이력 · 회원 · 설정 · 올리기 · 곡집 가사
import { randomBytes } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { E, pack, maskName, maskEmail, kstMonthRange, kstDate } from './core.mjs';
import { STATEMENT_MAIL, unknownVars, monthKo } from '../../lib/statement.mjs';
import { parseLyricsTxt, titleKey } from '../../lib/lyrics.mjs';

const run = promisify(execFile);
const P = '/api/admin/v1';
const SITE_KEYS = ['home', 'menu', 'banners', 'collections', 'guide', 'policies'];   // guide · policies = 이용안내 · 약관 화면 (D-13 · D-14, 12/23)
export const SETTING_DEFAULTS = {
  company: { name: '중앙아트 J&A MUSIC', tel: '', mail: '', ceo: '', bizNo: '', mailOrderNo: '', addr: '', privacyOfficer: '(지정 예정)', bank: [] },
  watermark: { format: '{구매자명} {부수}부 구매', pos: 'top-center' }, share: { siteName: '중앙아트 디지털 악보', scoreDesc: 'book-arr', image: null }, preview: { watermark: true, pages: [1] }, alerts: { downloadWatchMail: true },   // 12/23 — 화면에만 있던 설정
  mergeLimit: 20, wishMax: 200,
  pdfPasswordRule: 'random6',                                        // DL-05 — 주문마다 무작위 6자리 (12/19 확정. 전: orderNoLast6)
  royaltyRates: { '작곡': 8, '작사': 2, '작사 · 작곡': 10, '편곡': 5, '원곡': 3 },   // 역할 요율 기본값 (S-04)
  downloadWatch: { maxDownloads: 5, places: 3 },                      // D-12 판정: 다운로드 > maxDownloads, 접속 곳 ≥ places. 둘 다 주의 · 하나 관찰 (12/19 확정: 부수와 무관한 고정 기준 — 전: 다운로드 > 구입 부수 × 2)
  best: { range: '최근 3개월', n: 5 },
  statementMail: STATEMENT_MAIL,                                     // 명세서 메일 제목 · 본문 (S-15)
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
  app.get('/api/v1/pages/:key', async (c) => { if (!['guide', 'policies'].includes(c.req.param('key'))) throw E.notFound('없는 안내입니다'); return h.ok(c, await published(c.req.param('key'))); });   // 이용안내 · 약관 — 게시한 판만 (12/23)
  /* 컬렉션 — 공개 기간(한국 날짜, 시작일 · 종료일 포함) 안의 것만. 임시 저장(hold)은 게시해도 보이지 않습니다 (A-06, 12/24) */
  const liveCollections = async () => { const today = new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10); return ((await published('collections')) || []).filter((x) => !x.hold && !(x.open && x.open > today) && !(x.close && x.close < today)); };
  app.get('/api/v1/collections', async (c) => h.ok(c, (await liveCollections()).map(({ notes, body, ...x }) => ({ ...x, n: (x.codes || []).length }))));
  app.get('/api/v1/collections/:id', async (c) => {
    const col = (await liveCollections()).find((x) => x.id === c.req.param('id')); if (!col) throw E.notFound('볼 수 없는 컬렉션입니다');
    const scores = await db.query("select code, title, arr, price, min_copies \"minCopies\" from score where code = any($1) and status='on_sale'", [col.codes || []]);
    return h.ok(c, { ...col, flow: !!col.flow, scores: (col.codes || []).map((code) => scores.find((s) => s.code === code)).filter(Boolean)
      .map((s) => ({ ...s, when: col.notes?.[s.code]?.when || null, why: col.notes?.[s.code]?.why || null })), notes: undefined });   // 곡마다 부르는 때 · 고른 이유 (12/24)
  });
  app.get('/api/v1/books/:code', async (c) => {
    const [b] = await db.query("select * from book where code=$1 and visible and status='on_sale'", [c.req.param('code')]); if (!b) throw E.notFound('없는 곡집입니다');
    const scores = await db.query("select code, title, arr, voice, acc, level, price, min_copies \"minCopies\", audio_key is not null as \"hasAudio\" from score where book_code=$1 and status='on_sale' order by book_sort nulls last, code", [b.code]);
    return h.ok(c, { code: b.code, name: b.name, cover: b.cover, intro: b.intro, shopUrl: b.shop_url, leadCode: scores.some((s) => s.code === b.lead_code) ? b.lead_code : scores[0]?.code || null, practiceFolder: b.practice_folder, scores });
  });
  /** 미리보기 — 공개 면의 그림 주소(10분). 나머지 면은 내려주지 않습니다 */
  app.get('/api/v1/scores/:code/preview', async (c) => {
    const [s] = await db.query("select code, file_version, pages, open_pages from score where code=$1 and status <> 'draft'", [c.req.param('code')]); if (!s) throw E.notFound('없는 악보입니다');
    const pages = s.open_pages.filter((n) => n >= 1 && n <= (s.pages || 0)); const urls = [];
    for (const n of pages) {
      const key = `previews/${s.code}/v${s.file_version}-p${n}.png`;
      // 그림은 파일을 올릴 때 미리 만들어 둡니다. 없으면 이 면은 건너뜁니다 — 누가 불러도 서버가 그림을 새로 그리지 않게 (12/19 검토 반영 · DoS 방지. 전: 없으면 그 자리에서 pdftoppm)
      try { await storage.get(key); } catch { continue; }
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
    const [dupReq] = await db.query("select id from refund_request where order_no=$1 and status='requested' and item_ids && $2::int[]", [o.order_no, b.itemIds]);   // 같은 곡을 두 번 요청하지 않게 (12/19)
    if (dupReq) throw E.conflict('REFUND_REQUEST_EXISTS', '이미 환불을 요청한 곡입니다 — 처리 결과를 기다려 주세요');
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
      // 법정 보존(5년) 주문에는 그때 구매자 이름 · 이메일을 남겨 둡니다 — 예전 주문에 아직 없으면 지금 채웁니다 (12/19)
      await q.query('update orders set buyer_name=coalesce(buyer_name,$2), buyer_email=coalesce(buyer_email,$3) where member_id=$1', [m.id, m.name, m.email]);
      for (const t of ['wishlist', 'cart_item', 'consent_log']) await q.query(`delete from ${t} where member_id=$1`, [m.id]);
      await q.query("update member set name='(연동 해제)', email='', phone=null, consent_at=null, share_to_payee=false, cafe24_id=$2 where id=$1", [m.id, `unlinked:${m.id}:${Date.now()}`]);
    });
    await h.revokeAll(db, 'member', m.id); await h.logout(c, 'member'); return c.body(null, 204);   // 다른 기기에 남은 로그인도 모두 끊습니다
  });

  /** 메일 반송 통지 — 보낸 것으로 적힌 명세서를 실패로 바꿉니다 (S-11) */
  app.post('/api/hooks/mail/events', async (c) => {
    const b = await h.body(c); if (!adapters.mail.verifyEvent?.(b, c.req.header('x-mail-signature')) && !cfg.dev) throw E.validation('서명이 맞지 않습니다');
    if (['bounce', 'reject', 'complaint'].includes(b.event)) await db.query("update statement_send set status='failed', error=$2, bounced_at=now(), updated_at=now() where provider_msg_id=$1", [String(b.messageId || ''), b.reason || '메일이 반송되었습니다']);
    return c.body(null, 204);
  });

  // ══ 관리자 ══
  /** 화면 관리 — 작성 중인 판을 저장하고, 게시해야 고객에게 보입니다. 지난 판으로 되돌릴 수 있습니다 */
  const siteKey = (c) => { const k = c.req.param('key'); if (!SITE_KEYS.includes(k)) throw E.notFound('없는 화면 설정입니다'); return k; };
  const siteOut = async (k) => { const [d] = await db.query('select * from site_doc where key=$1', [k]); return { key: k, draft: d?.draft ?? null, published: d?.published ?? null, version: d?.version ?? 0, publishedAt: d?.published_at ?? null, dirty: !!d && JSON.stringify(d.draft) !== JSON.stringify(d.published) }; };
  app.get(`${P}/site/:key`, async (c) => { await h.admin(c); return h.ok(c, await siteOut(siteKey(c))); });
  app.put(`${P}/site/:key`, async (c) => {
    const a = await h.admin(c, 'manager'); const k = siteKey(c); const { draft } = await h.body(c); if (draft == null) throw E.validation('내용이 없습니다', 'draft');
    if (k === 'collections') for (const x of Array.isArray(draft) ? draft : []) {   // D-10 — 12곡까지 · 부르는 때 20자 · 고른 이유 120자
      if ((x.codes || []).length > 12) throw E.validation('한 컬렉션에는 12곡까지 담을 수 있습니다', 'codes');
      for (const nt of Object.values(x.notes || {})) { if ((nt?.when || '').length > 20) throw E.validation('부르는 때는 20자까지입니다', 'notes'); if ((nt?.why || '').length > 120) throw E.validation('고른 이유는 120자까지입니다', 'notes'); }
    }
    await db.query('insert into site_doc(key,draft) values($1,$2) on conflict (key) do update set draft=excluded.draft', [k, JSON.stringify(draft)]);
    await h.audit(db, a, `site:${k}`, 'save'); return h.ok(c, await siteOut(k));
  });
  app.post(`${P}/site/:key/publish`, async (c) => {
    const a = await h.admin(c, 'manager'); const k = siteKey(c); const cur = await siteOut(k); if (cur.draft == null) throw E.validation('저장한 내용이 없습니다');
    await db.tx(async (q) => {
      await q.query('update site_doc set published=draft, version=version+1, published_at=now(), published_by=$2 where key=$1', [k, a.aid]);
      await q.query('insert into site_doc_version(key,version,doc,by_admin) values($1,$2,$3,$4)', [k, cur.version + 1, JSON.stringify(cur.draft), a.aid]);
      await h.audit(q, a, `site:${k}`, 'publish', null, { version: cur.version + 1 });
    });
    return h.ok(c, await siteOut(k));
  });
  app.post(`${P}/site/:key/revert`, async (c) => {
    const a = await h.admin(c, 'manager'); const k = siteKey(c); const { version } = await h.body(c);
    const [v] = await db.query('select doc from site_doc_version where key=$1 and version=$2', [k, Number(version) || 0]); if (!v) throw E.notFound('없는 판입니다');
    await db.query('update site_doc set draft=$2 where key=$1', [k, JSON.stringify(v.doc)]); await h.audit(db, a, `site:${k}`, 'revert', null, { version });
    return h.ok(c, await siteOut(k));   // 되돌린 내용은 작성 중인 판에 들어갑니다 — 다시 게시해야 보입니다
  });

  /* 기간은 달력 기준 · 한국 시각(12/22). 이번 달 = 1일 0시부터 지금까지, 견주는 값 = 지난달 1일부터 같은 만큼 지난 때까지.
     기록: 전에는 최근 1 · 7 · 30 · 365일이라, 화면의 「12월 1일 ~ 22일」과 숫자의 범위가 달랐음 */
  const range = (period) => {
    const u = { today: 'day', week: 'week', month: 'month', year: 'year' }[period] || 'month'; const kst = "now() at time zone 'Asia/Seoul'";
    const from = `(date_trunc('${u}', ${kst}) at time zone 'Asia/Seoul')`; const prev = `((date_trunc('${u}', ${kst}) - interval '1 ${u}') at time zone 'Asia/Seoul')`;
    return { from, prev, prevTo: `least(${prev} + (now() - ${from}), ${from})` };   // 3월 31일의 지난달 비교가 이번 달로 넘어오지 않게
  };
  app.get(`${P}/dashboard`, async (c) => {
    await h.admin(c); const r = range(c.req.query('period'));
    const sum = async (from, to) => (await db.query(`select coalesce(sum(amount),0)::int sales, count(*)::int orders from orders where paid_at >= ${from} and paid_at < ${to}`))[0];
    const cur = await sum(r.from, 'now()'); const prev = await sum(r.prev, r.prevTo);
    const [dl] = await db.query(`select count(*)::int n from issue where at >= ${r.from}`);
    const top = await db.query(`select i.score_code code, max(i.title_at_order) title, sum(i.copies)::int copies, sum(i.amount)::int amount from order_item i join orders o on o.order_no=i.order_no
      where o.paid_at >= ${r.from} and i.status='active' group by i.score_code order by copies desc limit 5`);
    /* 할 일은 GET /todo로 옮겼습니다(12/19). 전: dashboard 응답의 todo { refundRequests · payeesNeedContact · drafts } */
    /* 12/22 — 새 관리자 홈이 쓰는 값: 최근 여섯 달(매출 없는 달은 0) · 최근 30일 분류별 · 판매 중인 곡 수 · 지난 기간 다운로드 */
    const [dlPrev] = await db.query(`select count(*)::int n from issue where at >= ${r.prev} and at < ${r.prevTo}`);
    const months = await db.query(`select to_char(g, 'YYYY-MM') as month, coalesce(sum(o.amount), 0)::int sales
      from generate_series(date_trunc('month', now() at time zone 'Asia/Seoul') - interval '5 months', date_trunc('month', now() at time zone 'Asia/Seoul'), interval '1 month') g
      left join orders o on o.paid_at >= (g at time zone 'Asia/Seoul') and o.paid_at < ((g + interval '1 month') at time zone 'Asia/Seoul') group by g order by g`);
    const byCat = await db.query(`select coalesce(s.cat, '기타') cat, sum(i.amount)::int sales from order_item i join orders o on o.order_no=i.order_no join score s on s.code=i.score_code
      where o.paid_at >= now() - interval '30 days' and i.status='active' group by 1 order by 2 desc`);
    const [on] = await db.query("select count(*)::int n from score where status='on_sale'");
    return h.ok(c, { period: c.req.query('period') || 'month', sales: cur.sales, orders: cur.orders, downloads: dl.n, prev: { sales: prev.sales, orders: prev.orders, downloads: dlPrev.n }, top, months, byCat, onSale: on.n });
  });
  /** 매출 정산 (S-01~03) — 결제한 달에 더하고 환불한 달에 뺍니다. PG 입금 내역과 맞춰 보는 대사는 배치의 일입니다 */
  app.get(`${P}/settle`, async (c) => {
    await h.admin(c, 'owner'); const month = c.req.query('month') || ''; if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw E.validation('정산 월은 2026-10 형식입니다', 'month');
    const rg = kstMonthRange(month);   // 인덱스를 타는 범위 조건 (12/19 — 전: to_char(...)=월)
    const [paid] = await db.query('select coalesce(sum(amount),0)::int amount, count(*)::int n from orders where paid_at >= $1 and paid_at < $2', rg);
    const [ref] = await db.query("select coalesce(sum(amount),0)::int amount, count(*)::int n from refund where status='done' and at >= $1 and at < $2", rg);
    const days = await db.query("select to_char(paid_at at time zone 'Asia/Seoul','YYYY-MM-DD') d, sum(amount)::int amount, count(*)::int orders from orders where paid_at >= $1 and paid_at < $2 group by 1 order by 1", rg);
    return h.ok(c, { month, paid: paid.amount, paidOrders: paid.n, refunded: ref.amount, refunds: ref.n, net: paid.amount - ref.amount, days: days.map((r) => ({ day: r.d, amount: r.amount, orders: r.orders })) });
  });
  app.get(`${P}/orders/:orderNo`, async (c) => {
    const ad = await h.admin(c); const [o] = await db.query('select o.*, coalesce(o.buyer_name, m.name) as name, coalesce(o.buyer_email, m.email) as email from orders o join member m on m.id=o.member_id where o.order_no=$1', [c.req.param('orderNo')]); if (!o) throw E.notFound('없는 주문입니다');
    const items = await db.query('select id, score_code code, title_at_order "titleAtOrder", unit_price "unitPrice", copies, amount, status from order_item where order_no=$1 order by id', [o.order_no]);
    const issues = await db.query('select x.id, x.order_item_id "itemId", x.kind, x.round, x.file_version "fileVersion", x.at, (select count(*)::int from download_log d where d.issue_id=x.id) downloads from issue x where x.order_item_id = any($1) order by x.id', [items.map((i) => i.id)]);
    const refunds = await db.query('select amount, kind, reason, status, at from refund where order_no=$1 order by id', [o.order_no]);
    const requests = await db.query('select id, item_ids "itemIds", reason, status, at from refund_request where order_no=$1 order by id', [o.order_no]);
    return h.ok(c, { orderNo: o.order_no, status: o.status, amount: o.amount, paidAt: o.paid_at, buyer: maskName(o.name), email: maskEmail(o.email), memberId: o.member_id,
      pdfPassword: ad.role === 'viewer' ? null : (o.pdf_pw || String(o.order_no).replace(/\D/g, '').slice(-6)),   // 전화 문의 때 운영이 바로 알려 줄 수 있게 — 조회만은 안 보임 (12/19)
      items, issues, refunds, refundRequests: requests });
  });
  /** 다운로드 이력 (DL-04 · D-12) — 판정은 저장하지 않고 그때그때 기본 설정 기준으로 셉니다.
      주의 = 다운로드 > 구입 부수 × 배수 이고 접속 곳 ≥ 기준, 관찰 = 둘 중 하나. 접속 곳은 서로 다른 접속 주소(IP) 수로 셉니다 */
  const verdictOf = (r, w) => { const over = r.downloads > (w.maxDownloads ?? 5); const many = r.ips >= w.places; return over && many ? 'high' : over || many ? 'watch' : null; };
  const LV = { watch: 1, high: 2 };
  /** 다운로드 이력 줄 — 잘라 읽지 않습니다(12/19 — 전: 최근 300 · 1000건만 봐서 오래된 주의 건이 빠짐). itemId · since로 좁힙니다 */
  const dlRows = ({ itemId, since } = {}) => db.query(`select i.id "itemId", o.order_no "orderNo", i.score_code "code", i.title_at_order title, i.copies, m.name,
        (select count(*)::int from download_log d join issue y on y.id=d.issue_id where y.order_item_id=i.id) downloads,
        (select count(distinct d.ip)::int from download_log d join issue y on y.id=d.issue_id where y.order_item_id=i.id and d.ip is not null) ips,
        max(x.at) "lastAt", a.flag "ackFlag", a.at "ackAt", (select name from admin_user u where u.id=a.admin_id) "ackBy"
      from order_item i join orders o on o.order_no=i.order_no join member m on m.id=o.member_id join issue x on x.order_item_id=i.id
      left join download_ack a on a.order_item_id=i.id
      where ($1::int is null or i.id = $1) and ($2::timestamptz is null or x.at >= $2)
      group by i.id, o.order_no, m.name, a.flag, a.at, a.admin_id order by max(x.at) desc`, [itemId ?? null, since ?? null]);
  const withVerdict = (rows, w) => rows.map((r) => {
    const f = verdictOf(r, w); const acked = !!r.ackFlag && (LV[f] || 0) <= LV[r.ackFlag];      // 확인한 뒤 판정이 더 높아지면 확인이 풀립니다
    return { itemId: r.itemId, orderNo: r.orderNo, code: r.code, title: r.title, copies: r.copies, downloads: r.downloads, ips: r.ips, lastAt: r.lastAt,
      buyer: maskName(r.name), verdict: f === 'high' ? '주의' : f === 'watch' ? '관찰' : '정상', flag: f,
      ack: acked ? { by: r.ackBy, at: r.ackAt } : null, needsCheck: !!f && !acked };   // 내보내는 값은 항상 가려서 (M-08)
  });
  app.get(`${P}/downloads`, async (c) => {
    await h.admin(c); const w = (await getSettings()).downloadWatch;
    const all = withVerdict(await dlRows(), w);
    return h.ok(c, c.req.query('tab') === 'check' ? all.filter((x) => x.needsCheck).sort((a, b) => (LV[b.flag] - LV[a.flag])) : all);
  });
  /** 확인함 (D-12) — 확인한 사람 · 시각 · 그때 판정을 남깁니다. 「확인 필요」와 할 일 T-04에서 빠집니다 */
  app.post(`${P}/downloads/:itemId{[0-9]+:ack}`, async (c) => {
    const a = await h.admin(c, 'manager'); const itemId = parseInt(c.req.param('itemId'), 10); const w = (await getSettings()).downloadWatch;
    const row = withVerdict(await dlRows({ itemId }), w).find((x) => x.itemId === itemId);
    if (!row) throw E.notFound('다운로드 기록이 없는 주문 항목입니다');
    if (!row.flag) throw E.rule('VALIDATION', '정상 판정은 확인할 것이 없습니다');
    await db.query('insert into download_ack(order_item_id,flag,admin_id) values($1,$2,$3) on conflict (order_item_id) do update set flag=excluded.flag, admin_id=excluded.admin_id, at=now()', [itemId, row.flag, a.aid]);
    await h.audit(db, a, `download:${itemId}`, 'ack', null, { flag: row.flag });
    return h.ok(c, { itemId, flag: row.flag });
  });
  app.post(`${P}/downloads/:itemId{[0-9]+:unack}`, async (c) => {
    const a = await h.admin(c, 'manager'); const itemId = parseInt(c.req.param('itemId'), 10);
    await db.query('delete from download_ack where order_item_id=$1', [itemId]); await h.audit(db, a, `download:${itemId}`, 'unack');
    return h.ok(c, { itemId });
  });
  /** 고객 환불 요청 거절 — 사유를 남기고 고객에게 메일(개발 때 메일 연결). 할 일 T-03에서 빠집니다 */
  app.post(`${P}/refund-requests/:id{[0-9]+:reject}`, async (c) => {
    const a = await h.admin(c, 'owner'); const rid = parseInt(c.req.param('id'), 10); const reason = String((await h.body(c)).reason || '').trim();   // 환불과 같은 권한 (12/19)
    if (reason.length < 2) throw E.validation('거절 사유를 적어 주세요', 'reason');
    const [r] = await db.query("update refund_request set status='rejected' where id=$1 and status='requested' returning id, order_no", [rid]);
    if (!r) throw E.notFound('처리할 환불 요청이 없습니다');
    await h.audit(db, a, `refund_request:${rid}`, 'reject', null, { reason });
    return h.ok(c, { id: rid, status: 'rejected' });
  });

  /** 할 일 (D-07 할 일 규칙 T-01~T-07) — 저장하지 않고 그때그때 셉니다. 0건인 종류는 빠집니다.
      권한: viewer는 할 일 목록이 없고 긴급(urgent)만 받습니다. canAct = 처리할 수 있는 권한인지 */
  const TODO = {
    'T-01': { short: '카페24 연결', urgent: true, see: ['owner', 'manager'], act: ['owner'], go: { screen: 'D-16', path: '/admin/settings', tab: 'link' } },
    'T-02': { short: '결제 확인 지연', urgent: true, see: ['owner', 'manager'], act: ['owner', 'manager'], go: { screen: 'D-02', path: '/admin/orders', filter: { status: 'checking' } } },
    'T-03': { short: '환불 요청', see: ['owner', 'manager'], act: ['owner'],   // 환불 · 거절은 전체 권한만 — 환불 API와 맞춤 (12/19 UX 검토. 전: manager도 처리 가능으로 표시)
      go: { screen: 'D-02', path: '/admin/orders', filter: { refundRequest: 'requested' } } },
    'T-04': { short: '주의 주문', see: ['owner', 'manager'], act: ['owner', 'manager'], go: { screen: 'D-12', path: '/admin/downloads', tab: 'check' } },
    'T-05': { short: '연락처 없는 권리자', see: ['owner'], act: ['owner'], go: { screen: 'D-17', path: '/admin/royalty', tab: 'payees', filter: { contact: 'missing' } } },
    'T-06': { short: '오래 멈춘 작성 중 악보', see: ['owner', 'manager'], act: ['owner', 'manager'], go: { screen: 'D-08', path: '/admin/scores', filter: { status: 'draft' } } },
    'T-07': { short: '발급 실패', see: ['owner', 'manager'], act: ['owner', 'manager'], go: { screen: 'D-01', path: '/admin/scores', filter: { issueFail: true } } },
    'T-08': { short: '저작권료 확정', see: ['owner'], act: ['owner'], go: { screen: 'D-17', path: '/admin/royalty', tab: 'month' } },
    'T-09': { short: '명세서 보내기', see: ['owner'], act: ['owner'], go: { screen: 'D-17', path: '/admin/royalty', tab: 'month', filter: { send: 'waiting' } } },
  };
  async function todoItems() {
    const out = []; const add = (id, n, title, desc, extra = {}) => { if (n > 0) out.push({ id, ...TODO[id], count: n, title, desc, level: TODO[id].urgent ? 'urgent' : extra.warn ? 'warn' : 'normal', oldestAt: extra.oldestAt || null }); };
    const st = (await getSettings()).cafe24Token || null;                                // { refreshExpiresAt, failCount, lastTryAt } — 갱신 작업이 남깁니다
    if (st && (st.failCount > 0 || (st.refreshExpiresAt && new Date(st.refreshExpiresAt) - Date.now() <= 3 * 864e5))) {
      const fail = st.failCount > 0;
      add('T-01', 1, fail ? '카페24 연결이 끊겼습니다 — 고객이 로그인할 수 없습니다' : '카페24 연결이 3일 안에 끊깁니다 — 다시 연결해 주세요',
        fail ? `자동 갱신이 ${st.failCount}번 연속 실패했습니다` : '자동 갱신이 돌지 않았습니다', { oldestAt: st.lastTryAt || null });
    }
    const [chk] = await db.query("select count(*)::int n, min(checking_at) o from orders where status='checking' and checking_at < now() - interval '30 minutes'");
    add('T-02', chk.n, `결제 확인 중인 주문 ${chk.n}건`, 'PG 승인 결과를 30분 넘게 받지 못했습니다', { oldestAt: chk.o });
    const [rq] = await db.query("select count(*)::int n, min(at) o, (min(at) < now() - interval '3 days') late from refund_request where status='requested'");
    add('T-03', rq.n, `환불 요청 ${rq.n}건`, rq.n ? `가장 오래된 요청 ${Math.floor((Date.now() - new Date(rq.o)) / 864e5)}일째` : '', { warn: rq.late, oldestAt: rq.o });
    const w = (await getSettings()).downloadWatch;
    const hi = withVerdict(await dlRows({ since: new Date(Date.now() - 7 * 864e5).toISOString() }), w).filter((x) => x.flag === 'high' && !x.ack && new Date(x.lastAt) > Date.now() - 7 * 864e5);
    add('T-04', hi.length, `주의 주문 ${hi.length}건`, '구입 부수보다 다운로드가 많고 여러 곳에서 접속했습니다', { oldestAt: hi.length ? hi.map((x) => x.lastAt).sort()[0] : null });
    const [py] = await db.query(`select count(distinct p.id)::int n from royalty_payee l join payee f on f.id=l.payee_id join payee p on p.id=coalesce(f.merged_into, f.id) join royalty_month m on m.month=l.month
      where m.status='confirmed' and p.status='active' and l.net_pay > 0 and (p.email is null or (p.birth_enc is null and p.kind='person'))
        and not exists (select 1 from statement_send s where s.month=l.month and s.payee_id=l.payee_id and s.status='sent')`);
    add('T-05', py.n, `연락처 없는 권리자 ${py.n}명`, '저작권료 명세서를 메일로 보낼 수 없습니다 — 이메일 또는 명세서 암호(생년월일)가 없습니다');
    // T-08 · T-09 (12/23) — 매달 할 정산 일을 잊지 않게. 연락처가 없는 분은 T-05가 따로 알리므로 T-09에서 뺍니다
    const cur = (cfg.today ? cfg.today() : kstDate()).slice(0, 7);
    const [cm] = await db.query(`select count(distinct m)::int n, min(m) m from (select to_char(o.paid_at at time zone 'Asia/Seoul','YYYY-MM') m from order_item i join orders o on o.order_no=i.order_no where i.settled_month is null and o.paid_at < $1) t
      where m > coalesce((select max(month) from royalty_month where status='confirmed'), '')`, [`${cur}-01T00:00:00+09:00`]);
    add('T-08', cm.n, `${cm.m ? monthKo(cm.m) : ''} 저작권료를 확정할 수 있습니다`, cm.n > 1 ? `모두 ${cm.n}달이 밀려 있습니다 — 앞 달부터 확정해 주세요` : '그달 판매가 모두 끝났습니다. 확정하면 명세서가 발행됩니다', { warn: cm.n > 1 });
    const [ns] = await db.query(`select count(*)::int n, count(*) filter (where s.status='failed')::int bad, min(l.month) m from royalty_payee l join payee f on f.id=l.payee_id join payee p on p.id=coalesce(f.merged_into, f.id)
      left join lateral (select status from statement_send s where s.month=l.month and s.payee_id=l.payee_id order by id desc limit 1) s on true
      where l.net_pay > 0 and p.status='active' and p.email is not null and (p.birth_enc is not null or p.kind='company') and coalesce(s.status,'none') in ('none','failed')`);
    add('T-09', ns.n, `아직 보내지 못한 명세서 ${ns.n}통`, ns.bad ? `${ns.bad}통은 보내다 실패했습니다 — 주소를 확인해 주세요` : '확정한 명세서를 메일로 보내 주세요', { warn: ns.bad > 0 });
    const [dr] = await db.query("select count(*)::int n, min(updated_at) o from score where status='draft' and updated_at < now() - interval '7 days'");
    add('T-06', dr.n, `7일 넘게 저장만 된 악보 ${dr.n}곡`, '판매 시작 · 숨김 · 삭제 중 하나를 정해 주세요', { oldestAt: dr.o });
    const [fl] = await db.query('select count(distinct score_code)::int n, min(at) o from issue_fail where resolved_at is null');
    add('T-07', fl.n, `발급에 실패한 악보 ${fl.n}곡`, '고객이 받으려 했지만 워터마크 PDF를 만들지 못했습니다', { oldestAt: fl.o });
    return out.sort((x, y) => ({ urgent: 0, warn: 1, normal: 2 }[x.level] - { urgent: 0, warn: 1, normal: 2 }[y.level]) || String(x.oldestAt || '').localeCompare(String(y.oldestAt || '')));
  }
  app.get(`${P}/todo`, async (c) => {
    const a = await h.admin(c); const all = await todoItems();
    const pub = (t) => ({ id: t.id, level: t.level, count: t.count, title: t.title, desc: t.desc, oldestAt: t.oldestAt, go: t.go, canAct: t.act.includes(a.role) });
    const items = all.filter((t) => t.see.includes(a.role)).map(pub);
    return h.ok(c, { items, urgent: all.filter((t) => t.urgent).map(pub), badge: items.length, checkedAt: new Date().toISOString(), refreshSec: 300 });
  });
  /** 소식 (N-01~N-03) — 30일 보관, 사람마다 읽음 */
  app.get(`${P}/news`, async (c) => {
    const a = await h.admin(c);
    const rows = await db.query(`select n.id, n.kind, n.title, n.body, n.go, n.at, (r.news_id is not null) "read" from admin_news n
      left join admin_news_read r on r.news_id=n.id and r.admin_id=$1 where n.at > now() - interval '30 days' order by n.at desc`, [a.aid]);
    return h.ok(c, { items: rows, unread: rows.filter((r) => !r.read).length });
  });
  app.post(`${P}/news/read`, async (c) => {
    const a = await h.admin(c); const b = await h.body(c);
    const ids = b.all ? (await db.query("select id from admin_news where at > now() - interval '30 days'")).map((r) => r.id) : (Array.isArray(b.ids) ? b.ids.map(Number).filter(Boolean) : []);
    if (!ids.length) throw E.validation('읽음으로 할 소식을 골라 주세요', 'ids');
    for (const id of ids) await db.query('insert into admin_news_read(admin_id,news_id) values($1,$2) on conflict do nothing', [a.aid, id]);
    return h.ok(c, { read: ids.length });
  });
  app.get(`${P}/members`, async (c) => {
    await h.admin(c, 'manager');
    // 찾기 (12/19 UX 검토) — q: 이메일 · 이름은 정확히 같을 때, 숫자 4자리는 휴대폰 뒤 4자리. 결과도 가려서 내려줍니다
    const q = String(c.req.query('q') || '').trim(); const { size, offset } = h.page(c);
    const w = q ? (/^\d{4}$/.test(q) ? 'where m.phone like $1' : 'where lower(m.email)=lower($1) or m.name=$1') : ''; const p = q ? [/^\d{4}$/.test(q) ? `%${q}` : q] : [];
    const rows = await db.query(`select m.id, m.name, m.email, m.consent_at "consentAt", m.created_at "linkedAt", (select count(*)::int from orders o where o.member_id=m.id and o.paid_at is not null) orders, (select coalesce(sum(amount),0)::int from orders o where o.member_id=m.id and o.paid_at is not null) amount from member m ${w} order by m.id desc limit ${size} offset ${offset}`, p);
    return h.ok(c, rows.map((m) => ({ ...m, name: maskName(m.name), email: m.email ? maskEmail(m.email) : '' })));
  });
  app.post(`${P}/members/:id{[0-9]+:reveal}`, async (c) => {     // 사유를 남기고 펼칩니다 — 누가 언제 왜 봤는지 기록 (M-08)
    const a = await h.admin(c, 'manager'); const mid = parseInt(c.req.param('id'), 10); const reason = String((await h.body(c)).reason || '').trim();
    if (reason.length < 2) throw E.validation('사유를 적어 주세요', 'reason');
    const [{ n }] = await db.query("select count(*)::int n from pii_view_log where admin_id=$1 and at > now() - interval '1 hour'", [a.aid]);   // 한꺼번에 많이 펼치지 못하게 (12/19)
    if (n >= cfg.revealPerHour) throw E.rule('REVEAL_LIMIT', `개인정보 펼치기는 1시간에 ${cfg.revealPerHour}번까지입니다`);
    const [m] = await db.query('select name, email, phone from member where id=$1', [mid]); if (!m) throw E.notFound('없는 회원입니다');
    await db.query('insert into pii_view_log(admin_id,member_id,reason) values($1,$2,$3)', [a.aid, mid, reason]);
    return h.ok(c, m);
  });
  /** 설정 — 정해 둔 키(SETTING_DEFAULTS)만 내려줍니다. 연동 토큰(cafe24Token 등)은 settings에 있어도 절대 내려주지 않습니다. 조회만 권한은 볼 수 없음 (12/19 검토 반영) */
  const publicSettings = async () => { const all = await getSettings(); return Object.fromEntries(Object.keys(SETTING_DEFAULTS).map((k) => [k, all[k]])); };
  app.get(`${P}/settings`, async (c) => { await h.admin(c, 'manager'); return h.ok(c, await publicSettings()); });
  app.patch(`${P}/settings`, async (c) => {
    const a = await h.admin(c, 'owner'); const b = await h.body(c); const before = await getSettings();
    if (b.statementMail) {
      const { subject, body } = b.statementMail; if (!String(subject || '').trim() || !String(body || '').trim()) throw E.validation('메일 제목과 본문을 적어 주세요', 'statementMail');
      const bad = unknownVars(subject + body); if (bad.length) throw E.validation(`{${bad[0]}} 자리는 없습니다 — 쓸 수 있는 자리: {이름} {정산월} {지급액} {명세서번호} {안내}`, 'statementMail');
      if (!body.includes('{안내}')) throw E.validation('본문에 {안내}를 넣어 주세요 — 첨부 파일 여는 법과 이월 설명이 들어갑니다', 'statementMail');
    }
    for (const k of Object.keys(b)) { if (!(k in SETTING_DEFAULTS)) throw E.validation('없는 설정입니다', k); await db.query('insert into settings(key,value) values($1,$2) on conflict (key) do update set value=excluded.value', [k, JSON.stringify(b[k])]); }
    await h.audit(db, a, 'settings', 'update', Object.fromEntries(Object.keys(b).map((k) => [k, before[k]])), b);
    return h.ok(c, await publicSettings());
  });
  app.get(`${P}/integrations`, async (c) => {
    await h.admin(c, 'owner');
    return h.ok(c, ['cafe24', 'pg', 'mail', 'storage'].map((name) => ({ name, status: adapters[name]?.real ? 'connected' : 'fake', note: adapters[name]?.real ? '' : '개발용 가짜 — 실서비스 전에 연결해야 합니다', expiresAt: adapters[name]?.expiresAt ?? null })));
  });

  /** 올리기 — 임시 주소를 받아 그 주소로 파일을 올리고, uploadId로 악보에 연결합니다. S3에서는 putUrl이 서명된 S3 주소가 됩니다 */
  app.post(`${P}/uploads`, async (c) => {
    const a = await h.admin(c, 'manager'); const b = await h.body(c); if (Number(b.size) > 20 * 1024 * 1024) throw E.rule('FILE_REJECTED', '20MB를 넘는 파일입니다');
    const uid = id('up'); await db.query('insert into upload(id,storage_key,file_name,size,by_admin) values($1,$2,$3,$4,$5)', [uid, `uploads/${uid}`, b.fileName || null, Number(b.size) || null, a.aid]);
    return h.ok(c, { uploadId: uid, putUrl: `${P}/uploads/${uid}`, expiresAt: new Date(Date.now() + 600e3).toISOString() });
  });
  app.put(`${P}/uploads/:id`, async (c) => {
    await h.admin(c, 'manager'); const [u] = await db.query('select * from upload where id=$1 and not used', [c.req.param('id')]); if (!u) throw E.notFound('없는 올리기입니다');
    const bytes = Buffer.from(await c.req.arrayBuffer()); if (bytes.length > 20 * 1024 * 1024) throw E.rule('FILE_REJECTED', '20MB를 넘는 파일입니다');
    await storage.put(u.storage_key, bytes); return c.body(null, 204);
  });

  /** 곡집 가사 TXT 여러 개 → 곡으로 나눠 수록곡과 맞춘 미리보기. 저장은 apply에서 (P-12) */
  app.post(`${P}/books/:code/lyrics:import`, async (c) => {
    await h.admin(c, 'manager'); const book = c.req.param('code'); const form = await c.req.parseBody({ all: true });
    const files = [form.files].flat().filter((f) => f && typeof f.text === 'function'); if (!files.length) throw E.validation('TXT 파일을 올려 주세요', 'files');
    const scores = await db.query('select code, title from score where book_code=$1', [book]); const out = [];
    for (const f of files) for (const s of parseLyricsTxt(await f.text())) {
      const hit = scores.find((x) => titleKey(x.title) === titleKey(s.title));
      out.push({ title: s.title, credit: s.credit, slides: s.slides.length, matchCode: hit?.code ?? null, text: s.slides.map((sl) => sl.join('\n')).join('\n\n') });
    }
    return h.ok(c, out);
  });
  app.post(`${P}/books/:code/lyrics:apply`, async (c) => {
    const a = await h.admin(c, 'manager'); const book = c.req.param('code'); const { items = [] } = await h.body(c);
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
  app.get(`${P}/payees/template.csv`, async (c) => {
    await h.admin(c, 'owner');
    return c.body(Buffer.from('﻿이름,이메일,생년월일(6자리),메모\r\n홍길동,gildong@example.com,800101,52집 편곡 계약\r\n', 'utf8'), 200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': "attachment; filename*=UTF-8''" + encodeURIComponent('권리자_명단_양식.csv') });
  });
}
