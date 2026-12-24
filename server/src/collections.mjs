// 컬렉션 (A-06 · D-10, 12/24) — 절기 · 사람 · 주제 어느 것이든 같은 표에 담습니다. 규칙은 lib/collections.mjs(시안과 공용)
// 기록: 12/24 오전까지는 화면 설정 문서(site_doc.collections) 한 덩어리였습니다. 두 사람이 다른 컬렉션을 고치면 서로 덮어썼고, 어느 곡이 어느 컬렉션에 있는지 찾기 어려워 표로 옮겼습니다
import { randomBytes } from 'node:crypto';
import { E, kstDate } from './core.mjs';
import { COLL_KINDS, COLL_LIMIT, COLL_ROLES, collCheck, collHead, collState } from '../../lib/collections.mjs';

const P = '/api/admin/v1';
const SQL = `select c.*, to_char(c.open_on,'YYYY-MM-DD') open, to_char(c.close_on,'YYYY-MM-DD') "close" from collection c`;
const SONGS = `select cs.collection_id, s.code, s.title, s.arr, s.voice, s.acc, s.level, s.price, s.min_copies "minCopies", s.status, s.intro, s.duration_sec "durationSec", s.audio_key is not null "hasAudio", cs.label, cs.why from collection_score cs join score s on s.code=cs.score_code`;
const isDay = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

export function collectionRoutes(app, { db, adapters }, h) {
  const { storage } = adapters;
  const base = (c) => ({ id: c.id, kind: c.kind, ko: c.ko, head: c.head, en: c.en, season: c.season, person: c.person_name ? { name: c.person_name, role: c.person_role, intro: c.person_intro, hasPhoto: !!c.photo_key } : null, tone: c.tone, lead: c.lead, body: c.body, flow: c.flow, open: c.open, close: c.close });
  const songsOf = async (ids, onlySale) => { const m = new Map(ids.map((i) => [i, []])); if (ids.length) for (const s of await db.query(`${SONGS} where cs.collection_id = any($1) ${onlySale ? "and s.status='on_sale'" : ''} order by cs.sort`, [ids])) { const { collection_id: k, ...x } = s; m.get(k).push(x); } return m; };

  // ── 고객 ──
  /* 볼 수 있는 컬렉션 = 임시 저장이 아니고, 공개 기간 안(한국 날짜, 양 끝 포함)이고, 판매중인 곡이 하나라도 있는 것 */
  const live = async (id) => {
    const rows = await db.query(`${SQL} where not c.hold and c.open_on <= $1::date and (c.close_on is null or c.close_on >= $1::date) ${id ? 'and c.id=$2' : ''} order by c.sort, c.created_at desc`, id ? [kstDate(), id] : [kstDate()]);
    const m = await songsOf(rows.map((r) => r.id), true); return rows.map((r) => ({ r, songs: m.get(r.id) })).filter((x) => x.songs.length);
  };
  app.get('/api/v1/collections', async (c) => {
    const k = c.req.query('kind'); if (k && !COLL_KINDS[k]) throw E.validation('없는 종류입니다', 'kind');
    return h.ok(c, (await live()).filter((x) => !k || x.r.kind === k).map(({ r, songs }) => { const { body, ...b } = base(r); return { ...b, head: collHead(b, songs.length), n: songs.length, top: songs.slice(0, 3).map((s) => ({ code: s.code, title: s.title })) }; }));
  });
  app.get('/api/v1/collections/:id', async (c) => {
    const [x] = await live(c.req.param('id')); if (!x) throw E.notFound('지금은 볼 수 없는 컬렉션입니다');
    const b = base(x.r); let personTotal = null;
    if (b.person) personTotal = (await db.query("select count(distinct s.code)::int n from score s join score_right r on r.score_code=s.code join payee p on p.id=r.payee_id where s.status='on_sale' and p.name=$1", [b.person.name]))[0].n;   // 「○○ 악보 전체 N곡 보기」
    return h.ok(c, { ...b, head: collHead(b, x.songs.length), n: x.songs.length, personTotal, scores: x.songs.map(({ status, ...s }) => s) });
  });
  app.get('/api/v1/collections/:id/photo', async (c) => {
    const [r] = await db.query('select photo_key from collection where id=$1 and not hold', [c.req.param('id')]); if (!r?.photo_key) throw E.notFound('사진이 없습니다');
    const b = await storage.get(r.photo_key); return c.body(b, 200, { 'Content-Type': r.photo_key.endsWith('.png') ? 'image/png' : 'image/jpeg', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'public, max-age=3600' });
  });

  // ── 관리자 ──
  const one = async (id) => { const [r] = await db.query(`${SQL} where c.id=$1`, [id]); if (!r) throw E.notFound('없는 컬렉션입니다'); return r; };
  const full = async (id) => { const r = await one(id); const songs = (await songsOf([id], false)).get(id); return { ...base(r), hold: r.hold, status: collState({ ...r, open: r.open, close: r.close }, kstDate()), version: r.version, n: songs.length, visible: songs.filter((s) => s.status === 'on_sale').length, scores: songs.map((s) => ({ code: s.code, title: s.title, status: s.status, label: s.label, why: s.why })) }; };
  const read = async (b, was) => {
    const songs = Array.isArray(b.scores) ? b.scores : []; const x = { ...b, codes: songs.map((s) => s.code), notes: Object.fromEntries(songs.map((s) => [s.code, { label: s.label, why: s.why }])) };
    const bad = collCheck(x, { draft: b.hold === true }); if (bad) throw E.validation(bad[1], bad[0] === 'codes' || bad[0] === 'notes' ? 'scores' : bad[0]);
    for (const k of ['open', 'close']) if (b[k] && !isDay(b[k])) throw E.validation('날짜를 확인해 주세요', k);
    if (b.person?.role && !COLL_ROLES.includes(b.person.role)) throw E.validation('역할은 편곡 · 작곡 · 작사 중 하나입니다', 'person');
    if (x.codes.length) { const have = await db.query('select code from score where code = any($1)', [x.codes]); const miss = x.codes.filter((k) => !have.some((s) => s.code === k)); if (miss.length) throw E.validation(`없는 악보입니다 (${miss.join(', ')})`, 'scores'); }
    const p = b.kind === 'person' ? b.person || {} : {};
    let photo = b.kind === 'person' ? was?.photo_key || null : null; if (b.person && b.person.photoUploadId === null) photo = null;
    if (b.kind === 'person' && p.photoUploadId) {
      const [u] = await db.query('select * from upload where id=$1 and not used', [String(p.photoUploadId)]); if (!u) throw E.validation('올린 사진을 찾을 수 없습니다', 'person');
      const f = await storage.get(u.storage_key); const png = f.subarray(0, 4).toString('hex') === '89504e47'; if (!png && f.subarray(0, 3).toString('hex') !== 'ffd8ff') throw E.rule('FILE_REJECTED', '사진은 JPG · PNG만 올릴 수 있습니다'); if (f.length > 2 * 1024 * 1024) throw E.rule('FILE_REJECTED', '사진은 2MB까지입니다');
      photo = `collections/${randomBytes(8).toString('hex')}.${png ? 'png' : 'jpg'}`; await storage.put(photo, f); await db.query('update upload set used=true where id=$1', [u.id]);
    }
    return { songs, v: [b.kind, String(b.ko).trim(), b.head || null, b.en || null, b.kind === 'season' ? b.season || null : null, p.name ? String(p.name).trim() : null, p.name ? p.role || '편곡' : null, p.intro || null, photo, b.tone || COLL_KINDS[b.kind].tone, b.lead || null, b.body || null, b.flow === true, b.hold === true, b.open || kstDate(), b.close || null] };
  };
  const putSongs = async (q, id, songs) => { await q.query('delete from collection_score where collection_id=$1', [id]); for (const [i, s] of songs.entries()) await q.query('insert into collection_score(collection_id,score_code,sort,label,why) values($1,$2,$3,$4,$5)', [id, s.code, i + 1, String(s.label || '').trim() || null, String(s.why || '').trim() || null]); };
  const COLS = ['kind', 'ko', 'head', 'en', 'season', 'person_name', 'person_role', 'person_intro', 'photo_key', 'tone', 'lead', 'body', 'flow', 'hold', 'open_on', 'close_on'];

  app.get(`${P}/collections`, async (c) => {
    await h.admin(c); const rows = await db.query(`${SQL} order by c.sort, c.created_at desc`); const m = await songsOf(rows.map((r) => r.id), false);
    return h.ok(c, rows.map((r) => ({ id: r.id, kind: r.kind, ko: r.ko, season: r.season, person: r.person_name, open: r.open, close: r.close, status: collState(r, kstDate()), n: m.get(r.id).length, visible: m.get(r.id).filter((s) => s.status === 'on_sale').length })), { limit: COLL_LIMIT });
  });
  app.get(`${P}/collections/:id`, async (c) => { await h.admin(c); return h.ok(c, await full(c.req.param('id'))); });
  app.post(`${P}/collections`, async (c) => {
    const a = await h.admin(c, 'manager'); const b = await h.body(c); const { songs, v } = await read(b); const id = `c${randomBytes(5).toString('hex')}`;
    await db.tx(async (q) => {
      await q.query('update collection set sort=sort+1', []);   // 새로 만든 것이 목록 맨 앞
      await q.query(`insert into collection(id,sort,${COLS.join(',')}) values($1,1,${COLS.map((_, i) => `$${i + 2}`).join(',')})`, [id, ...v]); await putSongs(q, id, songs); await h.audit(q, a, `collection:${id}`, 'create', null, b);
    });
    return h.ok(c, await full(id), 201);
  });
  /* 순서 — 고객 화면 「컬렉션」 모음의 순서. :id보다 먼저 등록해야 합니다 */
  app.put(`${P}/collections/order`, async (c) => {
    const a = await h.admin(c, 'manager'); const { ids = [] } = await h.body(c); const now = (await db.query('select id from collection order by sort')).map((r) => r.id);
    if (ids.length !== now.length || new Set(ids).size !== now.length || ids.some((x) => !now.includes(x))) throw E.validation('모든 컬렉션을 한 번씩 보내 주세요', 'ids');
    await db.tx(async (q) => { for (const [i, x] of ids.entries()) await q.query('update collection set sort=$2 where id=$1', [x, i + 1]); await h.audit(q, a, 'collection', 'order', { ids: now }, { ids }); }); return h.ok(c, { ids });
  });
  /* 고치기 — 읽을 때 받은 version을 함께 보냅니다. 그 사이 다른 사람이 고쳤으면 409로 막아 덮어쓰지 않습니다 */
  app.put(`${P}/collections/:id`, async (c) => {
    const a = await h.admin(c, 'manager'); const id = c.req.param('id'); const was = await one(id); const b = await h.body(c); const before = await full(id);
    if (Number(b.version) !== was.version) throw E.conflict('STALE', '그 사이 다른 사람이 이 컬렉션을 고쳤습니다 — 새로 열어 확인해 주세요');
    const { songs, v } = await read(b, was);
    await db.tx(async (q) => {
      const r = await q.query(`update collection set ${COLS.map((k, i) => `${k}=$${i + 3}`).join(',')}, version=version+1, updated_at=now() where id=$1 and version=$2 returning id`, [id, was.version, ...v]); if (!r.length) throw E.conflict('STALE', '그 사이 다른 사람이 이 컬렉션을 고쳤습니다 — 새로 열어 확인해 주세요');
      await putSongs(q, id, songs); await h.audit(q, a, `collection:${id}`, 'update', before, b);
    });
    if (was.photo_key && was.photo_key !== v[8]) await storage.del(was.photo_key); return h.ok(c, await full(id));
  });
  app.delete(`${P}/collections/:id`, async (c) => {
    const a = await h.admin(c, 'manager'); const id = c.req.param('id'); const was = await one(id); const before = await full(id);
    await db.tx(async (q) => { await q.query('delete from collection where id=$1', [id]); await h.audit(q, a, `collection:${id}`, 'delete', before, null); }); if (was.photo_key) await storage.del(was.photo_key); return c.body(null, 204);
  });
}
/** 이 곡이 든 컬렉션 — 악보 상세(A-03)의 컬렉션 카드 */
export const collectionsOf = async (db, code) => db.query(`select c.id, c.ko, c.tone, c.lead, cs.label, cs.why from collection_score cs join collection c on c.id=cs.collection_id where cs.score_code=$1 and not c.hold and c.open_on <= $2::date and (c.close_on is null or c.close_on >= $2::date) order by c.sort`, [code, kstDate()]);
