// 관리자 API — /api/admin/v1. 권한: viewer < manager < owner (A-01)
import { E, ApiError, hashPw, checkPw, maskName, maskEmail } from './core.mjs';
import { topMargins, WM_SAFE_TOP } from './pdf.mjs';
import { PDFDocument } from 'pdf-lib';
import { nameKey, newPayeeNames } from '../../lib/payee.mjs';
import { renderPreviews } from './more.mjs';
import { scoreFields, detailOut } from './catalog.mjs';
import { clefOf } from './customer.mjs';
/* C안 곡 그림의 음자리표 입력 — 'treble' | 'bass' | null(자동). 'auto' · 빈 값도 자동 (12/21) */
const clefIn = (v) => { if (v == null || v === '' || v === 'auto') return null; if (v === 'treble' || v === 'bass') return v; throw E.validation("음자리표는 'treble'(높은음) · 'bass'(낮은음) · 자동(null) 중 하나입니다", 'clef'); };
import { createHash, randomBytes } from 'node:crypto';

const P = '/api/admin/v1';
const slideCount = (t) => String(t).replace(/\r\n?/g, '\n').split(/\n\s*\n/).filter((b) => b.trim()).length;

export function adminRoutes(app, { db, cfg, adapters }, h) {
  const { storage, pg, mail } = adapters;

  // ── 로그인 — 5회 실패 시 30분 잠금 (A-04), 접속 기록 (A-03) ──
  app.post(`${P}/auth/login`, async (c) => {
    const { email, password } = await h.body(c);
    const [u] = await db.query('select * from admin_user where email=$1', [String(email || '')]);
    const log = (ok) => db.query('insert into admin_login_log(email,ok,ip,ua) values($1,$2,$3,$4)', [String(email || ''), ok, h.ip(c), c.req.header('user-agent') || null]);
    if (u && u.status !== 'active') { await log(false); throw E.auth(); }   // 초대만 받고 비밀번호를 안 정했거나, 사용 중지된 담당자 (A-06)
    if (u?.locked_until && new Date(u.locked_until) > new Date()) { await log(false); throw new ApiError(423, 'ADMIN_LOCKED', '로그인 5회 실패로 30분 동안 잠겼습니다'); }
    if (!u || !checkPw(String(password || ''), u.pw_hash)) {
      if (u) await db.query("update admin_user set fail_count = fail_count + 1, locked_until = case when fail_count + 1 >= 5 then now() + interval '30 minutes' else null end where id=$1", [u.id]);
      await log(false); throw E.auth();
    }
    await db.query('update admin_user set fail_count=0, locked_until=null, last_login_at=now() where id=$1', [u.id]); await log(true);
    await h.login(c, 'admin', u.id, 8 * 3600);
    return h.ok(c, { email: u.email, name: u.name, role: u.role });
  });
  app.post(`${P}/auth/logout`, async (c) => { await h.logout(c, 'admin'); return c.body(null, 204); });

  // ── 담당자 (A-06, 12/19) — 가입 화면 없음. 전체 권한(owner)이 초대하고, 받은 사람이 1회용 링크에서 비밀번호를 정합니다 ──
  const ROLES = ['owner', 'manager', 'viewer'];
  const ROLE_KO = { owner: '전체 권한', manager: '악보 등록 · 주문 조회', viewer: '조회만' };
  const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const tokenHash = (t) => createHash('sha256').update(String(t)).digest('hex');
  const adminOut = (u, me) => ({ id: u.id, name: u.name, email: u.email, role: u.role, status: u.status, isMe: u.id === me,
    invitedAt: u.created_at, lastLoginAt: u.last_login_at, inviteExpiresAt: u.invite_expires || null });
  const listAdmins = (me) => db.query(`select u.*, (select max(expires_at) from admin_invite i where i.admin_id=u.id and i.used_at is null and i.revoked_at is null and i.expires_at > now()) invite_expires
    from admin_user u order by case u.status when 'active' then 0 when 'invited' then 1 else 2 end, u.id`).then((rs) => rs.map((u) => adminOut(u, me)));
  /** 1회용 링크를 새로 만듭니다 — 같은 사람에게 남아 있던 링크는 모두 무효 */
  async function issueLink(q, a, u, kind) {
    await q.query('update admin_invite set revoked_at=now() where admin_id=$1 and used_at is null and revoked_at is null', [u.id]);
    const token = randomBytes(32).toString('base64url');
    const [i] = await q.query(`insert into admin_invite(admin_id,kind,token_hash,expires_at,created_by) values($1,$2,$3,now() + make_interval(hours => $4),$5) returning expires_at`, [u.id, kind, tokenHash(token), cfg.inviteHours, a.aid]);
    const link = `${cfg.adminUrl}#/invite?t=${token}`;
    const r = await mail.send({ to: u.email, subject: kind === 'invite' ? `[중앙아트 관리자] ${u.name} 님, 담당자로 초대되었습니다` : `[중앙아트 관리자] ${u.name} 님, 비밀번호를 다시 정해 주세요`,
      text: `${u.name} 님, 안녕하세요.\n${a.name} 님이 ${kind === 'invite' ? `중앙아트 관리자 화면에 「${ROLE_KO[u.role]}」 권한으로 초대했습니다` : '비밀번호 재설정을 요청했습니다'}.\n아래 링크에서 비밀번호를 정하면 바로 들어올 수 있습니다. 링크는 ${cfg.inviteHours}시간 동안, 한 번만 쓸 수 있습니다.\n${link}\n\n요청한 적이 없다면 이 메일은 무시해 주세요.` });
    return { expiresAt: i.expires_at, mailed: !!r.ok, ...(cfg.dev ? { devLink: link } : {}) };   // 링크 원문은 개발 모드에서만 돌려줍니다(시험용)
  }
  const oneAdmin = async (q, id) => { const [u] = await q.query('select * from admin_user where id=$1 for update', [id]); if (!u) throw E.notFound('없는 담당자입니다'); return u; };
  /** 전체 권한이 한 명도 안 남게 되는 변경은 막습니다 */
  const keepOwner = async (q, u) => { if (u.role !== 'owner' || u.status !== 'active') return; const [{ n }] = await q.query("select count(*)::int n from admin_user where role='owner' and status='active' and id<>$1", [u.id]); if (!n) throw E.conflict('LAST_OWNER', '전체 권한 담당자가 한 명은 있어야 합니다 — 다른 분을 먼저 전체 권한으로 바꿔 주세요'); };

  app.get(`${P}/admins`, async (c) => { const a = await h.admin(c, 'owner'); return h.ok(c, await listAdmins(a.aid)); });
  app.post(`${P}/admins`, async (c) => {
    const a = await h.admin(c, 'owner'); const b = await h.body(c);
    const name = String(b.name || '').trim(); const email = String(b.email || '').trim().toLowerCase(); const role = b.role || 'viewer';
    if (!name) throw E.validation('이름을 적어 주세요', 'name');
    if (!EMAIL.test(email)) throw E.validation('이메일 형식을 확인해 주세요', 'email');
    if (!ROLES.includes(role)) throw E.validation('권한은 owner · manager · viewer 중 하나입니다', 'role');
    const out = await db.tx(async (q) => {
      const [dup] = await q.query('select status from admin_user where lower(email)=$1', [email]);
      if (dup) throw E.conflict('IN_USE', dup.status === 'invited' ? '이미 초대한 이메일입니다 — 목록에서 「초대 다시 보내기」를 써 주세요' : '이미 등록된 이메일입니다');
      const [u] = await q.query("insert into admin_user(email,name,role,status,invited_by) values($1,$2,$3,'invited',$4) returning *", [email, name, role, a.aid]);
      await h.audit(q, a, `admin:${u.id}`, 'invite', null, { name, email, role });
      return { u, link: await issueLink(q, a, u, 'invite') };
    });
    return h.ok(c, { ...adminOut(out.u, a.aid), inviteExpiresAt: out.link.expiresAt, mailed: out.link.mailed, ...(out.link.devLink ? { devLink: out.link.devLink } : {}) }, 201);
  });
  /** 초대 다시 보내기(아직 비밀번호를 안 정한 분) · 비밀번호 재설정 메일(쓰는 중인 분) — 이전 링크는 무효 */
  app.post(`${P}/admins/:id{[0-9]+:resend}`, async (c) => {
    const a = await h.admin(c, 'owner'); const id = parseInt(c.req.param('id'), 10);
    const out = await db.tx(async (q) => {
      const u = await oneAdmin(q, id);
      if (u.status === 'disabled') throw E.rule('ADMIN_DISABLED', '사용 중지된 담당자입니다 — 먼저 다시 쓰기로 바꿔 주세요');
      const kind = u.status === 'invited' ? 'invite' : 'reset';
      await h.audit(q, a, `admin:${u.id}`, kind === 'invite' ? 'invite_resend' : 'password_reset', null, null);
      return { kind, ...(await issueLink(q, a, u, kind)) };
    });
    return h.ok(c, out);
  });
  app.patch(`${P}/admins/:id`, async (c) => {
    const a = await h.admin(c, 'owner'); const id = Number(c.req.param('id')); const b = await h.body(c);
    const out = await db.tx(async (q) => {
      const u = await oneAdmin(q, id); const next = { ...u };
      if ('name' in b) { next.name = String(b.name || '').trim(); if (!next.name) throw E.validation('이름을 적어 주세요', 'name'); }
      if ('role' in b) { if (!ROLES.includes(b.role)) throw E.validation('권한은 owner · manager · viewer 중 하나입니다', 'role'); next.role = b.role; }
      if ('status' in b) {
        if (!['active', 'disabled'].includes(b.status)) throw E.validation('상태는 active(쓰는 중) · disabled(사용 중지)입니다', 'status');
        if (b.status === 'active' && u.status === 'invited') throw E.rule('VALIDATION', '아직 비밀번호를 정하지 않은 분입니다 — 초대를 다시 보내 주세요');
        if (u.status !== 'invited') next.status = b.status;
      }
      if (id === a.aid && (next.role !== u.role || next.status !== u.status)) throw E.conflict('SELF', '내 권한과 상태는 직접 바꿀 수 없습니다 — 다른 전체 권한 담당자에게 부탁해 주세요');
      if (next.role !== u.role || next.status !== u.status) await keepOwner(q, u);
      await q.query('update admin_user set name=$2, role=$3, status=$4 where id=$1', [id, next.name, next.role, next.status]);
      if (next.role !== u.role || next.status !== u.status) await h.revokeAll(q, 'admin', id);   // 권한이 바뀌거나 중지되면 열려 있던 로그인을 바로 끊습니다
      if (next.status === 'disabled') await q.query('update admin_invite set revoked_at=now() where admin_id=$1 and used_at is null and revoked_at is null', [id]);
      await h.audit(q, a, `admin:${id}`, 'update', { name: u.name, role: u.role, status: u.status }, { name: next.name, role: next.role, status: next.status });
      return next;
    });
    return h.ok(c, adminOut(out, a.aid));
  });
  /** 지우기는 초대만 하고 아직 들어온 적 없는 분만 — 한 번이라도 쓴 분은 작업 기록이 남아 있어 「사용 중지」로 둡니다 */
  app.delete(`${P}/admins/:id`, async (c) => {
    const a = await h.admin(c, 'owner'); const id = Number(c.req.param('id'));
    await db.tx(async (q) => {
      const u = await oneAdmin(q, id);
      if (u.status !== 'invited') throw E.conflict('IN_USE', '한 번이라도 쓴 담당자는 지우지 않고 「사용 중지」로 둡니다 — 누가 무엇을 했는지 기록이 남아야 합니다');
      await q.query('delete from admin_invite where admin_id=$1', [id]); await q.query('delete from admin_user where id=$1', [id]);
      await h.audit(q, a, `admin:${id}`, 'invite_cancel', { name: u.name, email: u.email, role: u.role }, null);
    });
    return c.body(null, 204);
  });
  /** 초대 · 재설정 링크 확인 — 로그인 전에 부릅니다. 이름 · 이메일 · 권한만 보여 줍니다 */
  const liveLink = async (q, token, lock = false) => {
    const [i] = await q.query(`select i.*, u.name, u.email, u.role, u.status from admin_invite i join admin_user u on u.id=i.admin_id where i.token_hash=$1${lock ? ' for update of i' : ''}`, [tokenHash(token || '')]);
    if (!i) throw E.notFound('링크를 찾을 수 없습니다 — 메일의 링크를 그대로 열어 주세요');
    if (i.used_at) throw new ApiError(410, 'INVITE_USED', '이미 쓴 링크입니다 — 로그인 화면에서 들어와 주세요');
    if (i.revoked_at || new Date(i.expires_at) < new Date() || i.status === 'disabled') throw new ApiError(410, 'INVITE_EXPIRED', '기간이 지났거나 새 링크가 나간 링크입니다 — 담당자 관리자에게 다시 보내 달라고 해 주세요');
    return i;
  };
  app.get(`${P}/auth/invite`, async (c) => {
    const i = await liveLink(db, c.req.query('t'));
    return h.ok(c, { kind: i.kind, name: i.name, email: maskEmail(i.email), role: i.role, expiresAt: i.expires_at });
  });
  app.post(`${P}/auth/invite`, async (c) => {
    const b = await h.body(c); const pw = String(b.password || '');
    if (pw.length < 10 || !/[A-Za-z]/.test(pw) || !/\d/.test(pw)) throw E.validation('비밀번호는 10자 이상, 영문과 숫자를 함께 넣어 주세요', 'password');
    const u = await db.tx(async (q) => {
      const i = await liveLink(q, b.token, true);
      if (pw.toLowerCase().includes(i.email.split('@')[0].toLowerCase())) throw E.validation('비밀번호에 이메일 아이디를 넣지 말아 주세요', 'password');
      await q.query('update admin_invite set used_at=now() where id=$1', [i.id]);
      await q.query("update admin_user set pw_hash=$2, status='active', fail_count=0, locked_until=null where id=$1", [i.admin_id, hashPw(pw)]);
      await h.revokeAll(q, 'admin', i.admin_id);   // 재설정이면 다른 곳에 열려 있던 로그인을 끊습니다
      await h.audit(q, { aid: i.admin_id }, `admin:${i.admin_id}`, i.kind === 'invite' ? 'invite_accept' : 'password_set', null, null);
      return i;
    });
    await h.login(c, 'admin', u.admin_id, 8 * 3600);
    return h.ok(c, { email: u.email, name: u.name, role: u.role });
  });

  // ── 악보 ──
  const scoreOut = async (code) => {
    const [s] = await db.query('select s.*, l.text lyrics from score s left join score_lyrics l on l.score_code=s.code where s.code=$1', [code]); if (!s) throw E.notFound('없는 악보입니다');
    const rights = await db.query('select r.payee_id "payeeId", p.name, r.role, r.rate::float rate, r.note from score_right r join payee p on p.id=r.payee_id where r.score_code=$1 order by r.rate desc', [code]);
    return { code: s.code, title: s.title, arr: s.arr, book: s.book_code, cat: s.cat, voice: s.voice, acc: s.acc, season: s.season || [], level: s.level, clef: clefOf(s), clefSetting: s.clef ?? null, price: s.price, minCopies: s.min_copies, status: s.status, fileVersion: s.file_version, pages: s.pages, openPages: s.open_pages, ...detailOut(s, true), lyrics: s.lyrics || '', rights };
  };
  /** 악보 목록 — 찾기 · 상태 · 곡집 · '빠진 정보'. missing: 파일 · 절기 · 편성 · 권리자가 비어 있는 곡 (12/23 — 전: 전체를 조건 없이) */
  const MISS = { file: 's.file_version=0', season: "coalesce(array_length(s.season,1),0)=0", voice: "coalesce(s.voice,'')=''", rights: '(not s.no_royalty and not exists (select 1 from score_right r where r.score_code=s.code))' };
  app.get(`${P}/scores`, async (c) => {
    await h.admin(c); const w = []; const v = []; const q = String(c.req.query('q') || '').trim(); const { page, size, offset } = h.page(c); const ph = (x) => { v.push(x); return `$${v.length}`; };
    if (q) { const i = ph(`%${q.replace(/[\\%_]/g, '\\$&')}%`); w.push(`(s.title ilike ${i} or s.code ilike ${i} or s.arr ilike ${i} or b.name ilike ${i})`); }
    if (c.req.query('status')) w.push(`s.status=${ph(c.req.query('status'))}`); if (c.req.query('book')) w.push(c.req.query('book') === 'none' ? 's.book_code is null' : `s.book_code=${ph(c.req.query('book'))}`);
    const ms = c.req.query('missing'); if (ms) { if (ms !== 'any' && !MISS[ms]) throw E.validation('빠진 정보는 file · season · voice · rights · any입니다', 'missing'); w.push(ms === 'any' ? `(${Object.values(MISS).join(' or ')})` : MISS[ms]); }
    const from = `from score s left join book b on b.code=s.book_code ${w.length ? `where ${w.join(' and ')}` : ''}`; const [{ n }] = await db.query(`select count(*)::int n ${from}`, v);
    const rows = await db.query(`select s.code, s.title, s.arr, s.book_code book, b.name "bookName", s.cat, s.voice, s.season, s.price, s.min_copies "minCopies", s.status, s.file_version "fileVersion", s.updated_at "updatedAt",
      array_remove(array[${Object.entries(MISS).map(([k, x]) => `case when ${x} then '${k}' end`).join(',')}], null) missing,
      (select coalesce(sum(i.copies),0)::int from order_item i join orders o on o.order_no=i.order_no where i.score_code=s.code and i.status<>'refunded' and o.paid_at is not null) sold, (select count(*)::int from wishlist x where x.score_code=s.code) wish ${from} order by s.created_at desc, s.code limit ${size} offset ${offset}`, v);
    return h.ok(c, rows, 200, { total: n, page, size });
  });
  app.get(`${P}/scores/:code`, async (c) => { await h.admin(c); return h.ok(c, await scoreOut(c.req.param('code'))); });
  /* 절기 · 난이도 확인 (12/22) — 화면 입력칸은 있었는데 받는 곳이 없었습니다 */
  const facets = (b) => {
    if (b.season != null && !(Array.isArray(b.season) && b.season.every((x) => typeof x === 'string' && x))) throw E.validation('절기는 이름 목록으로 보내 주세요', 'season');
    if (b.level != null && ![1, 2, 3].includes(b.level)) throw E.validation('난이도는 1 · 2 · 3입니다', 'level');
  };
  app.post(`${P}/scores`, async (c) => {
    const a = await h.admin(c, 'manager'); const b = await h.body(c); facets(b); const more = scoreFields(b);
    if (!b.title) throw E.validation('곡명을 적어 주세요', 'title');
    // 12/20 — 상품코드 = JA + 곡집번호 3자리 + 순번 3자리(낱곡은 곡집번호 000). 기록: 전에는 곡집 코드 2자 + 숫자 5자리(JA52001)
    // 12/21 외부 검토 반영 — code를 비워 보내면 서버가 그 곡집의 다음 번호를 매깁니다(관리자 화면의 번호는 미리보기).
    //   두 사람이 동시에 등록해도 같은 번호가 나가지 않게, 넣을 때 겹치면 다음 번호로 다시 시도합니다. 번호를 직접 보내면 곡집과 앞자리가 맞아야 합니다.
    const book = b.book || null;
    if (book) { const [bk] = await db.query('select code from book where code=$1', [book]); if (!bk) throw E.validation('없는 곡집입니다', 'book'); }
    const pre = book || 'JA000';
    if (b.code) {
      if (!/^JA\d{6}$/.test(b.code)) throw E.validation('상품코드는 JA + 숫자 6자리입니다 (예: JA052001)', 'code');
      if (!b.code.startsWith(pre)) throw E.validation(book ? `이 곡집의 상품코드는 ${pre}로 시작합니다` : '곡집이 없는 낱곡은 JA000으로 시작합니다', 'code');
    }
    const clef = clefIn(b.clef);
    const vals = (code) => [code, book, b.title, b.arr || null, b.cat || null, b.voice || null, b.price ?? 1000, b.minCopies ?? 1, clef, b.acc || null, b.season || [], b.level ?? null];
    const put = async (code) => (await db.query('insert into score(code,book_code,title,arr,cat,voice,price,min_copies,clef,acc,season,level) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) on conflict (code) do nothing returning code', vals(code)))[0];
    let code = null;
    if (b.code) { if (!(await put(b.code))) throw E.conflict('IN_USE', '이미 있는 상품코드입니다'); code = b.code; }
    else {
      for (let i = 0; i < 5 && !code; i++) {
        const [{ n }] = await db.query('select coalesce(max(substr(code, 6)::int), 0) n from score where code like $1', [`${pre}%`]);
        if (n + 1 > 999) throw E.rule('CODE_FULL', `${pre} 번호를 다 썼습니다(999곡) — 곡집을 나눠 주세요`, 'code');
        if (await put(pre + String(n + 1).padStart(3, '0'))) code = pre + String(n + 1).padStart(3, '0');
      }
      if (!code) throw E.conflict('IN_USE', '번호를 매기지 못했습니다 — 잠시 뒤 다시 저장해 주세요');
    }
    if (more.length) await db.query(`update score set ${more.map(([col], i) => `${col}=$${i + 2}`).join(',')} where code=$1`, [code, ...more.map(([, v]) => v)]);
    await h.audit(db, a, `score:${code}`, 'create', null, { ...b, code });
    return h.ok(c, await scoreOut(code), 201);
  });
  app.patch(`${P}/scores/:code`, async (c) => {
    const a = await h.admin(c, 'manager'); const b = await h.body(c); const code = c.req.param('code'); const before = await scoreOut(code);
    if ('clef' in b) b.clef = clefIn(b.clef); facets(b);
    const map = { title: 'title', arr: 'arr', cat: 'cat', voice: 'voice', acc: 'acc', season: 'season', level: 'level', clef: 'clef', price: 'price', minCopies: 'min_copies', openPages: 'open_pages', book: 'book_code' }; const sets = []; const vals = [code];
    for (const k of Object.keys(map)) if (k in b) { vals.push(b[k]); sets.push(`${map[k]}=$${vals.length}`); }
    for (const [col, v] of scoreFields(b)) { vals.push(v); sets.push(`${col}=$${vals.length}`); }
    if (b.book) { const [bk] = await db.query('select 1 from book where code=$1', [b.book]); if (!bk) throw E.validation('없는 곡집입니다', 'book'); }   // 낱곡을 곡집에 넣어도 상품코드는 그대로 (12/21)
    if ('price' in b && !(Number.isInteger(b.price) && b.price >= 0)) throw E.validation('판매가를 확인해 주세요', 'price');
    if ('minCopies' in b && !(Number.isInteger(b.minCopies) && b.minCopies >= 1 && b.minCopies <= 999)) throw E.validation('최소 부수는 1~999입니다', 'minCopies');
    if (sets.length) await db.query(`update score set ${sets.join(',')}, updated_at=now() where code=$1`, vals);   // 가격을 바꿔도 이미 끝난 주문은 주문 때 단가 그대로 (R-03)
    await h.audit(db, a, `score:${code}`, 'update', before, b);
    return h.ok(c, await scoreOut(code));
  });
  app.post(`${P}/scores/:code/publish`, async (c) => {
    const a = await h.admin(c, 'manager'); const s = await scoreOut(c.req.param('code'));
    if (!s.fileVersion) throw E.rule('VALIDATION', '악보 PDF를 먼저 올려 주세요', 'file');     // 판매 시작에 필요한 3가지: PDF · 곡명 · 판매가
    await db.query("update score set status='on_sale', updated_at=now() where code=$1", [s.code]); await h.audit(db, a, `score:${s.code}`, 'publish');
    return h.ok(c, await scoreOut(s.code));
  });
  app.post(`${P}/scores/:code/stop`, async (c) => {
    const a = await h.admin(c, 'manager'); const code = c.req.param('code'); await scoreOut(code);
    await db.query("update score set status='stopped' where code=$1", [code]); await h.audit(db, a, `score:${code}`, 'stop');   // 이미 산 사람의 악보함에는 그대로 남습니다 (P-04)
    return h.ok(c, await scoreOut(code));
  });
  app.delete(`${P}/scores/:code`, async (c) => {
    const a = await h.admin(c, 'manager'); const code = c.req.param('code'); await scoreOut(code);
    const [sold] = await db.query('select 1 from order_item where score_code=$1 limit 1', [code]);
    if (sold) throw E.conflict('SCORE_HAS_SALES', '판매 이력이 있어 지울 수 없습니다 — 판매중지를 써 주세요');
    // 장바구니 · 관심에 담긴 곡도 함께 지웁니다 (12/19 — 전: FK 오류로 500)
    await db.tx(async (q) => { for (const t of ['cart_item', 'wishlist', 'score_right', 'score_lyrics', 'score_file']) await q.query(`delete from ${t} where score_code=$1`, [code]); await q.query('delete from score where code=$1', [code]); await h.audit(q, a, `score:${code}`, 'delete'); });
    return c.body(null, 204);
  });
  /** PDF 올리기 · 교체 — 본문이 PDF 그대로(개발용 간소화. 실서비스는 임시 주소로 올린 뒤 uploadId로 연결) */
  app.post(`${P}/scores/:code/file`, async (c) => {
    const a = await h.admin(c, 'manager'); const code = c.req.param('code'); const s = await scoreOut(code);
    let bytes; let reason = c.req.query('reason') || null; let notify = c.req.query('notify') === '1';
    if ((c.req.header('content-type') || '').includes('json')) {   // 문서의 방식: 임시 주소로 올린 뒤 uploadId로 연결
      const b = await h.body(c); const [u] = await db.query('select * from upload where id=$1 and not used', [String(b.uploadId || '')]); if (!u) throw E.validation('올린 파일을 찾을 수 없습니다', 'uploadId');
      try { bytes = await storage.get(u.storage_key); } catch { throw E.validation('파일이 아직 올라오지 않았습니다', 'uploadId'); }
      await db.query('update upload set used=true where id=$1', [u.id]); reason = b.reason || null; notify = b.notifyBuyers === true;
    } else bytes = Buffer.from(await c.req.arrayBuffer());   // 개발용: 본문에 PDF 그대로
    if (s.fileVersion > 0 && !reason) throw E.validation('교체 사유를 골라 주세요', 'reason');   // 교체는 사유가 필요합니다 (P-05)
    if (bytes.length > 20 * 1024 * 1024) throw E.rule('FILE_REJECTED', '20MB를 넘는 파일입니다');
    let doc; try { doc = await PDFDocument.load(bytes); } catch { throw E.rule('FILE_REJECTED', 'PDF를 열 수 없습니다 — 암호가 걸려 있거나 손상된 파일입니다'); }
    const version = s.fileVersion + 1; const key = `scores/${code}/v${version}.pdf`;
    await storage.put(key, bytes);
    await db.tx(async (q) => {
      await q.query('insert into score_file(score_code,version,storage_key,pages,reason,notify,by_admin) values($1,$2,$3,$4,$5,$6,$7)', [code, version, key, doc.getPageCount(), reason, notify, a.aid]);
      await q.query('update score set file_version=$2, pages=$3, updated_at=now() where code=$1', [code, version, doc.getPageCount()]);   // 다음 발급부터 새 파일. 지난 버전은 영구 보관 (P-05~07)
      await h.audit(q, a, `score:${code}`, 'file', { version: s.fileVersion }, { version });
    });
    const open = (await db.query('select open_pages from score where code=$1', [code]))[0].open_pages.filter((n) => n <= doc.getPageCount());
    await renderPreviews(storage, code, version, bytes, open);   // 공개 면 그림을 미리 만들어 둡니다
    /* 위 여백 — 워터마크 띠(위에서 15~22pt) 아래 5pt 안에 악보 내용이 있으면 겹칠 수 있다고 알립니다. 막지는 않고 경고만 (12/20) */
    const tm = await topMargins(bytes).catch(() => null);
    const tight = tm ? tm.filter((x) => x.top !== null && x.top < WM_SAFE_TOP).map((x) => x.page) : null;
    const marginCheck = { k: '위 여백(워터마크 자리)', ok: tight ? tight.length === 0 : null, pages: tight || [],
      note: tight === null ? '검사 도구가 없어 건너뜀' : tight.length ? `${tight.join(' · ')}면은 위쪽 ${Math.round(WM_SAFE_TOP / 2.83)}mm 안에 악보 내용이 있어 워터마크와 겹칠 수 있습니다 — 여백을 넓힌 파일로 바꿔 주세요` : '모든 면 위쪽이 비어 있습니다' };
    return h.ok(c, { version, pages: doc.getPageCount(), checks: [{ k: 'PDF 열림', ok: true }, { k: '20MB 이하', ok: true }, marginCheck] });
  });
  app.put(`${P}/scores/:code/lyrics`, async (c) => {
    const a = await h.admin(c, 'manager'); const code = c.req.param('code'); await scoreOut(code); const text = String((await h.body(c)).text || '').trim();
    if (!text) await db.query('delete from score_lyrics where score_code=$1', [code]);
    else await db.query('insert into score_lyrics(score_code,text,slides,updated_by) values($1,$2,$3,$4) on conflict (score_code) do update set text=excluded.text, slides=excluded.slides, updated_by=excluded.updated_by, at=now()', [code, text, slideCount(text), a.aid]);
    return h.ok(c, { slides: text ? slideCount(text) : 0 });
  });
  /** 곡의 권리자 — 명단에 없는 이름은 '연락처 필요'로 새로 만듭니다 (S-12) */
  app.put(`${P}/scores/:code/rights`, async (c) => {
    const a = await h.admin(c, 'manager'); const code = c.req.param('code'); await scoreOut(code); const { rights = [] } = await h.body(c);
    for (const [i, r] of rights.entries()) { if (!String(r.name || '').trim()) throw E.validation('이름을 적어 주세요', `rights[${i}].name`); if (!(r.rate >= 0 && r.rate <= 100)) throw E.validation('요율은 0~100입니다', `rights[${i}].rate`); }
    const newPayees = await db.tx(async (q) => {
      const all = (await q.query('select coalesce(merged_into, id) id, name, name_key from payee'));   // 합쳐진 이름으로 적으면 합친 분에게 붙입니다 (12/23)
      const fresh = newPayeeNames(rights.map((r) => r.name), all.map((p) => p.name));
      for (const n of fresh) { const [p] = await q.query("insert into payee(name,name_key,source) values($1,$2,'score') returning id, name, name_key", [n, nameKey(n)]); all.push(p); await q.query('insert into payee_log(payee_id,name,what,by_admin) values($1,$2,$3,$4)', [p.id, n, '악보 등록에서 새로 생김', a.aid]); }
      await q.query('delete from score_right where score_code=$1', [code]);
      for (const r of rights) await q.query('insert into score_right(score_code,payee_id,role,rate,note) values($1,$2,$3,$4,$5)', [code, all.find((p) => p.name_key === nameKey(r.name)).id, r.role, r.rate, r.note || null]);
      await h.audit(q, a, `score:${code}`, 'rights', null, rights);
      return fresh;
    });
    return h.ok(c, { rights: (await scoreOut(code)).rights, newPayees });
  });

  // ── 주문 · 환불 ──
  app.get(`${P}/orders`, async (c) => {
    await h.admin(c);   // 이름 · 이메일은 서버가 가려서 내려줍니다 (M-08)
    // 찾기 · 쪽 나누기 (12/19 UX 검토) — q: 주문번호(일부) · 이메일 · 이름(정확히) · 휴대폰 뒤 4자리, status: 주문 상태. 결과는 가려서
    const q = String(c.req.query('q') || '').trim(); const st = c.req.query('status'); const { page, size, offset } = h.page(c); const w = []; const p = [];
    if (q) { p.push(q); const i = p.length; w.push(/^\d{4}$/.test(q) ? `m.phone like '%' || $${i}` : /^\d{8}-?\d*$/.test(q) ? `o.order_no like $${i} || '%'` : `(lower(coalesce(o.buyer_email, m.email))=lower($${i}) or coalesce(o.buyer_name, m.name)=$${i})`); }
    if (st) { p.push(st); w.push(`o.status=$${p.length}`); }
    const where = w.length ? `where ${w.join(' and ')}` : '';
    const [{ n }] = await db.query(`select count(*)::int n from orders o join member m on m.id=o.member_id ${where}`, p);
    const rows = await db.query(`select o.order_no, o.status, o.amount, o.paid_at, coalesce(o.buyer_name, m.name) as name, coalesce(o.buyer_email, m.email) as email from orders o join member m on m.id=o.member_id ${where} order by o.created_at desc limit ${size} offset ${offset}`, p);
    return h.ok(c, rows.map((o) => ({ orderNo: o.order_no, status: o.status, amount: o.amount, paidAt: o.paid_at, buyer: maskName(o.name), email: maskEmail(o.email) })), 200, { total: n, page, size });
  });
  /** 환불 (owner) — 순서를 지킵니다 (F-05): ① PG 취소 → ② 성공 확인 → ③ 주문 상태 → ④ 악보함 권한 회수 → ⑤ 사본 폐기 */
  app.post(`${P}/orders/:orderNo/refunds`, async (c) => {
    const a = await h.admin(c, 'owner'); const b = await h.body(c); const orderNo = c.req.param('orderNo');
    const key = c.req.header('idempotency-key'); if (!key) throw E.validation('Idempotency-Key 헤더가 필요합니다');
    const [dup] = await db.query('select response from idempotency where scope=$1 and key=$2', [`refund:${orderNo}`, key]); if (dup) return h.ok(c, dup.response, 201);
    if (!['normal', 'defect'].includes(b.kind)) throw E.validation('환불 종류를 골라 주세요', 'kind');
    // ⓪ 잠그고 선점 — 주문 · 곡을 잠근 뒤 대상 곡을 refunding(다운로드 막힘)으로 바꿉니다. 동시에 두 번 눌러도 PG 취소는 한 번 (12/19 검토 반영)
    const pre = await db.tx(async (q) => {
      const [o] = await q.query('select * from orders where order_no=$1 for update', [orderNo]); if (!o) throw E.notFound('없는 주문입니다');
      if (!['paid', 'partially_refunded'].includes(o.status)) throw E.rule('REFUND_NOT_ALLOWED', '결제 완료된 주문만 환불할 수 있습니다');
      const items = await q.query("select i.*, exists(select 1 from issue x where x.order_item_id=i.id) downloaded from order_item i where i.order_no=$1 and i.id = any($2) and i.status='active' for update", [orderNo, b.itemIds || []]);
      if (!items.length || items.length !== (b.itemIds || []).length) throw E.conflict('REFUND_IN_PROGRESS', '환불할 곡을 확인해 주세요 — 이미 환불했거나 환불 중인 곡이 있습니다');   // 곡 단위만 (F-04)
      if (b.kind === 'normal') {
        if (Date.now() - new Date(o.paid_at).getTime() > 7 * 86400e3) throw E.rule('REFUND_NOT_ALLOWED', '결제일로부터 7일이 지났습니다');           // F-01
        if (items.some((i) => i.downloaded)) throw E.rule('REFUND_NOT_ALLOWED', '다운로드한 곡은 환불할 수 없습니다 — 파일 하자면 하자 환불로 처리해 주세요'); // F-02 · F-03
      }
      await q.query("update order_item set status='refunding' where id = any($1)", [b.itemIds]);
      return { o, amount: items.reduce((s, i) => s + i.amount, 0) };
    });
    const { o, amount } = pre;
    let r; try { r = await pg.cancel({ tid: o.pg_tid, amount, reason: b.reason || b.kind }); } catch { r = { ok: false }; }                 // ①
    if (!r.ok) {                                                                                                                            // ② 실패면 곡을 되돌립니다
      await db.query("update order_item set status='active' where id = any($1) and status='refunding'", [b.itemIds]);
      await db.query("insert into refund(order_no,item_ids,amount,kind,reason,status,by_admin) values($1,$2,$3,$4,$5,'failed',$6)", [orderNo, b.itemIds, amount, b.kind, b.reason || null, a.aid]);
      throw new ApiError(502, 'PG_ERROR', '결제사에서 취소가 되지 않았습니다 — 주문은 그대로입니다');
    }
    const keys = await db.query('select storage_key from issue where order_item_id = any($1)', [b.itemIds]);
    const out = await db.tx(async (q) => {
      await q.query("update order_item set status='refunded', refunded_at=now() where id = any($1)", [b.itemIds]);                          // ④
      const [{ n }] = await q.query("select count(*)::int n from order_item where order_no=$1 and status<>'refunded'", [orderNo]);
      const status = n ? 'partially_refunded' : 'refunded';
      await q.query('update orders set status=$2, refunded_at=now() where order_no=$1', [orderNo, status]);                                 // ③
      await q.query("update refund_request set status='done' where order_no=$1 and status='requested' and item_ids && $2::int[]", [orderNo, b.itemIds]);   // 환불한 곡과 겹치는 요청만 처리됨 (12/19 — 전: 그 주문의 요청 전부)
      await q.query("insert into refund(order_no,item_ids,amount,kind,reason,pg_cancel_tid,status,by_admin) values($1,$2,$3,$4,$5,$6,'done',$7)", [orderNo, b.itemIds, amount, b.kind, b.reason || null, r.cancelTid, a.aid]);
      const res = { orderNo, amount, kind: b.kind, pgCancelTid: r.cancelTid, status: 'done', orderStatus: status };
      await q.query('insert into idempotency(scope,key,response) values($1,$2,$3)', [`refund:${orderNo}`, key, JSON.stringify(res)]);
      await h.audit(q, a, `order:${orderNo}`, 'refund', null, res);
      return res;
    });
    for (const k of keys) await storage.del(k.storage_key);                                                                                // ⑤
    return h.ok(c, out, 201);
  });

}

/** 관리자 계정 만들기 — 시드 · 운영 초기 설정에서 씁니다 */
export const createAdmin = (db, { email, name, password, role }) =>
  db.query('insert into admin_user(email,name,pw_hash,role) values($1,$2,$3,$4) on conflict (email) do nothing', [email, name, hashPw(password), role]);
