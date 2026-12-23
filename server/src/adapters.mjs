// 바깥 서비스 연결 자리 — 지금은 개발 · 테스트용 가짜입니다.
// 실서비스에서는 같은 모양(함수 이름 · 인자 · 돌려주는 값)으로 진짜를 끼웁니다. 서버 코드는 바꾸지 않습니다.
import { mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { dirname, join } from 'node:path';
import { sign, safeEq } from './core.mjs';

/** 파일 저장소 — 실서비스: S3 계열(원본 버킷은 비공개). key는 'scores/JA052001/v1.pdf' 같은 경로 */
export function localStorage(dir) {
  const p = (key) => join(dir, key);
  return {
    put: async (key, bytes) => { await mkdir(dirname(p(key)), { recursive: true }); await writeFile(p(key), bytes); },
    get: (key) => readFile(p(key)),
    del: (key) => rm(p(key), { force: true }),
  };
}

/** 결제(PG) — 실서비스: KG이니시스 표준결제. verify = 통지 서명 확인, cancel = 승인 취소 */
export function fakePg(signKey) {
  const canceled = [];
  const sigOf = ({ orderNo, tid, amount }) => sign(signKey, `${orderNo}|${tid}|${amount}`);
  return {
    fake: true, canceled, sigOf,
    /** 결제창에 넘길 값. 금액은 서버가 계산한 값으로 서명합니다 */
    checkout: (order) => ({ provider: 'fake', oid: order.orderNo, price: order.amount, goodname: order.goodname, payMethod: order.payMethod || null, signature: sign(signKey, `${order.orderNo}|${order.amount}`) }),
    verify: (n) => safeEq(n.signature || '', sigOf(n)),
    cancel: async ({ tid, amount, reason }) => { canceled.push({ tid, amount, reason }); return { ok: true, cancelTid: `C${tid}` }; },
  };
}

/** 메일 — 실서비스: 발송 서비스(SES · SendGrid 등). 반송은 /api/hooks/mail/events로 들어옵니다.
    돌려주는 값: { ok:true, id } · { ok:false, error } = 다시 보내도 안 되는 오류(주소 없음) · { ok:false, retry:true, error } = 잠깐 막힘(대기열이 다시 보냄).
    m.key = 이 메일의 고유 번호. 발송 서비스가 중복 방지 키를 받으면 그대로 넘깁니다 — 서버가 도중에 꺼졌다 다시 보내도 한 통만 가게 (12/23) */
export const fakeMailDown = { n: 0 };   // 시험용 — 앞으로 n번은 '잠깐 막힘'으로 답합니다
export function fakeMail() {
  const outbox = [];
  return {
    fake: true, outbox,
    send: async (m) => {
      if (m.key && outbox.some((x) => x.key === m.key)) return { ok: true, id: outbox.find((x) => x.key === m.key).id };
      if (m.attachments && fakeMailDown.n > 0) { fakeMailDown.n -= 1; return { ok: false, retry: true, error: '메일 서버가 잠시 응답하지 않음' }; }
      if (!/^[^\s@]+@[^\s@]+\.(com|net|org|kr|co\.kr|io|dev|local)$/i.test(m.to)) return { ok: false, error: '받는 메일 서버를 찾을 수 없음 — 주소를 확인하세요' };
      const id = `m_${randomUUID()}`; outbox.push({ ...m, id }); return { ok: true, id };
    },
  };
}

/** 카페24 회원 인증 — 실서비스: OAuth 2.0(authorize → token → 회원 식별자). 개발에서는 code가 곧 회원입니다 */
export function fakeCafe24() {
  return {
    fake: true,
    authorizeUrl: (state) => `/api/v1/auth/cafe24/callback?code=dev-member-1&state=${state}`,
    exchange: async (code) => {
      const m = /^dev-member-(\d+)$/.exec(code || ''); if (!m) return null;
      return { cafe24Id: `c24_${m[1]}`, name: ['김도윤', '이서연', '박지호'][(m[1] - 1) % 3], email: `member${m[1]}@example.com` };
    },
  };
}

export const devAdapters = (cfg) => ({ storage: localStorage(cfg.storageDir), pg: fakePg(cfg.pgSignKey), mail: fakeMail(), cafe24: fakeCafe24() });
