// 권리자(받는 사람) — 정책 S-12

/** 이름 비교 열쇠 — 띄어쓰기만 다른 이름(진선미 · 진 선미)은 같은 사람으로 봅니다. DB의 nameKey(유일) */
export const nameKey = (n) => String(n || '').replace(/\s+/g, '');
export const isEmail = (m) => /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(String(m || ''));
export const isBirth6 = (v) => /^\d{6}$/.test(String(v || ''));

/** 연락처 상태 — API 응답의 contact 값 */
export function contactState(p) {
  if (p.status === 'stopped') return 'stopped';
  if (!p.email) return 'need_email';
  if (!p.hasBirth && p.kind !== 'company') return 'need_birth';   // 법인 · 단체는 생년월일 없이 — 명세서를 암호 없이 보냄 (12/19)
  return 'ok';
}

/** 악보를 저장할 때: 명단에 없는 이름만 골라냅니다(새 권리자로 생성할 대상) */
export function newPayeeNames(names, existingNames) {
  const known = new Set(existingNames.map(nameKey));
  const out = [];
  for (const raw of names) {
    const n = String(raw || '').trim(); const k = nameKey(n);
    if (n && !known.has(k)) { known.add(k); out.push(n); }
  }
  return out;
}
