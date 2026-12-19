// CSV(엑셀) 내보내기 — 수식 주입 막기 포함. 시안 src/admin.jsx csvCell · csvText와 같습니다.

/** 한 칸. 글자가 = + - @ 로 시작하면 앞에 ' 를 붙여 엑셀이 수식으로 실행하지 않게 합니다. 숫자(-1000)는 그대로 */
export function csvCell(c) {
  let v = String(c == null ? '' : c).replace(/\s+/g, ' ').trim();
  if (/^[=+\-@]/.test(v) && !/^[-+]?\d[\d,.]*$/.test(v)) v = "'" + v;
  return '"' + v.replace(/"/g, '""') + '"';
}
export const csvText = (rows) => rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
/** 엑셀에서 한글이 깨지지 않게 BOM을 붙인 바이트 */
export const csvFileBytes = (rows) => new TextEncoder().encode('﻿' + csvText(rows));

/** CSV 읽기 (RFC 4180) — 따옴표 안의 쉼표 · 줄바꿈 · "" 를 그대로 읽습니다. 앞의 BOM은 뺍니다 (12/19 검토 반영. 전: 쉼표로만 나눠 칸이 밀림) */
export function parseCsv(text) {
  const s = String(text || '').replace(/^\uFEFF/, ''); const rows = []; let row = []; let cell = ''; let q = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (q) { if (ch === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; continue; }
    if (ch === '"') q = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && s[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.map((r) => r.map((x) => x.trim())).filter((r) => r.some((x) => x !== ''));
}
