// 지급 명세서 — 번호 · 메일 문구. 화면(src/admin.jsx)과 서버가 같은 규칙을 씁니다 (12/23, S-14 · S-15)

/** 명세서 번호 — 정산 달 6자리 + 권리자 번호 4자리. 다시 발행하면 뒤에 -2, -3 … (예: 202611-0012, 202611-0012-2) */
export const statementNo = (month, payeeId, version = 1) => `${month.replace('-', '')}-${String(payeeId).padStart(4, '0')}${version > 1 ? `-${version}` : ''}`;

const won = (n) => `${Number(n || 0).toLocaleString('ko-KR')}원`;
export const monthKo = (m) => `${m.slice(0, 4)}년 ${Number(m.slice(5))}월`;

/** 메일 기본 문구 — 기본 설정(statementMail)에서 고칠 수 있습니다. {중괄호} 자리는 보낼 때 사람마다 채웁니다 */
export const STATEMENT_MAIL = {
  subject: '[중앙아트] {정산월} 저작권료 지급 명세서 — {이름} 님',
  body: '{이름} 님, 안녕하세요. 중앙아트입니다.\n\n{정산월} 저작권료 지급 명세서를 보내 드립니다.\n이번 달 지급액은 {지급액}입니다.\n\n{안내}\n\n내역에 궁금한 점이 있으시면 이 메일로 답장해 주세요.',
};
export const MAIL_VARS = ['이름', '정산월', '지급액', '명세서번호', '안내'];

/** 틀에 없는 {자리}가 있으면 이름을 돌려줍니다 — 저장할 때 오타를 막습니다 */
export const unknownVars = (text) => [...String(text).matchAll(/\{([^{}]*)\}/g)].map((m) => m[1]).filter((k) => !MAIL_VARS.includes(k));

/** 한 사람의 메일 — d: { name, month, pay, no, gross, carryIn, carryFrom, locked } */
export function statementMail(tpl, d) {
  const guide = [
    d.carryIn < 0 ? `${monthKo(d.carryFrom)}에 남은 금액 ${won(-d.carryIn)}을 이번 달 계산액 ${won(d.gross)}에서 뺐습니다.` : '',
    d.locked ? '첨부 파일은 생년월일 6자리(예: 800101)를 넣으면 열립니다.' : '첨부 파일은 암호 없이 열립니다.',
  ].filter(Boolean).join('\n');
  const v = { 이름: d.name, 정산월: monthKo(d.month), 지급액: won(d.pay), 명세서번호: d.no, 안내: guide };
  const fill = (t) => String(t).replace(/\{([^{}]*)\}/g, (all, k) => (k in v ? v[k] : all));
  return { subject: fill(tpl.subject || STATEMENT_MAIL.subject).replace(/[\r\n]+/g, ' '), text: fill(tpl.body || STATEMENT_MAIL.body) };
}
