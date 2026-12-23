// 개발 서버 — npm run dev
// DATABASE_URL이 없으면 내장 DB(var/pgdata)에 예시 데이터를 넣고 시작합니다. 설치할 것이 없습니다.
import { serve } from '@hono/node-server';
import { existsSync, readFileSync, mkdirSync } from 'node:fs';
import { openDb, applySchema, config } from './core.mjs';
import { devAdapters } from './adapters.mjs';
import { createApp } from './app.mjs';
import { seed, DEV_ADMINS } from '../db/seed.mjs';

const cfg = config(); const adapters = devAdapters(cfg);
const dataDir = new URL('../var/pgdata', import.meta.url).pathname; const fresh = !process.env.DATABASE_URL && !existsSync(dataDir);
mkdirSync(new URL('../var', import.meta.url).pathname, { recursive: true });   // 처음 받은 저장소에는 var/가 없습니다
const db = await openDb({ dataDir });
if (fresh || process.env.INIT_DB === '1') { await applySchema(db); console.log('예시 데이터:', await seed(db, adapters)); }
const app = createApp({ db, cfg, adapters });
// 화면도 같은 주소에서 — 저장소의 sheet.html · admin.html · shots를 그대로 내보냅니다(개발용). 화면이 /api를 같은 주소로 부릅니다
const ROOT = new URL('../../', import.meta.url).pathname;
const TYPES = { html: 'text/html; charset=utf-8', yaml: 'text/yaml; charset=utf-8', jpg: 'image/jpeg', png: 'image/png', svg: 'image/svg+xml', mp4: 'video/mp4', ico: 'image/x-icon', srt: 'text/plain; charset=utf-8' };
app.get('*', async (c) => {
  const path = c.req.path === '/' ? '/index.html' : decodeURIComponent(c.req.path); const ext = path.split('.').pop();
  if (path.includes('..') || !TYPES[ext] || !/^\/(shots\/)?[^/]+$/.test(path)) return c.notFound();
  try {
    const buf = readFileSync(ROOT + path.slice(1));
    // 화면에 '서버가 있다'는 표시를 넣어 줍니다 — 이 표시가 있을 때만 화면이 /api를 부릅니다
    if (ext === 'html') return c.body(buf.toString('utf8').replace('<div id="root">', '<script>window.__JA_API__=true</script><div id="root">'), 200, { 'Content-Type': TYPES[ext] });
    return c.body(buf, 200, { 'Content-Type': TYPES[ext] });
  } catch { return c.notFound(); }
});
// 메일 대기열 — 5초마다 비웁니다. 잠깐 막혀 미뤄 둔 메일과, 서버가 꺼지며 남은 메일도 여기서 이어 보냅니다 (S-15)
setInterval(() => app.outbox.drain().catch((e) => console.error('outbox', e)), 5000).unref();
const port = Number(process.env.PORT || 3000);
serve({ fetch: app.fetch, port });
console.log(`http://localhost:${port}/sheet.html  (${process.env.DATABASE_URL ? 'PostgreSQL' : '내장 DB'})`);
if (cfg.dev) console.log('고객 로그인: GET /api/v1/auth/cafe24/start   관리자:', DEV_ADMINS.map((a) => `${a.email} / ${a.password}`).join('  ·  '));
