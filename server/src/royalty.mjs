// 정산 — 권리자 · 저작권료 · 명세서 · 메일 · 지급 표시 (S-04 ~ S-18). 전체 권한(owner)만 씁니다.
//   한 달의 순서: 집계(그달이 끝날 때까지) → 점검 → 확정 + 명세서 발행 → 메일 → 지급 표시
//   12/23에 admin.mjs에서 떼어 냈습니다. 금액은 확정할 때 한 번 정해지고, 그 뒤에는 다음 달 '조정'으로만 바뀝니다.
import { createHash } from 'node:crypto';
import ExcelJS from 'exceljs';
import { E, encPii, decPii, kstDate, kstMonthRange, nextMonth } from './core.mjs';
import { statementPdf, protect } from './pdf.mjs';
import { createOutbox } from './outbox.mjs';
import { computeRoyalty } from '../../lib/royalty.mjs';
import { nameKey, isEmail, isBirth6, contactState } from '../../lib/payee.mjs';
import { csvText, parseCsv } from '../../lib/csv.mjs';
import { zipBytes } from '../../lib/zip.mjs';
import { statementNo, statementMail, STATEMENT_MAIL, monthKo } from '../../lib/statement.mjs';

const P = '/api/admin/v1';
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const COMPANY = '중앙아트 J&A MUSIC';
const ym = (m) => `${m.slice(0, 4)}년${m.slice(5)}월`;
const won = (n) => `${Number(n).toLocaleString('ko-KR')}원`;

export function royaltyRoutes(app, { db, cfg, adapters }, h) {
  const { storage, mail } = adapters;
  const today = () => (cfg.today ? cfg.today() : kstDate());

  // ── 권리자 (S-12) — owner만 ──
  const payeeOut = (p) => ({ id: p.id, name: p.name, kind: p.kind || 'person', email: p.email, hasBirth: !!p.birth_enc, status: p.status, memo: p.memo, source: p.source, songs: p.songs ?? 0,
    contact: contactState({ status: p.status, email: p.email, hasBirth: !!p.birth_enc, kind: p.kind }) });   // 생년월일 값은 내려주지 않습니다
  const PAYEES = 'select p.*, (select count(*)::int from score_right r where r.payee_id=p.id) songs from payee p';   // 합쳐진 이름(merged_into)은 목록에서 뺍니다
  const plog = (q, a, p, what) => q.query('insert into payee_log(payee_id,name,what,by_admin) values($1,$2,$3,$4)', [p.id, p.name, what, a.aid]);
  const onePayee = async (id) => { const [p] = await db.query(`${PAYEES} where p.id=$1 and p.merged_into is null`, [Number(id) || 0]); if (!p) throw E.notFound('없는 권리자입니다'); return p; };
  const checkContact = (b) => { if (b.email && !isEmail(b.email)) throw E.validation('이메일 주소 형식을 확인해 주세요', 'email'); if (b.birth && !isBirth6(b.birth)) throw E.validation('생년월일은 숫자 6자리로 적어 주세요', 'birth'); };

  app.get(`${P}/payees`, async (c) => {
    await h.admin(c, 'owner'); let rows = (await db.query(`${PAYEES} where p.merged_into is null order by p.name`)).map(payeeOut);
    if (c.req.query('need')) rows = rows.filter((p) => p.contact.startsWith('need'));
    return h.ok(c, rows.sort((x, y) => Number(y.contact.startsWith('need')) - Number(x.contact.startsWith('need'))));
  });
  app.post(`${P}/payees`, async (c) => {
    const a = await h.admin(c, 'owner'); const b = await h.body(c); const name = String(b.name || '').trim();
    if (!name) throw E.validation('이름을 적어 주세요', 'name'); checkContact(b);
    const [dup] = await db.query('select p.name, m.name into_name from payee p left join payee m on m.id=p.merged_into where p.name_key=$1', [nameKey(name)]);
    if (dup) throw E.conflict('PAYEE_DUPLICATE', dup.into_name ? `‘${dup.name}’은 ‘${dup.into_name}’ 님으로 합친 이름입니다` : `‘${dup.name}’ 님이 이미 있습니다 — 목록에서 수정해 주세요`);
    const [p] = await db.query("insert into payee(name,name_key,email,birth_enc,memo,source,kind) values($1,$2,$3,$4,$5,'manual',$6) returning *", [name, nameKey(name), b.email || null, b.birth ? encPii(cfg.piiKey, b.birth) : null, b.memo || '', b.kind === 'company' ? 'company' : 'person']);
    await plog(db, a, p, '직접 추가');
    return h.ok(c, payeeOut(p), 201);
  });
  app.patch(`${P}/payees/:id`, async (c) => {
    const a = await h.admin(c, 'owner'); const b = await h.body(c); const p = await onePayee(c.req.param('id')); checkContact(b);
    await db.tx(async (q) => {
      // 이름 고치기(12/23) — 앞으로 만드는 명세서부터 새 이름. 이미 발행한 명세서는 그대로이고, 필요하면 다시 발행합니다
      if ('name' in b && String(b.name || '').trim() !== p.name) {
        const name = String(b.name || '').trim(); if (!name) throw E.validation('이름을 적어 주세요', 'name');
        const [dup] = await q.query('select name from payee where name_key=$1 and id<>$2', [nameKey(name), p.id]); if (dup) throw E.conflict('PAYEE_DUPLICATE', `‘${dup.name}’ 님이 이미 있습니다 — 같은 분이면 합치기를 써 주세요`);
        await q.query('update payee set name=$2, name_key=$3 where id=$1', [p.id, name, nameKey(name)]); await plog(q, a, { id: p.id, name }, `이름 ${p.name} → ${name}`);
      }
      if ('email' in b && (b.email || null) !== p.email) { await q.query('update payee set email=$2 where id=$1', [p.id, b.email || null]); await plog(q, a, p, `이메일 ${p.email || '(없음)'} → ${b.email || '(지움)'}`); }
      if (b.birth) { await q.query('update payee set birth_enc=$2 where id=$1', [p.id, encPii(cfg.piiKey, b.birth)]); await plog(q, a, p, p.birth_enc ? '암호(생년월일) 바꿈' : '암호(생년월일) 등록'); }
      if ('memo' in b && b.memo !== p.memo) { await q.query('update payee set memo=$2 where id=$1', [p.id, b.memo || '']); await plog(q, a, p, '메모 수정'); }
      if (b.kind && b.kind !== p.kind) { if (!['person', 'company'].includes(b.kind)) throw E.validation('개인 · 법인을 확인해 주세요', 'kind'); await q.query('update payee set kind=$2 where id=$1', [p.id, b.kind]); await plog(q, a, p, b.kind === 'company' ? '법인 · 단체로 바꿈(명세서 암호 없음)' : '개인으로 바꿈'); }
      if (b.status && b.status !== p.status) { if (!['active', 'stopped'].includes(b.status)) throw E.validation('상태를 확인해 주세요', 'status'); await q.query('update payee set status=$2 where id=$1', [p.id, b.status]); await plog(q, a, p, b.status === 'stopped' ? '보내기 중지' : '보내기 다시 켬'); }
    });
    return h.ok(c, payeeOut(await onePayee(p.id)));
  });
  app.delete(`${P}/payees/:id`, async (c) => {
    const a = await h.admin(c, 'owner'); const p = await onePayee(c.req.param('id'));
    const [used] = await db.query('select 1 from score_right where payee_id=$1 union all select 1 from statement_send where payee_id=$1 union all select 1 from royalty_payee where payee_id=$1 union all select 1 from royalty_adjust where payee_id=$1 union all select 1 from payee where merged_into=$1 limit 1', [p.id]);
    if (used) throw E.conflict('PAYEE_HAS_HISTORY', '맡은 곡이나 보낸 명세서가 있어 지울 수 없습니다 — 중지로 바꿔 주세요');
    await db.tx(async (q) => { await plog(q, a, p, '지움'); await q.query('delete from payee where id=$1', [p.id]); });
    return c.body(null, 204);
  });
  /** 같은 사람 합치기 — 맡은 곡 · 연락처 · 남은 이월을 옮깁니다. 확정한 달의 정산 기록과 명세서는 그때 이름 그대로 둡니다.
      12/23 전(기록): 지난 기록의 번호까지 바꾸고 원래 줄을 지웠습니다 — 이월 기록(royalty_payee)은 옮기지 않아 남은 마이너스가 사라졌습니다 */
  app.post(`${P}/payees/:id{[0-9]+:merge}`, async (c) => {
    const a = await h.admin(c, 'owner'); const from = await onePayee(parseInt(c.req.param('id'), 10)); const into = await onePayee((await h.body(c)).intoId);
    if (from.id === into.id) throw E.validation('다른 권리자를 골라 주세요', 'intoId');
    const moved = await db.tx(async (q) => {
      const carry = (await carriesBefore(q, '9999-12')).get(from.id);
      await q.query('delete from score_right a using score_right b where a.payee_id=$1 and b.payee_id=$2 and a.score_code=b.score_code and a.role=b.role', [from.id, into.id]);
      const r = await q.query('update score_right set payee_id=$2 where payee_id=$1 returning 1', [from.id, into.id]);
      await q.query('update payee set email=coalesce(email,$2), birth_enc=coalesce(birth_enc,$3) where id=$1', [into.id, from.email, from.birth_enc]);
      await q.query('update royalty_adjust set payee_id=$2 where payee_id=$1 and settled_month is null', [from.id, into.id]);
      if (carry) await q.query("insert into royalty_adjust(month,payee_id,amount,reason,kind,by_admin) values($1,$2,$3,$4,'merge',$5)", [await openMonth(q), into.id, carry.amount, `‘${from.name}’ 이름으로 남아 있던 이월(${carry.from}부터)`, a.aid]);
      await q.query('update payee set merged_into=$2 where merged_into=$1', [from.id, into.id]);
      await q.query('update payee set merged_into=$2, email=null, birth_enc=null where id=$1', [from.id, into.id]);   // 연락처는 옮긴 뒤 지웁니다
      await plog(q, a, into, `‘${from.name}’과 합침 — 곡 ${r.length}개를 옮김${carry ? ` · 이월 ${carry.amount.toLocaleString('ko-KR')}원도 옮김` : ''}`);
      await h.audit(q, a, `payee:${from.id}`, 'merge', { name: from.name }, { into: into.id, name: into.name, carry: carry?.amount || 0 });
      return r.length;
    });
    return h.ok(c, { into: payeeOut(await onePayee(into.id)), movedRights: moved });
  });
  /** 엑셀(CSV)로 한 번에 — 이름,이메일,생년월일,메모. 없는 이름은 추가, 있는 이름은 비어 있는 칸만 채움(이메일은 바뀌면 고치고 기록) */
  app.post(`${P}/payees:import`, async (c) => {
    const a = await h.admin(c, 'owner'); const lines = parseCsv(await c.req.text());   // 따옴표 안 쉼표까지 (12/19)
    const res = { added: 0, updated: 0, skipped: [] };
    await db.tx(async (q) => {
      for (const [i, [name, email = '', birth = '', memo = '']] of lines.entries()) {
        if (!name || /^이름/.test(name)) continue;
        if ((email && !isEmail(email)) || (birth && !isBirth6(birth))) { res.skipped.push({ line: i + 1, reason: email && !isEmail(email) ? '이메일 형식' : '생년월일 형식' }); continue; }
        const [p] = await q.query('select t.* from payee f join payee t on t.id=coalesce(f.merged_into, f.id) where f.name_key=$1', [nameKey(name)]);
        if (!p) { const [n] = await q.query("insert into payee(name,name_key,email,birth_enc,memo,source) values($1,$2,$3,$4,$5,'import') returning *", [name, nameKey(name), email || null, birth ? encPii(cfg.piiKey, birth) : null, memo]); await plog(q, a, n, '엑셀로 추가'); res.added += 1; continue; }
        let ch = false;
        if (email && email !== p.email) { await q.query('update payee set email=$2 where id=$1', [p.id, email]); await plog(q, a, p, `엑셀로 이메일 ${p.email || '(없음)'} → ${email}`); ch = true; }
        if (birth && !p.birth_enc) { await q.query('update payee set birth_enc=$2 where id=$1', [p.id, encPii(cfg.piiKey, birth)]); await plog(q, a, p, '엑셀로 암호(생년월일) 등록'); ch = true; }
        if (memo && !p.memo) { await q.query('update payee set memo=$2 where id=$1', [p.id, memo]); ch = true; }
        if (ch) res.updated += 1;
      }
    });
    return h.ok(c, res);
  });
  app.get(`${P}/payees/:id/logs`, async (c) => { await h.admin(c, 'owner'); return h.ok(c, await db.query('select what, at from payee_log where payee_id=$1 order by id desc', [Number(c.req.param('id')) || 0])); });

  // ── 저작권료 (S-04~08 · S-10~18) — owner만 ──
  const needMonth = (m) => { if (!MONTH.test(m || '')) throw E.validation('정산 월은 2026-10 형식입니다', 'month'); return m; };
  const lastConfirmed = async (q, before = '9999-99') => (await q.query("select max(month) m from royalty_month where status='confirmed' and month < $1", [before]))[0].m;
  /** 다음에 확정할 달 — 조정 · 합치기의 이월을 넣어 둘 자리 */
  const openMonth = async (q) => { const m = await lastConfirmed(q); return m ? nextMonth(m) : today().slice(0, 7); };

  /** 그 달에 넣을 판매 · 환불의 조건 — 아직 어느 달에도 안 들어간 것 가운데
        ① 그 달 날짜인 것(결제한 달에 더하고 환불한 달에 뺌, S-06)
        ② 이미 확정한 달 날짜인데 빠져 있던 것 = '지난달분'(결제 통지가 늦게 온 주문 등, S-16) */
  const unsettled = async (q, month) => { const [from, to] = kstMonthRange(month); const last = await lastConfirmed(q, month); return [from, to, last ? kstMonthRange(last)[1] : '-infinity']; };
  const IN = (col) => `((${col} >= $1 and ${col} < $2) or ${col} < $3)`;
  async function monthSales(q, month, stamped = false) {
    const rows = await q.query(stamped ? `
      select score_code code, sum(copies)::int copies, sum(amount)::int amount, 0 late from (
        select score_code, copies, amount from order_item where settled_month=$1
        union all select score_code, -copies, -amount from order_item where refund_settled_month=$1) t group by score_code` : `
      select score_code code, sum(copies)::int copies, sum(amount)::int amount, count(*) filter (where at < $1)::int late from (
        select i.score_code, i.copies, i.amount, o.paid_at at from order_item i join orders o on o.order_no=i.order_no where i.settled_month is null and ${IN('o.paid_at')}
        union all select i.score_code, -i.copies, -i.amount, i.refunded_at from order_item i where i.refund_settled_month is null and ${IN('i.refunded_at')}) t group by score_code`,
    stamped ? [month] : await unsettled(q, month));
    return Object.fromEntries(rows.map((r) => [r.code, { copies: r.copies, amount: r.amount, late: r.late }]));
  }
  /** 아직 갚지 못한 이월(음수) — 그 달보다 앞선 확정 기록에서 권리자마다 마지막 한 줄. upTo=true면 그 달까지 포함 */
  async function carriesBefore(q, month, upTo = false) {
    const rs = await q.query(`select distinct on (rp.payee_id) rp.payee_id, rp.month, rp.carry_out, rp.carry_from, p.name from royalty_payee rp join payee p on p.id=rp.payee_id
      where p.merged_into is null and rp.month ${upTo ? '<=' : '<'} $1 order by rp.payee_id, rp.month desc`, [month]);
    return new Map(rs.filter((r) => r.carry_out < 0).map((r) => [r.payee_id, { amount: r.carry_out, from: r.carry_from || r.month, name: r.name }]));
  }
  const ADJ = 'select x.id, x.payee_id, x.month, x.amount, x.reason, x.kind, x.settled_month, x.at, p.name from royalty_adjust x join payee p on p.id=x.payee_id';
  const adjustsFor = async (q, month, confirmed) => confirmed ? q.query(`${ADJ} where x.settled_month=$1 order by x.id`, [month])
    : q.query(`${ADJ} where x.settled_month is null and (x.month=$1 or x.month <= $2) order by x.id`, [month, (await lastConfirmed(q, month)) || '']);
  const adjOut = (x) => ({ id: x.id, amount: x.amount, reason: x.reason, kind: x.kind });

  /** 확정 전인 달의 계산 — 사람마다 곡별 합계 + 조정 + 이월 */
  async function calcMonth(q, month, stamped = false) {
    const sales = await monthSales(q, month, stamped);
    const rr = await q.query('select r.score_code, r.role, r.rate::float rate, p.id, p.name, s.title from score_right r join payee p on p.id=r.payee_id join score s on s.code=r.score_code where r.score_code = any($1)', [Object.keys(sales)]);
    const rights = {}; const titles = {}; const ids = {};
    for (const r of rr) { (rights[r.score_code] ||= []).push({ role: r.role, name: r.name, rate: r.rate }); titles[r.score_code] = r.title; ids[r.name] = r.id; }
    const calc = computeRoyalty(sales, rights, () => 0);
    const rows = calc.payees.map((p) => ({ payeeId: ids[p.name], name: p.name, roles: p.roles, lines: p.lines.map((l) => ({ ...l, title: titles[l.code] })), copies: p.copies, linesPay: p.pay, adjustments: [] }));
    for (const x of await adjustsFor(q, month, false)) {   // 이 달에 판매가 없어도 조정만 있는 분은 표에 나옵니다
      let p = rows.find((r) => r.payeeId === x.payee_id); if (!p) { p = { payeeId: x.payee_id, name: x.name, roles: [], lines: [], copies: 0, linesPay: 0, adjustments: [] }; rows.push(p); }
      p.adjustments.push(adjOut(x));
    }
    const carry = await carriesBefore(q, month);   // 이월 상계(S-13): 더한 값이 0보다 크면 그만큼 지급하고 이월은 끝, 0 이하면 지급 0원 · 다음 수익 달로
    for (const p of rows) {
      const c0 = carry.get(p.payeeId); p.adjust = p.adjustments.reduce((n, x) => n + x.amount, 0); p.gross = p.linesPay + p.adjust;
      const net = p.gross + (c0 ? c0.amount : 0); Object.assign(p, { carryIn: c0 ? c0.amount : 0, carryFrom: c0 ? c0.from : null, pay: Math.max(0, net), carryOut: Math.min(0, net) });
    }
    rows.sort((x, y) => y.pay - x.pay || x.payeeId - y.payeeId);
    return { sales, rows, totalCopies: calc.totalCopies, totalPay: rows.reduce((n, p) => n + p.pay, 0) };
  }
  /** 확정한 달 — 그때 적어 둔 값만 봅니다 */
  async function savedMonth(q, month, rm) {
    const lines = await q.query('select * from royalty_line where month=$1', [month]); const adj = await adjustsFor(q, month, true);
    const rows = (await q.query('select rp.*, rp.paid_on::text paid_on_s, coalesce(rp.payee_name, p.name) nm from royalty_payee rp join payee p on p.id=rp.payee_id where rp.month=$1 order by rp.net_pay desc, rp.payee_id', [month])).map((r) => {
      const ls = lines.filter((l) => l.payee_id === r.payee_id);
      return { payeeId: r.payee_id, name: r.nm, roles: [...new Set(ls.map((l) => l.role))], lines: ls.map((l) => ({ code: l.score_code, title: l.title, role: l.role, rate: Number(l.rate), copies: l.copies, sales: l.sales, pay: l.pay })),
        copies: ls.reduce((n, l) => n + l.copies, 0), linesPay: ls.reduce((n, l) => n + l.pay, 0), adjustments: adj.filter((x) => x.payee_id === r.payee_id).map(adjOut), adjust: r.adjust,
        gross: r.gross, carryIn: r.carry_in, carryFrom: r.carry_from, pay: r.net_pay, carryOut: r.carry_out, paidOn: r.paid_on_s };
    });
    return { rows, totalCopies: rm.total_copies, totalPay: rm.total_pay };
  }

  /** 확정 전 점검 (S-17) — block은 확정을 막고, warn은 알려만 줍니다 */
  async function monthChecks(q, month, sales) {
    const out = []; const add = (id, level, count, title, desc, items = []) => { if (count > 0) out.push({ id, level, count, title, desc, items }); };
    const [from, to] = kstMonthRange(month); const cur = today().slice(0, 7);
    add('MONTH_OPEN', 'block', month >= cur ? 1 : 0, `${monthKo(month)}은 아직 끝나지 않았습니다`, '지금 확정하면 남은 날의 판매가 다음 달 명세로 밀립니다. 다음 달 1일부터 확정할 수 있습니다');
    const [later] = await q.query("select month from royalty_month where month > $1 and status='confirmed' order by month limit 1", [month]);
    add('LATER_CONFIRMED', 'block', later ? 1 : 0, `${later ? monthKo(later.month) : ''}이 먼저 확정되어 있습니다`, '이월은 앞 달에서 뒤 달로만 흐르므로 이 달은 확정할 수 없습니다. 이 달 판매는 다음에 확정하는 달에 들어갑니다');
    const nr = Object.keys(sales).length ? await q.query('select s.code, s.title from score s where s.code = any($1) and not s.no_royalty and not exists (select 1 from score_right r where r.score_code=s.code) order by s.code', [Object.keys(sales)]) : [];
    add('NO_RIGHTS', 'block', nr.length, `권리자가 없는 곡이 ${nr.length}곡 팔렸습니다`, '권리자를 적거나 「저작권료 없는 곡」으로 표시해 주세요. 그대로 두면 이 곡의 저작권료가 아무에게도 가지 않습니다', nr.map((s) => ({ ...s, copies: sales[s.code].copies, amount: sales[s.code].amount })));
    const last = await lastConfirmed(q, month);
    const early = await q.query(`select distinct to_char(o.paid_at at time zone 'Asia/Seoul','YYYY-MM') m from order_item i join orders o on o.order_no=i.order_no where i.settled_month is null and o.paid_at < $1 and o.paid_at >= $2 order by 1`, [from, last ? kstMonthRange(last)[1] : '-infinity']);
    add('EARLIER_OPEN', 'warn', early.length, `앞 달(${early.map((r) => monthKo(r.m)).join(' · ')})이 아직 확정되지 않았습니다`, '앞 달부터 확정해 주세요. 이 달을 먼저 확정하면 앞 달 판매는 그 다음 달 명세에 함께 들어갑니다', early.map((r) => ({ month: r.m })));
    const chk = await q.query("select order_no \"orderNo\", amount from orders where status in ('checking') and created_at < $1", [to]);
    add('PAY_CHECKING', 'warn', chk.length, `결제 확인 중인 주문이 ${chk.length}건 있습니다`, '확정한 뒤 결제가 확인되면 다음 달 명세에 「지난달분」으로 들어갑니다', chk);
    const rq = await q.query("select r.order_no \"orderNo\" from refund_request r join orders o on o.order_no=r.order_no where r.status='requested' and o.paid_at >= $1 and o.paid_at < $2", [from, to]);
    add('REFUND_WAIT', 'warn', rq.length, `이 달 주문의 환불 요청이 ${rq.length}건 남아 있습니다`, '확정한 뒤 환불하면 다음 달에서 뺍니다', rq);
    const late = Object.entries(sales).filter(([, v]) => v.late > 0).map(([code, v]) => ({ code, count: v.late }));
    add('LATE_SALES', 'info', late.reduce((n, x) => n + x.count, 0), `지난달분 ${late.reduce((n, x) => n + x.count, 0)}건이 이 달에 들어 있습니다`, '이미 확정한 달 날짜인데 늦게 들어온 판매 · 환불입니다', late);
    return out;
  }

  async function royaltyMonth(month, q = db) {
    needMonth(month);
    const [rm] = await q.query('select *, confirmed_at from royalty_month where month=$1', [month]); const confirmed = rm?.status === 'confirmed';
    const calc = confirmed ? await savedMonth(q, month, rm) : await calcMonth(q, month);
    const payees = await q.query(PAYEES); const live = (id) => { const p = payees.find((x) => x.id === id); return p?.merged_into ? payees.find((x) => x.id === p.merged_into) : p; };
    const sends = await q.query('select distinct on (payee_id) payee_id, status, to_email, error, attempt, next_try_at, at from statement_send where month=$1 order by payee_id, id desc', [month]);
    const stmts = await q.query("select payee_id, no, version, issued_at, payee_name from statement where month=$1 and status='issued'", [month]);
    // 이 달에 판매가 없어 표에 없지만 아직 갚지 못한 이월이 남은 권리자 — 잊히지 않게 따로 보여 줍니다
    const open = [...(await carriesBefore(q, month, true)).entries()].filter(([id]) => !calc.rows.some((p) => p.payeeId === id)).map(([id, c0]) => ({ id, name: c0.name, amount: c0.amount, from: c0.from }));
    const rows = calc.rows.map((p) => {
      const info = live(p.payeeId); const s = sends.find((x) => x.payee_id === p.payeeId); const st = stmts.find((x) => x.payee_id === p.payeeId);
      return { id: p.payeeId, name: st?.payee_name || p.name, roles: p.roles, songs: new Set(p.lines.map((l) => l.code)).size, copies: p.copies, pay: p.pay, linesPay: p.linesPay, adjust: p.adjust, adjustments: p.adjustments, gross: p.gross, carryIn: p.carryIn, carryFrom: p.carryFrom, carryOut: p.carryOut, lines: p.lines,
        kind: info?.kind || 'person', contact: info ? payeeOut(info).contact : 'need_email',
        statement: st ? { no: st.no, version: st.version, issuedAt: st.issued_at } : null,
        send: s ? { status: s.status, to: s.to_email, error: s.error, attempt: s.attempt, nextTryAt: s.status === 'queued' ? s.next_try_at : null, at: s.at } : null, paidOn: p.paidOn || null };
    });
    const due = rows.filter((p) => p.pay > 0); const sum = (f) => due.filter(f).length;
    return { month, status: confirmed ? 'confirmed' : 'draft', closed: month < today().slice(0, 7), confirmedAt: rm?.confirmed_at || null, totalCopies: calc.totalCopies, totalPay: calc.totalPay, totalGross: rows.reduce((n, p) => n + p.gross, 0),
      progress: { payees: rows.length, due: due.length, needContact: sum((p) => p.contact.startsWith('need')), issued: rows.filter((p) => p.statement).length, sent: sum((p) => p.send?.status === 'sent'), waiting: sum((p) => ['queued', 'sending'].includes(p.send?.status)), failed: sum((p) => p.send?.status === 'failed'), paid: sum((p) => p.paidOn), paidAmount: due.filter((p) => p.paidOn).reduce((n, p) => n + p.pay, 0) },
      checks: confirmed ? [] : await monthChecks(q, month, calc.sales), openCarries: open, payees: rows };
  }

  /** 확정 — 한 트랜잭션에서: 달을 잡고 → 판매 · 환불 · 조정에 '이 달' 표시 → 표시한 것만으로 계산 → 줄 저장 → 명세서 발행.
      중간에 하나라도 실패하면 아무것도 남지 않습니다. 두 사람이 동시에 눌러도 달(기본 키)을 먼저 잡은 쪽만 됩니다 */
  async function confirmMonth(q, a, month) {
    const sales = await monthSales(q, month);
    const stop = (await monthChecks(q, month, sales)).find((x) => x.level === 'block');
    const got = stop ? null : (await q.query("insert into royalty_month(month,status,confirmed_by,confirmed_at) values($1,'confirmed',$2,now()) on conflict (month) do nothing returning month", [month, a.aid]))[0];
    if (stop) throw stop.id === 'LATER_CONFIRMED' ? E.conflict('MONTH_ORDER', stop.title + ' — ' + stop.desc) : E.rule({ MONTH_OPEN: 'MONTH_NOT_ENDED', NO_RIGHTS: 'RIGHTS_MISSING' }[stop.id], `${stop.title}${stop.items.length ? ` (${stop.items.slice(0, 5).map((x) => x.code).join(' · ')}${stop.items.length > 5 ? ' …' : ''})` : ''} — ${stop.desc}`);
    if (!got) throw E.conflict('MONTH_CONFIRMED', '이미 확정된 달입니다 — 금액은 다시 계산하지 않습니다');
    // 달을 잡은 뒤에는 lastConfirmed(…, month)가 그대로이므로 화면에 보인 것과 같은 범위에 표시됩니다
    const rg = await unsettled(q, month); const last = await lastConfirmed(q, month);
    await q.query(`update order_item i set settled_month=$4 from orders o where o.order_no=i.order_no and i.settled_month is null and ${IN('o.paid_at')}`, [...rg, month]);
    await q.query(`update order_item i set refund_settled_month=$4 where i.refund_settled_month is null and ${IN('i.refunded_at')}`, [...rg, month]);
    const data = await calcMonth(q, month, true);
    await q.query('update royalty_adjust set settled_month=$1 where settled_month is null and (month=$1 or month <= $2)', [month, last || '']);
    await q.query('update royalty_month set total_copies=$2, total_pay=$3 where month=$1', [month, data.totalCopies, data.totalPay]);
    for (const p of data.rows) for (const l of p.lines) await q.query('insert into royalty_line(month,payee_id,payee_name,score_code,title,role,rate,copies,sales,pay) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)', [month, p.payeeId, p.name, l.code, l.title, l.role, l.rate, l.copies, l.sales, l.pay]);
    for (const p of data.rows) {
      // 권리자별 결과: 계산액 · 조정 · 받은 이월 · 지급액 · 넘긴 이월. 이월이 생기거나 갚아지면 변경 기록 · 감사 기록에도 남깁니다
      const from = p.carryOut < 0 ? (p.carryIn < 0 ? p.carryFrom : month) : null;
      await q.query('insert into royalty_payee(month,payee_id,payee_name,gross,adjust,carry_in,carry_from,net_pay,carry_out) values($1,$2,$3,$4,$5,$6,$7,$8,$9)', [month, p.payeeId, p.name, p.gross, p.adjust, p.carryIn, p.carryIn < 0 ? p.carryFrom : null, p.pay, p.carryOut]);
      const who = { id: p.payeeId, name: p.name };
      if (p.carryIn < 0 || p.carryOut < 0) await h.audit(q, a, `payee:${p.payeeId}`, 'royalty_carry', { month, carryIn: p.carryIn, from: p.carryFrom }, { gross: p.gross, pay: p.pay, carryOut: p.carryOut, carryFrom: from });
      if (p.carryOut < 0) await plog(q, a, who, `${month} 저작권료 ${won(p.gross)}${p.carryIn < 0 ? `(이월 ${won(p.carryIn)} 포함)` : ''} — 지급 없음, ${won(-p.carryOut)}을 다음 수익 달에서 뺍니다`);
      else if (p.carryIn < 0) await plog(q, a, who, `${month} 저작권료에서 ${p.carryFrom}부터 넘어온 ${won(-p.carryIn)}을 뺐습니다 — 지급 ${won(p.pay)}, 이월 끝`);
      await issue(q, a, month, p);
    }
    await h.audit(q, a, `royalty:${month}`, 'confirm', null, { totalPay: data.totalPay, payees: data.rows.length });
  }

  // ── 명세서 (S-14) — 발행한 장은 고치지 않습니다. 잘못되면 새 번호로 다시 발행하고 앞 장은 남깁니다 ──
  async function issue(q, a, month, p, reason = null) {
    const [{ v }] = await q.query('select coalesce(max(version),0)::int v from statement where month=$1 and payee_id=$2', [month, p.payeeId]);
    if (v) await q.query("update statement set status='replaced' where month=$1 and payee_id=$2 and status='issued'", [month, p.payeeId]);
    const no = statementNo(month, p.payeeId, v + 1);
    const doc = { no, company: COMPANY, month, issued: kstDate(), payee: p.name, lines: p.lines, adjustments: p.adjustments, gross: p.gross, carryIn: p.carryIn, carryFrom: p.carryFrom, carryOut: p.carryOut, total: p.pay };
    const [st] = await q.query('insert into statement(no,month,payee_id,version,payee_name,net_pay,doc,reason,issued_by) values($1,$2,$3,$4,$5,$6,$7,$8,$9) returning *', [no, month, p.payeeId, v + 1, p.name, p.pay, JSON.stringify(doc), reason, a.aid]);
    return st;
  }
  /** 저장해 둔 PDF — 처음 부를 때 한 번 만들고, 다음부터는 같은 파일을 그대로 씁니다 */
  async function statementBytes(st) {
    if (st.storage_key) return storage.get(st.storage_key);
    const bytes = Buffer.from(await statementPdf({ ...st.doc, month: ym(st.month) })); const key = `statements/${st.month}/${st.no}.pdf`;
    await storage.put(key, bytes); await db.query('update statement set storage_key=$2, sha256=$3 where id=$1', [st.id, key, createHash('sha256').update(bytes).digest('hex')]);
    return bytes;
  }
  const contactOf = async (payeeId) => (await db.query('select t.* from payee f join payee t on t.id=coalesce(f.merged_into, f.id) where f.id=$1', [payeeId]))[0];
  const lock = async (bytes, info) => (info?.birth_enc && info.kind !== 'company' ? protect(bytes, decPii(cfg.piiKey, info.birth_enc), cfg.pdfOwnerPw) : Buffer.from(bytes));
  const liveStatement = async (month, payeeId) => (await db.query("select * from statement where month=$1 and payee_id=$2 and status='issued'", [month, payeeId]))[0];
  const fnStmt = (d, p) => `지급명세서_${ym(d.month)}_${p.name}.pdf`;
  /** 한 사람 명세서 — 확정한 달은 발행한 그 장, 확정 전에는 '미리보기'라고 찍어 보여 줍니다. 생년월일이 있으면 그 6자리로 잠급니다 */
  async function statementFor(d, p) {
    const info = await contactOf(p.id);
    if (d.status === 'confirmed') return lock(await statementBytes(await liveStatement(d.month, p.id)), info);
    return lock(await statementPdf({ company: COMPANY, month: ym(d.month), issued: kstDate(), payee: p.name, lines: p.lines, adjustments: p.adjustments, total: p.pay, gross: p.gross, carryIn: p.carryIn, carryFrom: p.carryFrom, carryOut: p.carryOut, draft: true }), info);
  }
  const inMonth = (d, id) => { const p = d.payees.find((x) => x.id === Number(id)); if (!p) throw E.notFound('이 달 지급 내역이 없는 권리자입니다'); return p; };
  const needConfirmed = (d) => { if (d.status !== 'confirmed') throw E.rule('MONTH_NOT_CONFIRMED', '아직 확정하지 않은 달입니다'); };

  app.get(`${P}/royalty`, async (c) => {   // 달 목록 — 판매가 있었거나 확정한 달. 화면의 달 고르기와 할 일이 씁니다
    await h.admin(c, 'owner');
    const ms = await db.query(`select m as "month" from (select distinct to_char(paid_at at time zone 'Asia/Seoul','YYYY-MM') m from orders where paid_at is not null union select month from royalty_month) t where m <= $1 order by m desc limit 24`, [today().slice(0, 7)]);
    const cf = await db.query(`select rm.month, rm.total_pay, count(*) filter (where rp.net_pay>0)::int due, count(rp.paid_on)::int paid,
      count(*) filter (where exists (select 1 from statement_send s where s.month=rp.month and s.payee_id=rp.payee_id and s.status='sent'))::int sent from royalty_month rm left join royalty_payee rp on rp.month=rm.month where rm.status='confirmed' group by rm.month, rm.total_pay`);
    return h.ok(c, ms.map(({ month }) => { const x = cf.find((r) => r.month === month); return { month, closed: month < today().slice(0, 7), status: x ? 'confirmed' : 'draft', ...(x ? { totalPay: x.total_pay, due: x.due, sent: x.sent, paid: x.paid } : {}) }; }));
  });
  app.get(`${P}/royalty/:month`, async (c) => { await h.admin(c, 'owner'); return h.ok(c, await royaltyMonth(c.req.param('month'))); });
  app.post(`${P}/royalty/:month/confirm`, async (c) => {
    const a = await h.admin(c, 'owner'); const month = needMonth(c.req.param('month'));
    const [rm] = await db.query('select 1 from royalty_month where month=$1', [month]); if (rm) throw E.conflict('MONTH_CONFIRMED', '이미 확정된 달입니다 — 금액은 다시 계산하지 않습니다');
    await db.tx((q) => confirmMonth(q, a, month));
    return h.ok(c, await royaltyMonth(month));
  });

  // ── 금액 조정 (S-18) ──
  app.post(`${P}/royalty/:month/adjustments`, async (c) => {
    const a = await h.admin(c, 'owner'); const month = needMonth(c.req.param('month')); const b = await h.body(c); const p = await onePayee(b.payeeId); const reason = String(b.reason || '').trim();
    if (!Number.isInteger(b.amount) || b.amount === 0 || Math.abs(b.amount) > 100000000) throw E.validation('더하거나 뺄 금액을 원 단위로 적어 주세요 (빼려면 −)', 'amount');
    if (reason.length < 2 || reason.length > 200) throw E.validation('사유를 2~200자로 적어 주세요 — 명세서에 그대로 찍힙니다', 'reason');
    const [cf] = await db.query("select 1 from royalty_month where month=$1 and status='confirmed'", [month]); const last = await lastConfirmed(db);
    if (cf || (last && month < last)) throw E.conflict('MONTH_CONFIRMED', `확정한 달은 고치지 않습니다 — ${monthKo(await openMonth(db))} 정산에 조정으로 넣어 주세요`);
    const x = await db.tx(async (q) => {
      const [r] = await q.query('insert into royalty_adjust(month,payee_id,amount,reason,by_admin) values($1,$2,$3,$4,$5) returning *', [month, p.id, b.amount, reason, a.aid]);
      await plog(q, a, p, `${month} 조정 ${b.amount > 0 ? '+' : ''}${won(b.amount)} — ${reason}`); await h.audit(q, a, `royalty:${month}`, 'adjust', null, { payeeId: p.id, amount: b.amount, reason }); return r;
    });
    return h.ok(c, { ...adjOut(x), payeeId: p.id, month }, 201);
  });
  app.delete(`${P}/royalty/:month/adjustments/:id`, async (c) => {
    const a = await h.admin(c, 'owner'); const id = Number(c.req.param('id')) || 0;
    await db.tx(async (q) => {
      const [x] = await q.query('select * from royalty_adjust where id=$1 and month=$2 for update', [id, c.req.param('month')]); if (!x) throw E.notFound('없는 조정입니다');
      if (x.settled_month) throw E.conflict('MONTH_CONFIRMED', '확정한 달의 조정은 지울 수 없습니다'); if (x.kind === 'merge') throw E.conflict('IN_USE', '권리자를 합치면서 옮겨 온 이월은 지울 수 없습니다');
      await q.query('delete from royalty_adjust where id=$1', [id]); await h.audit(q, a, `royalty:${x.month}`, 'adjust_delete', { payeeId: x.payee_id, amount: x.amount, reason: x.reason }, null);
    });
    return c.body(null, 204);
  });

  // ── 명세서 파일 · 다시 발행 ──
  app.get(`${P}/royalty/:month/payees/:id/statement.pdf`, async (c) => {
    await h.admin(c, 'owner'); const d = await royaltyMonth(c.req.param('month')); const p = inMonth(d, c.req.param('id'));
    return c.body(await statementFor(d, p), 200, { 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(fnStmt(d, p))}` });
  });
  /** 다시 발행 — 금액은 확정한 그대로, 이름만 지금 이름으로 새로 찍습니다. 금액이 틀렸으면 다음 달 조정(S-18)을 씁니다 */
  app.post(`${P}/royalty/:month/payees/:id/statement:reissue`, async (c) => {
    const a = await h.admin(c, 'owner'); const month = needMonth(c.req.param('month')); const reason = String((await h.body(c)).reason || '').trim(); if (reason.length < 2) throw E.validation('다시 발행하는 사유를 적어 주세요', 'reason');
    const d = await royaltyMonth(month); needConfirmed(d); const p = inMonth(d, c.req.param('id'));
    if (['queued', 'sending'].includes(p.send?.status)) throw E.conflict('IN_USE', '메일을 보내는 중입니다 — 끝난 뒤 다시 발행해 주세요');
    const info = await contactOf(p.id);
    const st = await db.tx(async (q) => { const r = await issue(q, a, month, { ...p, payeeId: p.id, name: info.name }, reason); await h.audit(q, a, `statement:${r.no}`, 'reissue', { no: p.statement?.no }, { reason }); return r; });
    return h.ok(c, { no: st.no, version: st.version, issuedAt: st.issued_at }, 201);
  });
  /** 한 사람의 명세서를 모두 — 문의가 왔을 때 어느 장이 언제 나갔는지 봅니다 */
  app.get(`${P}/payees/:id/statements`, async (c) => {
    await h.admin(c, 'owner');
    return h.ok(c, await db.query(`select s.no, s.month, s.version, s.status, s.payee_name "name", s.net_pay pay, s.reason, s.issued_at "issuedAt", (select max(x.sent_at) from statement_send x where x.statement_id=s.id and x.status='sent') "sentAt", rp.paid_on::text "paidOn"
      from statement s join payee p on p.id=s.payee_id left join royalty_payee rp on rp.month=s.month and rp.payee_id=s.payee_id where coalesce(p.merged_into, p.id)=$1 order by s.month desc, s.version desc`, [Number(c.req.param('id')) || 0]));
  });
  app.get(`${P}/royalty/:month/statements.zip`, async (c) => {
    await h.admin(c, 'owner'); const d = await royaltyMonth(c.req.param('month')); const files = [];
    for (const p of d.payees) files.push({ name: fnStmt(d, p), data: new Uint8Array(await statementFor(d, p)) });
    return c.body(zipBytes(files), 200, { 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(`중앙아트_저작권료_${ym(d.month)}_사람별.zip`)}` });
  });

  // ── 메일 (S-11 · S-15) — 한 통에 받는 사람 한 명, 그 사람 명세서만. 대기열에 넣고 outbox가 보냅니다 ──
  const mailTpl = async () => ({ ...STATEMENT_MAIL, ...((await db.query("select value from settings where key='statementMail'"))[0]?.value || {}) });
  const mailFor = async (st, info) => statementMail(await mailTpl(), { name: st.payee_name, month: st.month, no: st.no, pay: st.net_pay, gross: st.doc.gross, carryIn: st.doc.carryIn, carryFrom: st.doc.carryFrom, locked: !!info.birth_enc && info.kind !== 'company' });
  const outbox = createOutbox({ db, mail, build: async (job) => {   // 보내는 순간의 주소 · 상태로 한 번 더 확인합니다
    const [st] = await db.query('select * from statement where id=$1', [job.statement_id]); const info = await contactOf(job.payee_id);
    const state = contactState({ status: info.status, email: info.email, hasBirth: !!info.birth_enc, kind: info.kind });
    if (state !== 'ok') return { stop: state === 'stopped' ? '보내기를 중지한 권리자입니다' : '이메일 또는 생년월일이 없습니다' };
    if (st.status !== 'issued') return { stop: '새 명세서가 발행되어 이 장은 보내지 않았습니다' };
    return { to: info.email, ...(await mailFor(st, info)), attachments: [{ name: job.files[0], data: await lock(await statementBytes(st), info) }] };
  } });
  async function sendStatements(a, d, payeeIds, retry = false) {
    const skipped = []; const ids = [];
    for (const id of [...new Set(payeeIds)]) {
      const p = d.payees.find((x) => x.id === id); const skip = (reason) => skipped.push({ payeeId: id, reason });
      if (!p) { skip('NOT_FOUND'); continue; }
      if (p.contact !== 'ok') { skip(p.contact === 'stopped' ? 'PAYEE_STOPPED' : 'PAYEE_NO_CONTACT'); continue; }
      if (p.pay <= 0) { skip('NON_POSITIVE_PAY'); continue; }   // 지급액 0원인 달은 보내지 않습니다 (S-13)
      if (!retry && p.send?.status === 'sent') { skip('ALREADY_SENT'); continue; }
      const st = await liveStatement(d.month, id); const info = await contactOf(id);
      const [row] = await db.query("insert into statement_send(month,payee_id,statement_id,to_email,files,status,by_admin) values($1,$2,$3,$4,$5,'queued',$6) on conflict (month,payee_id) where status in ('queued','sending') do nothing returning id", [d.month, id, st.id, info.email, [fnStmt(d, { name: st.payee_name })], a.aid]);
      if (row) ids.push(row.id); else skip('ALREADY_QUEUED');
    }
    if (cfg.mailInline) await outbox.drain();   // 개발 · 시험: 요청 안에서 바로 비웁니다. 운영은 main의 타이머가 5초마다 (S-15)
    const rs = ids.length ? await db.query('select status, count(*)::int n from statement_send where id = any($1) group by status', [ids]) : []; const n = (s) => rs.find((r) => r.status === s)?.n || 0;
    return { queued: ids.length, sent: n('sent'), failed: n('failed'), waiting: n('queued') + n('sending'), skipped };
  }
  app.post(`${P}/royalty/:month/sends`, async (c) => {
    const a = await h.admin(c, 'owner'); const month = needMonth(c.req.param('month')); const b = await h.body(c);
    const key = c.req.header('idempotency-key'); if (!key) throw E.validation('Idempotency-Key 헤더가 필요합니다');
    const [dup] = await db.query('select response from idempotency where scope=$1 and key=$2', [`send:${month}`, key]); if (dup) return h.ok(c, dup.response, 202);
    const [rm] = await db.query("select 1 from royalty_month where month=$1 and status='confirmed'", [month]);
    // 확정 전 달은 confirmMonth: true를 함께 보내야 보냅니다 — 버튼 한 번에 모르고 확정되는 일을 막습니다 (12/19)
    if (!rm) {
      if (b.confirmMonth !== true) throw E.rule('MONTH_NOT_CONFIRMED', '아직 확정하지 않은 달입니다 — 금액을 확인하고 「이 달 확정」에 동의한 뒤 보내 주세요');
      await db.tx((q) => confirmMonth(q, a, month));
    }
    const res = await sendStatements(a, await royaltyMonth(month), Array.isArray(b.payeeIds) ? b.payeeIds : []);
    await db.query('insert into idempotency(scope,key,response) values($1,$2,$3) on conflict do nothing', [`send:${month}`, key, JSON.stringify(res)]);
    return h.ok(c, res, 202);
  });
  /** 한 사람 다시 보내기 — 주소를 고친 뒤. 새 줄로 남습니다 */
  app.post(`${P}/royalty/:month/sends/:payeeId{[0-9]+:retry}`, async (c) => {
    const a = await h.admin(c, 'owner'); const month = c.req.param('month'); const d = await royaltyMonth(month); needConfirmed(d);
    const res = await sendStatements(a, d, [parseInt(c.req.param('payeeId'), 10)], true);
    if (res.skipped.length) throw res.skipped[0].reason === 'ALREADY_QUEUED' ? E.conflict('ALREADY_QUEUED', '이미 보내는 중입니다') : E.rule(res.skipped[0].reason, '연락처가 없거나 보내기를 중지한 권리자입니다');
    return h.ok(c, res, 202);
  });
  /** 보낼 메일 미리보기 — 실제로 나갈 제목 · 본문 그대로 */
  app.get(`${P}/royalty/:month/mail-preview`, async (c) => {
    await h.admin(c, 'owner'); const d = await royaltyMonth(c.req.param('month')); const p = inMonth(d, c.req.query('payeeId')); const info = await contactOf(p.id);
    return h.ok(c, { to: info.email, attachment: fnStmt(d, p), ...statementMail(await mailTpl(), { name: p.name, month: d.month, no: p.statement?.no || statementNo(d.month, p.id), pay: p.pay, gross: p.gross, carryIn: p.carryIn, carryFrom: p.carryFrom, locked: !!info.birth_enc && info.kind !== 'company' }) });
  });
  /** 나에게 먼저 보내기 — 로그인한 담당자 주소로만 갑니다. 권리자 발송 기록에는 남지 않고 감사 기록에만 남습니다 */
  app.post(`${P}/royalty/:month/sends:test`, async (c) => {
    const a = await h.admin(c, 'owner'); const d = await royaltyMonth(c.req.param('month')); const p = inMonth(d, (await h.body(c)).payeeId); const info = await contactOf(p.id); const [me] = await db.query('select email from admin_user where id=$1', [a.aid]);
    const m = statementMail(await mailTpl(), { name: p.name, month: d.month, no: p.statement?.no || statementNo(d.month, p.id), pay: p.pay, gross: p.gross, carryIn: p.carryIn, carryFrom: p.carryFrom, locked: !!info.birth_enc && info.kind !== 'company' });
    const r = await mail.send({ to: me.email, subject: `[시험] ${m.subject}`, text: m.text, attachments: [{ name: fnStmt(d, p), data: await statementFor(d, p) }] });
    if (!r.ok) throw E.rule('MAIL_FAILED', r.error || '메일을 보내지 못했습니다');
    await h.audit(db, a, `royalty:${d.month}`, 'send_test', null, { payeeId: p.id, to: me.email }); return h.ok(c, { to: me.email });
  });
  app.get(`${P}/royalty/:month/sends`, async (c) => {
    await h.admin(c, 'owner');
    return h.ok(c, await db.query('select x.payee_id "payeeId", st.payee_name "name", st.no "statementNo", x.to_email "to", x.files, x.status, x.error, x.attempt, x.sent_at "sentAt", x.bounced_at "bouncedAt", x.at from statement_send x left join statement st on st.id=x.statement_id where x.month=$1 order by x.id desc', [c.req.param('month')]));
  });

  /** 지급 표시 — 은행에서 이체한 뒤 날짜를 적습니다. 돈은 이 화면에서 나가지 않습니다. paidOn: null이면 표시를 지웁니다 */
  app.post(`${P}/royalty/:month/paid`, async (c) => {
    const a = await h.admin(c, 'owner'); const month = c.req.param('month'); const b = await h.body(c); const on = b.paidOn ?? null; needConfirmed(await royaltyMonth(month));
    if (on !== null && (!/^\d{4}-\d{2}-\d{2}$/.test(on) || Number.isNaN(Date.parse(on)) || on > today())) throw E.validation('지급한 날짜를 확인해 주세요 — 오늘보다 뒤 날짜는 적을 수 없습니다', 'paidOn');
    const rs = await db.tx(async (q) => {
      const r = await q.query('update royalty_payee set paid_on=$3::date, paid_by=$4, paid_at=now() where month=$1 and payee_id = any($2::int[]) and net_pay > 0 and paid_on is distinct from $3::date returning payee_id', [month, Array.isArray(b.payeeIds) ? b.payeeIds : [], on, a.aid]);
      if (r.length) await h.audit(q, a, `royalty:${month}`, on ? 'paid' : 'paid_clear', null, { payeeIds: r.map((x) => x.payee_id), paidOn: on }); return r;
    });
    return h.ok(c, { updated: rs.length, paidOn: on });
  });

  /** 전체 정산표 — 권리자별 · 곡별. 수식 주입을 막습니다(lib/csv). 실서비스는 XLSX */
  app.get(`${P}/royalty/:month/export.csv`, async (c) => {
    await h.admin(c, 'owner'); const d = await royaltyMonth(c.req.param('month'));
    const rows = [['권리자', '상품 코드', '곡명', '역할', '요율(%)', '부수', '판매액(원)', '지급액(원)']];
    for (const p of d.payees) {
      for (const l of p.lines) rows.push([p.name, l.code, l.title, l.role, l.rate, l.copies, l.sales, l.pay]);
      for (const x of p.adjustments) rows.push([p.name, '', `조정 — ${x.reason}`, '', '', '', '', x.amount]);
      if (p.carryIn < 0) rows.push([p.name, '', `이월 차감(${p.carryFrom}부터)`, '', '', '', '', p.carryIn]);
      if (p.carryOut < 0) rows.push([p.name, '', '다음 수익 달로 이월', '', '', '', '', p.carryOut]);
    }
    rows.push(['합계(지급)', '', '', '', '', d.totalCopies, '', d.totalPay]);
    return c.body(Buffer.from('﻿' + csvText(rows), 'utf8'), 200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(`저작권료_${ym(d.month)}.csv`)}` });
  });
  /** XLSX — 글자는 글자 칸으로만 넣으므로 수식으로 실행되지 않습니다 */
  const xlsx = async (c, name, sheets) => {
    const wb = new ExcelJS.Workbook();
    for (const [title, rows] of sheets) { const ws = wb.addWorksheet(title); rows.forEach((r) => ws.addRow(r.map((v) => (typeof v === 'number' ? v : String(v ?? ''))))); ws.getRow(1).font = { bold: true }; ws.columns.forEach((col) => { col.width = 16; }); }
    return c.body(Buffer.from(await wb.xlsx.writeBuffer()), 200, { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(name)}` });
  };
  const HEAD = ['상품 코드', '곡명', '역할', '요율(%)', '부수', '판매액(원)', '지급액(원)'];
  const lineRow = (l) => [l.code, l.title, l.role, l.rate, l.copies, l.sales, l.pay];
  app.get(`${P}/royalty/:month/export.xlsx`, async (c) => {
    await h.admin(c, 'owner'); const d = await royaltyMonth(c.req.param('month'));
    const sum = [['권리자', '역할', '곡 수', '부수', '곡별 합계(원)', '조정(원)', '이번 달 계산액(원)', '이월 차감(원)', '이월 시작 달', '지급액(원)', '다음 달로 이월(원)', '명세서 번호', '지급한 날'],
      ...d.payees.map((p) => [p.name, p.roles.join(' · '), p.songs, p.copies, p.linesPay, p.adjust, p.gross, p.carryIn, p.carryFrom || '', p.pay, p.carryOut, p.statement?.no || '', p.paidOn || '']),
      ['합계', '', '', d.totalCopies, '', '', d.totalGross, '', '', d.totalPay, '', '', ''],
      ...d.openCarries.map((x) => [x.name, '(이 달 판매 없음 · 이월 남음)', '', '', '', '', '', '', x.from, 0, x.amount, '', ''])];
    const det = [['권리자', ...HEAD], ...d.payees.flatMap((p) => p.lines.map((l) => [p.name, ...lineRow(l)]))];
    return xlsx(c, `저작권료_${ym(d.month)}.xlsx`, [['권리자별', sum], ['곡별', det]]);
  });
  app.get(`${P}/royalty/:month/payees/:id/statement.xlsx`, async (c) => {
    await h.admin(c, 'owner'); const d = await royaltyMonth(c.req.param('month')); const p = d.payees.find((x) => x.id === Number(c.req.param('id'))); if (!p) throw E.notFound('이 달 지급 내역이 없는 권리자입니다');
    const tail = [...p.adjustments.map((x) => [`조정 — ${x.reason}`, '', '', '', '', '', x.amount]), ['계산액', '', '', '', p.copies, '', p.gross], ...(p.carryIn < 0 ? [[`이월 차감(${p.carryFrom}부터)`, '', '', '', '', '', p.carryIn]] : []), ['지급액', '', '', '', '', '', p.pay], ...(p.carryOut < 0 ? [['다음 수익 달로 이월', '', '', '', '', '', p.carryOut]] : [])];
    return xlsx(c, `정산내역_${ym(d.month)}_${p.name}.xlsx`, [[p.name, [HEAD, ...p.lines.map(lineRow), ...tail]]]);
  });
  return { outbox };
}
