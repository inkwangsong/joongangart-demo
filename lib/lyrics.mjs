// 가사 TXT — 정책 P-12. 시안(src/admin.jsx parseLyricsTxt · src/shop.jsx lyricsText)에서 그대로 옮긴 순수 함수입니다.
// 형식: UTF-8(BOM) · CRLF · 빈 줄 하나 = 슬라이드 한 장 · 맨 앞 덩어리는 곡명 + 크레딧

/** 크레딧 줄(Music by … / Arr. by … / Words by …) — 이 줄이 있는 덩어리에서 새 곡이 시작됩니다 */
export const CREDIT_RE = /(Music|Arr\.|Words|Lyrics)[^가-힣]*?\bby\b/i;

/** TXT 한 파일(곡 하나 또는 곡집 전체)을 곡 목록으로 나눕니다 */
export function parseLyricsTxt(text) {
  const blocks = String(text || '').replace(/^﻿/, '').replace(/\r\n?/g, '\n').split(/\n\s*\n/)
    .map((b) => b.split('\n').map((l) => l.trim()).filter(Boolean)).filter((b) => b.length);
  const songs = []; let cur = null;
  blocks.forEach((b, i) => {
    if (b.some((l) => CREDIT_RE.test(l)) || (i === 0 && !cur)) {
      cur = { title: b[0], credit: b.filter((l) => CREDIT_RE.test(l)).join(' · '),
        sub: b.slice(1).filter((l) => !CREDIT_RE.test(l)).join(' '), slides: [] };
      songs.push(cur);
    } else if (cur) cur.slides.push(b);
  });
  return songs;
}

/** 곡명 비교용 열쇠 — 괄호 · 문장부호 · 띄어쓰기를 빼고 맞춥니다 (곡집 가사 → 수록곡 연결) */
export const titleKey = (t) => String(t || '').replace(/\(.*?\)|[!?.,·\s/]/g, '').toLowerCase();

/** 곡 목록을 자막 프로그램용 TXT 글로. songs: [{ title, credit, slides: string[][] }] — 고른 순서대로 */
export function toLyricsTxt(songs) {
  const NL = '\r\n';
  return songs.filter((s) => s.slides && s.slides.length).map((s) => {
    const head = [s.title, s.credit].filter(Boolean).join(NL);
    return [head, ...s.slides.map((sl) => sl.join(NL))].join(NL + NL);
  }).join(NL + NL) + NL;
}

/** 파일로 내보낼 바이트 — 앞에 BOM을 붙입니다(메모장 · 자막 프로그램에서 한글이 깨지지 않게) */
export const lyricsFileBytes = (songs) => new TextEncoder().encode('﻿' + toLyricsTxt(songs));

/** 세 줄이 넘는 장 — 화면에서 넘칠 수 있어 관리자에 표시합니다 */
export const longSlides = (song, max = 3) => song.slides.filter((sl) => sl.length > max).length;
