// 개발 서버 — npm run dev
// DATABASE_URL이 없으면 내장 DB(var/pgdata)에 예시 데이터를 넣고 시작합니다. 설치할 것이 없습니다.
import { serve } from '@hono/node-server';
import { existsSync } from 'node:fs';
import { openDb, applySchema, config } from './core.mjs';
import { devAdapters } from './adapters.mjs';
import { createApp } from './app.mjs';
import { seed, DEV_ADMINS } from '../db/seed.mjs';

const cfg = config(); const adapters = devAdapters(cfg);
const dataDir = new URL('../var/pgdata', import.meta.url).pathname; const fresh = !process.env.DATABASE_URL && !existsSync(dataDir);
const db = await openDb({ dataDir });
if (fresh || process.env.INIT_DB === '1') { await applySchema(db); console.log('예시 데이터:', await seed(db, adapters)); }
const port = Number(process.env.PORT || 3000);
serve({ fetch: createApp({ db, cfg, adapters }).fetch, port });
console.log(`http://localhost:${port}  (${process.env.DATABASE_URL ? 'PostgreSQL' : '내장 DB'})`);
if (cfg.dev) console.log('고객 로그인: GET /api/v1/auth/cafe24/start   관리자:', DEV_ADMINS.map((a) => `${a.email} / ${a.password}`).join('  ·  '));
