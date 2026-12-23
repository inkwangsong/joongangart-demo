// 공통 — DB 연결, 오류, 서명, 암호화
import { createHmac, randomBytes, scryptSync, timingSafeEqual, createCipheriv, createDecipheriv } from 'node:crypto';
import { readFileSync } from 'node:fs';

/** DB: DATABASE_URL이 있으면 PostgreSQL(pg), 없으면 내장 PGlite(설치 없이 개발 · 테스트). 같은 SQL을 씁니다 */
export async function openDb({ url = process.env.DATABASE_URL, dataDir } = {}) {
  if (url) {
    const { default: pg } = await import('pg');
    const pool = new pg.Pool({ connectionString: url });
    const wrap = (c) => ({ query: (sql, params) => c.query(sql, params).then((r) => r.rows), exec: (sql) => c.query(sql) });
    return { ...wrap(pool), close: () => pool.end(),
      tx: async (fn) => { const c = await pool.connect(); try { await c.query('begin'); const r = await fn(wrap(c)); await c.query('commit'); return r; } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); } } };
  }
  const { PGlite } = await import('@electric-sql/pglite');
  const db = new PGlite(dataDir);
  const wrap = (c) => ({ query: (sql, params) => c.query(sql, params).then((r) => r.rows), exec: (sql) => c.exec(sql) });
  return { ...wrap(db), close: () => db.close(), tx: (fn) => db.transaction((t) => fn(wrap(t))) };
}
export const applySchema = (db) => db.exec(readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8'));

/** 오류 — 문서 「서버 · API 명세」 3장의 코드와 같습니다 */
export class ApiError extends Error {
  constructor(status, code, message, field) { super(message); this.status = status; this.code = code; this.field = field; }
}
export const E = {
  validation: (m, f) => new ApiError(400, 'VALIDATION', m, f),
  auth: () => new ApiError(401, 'AUTH_REQUIRED', '로그인이 필요합니다'),
  forbidden: (m = '권한이 없습니다') => new ApiError(403, 'FORBIDDEN', m),
  notOwned: () => new ApiError(403, 'NOT_OWNED', '구매하신 곡만 받을 수 있습니다'),
  notFound: (m = '찾을 수 없습니다') => new ApiError(404, 'NOT_FOUND', m),
  conflict: (code, m) => new ApiError(409, code, m),
  rule: (code, m, f) => new ApiError(422, code, m, f),
};

const b64 = (b) => Buffer.from(b).toString('base64url');
export const sign = (secret, text) => b64(createHmac('sha256', secret).update(text).digest());
export const safeEq = (a, b) => { const x = Buffer.from(String(a)); const y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };
/** 서명된 토큰: payload(JSON) + 만료. 세션 쿠키와 10분짜리 다운로드 주소(DL-03)에 씁니다 */
export function pack(secret, payload, ttlSec) {
  const body = b64(JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + ttlSec }));
  return `${body}.${sign(secret, body)}`;
}
export function unpack(secret, token, now = Date.now()) {
  const [body, sig] = String(token || '').split('.');
  if (!body || !sig || !safeEq(sig, sign(secret, body))) return null;
  const p = JSON.parse(Buffer.from(body, 'base64url').toString());
  return p.exp * 1000 < now ? null : p;
}

/** 관리자 비밀번호 — scrypt(소금 포함). 원문은 저장하지 않습니다 */
export function hashPw(pw) { const salt = randomBytes(16); return `${b64(salt)}.${b64(scryptSync(pw, salt, 32))}`; }
export function checkPw(pw, stored) { const [s, h] = stored.split('.'); return safeEq(b64(scryptSync(pw, Buffer.from(s, 'base64url'), 32)), h); }

/** 권리자 생년월일 — AES-256-GCM. 키(PII_ENC_KEY)는 DB와 다른 곳에 둡니다 */
export function encPii(keyHex, text) {
  const iv = randomBytes(12); const c = createCipheriv('aes-256-gcm', Buffer.from(keyHex, 'hex'), iv);
  const ct = Buffer.concat([c.update(text, 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), ct].map(b64).join('.');
}
export function decPii(keyHex, packed) {
  const [iv, tag, ct] = packed.split('.').map((x) => Buffer.from(x, 'base64url'));
  const d = createDecipheriv('aes-256-gcm', Buffer.from(keyHex, 'hex'), iv); d.setAuthTag(tag);
  return Buffer.concat([d.update(ct), d.final()]).toString('utf8');
}

export const kstDate = (d = new Date()) => new Date(d.getTime() + 9 * 3600e3).toISOString().slice(0, 10);
export const maskName = (n) => (n.length <= 1 ? '*' : n[0] + '*'.repeat(Math.max(1, n.length - 2)) + (n.length > 2 ? n[n.length - 1] : ''));
export const maskEmail = (e) => { const [u, d] = String(e).split('@'); return `${u.slice(0, 2)}${'*'.repeat(Math.max(2, u.length - 2))}@${d}`; };

export function config(env = process.env) {
  const dev = env.NODE_ENV !== 'production';
  const need = (k, fallback) => { if (env[k]) return env[k]; if (dev) return fallback; throw new Error(`환경변수 ${k}가 필요합니다`); };
  return {
    dev,
    sessionSecret: need('SESSION_SECRET', 'dev-session-secret'),
    pgSignKey: need('INICIS_SIGN_KEY', 'dev-pg-sign-key'),
    piiKey: need('PII_ENC_KEY', '00'.repeat(32)),
    pdfOwnerPw: need('PDF_OWNER_PW', 'dev-owner-pw'),
    storageDir: env.STORAGE_DIR || new URL('../var/', import.meta.url).pathname,
    mergeLimit: Number(env.MERGE_LIMIT || 20),
    urlTtlSec: 600,
    mailInline: env.MAIL_INLINE ? env.MAIL_INLINE === '1' : dev,   // 1 = 요청 안에서 바로 보냄(개발 · 시험), 0 = 대기열 타이머가 보냄(운영) (12/23)
    trustProxy: env.TRUST_PROXY === '1',   // 앞단 프록시(로드밸런서)가 X-Forwarded-For를 붙일 때만 1
    revealPerHour: Number(env.REVEAL_PER_HOUR || 30),   // 관리자 1명이 1시간에 펼칠 수 있는 회원 개인정보 수 (M-08)
    adminUrl: need('ADMIN_URL', 'http://localhost:3000/admin.html'),   // 초대 · 비밀번호 재설정 메일의 링크가 여는 관리자 화면 주소 (A-06, 12/19)
    inviteHours: Number(env.INVITE_HOURS || 72),          // 초대 링크 유효 시간
  };
}

/** KST 그달 [1일 0시, 다음 달 1일 0시) — timestamptz 범위 (12/23 — admin · more에 따로 있던 것을 한 곳으로) */
export const kstMonthRange = (m) => { const [y, mo] = m.split('-').map(Number); const ny = mo === 12 ? y + 1 : y; const nm = mo === 12 ? 1 : mo + 1; return [`${m}-01T00:00:00+09:00`, `${ny}-${String(nm).padStart(2, '0')}-01T00:00:00+09:00`]; };
export const nextMonth = (m) => kstMonthRange(m)[1].slice(0, 7);
