// 분류 · 곡집 · 곡 상세 · 미리듣기 (D-08 · D-09 · D-11, 12/23) — 관리자 화면에 있던 입력칸을 모두 저장하고 고객 화면에 그대로 내려줍니다
import { E } from './core.mjs';

const P = '/api/admin/v1';
const isUrl = (v) => { try { return ['http:', 'https:'].includes(new URL(v).protocol); } catch { return false; } };
const NOTE = /^[A-G][#b]?[1-7]$/;

/** 곡 상세 칸 — 관리자 PATCH · POST가 함께 쓰는 확인표. 값이 틀리면 어느 칸인지 알려 줍니다 */
const FIELDS = {
  intro: ['intro', (v) => v === null || (typeof v === 'string' && v.length <= 1000), '곡 소개는 1,000자까지입니다'],
  memo: ['memo', (v) => v === null || (typeof v === 'string' && v.length <= 1000), '연습 메모는 1,000자까지입니다'],
  memoBy: ['memo_by', (v) => v === null || typeof v === 'string', '메모를 쓴 사람을 확인해 주세요'],
  key: ['song_key', (v) => v === null || (typeof v === 'string' && v.length <= 40), '조성을 확인해 주세요'],
  durationSec: ['duration_sec', (v) => v === null || (Number.isInteger(v) && v > 0 && v < 36000), '연주 시간을 초 단위로 적어 주세요'],
  bible: ['bible', (v) => Array.isArray(v) && v.every((x) => String(x?.ref || '').trim() && ['quote', 'passage', 'paraphrase', 'theme'].includes(x.rel)), '성경 구절과 관계를 확인해 주세요', JSON.stringify],
  range: ['ranges', (v) => v === null || (Array.isArray(v) && v.every((x) => x?.part && NOTE.test(x.lo) && NOTE.test(x.hi))), '음역은 D4 · F#5처럼 적어 주세요', (v) => (v ? JSON.stringify(v) : null)],
  rangeOk: ['ranges_ok', (v) => typeof v === 'boolean', '음역 확인 여부를 보내 주세요'],
  badges: ['badges', (v) => Array.isArray(v) && v.every((x) => typeof x === 'string'), '뱃지는 이름 목록입니다'],
  practiceUrl: ['practice_url', (v) => v === null || isUrl(v), '연습 주소는 http로 시작하는 주소입니다'],
  noRoyalty: ['no_royalty', (v) => typeof v === 'boolean', '저작권료 없음 표시를 확인해 주세요'],
};
export function scoreFields(b) {
  const out = [];
  for (const [k, [col, ok, msg, to]] of Object.entries(FIELDS)) if (k in b) { if (!ok(b[k])) throw E.validation(msg, k); out.push([col, to ? to(b[k]) : b[k]]); }
  return out;
}
/** 고객 · 관리자 공통으로 내려주는 곡 상세. 음역은 확인한 것만(관리자는 all=true로 모두) */
export const detailOut = (s, all = false) => ({ intro: s.intro, memo: s.memo ? { by: s.memo_by || '지휘자', text: s.memo } : null, key: s.song_key, durationSec: s.duration_sec, bible: s.bible || [],
  range: s.ranges && (all || s.ranges_ok) ? s.ranges : null, badges: s.badges || [], practiceUrl: s.practice_url, hasAudio: !!s.audio_key, ...(all ? { rangeOk: s.ranges_ok, noRoyalty: s.no_royalty } : {}) });

export function catalogRoutes(app, { db, adapters }, h) {
  const { storage } = adapters;
  const catOut = (r) => ({ id: r.id, parentId: r.parent_id, name: r.name, en: r.en, intro: r.intro, visible: r.visible, sort: r.sort });
  const cats = (q = db) => q.query('select * from category order by parent_id nulls first, sort, id');

  // ── 고객 ──
  app.get('/api/v1/categories', async (c) => {
    const rows = (await cats()).filter((r) => r.visible); const n = await db.query("select cat, count(*)::int n from score where status='on_sale' group by cat");
    return h.ok(c, rows.filter((r) => !r.parent_id).map((r) => ({ ...catOut(r), count: n.find((x) => x.cat === r.name)?.n || 0, children: rows.filter((k) => k.parent_id === r.id).map((k) => ({ id: k.id, name: k.name })) })));
  });
  /** 미리듣기 — 판매 중인 곡만. 휴대폰(아이폰)이 요구하는 부분 요청(Range)에 답합니다 */
  app.get('/api/v1/scores/:code/audio', async (c) => {
    const [s] = await db.query("select audio_key from score where code=$1 and status <> 'draft'", [c.req.param('code')]); if (!s?.audio_key) throw E.notFound('미리듣기가 없는 곡입니다');
    const b = await storage.get(s.audio_key); const m = /^bytes=(\d+)-(\d*)$/.exec(c.req.header('range') || ''); const head = { 'Content-Type': 'audio/mpeg', 'Accept-Ranges': 'bytes', 'Content-Disposition': 'inline' };
    if (!m) return c.body(b, 200, head);
    const from = Number(m[1]); const to = Math.min(b.length - 1, m[2] ? Number(m[2]) : b.length - 1); if (from > to) return c.body(null, 416, { 'Content-Range': `bytes */${b.length}` });
    return c.body(b.subarray(from, to + 1), 206, { ...head, 'Content-Range': `bytes ${from}-${to}/${b.length}` });
  });

  // ── 분류 (D-11) ──
  app.get(`${P}/categories`, async (c) => {
    await h.admin(c); const n = await db.query('select cat, count(*)::int n from score group by cat');
    return h.ok(c, (await cats()).map((r) => ({ ...catOut(r), count: r.parent_id ? null : n.find((x) => x.cat === r.name)?.n || 0 })));
  });
  app.post(`${P}/categories`, async (c) => {
    const a = await h.admin(c, 'manager'); const b = await h.body(c); const name = String(b.name || '').trim(); if (!name) throw E.validation('분류 이름을 적어 주세요', 'name');
    if (b.parentId) { const [p] = await db.query('select parent_id from category where id=$1', [b.parentId]); if (!p || p.parent_id) throw E.validation('상위 분류를 확인해 주세요', 'parentId'); }
    const [r] = await db.query("insert into category(parent_id,name,en,intro,visible,sort) values($1,$2,$3,$4,$5,(select coalesce(max(sort),0)+1 from category)) on conflict do nothing returning *", [b.parentId || null, name, b.en || null, b.intro || null, b.visible === true || !!b.parentId]);
    if (!r) throw E.conflict('IN_USE', '같은 이름의 분류가 있습니다'); await h.audit(db, a, `category:${r.id}`, 'create', null, catOut(r)); return h.ok(c, catOut(r), 201);
  });
  app.patch(`${P}/categories/:id`, async (c) => {
    const a = await h.admin(c, 'manager'); const id = Number(c.req.param('id')); const b = await h.body(c);
    const out = await db.tx(async (q) => {
      const [r] = await q.query('select * from category where id=$1 for update', [id]); if (!r) throw E.notFound('없는 분류입니다');
      const name = 'name' in b ? String(b.name || '').trim() : r.name; if (!name) throw E.validation('분류 이름을 적어 주세요', 'name');
      const [dup] = await q.query('select 1 from category where coalesce(parent_id,0)=$1 and name=$2 and id<>$3', [r.parent_id || 0, name, id]); if (dup) throw E.conflict('IN_USE', '같은 이름의 분류가 있습니다');
      const [n] = await q.query('update category set name=$2, en=$3, intro=$4, visible=$5 where id=$1 returning *', [id, name, 'en' in b ? b.en : r.en, 'intro' in b ? b.intro : r.intro, 'visible' in b ? !!b.visible : r.visible]);
      if (!r.parent_id && name !== r.name) await q.query('update score set cat=$2 where cat=$1', [r.name, name]);   // 이름을 바꾸면 그 분류의 악보도 함께 따라갑니다
      await h.audit(q, a, `category:${id}`, 'update', catOut(r), catOut(n)); return n;
    });
    return h.ok(c, catOut(out));
  });
  app.delete(`${P}/categories/:id`, async (c) => {
    const a = await h.admin(c, 'manager'); const id = Number(c.req.param('id'));
    await db.tx(async (q) => {
      const [r] = await q.query('select * from category where id=$1 for update', [id]); if (!r) throw E.notFound('없는 분류입니다');
      const [u] = await q.query('select (select count(*)::int from score where cat=$1 and $2) s, (select count(*)::int from book where category_id=$3) b', [r.name, !r.parent_id, id]);
      if (u.s || u.b) throw E.conflict('IN_USE', `이 분류에 악보 ${u.s}곡 · 곡집 ${u.b}권이 있습니다 — 다른 분류로 옮긴 뒤 지워 주세요`);
      await q.query('delete from category where parent_id=$1', [id]); await q.query('delete from category where id=$1', [id]); await h.audit(q, a, `category:${id}`, 'delete', catOut(r), null);
    });
    return c.body(null, 204);
  });
  app.put(`${P}/categories/order`, async (c) => {
    const a = await h.admin(c, 'manager'); const { ids = [] } = await h.body(c);
    await db.tx(async (q) => { for (const [i, id] of ids.entries()) await q.query('update category set sort=$2 where id=$1', [Number(id), i + 1]); await h.audit(q, a, 'category', 'order', null, { ids }); });
    return h.ok(c, (await cats()).map(catOut));
  });

  // ── 곡집 (D-09) ──
  const BOOK = `select b.*, g.name cat, (select count(*)::int from score s where s.book_code=b.code) songs, (select count(*)::int from score s where s.book_code=b.code and s.status='on_sale') on_sale from book b left join category g on g.id=b.category_id`;
  const bookOut = (b) => ({ code: b.code, name: b.name, categoryId: b.category_id, category: b.cat, cover: b.cover, intro: b.intro, shopUrl: b.shop_url, leadCode: b.lead_code, practiceFolder: b.practice_folder, status: b.status, visible: b.visible, songs: b.songs, onSale: b.on_sale });
  const oneBook = async (code, q = db) => { const [b] = await q.query(`${BOOK} where b.code=$1`, [code]); if (!b) throw E.notFound('없는 곡집입니다'); return b; };
  const checkBook = async (b, code) => {
    if ('name' in b && !String(b.name || '').trim()) throw E.validation('곡집 이름을 적어 주세요', 'name');
    if (b.shopUrl && !isUrl(b.shopUrl)) throw E.validation('실물 곡집 주소는 http로 시작하는 주소입니다', 'shopUrl');
    if (b.practiceFolder && !/^[A-Za-z0-9_-]+$/.test(b.practiceFolder)) throw E.validation('파트연습실 폴더는 영문 · 숫자만 씁니다', 'practiceFolder');
    if (b.categoryId) { const [g] = await db.query('select 1 from category where id=$1 and parent_id is null', [b.categoryId]); if (!g) throw E.validation('없는 분류입니다', 'categoryId'); }
    if (b.leadCode) { const [s] = await db.query('select 1 from score where code=$1 and book_code=$2', [b.leadCode, code]); if (!s) throw E.validation('대표곡은 이 곡집에 담긴 곡이어야 합니다', 'leadCode'); }
    if (b.status && !['draft', 'on_sale', 'stopped'].includes(b.status)) throw E.validation('상태를 확인해 주세요', 'status');
  };
  app.get(`${P}/books`, async (c) => { await h.admin(c); return h.ok(c, (await db.query(`${BOOK} order by b.sort, b.code`)).map(bookOut)); });
  app.get(`${P}/books/:code`, async (c) => {
    await h.admin(c); const b = await oneBook(c.req.param('code'));
    return h.ok(c, { ...bookOut(b), scores: await db.query('select code, title, arr, status, price, (select count(*)::int from score_lyrics l where l.score_code=s.code) > 0 as "hasLyrics" from score s where book_code=$1 order by book_sort nulls last, code', [b.code]) });
  });
  /** 등록 — 코드를 비우면 서버가 매깁니다: 「중앙성가 n집」은 JA+n, 그 밖에는 JA500부터 쓰인 번호 다음 (12/20 채번 규칙) */
  app.post(`${P}/books`, async (c) => {
    const a = await h.admin(c, 'manager'); const b = await h.body(c); const name = String(b.name || '').trim(); await checkBook({ ...b, name });
    const [same] = await db.query('select code from book where name=$1', [name]); if (same) throw E.conflict('IN_USE', `같은 이름의 곡집이 있습니다 (${same.code})`);
    let code = b.code || null; if (code && !/^JA\d{3}$/.test(code)) throw E.validation('곡집 코드는 JA + 숫자 3자리입니다', 'code');
    const m = /^중앙성가\s*(\d{1,3})집/.exec(name); if (!code && m) code = `JA${m[1].padStart(3, '0')}`;
    const put = async (k) => (await db.query("insert into book(code,name,category_id,cover,intro,shop_url,practice_folder,status,visible) values($1,$2,$3,$4,$5,$6,$7,$8,true) on conflict (code) do nothing returning code", [k, name, b.categoryId || null, JSON.stringify(b.cover || {}), b.intro || null, b.shopUrl || null, b.practiceFolder || null, b.status || 'draft']))[0];
    if (code) { if (!(await put(code))) throw E.conflict('IN_USE', `${code}은 이미 있는 곡집 코드입니다`); }
    else for (let i = 0; i < 5 && !code; i++) { const [{ n }] = await db.query("select coalesce(max(substr(code,3)::int), 499) n from book where code >= 'JA500'"); const k = `JA${String(n + 1).padStart(3, '0')}`; if (n + 1 > 999) throw E.rule('CODE_FULL', '곡집 번호를 다 썼습니다'); if (await put(k)) code = k; }
    if (!code) throw E.conflict('IN_USE', '번호를 매기지 못했습니다 — 다시 저장해 주세요');
    await h.audit(db, a, `book:${code}`, 'create', null, { ...b, code }); return h.ok(c, bookOut(await oneBook(code)), 201);
  });
  app.patch(`${P}/books/:code`, async (c) => {
    const a = await h.admin(c, 'manager'); const code = c.req.param('code'); const b = await h.body(c); const before = bookOut(await oneBook(code)); await checkBook(b, code);
    const map = { name: 'name', categoryId: 'category_id', cover: 'cover', intro: 'intro', shopUrl: 'shop_url', leadCode: 'lead_code', practiceFolder: 'practice_folder', status: 'status', visible: 'visible' }; const sets = []; const v = [code];
    for (const k of Object.keys(map)) if (k in b) { v.push(k === 'cover' ? JSON.stringify(b[k] || {}) : k === 'name' ? b[k].trim() : b[k]); sets.push(`${map[k]}=$${v.length}`); }
    await db.tx(async (q) => {
      if (sets.length) await q.query(`update book set ${sets.join(',')}, updated_at=now() where code=$1`, v);
      if (b.categoryId && b.moveScores === true) await q.query('update score set cat=(select name from category where id=$2) where book_code=$1', [code, b.categoryId]);
      await h.audit(q, a, `book:${code}`, 'update', before, b);
    });
    return h.ok(c, bookOut(await oneBook(code)));
  });
  app.put(`${P}/books/:code/order`, async (c) => {
    const a = await h.admin(c, 'manager'); const code = c.req.param('code'); await oneBook(code); const { codes = [] } = await h.body(c); const now = (await db.query('select code from score where book_code=$1', [code])).map((s) => s.code);
    if (codes.length !== now.length || new Set(codes).size !== now.length || codes.some((x) => !now.includes(x))) throw E.validation('이 곡집의 곡을 모두 한 번씩 보내 주세요', 'codes');
    await db.tx(async (q) => { for (const [i, x] of codes.entries()) await q.query('update score set book_sort=$2 where code=$1', [x, i + 1]); await h.audit(q, a, `book:${code}`, 'order', { codes: now }, { codes }); }); return h.ok(c, { codes });
  });
  app.delete(`${P}/books/:code`, async (c) => {
    const a = await h.admin(c, 'manager'); const b = await oneBook(c.req.param('code')); if (b.songs) throw E.conflict('IN_USE', `수록곡 ${b.songs}곡이 있어 지울 수 없습니다 — 판매 중지로 바꾸거나 곡을 먼저 옮겨 주세요`);
    await db.query('delete from book where code=$1', [b.code]); await h.audit(db, a, `book:${b.code}`, 'delete', bookOut(b), null); return c.body(null, 204);
  });

  // ── 여러 곡 한 번에 고치기 · 미리듣기 올리기 (D-08) ──
  /** 비어 있는 절기 · 편성을 한꺼번에 채울 때 씁니다. 곡마다 달라야 하는 값(곡명 · 판매가 · 권리자)은 받지 않습니다 */
  app.post(`${P}/scores:bulk`, async (c) => {
    const a = await h.admin(c, 'manager'); const { codes = [], set = {}, addSeason } = await h.body(c); const col = { cat: 'cat', voice: 'voice', acc: 'acc', season: 'season', level: 'level' };
    if (!Array.isArray(codes) || !codes.length || codes.length > 300) throw E.validation('악보를 1~300곡 골라 주세요', 'codes');
    const bad = Object.keys(set).find((k) => !col[k]); if (bad) throw E.validation('한꺼번에 고칠 수 있는 칸은 분류 · 편성 · 반주 · 절기 · 난이도입니다', bad);
    if (set.level != null && ![1, 2, 3].includes(set.level)) throw E.validation('난이도는 1 · 2 · 3입니다', 'level'); if ('season' in set && !(Array.isArray(set.season) && set.season.every((x) => typeof x === 'string' && x))) throw E.validation('절기는 이름 목록입니다', 'season');
    if (!Object.keys(set).length && !addSeason) throw E.validation('고칠 값을 골라 주세요', 'set');
    const n = await db.tx(async (q) => {
      const before = await q.query('select code, cat, voice, acc, season, level from score where code = any($1) for update', [codes]); const v = [codes]; const sets = Object.keys(set).map((k) => { v.push(set[k]); return `${col[k]}=$${v.length}`; });
      if (addSeason) { v.push(String(addSeason)); sets.push(`season = case when $${v.length} = any(coalesce(season,'{}')) then season else array_append(coalesce(season,'{}'), $${v.length}) end`); }
      await q.query(`update score set ${sets.join(',')}, updated_at=now() where code = any($1)`, v); await h.audit(q, a, 'score:bulk', 'update', before, { codes, set, addSeason }); return before.length;
    });
    return h.ok(c, { updated: n });
  });
  app.post(`${P}/scores/:code/audio`, async (c) => {
    const a = await h.admin(c, 'manager'); const code = c.req.param('code'); const [s] = await db.query('select code, audio_key from score where code=$1', [code]); if (!s) throw E.notFound('없는 악보입니다');
    const b = Buffer.from(await c.req.arrayBuffer()); if (b.length > 20 * 1024 * 1024) throw E.rule('FILE_REJECTED', '20MB를 넘는 파일입니다'); if (!(b.subarray(0, 3).toString() === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0))) throw E.rule('FILE_REJECTED', 'MP3 파일만 올릴 수 있습니다');
    const key = `audio/${code}-${Date.now()}.mp3`; await storage.put(key, b); await db.query('update score set audio_key=$2, updated_at=now() where code=$1', [code, key]); if (s.audio_key) await storage.del(s.audio_key); await h.audit(db, a, `score:${code}`, 'audio'); return h.ok(c, { hasAudio: true });
  });
  app.delete(`${P}/scores/:code/audio`, async (c) => {
    const a = await h.admin(c, 'manager'); const code = c.req.param('code'); const [s] = await db.query('select audio_key from score where code=$1', [code]); if (!s) throw E.notFound('없는 악보입니다');
    if (s.audio_key) { await db.query('update score set audio_key=null where code=$1', [code]); await storage.del(s.audio_key); await h.audit(db, a, `score:${code}`, 'audio_delete'); } return c.body(null, 204);
  });
}
