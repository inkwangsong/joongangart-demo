// 앱 조립 — 공통 처리(오류 · 세션 · CSRF)와 경로 등록
import { Hono } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { randomBytes } from 'node:crypto';
import { ApiError, E, pack, unpack, safeEq } from './core.mjs';
import { customerRoutes } from './customer.mjs';
import { adminRoutes } from './admin.mjs';
import { moreRoutes } from './more.mjs';

export const MEMBER_COOKIE = 'jm_sid'; export const ADMIN_COOKIE = 'ja_admin_sid'; const CSRF_COOKIE = 'csrf';
const RANK = { viewer: 1, manager: 2, owner: 3 };

export function createApp({ db, cfg, adapters }) {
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
    const open = /\/auth\/(login|cafe24)|^\/api\/hooks\/|^\/api\/dev\//.test(c.req.path);
    if (!open && !['GET', 'HEAD', 'OPTIONS'].includes(c.req.method)) {
      const a = getCookie(c, CSRF_COOKIE); const b = c.req.header('x-csrf-token');
      if (!a || !b || !safeEq(a, b)) throw E.forbidden('요청을 확인할 수 없습니다 — 새로고침 후 다시 시도해 주세요');
    }
    await next();
  });

  const cookieOpt = { httpOnly: true, secure: !cfg.dev, sameSite: 'Lax', path: '/' };
  const h = {
    ok: (c, data, status = 200, meta) => c.json(meta ? { data, meta } : { data }, status),
    login: (c, name, payload, ttl) => {
      setCookie(c, name, pack(cfg.sessionSecret, payload, ttl), { ...cookieOpt, maxAge: ttl });
      setCookie(c, CSRF_COOKIE, randomBytes(16).toString('hex'), { ...cookieOpt, httpOnly: false, maxAge: ttl });
    },
    logout: (c, name) => deleteCookie(c, name, { path: '/' }),
    /** 로그인한 회원. consent=true면 최초 동의까지 마친 회원만 */
    member: async (c, { consent = true } = {}) => {
      const s = unpack(cfg.sessionSecret, getCookie(c, MEMBER_COOKIE)); if (!s) throw E.auth();
      const [m] = await db.query('select * from member where id=$1', [s.mid]); if (!m) throw E.auth();
      if (consent && !m.consent_at) throw E.forbidden('이용 동의가 필요합니다');
      return m;
    },
    /** 관리자 — 화면에서 버튼을 숨기는 것과 별개로 API마다 권한을 확인합니다 (A-01) */
    admin: (c, role = 'viewer') => {
      const s = unpack(cfg.sessionSecret, getCookie(c, ADMIN_COOKIE)); if (!s) throw E.auth();
      if (RANK[s.role] < RANK[role]) throw E.forbidden();
      return s;
    },
    audit: (q, admin, target, action, before, after) =>
      q.query('insert into audit_log(admin_id,target,action,before,after) values($1,$2,$3,$4,$5)', [admin.aid, target, action, before ? JSON.stringify(before) : null, after ? JSON.stringify(after) : null]),
    body: async (c) => { try { return await c.req.json(); } catch { throw E.validation('요청 본문(JSON)을 읽지 못했습니다'); } },
    page: (c) => { const page = Math.max(1, Number(c.req.query('page')) || 1); const size = Math.min(100, Math.max(1, Number(c.req.query('size')) || 20)); return { page, size, offset: (page - 1) * size }; },
  };

  customerRoutes(app, ctx, h);
  moreRoutes(app, ctx, h);   // 글자 그대로인 경로(payees/template.csv)가 :id 경로보다 먼저 걸리도록 앞에 둡니다
  adminRoutes(app, ctx, h);
  return app;
}
