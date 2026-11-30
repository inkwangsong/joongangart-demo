// 저작권료 계산 — 정책 S-04 · S-06 · S-07. 시안 src/admin.jsx Royalty()의 집계와 같은 식입니다.
//   곡별 판매액 = 판매 부수 × 주문 시점 단가 (환불된 건은 빼고 넘겨 주세요)
//   한 사람의 곡별 지급액 = round(곡별 판매액 × 그 사람의 요율 / 100)
//   사람별 지급액 = 그 사람이 들어간 모든 곡의 합

/**
 * @param {Record<string, number>} sales   상품코드 → 그 달 판매 부수
 * @param {Record<string, {role:string,name:string,rate:number}[]>} rights  상품코드 → 권리자
 * @param {(code:string)=>number} priceOf  상품코드 → 1부 단가(원)
 */
export function computeRoyalty(sales, rights, priceOf) {
  const people = new Map(); let totalCopies = 0; let totalPay = 0;
  for (const [code, copies] of Object.entries(sales)) {
    const amount = copies * priceOf(code);
    totalCopies += copies;
    for (const r of rights[code] || []) {
      const pay = Math.round(amount * (r.rate / 100));
      totalPay += pay;
      const p = people.get(r.name) || { name: r.name, roles: [], lines: [], copies: 0, pay: 0 };
      if (!p.roles.includes(r.role)) p.roles.push(r.role);
      p.lines.push({ code, role: r.role, rate: r.rate, copies, sales: amount, pay });
      p.copies += copies; p.pay += pay;
      people.set(r.name, p);
    }
  }
  return { totalCopies, totalPay, payees: [...people.values()].sort((a, b) => b.pay - a.pay) };
}
