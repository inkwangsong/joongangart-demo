// PDF — 워터마크(L-07 · L-09), 묶어 받기(DL-07), 여는 암호와 권한(DL-05 · DL-06), 지급 명세서(S-11)
import { PDFDocument, rgb, degrees } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const run = promisify(execFile);
// 글꼴은 한글 11,172자 + 영문 · 기호만 남긴 파일을 통째로 넣습니다.
// pdf-lib의 자동 subset은 한글 글리프를 빠뜨려(글자는 추출되는데 화면 · 인쇄에 안 보임) 쓰지 않습니다 — test의 '눈으로 보이는가' 검사가 이것을 잡습니다.
const FONT = readFileSync(new URL('../fonts/Pretendard-Medium.subset.ttf', import.meta.url));
const embed = (doc) => { doc.registerFontkit(fontkit); return doc.embedFont(FONT, { subset: false }); };
const WM_COLOR = rgb(0x4a / 255, 0x55 / 255, 0x78 / 255);   // #4A5578 — 흑백 복사해도 읽히는 연한 남색
const WM_SIZE = 7; const WM_TOP = 15;                        // 7pt · 용지 위쪽 끝에서 15pt 아래(재단 시 잘림 방지). 12/20 — 하단 → 상단: 악보 하단에는 원래 저작권 표기가 있음. 기록: 전 WM_BOTTOM 15

/** 워터마크 한 줄 — 문구는 정책 L-09에서 고정. 연락처 · 회원 ID는 넣지 않습니다(L-10).
    12/20 두 줄 → 한 줄: 악보마다 위 여백이 달라, 여백이 좁은 악보에서 제목 위를 덮지 않게 높이를 7pt 한 줄로 줄임.
    기록: 전에는 ① 「중앙아트 J&A MUSIC · 주문 … · N회차 발급」 ② 「○○님 N부 인쇄 허용 · 파일 재배포 및 초과 인쇄 금지」 두 줄 */
const WM_NAME_MAX = 20;   // 12/21 — 구매자 이름(단체명)이 아주 길면 20자에서 줄임(…). 누구 것인지는 주문번호로 찾습니다
export const watermarkLines = ({ orderNo, round, buyer, copies }) => {
  const name = [...String(buyer || '')]; const who = name.length > WM_NAME_MAX ? name.slice(0, WM_NAME_MAX - 1).join('') + '…' : name.join('');
  return [`중앙아트 J&A MUSIC · 주문 ${orderNo} · ${round}회차 · ${who}님 ${copies}부 인쇄 허용 · 재배포 및 초과 인쇄 금지`];
};

/** 보이는 면의 상단 가운데에 찍습니다(12/20부터. 전: 하단) — 면 회전(/Rotate 90 · 180 · 270)과 MediaBox 원점(x, y가 0이 아닌 스캔본)을 보정합니다 (12/19 검토 반영. 전: 회전 · 원점 무시) */
function stamp(font, pages, lines) {
  for (const page of pages) {
    const { x: bx, y: by, width: w, height: hgt } = page.getMediaBox();
    const rot = ((page.getRotation().angle % 360) + 360) % 360;
    const visW = rot === 90 || rot === 270 ? hgt : w;
    lines.forEach((t, i) => {
      const visH = rot === 90 || rot === 270 ? w : hgt;
      /* 12/21 — 좁은 판형(옥타보 · B5)에 긴 구매자 이름(단체명)이면 좌우 20pt 여백 안에 들도록 글자를 줄임(최소 4.5pt). 외부 검토 반영.
         보통은 7pt 그대로 — 이름 3자 314pt · 32자 410pt(옥타보 폭 504pt) */
      const size = Math.max(4.5, Math.min(WM_SIZE, (WM_SIZE * (visW - 40)) / font.widthOfTextAtSize(t, WM_SIZE)));
      const tw = font.widthOfTextAtSize(t, size); const up = visH - WM_TOP - WM_SIZE - i * (WM_SIZE + 2); const start = (visW - tw) / 2;   /* up = 보이는 면 아래에서 글자 바닥까지(줄여도 바닥선은 같은 자리) */
      const at = { 0: { x: bx + start, y: by + up }, 90: { x: bx + w - up, y: by + start }, 180: { x: bx + w - start, y: by + hgt - up }, 270: { x: bx + up, y: by + hgt - start } }[rot] || { x: bx + start, y: by + up };
      page.drawText(t, { ...at, rotate: degrees(rot), size, font, color: WM_COLOR });
    });
  }
}

/** 워터마크가 차지하는 띠 — 위쪽 끝에서 15pt부터 7pt 높이. 그 아래 5pt까지 비어 있어야 악보와 겹치지 않습니다 */
export const WM_SAFE_TOP = WM_TOP + WM_SIZE + 5;   // 27pt ≈ 9.5mm
/** 면마다 위쪽 끝에서 처음 잉크(글자 · 오선)가 나오는 높이(pt) — 악보를 올릴 때 워터마크와 겹칠지 검사합니다 (12/20).
    보이는 방향 그대로(회전 반영) 36dpi 흑백으로 위쪽 60pt만 그려 봅니다. poppler(pdftoppm)가 없으면 null */
export async function topMargins(bytes, maxPages = 60) {
  const dir = await mkdtemp(join(tmpdir(), 'tm-'));
  try {
    await writeFile(join(dir, 'in.pdf'), bytes);
    /* 12/21 — 15초 안에 못 그리면(큰 스캔본) 검사를 건너뜀(null → 「검사 못 함」). 외부 검토 반영. 그림 악보 60면도 보통 0.1초 */
    try { await run('pdftoppm', ['-r', '36', '-gray', '-l', String(maxPages), '-H', '30', join(dir, 'in.pdf'), join(dir, 'p')], { timeout: 15000 }); } catch { return null; }
    const { readdir } = await import('node:fs/promises');
    const files = (await readdir(dir)).filter((f) => f.endsWith('.pgm')).sort((x, y) => Number(x.match(/(\d+)\.pgm$/)[1]) - Number(y.match(/(\d+)\.pgm$/)[1]));
    const out = [];
    for (const [i, f] of files.entries()) {
      const b = await readFile(join(dir, f)); const m = /^P5\s+(\d+)\s+(\d+)\s+(\d+)\s/.exec(b.subarray(0, 30).toString('latin1'));
      const w = +m[1]; const hh = +m[2]; const px = b.subarray(m[0].length); let row = null;
      for (let y = 0; y < hh && row === null; y++) for (let x = 0; x < w; x++) if (px[y * w + x] < 180) { row = y; break; }
      out.push({ page: i + 1, top: row === null ? null : Math.round(row * 72 / 36) });   // null = 위 60pt 안에 아무것도 없음
    }
    return out;
  } finally { await rm(dir, { recursive: true, force: true }); }
}

/** 한 곡 — 모든 면 상단에 표기 */
export async function watermark(srcBytes, info) {
  const doc = await PDFDocument.load(srcBytes);
  stamp(await embed(doc), doc.getPages(), watermarkLines(info));
  doc.setTitle(info.title || ''); doc.setProducer('Joongang Art J&A MUSIC'); doc.setSubject(`order ${info.orderNo} #${info.round}`);
  return doc.save();
}

/** 묶어 받기 — 곡마다 그 곡의 부수로 워터마크, 쪽은 곡마다 1면부터(원본 쪽 그대로), 맨 앞 수록 곡 목록은 선택 */
export async function mergeScores(parts, { cover = true, buyer } = {}) {
  const out = await PDFDocument.create(); const font = await embed(out);   // 글꼴은 한 번만 넣습니다
  const srcs = []; for (const p of parts) { const doc = await PDFDocument.load(p.bytes); srcs.push({ ...p, doc, pages: doc.getPageCount() }); }
  if (cover) {
    const pg = out.addPage([595.28, 841.89]); let y = 760;
    pg.drawText('수록 곡', { x: 60, y, size: 18, font }); y -= 14;
    pg.drawText(`${buyer}님 · ${srcs.length}곡`, { x: 60, y: y - 8, size: 9, font, color: WM_COLOR }); y -= 44;
    srcs.forEach((s, i) => {
      pg.drawText(`${i + 1}. ${s.info.title}`, { x: 60, y, size: 11, font });
      pg.drawText(`${s.pages}면 · ${s.info.copies}부`, { x: 440, y, size: 10, font, color: WM_COLOR }); y -= 22;   // 통합 면 번호가 아니라 곡별 분량
    });
  }
  for (const s of srcs) {
    const pages = await out.copyPages(s.doc, s.doc.getPageIndices()); pages.forEach((pg) => out.addPage(pg));
    stamp(font, pages, watermarkLines(s.info));
  }
  return out.save();
}

/** 여는 암호 + 권한: 인쇄는 허용, 글자 복사 · 편집은 막음. qpdf가 필요합니다(없으면 오류) */
export async function protect(bytes, userPw, ownerPw) {
  const dir = await mkdtemp(join(tmpdir(), 'ja-pdf-'));
  try {
    await writeFile(join(dir, 'in.pdf'), bytes);
    await run('qpdf', ['--encrypt', userPw, ownerPw, '256', '--print=full', '--modify=none', '--extract=n', '--', join(dir, 'in.pdf'), join(dir, 'out.pdf')]);
    return await readFile(join(dir, 'out.pdf'));
  } finally { await rm(dir, { recursive: true, force: true }); }
}

/** 지급 명세서 — 한 사람. 곡이 많으면 다음 면으로 넘기고 표 머리를 다시 그립니다 (12/19 검토 반영. 전: 한 면만, 40곡쯤부터 잘림) */
export async function statementPdf({ company, month, issued, payee, lines, total, gross = total, carryIn = 0, carryFrom = null, carryOut = 0, no = null, adjustments = [], draft = false }) {
  const doc = await PDFDocument.create(); const font = await embed(doc); const won = (n) => `${Number(n).toLocaleString('ko-KR')}원`;
  const COLS = [50, 110, 300, 350, 395, 440, 500]; const BOTTOM = 70;
  let pg = doc.addPage([595.28, 841.89]); let y = 780;
  const T = (t, x, size = 10, color = rgb(0.1, 0.1, 0.15)) => pg.drawText(String(t), { x, y, size, font, color });
  const head = () => { ['코드', '곡명', '역할', '요율', '부수', '판매액', '지급액'].forEach((h, i) => T(h, COLS[i], 8.5, WM_COLOR)); y -= 16; };
  T('저작권료 지급 명세서', 50, 18); y -= 26; T(`${month} · ${draft ? '확정 전 미리보기 — 금액이 바뀔 수 있습니다' : `발행 ${issued}`} · ${company}`, 50, 9, WM_COLOR); if (no) T(`명세서 번호 ${no}`, 400, 9, WM_COLOR); y -= 36;
  T(`${payee} 님`, 50, 13); T(`지급액 ${won(total)}`, 400, 13); y -= 30; head();
  for (const l of lines) {
    if (y < BOTTOM) { pg = doc.addPage([595.28, 841.89]); y = 790; T(`${payee} 님 · ${month} (이어서)`, 50, 9, WM_COLOR); y -= 24; head(); }
    [l.code, String(l.title).slice(0, 22), l.role, `${Number(l.rate)}%`, l.copies, Number(l.sales).toLocaleString('ko-KR'), Number(l.pay).toLocaleString('ko-KR')]
      .forEach((v, i) => T(v, COLS[i], 9));
    y -= 16;
  }
  // 이월 상계(12/19) — 계산액 · 이월 차감 · 지급액을 따로 적어 어디서 얼마가 빠졌는지 남깁니다
  const linesPay = lines.reduce((n, l) => n + l.pay, 0); const sumRows = adjustments.length ? [['곡별 합계', linesPay], ['금액 조정', adjustments.reduce((n, x) => n + x.amount, 0)]] : [];
  sumRows.push(['이번 달 계산액', gross]);
  if (carryIn < 0) sumRows.push([`이월 차감 (${carryFrom}부터 남은 금액)`, carryIn]);
  sumRows.push(['지급액', total]);
  if (carryOut < 0) sumRows.push(['다음 수익 달로 이월', carryOut]);
  if (y < BOTTOM + 16 * sumRows.length + 30) { pg = doc.addPage([595.28, 841.89]); y = 790; }
  y -= 8; pg.drawLine({ start: { x: 50, y: y + 10 }, end: { x: 545, y: y + 10 }, thickness: 0.5, color: WM_COLOR });
  for (const [k, v] of sumRows) { T(k, 300, 9.5); T(won(v), 470, 9.5); y -= 16; }
  if (adjustments.length) { y -= 6; for (const x of adjustments) { const t = `조정 ${x.amount > 0 ? '+' : ''}${won(x.amount)} — ${x.reason}`; for (let i = 0; i < t.length; i += 56) { if (y < 50) { pg = doc.addPage([595.28, 841.89]); y = 790; } T((i ? '   ' : '· ') + t.slice(i, i + 56), 50, 8.5); y -= 14; } } }
  y -= 12; T('※ 금액은 원 단위이며, 환불은 환불한 달에 뺍니다. 한 달 합계가 0원 이하면 그 달은 지급하지 않고, 모자란 금액을 다음 수익 달에서 뺍니다.', 50, 8, WM_COLOR);
  const n = doc.getPageCount(); if (n > 1) doc.getPages().forEach((p, i) => p.drawText(`${i + 1} / ${n}`, { x: 285, y: 30, size: 8, font, color: WM_COLOR }));
  return doc.save();
}

/** 시험 · 시드용 악보 PDF(오선만 그린 빈 악보) */
export async function samplePdf(title, pages = 2) {
  const doc = await PDFDocument.create(); const font = await embed(doc);
  for (let p = 0; p < pages; p++) {
    const pg = doc.addPage([595.28, 841.89]);
    if (p === 0) pg.drawText(title, { x: 60, y: 780, size: 20, font });
    for (let s = 0; s < 8; s++) for (let l = 0; l < 5; l++) { const y = 700 - s * 80 - l * 7; pg.drawLine({ start: { x: 60, y }, end: { x: 535, y }, thickness: 0.5 }); }
    pg.drawText(String(p + 1), { x: 292, y: 40, size: 9, font });
  }
  return doc.save();
}
