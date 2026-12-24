// 앱 조립 — 공통 처리(오류 · 세션 · CSRF)와 경로 등록
import { Hono } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { randomBytes } from 'node:crypto';
import { ApiError, E, pack, unpack, safeEq } from './core.mjs';
import { customerRoutes } from './customer.mjs';
import { adminRoutes } from './admin.mjs';
import { moreRoutes } from './more.mjs';
import { royaltyRoutes } from './royalty.mjs';
import { catalogRoutes } from './catalog.mjs';
import { collectionRoutes } from './collections.mjs';

export const MEMBER_COOKIE = 'jm_sid'; export const ADMIN_COOKIE = 'ja_admin_sid'; const CSRF_COOKIE = 'csrf';
const RANK = { viewer: 1, manager: 2, owner: 3 };

export function createApp({ db, cfg, adapters }) {
  // 운영(NODE_ENV=production)에서 가짜 결제 · 메일 · 카페24 · 개발용 길이 켜지지 않게 막습니다 (12/19 검토 반영)
  if (!cfg.dev && Object.values(adapters).some((a) => a?.fake)) throw new Error('운영 모드에서 가짜 연동(adapters)을 쓸 수 없습니다 — 실제 PG · 메일 · 카페24 · 저장소를 끼워 주세요');
  const app = new Hono();
  const ctx = { db, cfg, adapters };

  app.onError((err, c) => {
    if (err instanceof ApiError) return c.json({ error: { code: err.code, message: err.message, ...(err.field ? { field: err.field } : {}) } }, err.status);
    console.error(err);
    return c.json({ error: { code: 'INTERNAL', message: '잠시 뒤 다시 시도해 주세요' } }, 500);
  });
  app.notFound((c) => c.json({ error: { code: 'NOT_FOUND', message: '찾을 수 없습니다' } }, 404));

  // 바꾸는 요청은 X-CSRF-Token 헤더가 쿠키 값과 같아야 합니다(로그인 · 바깥 통지 제외)
  app.use('/api/*', async (c, next) => {
    const open = /\/auth\/(login|cafe24|invite)|^\/api\/hooks\/|^\/api\/dev\//.test(c.req.path);
    if (!open && !['GET', 'HEAD', 'OPTIONS'].includes(c.req.method)) {
      const a = getCookie(c, CSRF_COOKIE); const b = c.req.header('x-csrf-token');
      if (!a || !b || !safeEq(a, b)) throw E.forbidden('요청을 확인할 수 없습니다 — 새로고침 후 다시 시도해 주세요');
    }
    await next();
  });

  const cookieOpt = { httpOnly: true, secure: !cfg.dev, sameSite: 'Lax', path: '/' };
  const COOKIE = { member: MEMBER_COOKIE, admin: ADMIN_COOKIE };
  /** 세션 — 쿠키에는 무작위 세션 번호만 담고, 살아 있는지는 매번 DB(session)에서 봅니다(12/19 검토 반영).
      로그아웃 · 연동 해제 · 관리자 권한 변경이 바로 효력을 갖습니다. 전: 쿠키 안에 회원 번호 · 권한을 서명해 담음(만료 전 강제 종료 불가) */
  const sidOf = (c, kind) => unpack(cfg.sessionSecret, getCookie(c, COOKIE[kind]))?.sid;
  const live = async (kind, sid) => sid && (await db.query('select subject_id from session where sid=$1 and kind=$2 and revoked_at is null and expires_at > now()', [sid, kind]))[0];
  const h = {
    ok: (c, data, status = 200, meta) => c.json(meta ? { data, meta } : { data }, status),
    login: async (c, kind, subjectId, ttl) => {
      const sid = randomBytes(24).toString('base64url');
      await db.query("insert into session(sid,kind,subject_id,expires_at) values($1,$2,$3,now() + make_interval(secs => $4))", [sid, kind, subjectId, ttl]);
      setCookie(c, COOKIE[kind], pack(cfg.sessionSecret, { sid }, ttl), { ...cookieOpt, maxAge: ttl });
      setCookie(c, CSRF_COOKIE, randomBytes(16).toString('hex'), { ...cookieOpt, httpOnly: false, maxAge: ttl });
    },
    logout: async (c, kind) => {
      const sid = sidOf(c, kind); if (sid) await db.query('update session set revoked_at=now() where sid=$1 and revoked_at is null', [sid]);
      deleteCookie(c, COOKIE[kind], { path: '/' });
    },
    /** 한 사람의 세션을 모두 끊습니다 — 연동 해제, 관리자 권한 변경 · 퇴사 */
    revokeAll: (q, kind, subjectId) => q.query('update session set revoked_at=now() where kind=$1 and subject_id=$2 and revoked_at is null', [kind, subjectId]),
    /** 로그인한 회원. consent=true면 최초 동의까지 마친 회원만 */
    member: async (c, { consent = true } = {}) => {
      const s = await live('member', sidOf(c, 'member')); if (!s) throw E.auth();
      const [m] = await db.query('select * from member where id=$1', [s.subject_id]); if (!m) throw E.auth();
      if (consent && !m.consent_at) throw E.forbidden('이용 동의가 필요합니다');
      return m;
    },
    /** 로그인했으면 회원, 아니면 null (다운로드 주소 확인용) */
    memberOrNull: async (c) => { const s = await live('member', sidOf(c, 'member')); return s ? s.subject_id : null; },
    /** 관리자 — 화면에서 버튼을 숨기는 것과 별개로 API마다 권한을 확인합니다 (A-01). 권한은 쿠키가 아니라 지금 DB 값으로 봅니다 */
    admin: async (c, role = 'viewer') => {
      const s = await live('admin', sidOf(c, 'admin')); if (!s) throw E.auth();
      const [u] = await db.query("select id, role, name from admin_user where id=$1 and status='active'", [s.subject_id]); if (!u) throw E.auth();   // 사용 중지된 담당자는 바로 끊깁니다 (A-06)
      if (RANK[u.role] < RANK[role]) throw E.forbidden();
      return { aid: u.id, role: u.role, name: u.name };
    },
    /** 같은 요청이 동시에 두 번 와도 한 번만 — 먼저 끝난 결과를 돌려줍니다(idempotency 키 충돌 시 500 대신) (12/19 검토 반영) */
    once: async (scope, key, fn) => {
      try { return await fn(); }
      catch (e) {
        if (e?.code !== '23505') throw e;
        const [d] = await db.query('select response from idempotency where scope=$1 and key=$2', [scope, key]); if (d) return d.response; throw e;
      }
    },
    /** 접속 주소 — 프록시를 믿도록 설정했을 때만 X-Forwarded-For의 마지막(우리 프록시가 붙인) 값을 씁니다. 고객이 보낸 헤더는 믿지 않습니다 (12/19) */
    ip: (c) => {
      if (cfg.trustProxy) { const xs = String(c.req.header('x-forwarded-for') || '').split(',').map((x) => x.trim()).filter(Boolean); if (xs.length) return xs.at(-1); }
      return c.env?.incoming?.socket?.remoteAddress || null;
    },
    audit: (q, admin, target, action, before, after) =>
      q.query('insert into audit_log(admin_id,target,action,before,after) values($1,$2,$3,$4,$5)', [admin.aid, target, action, before ? JSON.stringify(before) : null, after ? JSON.stringify(after) : null]),
    body: async (c) => { try { return await c.req.json(); } catch { throw E.validation('요청 본문(JSON)을 읽지 못했습니다'); } },
    page: (c) => { const page = Math.max(1, Number(c.req.query('page')) || 1); const size = Math.min(100, Math.max(1, Number(c.req.query('size')) || 20)); return { page, size, offset: (page - 1) * size }; },
  };

  customerRoutes(app, ctx, h);
  catalogRoutes(app, ctx, h);
  collectionRoutes(app, ctx, h);
  moreRoutes(app, ctx, h);   // 글자 그대로인 경로(payees/template.csv)가 :id 경로보다 먼저 걸리도록 앞에 둡니다
  adminRoutes(app, ctx, h);
  const { outbox } = royaltyRoutes(app, ctx, h);
  app.outbox = outbox;   // 메일 대기열 — 운영에서는 main.mjs의 타이머가 비웁니다 (S-15)
  return app;
}
