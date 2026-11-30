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
