// 관리자 API — /api/admin/v1. 권한: viewer < manager < owner (A-01)
import { E, ApiError, hashPw, checkPw, encPii, decPii, maskName, maskEmail } from './core.mjs';
import { statementPdf, protect, topMargins, WM_SAFE_TOP } from './pdf.mjs';
import { PDFDocument } from 'pdf-lib';
import { computeRoyalty } from '../../lib/royalty.mjs';
import { nameKey, isEmail, isBirth6, contactState, newPayeeNames } from '../../lib/payee.mjs';
import { csvText, parseCsv } from '../../lib/csv.mjs';
import { zipBytes } from '../../lib/zip.mjs';
import { renderPreviews } from './more.mjs';
import { clefOf } from './customer.mjs';
/* C안 곡 그림의 음자리표 입력 — 'treble' | 'bass' | null(자동). 'auto' · 빈 값도 자동 (12/21) */
const clefIn = (v) => { if (v == null || v === '' || v === 'auto') return null; if (v === 'treble' || v === 'bass') return v; throw E.validation("음자리표는 'treble'(높은음) · 'bass'(낮은음) · 자동(null) 중 하나입니다", 'clef'); };
import ExcelJS from 'exceljs';
import { createHash, randomBytes } from 'node:crypto';

const P = '/api/admin/v1';
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const COMPANY = '중앙아트 J&A MUSIC';
/** KST 그달 [1일 0시, 다음 달 1일 0시) — timestamptz 범위 */
export const kstMonthRange = (m) => { const [y, mo] = m.split('-').map(Number); const ny = mo === 12 ? y + 1 : y; const nm = mo === 12 ? 1 : mo + 1; return [`${m}-01T00:00:00+09:00`, `${ny}-${String(nm).padStart(2, '0')}-01T00:00:00+09:00`]; };
const ym = (m) => `${m.slice(0, 4)}년${m.slice(5)}월`;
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
    return { code: s.code, title: s.title, arr: s.arr, book: s.book_code, cat: s.cat, voice: s.voice, acc: s.acc, season: s.season || [], level: s.level, clef: clefOf(s), clefSetting: s.clef ?? null, price: s.price, minCopies: s.min_copies, status: s.status, fileVersion: s.file_version, pages: s.pages, lyrics: s.lyrics || '', rights };
  };
  app.get(`${P}/scores`, async (c) => { await h.admin(c); return h.ok(c, await db.query('select code, title, price, min_copies "minCopies", status, file_version "fileVersion" from score order by created_at desc, code')); });
  app.get(`${P}/scores/:code`, async (c) => { await h.admin(c); return h.ok(c, await scoreOut(c.req.param('code'))); });
  /* 절기 · 난이도 확인 (12/22) — 화면 입력칸은 있었는데 받는 곳이 없었습니다 */
  const facets = (b) => {
    if (b.season != null && !(Array.isArray(b.season) && b.season.every((x) => typeof x === 'string' && x))) throw E.validation('절기는 이름 목록으로 보내 주세요', 'season');
    if (b.level != null && ![1, 2, 3].includes(b.level)) throw E.validation('난이도는 1 · 2 · 3입니다', 'level');
  };
  app.post(`${P}/scores`, async (c) => {
    const a = await h.admin(c, 'manager'); const b = await h.body(c); facets(b);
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
    await h.audit(db, a, `score:${code}`, 'create', null, { ...b, code });
    return h.ok(c, await scoreOut(code), 201);
  });
  app.patch(`${P}/scores/:code`, async (c) => {
    const a = await h.admin(c, 'manager'); const b = await h.body(c); const code = c.req.param('code'); const before = await scoreOut(code);
    if ('clef' in b) b.clef = clefIn(b.clef); facets(b);
    const map = { title: 'title', arr: 'arr', cat: 'cat', voice: 'voice', acc: 'acc', season: 'season', level: 'level', clef: 'clef', price: 'price', minCopies: 'min_copies', openPages: 'open_pages' }; const sets = []; const vals = [code];
    for (const k of Object.keys(map)) if (k in b) { vals.push(b[k]); sets.push(`${map[k]}=$${vals.length}`); }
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
      const all = await q.query('select id, name, name_key from payee');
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

  // ── 권리자 (S-12) — owner만 ──
  const payeeOut = (p) => ({ id: p.id, name: p.name, kind: p.kind || 'person', email: p.email, hasBirth: !!p.birth_enc, status: p.status, memo: p.memo, source: p.source, songs: p.songs ?? 0,
    contact: contactState({ status: p.status, email: p.email, hasBirth: !!p.birth_enc, kind: p.kind }) });   // 생년월일 값은 내려주지 않습니다
  const PAYEES = 'select p.*, (select count(*)::int from score_right r where r.payee_id=p.id) songs from payee p';
  const plog = (q, a, p, what) => q.query('insert into payee_log(payee_id,name,what,by_admin) values($1,$2,$3,$4)', [p.id, p.name, what, a.aid]);
  const onePayee = async (id) => { const [p] = await db.query(`${PAYEES} where p.id=$1`, [Number(id) || 0]); if (!p) throw E.notFound('없는 권리자입니다'); return p; };
  const checkContact = (b) => { if (b.email && !isEmail(b.email)) throw E.validation('이메일 주소 형식을 확인해 주세요', 'email'); if (b.birth && !isBirth6(b.birth)) throw E.validation('생년월일은 숫자 6자리로 적어 주세요', 'birth'); };

  app.get(`${P}/payees`, async (c) => {
    await h.admin(c, 'owner'); let rows = (await db.query(`${PAYEES} order by p.name`)).map(payeeOut);
    if (c.req.query('need')) rows = rows.filter((p) => p.contact.startsWith('need'));
    return h.ok(c, rows.sort((x, y) => Number(y.contact.startsWith('need')) - Number(x.contact.startsWith('need'))));
  });
  app.post(`${P}/payees`, async (c) => {
    const a = await h.admin(c, 'owner'); const b = await h.body(c); const name = String(b.name || '').trim();
    if (!name) throw E.validation('이름을 적어 주세요', 'name'); checkContact(b);
    const [dup] = await db.query('select name from payee where name_key=$1', [nameKey(name)]);
    if (dup) throw E.conflict('PAYEE_DUPLICATE', `‘${dup.name}’ 님이 이미 있습니다 — 목록에서 수정해 주세요`);
    const [p] = await db.query("insert into payee(name,name_key,email,birth_enc,memo,source) values($1,$2,$3,$4,$5,'manual') returning *", [name, nameKey(name), b.email || null, b.birth ? encPii(cfg.piiKey, b.birth) : null, b.memo || '']);
    await plog(db, a, p, '직접 추가');
    return h.ok(c, payeeOut(p), 201);
  });
  app.patch(`${P}/payees/:id`, async (c) => {
    const a = await h.admin(c, 'owner'); const b = await h.body(c); const p = await onePayee(c.req.param('id')); checkContact(b);
    await db.tx(async (q) => {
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
    const [used] = await db.query('select 1 from score_right where payee_id=$1 union all select 1 from statement_send where payee_id=$1 union all select 1 from royalty_line where payee_id=$1 limit 1', [p.id]);
    if (used) throw E.conflict('PAYEE_HAS_HISTORY', '맡은 곡이나 보낸 명세서가 있어 지울 수 없습니다 — 중지로 바꿔 주세요');
    await db.tx(async (q) => { await plog(q, a, p, '지움'); await q.query('delete from payee where id=$1', [p.id]); });
    return c.body(null, 204);
  });
  /** 같은 사람 합치기 — 맡은 곡과 비어 있는 연락처를 옮기고 원래 것은 없앱니다. 확정된 달의 금액은 바뀌지 않습니다 */
  app.post(`${P}/payees/:id{[0-9]+:merge}`, async (c) => {
    const a = await h.admin(c, 'owner'); const from = await onePayee(parseInt(c.req.param('id'), 10)); const into = await onePayee((await h.body(c)).intoId);
    if (from.id === into.id) throw E.validation('다른 권리자를 골라 주세요', 'intoId');
    const moved = await db.tx(async (q) => {
      await q.query('delete from score_right a using score_right b where a.payee_id=$1 and b.payee_id=$2 and a.score_code=b.score_code and a.role=b.role', [from.id, into.id]);
      const r = await q.query('update score_right set payee_id=$2 where payee_id=$1 returning 1', [from.id, into.id]);
      await q.query('update payee set email=coalesce(email,$2), birth_enc=coalesce(birth_enc,$3) where id=$1', [into.id, from.email, from.birth_enc]);
      for (const t of ['statement_send', 'royalty_line']) await q.query(`update ${t} set payee_id=$2 where payee_id=$1`, [from.id, into.id]);
      await plog(q, a, into, `‘${from.name}’과 합침 — 곡 ${r.length}개를 옮김`); await q.query('delete from payee where id=$1', [from.id]);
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
        const [p] = await q.query('select * from payee where name_key=$1', [nameKey(name)]);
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

  // ── 저작권료 (S-04~08 · S-10~12) — owner만 ──
  /** 그 달 곡별 순판매 — 결제된 달에 더하고, 환불은 환불이 일어난 달에 뺍니다 (S-06) */
  async function monthSales(month) {
    const rows = await db.query(`
      select score_code code, sum(copies)::int copies, sum(amount)::int amount from (
        select i.score_code, i.copies, i.amount from order_item i join orders o on o.order_no=i.order_no
          where o.paid_at >= $1 and o.paid_at < $2
        union all
        select i.score_code, -i.copies, -i.amount from order_item i
          where i.refunded_at >= $1 and i.refunded_at < $2
      ) t group by score_code`, kstMonthRange(month));   // 인덱스를 타는 범위 조건 — KST 그달 1일 0시 ~ 다음 달 1일 0시 (12/19)
    return Object.fromEntries(rows.map((r) => [r.code, { copies: r.copies, amount: r.amount }]));
  }
  async function royaltyMonth(month) {
    if (!MONTH.test(month)) throw E.validation('정산 월은 2026-10 형식입니다', 'month');
    const [rm] = await db.query('select * from royalty_month where month=$1', [month]);
    const payees = await db.query(PAYEES); let rows; let totals;
    if (rm?.status === 'confirmed') {            // 확정된 달은 그때 복사해 둔 값만 봅니다
      const lines = await db.query('select * from royalty_line where month=$1', [month]); const by = new Map();
      for (const l of lines) { const p = by.get(l.payee_id) || { payeeId: l.payee_id, name: l.payee_name, roles: [], lines: [], copies: 0, pay: 0 }; if (!p.roles.includes(l.role)) p.roles.push(l.role); p.lines.push({ code: l.score_code, title: l.title, role: l.role, rate: Number(l.rate), copies: l.copies, sales: l.sales, pay: l.pay }); p.copies += l.copies; p.pay += l.pay; by.set(l.payee_id, p); }
      rows = [...by.values()].sort((x, y) => y.pay - x.pay); totals = { totalCopies: rm.total_copies, totalPay: rm.total_pay };
      // 이월 상계(12/19) — 확정 때 적어 둔 결과를 그대로 씁니다. 12/19 전에 확정한 달은 기록이 없어 이월 0으로 봅니다
      const rp = await db.query('select * from royalty_payee where month=$1', [month]);
      for (const p of rows) { const r = rp.find((x) => x.payee_id === p.payeeId); p.gross = p.pay; p.carryIn = r ? r.carry_in : 0; p.carryFrom = r ? r.carry_from : null; p.carryOut = r ? r.carry_out : 0; p.pay = r ? r.net_pay : Math.max(0, p.pay); }
    } else {
      const sales = await monthSales(month);
      const rr = await db.query('select r.score_code, r.role, r.rate::float rate, p.id, p.name, s.title from score_right r join payee p on p.id=r.payee_id join score s on s.code=r.score_code');
      const rights = {}; const titles = {}; const ids = {};
      for (const r of rr) { (rights[r.score_code] ||= []).push({ role: r.role, name: r.name, rate: r.rate }); titles[r.score_code] = r.title; ids[r.name] = r.id; }
      const calc = computeRoyalty(sales, rights, () => 0);
      rows = calc.payees.map((p) => ({ payeeId: ids[p.name], name: p.name, roles: p.roles, lines: p.lines.map((l) => ({ ...l, title: titles[l.code] })), copies: p.copies, pay: p.pay }));
      // 이월 상계(12/19, S-13) — 지난 확정 달에서 넘어온 마이너스를 이번 달 계산액에 더합니다.
      //   더한 값이 0보다 크면 그만큼 지급하고 이월은 끝, 0 이하면 지급 0원 · 그 값을 다음 수익 달로 넘깁니다
      const carry = await carriesBefore(month);
      for (const p of rows) { const c0 = carry.get(p.payeeId); const net = p.pay + (c0 ? c0.amount : 0);
        Object.assign(p, { gross: p.pay, carryIn: c0 ? c0.amount : 0, carryFrom: c0 ? c0.from : null, pay: Math.max(0, net), carryOut: Math.min(0, net) }); }
      totals = { totalCopies: calc.totalCopies, totalPay: rows.reduce((s, p) => s + p.pay, 0) };
    }
    const sends = await db.query('select distinct on (payee_id) payee_id, status, to_email, error, at from statement_send where month=$1 order by payee_id, id desc', [month]);
    // 이 달에 판매가 없어 표에 없지만 아직 갚지 못한 이월이 남은 권리자 — 잊히지 않게 따로 보여 줍니다
    const open = [...(await carriesBefore(month, true)).entries()].filter(([id]) => !rows.some((p) => p.payeeId === id))
      .map(([id, c0]) => ({ id, name: (payees.find((x) => x.id === id) || {}).name || c0.name, amount: c0.amount, from: c0.from }));
    return { month, status: rm?.status || 'draft', ...totals, totalGross: rows.reduce((s, p) => s + p.gross, 0), openCarries: open, payees: rows.map((p) => {
      const info = payees.find((x) => x.id === p.payeeId); const s = sends.find((x) => x.payee_id === p.payeeId);
      return { id: p.payeeId, name: p.name, roles: p.roles, songs: p.lines.length, copies: p.copies, pay: p.pay, gross: p.gross, carryIn: p.carryIn, carryFrom: p.carryFrom, carryOut: p.carryOut, lines: p.lines,
        contact: info ? payeeOut(info).contact : 'need_email', send: s ? { status: s.status, to: s.to_email, error: s.error, at: s.at } : null };
    }) };
  }
  /** 그 달보다 앞선 확정 달에서 넘어온, 아직 갚지 못한 이월(음수) — 권리자마다 가장 최근 확정 기록 한 줄을 봅니다.
      upTo=true면 그 달 자신도 포함(확정한 달을 볼 때 "이 달 뒤에 남은 이월") */
  async function carriesBefore(month, upTo = false) {
    const rs = await db.query(`select distinct on (rp.payee_id) rp.payee_id, rp.month, rp.carry_out, rp.carry_from, p.name from royalty_payee rp left join payee p on p.id=rp.payee_id
      where rp.month ${upTo ? '<=' : '<'} $1 order by rp.payee_id, rp.month desc`, [month]);
    return new Map(rs.filter((r) => r.carry_out < 0).map((r) => [r.payee_id, { amount: r.carry_out, from: r.carry_from || r.month, name: r.name }]));
  }
  async function confirmMonth(q, a, month, data) {
    // 이월은 앞 달에서 뒤 달로만 흐릅니다 — 뒤 달이 이미 확정됐으면 앞 달을 확정할 수 없습니다 (12/19)
    const [later] = await q.query("select month from royalty_month where month > $1 and status='confirmed' order by month limit 1", [month]);
    if (later) throw E.conflict('MONTH_ORDER', `${later.month}이(가) 이미 확정되어 그보다 앞 달은 확정할 수 없습니다 — 이월 상계 순서가 틀어집니다`);
    await q.query("insert into royalty_month(month,status,total_copies,total_pay,confirmed_by,confirmed_at) values($1,'confirmed',$2,$3,$4,now())", [month, data.totalCopies, data.totalPay, a.aid]);
    for (const p of data.payees) for (const l of p.lines) await q.query('insert into royalty_line(month,payee_id,payee_name,score_code,title,role,rate,copies,sales,pay) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)', [month, p.id, p.name, l.code, l.title, l.role, l.rate, l.copies, l.sales, l.pay]);
    for (const p of data.payees) {
      // 권리자별 결과를 남깁니다: 계산액 · 받은 이월 · 지급액 · 넘긴 이월. 이월이 생기거나 갚아지면 감사 기록에도 남깁니다
      const from = p.carryOut < 0 ? (p.carryIn < 0 ? p.carryFrom : month) : null;
      await q.query('insert into royalty_payee(month,payee_id,gross,carry_in,carry_from,net_pay,carry_out) values($1,$2,$3,$4,$5,$6,$7)', [month, p.id, p.gross, p.carryIn, p.carryIn < 0 ? p.carryFrom : null, p.pay, p.carryOut]);
      if (p.carryIn < 0 || p.carryOut < 0) await h.audit(q, a, `payee:${p.id}`, 'royalty_carry', { month, carryIn: p.carryIn, from: p.carryFrom }, { gross: p.gross, pay: p.pay, carryOut: p.carryOut, carryFrom: from });
      if (p.carryOut < 0) await plog(q, a, p, `${month} 저작권료 ${p.gross.toLocaleString('ko-KR')}원${p.carryIn < 0 ? `(이월 ${p.carryIn.toLocaleString('ko-KR')}원 포함)` : ''} — 지급 없음, ${(-p.carryOut).toLocaleString('ko-KR')}원을 다음 수익 달에서 뺍니다`);
      else if (p.carryIn < 0) await plog(q, a, p, `${month} 저작권료에서 ${p.carryFrom}부터 넘어온 ${(-p.carryIn).toLocaleString('ko-KR')}원을 뺐습니다 — 지급 ${p.pay.toLocaleString('ko-KR')}원, 이월 끝`);
    }
    await h.audit(q, a, `royalty:${month}`, 'confirm', null, { totalPay: data.totalPay });
  }
  app.get(`${P}/royalty/:month`, async (c) => { await h.admin(c, 'owner'); return h.ok(c, await royaltyMonth(c.req.param('month'))); });
  app.post(`${P}/royalty/:month/confirm`, async (c) => {
    const a = await h.admin(c, 'owner'); const month = c.req.param('month'); const data = await royaltyMonth(month);
    if (data.status === 'confirmed') throw E.conflict('MONTH_CONFIRMED', '이미 확정된 달입니다 — 금액은 다시 계산하지 않습니다');
    await db.tx((q) => confirmMonth(q, a, month, data));
    return h.ok(c, await royaltyMonth(month));
  });
  /** 전체 정산표 — 권리자별 · 곡별. 수식 주입을 막습니다(lib/csv). 실서비스는 XLSX */
  app.get(`${P}/royalty/:month/export.csv`, async (c) => {
    await h.admin(c, 'owner'); const d = await royaltyMonth(c.req.param('month'));
    const rows = [['권리자', '상품 코드', '곡명', '역할', '요율(%)', '부수', '판매액(원)', '지급액(원)']];
    for (const p of d.payees) {
      for (const l of p.lines) rows.push([p.name, l.code, l.title, l.role, l.rate, l.copies, l.sales, l.pay]);
      if (p.carryIn < 0) rows.push([p.name, '', `이월 차감(${p.carryFrom}부터)`, '', '', '', '', p.carryIn]);
      if (p.carryOut < 0) rows.push([p.name, '', '다음 수익 달로 이월', '', '', '', '', p.carryOut]);
    }
    rows.push(['합계(지급)', '', '', '', '', d.totalCopies, '', d.totalPay]);
    return c.body(Buffer.from('﻿' + csvText(rows), 'utf8'), 200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(`저작권료_${ym(d.month)}.csv`)}` });
  });
  /** 한 사람 명세서 PDF — 생년월일이 있으면 그 6자리로 잠급니다 */
  async function statementFor(d, p) {
    const pdf = await statementPdf({ company: COMPANY, month: ym(d.month), issued: new Date().toISOString().slice(0, 10), payee: p.name, lines: p.lines, total: p.pay, gross: p.gross, carryIn: p.carryIn, carryFrom: p.carryFrom, carryOut: p.carryOut });
    const [info] = await db.query('select birth_enc from payee where id=$1', [p.id]);
    return info?.birth_enc ? protect(pdf, decPii(cfg.piiKey, info.birth_enc), cfg.pdfOwnerPw) : Buffer.from(pdf);
  }
  const fnStmt = (d, p) => `지급명세서_${ym(d.month)}_${p.name}.pdf`;
  app.get(`${P}/royalty/:month/payees/:id/statement.pdf`, async (c) => {
    await h.admin(c, 'owner'); const d = await royaltyMonth(c.req.param('month')); const p = d.payees.find((x) => x.id === Number(c.req.param('id'))); if (!p) throw E.notFound('이 달 지급 내역이 없는 권리자입니다');
    return c.body(await statementFor(d, p), 200, { 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(fnStmt(d, p))}` });
  });
  app.get(`${P}/royalty/:month/statements.zip`, async (c) => {
    await h.admin(c, 'owner'); const d = await royaltyMonth(c.req.param('month')); const files = [];
    for (const p of d.payees) files.push({ name: fnStmt(d, p), data: new Uint8Array(await statementFor(d, p)) });
    return c.body(zipBytes(files), 200, { 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(`중앙아트_저작권료_${ym(d.month)}_사람별.zip`)}` });
  });
  async function sendStatements(a, month, d, payeeIds, retry = false) {
    const res = { queued: 0, sent: 0, failed: 0, skipped: [] };
    for (const id of payeeIds) {
      const p = d.payees.find((x) => x.id === id); if (!p) { res.skipped.push({ payeeId: id, reason: 'NOT_FOUND' }); continue; }
      if (p.contact !== 'ok') { res.skipped.push({ payeeId: id, reason: p.contact === 'stopped' ? 'PAYEE_STOPPED' : 'PAYEE_NO_CONTACT' }); continue; }
      if (p.pay <= 0) { res.skipped.push({ payeeId: id, reason: 'NON_POSITIVE_PAY' }); continue; }   // 지급액 0원인 달(환불로 마이너스 → 다음 수익 달로 이월)은 보내지 않습니다 (12/19)
      if (!retry && p.send?.status === 'sent') { res.skipped.push({ payeeId: id, reason: 'ALREADY_SENT' }); continue; }   // 같은 달 두 번 보내지 않게. 다시 보내기는 retry로
      const [info] = await db.query('select email from payee where id=$1', [id]); const file = fnStmt(d, p);
      const r = await mail.send({ to: info.email, subject: `[중앙아트] ${ym(month)} 저작권료 지급 명세서 — ${p.name} 님`,
        text: `${p.name} 님, 안녕하세요. ${COMPANY}입니다.\n${ym(month)} 저작권료 지급 명세서를 보내 드립니다. 이번 달 지급액은 ${p.pay.toLocaleString('ko-KR')}원입니다.${p.carryIn < 0 ? `\n(${p.carryFrom} 환불로 생긴 ${(-p.carryIn).toLocaleString('ko-KR')}원을 이번 달 계산액 ${p.gross.toLocaleString('ko-KR')}원에서 뺐습니다.)` : ''}\n첨부 파일은 생년월일 6자리를 넣으면 열립니다.`,
        attachments: [{ name: file, data: await statementFor(d, p) }] });
      await db.query('insert into statement_send(month,payee_id,to_email,files,status,error,by_admin,provider_msg_id) values($1,$2,$3,$4,$5,$6,$7,$8)', [month, id, info.email, [file], r.ok ? 'sent' : 'failed', r.ok ? null : r.error, a.aid, r.id || null]);
      res.queued += 1; res[r.ok ? 'sent' : 'failed'] += 1;
    }
    return res;
  }
  /** 메일로 보내기 (S-11) — 한 통에 받는 사람 한 명, 그 사람 명세서만. 연락처가 없거나 중지된 사람은 건너뜁니다.
      지금은 요청 안에서 바로 보냅니다. 실서비스는 대기열에 넣고 작업자가 보내도록 바꿉니다(응답 모양은 같음) */
  app.post(`${P}/royalty/:month/sends`, async (c) => {
    const a = await h.admin(c, 'owner'); const month = c.req.param('month'); const b = await h.body(c);
    const key = c.req.header('idempotency-key'); if (!key) throw E.validation('Idempotency-Key 헤더가 필요합니다');
    const [dup] = await db.query('select response from idempotency where scope=$1 and key=$2', [`send:${month}`, key]); if (dup) return h.ok(c, dup.response, 202);
    let d = await royaltyMonth(month);
    // 확정 전 달은 confirmMonth: true를 함께 보내야 보냅니다 — 버튼 한 번에 모르고 확정되는 일을 막습니다 (12/19 UX 검토. 전: 보내는 순간 말없이 확정)
    if (d.status !== 'confirmed') {
      if (b.confirmMonth !== true) throw E.rule('MONTH_NOT_CONFIRMED', '아직 확정하지 않은 달입니다 — 금액을 확인하고 「이 달 확정」에 동의한 뒤 보내 주세요');
      await db.tx((q) => confirmMonth(q, a, month, d)); d = await royaltyMonth(month);
    }
    const res = await sendStatements(a, month, d, b.payeeIds || []);
    await db.query('insert into idempotency(scope,key,response) values($1,$2,$3)', [`send:${month}`, key, JSON.stringify(res)]);
    return h.ok(c, res, 202);
  });
  /** 한 사람 다시 보내기 — 주소를 고친 뒤. 새 줄로 남습니다 */
  app.post(`${P}/royalty/:month/sends/:payeeId{[0-9]+:retry}`, async (c) => {
    const a = await h.admin(c, 'owner'); const month = c.req.param('month'); const d = await royaltyMonth(month);
    if (d.status !== 'confirmed') throw E.rule('VALIDATION', '아직 보낸 적이 없는 달입니다 — 메일로 보내기를 써 주세요');
    const res = await sendStatements(a, month, d, [parseInt(c.req.param('payeeId'), 10)], true);
    if (res.skipped.length) throw E.rule(res.skipped[0].reason, '연락처가 없거나 보내기를 중지한 권리자입니다');
    return h.ok(c, res, 202);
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
    const sum = [['권리자', '역할', '곡 수', '부수', '이번 달 계산액(원)', '이월 차감(원)', '이월 시작 달', '지급액(원)', '다음 달로 이월(원)'],
      ...d.payees.map((p) => [p.name, p.roles.join(' · '), p.songs, p.copies, p.gross, p.carryIn, p.carryFrom || '', p.pay, p.carryOut]),
      ['합계', '', '', d.totalCopies, d.totalGross, '', '', d.totalPay, ''],
      ...d.openCarries.map((x) => [x.name, '(이 달 판매 없음 · 이월 남음)', '', '', '', '', x.from, 0, x.amount])];
    const det = [['권리자', ...HEAD], ...d.payees.flatMap((p) => p.lines.map((l) => [p.name, ...lineRow(l)]))];
    return xlsx(c, `저작권료_${ym(d.month)}.xlsx`, [['권리자별', sum], ['곡별', det]]);
  });
  app.get(`${P}/royalty/:month/payees/:id/statement.xlsx`, async (c) => {
    await h.admin(c, 'owner'); const d = await royaltyMonth(c.req.param('month')); const p = d.payees.find((x) => x.id === Number(c.req.param('id'))); if (!p) throw E.notFound('이 달 지급 내역이 없는 권리자입니다');
    const tail = [['계산액', '', '', '', p.copies, '', p.gross], ...(p.carryIn < 0 ? [[`이월 차감(${p.carryFrom}부터)`, '', '', '', '', '', p.carryIn]] : []), ['지급액', '', '', '', '', '', p.pay], ...(p.carryOut < 0 ? [['다음 수익 달로 이월', '', '', '', '', '', p.carryOut]] : [])];
    return xlsx(c, `정산내역_${ym(d.month)}_${p.name}.xlsx`, [[p.name, [HEAD, ...p.lines.map(lineRow), ...tail]]]);
  });
  app.get(`${P}/royalty/:month/sends`, async (c) => {
    await h.admin(c, 'owner');
    return h.ok(c, await db.query('select payee_id "payeeId", to_email "to", files, status, error, at from statement_send where month=$1 order by id desc', [c.req.param('month')]));
  });
}

/** 관리자 계정 만들기 — 시드 · 운영 초기 설정에서 씁니다 */
export const createAdmin = (db, { email, name, password, role }) =>
  db.query('insert into admin_user(email,name,pw_hash,role) values($1,$2,$3,$4) on conflict (email) do nothing', [email, name, hashPw(password), role]);
