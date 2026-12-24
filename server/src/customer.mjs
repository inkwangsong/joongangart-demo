// 고객 API — /api/v1, 결제 통지 /api/hooks
import { collectionsOf } from './collections.mjs';
import { detailOut } from './catalog.mjs';
import { E, pack, unpack, kstDate, safeEq } from './core.mjs';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { randomBytes, randomInt } from 'node:crypto';
import { watermark, mergeScores, protect } from './pdf.mjs';
import { toLyricsTxt } from '../../lib/lyrics.mjs';

const slidesOf = (text) => String(text || '').replace(/\r\n?/g, '\n').split(/\n\s*\n/).map((b) => b.split('\n').map((l) => l.trim()).filter(Boolean)).filter((b) => b.length);
const creditOf = (arr) => String(arr || '').replace(/^arr\./i, 'Arr. by').trim();
/** 여는 암호 (DL-05) — 주문마다 무작위 6자리(orders.pdf_pw). 12/19 전에 만든 주문은 주문번호 뒤 6자리 그대로 (전 규칙) */
const pwOf = (o) => o.pdf_pw || String(o.order_no).replace(/\D/g, '').slice(-6);
const newPw = () => String(randomInt(0, 1e6)).padStart(6, '0');
const safeName = (s) => String(s).replace(/[\\/:*?"<>|]/g, '_');
/* C안 곡 그림의 음자리표 (12/21) — 관리자가 정하지 않았으면(null) 편성으로: 남성 합창 TTBB · 오케스트라 총보는 낮은음, 나머지 높은음 */
export const clefOf = (s) => s.clef || (s.voice === 'TTBB' || s.voice === '총보' ? 'bass' : 'treble');
const card = (s) => ({ clef: clefOf(s), code: s.code, title: s.title, arr: s.arr, book: s.book_code, cat: s.cat, voice: s.voice, acc: s.acc, season: s.season || [], level: s.level, price: s.price, minCopies: s.min_copies, status: s.status, pages: s.pages, hasLyrics: !!s.has_lyrics });
const SCORE_SQL = 'select s.*, (l.score_code is not null) as has_lyrics from score s left join score_lyrics l on l.score_code = s.code';

/* 고객 검색 규칙 (12/21) — 시안 searchHit과 같은 정규화 */
export const normQ = (v) => String(v || '').toLowerCase().replace(/[\s\-_.·,()]/g, '');
export const searchTerms = (raw) => {
  const t = String(raw || '').trim(); if (!t) return null;
  return { full: normQ(t), words: t.split(/\s+/).map(normQ).filter(Boolean) };
};
const codeable = (t) => !/^[a-z0-9]{1,2}$/.test(t);
const NORM_SQL = (e) => `regexp_replace(lower(coalesce(${e}, '')), '[[:space:]_.·,()-]', '', 'g')`;
const HAY_SQL = `${NORM_SQL(`concat_ws('|', s.title, s.arr, b.name, s.cat, s.voice, array_to_string(s.season, ' '),
  (select string_agg(pp.name, ' ') from score_right rr join payee pp on pp.id = rr.payee_id where rr.score_code = s.code))`)}`;

/* 목록 정렬 (12/22) — popular는 홈 순위와 같은 기준: 최근 3개월에 결제된 부수(환불한 곡 빼고, H-11) */
const SORTS = {
  new: 's.created_at desc, s.code', price: 's.price, s.code', easy: 's.level nulls last, s.code', title: 's.title, s.code',
  popular: `(select coalesce(sum(i.copies), 0) from order_item i join orders o on o.order_no = i.order_no
    where i.score_code = s.code and i.status = 'active' and o.paid_at >= now() - interval '3 months') desc, s.created_at desc, s.code`,
};
const PAY_METHODS = ['card', 'bank', 'kakao', 'naver', 'toss', 'paypal'];

export function customerRoutes(app, { db, cfg, adapters }, h) {
  const { storage, pg, cafe24 } = adapters;

  // ── 인증 (M-02 · M-03) ──
  // 로그인 요청 위조(Login CSRF) 막기 — state에 넣은 일회용 값(nonce)이 이 브라우저의 임시 쿠키와 같아야 합니다 (12/19 검토 반영. 전: 브라우저와 무관한 서명 state)
  const NONCE = 'jm_oauth';
  app.get('/api/v1/auth/cafe24/start', (c) => {
    const nonce = randomBytes(16).toString('base64url');
    setCookie(c, NONCE, nonce, { httpOnly: true, secure: !cfg.dev, sameSite: 'Lax', path: '/api/v1/auth/cafe24', maxAge: 600 });
    return c.redirect(cafe24.authorizeUrl(pack(cfg.sessionSecret, { nonce }, 600)));
  });
  app.get('/api/v1/auth/cafe24/callback', async (c) => {
    const st = unpack(cfg.sessionSecret, c.req.query('state')); const nonce = getCookie(c, NONCE);
    deleteCookie(c, NONCE, { path: '/api/v1/auth/cafe24' });
    if (!st || !nonce || !st.nonce || !safeEq(st.nonce, nonce)) throw E.validation('인증 요청이 만료되었거나 이 브라우저에서 시작한 요청이 아닙니다 — 다시 로그인해 주세요');
    if (!c.req.query('code')) throw E.validation('인증 코드가 없습니다');
    const p = await cafe24.exchange(c.req.query('code')); if (!p) throw E.auth();
    const [m] = await db.query(`insert into member(cafe24_id,name,email) values($1,$2,$3)
      on conflict (cafe24_id) do update set name=excluded.name, email=excluded.email returning *`, [p.cafe24Id, p.name, p.email]);
    await h.login(c, 'member', m.id, 14 * 86400);
    return c.redirect('/sheet.html');   // 동의 전이면 화면이 /me를 보고 동의 화면을 띄웁니다
  });
  app.post('/api/v1/auth/consent', async (c) => {
    const m = await h.member(c, { consent: false }); const b = await h.body(c);
    for (const k of ['terms', 'privacy', 'usage']) if (b[k] !== true) throw E.validation('필수 동의 항목입니다', k);
    await db.tx(async (q) => {
      for (const k of ['terms', 'privacy', 'usage', 'shareToPayee']) await q.query('insert into consent_log(member_id,kind,agreed) values($1,$2,$3)', [m.id, k, b[k] === true]);
      await q.query('update member set consent_at=now(), phone=$2, share_to_payee=$3 where id=$1', [m.id, b.phone || null, b.shareToPayee === true]);
    });
    return h.ok(c, { name: m.name, email: m.email, consented: true });
  });
  app.post('/api/v1/auth/logout', async (c) => { await h.logout(c, 'member'); return c.body(null, 204); });
  app.get('/api/v1/me', async (c) => { const m = await h.member(c, { consent: false }); return h.ok(c, { name: m.name, email: m.email, consentAt: m.consent_at }); });

  // ── 둘러보기 ──
  app.get('/api/v1/scores', async (c) => {
    const { page, size, offset } = h.page(c); const w = ["s.status = 'on_sale'"]; const p = [];
    // 12/22 — 절기 · 반주 · 난이도 · 정렬을 처리합니다. 기록: 명세에는 있었는데 서버는 분류 · 편성만 보고 나머지를 조용히 무시했음(홈 A+ 맞춤 찾기가 이 조건을 씀)
    for (const k of ['cat', 'voice', 'acc']) if (c.req.query(k)) { p.push(c.req.query(k)); w.push(`s.${k} = $${p.length}`); }
    if (c.req.query('season')) { p.push(c.req.query('season')); w.push(`$${p.length} = any(s.season)`); }
    if (c.req.query('level')) { if (!/^[1-3]$/.test(c.req.query('level'))) throw E.validation('난이도는 1 · 2 · 3입니다', 'level'); p.push(Number(c.req.query('level'))); w.push(`s.level = $${p.length}`); }
    const sort = c.req.query('sort') || 'new';
    if (!SORTS[sort]) throw E.validation('정렬은 new · popular · price · easy · title입니다', 'sort');
    // 12/21 — 검색을 시안(src/shop.jsx searchHit)과 같은 규칙으로(외부 검토 반영). 기록: 전에는 곡명 · 편곡자 ilike 한 덩어리
    //   부분일치 · 띄어쓰기/대소문자/하이픈/가운뎃점 무시 · 낱말이 여럿이면 모두 들어간 곡(AND) · 곡명 · 편곡자 · 곡집 · 분류 · 편성 · 절기 · 만든 사람 · 악보번호.
    //   영문 · 숫자만 1~2자(「0」 「JA」)는 악보번호에는 대 보지 않음(모든 곡이 걸리는 것 방지). 순서: 악보번호 그대로 > 악보번호 앞부분 > 곡명 앞부분 > 나머지
    let order = SORTS[sort]; const op = [];   // 순서에만 쓰는 값은 건수 세기 쿼리에 넣지 않음
    const q = searchTerms(c.req.query('q'));
    if (q) {
      const ph = (v) => { p.push(v); return `$${p.length}`; };
      const cond = (t) => `(${HAY_SQL} like ${ph(`%${t}%`)}${codeable(t) ? ` or ${NORM_SQL('s.code')} like ${ph(`%${t}%`)}` : ''})`;
      w.push(q.words.length > 1 ? `(${cond(q.full)} or (${q.words.map(cond).join(' and ')}))` : cond(q.full));
      op.push(q.full); const f = `$${p.length + 1}`; order = `case when lower(s.code) = ${f} then 0 when lower(s.code) like ${f} || '%' then 1 when ${NORM_SQL('s.title')} like ${f} || '%' then 2 else 3 end, ${order}`;
    }
    const [{ n }] = await db.query(`select count(*)::int n from score s left join book b on b.code = s.book_code where ${w.join(' and ')}`, p);
    const rows = await db.query(`${SCORE_SQL} left join book b on b.code = s.book_code where ${w.join(' and ')} order by ${order} limit ${size} offset ${offset}`, [...p, ...op]);
    if (sort !== 'popular') return h.ok(c, rows.map(card), 200, { total: n, page, size });
    // 12/23 — 순위의 「412부 판매」. 정렬과 같은 기준(석 달 · 환불 제외)으로 센 부수. 가장 많이 팔린 곡이 100부가 안 되면 모두 null(오픈 직후 「3부 판매」를 내보이지 않음)
    const sums = await db.query(`select i.score_code as code, sum(i.copies)::int n from order_item i join orders o on o.order_no = i.order_no
      where i.status = 'active' and o.paid_at >= now() - interval '3 months' group by 1`);
    const show = sums.some((x) => x.n >= 100); const of = new Map(sums.map((x) => [x.code, x.n]));
    return h.ok(c, rows.map((r) => ({ ...card(r), sold: show ? of.get(r.code) || 0 : null })), 200, { total: n, page, size });
  });
  // 12/22 — 찾기 선택지(홈 「바로 찾기」 · A+ 맞춤 찾기). 판매 중인 곡만 세고, 곡이 없는 값은 아예 나오지 않습니다. 절기가 여러 개인 곡은 절기마다 한 번씩 셉니다.
  app.get('/api/v1/scores/counts', async (c) => {
    const group = (col) => db.query(`select ${col} as value, count(*)::int n from score where status='on_sale' and ${col} is not null group by 1 order by 2 desc, 1`);
    const [voice, acc, level] = [await group('voice'), await group('acc'), await group('level')];
    const season = await db.query("select x as value, count(*)::int n from score, unnest(season) x where status='on_sale' group by 1 order by 2 desc, 1");
    const fit = await db.query("select x as season, voice, count(*)::int n from score, unnest(season) x where status='on_sale' and voice is not null group by 1,2 order by 3 desc, 1, 2");
    const [{ n }] = await db.query("select count(*)::int n from score where status='on_sale'");
    c.header('Cache-Control', 'public, max-age=300');
    return h.ok(c, { total: n, season, voice, acc, level, fit });
  });
  app.get('/api/v1/scores/:code', async (c) => {
    const [s] = await db.query(`${SCORE_SQL} where s.code=$1 and s.status <> 'draft'`, [c.req.param('code')]); if (!s) throw E.notFound('없는 악보입니다');
    const people = await db.query('select r.role, p.name, r.note from score_right r join payee p on p.id=r.payee_id where r.score_code=$1', [s.code]);
    const [bk] = s.book_code ? await db.query('select name, practice_folder from book where code=$1', [s.book_code]) : [];
    const auto = bk?.practice_folder ? `https://joongangart.kr/${bk.practice_folder}/${String(Number(s.code.slice(5))).padStart(2, '0')}/pop1.html` : null;   // 곡집 폴더 + 순번. 곡에 따로 적은 주소가 먼저입니다
    return h.ok(c, { ...card(s), ...detailOut(s), practiceUrl: s.practice_url || auto, bookName: bk?.name || null, people, collections: await collectionsOf(db, s.code) });
  });
  app.get('/api/v1/scores/:code/lyrics', async (c) => {      // 가사 보기는 누구나 (P-12)
    const [r] = await db.query("select s.title, s.arr, l.text from score s join score_lyrics l on l.score_code=s.code where s.code=$1 and s.status <> 'draft'", [c.req.param('code')]);
    if (!r) throw E.notFound('가사가 없는 곡입니다');
    return h.ok(c, { title: r.title, credit: creditOf(r.arr), slides: slidesOf(r.text) });
  });

  // ── 장바구니 ──
  const cartOf = async (mid) => {
    const items = (await db.query(`select c.score_code code, s.title, s.price, c.copies from cart_item c join score s on s.code=c.score_code where c.member_id=$1 order by c.at`, [mid]))
      .map((r) => ({ code: r.code, title: r.title, unitPrice: r.price, copies: r.copies, amount: r.price * r.copies }));
    return { items, amount: items.reduce((a, x) => a + x.amount, 0) };
  };
  /** 부수 규칙 (P-03 · W-04) — 장바구니와 주문이 같은 검사를 씁니다 */
  const checkCopies = (s, copies, field) => {
    if (!s || s.status === 'draft') throw E.notFound('없는 악보입니다');
    if (s.status !== 'on_sale') throw E.rule('SCORE_NOT_ON_SALE', `‘${s.title}’은(는) 지금 판매하지 않는 곡입니다`, field);
    if (!Number.isInteger(copies) || copies < 1) throw E.validation('부수를 확인해 주세요', field);
    if (copies < s.min_copies) throw E.rule('MIN_COPIES', `이 곡은 ${s.min_copies}부부터 구매하실 수 있습니다`, field);
    if (copies > 999) throw E.rule('MAX_COPIES', '999부를 넘는 구매는 고객센터로 문의해 주세요', field);
  };
  app.get('/api/v1/cart', async (c) => h.ok(c, await cartOf((await h.member(c)).id)));
  app.put('/api/v1/cart/items/:code', async (c) => {
    const m = await h.member(c); const { copies } = await h.body(c);
    const [s] = await db.query('select * from score where code=$1', [c.req.param('code')]); checkCopies(s, copies, 'copies');
    await db.query('insert into cart_item(member_id,score_code,copies) values($1,$2,$3) on conflict (member_id,score_code) do update set copies=excluded.copies', [m.id, s.code, copies]);
    return h.ok(c, await cartOf(m.id));
  });
  // 모든 곡을 같은 부수로 (12/22, B-03) — 최소 부수가 더 큰 곡은 그 최소 부수로. 판매가 멈춘 곡은 건드리지 않습니다
  app.put('/api/v1/cart/copies', async (c) => {
    const m = await h.member(c); const { copies } = await h.body(c);
    if (!Number.isInteger(copies) || copies < 1 || copies > 999) throw E.validation('부수는 1~999입니다', 'copies');
    await db.query("update cart_item c set copies = greatest($2::int, s.min_copies) from score s where s.code = c.score_code and c.member_id = $1 and s.status = 'on_sale'", [m.id, copies]);
    return h.ok(c, await cartOf(m.id));
  });
  app.delete('/api/v1/cart/items/:code', async (c) => {
    const m = await h.member(c); await db.query('delete from cart_item where member_id=$1 and score_code=$2', [m.id, c.req.param('code')]);
    return h.ok(c, await cartOf(m.id));
  });

  // ── 주문 — 금액은 서버가 계산합니다 (C-01 · R-03). 화면이 보낸 가격 · 합계는 읽지 않습니다 ──
  app.post('/api/v1/orders', async (c) => {
    const m = await h.member(c); const b = await h.body(c);
    const key = c.req.header('idempotency-key'); if (!key) throw E.validation('Idempotency-Key 헤더가 필요합니다');
    const [dup] = await db.query('select response from idempotency where scope=$1 and key=$2', [`order:${m.id}`, key]);
    if (dup) return h.ok(c, dup.response, 201);
    if (b?.agree?.digitalNoRefundAfterDownload !== true) throw E.validation('다운로드 후 환불 제한에 동의해 주세요', 'agree.digitalNoRefundAfterDownload');
    if (b.payMethod != null && !PAY_METHODS.includes(b.payMethod)) throw E.validation('결제 수단을 확인해 주세요', 'payMethod');   // 주문서에서 고른 수단으로 결제창을 바로 엽니다 (12/22)
    if (!Array.isArray(b.items) || !b.items.length) throw E.validation('주문할 곡이 없습니다', 'items');
    if (new Set(b.items.map((x) => x.code)).size !== b.items.length) throw E.validation('같은 곡이 두 번 들어 있습니다', 'items');
    const scores = await db.query('select * from score where code = any($1)', [b.items.map((x) => x.code)]);
    const lines = b.items.map((it, i) => {
      const s = scores.find((x) => x.code === it.code); checkCopies(s, it.copies, `items[${i}].copies`);
      return { code: s.code, title: s.title, arr: s.arr, unitPrice: s.price, copies: it.copies, amount: s.price * it.copies };
    });
    const amount = lines.reduce((a, x) => a + x.amount, 0);
    const out = await h.once(`order:${m.id}`, key, () => db.tx(async (q) => {
      const [{ n }] = await q.query("select nextval('order_seq')::int n");
      const orderNo = `${kstDate().replace(/-/g, '')}-${String(n).padStart(7, '0')}`;
      await q.query('insert into orders(order_no,member_id,amount,agree_digital_at,buyer_name,buyer_email,pdf_pw,pay_method) values($1,$2,$3,now(),$4,$5,$6,$7)', [orderNo, m.id, amount, m.name, m.email, newPw(), b.payMethod || null]);
      for (const l of lines) await q.query('insert into order_item(order_no,score_code,title_at_order,arr_at_order,unit_price,copies,amount) values($1,$2,$3,$4,$5,$6,$7)', [orderNo, l.code, l.title, l.arr, l.unitPrice, l.copies, l.amount]);
      const goodname = lines.length > 1 ? `${lines[0].title} 외 ${lines.length - 1}곡` : lines[0].title;
      const res = { orderNo, amount, items: lines.map(({ arr, ...x }) => x), pg: pg.checkout({ orderNo, amount, goodname, payMethod: b.payMethod || null }) };
      await q.query('insert into idempotency(scope,key,response) values($1,$2,$3)', [`order:${m.id}`, key, JSON.stringify(res)]);
      return res;
    }));
    return h.ok(c, out, 201);
  });

  const orderView = async (o) => {
    const items = await db.query(`select i.*, exists(select 1 from issue x where x.order_item_id=i.id) downloaded from order_item i where i.order_no=$1 order by i.id`, [o.order_no]);
    return { orderNo: o.order_no, status: o.status, amount: o.amount, createdAt: o.created_at, paidAt: o.paid_at,
      pdfPassword: ['paid', 'partially_refunded'].includes(o.status) ? pwOf(o) : null,
      items: items.map((i) => ({ id: i.id, code: i.score_code, titleAtOrder: i.title_at_order, unitPrice: i.unit_price, copies: i.copies, amount: i.amount, status: i.status, downloaded: i.downloaded })) };
  };
  app.get('/api/v1/orders', async (c) => {
    const m = await h.member(c); const rows = await db.query('select * from orders where member_id=$1 order by created_at desc', [m.id]);
    return h.ok(c, await Promise.all(rows.map(orderView)));
  });
  app.get('/api/v1/orders/:orderNo', async (c) => {
    const m = await h.member(c); const [o] = await db.query('select * from orders where order_no=$1', [c.req.param('orderNo')]);
    if (!o) throw E.notFound('없는 주문입니다'); if (o.member_id !== m.id) throw E.forbidden('본인 주문만 볼 수 있습니다');
    return h.ok(c, await orderView(o));
  });

  // ── 결제 확정 — 한 번만, 한 묶음으로 (C-01 · C-02 · C-03) ──
  /** n: { orderNo, tid, amount, signature } — 결제창 복귀(return)와 서버 통지(noti)가 같은 함수를 씁니다 */
  async function confirmPayment(n) {
    if (!pg.verify(n)) throw E.validation('결제 통지 서명이 맞지 않습니다');
    const r = await db.tx(async (q) => {
      const [seen] = await q.query("select result from payment_event where pg_tid=$1 and kind='approve'", [n.tid]);
      if (seen) return { again: true, result: seen.result };                         // 같은 통지가 또 옴 → 첫 결과 그대로
      const [o] = await q.query('select * from orders where order_no=$1 for update', [n.orderNo]);
      if (!o) throw E.notFound('없는 주문입니다');
      if (!['pending', 'checking'].includes(o.status)) throw E.conflict('ORDER_NOT_PENDING', '이미 처리된 주문입니다');   // checking(결제 확인 중)도 승인 결과가 오면 확정 (12/19)
      if (Number(n.amount) !== o.amount) {                                           // 승인 금액 ≠ 서버 계산 금액
        await q.query("insert into payment_event(order_no,pg_tid,kind,raw,result) values($1,$2,'approve',$3,'mismatch')", [n.orderNo, n.tid, JSON.stringify(n)]);
        await q.query("update orders set status='failed' where order_no=$1", [n.orderNo]);
        return { mismatch: true };
      }
      await q.query("update orders set status='paid', paid_at=now(), pg_tid=$2, pay_method=coalesce($3, pay_method), checking_at=null where order_no=$1", [n.orderNo, n.tid, n.payMethod || null]);   // 상태와 악보함 권한(order_item.active)이 한 묶음
      await q.query("insert into payment_event(order_no,pg_tid,kind,raw,result) values($1,$2,'approve',$3,'ok')", [n.orderNo, n.tid, JSON.stringify(n)]);
      await q.query('delete from cart_item where member_id=$1 and score_code in (select score_code from order_item where order_no=$2)', [o.member_id, n.orderNo]);
      return { result: 'ok' };
    });
    if (r.mismatch) {
      let ok = false; try { ok = (await pg.cancel({ tid: n.tid, amount: Number(n.amount), reason: 'amount mismatch' })).ok; } catch { ok = false; }
      await db.query("insert into payment_event(order_no,pg_tid,kind,raw,result) values($1,$2,'cancel',$3,$4) on conflict (pg_tid,kind) do nothing", [n.orderNo, n.tid, JSON.stringify({ reason: 'amount mismatch' }), ok ? 'ok' : 'failed']);
      if (!ok) throw E.rule('ORDER_CANCEL_FAILED', '결제 금액이 주문 금액과 달라 취소하려 했지만 결제사 취소에 실패했습니다 — 고객센터에서 확인 후 처리합니다');   // 기록이 남아 관리자가 확인합니다
      throw E.rule('ORDER_AMOUNT_MISMATCH', '결제 금액이 주문 금액과 다릅니다 — 결제를 취소했습니다');
    }
    if (r.again && r.result !== 'ok') throw E.rule('ORDER_AMOUNT_MISMATCH', '결제 금액이 주문 금액과 다릅니다 — 결제를 취소했습니다');
    return { orderNo: n.orderNo, status: 'paid' };
  }
  // 결제 통지 — 실제 PG는 form-urlencoded로 보내고, 통지(noti)는 글자 OK, 결제창 복귀(return)는 화면으로 302를 기대합니다.
  // 통지 본문의 이름을 우리 이름으로 바꾸는 일(PG마다 다름)은 어댑터 pg.parseNotice가 맡습니다. 테스트 · 개발은 JSON 그대로 (12/19 검토 반영)
  const isForm = (c) => /x-www-form-urlencoded|multipart\/form-data/.test(c.req.header('content-type') || '');
  const noticeOf = async (c) => { if (!isForm(c)) return h.body(c); const f = Object.fromEntries(Object.entries(await c.req.parseBody()).map(([k, v]) => [k, String(v)])); return pg.parseNotice ? pg.parseNotice(f) : f; };
  app.post('/api/hooks/inicis/noti', async (c) => {
    const form = isForm(c); const n = await noticeOf(c);
    if (!form) return h.ok(c, await confirmPayment(n));
    try { await confirmPayment(n); } catch (e) { if (e?.code !== 'ORDER_NOT_PENDING') return c.text('FAIL', 200); }
    return c.text('OK', 200);
  });
  app.post('/api/hooks/inicis/return', async (c) => {
    const form = isForm(c); const n = await noticeOf(c);
    if (!form) return h.ok(c, await confirmPayment(n));
    const go = (r) => c.redirect(`/sheet.html#/orders/${encodeURIComponent(n.orderNo || '')}?pay=${r}`, 302);
    try { await confirmPayment(n); return go('ok'); } catch (e) { return go(e?.code === 'ORDER_NOT_PENDING' ? 'ok' : 'fail'); }
  });
  if (cfg.dev) {   // 개발 전용 — 결제창 없이 결제된 것으로. 운영에서는 등록되지 않습니다
    app.post('/api/dev/pay/:orderNo', async (c) => {
      const [o] = await db.query('select * from orders where order_no=$1', [c.req.param('orderNo')]); if (!o) throw E.notFound();
      const n = { orderNo: o.order_no, tid: `DEV${o.order_no}`, amount: o.amount }; n.signature = pg.sigOf(n);
      return h.ok(c, await confirmPayment(n));
    });
  }

  // ── 내 악보함 · 발급 ──
  const OWNED = `select i.*, o.order_no, o.member_id, o.status order_status, o.pdf_pw, s.title, s.arr, s.file_version, f.storage_key
    from order_item i join orders o on o.order_no=i.order_no join score s on s.code=i.score_code
    left join score_file f on f.score_code=s.code and f.version=s.file_version`;
  /** 산 사람인지 — 세션의 회원과 주문의 회원이 같은지 매번 확인합니다. 번호만 바꿔 부르면 403 */
  async function ownedItem(mid, itemId) {
    const [it] = await db.query(`${OWNED} where i.id=$1`, [Number(itemId) || 0]);
    if (!it || it.member_id !== mid || it.status !== 'active' || !['paid', 'partially_refunded'].includes(it.order_status)) throw E.notOwned();
    return it;
  }
  const fileUrl = (payload) => `/api/v1/files/${pack(cfg.sessionSecret, payload, cfg.urlTtlSec)}`;
  const expiresAt = () => new Date(Date.now() + cfg.urlTtlSec * 1000).toISOString();

  app.get('/api/v1/library', async (c) => {
    const m = await h.member(c);
    const rows = await db.query(`${OWNED} where o.member_id=$1 and i.status='active' and o.status in ('paid','partially_refunded') order by o.paid_at desc, i.id`, [m.id]);
    const out = [];
    for (const r of rows) {
      const [{ n }] = await db.query('select count(*)::int n from issue where order_item_id=$1', [r.id]);
      const [ly] = await db.query('select 1 from score_lyrics where score_code=$1', [r.score_code]);
      out.push({ itemId: r.id, code: r.score_code, title: r.title, orderNo: r.order_no, copies: r.copies, rounds: n, pdfPassword: pwOf(r), hasLyrics: !!ly });
    }
    return h.ok(c, out);
  });

  /** 발급 한 건 — 회차를 잡아 기록합니다. 회차는 발급마다 +1 (다운로드 · 바로 인쇄 · 묶어 받기 모두).
      order_item을 잠가 동시에 두 번 눌러도 회차가 겹치지 않고(unique), 환불 중(refunding)이면 막힙니다 (12/19 검토 반영) */
  async function issueOne(q, it, buyer, kind) {
    if (!it.storage_key) throw E.notFound('악보 파일이 아직 등록되지 않았습니다');
    const [lk] = await q.query('select status from order_item where id=$1 for update', [it.id]);
    if (lk?.status !== 'active') throw E.notOwned();
    const [{ n }] = await q.query('select count(*)::int n from issue where order_item_id=$1', [it.id]);
    const round = n + 1; const info = { orderNo: it.order_no, round, buyer, copies: it.copies, title: it.title };
    const key = `issued/${it.order_no}/${it.id}-r${round}.pdf`;
    const [row] = await q.query('insert into issue(order_item_id,file_version,kind,round,storage_key) values($1,$2,$3,$4,$5) returning id', [it.id, it.file_version, kind, round, key]);
    return { info, key, round, issueId: row.id, bytes: await storage.get(it.storage_key) };
  }
  app.post('/api/v1/library/items/:itemId/issue', async (c) => {
    const m = await h.member(c); const it = await ownedItem(m.id, c.req.param('itemId'));
    const kind = (await c.req.json().catch(() => ({}))).kind === 'print' ? 'print' : 'pdf';
    const one = await db.tx((q) => issueOne(q, it, m.name, kind));
    try { await storage.put(one.key, await protect(await watermark(one.bytes, one.info), pwOf(it), cfg.pdfOwnerPw)); }
    catch (err) {
      // 발급 실패 — 잡아 둔 회차 기록을 지웁니다. 남겨 두면 「다운로드함」이 되어 환불이 막힙니다 (12/19 검토 반영). 할 일 T-07로 관리자에게 알립니다
      await db.query('delete from issue where id=$1', [one.issueId]);
      await db.query('insert into issue_fail(order_item_id,score_code,error) values($1,$2,$3)', [it.id, it.score_code, String(err?.message || err).slice(0, 300)]);
      throw err;
    }
    await db.query('update issue_fail set resolved_at=now() where score_code=$1 and resolved_at is null', [it.score_code]);   // 같은 곡이 다시 발급되면 풀림
    const fileName = `${safeName(it.title)}_${it.copies}부.pdf`;
    return h.ok(c, { url: fileUrl({ k: one.key, n: fileName, i: one.issueId, m: m.id }), expiresAt: expiresAt(), fileName, password: pwOf(it), round: one.round, kind });
  });

  /** 묶어 받기 (DL-07) — 발급 기록은 곡마다 따로 남깁니다 (S-07) */
  app.post('/api/v1/library/merge', async (c) => {
    const m = await h.member(c); const b = await h.body(c);
    if (!Array.isArray(b.items) || b.items.length < 2) throw E.validation('두 곡 이상 골라 주세요', 'items');
    if (b.items.length > cfg.mergeLimit) throw E.rule('MERGE_LIMIT', `한 번에 ${cfg.mergeLimit}곡까지 묶을 수 있습니다`, 'items');
    const items = []; for (const id of b.items) items.push(await ownedItem(m.id, id));
    const ones = await db.tx(async (q) => { const r = []; for (const it of items) r.push(await issueOne(q, it, m.name, 'merge')); return r; });
    const pw = pwOf(items[0]);                                // 여러 주문이 섞이면 첫 곡 주문의 암호
    const key = `issued/merge/${m.id}-${Date.now()}.pdf`;
    try { await storage.put(key, await protect(await mergeScores(ones.map((o) => ({ bytes: o.bytes, info: o.info })), { cover: b.cover !== false, buyer: m.name }), pw, cfg.pdfOwnerPw)); }
    catch (err) {                                             // 실패하면 잡아 둔 회차를 모두 지웁니다 (12/19)
      await db.query('delete from issue where id = any($1)', [ones.map((o) => o.issueId)]);
      for (const it of items) await db.query('insert into issue_fail(order_item_id,score_code,error) values($1,$2,$3)', [it.id, it.score_code, String(err?.message || err).slice(0, 300)]);
      throw err;
    }
    // 다운로드 기록은 묶인 곡마다 남깁니다 — 전에는 첫 곡에만 남아 나머지 곡이 남용 감시(D-12)에서 빠졌습니다 (12/19)
    const fileName = `악보 ${items.length}곡.pdf`; const out = { url: fileUrl({ k: key, n: fileName, i: ones.map((o) => o.issueId), m: m.id }), expiresAt: expiresAt(), fileName, password: pw, kind: 'merge', rounds: ones.map((o, i) => ({ itemId: items[i].id, round: o.round })) };
    if (b.withLyrics !== false) {
      const ly = await lyricsOf(items); out.lyricsMissing = items.length - ly.songs.length;
      if (ly.songs.length) { const lk = `issued/merge/${m.id}-${Date.now()}.txt`; await storage.put(lk, ly.bytes); out.lyricsUrl = fileUrl({ k: lk, n: `가사_${ly.songs.length}곡.txt`, m: m.id, t: 'txt' }); }
    }
    out.jobId = `mrg_${Date.now().toString(36)}${m.id}`;   // 지금은 바로 끝나지만, 대기열로 바꿔도 화면이 같은 방법으로 물어볼 수 있게 작업 번호를 남깁니다
    await db.query("insert into job(id,member_id,status,result) values($1,$2,'done',$3)", [out.jobId, m.id, JSON.stringify(out)]);
    return h.ok(c, out);
  });

  // ── 가사 TXT (P-12) — UTF-8 BOM · CRLF · 빈 줄 = 슬라이드. 파일 안에 주문번호 · 구매자를 넣지 않습니다 ──
  async function lyricsOf(items) {
    const rows = await db.query('select score_code, text from score_lyrics where score_code = any($1)', [items.map((i) => i.score_code)]);
    const songs = items.map((it) => { const r = rows.find((x) => x.score_code === it.score_code); return r && { title: it.title, credit: creditOf(it.arr), slides: slidesOf(r.text) }; }).filter(Boolean);
    return { songs, bytes: Buffer.from('﻿' + toLyricsTxt(songs), 'utf8') };
  }
  const sendTxt = (c, bytes, name) => c.body(bytes, 200, { 'Content-Type': 'text/plain; charset=utf-8', 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(name)}` });
  app.get('/api/v1/library/items/:itemId/lyrics.txt', async (c) => {
    const m = await h.member(c); const it = await ownedItem(m.id, c.req.param('itemId')); const ly = await lyricsOf([it]);
    if (!ly.songs.length) throw E.notFound('가사가 없는 곡입니다');
    await db.query("insert into download_log(member_id,what) values($1,'lyrics')", [m.id]);
    return sendTxt(c, ly.bytes, `${safeName(it.title)}.txt`);
  });
  app.post('/api/v1/library/lyrics.txt', async (c) => {
    const m = await h.member(c); const b = await h.body(c); const items = [];
    for (const id of b.itemIds || []) items.push(await ownedItem(m.id, id));
    const ly = await lyricsOf(items); if (!ly.songs.length) throw E.notFound('가사가 있는 곡이 없습니다');
    await db.query("insert into download_log(member_id,what) values($1,'lyrics')", [m.id]);
    return sendTxt(c, ly.bytes, `가사_${ly.songs.length}곡.txt`);
  });

  // ── 10분짜리 주소로 파일 받기 (DL-03) — 만료 · 서명에 더해, 구매자 파일(악보 · 가사)은 주소를 만든 회원이 로그인한 브라우저에서만 받습니다.
  //    미리보기 그림(png)은 누구나 (12/19 검토 반영. 전: 주소만 있으면 10분 동안 누구나)
  app.get('/api/v1/files/:token', async (c) => {
    const t = unpack(cfg.sessionSecret, c.req.param('token')); if (!t) throw E.forbidden('다운로드 주소가 만료되었습니다 — 악보함에서 다시 받아 주세요');
    if (t.m && (await h.memberOrNull(c)) !== t.m) throw E.forbidden('로그인한 본인만 받을 수 있는 주소입니다 — 악보함에서 다시 받아 주세요');
    let bytes; try { bytes = await storage.get(t.k); } catch { throw E.notFound('파일이 없습니다 — 악보함에서 다시 받아 주세요'); }
    for (const iid of [].concat(t.i ?? null)) await db.query('insert into download_log(issue_id,member_id,what,ip,ua) values($1,$2,$3,$4,$5)', [iid, t.m || null, t.t || 'pdf', h.ip(c), c.req.header('user-agent') || null]);
    const type = { txt: 'text/plain; charset=utf-8', png: 'image/png' }[t.t] || 'application/pdf';
    return c.body(bytes, 200, { 'Content-Type': type, 'Content-Disposition': `${t.t === 'png' ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(t.n)}`, 'Cache-Control': 'private, no-store' });
  });
}
