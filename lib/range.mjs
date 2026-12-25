/* 파트별 음역대(정책 P-10) — 고객 화면과 관리자가 같은 규칙을 씁니다(12/26 전에는 두 화면에 따로 적혀 있었음).
   표기는 과학적 음높이(가온 도 = C4, 반음은 # / b).
   편성은 네 가지로 묶어 두지 않습니다 — SA · SSATB · SSAATTBB처럼 S · A · T · B로 적은 편성이면 파트를 스스로 나눕니다. */
const NAME = { S: '소프라노', A: '알토', T: '테너', B: '베이스' };
export function partsOf(voice) {
  const v = String(voice || '').trim().toUpperCase();
  if (v === '독창') return ['V'];
  if (!/^[SATB]{1,12}$/.test(v)) return null;                 /* 총보 · 독주 · 피아노 등은 음역을 적지 않습니다 */
  const out = [];
  for (const c of 'SATB') { const n = v.split(c).length - 1; for (let i = 1; i <= n; i += 1) out.push(n === 1 ? c : c + i); }
  return out;
}
export const partName = (k) => (k === 'V' ? '독창' : `${NAME[k[0]] || k}${k.length > 1 ? ` ${k.slice(1)}` : ''}`);
export function midiOf(n) {
  const m = /^([A-Ga-g])([#b]?)(-?\d)$/.exec(String(n || '').trim());
  if (!m) return null;
  return 12 * (Number(m[3]) + 1) + { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1].toUpperCase()] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}
/* 아마추어 성가대 기준으로 ‘높은 편 · 낮은 편’이라고 알려 줄 선. 셋째부터는 둘째와 같은 선 */
const HIGH = { S: 'A5', S1: 'A5', S2: 'G5', A: 'D5', A1: 'D5', A2: 'C5', T: 'A4', T1: 'A4', T2: 'G4', B: 'E4', B1: 'E4', B2: 'D4', V: 'A5' };
const LOW = { S: 'B3', S1: 'C4', S2: 'B3', A: 'E3', A1: 'G3', A2: 'E3', T: 'B2', T1: 'C3', T2: 'B2', B: 'E2', B1: 'F2', B2: 'D2', V: 'B3' };
const line = (t, k) => midiOf(t[k] || t[k[0] + '2'] || t[k[0]]);
export const isHigh = (k, hi) => midiOf(hi) != null && midiOf(hi) >= line(HIGH, k);
export const isLow = (k, lo) => midiOf(lo) != null && midiOf(lo) <= line(LOW, k);
/* 편성 이름 — SSATB → 혼성 5부 · SSAA → 여성 4부 · TB → 남성 2부. 합창이 아니면 적힌 그대로 */
export function voiceName(voice) {
  const v = String(voice || '').trim().toUpperCase(); const ks = partsOf(v);
  if (!ks || v === '독창' || ks.length < 2) return voice;
  const hi = /[SA]/.test(v), lo = /[TB]/.test(v);
  return `${hi && lo ? '혼성' : hi ? '여성' : '남성'} ${ks.length}부`;
}
