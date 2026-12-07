// 예시 데이터 넣기 — 개발 · 테스트용. 시안과 같은 악보 · 가사 · 권리자 · 요율이 들어갑니다.
import { readFileSync } from 'node:fs';
import { samplePdf } from '../src/pdf.mjs';
import { createAdmin } from '../src/admin.mjs';
import { nameKey } from '../../lib/payee.mjs';

export const DEV_ADMINS = [   // 개발 전용 계정. 운영에서는 만들지 않습니다
  { email: 'owner@dev.local', name: '대표(개발)', password: 'dev-owner-pw', role: 'owner' },
  { email: 'manager@dev.local', name: '담당(개발)', password: 'dev-manager-pw', role: 'manager' },
  { email: 'viewer@dev.local', name: '조회(개발)', password: 'dev-viewer-pw', role: 'viewer' },
];

export async function seed(db, { storage }) {
  const data = JSON.parse(readFileSync(new URL('./seed-data.json', import.meta.url), 'utf8'));
  for (const a of DEV_ADMINS) await createAdmin(db, a);
  const pdf = await samplePdf('예시 악보 (시드)', 2); const ids = {};
  for (const s of data.scores) {
    const bookCode = s.code.slice(0, 4);
    if (s.book) await db.query('insert into book(code,name) values($1,$2) on conflict do nothing', [bookCode, s.book]);
    await db.query("insert into score(code,book_code,title,arr,cat,voice,price,min_copies,status,file_version,pages) values($1,$2,$3,$4,$5,$6,$7,$8,'on_sale',1,2)",
      [s.code, s.book ? bookCode : null, s.title, s.arr || null, s.cat, s.voice || null, s.price, s.minCopies]);
    const key = `scores/${s.code}/v1.pdf`; await storage.put(key, pdf);
    await db.query('insert into score_file(score_code,version,storage_key,pages) values($1,1,$2,2)', [s.code, key]);
    const ly = data.lyrics[s.code];
    if (ly) await db.query('insert into score_lyrics(score_code,text,slides) values($1,$2,$3)', [s.code, ly.map((sl) => sl.join('\n')).join('\n\n'), ly.length]);
  }
  for (const [code, list] of Object.entries(data.rights)) for (const r of list) {
    if (!ids[r.name]) { const [p] = await db.query("insert into payee(name,name_key,email,source) values($1,$2,$3,'seed') returning id", [r.name, nameKey(r.name), `payee${Object.keys(ids).length + 1}@example.com`]); ids[r.name] = p.id; }
    await db.query('insert into score_right(score_code,payee_id,role,rate) values($1,$2,$3,$4)', [code, ids[r.name], r.role, r.rate]);
  }
  return { scores: data.scores.length, payees: Object.keys(ids).length };
}
