// 컬렉션 — 고객 화면 · 관리자 시안 · 서버가 같이 쓰는 규칙 (A-06 · D-10, 12/24)
// 종류가 달라도 화면 틀은 하나입니다. 종류는 「무엇을 적게 할지」와 「기본값」만 바꿉니다. 새 종류가 필요하면 COLL_KINDS에 한 줄을 더하면 됩니다.
export const COLL_LIMIT = { songs: 12, ko: 20, head: 30, lead: 60, body: 300, label: 20, why: 120, name: 20, intro: 200 };
export const COLL_KINDS = {
  season: { n: '절기 · 예배 순서', short: '절기', d: '부활절, 고난주간, 추수감사절처럼 부르는 때가 정해진 곡', ko: '예: 이 산 위에', lead: '예: 사순절부터 부활주일까지, 절기의 흐름을 따라가는 구성입니다.', label: '부르는 때', labelEx: '예: 종려주일 입례', flow: true, tone: 'dawn' },
  person: { n: '사람', short: '사람', d: '편곡자 · 작곡가 한 사람의 곡', ko: '예: 신상우 편곡', lead: '예: 신상우 편곡의 합창을 한자리에 모았습니다.', label: '묶음', labelEx: '예: 고난주간, 무반주', flow: false, tone: 'night' },
  theme: { n: '주제 · 상황', short: '주제', d: '적은 인원, 청년부, 무반주처럼 사정에 맞춰 고른 곡', ko: '예: 적은 인원으로', lead: '예: 단원이 열 명 안팎인 성가대를 위해 골랐습니다.', label: '이럴 때', labelEx: '예: 반주자가 없을 때', flow: false, tone: 'green' },
};
export const COLL_ROLES = ['편곡', '작곡', '작사'];
export const COLL_TONE_KEYS = ['dawn', 'passion', 'advent', 'christmas', 'night', 'harvest', 'green', 'plain'];

/** 공개 상태 — 적어 두는 값이 아니라 기간과 오늘(YYYY-MM-DD, 한국)로 정합니다 */
export const collState = (c, today) => (c.hold ? '작성중' : c.open && c.open > today ? '예약' : c.close && c.close < today ? '기간 끝남' : '공개중');

/** 제목 윗줄 — 직접 적은 글이 있으면 그것, 없으면 종류에 맞춰 만듭니다 */
export const collHead = (c, n) => {
  if (c.head) return c.head; const s = c.season === '일반예배' ? '주일예배' : c.season;
  /* 제목에 이미 이름이 있으면(「신상우 편곡」) 되풀이하지 않습니다 */
  if (c.kind === 'person' && c.person && c.person.name && !String(c.ko || '').includes(c.person.name)) return `${c.person.name} ${c.person.role || '편곡'} ${n}곡`;
  return `중앙아트가 고른 ${c.kind === 'season' && s ? `${s} ` : ''}${n}곡`;
};

/** 저장할 수 있는지 — 문제가 있으면 [칸, 문구], 없으면 null. draft면 비어 있어도 됩니다 */
export function collCheck(c, { draft = false } = {}) {
  const L = COLL_LIMIT; const over = (v, n) => String(v || '').length > n; const codes = c.codes || []; const p = c.person || {};
  if (!COLL_KINDS[c.kind]) return ['kind', '컬렉션 종류를 골라 주세요'];
  if (!String(c.ko || '').trim()) return ['ko', '제목을 적어 주세요'];
  for (const [k, v, n, t] of [['ko', c.ko, L.ko, '제목은'], ['head', c.head, L.head, '제목 윗줄은'], ['lead', c.lead, L.lead, '한 줄 소개는'], ['body', c.body, L.body, '묶은 이유는'], ['person', p.name, L.name, '이름은'], ['person', p.intro, L.intro, '소개는']]) if (over(v, n)) return [k, `${t} ${n}자까지입니다`];
  if (codes.length > L.songs) return ['codes', `한 컬렉션에는 ${L.songs}곡까지 담을 수 있습니다`];
  if (new Set(codes).size !== codes.length) return ['codes', '같은 악보가 두 번 들어 있습니다'];
  if (c.open && c.close && c.open > c.close) return ['close', '끝나는 날이 시작하는 날보다 빠릅니다'];
  if (c.tone && !COLL_TONE_KEYS.includes(c.tone)) return ['tone', '없는 색입니다'];
  for (const nt of Object.values(c.notes || {})) { if (over(nt && nt.label, L.label)) return ['notes', `곡 앞 제목은 ${L.label}자까지입니다`]; if (over(nt && nt.why, L.why)) return ['notes', `곡마다 고른 이유는 ${L.why}자까지입니다`]; }
  if (draft) return null;
  if (c.kind === 'person' && !String(p.name || '').trim()) return ['person', '누구의 컬렉션인지 이름을 적어 주세요'];
  if (c.kind === 'season' && !c.season) return ['season', '절기를 골라 주세요'];
  return codes.length ? null : ['codes', '악보를 한 곡 이상 넣어 주세요'];
}

/* ── 시안 전용: 관리자에서 저장하면 같은 브라우저의 고객 화면에 바로 나오게 잇습니다. 실서비스에서는 서버(collection 표)가 맡습니다 ── */
const KEY = 'ja-colls'; const SEED_V = 1;
export const collLoad = (seed) => { try { const x = JSON.parse(localStorage.getItem(KEY) || 'null'); if (x && x.v === SEED_V && Array.isArray(x.rows)) return x.rows; } catch (e) { /* 저장을 못 읽는 곳 */ } return seed.map((c) => ({ ...c })); };
export const collStore = (rows) => { try { localStorage.setItem(KEY, JSON.stringify({ v: SEED_V, rows })); return true; } catch (e) { return false; } };
export const collReset = () => { try { localStorage.removeItem(KEY); } catch (e) { /* 무시 */ } };
export const collTouched = () => { try { return !!localStorage.getItem(KEY); } catch (e) { return false; } };

/* ── 홈 「중앙아트 추천」 블록 (A-01 · D-13, 12/24) — 남은 날을 보일지, 어떤 컬렉션을 걸지. 시안은 브라우저에, 실서비스는 site_doc.home.reco에 저장합니다 ── */
export const HOME_RECO = { dday: true, coll: '' };   // coll 빈 값 = 자동
export const recoLoad = () => { try { return { ...HOME_RECO, ...JSON.parse(localStorage.getItem('ja-home-reco') || '{}') }; } catch (e) { return { ...HOME_RECO }; } };
export const recoStore = (v) => { try { localStorage.setItem('ja-home-reco', JSON.stringify(v)); return true; } catch (e) { return false; } };
/** 무엇을 보일지 — 고객 화면과 관리자 안내가 같은 셈을 씁니다.
    live: 지금 볼 수 있는 컬렉션(관리자 순서) · season: 띄우는 기간에 든 가장 가까운 절기(없으면 null)
    돌려주는 left: 'days'(남은 날) · 'coll'(컬렉션 소개) · null(블록 없음) */
export const recoPick = (reco, live, season) => {
  const pin = reco.coll && live.find((c) => c.id === reco.coll);
  const coll = pin || (season && live.find((c) => c.season === season.k)) || live[0] || null;
  const days = !!(reco.dday && season && (!coll || coll.season === season.k));   // 걸어 둔 컬렉션이 다른 절기 · 주제면 남은 날과 어긋나므로 소개로
  return { coll, left: days ? 'days' : coll ? 'coll' : null };
};
