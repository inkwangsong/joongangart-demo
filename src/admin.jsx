import React, { useState, useRef, useEffect, useReducer } from 'react';
import { PRODUCTS as SHOP_SONGS, peopleOf } from '../src/products.mjs';
import { COLL_SEED } from '../src/collections-seed.mjs';
import { COLL_KINDS, COLL_LIMIT, COLL_ROLES, collCheck, collState, collLoad, collStore, collReset, collTouched, recoLoad, recoStore, recoPick } from '../lib/collections.mjs';
import { partsOf, partName, midiOf, isHigh, isLow } from '../lib/range.mjs';
import { statementNo, statementMail, STATEMENT_MAIL, MAIL_VARS, unknownVars } from '../lib/statement.mjs';
import {
  LayoutDashboard, Music, Library, FolderTree, ShoppingBag, Download, Receipt,
  Home, HelpCircle, FileText, Users, Settings, Search, Bell, Plus, X, Check,
  Upload, Eye, EyeOff, Trash2, ChevronRight, ChevronUp, ChevronDown, AlertCircle, AlertTriangle,
  GripVertical, Copy, Calendar, ChevronLeft, Pencil, Sparkles, LogOut, Lock, Menu as MenuIco, ExternalLink,
  Coins, ListChecks,
  Loader2, Clock, Mail, Archive, RotateCcw,
  CreditCard, Landmark, Wallet, Globe,
} from 'lucide-react';

/* ── 메뉴 ──
   2026.12.15 피드백 "관리자가 너무 복잡하다" — 큰 메뉴를 15개에서 7개로 줄였습니다.
   2026.12.19 — 하위 메뉴는 위쪽 탭 줄이 아니라 왼쪽 메뉴 안에서 펼칩니다(큰 메뉴 h1 · 하위 메뉴 h2).
   서로 다른 관리 대상(악보 · 곡집 · 분류 …)을 탭으로 두면 두 번 눌러야 하고, 어디 있는지 보이지 않기 때문입니다.
   탭은 한 화면 안에서만 씁니다(저작권료 · 설정). 좁은 화면은 큰 메뉴 띠 아래에 하위 메뉴 줄을 둡니다.
   하위 메뉴 키는 예전 메뉴 키 그대로라, adGo('books') 같은 이동이 그대로 됩니다. */
const NAV = [
  { k: 'dash', n: '홈', i: LayoutDashboard, tabs: [['dash', '오늘']] },
  { k: 'scores', n: '악보', i: Music,
    tabs: [['scores', '악보'], ['books', '곡집'], ['cats', '분류'], ['colls', '컬렉션']] },
  { k: 'orders', n: '주문', i: ShoppingBag,
    tabs: [['orders', '주문'], ['downloads', '다운로드 이력']] },
  /* 저작권료: 작곡 · 편곡자에게 나가는 돈. 발급 기록이 그대로 원장이 됩니다 (2026.11 대표님 요청) */
  { k: 'settle', n: '정산', i: Receipt, tabs: [['settle', '매출'], ['royalty', '저작권료']] },
  { k: 'home', n: '화면 관리', i: Home,
    tabs: [['home', '홈 편성'], ['menu', '메뉴'], ['guide', '이용안내 · FAQ'], ['policy', '약관 · 정책']] },
  { k: 'members', n: '회원', i: Users, tabs: [['members', '회원']] },
  { k: 'settings', n: '설정', i: Settings, tabs: [['settings', '기본 설정']] },
];
/* 지금 화면(탭 키)이 들어 있는 메뉴 */
const navOf = (k) => NAV.find((n) => n.tabs.some(([t]) => t === k)) || NAV[0];
const tabName = (k) => (navOf(k).tabs.find(([t]) => t === k) || [])[1];

/* ── 오늘 ── 12/19부터 실제 오늘 날짜(고정 시연일 없음, 인광님 의견). 주소에 ?today=2026-11-14 처럼 붙이면 그 날짜로 봅니다.
   12/19 전 기록: 2026-11-14 09:20으로 고정 */
const adNow = () => {
  const r = new Date();
  try {
    const q = new URLSearchParams(window.location.search).get('today');
    if (q && /^\d{4}-\d{2}-\d{2}$/.test(q)) { const [y, m, d] = q.split('-').map(Number); r.setFullYear(y, m - 1, d); }
  } catch (e) { /* 주소를 못 읽으면 실제 오늘 */ }
  return r;
};
/* ── 예시 날짜 ── 12/23부터 오늘에서 계산합니다. 예시 데이터는 2026-11-14에 만들었고, 그 간격 그대로 「어제」까지로 옮깁니다.
   전에는 홈이 「환불 요청 사흘 지남」인데 주문 목록은 한 달 전 날짜라 서로 맞지 않았습니다. 실서비스는 DB 값이라 이 함수가 없습니다. */
const AD_P2 = (n) => String(n).padStart(2, '0');
const DEMO_SHIFT = (() => { const n = adNow(); return Math.round((new Date(n.getFullYear(), n.getMonth(), n.getDate()) - new Date(2026, 10, 14)) / 864e5) - 1; })();
const demoDay = (y, m, d) => new Date(Number(y), Number(m) - 1, Number(d) + DEMO_SHIFT);
/* 2026-11-14 · 20261111-0000012 · 26-11 모두 같은 날수만큼 */
const demoDates = (x) => JSON.parse(JSON.stringify(x)
  .replace(/(20\d\d)-(\d\d)-(\d\d)/g, (_, y, m, d) => { const t = demoDay(y, m, d); return `${t.getFullYear()}-${AD_P2(t.getMonth() + 1)}-${AD_P2(t.getDate())}`; })
  .replace(/(20\d\d)(\d\d)(\d\d)-(\d{7})/g, (_, y, m, d, n) => { const t = demoDay(y, m, d); return `${t.getFullYear()}${AD_P2(t.getMonth() + 1)}${AD_P2(t.getDate())}-${n}`; }));
const demoKo = (y, m, d) => { const t = demoDay(y, m, d); return `${t.getMonth() + 1}월 ${t.getDate()}일`; };
/* 저작권료의 달 — 가장 최근에 끝난 달부터(예시는 2026-10이 가장 최근이었음) */
const DEMO_MSHIFT = (() => { const n = adNow(); return (n.getFullYear() - 2026) * 12 + n.getMonth() - 10; })();
const demoMonths = (x) => JSON.parse(JSON.stringify(x)
  .replace(/(20\d\d)-(\d\d)(?!-?\d)/g, (_, y, m) => { const t = new Date(Number(y), Number(m) - 1 + DEMO_MSHIFT, 1); return `${t.getFullYear()}-${AD_P2(t.getMonth() + 1)}`; })
  .replace(/(20\d\d)(\d\d)(\d\d)-(\d{7})/g, (_, y, m, d, n) => { const t = new Date(Number(y), Number(m) - 1 + DEMO_MSHIFT, 1); return `${t.getFullYear()}${AD_P2(t.getMonth() + 1)}${d}-${n}`; })
  .replace(/"at":"(\d\d)-(\d\d)"/g, (_, m, d) => { const t = new Date(2026, Number(m) - 1 + DEMO_MSHIFT, 1); return `"at":"${AD_P2(t.getMonth() + 1)}-${d}"`; }));

/* ══ 권리자 — 곡마다의 작곡 · 작사 · 편곡과 지분 ══
   악보 등록 > 권리자에서 입력합니다. 저작권료 정산이 이 지분으로 지급액을 나눕니다.
   종이 곡집은 '몇 권 찍었나'로 나누지만, 디지털은 '어느 곡이 몇 부 나갔나'가 그대로 남습니다. */
const RIGHTS = {
  JA052001: [{ r: '작곡', n: '신상우', p: 8 }, { r: '편곡', n: '진선미', p: 5 }],
  JA052004: [{ r: '작곡', n: '이현철', p: 8 }, { r: '편곡', n: '시경환', p: 5 }],
  JA052011: [{ r: '작곡', n: '이현철', p: 8 }, { r: '편곡', n: '김재훈', p: 5 }],
  JA052015: [{ r: '작사 · 작곡', n: '조혜영', p: 10 }, { r: '편곡', n: '진선미', p: 5 }],
  JA501012: [{ r: '작곡', n: '홍지열', p: 8 }, { r: '편곡', n: '시경환', p: 5 }],
  JA501019: [{ r: '작곡', n: '안현순', p: 8 }, { r: '편곡', n: '조성은', p: 5 }],
  JA501024: [{ r: '작곡', n: '홍지열', p: 8 }, { r: '편곡', n: '조성은', p: 5 }],
  JA503001: [{ r: '작곡', n: '허걸재', p: 9 }, { r: '편곡', n: '진선미', p: 6 }],
  JA503003: [{ r: '작곡', n: '허걸재', p: 9 }, { r: '편곡', n: '진선미', p: 6 }],
  JA503006: [{ r: '작곡', n: '허걸재', p: 9 }, { r: '편곡', n: '진선미', p: 6 }],
  JA504002: [{ r: '작곡', n: '조혜영', p: 8 }, { r: '편곡', n: '손진혁', p: 5 }],
  JA504004: [{ r: '작곡', n: '조혜영', p: 8 }, { r: '편곡', n: '손진혁', p: 5 }],
  JA502007: [{ r: '작곡', n: '진규영', p: 8 }, { r: '편곡', n: '진선미', p: 5 }],
  JA502012: [{ r: '작곡', n: '진규영', p: 8 }, { r: '편곡', n: '홍지형', p: 5 }],
};/* 악보 관리에 표본이 없는 곡의 이름 — 정산 표에서 코드만 뜨지 않도록 */
const ROY_TITLE = {
  JA052015: '살아나신 주', JA501019: '나는 네 아버지라', JA501024: '종려나무 가지 들고',
  JA503001: '예루살렘에 들어가시니', JA503003: '겟세마네의 기도', JA504004: '빈 무덤 앞에서',
  JA502007: '찬양의 하모니', JA502012: '십자가 그 사랑',
};
/* 역할별 기본 요율 — 작곡과 편곡은 요율이 다릅니다(2026.11 대표님).
   악보를 등록할 때 역할을 고르면 이 값이 자동으로 들어가고, 곡마다 고칠 수 있습니다.
   설정 > 저작권료 요율에서 바꿉니다. */
const ROLE_RATE = { '작곡': 8, '작사': 2, '작사 · 작곡': 10, '편곡': 5, '원곡': 3 };
const ROLES = ['작곡', '작사', '작사 · 작곡', '편곡', '원곡'];
/* 발행처 — 설정 > 사업자 정보와 같은 값입니다. 지급 명세서 머리에 들어갑니다 */
const BIZ = {
  company: '(주)중앙아트 제이앤에이뮤직', ceo: '안진영', bizNo: '105-87-09404',
  addr: '경기도 파주시 문발로 475', tel: '1661-0504', mail: 'finance@joongangart.com',
};
/* 권리자 연락처 — 명세서를 메일로 보낼 곳.
   birth : 첨부 명세서 PDF를 여는 암호(생년월일 6자리)를 받아 두었는지. 값은 화면에 보이지 않습니다.
   주민등록번호는 여기 두지 않습니다 — 세무 신고용은 따로 암호화해 대표 · 전체 권한만 봅니다(정책 R-10). */
const ROY_PAYEES = {
  '신상우': { mail: 'sangwoo.shin@example.com', birth: true },
  '진선미': { mail: 'sunmi.jin@example.com', birth: true },
  '이현철': { mail: 'hc.lee@example.com', birth: true },
  '시경환': { mail: 'kh.si@example.com', birth: true },
  '김재훈': { mail: 'jaehoon.k@example.com', birth: true },
  '조혜영': { mail: 'hy.cho@example.com', birth: true },
  '홍지열': { mail: 'jiyeol.hong@example.con', birth: true },   /* 시안: 주소 오타 — 보내면 실패합니다 */
  '조성은': { mail: 'se.cho@example.com', birth: false },
  '안현순': { mail: '', birth: true },
  '허걸재': { mail: 'geoljae.heo@example.com', birth: true },
  '손진혁': { mail: 'jh.son@example.com', birth: true },
  '진규영': { mail: 'gy.jin@example.com', birth: true },
  '홍지형': { mail: 'jh.hong@example.com', birth: true },
};
/* 받는 사람 저장소 — 저작권료 정산과 악보 등록이 같은 명단을 씁니다.
   st : 'ok' 보낼 수 있음 · 'stop' 보내기 중지(지급 이력이 있는 사람은 지우지 않고 멈춥니다)
   src : 어디서 생겼는지 — 시작 명단 · 악보 등록 · 직접 추가 · 엑셀 */
Object.values(ROY_PAYEES).forEach((x, i) => { x.id = i + 1; x.st = x.st || 'ok'; x.memo = x.memo || ''; x.src = x.src || '시작 명단'; });
/* 새 권리자 — 번호는 지운 번호를 다시 쓰지 않습니다(명세서 번호에 들어감) */
let PAY_SEQ = Object.keys(ROY_PAYEES).length;
const payAdd = (n, x) => { PAY_SEQ += 1; ROY_PAYEES[n] = { id: PAY_SEQ, mail: '', birth: false, st: 'ok', memo: '', ...x }; };
const PAY_SUBS = new Set();
const PAY_LOG = [];
const payBump = () => PAY_SUBS.forEach((f) => f());
function usePayees() {
  const [, bump] = useReducer((x) => x + 1, 0);
  useEffect(() => { PAY_SUBS.add(bump); return () => { PAY_SUBS.delete(bump); }; }, []);
  return ROY_PAYEES;
}
const payLog = (n, what) => {
  const d = adNow(); PAY_LOG.unshift({ n, what, by: '김담당',
    at: `${d.getMonth() + 1}.${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` });
};
const payKey = (n) => String(n || '').replace(/\s+/g, '');
/* 악보를 저장할 때 처음 보는 이름이면 받는 사람 명단에 '연락처 필요'로 넣습니다. 띄어쓰기만 다른 이름은 같은 사람으로 봅니다 */
function regPayees(names) {
  const known = Object.keys(ROY_PAYEES).map(payKey);
  const fresh = [...new Set(names.map((n) => String(n || '').trim()).filter(Boolean))].filter((n) => !known.includes(payKey(n)));
  fresh.forEach((n) => { payAdd(n, { src: '악보 등록' }); payLog(n, '악보 등록에서 새로 생김'); });
  if (fresh.length) payBump();
  return fresh;
}
const payeeSongs = (n) => Object.keys(RIGHTS).filter((c) => RIGHTS[c].some((r) => r.n === n));
const payeeState = (pp) => (pp.st === 'stop' ? '중지' : !pp.mail || (!pp.birth && !pp.biz) ? '연락처 필요' : '보낼 수 있음');   // biz = 법인 · 단체: 생년월일 없이 (12/19)
const mailOk = (m) => /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(String(m || ''));
/* ZIP — 압축 없이 묶기만 합니다(명세서 · CSV는 작아서 충분). 한글 파일 이름이 깨지지 않게 UTF-8 표시를 켭니다 */
const CRC_T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (u) => { let c = 0xFFFFFFFF; for (let i = 0; i < u.length; i++) c = CRC_T[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
function zipBlob(files) {
  const enc = new TextEncoder(); const parts = []; const cent = []; let off = 0;
  const d = adNow(); const dt = ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)) & 0xFFFF;
  const dd = (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xFFFF;
  files.forEach((f) => {
    const nm = enc.encode(f.name); const data = f.bytes ? f.bytes : enc.encode('﻿' + f.text); const crc = crc32(data);   /* 12/20 — PDF 같은 이진 파일은 bytes로 */
    const h = new DataView(new ArrayBuffer(30));
    [[0, 0x04034b50, 4], [4, 20, 2], [6, 0x0800, 2], [8, 0, 2], [10, dt, 2], [12, dd, 2], [14, crc, 4],
      [18, data.length, 4], [22, data.length, 4], [26, nm.length, 2], [28, 0, 2]]
      .forEach(([o, v, n]) => (n === 4 ? h.setUint32(o, v, true) : h.setUint16(o, v, true)));
    parts.push(new Uint8Array(h.buffer), nm, data);
    const c = new DataView(new ArrayBuffer(46));
    [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [8, 0x0800, 2], [10, 0, 2], [12, dt, 2], [14, dd, 2], [16, crc, 4],
      [20, data.length, 4], [24, data.length, 4], [28, nm.length, 2], [30, 0, 2], [32, 0, 2], [34, 0, 2], [36, 0, 2], [38, 0, 4], [42, off, 4]]
      .forEach(([o, v, n]) => (n === 4 ? c.setUint32(o, v, true) : c.setUint16(o, v, true)));
    cent.push(new Uint8Array(c.buffer), nm);
    off += 30 + nm.length + data.length;
  });
  const csz = cent.reduce((a, u) => a + u.length, 0);
  const e = new DataView(new ArrayBuffer(22));
  [[0, 0x06054b50, 4], [8, files.length, 2], [10, files.length, 2], [12, csz, 4], [16, off, 4]]
    .forEach(([o, v, n]) => (n === 4 ? e.setUint32(o, v, true) : e.setUint16(o, v, true)));
  return new Blob([...parts, ...cent, new Uint8Array(e.buffer)], { type: 'application/zip' });
}
/* 엑셀 수식 주입 막기 — 이름 · 곡명이 = + - @ 로 시작하면 엑셀이 수식으로 실행합니다.
   숫자(-1000 같은 환불 금액)는 그대로 두고, 글자만 앞에 ' 를 붙여 글자로 읽히게 합니다 */
const csvCell = (c) => {
  let v = String(c == null ? '' : c).replace(/\s+/g, ' ').trim();
  if (/^[=+\-@]/.test(v) && !/^[-+]?\d[\d,.]*$/.test(v)) v = "'" + v;
  return '"' + v.replace(/"/g, '""') + '"';
};
const csvText = (rows) => rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
/* ── 명세서를 진짜 PDF 파일로 (12/20) ──
   전에는 명세서를 HTML 파일로 저장해, 열어서 「인쇄 · PDF로 저장」을 눌러야 했습니다.
   이제 같은 명세서 화면을 그림으로 옮겨 A4 PDF로 바로 만듭니다(html2canvas + jsPDF, 누를 때만 불러옴).
   사람별 명세서는 실서비스처럼 여는 암호(권리자 생년월일 6자리)를 겁니다 — 시안 권리자는 생년월일을 갖고 있지 않아 시연 암호 700101.
   실서비스는 서버가 직접 PDF를 만듭니다(server/src/pdf.mjs statementPdf · 같은 암호 규칙) */
const AD_LIBS = {
  /* 12/21 — 셋째로 이 사이트에 같이 올린 사본(vendor/) — 시연 장소 망이 CDN을 막아도 되게 */
  jspdf: ['https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js', 'https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js', 'vendor/jspdf-2.5.1.umd.min.js', () => window.jspdf],
  h2c: ['https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js', 'https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js', 'vendor/html2canvas-1.4.1.min.js', () => window.html2canvas],
};
const adLibP = {};
function adLib(k) {
  const [a, b, c3, get] = AD_LIBS[k];
  if (get()) return Promise.resolve(get());
  if (adLibP[k]) return adLibP[k];
  const one = (src) => new Promise((ok, no) => { const el = document.createElement('script'); el.src = src; el.async = true;
    el.onload = () => (get() ? ok(get()) : no(new Error('load'))); el.onerror = () => { el.remove(); no(new Error('load')); }; document.head.appendChild(el); });
  adLibP[k] = one(a).catch(() => one(b)).catch(() => one(c3)).catch(() => { adLibP[k] = null; throw new Error('PDF 도구를 불러오지 못했습니다 — 인터넷 연결을 확인해 주세요'); });
  return adLibP[k];
}
const AD_DEMO_BIRTH = '700101';
/** 명세서 HTML(.pg 한 장씩) → A4 PDF 바이트. password가 있으면 여는 암호 + 인쇄만 허용 */
async function stmtPdfBytes(html, password) {
  const [{ jsPDF }, h2c] = await Promise.all([adLib('jspdf'), adLib('h2c')]);
  const fr = document.createElement('iframe');
  Object.assign(fr.style, { position: 'fixed', left: '-10000px', top: '0', width: '840px', height: '1200px', border: '0' });
  document.body.appendChild(fr);
  try {
    await new Promise((ok) => { fr.onload = ok; fr.srcdoc = html; });
    const d = fr.contentDocument; const bar = d.querySelector('.bar'); if (bar) bar.remove();
    if (d.fonts && d.fonts.ready) await d.fonts.ready;
    const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true,
      ...(password ? { encryption: { userPassword: password, ownerPassword: `${password}-JA-owner`, userPermissions: ['print'] } } : {}) });
    /* 12/21 — 한 사람 명세서가 A4 한 장보다 길면(곡이 많은 권리자) 표의 줄 경계에서 나눠 여러 장으로.
       기록: 전에는 한 장에 맞춰 통째로 줄여 글자가 작아졌음(외부 검토 반영). 그린 그림은 쓰고 바로 비웁니다(여러 사람 ZIP의 메모리) */
    const pages = [...d.querySelectorAll('.pg')]; let first = true;
    for (const pg of pages) {
      const top0 = pg.getBoundingClientRect().top; const H = pg.offsetHeight; const pageH = Math.floor(pg.offsetWidth * 297 / 210);
      const cuts = [0];
      if (H > pageH) {
        const marks = [...pg.querySelectorAll('tr, h3, p, table.hd, footer')].map((e) => Math.round(e.getBoundingClientRect().bottom - top0)).sort((x, y) => x - y);
        let at = 0; const pad = 40;
        while (H - at > pageH - (at ? pad : 0)) {
          const lim = at + pageH - (at ? pad : 0); const ok = marks.filter((y) => y > at + 120 && y <= lim);
          at = ok.length ? ok[ok.length - 1] : lim; cuts.push(at);
        }
      }
      cuts.push(H);
      const c = await h2c(pg, { scale: 2, backgroundColor: '#ffffff', windowWidth: 840 }); const k = c.width / pg.offsetWidth;
      for (let j = 0; j < cuts.length - 1; j++) {
        const pad = j ? 40 : 0; const segH = cuts[j + 1] - cuts[j];
        const part = document.createElement('canvas'); part.width = c.width; part.height = Math.round((segH + pad) * k);
        const g = part.getContext('2d'); g.fillStyle = '#ffffff'; g.fillRect(0, 0, part.width, part.height);
        g.drawImage(c, 0, Math.round(cuts[j] * k), c.width, Math.round(segH * k), 0, Math.round(pad * k), c.width, Math.round(segH * k));
        if (cuts.length > 2) { g.fillStyle = '#8B9497'; g.font = `${Math.round(11 * k)}px sans-serif`; g.textAlign = 'right'; g.fillText(`${j + 1} / ${cuts.length - 1}`, part.width - 46 * k, (j ? 26 : part.height / k - 14) * k); }
        if (!first) doc.addPage(); first = false;
        const h = (part.height / part.width) * 210;
        doc.addImage(part.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, 210, Math.min(h, 297), undefined, 'FAST');
        part.width = 0; part.height = 0;
      }
      c.width = 0; c.height = 0;
    }
    return new Uint8Array(doc.output('arraybuffer'));
  } finally { fr.remove(); }
}

if (typeof window !== 'undefined') window.__jaStmtPdf = stmtPdfBytes;   /* QA용(tools/qa/royalty.cjs가 긴 명세서 나누기를 확인) */

function blobSave(blob, filename, msg) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); adToast(msg);
}
/* 곡별 구매 내역 — 권리자에게 줄 명세에 붙습니다.
   (교회명은 받지 않기로 했습니다 — 2026.11.14 회의. 그래서 명세에도 없습니다)
   share : 구매자가 '저작권자에게 이름 · 이메일 제공'에 동의했는지(선택 동의)
   동의하지 않은 건은 이름 · 이메일 자리가 비고, 부수와 금액만 집계에 들어갑니다. */
const ROY_BUYERS = demoMonths({
  JA052001: [
    { no: '20261004-0000071', at: '10-04', qty: 40, who: '김도윤', mail: 'dy.kim@example.com', share: true },
    { no: '20261012-0000086', at: '10-12', qty: 60, who: '박서준', mail: 'seojun@example.com', share: true },
    { no: '20261019-0000093', at: '10-19', qty: 32, who: '이서연', mail: 'sy.lee@example.com', share: false },
    { no: '20261026-0000104', at: '10-26', qty: 50, who: '정하늘', mail: 'haneul@example.com', share: true },
  ],
  JA503006: [
    { no: '20261007-0000078', at: '10-07', qty: 55, who: '김도윤', mail: 'dy.kim@example.com', share: true },
    { no: '20261018-0000091', at: '10-18', qty: 48, who: '한지우', mail: 'jiwoo@example.com', share: false },
    { no: '20261025-0000101', at: '10-25', qty: 55, who: '이하은', mail: 'haeun@example.com', share: true },
  ],
});
/* 월별 곡당 판매 부수 — 실제로는 발급 기록에서 집계합니다 */
const ROY_MONTHS = demoMonths(['2026-10', '2026-09', '2026-08']);
/* 이월 상계(12/19, 정책 S-13) 시연값 — 9월에 지난달 곡 환불이 몰려 허걸재 님 9월 합계가 마이너스였다고 가정.
   그 금액을 10월 수익에서 뺍니다. 실서비스는 서버가 확정 기록(royalty_payee)에서 계산합니다 */
const ROY_CARRY = demoMonths({ '2026-10': { 허걸재: { amt: -9000, from: '2026-09' } } });
/* 저작권료 없는 곡(회사 소유 · 공유 저작물) — 서버 score.no_royalty. 권리자도 이 표시도 없는 곡이 팔리면 그 달을 확정할 수 없습니다(S-17) */
const ROY_FREE = new Set();
const ROY_SALES = demoMonths({
  '2026-10': { JA000004: 12, JA052001: 182, JA052004: 96, JA052011: 54, JA052015: 143, JA501012: 72, JA501019: 48,
    JA501024: 110, JA503001: 164, JA503003: 131, JA503006: 158, JA504002: 62, JA504004: 55, JA502007: 88, JA502012: 41 },
  '2026-09': { JA052001: 150, JA052004: 84, JA052011: 39, JA052015: 61, JA501012: 66, JA501019: 52,
    JA501024: 44, JA503001: -167, JA503003: 31, JA503006: 36, JA504002: 28, JA504004: 24, JA502007: 79, JA502012: 33 },
  '2026-08': { JA052001: 121, JA052004: 70, JA052011: 33, JA052015: 40, JA501012: 58, JA501019: 44,
    JA501024: 29, JA503001: 15, JA503003: 12, JA503006: 14, JA504002: 11, JA504004: 9, JA502007: 61, JA502012: 27 },
});

/* ── 달마다의 정산 상태 (12/23) — 서버 royalty_month · statement · statement_send · royalty_payee.paid_on과 같은 뜻입니다.
   conf 확정한 때 · snap 확정할 때 복사해 둔 결과 · ver 명세서 발행 차수 · send 보낸 결과 · paid 이체한 날 · adj 금액 조정 */
const royBlank = () => ({ conf: null, snap: null, ver: {}, send: {}, paid: {}, adj: [] });
const ROY_STATE = {};
const royOf = (m) => (ROY_STATE[m] = ROY_STATE[m] || royBlank());
const royNext = (m) => { const t = new Date(Number(m.slice(0, 4)), Number(m.slice(5)), 1); return `${t.getFullYear()}-${AD_P2(t.getMonth() + 1)}`; };
const ROY_CUR = `${adNow().getFullYear()}-${AD_P2(adNow().getMonth() + 1)}`;   /* 아직 끝나지 않은 이번 달 */
let ROY_TPL = { ...STATEMENT_MAIL };                                          /* 메일 문구 — 서버 settings.statementMail */
const royPrice = (code) => (SCORES.find((x) => x.code === code) || {}).price || (SCORES.find((x) => x.code === code) || {}).pr || 1000;
const royTitle = (code) => (SCORES.find((x) => x.code === code) || {}).t || ROY_TITLE[code] || code;
/* 한 달 계산 — 곡별 판매액 × 요율 + 조정 + 이월. 확정한 달은 그때 복사해 둔 값(snap)만 봅니다 */
function royCalc(month) {
  const S = royOf(month); if (S.snap) return S.snap;
  const sales = ROY_SALES[month] || {}; const people = {}; let totalCopies = 0;
  const one = (n) => (people[n] = people[n] || { n, roles: new Set(), songs: [], pay: 0, copies: 0, adj: [] });
  Object.keys(sales).forEach((code) => {
    const copies = sales[code]; const amount = copies * royPrice(code); totalCopies += copies;
    (RIGHTS[code] || []).forEach((r) => {
      const pay = Math.round(amount * (r.p / 100)); const k = one(r.n);
      k.roles.add(r.r); k.songs.push({ code, t: royTitle(code), role: r.r, copies, rate: r.p, pay }); k.pay += pay; k.copies += copies;
    });
  });
  S.adj.forEach((x) => { const k = one(x.n); k.adj.push(x); k.pay += x.amt; });
  Object.values(people).forEach((k) => {   /* 이월 상계(S-13) — 0 이하면 지급 0원 · 다음 수익 달로 */
    const c = (ROY_CARRY[month] || {})[k.n]; k.gross = k.pay; k.carryIn = c ? c.amt : 0; k.carryFrom = c ? c.from : null;
    const net = k.gross + k.carryIn; k.pay = Math.max(0, net); k.carryOut = Math.min(0, net);
  });
  const rows = Object.values(people).sort((a, b) => b.pay - a.pay);
  return { rows, totalCopies, songs: Object.keys(sales).length, totalPay: rows.reduce((t, k) => t + k.pay, 0), noRights: Object.keys(sales).filter((c) => !(RIGHTS[c] || []).length && !ROY_FREE.has(c)) };
}
function royConfirm(month, at) {
  const S = royOf(month); const d = royCalc(month); S.snap = d; S.conf = { at };
  d.rows.forEach((r) => { S.ver[r.n] = 1; });
}
const royNo = (month, n) => statementNo(month, (ROY_PAYEES[n] || {}).id || 0, royOf(month).ver[n] || 1);

/* ══ 고객 화면에 나오는 기준 정보 ══
   고객 시안의 같은 이름 상수와 내용이 일치해야 합니다.
   "관리자에서 못 바꾸는 고객 화면 정보는 없다"가 원칙입니다(기본 정책서 H-08). */

/* 곡집 — 곡집 관리에서 편집. 표지는 곡집에 붙습니다. */
const BOOK_DATA = [
  { n: '중앙성가 52집', cat: '찬양곡', cover: 'green', cnt: 3, st: '판매중', rev: 700000, rep: '사랑한다 말하시네',
    shop: 'https://joongangart.co.kr/', practice: 'joongang52',
    intro: '중앙아트가 해마다 펴내는 혼성 4부 합창곡집입니다. 필요한 곡만 골라 PDF로 받으세요.',
    songs: ['사랑한다 말하시네', '주님을 예배하는 것', '높은 곳에 계신 주께'] },
  { n: '기쁨의 소식 3 Good News Vol. 3', cat: '찬양곡', cover: 'coral', cnt: 2, st: '판매중', rev: 215000, rep: '행복한 기쁨',
    shop: 'https://joongangart.co.kr/',
    intro: '익숙한 CCM을 성가대용으로 편곡했습니다. 젊은 성가대와 청년부 특송에 잘 맞습니다.',
    songs: ['행복한 기쁨', '나는 네 아버지라'] },
  { n: '찬양의 하모니 Vol. 2', cat: '찬양곡', cover: 'navy', cnt: 1, st: '판매중', rev: 60000, rep: '찬양의 하모니',
    shop: 'https://joongangart.co.kr/',
    intro: '찬송가를 합창으로 편곡했습니다. 회중이 아는 선율이라 예배 흐름에 자연스럽게 섞입니다.',
    songs: ['찬양의 하모니'] },
  { n: '갈보리 고난주간 칸타타', cat: '찬양곡', cover: 'blue', cnt: 3, st: '판매중', rev: 264000, rep: '다 이루었다',
    shop: 'https://joongangart.co.kr/',
    intro: '진선미 창작 칸타타입니다. 전곡 연주가 어려우면 마지막 곡만 따로 쓰셔도 됩니다.',
    songs: ['예루살렘에 들어가시니', '겟세마네의 기도', '다 이루었다'] },
  { n: '새벽의 노래 부활절 칸타타', cat: '찬양곡', cover: 'teal', cnt: 3, st: '판매중', rev: 352000, rep: '새벽 빛 오던 날',
    shop: 'https://joongangart.co.kr/',
    intro: '부활주일 새벽예배부터 낮 예배까지 쓰도록 만든 칸타타입니다. 조용한 새벽에서 시작해 할렐루야로 끝납니다.',
    songs: ['새벽 빛 오던 날', '빈 무덤 앞에서', '엠마오 가는 길'] },
  /* 성가곡(일반) — 예배용이 아닌 합창곡집 (2026.11) */
  { n: '한국 가곡 합창집 Vol. 1', cat: '성가곡(일반)', cover: 'warm', cnt: 3, st: '판매중', rev: 0, rep: '산을 오르며',
    shop: 'https://joongangart.co.kr/',
    intro: '우리 가곡을 혼성 4부로 편곡했습니다. 시민합창단 정기연주회와 학교 합창부에 두루 쓰입니다.',
    songs: ['산을 오르며', '들에 피는 꽃처럼', '겨울 지나 봄'] },
  { n: '세계 민요 합창집', cat: '성가곡(일반)', cover: 'sage', cnt: 3, st: '판매중', rev: 0, rep: '아리랑 환상곡',
    shop: 'https://joongangart.co.kr/',
    intro: '여러 나라 민요를 우리말 노랫말과 함께 엮었습니다. 원어 가사도 같이 실려 있습니다.',
    songs: ['아리랑 환상곡', '스코틀랜드의 언덕', '바다 건너 고향으로'] },
  { n: '오케스트라 총보 모음 Vol. 1', cat: '오케스트레이션', cover: 'orch', cnt: 2, st: '판매중', rev: 235000, rep: '만유의 주재',
    shop: '', intro: '총보와 파트보를 함께 드립니다. 연주자별로 나눠 인쇄하세요.',
    songs: ['만유의 주재', '거룩하신 주께'] },
  { n: '예배 전주곡집 Vol. 2', cat: '기악', cover: 'inst', cnt: 2, st: '판매중', rev: 85000, rep: '주 안에 있는 나에게',
    shop: 'https://joongangart.co.kr/',
    intro: '예배 전주와 특순에 쓰기 좋은 독주·실내악 편곡입니다.',
    songs: ['주 안에 있는 나에게', '내 영혼의 그윽히'] },
  { n: '예배 피아노 반주집 Vol. 3', cat: '피아노', cover: 'piano', cnt: 2, st: '판매중', rev: 155000, rep: '주 사랑 안에',
    shop: 'https://joongangart.co.kr/',
    intro: '반주자를 위한 예배용 피아노 악보입니다. 독주로도 쓰실 수 있습니다.',
    songs: ['주 사랑 안에', '골고다 언덕 위에'] },
];
const BOOKS = BOOK_DATA.map((b) => b.n);

/* 상품 코드(쇼핑몰의 「악보번호」) 채번 — JA + 곡집번호(3자리) + 수록 순번(3자리). 기본 정책서 ‘상품코드 채번 규칙’
   12/20 변경: 모두 JA(중앙아트)로 시작. 곡집번호 — 중앙성가 n집은 n(52집 → 052), 다른 곡집은 500번부터 등록 순서, 낱곡은 000.
   기록: 12/20 전 = 곡집 약어 2자 + 곡집 번호 2자 + 순번 3자(JA52001 · GN30012 · 낱곡 SG00001) */
const BOOK_CODE = {
  /* [JA+곡집번호, 지금까지 쓴 마지막 순번] — 실제로는 DB에서 세어 옵니다 */
  '중앙성가 52집': ['JA052', 16],
  '기쁨의 소식 3 Good News Vol. 3': ['JA501', 24],
  '찬양의 하모니 Vol. 2': ['JA502', 12],
  '갈보리 고난주간 칸타타': ['JA503', 6],
  '새벽의 노래 부활절 칸타타': ['JA504', 6],
  '한국 가곡 합창집 Vol. 1': ['JA505', 11],
  '세계 민요 합창집': ['JA506', 9],
  '오케스트라 총보 모음 Vol. 1': ['JA507', 9],
  '예배 전주곡집 Vol. 2': ['JA508', 7],
  '예배 피아노 반주집 Vol. 3': ['JA509', 11],
};
/* 곡집번호 — 중앙성가 n집은 n, 그 밖의 곡집은 500번부터 등록 순서(쓰인 가장 큰 번호 + 1) */
function bookPrefix(book) {
  if (BOOK_CODE[book]) return BOOK_CODE[book][0];
  const m = /^중앙성가\s*(\d{1,3})집/.exec(book || '');
  if (m) return 'JA' + m[1].padStart(3, '0');
  const top = Math.max(499, ...Object.values(BOOK_CODE).map(([pre]) => Number(pre.slice(2))).filter((n) => n >= 500));
  return 'JA' + String(top + 1).padStart(3, '0');
}
/* 그 곡집에서 아직 쓰지 않은 다음 번호. 새로 만든 곡집이면 001부터.
   12/21 — 화면의 번호는 미리보기입니다. 실서비스는 저장할 때 서버가 최종 번호를 매깁니다(POST /scores에 code를 비워 보냄 — 동시 등록에도 안 겹침) */
function nextCode(book) {
  /* 곡집에 속하지 않는 낱곡은 곡집번호 000으로 매깁니다 (12/20 — 전: SG + 5자리) */
  const pre = book ? bookPrefix(book) : 'JA000';
  const last = book && BOOK_CODE[book] ? BOOK_CODE[book][1] : 0;
  const used = SCORES.map((x) => x.code).filter((c) => c.startsWith(pre)).map((c) => Number(c.slice(5)) || 0);
  return pre + String(Math.max(last, ...used, 0) + 1).padStart(3, '0');
}

/* 표지 디자인 — 곡집 수정에서 고르거나 이미지를 올립니다 */
const COVERS = [
  { k: 'green', n: '중앙성가', bg: '#203BA1', fg: '#C7F04A' },
  { k: 'coral', n: '기쁨의 소식', bg: '#8A1F3D', fg: '#FFFFFF' },
  { k: 'navy', n: '찬양의 하모니', bg: '#0B0B0C', fg: '#7A7A82' },
  { k: 'blue', n: '칸타타 (버건디 · 고난주간)', bg: '#4E0F22', fg: '#EDBCC8' },
  { k: 'teal', n: '칸타타 (하늘 · 부활절)', bg: '#EAF5FF', fg: '#1F5E99' },
  { k: 'orch', n: '오케스트라', bg: '#16297C', fg: '#8E9BC9' },
  { k: 'inst', n: '기악', bg: '#E8EFEE', fg: '#1E4A50' },
  { k: 'piano', n: '피아노', bg: '#F5EAEE', fg: '#8A1F3D' },
  /* 성가곡(일반) — 예배용 표지와 구분되게 따뜻한 계열 */
  { k: 'warm', n: '가곡 (갈색)', bg: '#7A4318', fg: '#E8C79A' },
  { k: 'sage', n: '민요 (초록)', bg: '#2F5147', fg: '#BBD6C6' },
];

/* 분류 — 분류 관리에서 편집. 곡 수는 등록된 악보로 자동 계산합니다. */
const CAT_DATA = [
  /* 2026.11 — 칸타타 · 기쁨의 소식을 찬양곡으로 옮기고, 성가곡(일반)은 가곡 · 민요로 새로 채웠습니다.
     고객 화면을 옮길 때 이쪽 자료가 따라오지 않았던 것을 맞췄습니다. */
  { n: '찬양곡', en: 'PRAISE', cnt: 18, on: true,
    sub: '인쇄할 부수만큼 구매하시고, 그 자리에서 출력하세요.',
    kids: ['중앙성가', '찬양의 하모니', '기쁨의 소식', '칸타타', '낱곡'] },
  { n: '성가곡(일반)', en: 'CHORAL', cnt: 9, on: true,
    sub: '예배가 아닌 무대에서 부르는 합창곡입니다. 곡집과 낱곡을 함께 두었습니다.',
    kids: ['한국 가곡 합창집', '세계 민요 합창집', '낱곡'] },
  { n: '오케스트레이션', en: 'ORCHESTRATION', cnt: 2, on: true,
    sub: '총보와 파트보를 한 번에. 연주자별로 나눠 보내세요.',
    kids: ['총보', '파트보', '성탄절 총·파트보'] },
  { n: '기악', en: 'INSTRUMENTAL', cnt: 2, on: true,
    sub: '예배 전주와 특순, 연주회용 악보를 모았습니다.',
    kids: ['전주곡', '실내악'] },
  { n: '피아노', en: 'PIANO', cnt: 2, on: true,
    sub: '반주자를 위한 예배용 피아노 악보입니다.',
    kids: ['반주', '독주'] },
];
const CATS = CAT_DATA.map((c) => c.n);

/* 편성·반주 코드표 — 악보 › 분류 > 편성·반주에서 편집.
   악보 등록의 선택지와 상세 페이지 설명 문구가 모두 여기서 나옵니다. */
const VOICE_DATA = [
  { v: 'SATB', d: '혼성 4부 합창', use: 21 }, { v: 'SAB', d: '혼성 3부 합창', use: 6 },
  { v: 'SSA', d: '여성 3부 합창', use: 2 }, { v: 'TTBB', d: '남성 4부 합창', use: 1 },
  { v: '독창', d: '독창', use: 0 }, { v: '총보', d: '오케스트라 총보 · 파트보', use: 3 },
  { v: '독주', d: '독주 악기', use: 2 }, { v: '피아노', d: '피아노 악보', use: 3 },
];
const ACC_DATA = [
  { v: '반주', d: 'Piano Accompaniment', use: 25 }, { v: '무반주', d: 'A Cappella', use: 4 },
  { v: '오르간', d: 'Organ', use: 1 }, { v: '피아노 반주', d: 'with Piano', use: 0 },
  { v: '오케스트라', d: 'Full Orchestra', use: 3 }, { v: '독주', d: 'Solo', use: 2 },
];
/* 바로 찾기 조건 후보 — 고객 화면 '바로 찾기' 둘째 줄에 나올 칩들.
   편성 · 반주 · 난이도 코드표에서 끌어온 값이라, 코드표를 늘리면 후보도 늘어납니다. */
const QUICK_CANDIDATES = [
  { g: '반주', k: 'acc', v: '무반주', n: '무반주', on: true },
  { g: '난이도', k: 'level', v: '쉬움', n: '쉬운 곡', on: true },
  { g: '편성', k: 'voice', v: 'SAB', n: '혼성 3부', on: true },
  { g: '편성', k: 'voice', v: 'SSA', n: '여성 3부', on: true },
  { g: '편성', k: 'voice', v: 'TTBB', n: '남성 4부', on: true },
  { g: '편성', k: 'voice', v: '총보', n: '오케스트라 총보', on: true },
  { g: '편성', k: 'voice', v: 'SATB', n: '혼성 4부', on: false },
  { g: '편성', k: 'voice', v: '독창', n: '독창 · 특송', on: false },
  { g: '편성', k: 'voice', v: '피아노', n: '피아노 독주', on: false },
  { g: '반주', k: 'acc', v: '오르간', n: '오르간', on: false },
  { g: '반주', k: 'acc', v: '오케스트라', n: '오케스트라 반주', on: false },
  { g: '반주', k: 'acc', v: '피아노 반주', n: '피아노 반주', on: false },
  { g: '난이도', k: 'level', v: '보통', n: '보통', on: false },
  { g: '난이도', k: 'level', v: '어려움', n: '어려운 곡', on: false },
];
const QUICK_MAX = 8;   /* 한 줄이 벽이 되지 않는 선 */

const VOICES = VOICE_DATA.map((x) => x.v);
const ACCS = ACC_DATA.map((x) => x.v);

/* 절기 — 악보 › 분류 > 절기에서 편집. 이름·설명·날짜·노출.
   악보 등록의 절기 선택지, 홈의 바로 찾기, 이번 절기 준비가 모두 이 목록을 씁니다. */
const SEASON_DATA = [
  { n: '일반예배', d: '연중 주일 예배', date: '', on: true, use: 20 },
  { n: '부활절', d: '사순절 · 종려주일 포함', date: '2027-03-28', on: true, use: 9 },
  { n: '성탄절', d: '대림절 · 성탄 칸타타', date: '2027-12-25', on: true, use: 4 },
  { n: '감사절', d: '추수감사주일', date: '2027-11-21', on: false, use: 0 },
];
const SEASONS = SEASON_DATA.map((x) => x.n);
const LEVELS = ['쉬움', '보통', '어려움'];

const SCORE_DETAIL = {
  JA052001: { title: '사랑한다 말하시네', book: '중앙성가 52집', cat: '찬양곡', arr: 'arr. 진선미',
    voice: 'SATB', acc: '반주', level: '보통', season: '부활절', key: 'F → G', dur: '3:40',
    price: 1000, badges: ['new', '추천'], pages: 6, openPages: [1],
    desc: '시순절과 부활절 예배 순서에 적합합니다. 중간부 전조 이후 소프라노 디스캔트가 더해집니다.',
    memo: '2절 전조 부분만 따로 두세 번 맞춰보시면 나머지는 수월합니다.',
    bible: [{ ref: '이사야 43:4', rel: 'theme' }],
    range: [{ k: 'S', lo: 'D4', hi: 'A5' }, { k: 'A', lo: 'A3', hi: 'D5' }, { k: 'T', lo: 'C3', hi: 'G4' }, { k: 'B', lo: 'G2', hi: 'D4' }],
    rangeOk: true,
    orders: 47, dl: 412, since: '2026-06-05' },
  JA504002: { title: '새벽 빛 오던 날', book: '새벽의 노래 부활절 칸타타', cat: '찬양곡', arr: 'arr. 손진혁',
    voice: 'SATB', acc: '반주', level: '보통', season: '부활절', key: 'Db', dur: '4:40',
    price: 1000, minQty: 10, badges: ['추천'], pages: 7, openPages: [1],
    desc: '부활주일 새벽예배를 염두에 둔 곡입니다. 조용한 도입부에서 할렐루야까지 점차 고조됩니다.',
    memo: '도입 16마디는 소프라노 유니즌입니다. 음색을 맞추는 데 시간을 쓰세요.',
    bible: [{ ref: '마태복음 28:1-6', rel: 'passage' }],
    range: [{ k: 'S', lo: 'C4', hi: 'F5' }, { k: 'A', lo: 'G3', hi: 'C5' }, { k: 'T', lo: 'C3', hi: 'F4' }, { k: 'B', lo: 'F2', hi: 'C4' }],
    rangeOk: true,
    orders: 31, dl: 156, since: '2026-07-02' },
  JA503006: { title: '다 이루었다', book: '갈보리 고난주간 칸타타', cat: '찬양곡', arr: 'arr. 진선미',
    voice: 'SATB', acc: '반주', level: '어려움', season: '부활절', key: 'G → A', dur: '5:10',
    price: 1000, minQty: 10, badges: ['추천'], pages: 9, openPages: [1],
    desc: '갈보리 칸타타의 마지막 곡입니다. 성금요일 예배 끝 순서로 자주 쓰입니다.',
    memo: '마지막 32마디는 전 성부 최고음이 몰립니다. 체력 배분이 필요합니다.',
    bible: [{ ref: '요한복음 19:30', rel: 'quote' }],
    range: [{ k: 'S', lo: 'D4', hi: 'B5' }, { k: 'A', lo: 'A3', hi: 'E5' }, { k: 'T', lo: 'D3', hi: 'A4' }, { k: 'B', lo: 'E2', hi: 'E4' }],
    rangeOk: true,
    orders: 19, dl: 96, since: '2026-07-02' },
};

/* 상세 값을 따로 적어 두지 않은 곡도 ‘수정’을 누르면 빈 등록 화면이 아니라
   목록에 있는 값으로 채운 수정 화면이 열려야 합니다 */
const scoreDetailOf = (code) => {
  if (SCORE_DETAIL[code]) return SCORE_DETAIL[code];
  const m = SCORES.find((x) => x.code === code);
  if (!m) return null;
  const bk = BOOK_DATA.find((b) => b.n === m.b || (m.b && b.n.startsWith(m.b)));
  const sp = SHOP_SONGS.find((x) => x.code === code) || {};   /* 고객 화면 곡에 있는 음역대는 그대로 가져와 두 화면이 같게(12/26) */
  return { ...(sp.range ? { range: sp.range.map(([k, lo, hi]) => ({ k, lo, hi })), rangeOk: true } : {}), title: m.t, book: bk ? bk.n : '', cat: m.cat || (bk ? bk.cat : '찬양곡'), arr: '',
    voice: m.voice || '', acc: m.acc || '', level: m.level || '', season: m.season || [], key: '', dur: '',
    price: m.pr, badges: [], pages: 6, openPages: [1], desc: '', memo: '',
    orders: Math.round(m.dl / 9), dl: m.dl, since: '2026-08-01' };
};

const SCORES = [
  { code: 'JA052001', t: '사랑한다 말하시네', b: '중앙성가 52집', pr: 1000, st: '판매중', dl: 412, rev: 412000, wish: 86 },
  { code: 'JA052004', t: '주님을 예배하는 것', b: '중앙성가 52집', pr: 1000, st: '판매중', dl: 288, rev: 288000, wish: 54 },
  { code: 'JA501012', t: '행복한 기쁨', b: '기쁨의 소식 3', pr: 1000, st: '판매중', dl: 197, rev: 197000, wish: 41 },
  { code: 'JA504002', t: '새벽 빛 오던 날', b: '새벽의 노래 칸타타', pr: 1000, st: '판매중', dl: 156, rev: 156000, wish: 73 },
  { code: 'JA503006', t: '다 이루었다', b: '갈보리 칸타타', pr: 1000, st: '판매중', dl: 96, rev: 96000, wish: 38 },
  { code: 'JA052011', t: '높은 곳에 계신 주께', b: '중앙성가 52집', pr: 1000, st: '판매중', dl: 64, rev: 64000, wish: 19 },
  { code: 'JA502003', t: '주 은혜 놀라워', b: '찬양의 하모니 Vol. 2', pr: 1000, st: '숨김', dl: 41, rev: 41000, wish: 6 },
  { code: 'JA052016', t: '시온의 영광이 빛나는 아침', b: '중앙성가 52집', pr: 1000, st: '작성중', dl: 0, rev: 0, wish: 0, saved: '2026-11-02' },
  /* 곡집에 묶이지 않은 낱곡 — b를 비워 두면 목록과 고객 화면에 '낱곡'으로 나옵니다 */
  { code: 'JA000004', t: '그 밤에 우리에게', b: '', pr: 1500, st: '판매중', dl: 71, rev: 106500, wish: 22 },
  { code: 'JA000001', t: '그 저녁의 노래', b: '', pr: 1500, st: '판매중', dl: 54, rev: 81000, wish: 17 },
];

/* 메뉴 옆 숫자 — 목록에 실제로 들어 있는 수와 같아야 합니다.
   악보 128 / 목록 10처럼 어긋나면 어느 쪽이 맞는지 묻게 됩니다 (2026.11 수정). */
/* 메뉴 옆 숫자 = 거기서 처리할 일의 수(12/23). 0이면 없음. 홈의 처리할 일 · 알림 판과 같은 셈법이라 늘 맞습니다.
   기록: 등록된 악보 수 · 결제완료 주문 수 — 줄지 않는 숫자라 할 일로 오해하기 쉬웠음 */
const navBadge = (todos, k) => todos.filter((t) => t.go[0] === k).reduce((a, t) => a + t.n, 0);

const ORDERS = demoDates([
  { no: '20261111-0000012', who: '김도윤', t: '사랑한다 말하시네', qty: 24, amt: 24000, st: '결제완료', dl: 3 },
  { no: '20261111-0000011', who: '박서준', t: '새벽 빛 오던 날', qty: 32, amt: 32000, st: '결제완료', dl: 1 },
  { no: '20261110-0000010', who: '이하은', t: '행복한 기쁨', qty: 18, amt: 18000, st: '결제완료', dl: 0,
    req: { at: '2026-11-11 09:31', why: '같은 곡을 다른 편성으로 잘못 샀습니다' } },   /* 고객 환불 요청 — 할 일 T-03 */
  { no: '20261110-0000009', who: '최민서', t: '주님을 예배하는 것', qty: 20, amt: 20000, st: '환불', dl: 0 },
]);

const DOWNLOADS = demoDates([
  { t: '2026-11-14 09:14', no: '20261111-0000012', who: '김도윤', sc: '사랑한다 말하시네',
    qty: 24, cnt: 3, ip: '112.***.44.8', dev: 'Windows · Chrome', flag: null },
  { t: '2026-11-14 08:52', no: '20261111-0000011', who: '박서준', sc: '새벽 빛 오던 날',
    qty: 32, cnt: 1, ip: '211.***.9.120', dev: 'macOS · Safari', flag: null },
  { t: '2026-11-13 22:07', no: '20261029-0000004', who: '정하늘', sc: '행복한 기쁨',
    qty: 12, cnt: 27, ip: '39.***.201.7 외 6곳', dev: 'Android · Chrome 외', flag: 'high' },
  { t: '2026-11-13 19:31', no: '20261105-0000008', who: '이서연', sc: '주님을 예배하는 것',
    qty: 20, cnt: 2, ip: '58.***.77.31', dev: 'Windows · Edge', flag: null },
  { t: '2026-11-13 15:48', no: '20261023-0000002', who: '한지우', sc: '찬양의 하모니',
    qty: 18, cnt: 9, ip: '175.***.12.4 외 2곳', dev: 'iOS · Safari 외', flag: 'watch' },
  /* 기록: 환불 요청 주문(…0010, 다운로드 0회)이 여기에 1회로 나와 규칙(다운로드 전만 환불)과 어긋났음 — 다른 주문으로 */
  { t: '2026-11-13 11:02', no: '20261109-0000006', who: '최민서', sc: '높은 곳에 계신 주께',
    qty: 18, cnt: 1, ip: '121.***.5.66', dev: 'Windows · Chrome', flag: null },
]);

/* ── 악보 저장 (12/23) — 등록 · 수정 · 한 번에 고치기가 모두 여기를 거칩니다. 목록 · 상세 값 · 권리자(→ 정산) · 변경 이력이 함께 바뀝니다.
   전(기록): 저장 버튼이 안내 문구만 띄우고 목록과 정산에는 반영되지 않았습니다 */
const seasonsOf = (v) => (Array.isArray(v) ? v : v ? [v] : []);
SCORES.forEach((x) => { const t = SCORE_DETAIL[x.code]; const hole = ['JA502003', 'JA000004'].includes(x.code);
  Object.assign(x, { voice: t ? t.voice : 'SATB', acc: t ? t.acc : '반주', level: t ? t.level : '보통', season: t ? seasonsOf(t.season) : hole ? [] : ['일반예배'] }); });
SCORES.find((x) => x.code === 'JA502003').voice = '';
const SCORE_LOG = {};   /* { 상품코드: [{ at, by, what }] } — 서버 audit_log */
const ymd = (d) => `${d.getFullYear()}-${AD_P2(d.getMonth() + 1)}-${AD_P2(d.getDate())}`;
const scoreLog = (code, what) => { (SCORE_LOG[code] = SCORE_LOG[code] || []).unshift({ at: ymd(adNow()), by: '안진영', what }); };
/* 비어 있는 정보 — 서버 GET /scores의 missing과 같은 뜻 */
const MISS_N = { rights: '권리자', season: '절기', voice: '편성' };
const scoreMiss = (x) => [!(RIGHTS[x.code] || []).length && !ROY_FREE.has(x.code) && 'rights', !(x.season || []).length && 'season', !x.voice && 'voice'].filter(Boolean);
/* 사본 — 상품코드는 그 곡집의 다음 번호를 새로 받습니다(전: 「JA052001-2」처럼 번호 규칙에 없는 코드) */
function scoreCopy(s0) {
  const bk = BOOK_DATA.find((b) => b.n === s0.b || (s0.b && b.n.startsWith(s0.b))); const code = nextCode(bk ? bk.n : '');
  RIGHTS[code] = (RIGHTS[s0.code] || []).map((x) => ({ ...x })); SCORE_DETAIL[code] = { ...scoreDetailOf(s0.code), title: `${s0.t} (사본)`, orders: 0, dl: 0, since: ymd(adNow()) };
  SCORES.unshift({ ...s0, code, t: `${s0.t} (사본)`, st: '작성중', dl: 0, rev: 0, wish: 0, saved: ymd(adNow()) }); scoreLog(code, `${s0.code}에서 복제`); return code;
}
function scoreSave(code, d, st, extra = {}) {
  const row = SCORES.find((x) => x.code === code); const was = row ? { ...row } : null;
  const people = d.people.filter((x) => x.name.trim()).map((x) => ({ r: x.role, n: Object.keys(ROY_PAYEES).find((k) => payKey(k) === payKey(x.name)) || x.name.trim(), p: Number(x.rate) || 0, note: x.note || '' }));
  const fresh = regPayees(people.map((x) => x.n)); const old = JSON.stringify((RIGHTS[code] || []).map((x) => [x.r, x.n, x.p]));
  RIGHTS[code] = people; if (d.free) ROY_FREE.add(code); else ROY_FREE.delete(code);
  const next = { code, t: d.title.trim(), b: d.book || '', cat: d.cat, pr: d.price, st, voice: d.voice, acc: d.acc, level: d.level, season: seasonsOf(d.season), saved: st === '작성중' ? ymd(adNow()) : undefined };
  if (row) Object.assign(row, next); else { SCORES.unshift({ dl: 0, rev: 0, wish: 0, ...next }); if (d.book && BOOK_CODE[d.book]) BOOK_CODE[d.book][1] = Math.max(BOOK_CODE[d.book][1], Number(code.slice(5))); }
  SCORE_DETAIL[code] = { ...(SCORE_DETAIL[code] || { orders: 0, dl: 0, since: ymd(adNow()) }), ...d, ...extra, people: undefined };
  if (!was) scoreLog(code, st === '판매중' ? '최초 등록 · 판매 시작' : '임시 저장');
  else {
    if (was.pr !== next.pr) scoreLog(code, `판매가 ${won(was.pr)} → ${won(next.pr)}`); if (was.t !== next.t) scoreLog(code, `곡명 ${was.t} → ${next.t}`);
    if (old !== JSON.stringify(people.map((x) => [x.r, x.n, x.p]))) scoreLog(code, `권리자 ${people.map((x) => `${x.r} ${x.n} ${x.p}%`).join(' · ') || '비움'} — 아직 확정하지 않은 달부터 적용`);
    if (was.st !== st) scoreLog(code, st === '판매중' ? '판매 시작' : st === '숨김' ? '판매 중지' : st); if (!SCORE_LOG[code] || SCORE_LOG[code][0].at !== ymd(adNow())) scoreLog(code, '악보 정보 수정');
  }
  payBump(); todoBump(); return fresh;
}

/* 예시: 가장 최근에 끝난 달만 아직 확정 전, 그 앞 달들은 확정 · 발송 · 지급까지 마친 상태로 시작합니다 */
ROY_MONTHS.slice(1).reverse().forEach((m) => {
  royConfirm(m, `${Number(royNext(m).slice(5))}.3 10:20`); const S = royOf(m);
  S.snap.rows.filter((r) => r.pay > 0).forEach((r) => { S.paid[r.n] = `${royNext(m)}-10`; S.send[r.n] = { st: 'ok', at: `${Number(royNext(m).slice(5))}.3 10:31`, to: (ROY_PAYEES[r.n].mail || 'an.hs@example.com').replace(/\.con$/, '.com') }; });
});

const SETTLE_RAW = [
  { m: '2026-11', label: '11월 (1일~14일)', orders: 84, gross: 1428000, fee: 48552,
    refund: 20000, net: 1359448, st: '진행중', pay: '12월 10일 예정' },
  { m: '2026-10', label: '10월', orders: 198, gross: 1980000, fee: 67320,
    refund: 34000, net: 1878680, st: '지급완료', pay: '11월 10일' },
  { m: '2026-09', label: '9월', orders: 171, gross: 1710000, fee: 58140,
    refund: 0, net: 1651860, st: '지급완료', pay: '10월 10일' },
  { m: '2026-08', label: '8월', orders: 156, gross: 1560000, fee: 53040,
    refund: 15000, net: 1491960, st: '지급완료', pay: '9월 10일' },
];

/* 정산 예시의 달 — 오늘이 든 달부터 거꾸로(12/22). 지급일은 규칙대로 다음 달 10일 */
const SETTLE = SETTLE_RAW.map((x, i) => {
  const n = adNow(); const d = new Date(n.getFullYear(), n.getMonth() - i, 1); const pay = new Date(d.getFullYear(), d.getMonth() + 1, 10);
  return { ...x, m: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
    label: i ? `${d.getMonth() + 1}월` : `${d.getMonth() + 1}월 (1일~${n.getDate()}일)`,
    pay: `${pay.getMonth() + 1}월 10일${pay > n ? ' 예정' : ''}`, st: i && pay > n ? '지급예정' : x.st };
});

/* ══ 할 일 · 소식 (12/19 확정 — 상세 기획서 D-00 · D-07 「할 일 규칙」) ══
   할 일 = 관리자가 처리해야 사라지는 것(T-01~T-07). 저장하지 않고 그때그때 조건으로 셉니다(서버 GET /todo).
   소식 = 알려 주기만 하는 것(N-01~N-03). 읽으면 배지에서 빠지고 30일 보관(서버 GET /news).
   긴급(T-01 · T-02)은 판매나 로그인이 멈추는 일 — 모든 관리자 화면 맨 위 붉은 띠, 닫을 수 없음.
   시안: 예시 데이터는 날짜가 고정이라 기간 조건(7일 · 30분 · 3일)은 서버에서만 적용합니다.
   주소에 ?urgent=1 → 긴급 띠 보기, ?role=manager|viewer → 권한별로 보기 */
const AD_Q = (() => { try { return new URLSearchParams(window.location.search); } catch (e) { return new URLSearchParams(''); } })();
const AD_ROLE = ['owner', 'manager', 'viewer'].includes(AD_Q.get('role')) ? AD_Q.get('role') : 'owner';
const AD_ROLE_NAME = { owner: '전체 권한', manager: '악보 등록 · 주문 조회', viewer: '조회만' };
const AD_DEMO_URGENT = AD_Q.get('urgent') === '1';
const AD_ACK = {};      /* 다운로드 이력 「확인함」 — { 주문번호: { by, at, flag } } */
const AD_FILTER = {};   /* 할 일에서 이동할 때 들고 가는 목록 조건 */
const TODO_SUBS = new Set();
function todoBump() { TODO_SUBS.forEach((f) => f()); }
function useTodoTick() {
  const [, bump] = useReducer((x) => x + 1, 0);
  useEffect(() => { TODO_SUBS.add(bump); return () => { TODO_SUBS.delete(bump); }; }, []);
}
/* 규칙 — 문구 · 이동 · 권한 · 긴급. see: 알림 판에서 보는 권한, act: 처리할 수 있는 권한 */
const TODO_DEFS = [
  { id: 'T-01', short: '카페24 연결', urgent: true, see: ['owner', 'manager'], act: ['owner'], go: ['settings', 'link'], btn: '다시 연결' },
  { id: 'T-02', short: '결제 확인 지연', urgent: true, see: ['owner', 'manager'], act: ['owner', 'manager'], go: ['orders', null, 'checking'], btn: '주문 보기' },
  { id: 'T-03', short: '환불 요청', see: ['owner', 'manager'], act: ['owner'],   // 환불 · 거절은 전체 권한만 (12/19 UX 검토)
    go: ['orders', null, 'refund'] },
  { id: 'T-04', short: '주의 주문', see: ['owner', 'manager'], act: ['owner', 'manager'], go: ['downloads', '확인 필요'] },
  { id: 'T-05', short: '연락처 없는 권리자', see: ['owner'], act: ['owner'], go: ['royalty', 'payees', 'need'] },
  { id: 'T-06', short: '오래 멈춘 작성 중 악보', see: ['owner', 'manager'], act: ['owner', 'manager'], go: ['scores', '작성중'] },
  { id: 'T-08', short: '저작권료 확정', see: ['owner'], act: ['owner'], go: ['royalty', 'month'], btn: '정산 보기' },
  { id: 'T-09', short: '명세서 보내기', see: ['owner'], act: ['owner'], go: ['royalty', 'month'], btn: '보내기' },
  { id: 'T-07', short: '발급 실패', see: ['owner', 'manager'], act: ['owner', 'manager'], go: ['scores', '전체'] },
];
const DAY_MS = 864e5;
const daysSince = (s) => Math.max(0, Math.floor((adNow() - new Date(s.replace(' ', 'T'))) / DAY_MS));
/* 지금 조건으로 할 일을 셉니다 — 0건인 종류는 빠집니다 */
function adTodos(payees, cfg) {
  const out = [];
  const add = (id, n, title, desc, extra = {}) => { if (n > 0) out.push({ ...TODO_DEFS.find((d) => d.id === id), n, title, desc, ...extra }); };
  if (AD_DEMO_URGENT) add('T-01', 1, '카페24 연결이 끊겼습니다 — 고객이 로그인할 수 없습니다', '자동 갱신이 3번 연속 실패했습니다(마지막 시도 오늘 09:00). 설정 › 연동 상태에서 다시 연결해 주세요.');
  const checking = ORDERS.filter((o) => o.st === '결제 확인 중');
  add('T-02', checking.length, `결제 확인 중인 주문 ${checking.length}건`, 'PG 승인 결과를 30분 넘게 받지 못했습니다 — 고객은 결제했는데 악보함이 비어 있을 수 있습니다.');
  const req = ORDERS.filter((o) => o.req && o.st === '결제완료');
  const oldest = req.length ? Math.max(...req.map((o) => daysSince(o.req.at))) : 0;
  add('T-03', req.length, `환불 요청 ${req.length}건`, req.length ? `가장 오래된 요청 ${req.map((o) => o.no).sort()[0]} · ${oldest}일째` : '', { warn: oldest >= 3, days: oldest });
  const high = DOWNLOADS.filter((d) => dlFlag(d, cfg) === 'high' && !ackOk(d, cfg));
  add('T-04', high.length, `주의 주문 ${high.length}건`, '구입 부수보다 다운로드가 많고 여러 곳에서 접속했습니다 — 확인한 뒤 「확인함」을 눌러 주세요.');
  const need = Object.keys(payees).filter((n) => payeeState(payees[n]) === '연락처 필요');
  add('T-05', need.length, `연락처 없는 권리자 ${need.length}명`, `${need.slice(0, 3).join(' · ')} — 저작권료 명세서를 메일로 보낼 수 없습니다`);
  const stale = SCORES.filter((x) => x.st === '작성중' && x.saved);
  add('T-06', stale.length, `7일 넘게 저장만 된 악보 ${stale.length}곡`, stale.slice(0, 2).map((x) => x.t).join(' · ') + ' — 판매 시작만 남았습니다');
  /* 저작권료 — 끝난 달을 확정했는지, 확정한 명세서를 보냈는지 (12/23) */
  const rOpen = ROY_MONTHS.filter((m) => !royOf(m).conf);
  add('T-08', rOpen.length, `${rOpen.length ? Number(rOpen[rOpen.length - 1].slice(5)) : ''}월 저작권료를 확정할 수 있습니다`, '그달 판매가 모두 끝났습니다. 확정하면 명세서가 발행됩니다');
  const rWait = ROY_MONTHS.filter((m) => royOf(m).conf).flatMap((m) => royCalc(m).rows.filter((r) => r.pay > 0 && (royOf(m).send[r.n] || {}).st !== 'ok' && payeeState(payees[r.n] || {}) === '보낼 수 있음').map((r) => royOf(m).send[r.n]));
  add('T-09', rWait.length, `아직 보내지 못한 명세서 ${rWait.length}통`, rWait.some(Boolean) ? '보내다 실패한 명세서가 있습니다 — 주소를 확인해 주세요' : '확정한 명세서를 메일로 보내 주세요', { warn: rWait.some(Boolean) });
  return out.sort((x, y) => (y.urgent ? 2 : y.warn ? 1 : 0) - (x.urgent ? 2 : x.warn ? 1 : 0));
}
/* 확인함 — 확인한 뒤 판정이 더 높아지면(관찰 → 주의) 확인이 풀립니다 */
const FLAG_LV = { watch: 1, high: 2 };
const ackOk = (d, cfg) => { const a = AD_ACK[d.no]; const f = dlFlag(d, cfg); return !!a && (FLAG_LV[f] || 0) <= (FLAG_LV[a.flag] || 0); };
function useTodos() {
  useTodoTick(); const payees = usePayees(); const cfg = useAdCfg();
  const all = adTodos(payees, cfg);
  return { all, mine: all.filter((t) => t.see.includes(AD_ROLE)), urgent: all.filter((t) => t.urgent) };
}
function todoGo(t) {
  const [k, sub, filter] = t.go;
  if (filter) AD_FILTER[k] = filter;
  adGo(k, sub || undefined);
}
const SETTLE_PAID = SETTLE.find((x) => x.st === '지급완료');
/* 소식 — 알려 주기만 합니다. 읽으면 배지에서 빠집니다 */
const NEWS = [
  { id: 'N-01', t: `${SETTLE_PAID.label} 정산금이 지급되었습니다`, d: `${SETTLE_PAID.net.toLocaleString()}원 · 기업 296-055823-04-015 · ${SETTLE_PAID.pay} 입금`, at: SETTLE_PAID.pay, go: 'settle' },
  { id: 'N-02', t: '고난주간 컬렉션 조회가 지난주보다 늘었습니다', d: '「2027 PASSION WEEK · 갈보리로 가는 길」 조회 +64% · 지금 곡을 더 담을 수 있습니다', at: demoKo(2026, 11, 11), go: 'colls' },
  { id: 'N-03', t: '노출 기간이 끝난 배너가 숨겨졌습니다', d: `「새 곡집 안내」 배너 · ${demoKo(2026, 11, 9)}까지 — 지우지 않았으니 기간만 바꾸면 다시 보입니다`, at: demoKo(2026, 11, 10), go: 'home' },
];
const NEWS_READ = new Set();

const ADMIN_ID = 'admin@joongangart.com';
const ADMIN_PW = 'joongang2026!';

const HERO_BANNERS = [
  /* 부활절 배너 — 고객 화면 시안은 2027년 1월 29일 기준이라 이 둘이 1 · 2번으로 나옵니다 */
  { id: 'h-lent', on: true, kind: 'text', tone: 'lent', kicker: 'PASSION WEEK · 고난주간 칸타타',
    t1: '고난주간 한 주를 따라,', t2: '칸타타 「갈보리」',
    sub: '진선미 창작 칸타타. 고난주간 한 주를 따라가는 곡을 낱곡으로 골라 오늘 바로 인쇄하세요.',
    cta: '갈보리 수록곡 보기', link: '곡집 · 갈보리 고난주간 칸타타', art: 'cantata', book: '갈보리 고난주간 칸타타',
    img: null, pc: null, mo: null, alt: '', open: '2026-11-01', close: '2027-03-26', click: 0 },
  { id: 'h-easter', on: true, kind: 'text', tone: 'sky', kicker: 'EASTER SUNDAY · 부활주일 칸타타',
    t1: '새벽에서 할렐루야까지,', t2: '칸타타 「새벽의 노래」',
    sub: '부활주일 새벽예배부터 낮 예배까지. 부활절까지 {부활절}주 남았습니다.',
    cta: '새벽의 노래 수록곡 보기', link: '곡집 · 새벽의 노래 부활절 칸타타', art: 'cantata', book: '새벽의 노래 부활절 칸타타',
    img: null, pc: null, mo: null, alt: '', open: '2026-11-01', close: '2027-03-29', click: 0 },
  { id: 'h1', on: true, kind: 'text', tone: 'blue', kicker: '',
    t1: '필요한 곡만 골라', t2: '오늘 바로 인쇄하세요.',
    sub: '배송을 기다리지 않습니다. 결제하시면 그 자리에서 PDF가 발급됩니다.',
    cta: '악보 둘러보기', link: '분류 · 교회음악', art: 'sheet', book: '',
    img: null, pc: null, mo: null, alt: '', open: '2026-08-01', close: '', click: 1284 },
  { id: 'h2', on: false,   /* 고객 시안에 걸린 배너는 위 세 장 — 넷째는 「꺼 둔 배너」 예 */
    kind: 'text', tone: 'wine', kicker: 'NEW · 중앙성가 52집',
    t1: '새 곡집이', t2: '낱곡으로 나왔습니다.',
    sub: '필요한 곡만 골라 결제하시면 그 자리에서 인쇄하실 수 있습니다.',
    cta: '52집 수록곡 보기', link: '곡집 · 중앙성가 52집', art: 'cover', book: '',
    img: null, pc: null, mo: null, alt: '', open: '2026-08-01', close: '2027-01-04', click: 412 },
];

const won = (n) => n.toLocaleString('ko-KR') + '원';

const CSS = `
@import url('https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard.css');
@import url('https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500;700&display=swap');

/* 디자인 토큰 — 관리자 본체(.ad)와 로그인 화면(.al)은 서로 다른 루트이므로
   양쪽에 함께 선언합니다. 한쪽에만 두면 다른 쪽에서 var()가 무효가 되어
   background:var(--pt)가 transparent로 떨어지고 버튼이 사라집니다. */
.ad,.al{--ink:#12292D;--tx:#12292D;--tx2:#4C6165;--tx3:#667577;--ln:#E0E5E6;--ln2:#EEF2F2;--ln-i:#7C8B8D;
  --teal:#1E4A50;
  --mono:'JetBrains Mono',ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;
  --pt:#203BA1;--pt2:#16297C;--tint:#EEF0FA;--lime:#C7F04A;
  --bg:#F9FBFB;--ok:#1E7A4A;--warn:#B5761A;--rd:#8A1F3D;--red-tint:#FAEDF1;
  --s1:4px;--s2:8px;--s3:14px;--s4:20px;--s5:30px;--s6:44px;
  --r1:6px;--r2:10px;--r3:14px;--pill:999px;
  --sh1:0 2px 10px rgba(0,0,0,.05);--sh2:0 8px 28px rgba(0,0,0,.10);}

.ad{font-family:'Pretendard Variable',Pretendard,'Malgun Gothic',-apple-system,sans-serif;
  color:var(--tx);background:var(--bg);font-size:14px;line-height:1.6;letter-spacing:-.2px;
  -webkit-font-smoothing:antialiased;display:flex;min-height:100vh;min-height:100dvh;}
.ad *,.ad *::before,.ad *::after{box-sizing:border-box;}
.ad button{font-family:inherit;cursor:pointer;}
.ad input,.ad select,.ad textarea{font-family:inherit;}
.ad :focus-visible{outline:2px solid var(--pt);outline-offset:2px;border-radius:2px;}
.ad-side :focus-visible,.ad-al-h :focus-visible{outline-color:var(--lime);}
/* 12/20 — 상자 안의 테두리 없는 검색 입력칸은 안쪽 초점 테두리 대신 바깥 상자에 표시(쇼핑몰 검색과 같은 수정) */
.ad .ad-srch input:focus-visible,.ad .ad-find input:focus-visible{outline:none;}
.ad .ad-srch:focus-within,.ad .ad-find:focus-within{border-color:var(--pt);box-shadow:0 0 0 3px rgba(32,59,161,.12);}

/* ── sidebar ── */
/* 왼쪽 메뉴 색 — CI 블루. 고객 사이트 맨 위 서비스 탭과 같은 색으로 브랜드를 잇고,
   선택한 메뉴는 흰색을 얹어 구분합니다(파란 바탕 위 파란 선택은 보이지 않으므로) */
.ad-side{--side-bg:#203BA1;--side-tx:#D5DCF5;--side-mute:#A4B1E3;--side-av:#3450B8;--side-on:rgba(255,255,255,.18);}
.ad-side{width:224px;flex-shrink:0;background:var(--side-bg);color:#fff;display:flex;
  flex-direction:column;position:sticky;top:0;height:100vh;height:100dvh;}
.ad-brand{padding:var(--s4);border-bottom:1px solid rgba(255,255,255,.08);
  display:flex;align-items:center;gap:10px;}
.ad-brand{width:100%;background:none;border-top:0;border-left:0;border-right:0;color:inherit;font:inherit;text-align:left;cursor:pointer;}
.ad-brand:hover b{color:#fff;text-decoration:underline;text-underline-offset:3px;}
.ad-brand b{font-size:14px;font-weight:600;display:block;letter-spacing:-.3px;}
.ad-brand span{font-size:12px;color:var(--side-mute);letter-spacing:1px;}
/* 로고는 고객 사이트와 같고, 이름 옆 작은 표시로 관리자 화면임을 구분합니다 */
.adm-tag{display:inline-block;vertical-align:2px;margin-left:4px;padding:2px 7px;border-radius:999px;
  background:#C7F04A;color:#12292D;font-size:12px;font-weight:700;font-style:normal;letter-spacing:0;line-height:1.4;}
.ad-nav{padding:var(--s3) var(--s2);flex:1;overflow-y:auto;}
.ad-grp{font-size:12px;color:var(--side-mute);letter-spacing:.8px;padding:12px 12px 6px;}
.ad-nav button{width:100%;display:flex;align-items:center;gap:11px;background:none;border:none;
  color:var(--side-tx);font-size:13px;padding:10px 12px;border-radius:var(--r1);text-align:left;
  transition:background .15s,color .15s;}
.ad-nav button:hover{background:rgba(255,255,255,.06);color:#fff;}
.ad-nav button[data-on="1"]{background:var(--side-on);color:#fff;font-weight:600;}
.ad-nav em{margin-left:auto;font-style:normal;font-size:12px;background:rgba(255,255,255,.14);
  padding:2px 8px;border-radius:var(--pill);}
/* 큰 메뉴(h1) · 하위 메뉴(h2) — 2026.12.19 */
.ad-g{margin-bottom:2px;}
.ad-g-c{margin-left:auto;flex:none;opacity:.55;transition:transform .2s;}
.ad-g-h em + .ad-g-c{margin-left:8px;}
.ad-g[data-open="1"] .ad-g-c{transform:rotate(180deg);}
.ad-nav .ad-g-h[data-in="1"]{color:#fff;font-weight:600;}
.ad-sub{display:flex;flex-direction:column;gap:1px;margin:2px 0 8px;padding-left:27px;position:relative;}
.ad-sub::before{content:"";position:absolute;left:19px;top:4px;bottom:4px;width:1px;background:rgba(255,255,255,.14);}
.ad-nav .ad-sub button{font-size:13px;padding:8px 12px;color:var(--side-tx);}
.ad-nav .ad-sub button[data-on="1"]{background:var(--side-on);color:#fff;font-weight:600;}
.ad-body > .ad-msub{display:none;}
.ad-me{padding:var(--s3) var(--s4);border-top:1px solid rgba(255,255,255,.08);
  display:flex;align-items:center;gap:10px;}
.ad-me i{width:30px;height:30px;border-radius:50%;background:var(--side-av);display:flex;
  align-items:center;justify-content:center;flex:none;font-style:normal;font-size:12px;font-weight:600;color:#fff;box-shadow:inset 0 0 0 1px rgba(255,255,255,.18);}
.ad-me b{font-size:12px;font-weight:500;display:block;}
.ad-me span{font-size:12px;color:var(--side-mute);}

/* ── main ── */
.ad-main{flex:1;min-width:0;display:flex;flex-direction:column;}
.ad-top{background:#fff;border-bottom:1px solid var(--ln);height:60px;display:flex;
  align-items:center;justify-content:space-between;padding:0 var(--s5);position:sticky;top:0;z-index:20;}
.ad-crumb{display:flex;align-items:center;gap:7px;font-size:12px;color:var(--tx3);}
.ad-crumb b{color:var(--ink);font-weight:700;font-size:15px;letter-spacing:-.4px;}
.ad-topr{display:flex;align-items:center;gap:var(--s3);}
.ad svg.lucide{flex-shrink:0;}   /* 12/25 — 좁은 칸에서 아이콘이 눌리지 않게 */
.ad-srch{display:flex;align-items:center;gap:8px;background:var(--bg);border:1px solid var(--ln);
  padding:8px 14px;border-radius:var(--pill);}
/* 테두리 안쪽 전체가 눌려야 합니다. 글자 높이만 과녁이면 옆을 눌러도 커서가 안 들어옵니다 */
.ad-srch{padding:0 14px;height:38px;}
.ad-srch input{border:none;background:none;outline:none;font-size:13px;width:170px;
  align-self:stretch;}
.ad-ico{background:none;border:1px solid var(--ln);width:36px;height:36px;border-radius:50%;
  display:flex;align-items:center;justify-content:center;color:var(--tx2);position:relative;}
.ad-ico:hover{border-color:var(--pt);color:var(--pt);}
.ad-body{padding:var(--s5);flex:1;}

/* ── buttons ── */
.ad-bt{border:1px solid var(--ln);background:#fff;color:var(--tx);font-size:13px;
  padding:9px 17px;border-radius:var(--pill);display:inline-flex;align-items:center;gap:7px;
  transition:all .15s;}
.ad-bt:hover{border-color:var(--pt);color:var(--pt);}
.ad-bt-p{background:var(--pt);border-color:var(--pt);color:#fff;font-weight:600;}
.ad-bt-p:hover{background:var(--pt2);border-color:var(--pt2);color:#fff;}
.ad-bt-p:disabled{background:#C6C6C6;border-color:#C6C6C6;color:#fff;cursor:default;}
.ad-bt-d{color:var(--rd);border-color:rgba(214,43,36,.3);}
.ad-bt-d:hover{background:#FEF5F4;border-color:var(--rd);color:var(--rd);}
.ad-bt-d:disabled{color:#C6C6C6;border-color:var(--ln);cursor:default;background:none;}
.ad-bt-sm{padding:6px 13px;font-size:12px;white-space:nowrap;}

/* 표의 관리 칼럼 — 버튼 사이를 공백 문자로만 띄우면 간격이 3~5px밖에 남지 않고
   칼럼이 좁으면 줄바꿈되어 두 버튼이 한 덩어리로 보입니다. 간격을 명시합니다. */
.ad-acts{display:flex;gap:8px;justify-content:center;align-items:center;flex-wrap:wrap;}
.ad-acts .ad-bt{flex-shrink:0;}
/* 되돌릴 수 없는 작업은 옆 버튼과 더 떼어 오클릭을 줄입니다 */
.ad-acts-risk{gap:16px;}

/* ── cards / panels ── */
.ad-cards{display:grid;grid-template-columns:repeat(4,1fr);gap:var(--s3);margin-bottom:var(--s5);}
.ad-cards-3{grid-template-columns:repeat(3,1fr);}
.ad-card{background:#fff;border:1px solid var(--ln);border-radius:var(--r2);padding:var(--s4);}
.ad-card b{font-size:24px;font-weight:700;color:var(--ink);letter-spacing:-.8px;}
.ad-card em{font-style:normal;font-size:12px;margin-left:7px;color:var(--ok);}
.ad-card em[data-d="1"]{color:var(--rd);}

.ad-panel{background:#fff;border:1px solid var(--ln);border-radius:var(--r2);overflow:hidden;
  margin-bottom:var(--s3);}
.ad-back{position:sticky;top:0;z-index:40;margin:calc(var(--s4) * -1) calc(var(--s4) * -1) var(--s4);
  padding:11px var(--s4);background:#fff;
  border-bottom:1px solid var(--ln);display:flex;align-items:center;gap:12px;}
.ad-back button{display:inline-flex;align-items:center;gap:5px;background:var(--tint);
  border:1px solid #C3CCEC;border-radius:var(--pill);padding:7px 14px 7px 10px;
  font:inherit;font-size:13px;font-weight:600;color:var(--pt);
  cursor:pointer;white-space:nowrap;transition:background .15s,border-color .15s;}
.ad-back button:hover{background:var(--pt);border-color:var(--pt);color:#fff;}
.ad-back button svg{flex:none;}
.ad-back-now{font-size:13px;color:var(--tx3);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
@media (max-width:900px){.ad-back{margin-left:calc(var(--s3) * -1);margin-right:calc(var(--s3) * -1);padding-left:var(--s3);padding-right:var(--s3);}}
.ad-ph{padding:var(--s4);border-bottom:1px solid var(--ln);display:flex;
  align-items:center;justify-content:space-between;gap:var(--s3);flex-wrap:wrap;}
/* 제목은 왼쪽에 붙고, 찾기·고르기·버튼은 오른쪽으로 몰립니다 */
.ad-ph > div:first-child{margin-right:auto;}
/* 목록 안에서 찾기 — 곡이 많아지면 탭만으로는 못 찾습니다 */
.ad-find{display:flex;align-items:center;gap:6px;height:32px;padding:0 10px;
  border:1px solid var(--ln);border-radius:var(--r1);background:var(--card);min-width:230px;}
.ad-find:focus-within{border-color:var(--pt);box-shadow:0 0 0 3px var(--tint);}
.ad-find svg{color:var(--tx3);flex-shrink:0;}
.ad-find input{flex:1;min-width:0;border:none;background:none;font-size:12.5px;color:var(--tx);outline:none;}
.ad-find input::placeholder{color:var(--tx3);}
.ad-find-x{border:none;background:none;color:var(--tx3);padding:2px;display:flex;cursor:pointer;}
.ad-find-x:hover{color:var(--tx);}
@media (max-width:760px){
  .ad-find{min-width:0;width:100%;}
  .ad-ph .ad-in-sm{width:calc(50% - 6px);}
}
.ad-ph b{font-size:15px;font-weight:700;letter-spacing:-.3px;}
.ad-ph span{font-size:12px;color:var(--tx3);display:block;margin-top:2px;font-weight:400;}
.ad-pb{padding:var(--s4);}

/* ── table ── */
.ad-tbl{width:100%;border-collapse:collapse;}
.ad-tbl th{background:#FAFAFA;border-bottom:1px solid var(--ln);padding:11px 14px;
  font-size:12px;color:var(--tx2);font-weight:500;text-align:left;white-space:nowrap;}
.ad-tbl td{border-bottom:1px solid var(--ln2);padding:13px 14px;font-size:13px;vertical-align:middle;}
.ad-tbl tr:hover td{background:#FCFCFD;}
.ad-tbl .c{text-align:center;} .ad-tbl .r{text-align:right;}
.ad-code{font-size:12px;color:var(--tx3);}
.ad-auto{font-family:var(--mono);font-size:14px;color:var(--tx);background:var(--paper);border:1px dashed var(--ln);border-radius:var(--r1);padding:10px 14px;display:inline-block;letter-spacing:.5px;}
.ad-tt{font-weight:600;color:var(--ink);}
.ad-tsub{font-size:12px;color:var(--tx3);margin-top:2px;}
.ad-st{font-size:12px;padding:4px 11px;border-radius:var(--pill);display:inline-block;font-weight:500;}
.ad-st[data-s="판매중"]{background:#EAF6EF;color:#1E7A4A;}
.ad-st[data-s="숨김"]{background:#F1F1F3;color:var(--tx2);}
.ad-st[data-s="작성중"]{background:#FDF4E7;color:#B5761A;}
.ad-st[data-s="결제완료"]{background:#EAF6EF;color:#1E7A4A;}
.ad-st[data-s="환불"]{background:var(--red-tint);color:var(--rd);}
.ad-st[data-s="환불 요청"]{background:#FFF1DC;color:#A15C00;}
.ad-st[data-s="결제 확인 중"]{background:#FFF1DC;color:#A15C00;}

/* ── form ── */
/* ── 해야 할 일 띠 ── 대표님 피드백(2026.11): 올릴 게 많아 어렵다 → 최소 경로를 먼저 보여 줍니다 */
.ad-two{display:grid;grid-template-columns:1fr 1fr;gap:var(--s3);margin-bottom:var(--s3);}
@media(max-width:980px){.ad-two{grid-template-columns:1fr;}}
/* ── 막대 그래프 ── */
.ad-bars-v{padding:4px 2px 0;}
.ad-barv-wrap{display:flex;align-items:flex-end;gap:10px;height:168px;}
.ad-barv{flex:1;display:flex;flex-direction:column;align-items:center;gap:6px;height:100%;min-width:0;}
.ad-barv>b{font-size:12px;font-weight:700;color:var(--tx2);font-variant-numeric:tabular-nums;
  white-space:nowrap;}
.ad-barv-t{flex:1;width:100%;max-width:56px;display:flex;align-items:flex-end;
  background:var(--paper);border-radius:var(--r1) var(--r1) 0 0;overflow:hidden;}
.ad-barv-t>i{display:block;width:100%;border-radius:var(--r1) var(--r1) 0 0;
  transition:height .5s cubic-bezier(.2,.7,.3,1);}
.ad-barv-n{font-size:12px;color:var(--tx3);white-space:nowrap;}
.ad-bars-h{display:flex;flex-direction:column;gap:9px;padding:2px 0;}
.ad-barh{display:grid;grid-template-columns:88px 1fr 92px;align-items:center;gap:11px;}
.ad-barh-n{font-size:12.5px;color:var(--tx);white-space:nowrap;overflow:hidden;
  text-overflow:ellipsis;}
.ad-barh-t{height:16px;background:var(--paper);border-radius:999px;overflow:hidden;display:block;}
.ad-barh-t>i{display:block;height:100%;border-radius:999px;
  transition:width .5s cubic-bezier(.2,.7,.3,1);}
.ad-barh-v{font-size:12px;font-weight:700;text-align:right;font-variant-numeric:tabular-nums;}
.ad-bars-note{margin:12px 0 0;font-size:12px;color:var(--tx3);line-height:1.7;}
@media(max-width:720px){
  .ad-barv-wrap{height:140px;gap:6px;}
  .ad-barv>b{font-size:12px;}
  .ad-barh{grid-template-columns:72px 1fr 78px;gap:8px;}
  .ad-barh-v{font-size:12px;}
}
/* ── 정렬 가능한 표 머리 ── */
.ad-tbl th[data-sort]{cursor:pointer;user-select:none;white-space:nowrap;}
.ad-tbl th[data-sort]:hover{color:var(--pt);}
.ad-tbl th[data-sort] i{font-style:normal;margin-left:3px;opacity:.35;font-size:11px;}
.ad-tbl th[data-sort][data-on="1"]{color:var(--pt);}
.ad-tbl th[data-sort][data-on="1"] i{opacity:1;}
.ad-subtabs{display:inline-flex;gap:4px;background:var(--bg2,#F2F3F7);border-radius:10px;padding:4px;margin-bottom:var(--s3);flex-wrap:wrap;}
.ad-subtabs button{padding:8px 14px;border-radius:7px;font-size:13px;font-weight:600;color:var(--tx2);display:inline-flex;align-items:center;gap:6px;}
.ad-subtabs button[data-on="1"]{background:#fff;color:var(--pt);box-shadow:0 1px 3px rgba(0,0,0,.08);}
.ad-subtabs em{font-style:normal;font-size:12px;font-weight:700;padding:1px 7px;border-radius:9px;background:var(--tint);color:var(--pt);}
.ad-subtabs em[data-k="warn"]{background:#FDECEC;color:#C0392B;}
.ad-empty-p{background:#fff;border:1px dashed var(--ln);border-radius:var(--r2);padding:40px 20px;text-align:center;display:flex;flex-direction:column;align-items:center;gap:8px;}
.ad-empty-p b{font-size:15px;}
.ad-empty-p span{font-size:13px;color:var(--tx3);}
.ad-empty-p .ad-bt{margin-top:8px;}
.ad-todoline{display:flex;align-items:center;gap:10px;width:100%;margin-bottom:var(--s3);padding:12px 16px;background:#fff;border:1px solid var(--ln);border-radius:var(--r2);font:inherit;text-align:left;cursor:pointer;color:var(--tx);}
.ad-todoline:hover{background:var(--tint);}
.ad-todoline>svg{color:var(--pt);flex:none;}
.ad-todoline[data-warn="1"]>svg{color:var(--warn);}
.ad-todoline b{font-size:14px;font-weight:700;flex:none;}
.ad-todoline span{flex:1;min-width:0;font-size:13px;color:var(--tx2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.ad-todoline em{flex:none;font-style:normal;font-size:12.5px;font-weight:600;color:var(--pt);display:inline-flex;align-items:center;gap:2px;}
.ad-urgent{background:#FDECEC;border-bottom:1px solid #F4C7C7;}
.ad-urgent-i{display:flex;align-items:center;gap:10px;padding:10px var(--s5,24px);color:#9B1C1C;}
.ad-urgent-i+.ad-urgent-i{border-top:1px solid #F4C7C7;}
.ad-urgent-i>svg{flex:none;}
.ad-urgent-i span{flex:1;min-width:0;font-size:13px;line-height:1.5;}
.ad-urgent-i span b{font-weight:700;margin-right:8px;}
.ad-urgent-i span em{font-style:normal;color:#B54646;}
.ad-urgent-i button{flex:none;display:inline-flex;align-items:center;gap:2px;background:#C0392B;color:#fff;border:0;border-radius:var(--pill);padding:7px 14px;font:inherit;font-size:12.5px;font-weight:700;cursor:pointer;}
.ad-urgent-i i{flex:none;font-style:normal;font-size:12px;font-weight:600;}
.ad-urgent-more{padding:6px var(--s5,24px) 9px;font-size:12px;color:#9B1C1C;}
.ad-al-tabs{display:flex;gap:4px;padding:8px var(--s4) 0;border-bottom:1px solid var(--ln);}
.ad-al-tabs button{position:relative;background:none;border:0;border-bottom:2px solid transparent;padding:9px 12px 10px;font:inherit;font-size:14px;font-weight:600;color:var(--tx3);cursor:pointer;display:inline-flex;align-items:center;gap:6px;}
.ad-al-tabs button[data-on="1"]{color:var(--tx);border-bottom-color:var(--pt);}
.ad-al-tabs button span{font-size:12px;color:var(--tx3);font-weight:500;}
.ad-al-dot{width:7px;height:7px;border-radius:50%;background:#C0392B;display:inline-block;}
.ad-al-empty{padding:28px var(--s4);font-size:13px;color:var(--tx2);line-height:1.7;}
.ad-al-empty.ok{color:#1C7A3E;display:flex;align-items:center;gap:6px;}
.ad-al-i[data-read="1"] .ad-al-x b{color:var(--tx2);font-weight:500;}
.ad-al-d[data-g="할 일"]{background:var(--pt);}
.ad-al-d[data-g="읽음"]{background:#E0E0E0;}
.ad-al-f button[disabled]{opacity:.45;}
.ad-roy-gate{border:1px solid var(--ln);border-radius:var(--r2);padding:10px 12px;margin-bottom:14px;background:#FAFBFD;font-size:13px;}
.ad-roy-gate p{margin:0 0 6px;}
.ad-roy-gate label{display:flex;gap:8px;align-items:flex-start;line-height:1.5;}
.ad-roy-gate label input{margin-top:3px;width:16px;height:16px;}
.ad-roy-gate em{font-style:normal;color:var(--tx3);font-size:12.5px;}
.ad-reqbox{border:1px solid #F1D9A8;background:#FFF8EA;border-radius:var(--r2);padding:12px 14px;margin-bottom:14px;}
.ad-reqbox b{font-size:13px;}
.ad-reqbox-n{margin:0;font-size:12.5px;color:var(--tx2);}
.ad-reqbox p{margin:6px 0 10px;font-size:13px;color:var(--tx2);}
.ad-reqbox-a{display:flex;flex-wrap:wrap;gap:8px;align-items:center;}
.ad-reqbox-a select{max-width:260px;}
.ad-ack{display:inline-flex;align-items:center;gap:6px;font-size:12px;color:#1C7A3E;}
.ad-todo{background:#fff;border:1px solid var(--ln);border-radius:var(--r2);margin-bottom:var(--s3);overflow:hidden;}
.ad-todo-h{display:flex;align-items:baseline;gap:10px;padding:16px 20px 10px;}
.ad-todo-h b{font-size:16px;font-weight:700;letter-spacing:-.4px;}
.ad-todo-h span{font-size:12.5px;color:var(--tx3);}
.ad-todo-l{display:flex;flex-direction:column;}
.ad-todo-l button{display:flex;align-items:center;gap:12px;padding:13px 20px;border-top:1px solid var(--ln2,#F0F0F0);text-align:left;width:100%;}
.ad-todo-l button:hover{background:var(--tint);}
.ad-todo-l button>i{flex:none;width:30px;height:30px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:var(--tint);color:var(--pt);}
.ad-todo-l button[data-k="urgent"]>i{background:#FDECEC;color:#C0392B;}
.ad-todo-l button>span{flex:1;min-width:0;}
.ad-todo-l button>span b{display:block;font-size:14px;font-weight:700;letter-spacing:-.3px;}
.ad-todo-l button>span small{display:block;font-size:12px;color:var(--tx3);margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.ad-todo-l button>em{flex:none;font-style:normal;font-size:12.5px;font-weight:600;color:var(--pt);display:inline-flex;align-items:center;gap:2px;}
.ad-todo-l button>em{}
@media (max-width:480px){.ad-todo-l button>em{font-size:0;gap:0;}.ad-todo-l button{padding:12px 14px;}}
.ad-todo-ok{padding:14px 20px 18px;font-size:13px;color:#1C7A3E;}
.ad-msub{display:flex;gap:2px;border-bottom:1px solid var(--ln);margin:-4px 0 var(--s3);overflow-x:auto;scrollbar-width:none;}
.ad-msub::-webkit-scrollbar{display:none;}
.ad-msub button{flex:none;padding:10px 14px 11px;font-size:13.5px;font-weight:600;color:var(--tx3);border-bottom:2px solid transparent;margin-bottom:-1px;white-space:nowrap;}
.ad-msub button:hover{color:var(--tx);}
.ad-msub button[data-on="1"]{color:var(--pt);border-bottom-color:var(--pt);}
.ad-sh-b{width:100%;text-align:left;cursor:pointer;}
.ad-sh-b:hover b{color:var(--pt);}
.ad-sh-t{margin-left:auto;display:inline-flex;align-items:center;gap:4px;font-style:normal;font-size:12px;font-weight:600;color:var(--pt);white-space:nowrap;}
.ad-sect[data-fold="1"] .ad-sh{border-bottom:0;}
.ad-more-l{margin:var(--s4) 0 var(--s2);padding-top:var(--s3);border-top:1px dashed var(--ln);}
.ad-more-l b{display:block;font-size:14px;font-weight:700;letter-spacing:-.3px;}
.ad-more-l span{display:block;font-size:12.5px;color:var(--tx3);margin-top:2px;}
.ad-rights-nb{display:block;margin:6px 0 2px;font-size:12px;}
.ad-steps{background:var(--tint);border:1px solid #D8DEF5;border-radius:var(--r2);
  padding:14px 16px;margin-bottom:var(--s3);}
.ad-steps[data-all="1"]{background:#EFF8F1;border-color:#CBE5D2;}
.ad-steps-h{display:flex;align-items:baseline;gap:10px;margin-bottom:11px;}
.ad-steps-h b{font-size:13.5px;font-weight:700;color:var(--pt);letter-spacing:-.3px;}
.ad-steps[data-all="1"] .ad-steps-h b{color:#1C7A3E;}
.ad-steps-h span{margin-left:auto;font-size:12px;font-weight:700;color:var(--tx3);}
.ad-steps-l{display:flex;flex-wrap:wrap;gap:7px;}
.ad-steps-l button{display:inline-flex;align-items:center;gap:6px;background:#fff;
  border:1px solid #D8DEF5;border-radius:999px;padding:6px 13px 6px 8px;
  font-size:12.5px;color:var(--tx2);cursor:pointer;}
.ad-steps-l button:hover{border-color:var(--pt);color:var(--pt);}
.ad-steps-l button>i{width:16px;height:16px;border-radius:50%;flex:none;
  border:1px solid #C9D0EA;display:flex;align-items:center;justify-content:center;color:#fff;}
.ad-steps-l button[data-ok="1"]{border-color:#BFE0C9;color:var(--tx);}
.ad-steps-l button[data-ok="1"]>i{background:#2E9E56;border-color:#2E9E56;}
.ad-steps-n{margin:11px 0 0;font-size:12px;color:var(--tx3);line-height:1.7;}
/* 띠에서 눌러 찾아간 자리를 잠깐 표시합니다 */
.is-point{animation:adPoint 1.4s ease;}
@keyframes adPoint{0%,100%{box-shadow:none;}18%,60%{box-shadow:0 0 0 3px rgba(42,74,214,.16);}}

/* ── 접어 두는 묶음 ── */
.ad-fold{border-top:1px solid var(--ln2);margin-top:var(--s3);}
.ad-fold:first-child{border-top:0;margin-top:0;}
.ad-fold-h{display:flex;align-items:center;gap:8px;width:100%;background:none;border:0;
  padding:13px 0 12px;cursor:pointer;text-align:left;}
.ad-fold-h>i{display:flex;color:var(--tx3);}
.ad-fold-h b{font-size:13px;font-weight:600;color:var(--tx);}
.ad-fold-h span{font-size:12px;color:var(--tx3);}
.ad-fold-h:hover b{color:var(--pt);}
.ad-fold-b{padding-bottom:4px;}

/* ── 권리자(작곡 · 편곡) ── */
/* ── 빠진 정보 · 한 번에 고치기 (12/23) ── */
.ad-miss{display:inline-block;text-decoration:none;font-size:12.5px;font-weight:600;color:#A15C00;} .ad-sh-b .ad-miss{margin-left:8px;} .ad-lb-s{display:block;font-size:12px;font-weight:400;color:var(--tx3);}
.ad-tabs .ad-tabs-miss{margin-left:auto;align-self:center;color:#A15C00;border:0;border-radius:99px;padding:6px 14px;margin-bottom:8px;} .ad-tabs .ad-tabs-miss[data-on="1"]{background:#FFF1DC;color:#8A4B00;} .ad-tabs-miss span{font-weight:700;}
.ad-bulk{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:13px 20px;background:var(--tint);border-top:1px solid var(--ln2);border-bottom:1px solid var(--ln2);} .ad-bulk b{font-size:14px;color:var(--pt);margin-right:4px;}
.ad-tbl input[type=checkbox]{width:17px;height:17px;accent-color:var(--pt);cursor:pointer;}
/* ── 저작권료 정산 ── */
.ad-flow{background:#fff;border:1px solid var(--ln);border-radius:18px;margin-bottom:var(--s5);}
.ad-flow-h{display:grid;grid-template-columns:auto 1fr auto;gap:6px 28px;align-items:end;padding:26px 28px 22px;}
.ad-flow-h>div>span{display:block;font-size:14px;color:var(--tx2);} .ad-flow-h>div>b{font-size:38px;font-weight:800;letter-spacing:-1.8px;line-height:1.15;color:var(--ink);font-variant-numeric:tabular-nums;}
.ad-flow-h p{margin:0 0 6px;font-size:14px;color:var(--tx2);}
.ad-flow-f{position:relative;margin-bottom:4px;} .ad-flow-m{position:absolute;right:0;top:calc(100% + 6px);z-index:20;width:290px;background:#fff;border:1px solid var(--ln);border-radius:14px;box-shadow:0 14px 34px rgba(16,20,40,.14);padding:6px;}
.ad-flow-m button{display:block;width:100%;text-align:left;background:none;border:0;border-radius:10px;padding:11px 13px;cursor:pointer;} .ad-flow-m button:hover{background:var(--tint);}
.ad-flow-m b{display:block;font-size:14px;color:var(--ink);} .ad-flow-m span{font-size:12.5px;color:var(--tx3);}
.ad-flow-s{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(4,1fr);border-top:1px solid var(--ln2);border-bottom:1px solid var(--ln2);}
.ad-flow-s li+li{border-left:1px solid var(--ln2);} .ad-flow-s button{width:100%;height:100%;display:grid;grid-template-columns:24px 1fr;gap:1px 10px;align-items:center;text-align:left;background:none;border:0;padding:15px 20px;cursor:pointer;position:relative;}
.ad-flow-s button:disabled{cursor:default;opacity:.45;} .ad-flow-s button:not(:disabled):hover{background:var(--tint);}
.ad-flow-s i{grid-row:1/3;width:22px;height:22px;border-radius:50%;border:2px solid #C9CEDD;display:flex;align-items:center;justify-content:center;color:#fff;} .ad-flow-s li[data-cur="1"] i{border-color:var(--pt);box-shadow:inset 0 0 0 4px #fff;background:var(--pt);} .ad-flow-s li[data-ok="1"] i{background:#2E9E56;border-color:#2E9E56;box-shadow:none;}
.ad-flow-s b{font-size:15px;color:var(--ink);} .ad-flow-s span{font-size:13px;color:var(--tx3);min-height:18px;} .ad-flow-s button[data-on="1"]::after{content:'';position:absolute;left:0;right:0;bottom:-1px;height:3px;background:var(--pt);}
.ad-flow-b{padding:22px 28px 26px;} .ad-flow-b>p{margin:0 0 16px;font-size:15px;line-height:1.7;color:var(--tx);max-width:640px;} .ad-flow-b>p:last-child{margin-bottom:0;}
.ad-flow-b .ad-flow-ok{display:flex;align-items:center;gap:9px;font-weight:600;color:#1E7A4A;max-width:none;}
.ad-flow-b h4{margin:22px 0 4px;font-size:15px;font-weight:700;color:var(--ink);} .ad-flow-b h4:first-child{margin-top:0;} .ad-flow-b h4 small{margin-left:8px;font-size:13px;font-weight:400;color:var(--tx3);}
.ad-flow-a{display:flex;align-items:center;gap:10px 12px;flex-wrap:wrap;margin-top:18px;} .ad-flow-a>span{font-size:14px;color:var(--tx2);} .ad-flow-a.is-ask>b{font-size:15px;color:var(--ink);margin-right:6px;}
.ad .ad-bt-l,.ad-bt-l{min-height:46px;padding:0 22px;font-size:15px;font-weight:600;}
.ad-flow-fix{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px 24px;align-items:center;padding:15px 0;border-top:1px solid var(--ln2);} h4+.ad-flow-fix{border-top:0;}
.ad-flow-fix[data-k="block"]{border:0;background:#FFF6E8;border-radius:14px;padding:18px 20px;margin-bottom:14px;grid-template-columns:minmax(0,1fr);}
.ad-flow-fix b{display:block;font-size:15px;color:var(--ink);} .ad-flow-fix b i{font-style:normal;font-weight:500;color:var(--tx2);margin-left:6px;} .ad-flow-fix span{font-size:13.5px;color:var(--tx2);line-height:1.6;} .ad-flow-fix[data-k="fail"] span{color:var(--rd);}
.ad-flow-in{display:flex;gap:8px;flex-wrap:wrap;align-items:center;} .ad-flow-in .ad-in{width:210px;min-height:42px;font-size:14px;} .ad-flow-in select.ad-in{width:124px;} .ad-flow-in .ad-flow-b6{width:140px;} .ad-flow-in .ad-bt{min-height:42px;}
.ad-flow-rate{display:inline-flex;align-items:center;gap:5px;font-size:14px;} .ad-flow-in .ad-flow-rate .ad-in{width:62px;text-align:right;}
.ad-flow-day{display:inline-flex;align-items:center;gap:10px;font-size:14px;color:var(--tx2);} .ad-flow-day .ad-in{width:160px;min-height:46px;font-size:15px;}
.ad-flow-d{margin:0 0 16px;max-width:420px;} .ad-flow-d>div{display:flex;justify-content:space-between;padding:7px 0;font-size:15px;color:var(--tx2);} .ad-flow-d dd{margin:0;font-variant-numeric:tabular-nums;} .ad-flow-d .is-sum{border-top:1px solid var(--ink);margin-top:5px;padding-top:11px;font-weight:700;color:var(--ink);}
.ad-roy-ms em{font-style:normal;font-size:12px;opacity:.7;margin-left:3px;} .ad-roy-mnow{align-self:center;margin-left:10px;font-size:13px;color:var(--tx3);}
.ad-roy-role{display:block;font-size:12.5px;font-weight:400;color:var(--tx3);margin-top:1px;} .ad-roy-flt{margin-left:auto;} .ad-roy-mail .f{display:flex;align-items:center;gap:6px;margin-top:10px;padding-top:9px;border-top:1px solid var(--ln2);}
.ad-roy-iss p{display:flex;gap:10px;align-items:baseline;flex-wrap:wrap;margin:0;padding:9px 0;border-bottom:1px solid var(--ln2);font-size:13px;} .ad-roy-iss em{font-style:normal;color:var(--tx3);margin-left:auto;}
.ad-roy-amt{display:flex;align-items:center;gap:9px;flex-wrap:wrap;} .ad-roy-amt .ad-in{width:150px;text-align:right;} .ad-roy-vars{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0 4px;} .ad-hint[data-bad="1"]{color:var(--rd);}
@media(max-width:760px){
  .ad-flow-h{grid-template-columns:1fr;padding:20px 18px 18px;} .ad-flow-h>div>b{font-size:32px;} .ad-flow-h p{margin:0;} .ad-flow-f{margin-top:8px;} .ad-flow-m{left:0;right:auto;}
  .ad-flow-s{grid-template-columns:repeat(4,minmax(0,1fr));} .ad-flow-s button{grid-template-columns:1fr;justify-items:center;text-align:center;padding:12px 2px;gap:4px;} .ad-flow-s i{grid-row:auto;} .ad-flow-s b{font-size:13px;letter-spacing:-.4px;} .ad-flow-s span{font-size:12px;letter-spacing:-.3px;}
  .ad-flow-b{padding:18px 18px 22px;} .ad-flow-fix{grid-template-columns:minmax(0,1fr);} .ad-flow-in{width:100%;min-width:0;} .ad-flow-in .ad-in,.ad-flow-in select.ad-in,.ad-flow-in .ad-flow-b6{flex:1 1 130px;width:0!important;min-width:0;max-width:100%;box-sizing:border-box;} .ad-flow-in .ad-flow-rate{flex:none;} .ad-flow-in .ad-flow-rate .ad-in{flex:none;width:62px!important;}
  .ad-roy-t{min-width:0!important;width:100%!important;table-layout:fixed;} .ad-roy-t>thead th:nth-child(2),.ad-roy-t>tbody>.ad-roy-r>td:nth-child(2),.ad-roy-t>thead th:nth-child(5),.ad-roy-t>tbody>.ad-roy-r>td:nth-child(5){display:none;} .ad-roy-t>thead th{width:auto!important;} .ad-roy-t>thead th:last-child{width:34px!important;} .ad-roy-t .ad-roy-carry{white-space:normal;} .ad-roy-t .ad-roy-d>td{overflow-x:auto;}
  .ad-flow-a .ad-bt-l{width:100%;justify-content:center;} .ad-flow-day{width:100%;} .ad-flow-day .ad-in{flex:1;}
  .ad-roy-mnow{margin:6px 0 0;flex-basis:100%;} .ad-roy-ms{flex-wrap:wrap;} .ad-roy-flt{margin-left:0;flex-wrap:wrap;}
}
.ad-roy-top{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:var(--s3);}
.ad-roy-acts{display:flex;gap:8px;margin-left:auto;flex-wrap:wrap;}
.ad-roy-r{cursor:pointer;}
.ad-roy-carry{display:block;margin-top:2px;font-size:12px;font-weight:600;color:var(--sub,#6B7280);white-space:nowrap;}
.ad-roy-carry.is-out{color:var(--danger,#C2410C);}
.ad-roy-s{cursor:pointer;}
.ad-roy-s:hover{background:#fff;}
.ad-roy-more{margin-left:9px;font-size:12px;color:var(--pt);}
.ad-hide{font-style:normal;color:var(--tx3);font-size:12px;}
.ad-roy-r:hover{background:var(--tint);}
.ad-roy-d>td{background:var(--paper);padding:0 !important;}
.ad-tbl-in{margin:0;}
.ad-roy-one{display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:10px 14px;border-bottom:1px solid var(--ln2);background:#fff;}
.ad-roy-one>span{margin-right:auto;font-size:12px;color:var(--tx3);}
.ad-roy-one>span b{color:var(--tx);}
.ad-st[data-s="보냄"]{background:#EAF6EF;color:#1E7A4A;}
.ad-st[data-s="실패"]{background:var(--red-tint);color:var(--rd);}
.ad-st[data-s="안 보냄"]{background:#F1F1F3;color:var(--tx2);}
.ad-st[data-s="못 보냄"]{background:#FDF4E7;color:#B5761A;}
.ad-roy-why{display:block;font-style:normal;color:var(--rd);font-size:12px;margin-top:3px;font-family:inherit;}
.ad-roy-files{font-size:12px;color:var(--tx2);word-break:break-all;}
.ad-roy-pw{display:inline-flex;align-items:center;gap:4px;font-size:12px;color:var(--tx2);}
/* 12/21 — 법인 · 단체 권리자 표시(명세서 암호 없음이 오류로 보이지 않게 · 외부 UX 검토). 개인은 표시 없이 생년월일 암호 */
.ad-roy-biz{display:inline-block;margin-left:6px;padding:1px 7px;border-radius:99px;background:#EEF0F6;color:#4A5568;font-size:12px;font-weight:600;vertical-align:1px;white-space:nowrap;}
.ad-roy-src{margin-left:6px;font-size:12px;padding:2px 7px;border-radius:999px;background:var(--tint);color:var(--pt);font-weight:600;vertical-align:1px;}
.ad-roy-memo{display:block;font-style:normal;font-size:12px;color:var(--tx3);margin-top:2px;}
.ad-roy-pt tr[data-stop="1"] td{color:var(--tx3);}
.ad-roy-merge{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:6px;}
.ad-drw .ad-row>div>em.ad-hint{display:block;}
@media(max-width:600px){
  .ad-roy-pt th:nth-child(3),.ad-roy-pt td:nth-child(3),.ad-roy-pt th:nth-child(4),.ad-roy-pt td:nth-child(4),.ad-roy-pt th:nth-child(6),.ad-roy-pt td:nth-child(6){display:none;}
  .ad-roy-pt{table-layout:fixed;width:100% !important;min-width:0 !important;}
  .ad-roy-pt th{width:auto !important;}
  .ad-roy-pt th:nth-child(1){width:84px !important;}
  .ad-roy-pt th:nth-child(5){width:96px !important;}
  .ad-roy-pt td:nth-child(2) .ad-code{display:block;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
}
.ad-roy-merge select{flex:1;min-width:180px;}
.ad-rights-new{display:block;margin:0 0 10px;padding:9px 12px;background:#FDF4E7;border-radius:var(--r1);color:#8A5A12;font-style:normal;}
.ad-roy-log{font-size:12px;color:var(--tx2);background:var(--paper);border-radius:var(--r1);padding:10px 12px;margin-bottom:10px;}
.ad-roy-log>b{display:block;margin-bottom:4px;color:var(--tx);}
.ad-roy-log p{margin:2px 0;}
.ad-roy-att{display:grid;gap:8px;font-size:13px;}
.ad-roy-att label{display:flex;align-items:center;gap:8px;}
.ad-roy-att em{font-style:normal;color:var(--tx3);font-size:12px;}
.ad-roy-mail{border:1px solid var(--ln);border-radius:var(--r1);padding:12px 14px;font-size:12.5px;line-height:1.75;color:var(--tx2);background:var(--paper);}
.ad-roy-mail p{margin:0;}
.ad-roy-mail .h{padding-bottom:8px;margin-bottom:8px;border-bottom:1px solid var(--ln2);color:var(--tx);}
.ad-roy-mail .h b{color:var(--tx3);font-weight:500;margin-right:8px;}
.ad-roy-list{display:grid;border:1px solid var(--ln);border-radius:var(--r1);overflow:hidden;margin-bottom:8px;}
.ad-roy-list label{display:grid;grid-template-columns:18px 64px minmax(0,1fr) auto;column-gap:8px;align-items:center;padding:9px 12px;border-top:1px solid var(--ln2);font-size:12.5px;cursor:pointer;}
.ad-roy-list label:first-child{border-top:0;}
.ad-roy-list label .ad-code{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.ad-roy-list label em{grid-column:3/-1;font-style:normal;font-size:12px;color:var(--tx3);}
.ad-roy-list label[data-off="1"]{background:var(--paper);color:var(--tx3);cursor:default;}
.ad-roy-list label[data-off="1"] .ad-code{color:#B5761A;font-family:inherit;}
.ad-roy-cnt{margin-right:auto;font-size:12px;color:var(--tx3);}
.ad-tbl-in th{background:transparent;font-size:12px;color:var(--tx3);}
.ad-tbl-in td{font-size:12.5px;}
.ad-rights{border:1px solid var(--ln2);border-radius:var(--r1);padding:10px;margin-bottom:8px;}
.ad-rights-t{display:grid;grid-template-columns:104px 1fr 92px auto;gap:7px;align-items:center;}
.ad-rights-n{margin-top:7px;width:100%;min-height:0;height:58px;resize:vertical;font-size:12.5px;}
.ad-rights-f{display:flex;align-items:center;gap:12px;flex-wrap:wrap;}
.ad-rights-f .ad-hint{margin:0;}
.ad-rights-f .ad-hint[data-bad="1"]{color:var(--red);}
@media(max-width:720px){
  .ad-rights-t{grid-template-columns:1fr 1fr;}
  .ad-rights-t>:nth-child(2){grid-column:1/-1;order:-1;}
}
.ad-sect{background:#fff;border:1px solid var(--ln);border-radius:var(--r2);margin-bottom:var(--s3);}
.ad-sh{padding:var(--s3) var(--s4);border-bottom:1px solid var(--ln2);display:flex;
  align-items:center;gap:10px;}
.ad-sh i{width:24px;height:24px;border-radius:50%;background:var(--tint);color:var(--pt);
  display:flex;align-items:center;justify-content:center;font-size:12px;font-style:normal;
  font-weight:700;flex-shrink:0;}
.ad-sh b{font-size:14px;font-weight:700;}
.ad-sh span{font-size:12px;color:var(--tx3);margin-left:auto;}
.ad-sb{padding:var(--s4);}
.ad-row{display:grid;grid-template-columns:112px 1fr;gap:var(--s3);align-items:start;padding:9px 0;}
.ad-lb{font-size:13px;color:var(--tx2);padding-top:10px;}
.ad-lb em{font-style:normal;color:var(--rd);margin-left:3px;}
.ad-in{width:100%;border:1px solid var(--ln);border-radius:var(--r1);padding:10px 13px;
  font-size:13px;color:var(--ink);background:#fff;transition:border-color .15s;}
.ad-in:focus{outline:none;border-color:var(--pt);}
.ad-in::placeholder{color:#B8B8B8;}
textarea.ad-in{resize:vertical;min-height:80px;line-height:1.8;}
.ad-hint{font-size:12px;color:var(--tx3);margin-top:7px;line-height:1.7;}
.ad-hint b{color:var(--tx);}
.ad-2{display:grid;grid-template-columns:1fr 1fr;gap:var(--s2);}
.ad-seg{display:flex;gap:5px;flex-wrap:wrap;}
.ad-seg button{border:1px solid var(--ln);background:#fff;font-size:12px;color:var(--tx2);
  padding:8px 15px;border-radius:var(--pill);transition:all .15s;}
.ad-seg button:hover{border-color:var(--pt);color:var(--pt);}
.ad-seg button[data-on="1"]{background:var(--pt);border-color:var(--pt);color:#fff;}
.ad-money{position:relative;}
.ad-money input{padding-right:36px;text-align:right;}
.ad-money span{position:absolute;right:13px;top:10px;font-size:13px;color:var(--tx3);}

/* ── upload ── */
.ad-drop{border:1.5px dashed var(--ln);border-radius:var(--r2);padding:var(--s6) var(--s4);
  text-align:center;background:#FCFCFD;transition:all .18s;}
.ad-drop[data-over="1"]{border-color:var(--pt);background:var(--tint);}
.ad-drop i{width:46px;height:46px;border-radius:50%;background:var(--tint);color:var(--pt);
  display:flex;align-items:center;justify-content:center;margin:0 auto var(--s3);font-style:normal;}
.ad-drop b{display:block;font-size:14px;font-weight:700;margin-bottom:5px;}
.ad-drop span{display:block;font-size:12px;color:var(--tx3);line-height:1.8;}
.ad-drop button{margin-top:var(--s3);}
.ad-file{border:1px solid var(--ln);border-radius:var(--r2);padding:var(--s3) var(--s4);
  display:flex;align-items:center;gap:var(--s3);background:#FCFCFD;}
.ad-file>i{width:38px;height:46px;border:1px solid var(--ln);border-radius:var(--r1);background:#fff;
  display:flex;align-items:center;justify-content:center;color:var(--rd);font-style:normal;
  font-size:12px;font-weight:700;flex-shrink:0;}
.ad-file b{display:block;font-size:13px;font-weight:600;margin-bottom:3px;}
.ad-file span{font-size:12px;color:var(--tx3);}
.ad-file-a{margin-left:auto;display:flex;gap:6px;}
.ad-pages{display:flex;gap:7px;flex-wrap:wrap;margin-top:var(--s3);}
.ad-pages button{width:40px;height:50px;border:1px solid var(--ln);border-radius:var(--r1);
  background:#fff;font-size:12px;color:var(--tx3);display:flex;align-items:center;
  justify-content:center;position:relative;transition:all .15s;}
.ad-pages button[data-on="1"]{border-color:var(--pt);color:var(--pt);background:var(--tint);font-weight:700;}
.ad-pages button[data-on="1"]::after{content:'공개';position:absolute;bottom:-9px;left:50%;
  transform:translateX(-50%);font-size:12px;background:var(--pt);color:#fff;padding:1px 6px;
  border-radius:var(--pill);white-space:nowrap;}

.ad-mini-rng{display:flex;flex-wrap:wrap;gap:3px 10px;align-items:baseline;font-size:12px;color:#545454;margin:-4px 0 12px;}
.ad-mini-rng span{color:#8C8C8C;margin-right:2px;}
.ad-mini-rng em{font-style:normal;font-variant-numeric:tabular-nums;}
.ad-mini-rng b{font-weight:600;}
.ad-mini-rng b[data-high="1"]{color:#C2362F;}
.ad-rng{margin-top:14px;border:1px solid var(--ln);border-radius:var(--r2);padding:12px 16px;}
.ad-rng-h{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;}
.ad-rng-h b{font-size:13px;color:var(--ink);}
.ad-rng-st{display:inline-flex;align-items:center;gap:5px;font-size:12px;color:var(--tx3);}
.ad-rng-st[data-ok="1"]{color:#1F7A4D;font-weight:600;}
.ad-rng-st[data-ok="0"]{color:#A15C07;font-weight:600;}
.ad-rng-e{margin:8px 0 0;font-size:12.5px;color:var(--tx2);}
.ad-lnk{background:none;border:0;padding:0;color:var(--pt,#203BA1);font-weight:600;text-decoration:underline;cursor:pointer;font-size:12.5px;}
.ad-rng-t{margin-top:10px;display:grid;gap:6px;}
.ad-rng-r{display:grid;grid-template-columns:92px 74px 14px 74px 1fr;align-items:center;gap:6px;}
.ad-rng-r .ad-in{padding:6px 8px;font-size:13px;text-align:center;font-family:var(--mono,monospace);}
.ad-rng-r .ad-in[data-bad="1"]{border-color:#C2362F;background:#FFF5F4;}
.ad-rng-r[data-doubt="1"] .ad-in{border-color:#E0A23A;background:#FFFAF0;}
.ad-rng-p{font-size:12.5px;color:var(--tx2);}
.ad-rng-dash{text-align:center;color:var(--tx3);}
.ad-rng-tag em{font-style:normal;font-size:12px;font-weight:700;padding:2px 7px;border-radius:99px;margin-right:4px;}
.ad-rng-tag em[data-k="hi"]{background:#FDECEC;color:#B4232A;}
.ad-rng-tag em[data-k="lo"]{background:#EAF0FB;color:#2A4AA8;}
.ad-rng-d{grid-column:1 / -1;margin:2px 0 4px;font-size:12px;color:#8A5A00;display:flex;gap:5px;align-items:flex-start;line-height:1.6;}
.ad-rng-a{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:10px;flex-wrap:wrap;}
@keyframes adspin{to{transform:rotate(360deg);}}
.ad-spin{animation:adspin 1s linear infinite;}
@media (max-width:600px){ .ad-rng-r{grid-template-columns:72px 1fr 10px 1fr;} .ad-rng-tag{grid-column:1 / -1;} }
.ad-checks{border:1px solid var(--ln);border-radius:var(--r2);padding:var(--s3) var(--s4);
  margin-top:var(--s3);background:#FCFCFD;}
.ad-checks-h{display:flex;align-items:baseline;justify-content:space-between;
  padding-bottom:10px;border-bottom:1px solid var(--ln2);margin-bottom:6px;}
.ad-checks-h b{font-size:13px;font-weight:700;}
.ad-checks-h span{font-size:12px;color:var(--tx3);}
.ad-chk{display:flex;align-items:center;gap:10px;padding:6px 0;font-size:12px;}
.ad-chk i{width:18px;height:18px;border-radius:50%;display:flex;align-items:center;
  justify-content:center;flex-shrink:0;font-style:normal;background:#EAF6EF;color:var(--ok);}
.ad-chk[data-ok="0"] i{background:#FDF4E7;color:var(--warn);}
.ad-chk b{font-weight:500;color:var(--tx);min-width:110px;}
.ad-chk span{color:var(--tx3);}
.ad-chk[data-ok="0"] span{color:var(--warn);}
.ad-chk[data-ok="n"] i{background:#EEF1F4;color:var(--tx3);}
.ad-chk[data-ok="n"] span{color:var(--tx3);}
.ad-chk[data-block="1"] i{background:#FDECEC;color:#B4232A;}
.ad-chk[data-block="1"] span{color:#B4232A;font-weight:600;}
.ad-cvthumb{width:40px;height:53px;object-fit:cover;border-radius:4px;border:1px solid var(--ln);flex-shrink:0;background:#fff;}
.ad-file[data-bad="1"] span{color:var(--warn);}
.ad-pvimg{display:block;width:100%;max-width:420px;margin:0 auto;border:1px solid var(--ln);background:#fff;}
.ad-pvpdf{display:block;width:100%;height:520px;border:1px solid var(--ln);background:#fff;}
.ad-pvnone{padding:40px 0;text-align:center;font-size:12.5px;color:var(--tx3);}
.ad-chk-msg{font-size:12px;color:var(--warn);background:#FFFCF5;border-radius:var(--r1);
  padding:10px 12px;margin:8px 0 0;line-height:1.75;}

/* ── 리스트 편집 (FAQ 등) ── */
.ad-item{border:1px solid var(--ln);border-radius:var(--r2);margin-bottom:var(--s2);background:#FCFCFD;}
.ad-item-h{display:flex;align-items:center;gap:9px;padding:11px 13px;}
.ad-item-h svg{color:var(--tx3);cursor:grab;flex-shrink:0;}
.ad-item-h input{flex:1;min-width:0;border:none;background:none;outline:none;
  font-size:13px;font-weight:600;padding:7px 0;}
/* 삭제는 되돌리기 어렵습니다. 과녁이 작으면 옆을 누르려다 눌립니다 */
.ad-item-h button{background:none;border:none;color:var(--tx3);display:flex;padding:8px;
  border-radius:50%;flex-shrink:0;}
.ad-item-h button:hover{color:var(--rd);background:#FEF5F4;}
.ad-item textarea{width:100%;border:none;border-top:1px solid var(--ln2);background:none;
  outline:none;padding:11px 13px;font-size:12px;color:var(--tx2);resize:vertical;min-height:54px;
  line-height:1.8;}
.ad-add{width:100%;border:1px dashed var(--ln);background:none;color:var(--tx2);font-size:13px;
  padding:12px;border-radius:var(--r2);display:flex;align-items:center;justify-content:center;gap:6px;}
.ad-add:hover{border-color:var(--pt);color:var(--pt);}

/* ── 홈 편성 ── */
/* 미리보기 칸 — 화면이 넓으면 넓게 씁니다.
   좁은 노트북에서까지 넓히면 왼쪽 입력 폼이 눌립니다 */
.ad-home{display:grid;grid-template-columns:minmax(0,1fr) 358px;gap:var(--s4);align-items:start;}
@media (min-width:1360px){ .ad-home{grid-template-columns:minmax(0,1fr) 420px;} }
@media (min-width:1700px){ .ad-home{grid-template-columns:minmax(0,1fr) 500px;} }
.ad-blocks{display:flex;flex-direction:column;gap:var(--s2);}
.ad-blk{background:#fff;border:1px solid var(--ln);border-radius:var(--r2);overflow:hidden;
  transition:border-color .16s;}
.ad-blk[data-off="1"]{background:#FAFAFA;}
.ad-blk[data-open="1"]{border-color:var(--pt);}
.ad-blk-h{display:flex;align-items:center;gap:var(--s3);padding:14px 16px;}
.ad-blk-h>svg:first-child{color:var(--tx3);cursor:grab;flex-shrink:0;}
.ad-blk-n{flex:1;min-width:0;}
.ad-blk-n b{display:block;font-size:14px;font-weight:700;letter-spacing:-.3px;}
.ad-blk[data-off="1"] .ad-blk-n b{color:var(--tx3);}
.ad-blk-n span{font-size:12px;color:var(--tx3);}
.ad-blk-a{display:flex;align-items:center;gap:6px;flex-shrink:0;}
.ad-tog{width:44px;height:24px;border-radius:var(--pill);background:#D8D8D8;border:none;
  position:relative;transition:background .18s;flex-shrink:0;}
.ad-tog::after{content:'';position:absolute;top:3px;left:3px;width:18px;height:18px;
  border-radius:50%;background:#fff;transition:transform .18s;}
.ad-tog[data-on="1"]{background:var(--pt);}
.ad-tog[data-on="1"]::after{transform:translateX(20px);}
.ad-blk-x{background:none;border:1px solid var(--ln);border-radius:50%;width:30px;height:30px;
  display:flex;align-items:center;justify-content:center;color:var(--tx2);}
.ad-blk-x:hover{border-color:var(--pt);color:var(--pt);}
/* 좁은 화면 — 숫자 카드는 한 줄에 하나, 블록 머리글은 줄바꿈 (글자가 세로로 눌리던 문제, 2026.11) */
@media (max-width:520px){
  .ad-cards,.ad-cards.ad-cards-3{grid-template-columns:1fr;}
  .ad-blk-h{flex-wrap:wrap;row-gap:8px;}
  .ad-blk-n{flex:1 1 160px;}
  .ad-blk-a{margin-left:auto;}
}
.ad-blk-del[data-lock="0"]:hover{border-color:var(--red);color:var(--red);}
.ad-blk-del[data-lock="1"]{color:var(--tx3);background:var(--paper);cursor:help;}
/* 잠긴 버튼 — 흐리게 보이되 눌리기는 합니다. 누르면 왜 못 쓰는지 알려 줍니다 */
.ad-bt[data-lock="1"]{color:var(--tx3);border-color:var(--ln);background:var(--paper);cursor:help;}
.ad-bt[data-lock="1"]:hover{border-color:var(--tx3);color:var(--tx2);background:var(--paper);}
.ad-blk-del[data-lock="1"]:hover{border-color:var(--warn);color:var(--warn);}
.ad-blk-b{border-top:1px solid var(--ln2);padding:var(--s4);background:#FCFCFD;}
.ad-fixed{font-size:12px;color:var(--tx3);background:var(--ln2);padding:3px 9px;
  border-radius:var(--pill);white-space:nowrap;}

/* 노출 곡 선택 */
.ad-picks{display:flex;flex-direction:column;gap:6px;}
.ad-pick{display:flex;align-items:center;gap:10px;border:1px solid var(--ln);border-radius:var(--r1);
  padding:9px 12px;background:#fff;font-size:13px;}
.ad-pick svg{color:var(--tx3);cursor:grab;flex-shrink:0;}
.ad-pick b{font-weight:600;}
.ad-pick span{color:var(--tx3);font-size:12px;}
.ad-pick button{margin-left:auto;background:none;border:none;color:var(--tx3);display:flex;
  padding:8px;margin-right:-5px;border-radius:50%;flex-shrink:0;}
.ad-pick button:hover{color:var(--pt);background:var(--tint);}
/* 컬렉션 수록곡 — 곡마다 부르는 때 · 고른 이유 (12/24) */
.ad-cpick{border:1px solid var(--ln);border-radius:var(--r1);background:#fff;} .ad-cpick .ad-pick{border:0;background:none;}
.ad-cnote{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,2fr);gap:10px;padding:0 12px 12px 36px;} .ad-cnote label{display:block;min-width:0;} .ad-cnote label>span{display:block;font-size:12px;color:var(--tx3);margin-bottom:4px;} .ad-cnote .ad-in{width:100%;}
.ad-cflow{display:flex;align-items:center;gap:8px;margin-bottom:12px;font-size:13.5px;} .ad-cfull{margin:10px 0 0;font-size:13px;color:var(--tx3);}
.ad-cprev{list-style:none;margin:14px 0 0;padding:0;} .ad-cprev li{position:relative;padding:0 0 12px;} .ad-cprev[data-flow="1"] li{padding-left:16px;} .ad-cprev[data-flow="1"] li::before{content:'';position:absolute;left:3px;top:6px;bottom:-6px;width:1px;background:var(--ln);} .ad-cprev[data-flow="1"] li:last-child::before{display:none;} .ad-cprev[data-flow="1"] li::after{content:'';position:absolute;left:0;top:5px;width:7px;height:7px;border-radius:50%;background:var(--pt);}
.ad-cprev em{display:block;font-style:normal;font-size:12px;font-weight:700;color:var(--pt);} .ad-cprev b{display:block;font-size:13.5px;} .ad-cprev span{display:block;font-size:12px;line-height:1.6;color:var(--tx2);}
/* 미리보기 · 색 견본 — 고객 A 컬렉션 머리와 같은 색(12/24). 전(기록): 새벽 · 황금은 밝은 바탕에 짙은 글자 */
.ad .ad-collpv[data-tone],.ad .ad-mood i[data-tone]{background:linear-gradient(115deg,#2A47B8,#141F5E);} .ad .ad-collpv[data-tone="plain"],.ad .ad-mood i[data-tone="plain"]{background:linear-gradient(115deg,#46546F,#1C2434);} .ad .ad-collpv[data-tone="dawn"],.ad .ad-mood i[data-tone="dawn"]{background:linear-gradient(115deg,#2A7FC9,#124A84);} .ad .ad-collpv[data-tone="passion"],.ad .ad-mood i[data-tone="passion"]{background:linear-gradient(115deg,#A3294C,#4A0F22);} .ad .ad-collpv[data-tone="green"],.ad .ad-mood i[data-tone="green"]{background:linear-gradient(115deg,#2F7D56,#143C2A);} .ad .ad-collpv[data-tone="advent"],.ad .ad-mood i[data-tone="advent"]{background:linear-gradient(115deg,#6A45A8,#2E1A52);} .ad .ad-collpv[data-tone="christmas"],.ad .ad-mood i[data-tone="christmas"]{background:linear-gradient(115deg,#C12C3C,#6E0F1C);} .ad .ad-collpv[data-tone="harvest"],.ad .ad-mood i[data-tone="harvest"]{background:linear-gradient(115deg,#B8741F,#6A3C0B);}
.ad .ad-collpv[data-tone] em{color:#fff;letter-spacing:0;} .ad .ad-collpv[data-tone] b{color:#fff;font-size:26px;}
.ad .ad-cflow{border:0;background:none;padding:0;border-radius:0;}
.ad-ckind{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;} .ad-ckind button{display:block;text-align:left;padding:16px 16px 15px;border:1px solid var(--ln);border-radius:var(--r2);background:#fff;font:inherit;} .ad-ckind button[data-on="1"]{border-color:var(--pt);box-shadow:0 0 0 1px var(--pt) inset;background:var(--tint);} .ad-ckind b{display:block;font-size:15px;color:var(--tx);} .ad-ckind span{display:block;margin-top:4px;font-size:12.5px;line-height:1.55;color:var(--tx2);word-break:keep-all;}
.ad-cnt{float:right;font-size:12px;color:var(--tx3);} .ad-cnt[data-over="1"]{color:var(--rd);font-weight:700;}
.ad-cwho{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px;} .ad-cphoto{display:flex;align-items:center;gap:12px;} .ad-cphoto img{width:64px;height:64px;border-radius:10px;object-fit:cover;} .ad-cphoto label{cursor:pointer;} .ad-cphoto input{position:absolute;opacity:0;width:1px;height:1px;}
.ad-cfind{margin-top:14px;padding:14px;border:1px solid var(--ln);border-radius:var(--r2);background:var(--bg,#F6F7FA);} .ad-cfind-h{display:flex;gap:8px;align-items:center;} .ad-cfind-h .ad-in{flex:1;background:#fff;} .ad-cfind p{margin:10px 0 0;font-size:13px;color:var(--tx2);} .ad-cfind ul{list-style:none;margin:8px 0 0;padding:0;max-height:330px;overflow-y:auto;} .ad-cfind li{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px;align-items:center;padding:9px 0;border-top:1px solid var(--ln);font-size:13.5px;} .ad-cfind li span{display:block;font-size:12px;color:var(--tx3);} .ad-cfind li .ad-bt{min-width:62px;justify-content:center;}
.ad-cmv{display:inline-flex;margin-left:auto;} .ad-pick .ad-cmv button{margin:0;} .ad-pick .ad-cmv button:disabled{opacity:.3;}
.ad-collv{position:sticky;top:76px;} .ad-collv .ad-pv-h{display:flex;align-items:center;} .ad-collv-sw{display:inline-flex;gap:2px;margin-left:auto;padding:3px;border-radius:99px;background:#EEF0F5;} .ad-collv-sw button{border:0;background:none;border-radius:99px;padding:5px 12px;font:inherit;font-size:12.5px;color:var(--tx2);} .ad-collv-sw button[data-on="1"]{background:#fff;color:var(--tx);font-weight:700;box-shadow:0 1px 3px rgba(0,0,0,.12);}
.ad-collv-f{position:relative;overflow:hidden;height:min(660px,calc(100vh - 230px));min-height:420px;background:#fff;} .ad-collv-f iframe{position:absolute;left:0;top:0;border:0;transform-origin:0 0;background:#fff;}
.ad-cfix{margin-right:8px;color:var(--rd);} .ad-csaved{display:flex;align-items:center;flex-wrap:wrap;gap:8px 14px;}
.ad-cfil{display:flex;gap:6px;flex-wrap:wrap;} .ad-cfil button{border:1px solid var(--ln);background:#fff;border-radius:99px;padding:6px 13px;font:inherit;font-size:13px;color:var(--tx2);} .ad-cfil button[data-on="1"]{background:var(--tx);border-color:var(--tx);color:#fff;}
@media (max-width:700px){ .ad-cnote,.ad-ckind,.ad-cwho{grid-template-columns:minmax(0,1fr);} .ad-cnote{padding-left:12px;} .ad-collv{position:static;} }
.ad-pick button:hover{color:var(--rd);}

/* 절기 표 */

/* 미리보기 */
/* 미리보기 — 설정 옆에 붙은 메모가 아니라 '고객이 보는 화면'입니다.
   예전에는 머리글이 작은 회색 글씨라 눈에 들어오지 않았습니다 (2026.11). */
.ad-pv{position:sticky;top:calc(60px + var(--s4));
  background:#fff;border:1px solid var(--ln);border-radius:var(--r2);overflow:hidden;
  box-shadow:0 1px 2px rgba(18,24,40,.04),0 8px 24px rgba(18,24,40,.06);}
.ad-pv-h{display:flex;align-items:center;justify-content:space-between;gap:10px;
  padding:13px 15px;border-bottom:1px solid var(--ln);background:#FAFAFB;}
.ad-pv-h b{font-size:13px;color:var(--ink);font-weight:700;display:flex;align-items:center;gap:6px;letter-spacing:-.2px;}
.ad-pv-h b svg{color:var(--pt);}
.ad-pv-h span{font-size:12px;color:var(--tx3);text-align:right;line-height:1.5;}
.ad-pv-frame{background:#fff;overflow:hidden;}
.ad-pv-bar{background:#F1F1F3;padding:8px 12px;display:flex;align-items:center;gap:6px;
  border-bottom:1px solid var(--ln);}
.ad-pv-bar i{width:8px;height:8px;border-radius:50%;background:#D2D2D7;font-style:normal;}
.ad-pv-bar span{margin-left:8px;font-size:12px;color:var(--tx3);background:#fff;
  padding:3px 11px;border-radius:var(--pill);}
.ad-pv-body{padding:var(--s3);max-height:calc(100vh - 230px);min-height:360px;overflow-y:auto;background:#fff;}
.ad-mini{border-radius:var(--r1);margin-bottom:8px;padding:12px 13px;font-size:12px;
  border:1px solid var(--ln2);}
.ad-mini b{display:block;font-size:12px;font-weight:700;color:var(--ink);margin-bottom:3px;
  letter-spacing:-.3px;}
.ad-mini span{color:var(--tx3);line-height:1.65;display:block;}
.ad-mini[data-k="hero"]{background:#203BA1;border:0;padding:20px 16px 12px;}
.ad-mini[data-k="hero"][data-tone="lent"],.ad-mini[data-k="hero"][data-tone="wine"]{background:linear-gradient(140deg,#A52A4C,#4B0D22);}
.ad-mini[data-k="hero"][data-tone="sky"]{background:#1F6FB2;}
.ad-mini[data-k="hero"] b{font-size:17px;line-height:1.35;letter-spacing:-.04em;color:#fff;}
.ad-mini-tabs{display:flex;gap:8px;margin-top:22px;}
.ad-mini-tabs i{flex:1 1 0;min-width:0;padding-top:5px;border-top:2px solid rgba(255,255,255,.3);font-style:normal;font-size:12px;color:rgba(255,255,255,.8);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.ad-mini-tabs i[data-on="1"]{border-color:var(--lime);color:#fff;font-weight:700;}
.ad-mini[data-k="up"]{display:grid;grid-template-columns:1fr 1.5fr;padding:0;overflow:hidden;}
.ad-mini[data-k="up"]>div{background:#1F6FB2;padding:14px;}
.ad-mini[data-k="up"] b{color:#fff;font-size:13px;} .ad-mini[data-k="up"]>.ad-mini-c{background:#1B2A6B;} .ad-mini[data-k="up"]>.ad-mini-c[data-tone="dawn"]{background:#1C67A8;} .ad-mini[data-k="up"]>.ad-mini-c[data-tone="passion"]{background:#8F2240;} .ad-mini[data-k="up"]>.ad-mini-c[data-tone="green"]{background:#256A47;} .ad-mini[data-k="up"]>.ad-mini-c[data-tone="advent"]{background:#5A3894;} .ad-mini[data-k="up"]>.ad-mini-c[data-tone="christmas"]{background:#A82231;} .ad-mini[data-k="up"]>.ad-mini-c[data-tone="harvest"]{background:#8F5410;} .ad-mini[data-k="up"]>.ad-mini-c[data-tone="plain"]{background:#36415A;} .ad-mini-c b{display:block;font-size:19px!important;letter-spacing:-.04em;} .ad-mini-c span{display:block;margin-top:4px;font-size:12px;color:var(--lime)!important;}
.ad-mini[data-k="up"] strong{display:block;font-size:42px;line-height:1;letter-spacing:-.05em;color:var(--lime);}
.ad-mini[data-k="up"] small{font-size:15px;color:#fff;margin-left:2px;}
.ad-mini ul{list-style:none;margin:0;padding:10px 12px;}
.ad-mini[data-k="up"] li{height:20px;border-bottom:1px solid var(--ln2);font-size:12px;font-weight:600;color:var(--tx);}
.ad-mini-best{display:grid;grid-template-columns:1fr 1.5fr;gap:8px;margin-top:8px;}
.ad-mini-best>i{display:flex;align-items:flex-start;padding:6px 10px;border-radius:5px;background:#CBD1EA;font-style:normal;font-size:30px;font-weight:800;line-height:1.1;color:var(--pt);}
.ad-mini-best ul{padding:0;}
.ad-mini-best li{height:21px;border-bottom:1px solid var(--ln2);font-size:13px;font-weight:800;color:var(--pt);}
.ad-mini[data-k="proof"]{background:#F5F5F7;}
.ad-mini-row{display:flex;gap:6px;margin-top:8px;}
.ad-mini-row i{flex:1;height:38px;background:#E8E8EA;border-radius:5px;font-style:normal;
  display:flex;align-items:center;justify-content:center;font-size:12px;color:var(--tx3);}
.ad-mini-chips{display:flex;gap:5px;margin-top:8px;flex-wrap:wrap;}
.ad-mini-chips i[data-k="more"]{border-style:dashed;color:var(--tx3);}
/* 바로 찾기 조건 고르기 */
.ad-qk{display:flex;align-items:flex-start;gap:10px;margin-bottom:9px;}
.ad-qk-g{font-size:12px;color:var(--tx3);width:42px;flex-shrink:0;padding-top:7px;}
.ad-qk-l{display:flex;flex-wrap:wrap;gap:6px;}
.ad-qk-b{display:inline-flex;align-items:center;gap:5px;height:30px;padding:0 12px;
  border:1px solid var(--ln);border-radius:var(--pill);background:var(--card);
  font-size:12.5px;color:var(--tx2);cursor:pointer;transition:border-color .14s,color .14s,background .14s;}
.ad-qk-b:hover{border-color:var(--tx3);color:var(--tx);}
.ad-qk-b[data-on="1"]{background:var(--pt);border-color:var(--pt);color:#fff;font-weight:600;}
@media (max-width:760px){ .ad-qk{flex-direction:column;gap:5px;} .ad-qk-g{width:auto;padding-top:0;} }
.ad-mini-chips i{font-style:normal;background:#fff;border:1px solid var(--ln);border-radius:var(--pill);
  padding:4px 9px;font-size:12px;color:var(--tx2);}

/* ── 정책 편집 ── */
.ad-pol{display:grid;grid-template-columns:204px 1fr;gap:var(--s4);align-items:start;}
/* 왼쪽 탭이 배경에 묻혀 안 보인다는 피드백(2026.11) — 흰 카드 + 테두리로 '여기가 메뉴'임을 드러냅니다 */
.ad-poltabs{display:flex;flex-direction:column;gap:2px;background:#fff;
  border:1px solid var(--ln);border-radius:var(--r2);padding:7px;
  box-shadow:0 1px 2px rgba(16,24,40,.04);position:sticky;top:var(--s3);}
.ad-poltabs-h{font-size:12px;font-weight:700;color:var(--tx3);letter-spacing:.6px;
  padding:7px 12px 8px;border-bottom:1px solid var(--ln2);margin-bottom:5px;}
.ad-poltabs button{text-align:left;background:none;border:none;padding:10px 12px 10px 14px;
  font-size:13px;color:var(--tx2);border-radius:var(--r1);position:relative;
  border-left:3px solid transparent;transition:background .14s,color .14s,border-color .14s;}
.ad-poltabs button:hover{background:var(--tint);color:var(--pt);border-left-color:#C3CCEC;}
.ad-poltabs button[data-on="1"]{background:var(--pt);color:#fff;font-weight:700;
  border-left-color:var(--pt2);}
@media(max-width:860px){
  .ad-pol{grid-template-columns:1fr;}
  .ad-poltabs{position:static;flex-direction:row;overflow-x:auto;gap:4px;}
  .ad-poltabs-h{display:none;}
  .ad-poltabs button{white-space:nowrap;border-left:0;border-bottom:3px solid transparent;}
  .ad-poltabs button[data-on="1"]{border-left:0;}
}

/* ── misc ── */
.ad-tabs{display:flex;gap:var(--s4);border-bottom:1px solid var(--ln);margin-bottom:var(--s4);}
.ad-tabs button{background:none;border:none;padding:0 0 12px;font-size:14px;color:var(--tx2);
  border-bottom:2px solid transparent;margin-bottom:-1px;}
.ad-tabs button[data-on="1"]{color:var(--pt);font-weight:700;border-bottom-color:var(--pt);}
.ad-note{display:flex;gap:9px;background:var(--tint);border-radius:var(--r2);
  padding:13px 15px;font-size:12px;color:var(--tx2);line-height:1.8;margin-bottom:var(--s3);}
.ad-note svg{color:var(--pt);flex-shrink:0;margin-top:2px;}
.ad-note b{color:var(--ink);}
.ad-empty{padding:var(--s6);text-align:center;color:var(--tx3);font-size:13px;line-height:1.9;}
.ad-empty b{display:block;color:var(--tx);font-size:14px;margin-bottom:6px;}
.ad-empty .ad-bt{margin-top:14px;}

/* ── 하단 저장 바 ── */
.ad-save{position:sticky;bottom:0;background:#fff;border-top:1px solid var(--ln);
  padding:var(--s3) var(--s5);display:flex;align-items:center;justify-content:space-between;
  gap:var(--s3);margin:var(--s4) calc(var(--s5) * -1) calc(var(--s5) * -1);z-index:15;}
.ad-save-l{display:flex;align-items:center;gap:9px;font-size:12px;color:var(--tx2);}
.ad-save-l svg{color:var(--warn);flex-shrink:0;}
.ad-save-r{display:flex;gap:var(--s2);}

@media (max-width:1240px){
  .ad-home{grid-template-columns:1fr;}
  .ad-pv{position:static;}
  .ad-pv-body{max-height:none;}
  .ad-cards{grid-template-columns:repeat(2,1fr);}
}
@media (max-width:860px){
  /* 예전에는 여기서 .ad-side를 통째로 숨겼습니다. 메뉴가 사라져
     좁은 화면에서는 다른 메뉴로 갈 방법이 아예 없었습니다.
     아래 900px 블록에서 상단 가로 띠로 바꿉니다. */
  .ad-row,.ad-pol{grid-template-columns:1fr;}
  .ad-lb{padding-top:0;}
}
/* ── 수정 모드 ── */
.ad-live{display:flex;align-items:center;justify-content:space-between;gap:var(--s3);
  background:#fff;border:1px solid var(--ln);border-radius:var(--r2);padding:var(--s3) var(--s4);
  margin-bottom:var(--s3);flex-wrap:wrap;}
.ad-live-l{display:flex;align-items:center;gap:var(--s3);}
.ad-live-l b{display:block;font-size:15px;font-weight:700;letter-spacing:-.4px;margin-bottom:2px;}
.ad-live-l em{font-style:normal;font-size:12px;color:var(--tx3);}
.ad-live-r{display:flex;gap:6px;flex-wrap:wrap;}
.ad-repl{border:1px solid var(--warn);background:#FFFCF5;border-radius:var(--r2);
  padding:var(--s3) var(--s4);margin-top:var(--s3);}
.ad-repl>b{display:flex;align-items:center;gap:7px;font-size:13px;color:var(--warn);
  margin-bottom:8px;}
.ad-repl p{font-size:12px;color:var(--tx2);line-height:1.85;margin:0 0 var(--s3);}
.ad-repl p b{color:var(--tx);}
.ad-check{display:flex;align-items:center;gap:9px;background:none;border:none;padding:8px 0;
  font-size:12px;color:var(--tx2);font-family:inherit;text-align:left;}
.ad-check i{width:17px;height:17px;border:1px solid var(--ln);border-radius:4px;background:#fff;
  display:flex;align-items:center;justify-content:center;color:#fff;flex-shrink:0;font-style:normal;}
.ad-check[data-on="1"] i{background:var(--pt);border-color:var(--pt);}
.ad-repl-a{display:flex;gap:6px;justify-content:flex-end;margin-top:var(--s2);}

/* ── 대시보드 기간 표시 ── */
.ad-dashbar{display:flex;align-items:center;justify-content:space-between;gap:var(--s3);
  margin-bottom:var(--s3);flex-wrap:wrap;}
.ad-dash-t b{display:block;font-size:14px;font-weight:700;color:var(--ink);letter-spacing:-.3px;}
.ad-dash-t span{font-size:12px;color:var(--tx3);}
.ad-card-n{font-size:12px;color:var(--tx2);display:block;margin-bottom:2px;font-weight:500;}
.ad-card-p{font-size:12px;color:var(--tx3);display:block;margin-bottom:10px;}
.ad-card-b{font-size:12px;color:var(--tx3);display:block;margin-top:8px;
  padding-top:8px;border-top:1px solid var(--ln2);}
.ad-th-s{font-style:normal;font-size:12px;color:var(--tx3);font-weight:400;}

/* ── 컬렉션 상태 · 미리보기 ── */
.ad-st[data-s="공개중"]{background:#EAF6EF;color:#1E7A4A;}
.ad-st[data-s="예약"]{background:var(--tint);color:var(--pt);}
.ad-st[data-s="기간 끝남"]{background:#F0F1F2;color:var(--tx3);}
.ad-st[data-s="종료"]{background:#F1F1F3;color:var(--tx2);}
.ad-collpv{border-radius:var(--r2);padding:26px 18px 18px;position:relative;overflow:hidden;}
.ad-collpv em{display:block;font-style:normal;font-size:12px;letter-spacing:1.6px;margin-bottom:6px;}
.ad-collpv b{display:block;font-size:20px;font-weight:700;letter-spacing:-.8px;margin-bottom:5px;}
.ad-collpv span{font-size:12px;}
.ad-collpv[data-tone="night"]{background:linear-gradient(160deg,#16233D,#0A1220);}
.ad-collpv[data-tone="night"] em{color:#F0D89A;}
.ad-collpv[data-tone="night"] b{color:#fff;}
.ad-collpv[data-tone="night"] span{color:#B9C4D8;}
.ad-collpv[data-tone="dawn"]{background:linear-gradient(160deg,#F6EFE6,#E4D8C8);}
.ad-collpv[data-tone="dawn"] em{color:#B07A3E;}
.ad-collpv[data-tone="dawn"] b{color:var(--ink);}
.ad-collpv[data-tone="dawn"] span{color:var(--tx2);}
.ad-collpv[data-tone="plain"]{background:#F2F2F4;}
.ad-collpv:is([data-tone="passion"],[data-tone="advent"],[data-tone="christmas"],[data-tone="green"]) b{color:#fff;}
.ad-collpv:is([data-tone="passion"],[data-tone="advent"],[data-tone="christmas"],[data-tone="green"]) em{color:#E8F7B0;}
.ad-collpv:is([data-tone="passion"],[data-tone="advent"],[data-tone="christmas"],[data-tone="green"]) span{color:rgba(255,255,255,.82);}
.ad-collpv[data-tone="passion"],.ad-mood i[data-tone="passion"]{background:linear-gradient(160deg,#8A1F3D,#3B0A18);}
.ad-collpv[data-tone="advent"],.ad-mood i[data-tone="advent"]{background:linear-gradient(160deg,#6A44A8,#24133F);}
.ad-collpv[data-tone="christmas"],.ad-mood i[data-tone="christmas"]{background:linear-gradient(160deg,#D02B3C,#6E0D19);}
.ad-collpv[data-tone="green"],.ad-mood i[data-tone="green"]{background:linear-gradient(160deg,#2F7A55,#103424);}
.ad-collpv[data-tone="harvest"],.ad-mood i[data-tone="harvest"]{background:linear-gradient(180deg,#F2CF8A,#FFF9EC);}
.ad-collpv[data-tone="harvest"] em{color:#9A5B12;}
.ad-collpv[data-tone="harvest"] b{color:var(--ink);}
.ad-collpv[data-tone="harvest"] span{color:var(--tx2);}
.ad-mood i[data-tone="dawn"]{background:linear-gradient(180deg,#B9DCFF,#FFFFFF);}
.ad-mood i[data-tone="night"]{background:linear-gradient(160deg,#2A47B8,#141F5E);}
.ad-mood i[data-tone="plain"]{background:linear-gradient(160deg,#9E2547,#5E1428);}
.ad-mood{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;}
.ad-mood button{display:flex;flex-direction:column;align-items:flex-start;gap:2px;padding:8px;border:1.5px solid var(--ln);border-radius:var(--r2);background:#fff;cursor:pointer;text-align:left;}
.ad-mood button[data-on="1"]{border-color:var(--pt);box-shadow:0 0 0 2px var(--pt-tint,#EEF0FA);}
.ad-mood i{display:block;width:100%;height:30px;border-radius:5px;margin-bottom:5px;border:1px solid rgba(0,0,0,.06);}
.ad-mood b{font-size:12px;font-weight:700;color:var(--ink);}
.ad-mood span{font-size:12px;color:var(--tx3);line-height:1.4;}
@media (max-width:700px){ .ad-mood{grid-template-columns:repeat(2,minmax(0,1fr));} }
.ad-collpv[data-tone="plain"] em{color:var(--pt);}
.ad-collpv[data-tone="plain"] b{color:var(--ink);}
.ad-collpv[data-tone="plain"] span{color:var(--tx2);}

/* ── 동작 모달 ── */
.ad-veil{position:fixed;top:0;right:0;bottom:0;left:0;background:rgba(0,0,0,.45);z-index:60;display:flex;
  align-items:center;justify-content:center;padding:20px;}
.ad-modal{background:#fff;border-radius:var(--r3);width:100%;max-width:560px;
  max-height:88vh;display:flex;flex-direction:column;overflow:hidden;}
.ad-modal-h{padding:var(--s4);border-bottom:1px solid var(--ln);display:flex;
  align-items:flex-start;justify-content:space-between;gap:var(--s3);}
.ad-modal-h b{display:block;font-size:17px;font-weight:700;letter-spacing:-.4px;margin-bottom:3px;}
.ad-modal-h span{font-size:12px;color:var(--tx3);}
.ad-modal-h button{background:none;border:none;color:var(--tx3);display:flex;padding:4px;
  border-radius:50%;}
.ad-modal-h button:hover{background:var(--bg);color:var(--tx);}
.ad-modal-b{padding:var(--s4);overflow-y:auto;flex:1;}
.ad-modal-f{padding:var(--s3) var(--s4);border-top:1px solid var(--ln);display:flex;
  justify-content:flex-end;gap:var(--s2);}
.ad-mbox{background:var(--tint);border-radius:var(--r2);padding:14px 16px;margin-bottom:var(--s4);}

/* ── 곡집 · 표지 ── */
.ad-cv{display:inline-flex;align-items:center;justify-content:center;width:30px;height:38px;
  border-radius:3px;font-style:normal;font-size:12px;font-weight:700;letter-spacing:-.3px;
  box-shadow:0 1px 3px rgba(0,0,0,.15);}
.ad-tbl tr[data-sel="1"] td{background:var(--tint);}
.ad-tbl tr[data-go="1"]{cursor:pointer;}
.ad-tbl tr[data-go="1"]:hover td{background:#F4F6FC;}
.ad-tbl tr[data-go="1"]:hover .ad-tt{color:var(--pt,#203BA1);text-decoration:underline;text-underline-offset:3px;}
.ad-tbl tr[data-go="1"]:focus-visible{outline:2px solid var(--pt,#203BA1);outline-offset:-2px;}
.ad-blk-h[data-go="1"],.ad-hero-row[data-go="1"]{cursor:pointer;}
.ad-blk-h[data-go="1"]:hover,.ad-hero-row[data-go="1"]:hover{background:#F7F8FC;}
.ad-blk-h[data-go="1"]:hover b,.ad-hero-row[data-go="1"]:hover b{color:var(--pt,#203BA1);}
.ad-bked{margin-top:var(--s4);}
.ad-cvpick{display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:8px;}
.ad-cvpick button{display:flex;flex-direction:column;align-items:center;gap:6px;background:#fff;
  border:1px solid var(--ln);border-radius:var(--r2);padding:10px 6px;font-size:12px;color:var(--tx2);}
.ad-cvpick button:hover{border-color:var(--pt);}
.ad-cvpick button[data-on="1"]{border-color:var(--pt);box-shadow:0 0 0 2px var(--tint);color:var(--pt);font-weight:600;}
.ad-cvpick i{display:flex;align-items:center;justify-content:center;width:42px;height:54px;border-radius:3px;
  font-style:normal;font-size:12px;font-weight:700;box-shadow:0 2px 6px rgba(0,0,0,.14);}
.ad-clef{display:flex;align-items:flex-start;gap:14px;padding-top:2px;}
.ad-clef-pv{flex:none;display:grid;place-items:center;width:52px;height:52px;border-radius:12px;color:rgba(255,255,255,.92);font-style:normal;font-size:34px;line-height:1;
  font-family:'Noto Music','Apple Symbols','Segoe UI Symbol',serif;box-shadow:inset 0 0 0 1px rgba(0,0,0,.06);}
.ad-clef-n{margin:8px 0 0;font-size:12px;color:var(--tx2);line-height:1.7;}
.ad-cvline{display:flex;align-items:center;gap:12px;padding-top:4px;font-size:12px;color:var(--tx2);line-height:1.7;}
.ad-cvline i{flex-shrink:0;display:flex;align-items:center;justify-content:center;width:34px;height:44px;
  border-radius:3px;font-style:normal;font-size:12px;font-weight:700;box-shadow:0 1px 4px rgba(0,0,0,.14);}
.ad-pick[data-off="1"]{background:var(--bg);}
.ad-pick[data-off="1"] b{color:var(--tx3);}

/* ── 분류 관리 ── */
.ad-cattabs{display:flex;flex-direction:row;gap:6px;margin-bottom:var(--s3);}
.ad-cattabs button{width:auto;}
.ad-codes{display:grid;grid-template-columns:1fr 1fr;gap:var(--s3);}
.ad-codes .ad-panel{margin:0;}
@media (max-width:1240px){ .ad-codes{grid-template-columns:1fr;} }

/* ── 홈 편성 > 이번 절기 준비 · 작년 순위 ── */
.ad-sep{height:1px;background:var(--ln);margin:14px 0;}
.ad-unit{display:flex;align-items:center;gap:6px;font-size:12px;color:var(--tx2);}
.ad-unit span{min-width:44px;}
.ad-unit .ad-in-sm{width:64px;text-align:right;}
.ad-unit em{font-style:normal;color:var(--tx3);white-space:nowrap;}
.ad-bestrow{display:block;font-size:12px;line-height:1.9;}
.ad-bestrow b{display:inline;color:var(--tx);font-size:12px;margin:0 4px 0 0;}
.ad-bestrow[data-show="0"]{color:var(--tx3);}
.ad-bestrow em{font-style:normal;color:var(--warn);}

/* ── 홈 편성 > 검색어 ── */
.ad-srchset{margin-top:var(--s4);}
.ad-srchset-b{display:grid;grid-template-columns:1.25fr 1fr;gap:0;}
.ad-srchset-col{padding:var(--s4);}
.ad-srchset-col + .ad-srchset-col{border-left:1px solid var(--ln);}
.ad-srchset-h{display:flex;align-items:center;gap:8px;margin-bottom:8px;}
.ad-srchset-h b{font-size:14px;}
/* 수동/자동을 색으로도 구분 — 같은 패널 안에서 성격이 다르다는 걸 먼저 보이게 */
.ad-tagm,.ad-taga{font-size:12px;font-weight:700;padding:2px 8px;border-radius:var(--pill);}
.ad-tagm{background:var(--tint);color:var(--pt);}
.ad-taga{background:#E9F4EE;color:var(--ok);}
.ad-sug{display:flex;flex-direction:column;gap:6px;margin:10px 0;}
.ad-sug-r{display:flex;align-items:center;gap:8px;border:1px solid var(--ln);border-radius:var(--r1);
  padding:6px 8px;background:#fff;}
.ad-sug-r[data-live="0"]{background:var(--bg);}
.ad-sug-r[data-live="0"] b{color:var(--tx3);}
.ad-sug-r b{flex:1;min-width:0;font-size:13px;font-weight:600;white-space:nowrap;
  overflow:hidden;text-overflow:ellipsis;}
.ad-sug-r em{font-style:normal;font-size:12px;color:var(--tx3);width:44px;text-align:center;flex-shrink:0;}
.ad-sug-r[data-live="1"] em{color:var(--ok);font-weight:600;}
.ad-sug-o{display:flex;flex-direction:column;flex-shrink:0;}
.ad-sug-o button{background:none;border:none;color:var(--tx3);padding:1px 4px;display:flex;border-radius:3px;}
.ad-sug-o button:hover{color:var(--pt);background:var(--tint);}
.ad-sug-sep{color:var(--tx3);font-size:12px;}
.ad-in-sm{width:128px;padding:6px 8px;font-size:12px;flex-shrink:0;}
.ad-sug-x{background:none;border:none;color:var(--tx3);display:flex;padding:7px;border-radius:50%;flex-shrink:0;}
.ad-sug-x:hover{color:var(--rd);background:var(--red-tint);}
.ad-sug-add{display:flex;gap:8px;margin-top:8px;}
.ad-sug-add .ad-in{flex:1;}
.ad-sug-add .ad-bt{flex-shrink:0;white-space:nowrap;}
.ad-ban{display:flex;flex-wrap:wrap;gap:6px;}
.ad-ban span{display:inline-flex;align-items:center;gap:4px;background:var(--bg);border:1px solid var(--ln);
  border-radius:var(--pill);padding:3px 4px 3px 11px;font-size:12px;}
.ad-ban button{background:none;border:none;color:var(--tx3);display:flex;padding:5px;border-radius:50%;}
.ad-ban button:hover{color:var(--rd);background:var(--red-tint);}
@media (max-width:1240px){
  .ad-srchset-b{grid-template-columns:1fr;}
  .ad-srchset-col + .ad-srchset-col{border-left:0;border-top:1px solid var(--ln);}
}
@media (max-width:640px){
  .ad-sug-r{flex-wrap:wrap;}
  .ad-sug-r b{flex-basis:calc(100% - 80px);}
  .ad-in-sm{width:calc(50% - 20px);}
}
.ad-mbox b{display:block;font-size:13px;color:var(--pt);margin-bottom:6px;}
.ad-mbox p{font-size:13px;color:var(--tx2);line-height:1.85;margin:0;}
.ad-mbox p b{display:inline;color:var(--tx);}
.ad-mbox[data-k="warn"]{background:var(--red-tint);}
.ad-mbox[data-k="warn"] b{color:var(--rd);}
.ad-mspec{margin:0 0 var(--s4);border:1px solid var(--ln);border-radius:var(--r2);overflow:hidden;}
.ad-mspec div{display:flex;justify-content:space-between;gap:var(--s3);padding:11px 16px;
  border-bottom:1px solid var(--ln2);font-size:13px;}
.ad-mspec div:last-child{border-bottom:0;}
.ad-mspec dt{color:var(--tx3);margin:0;}
.ad-mspec dd{color:var(--tx);margin:0;font-weight:500;}
.ad-mspec dd b{font-size:15px;font-weight:700;}
.ad-mnote{font-size:12px;color:var(--tx3);line-height:1.8;margin:var(--s3) 0 0;
  padding-top:var(--s3);border-top:1px solid var(--ln2);}
.ad-mnote b{color:var(--tx);}
.ad-done{display:flex;align-items:center;gap:10px;background:#EAF6EF;color:#1E7A4A;
  border-radius:var(--r2);padding:13px 16px;margin-bottom:var(--s3);font-size:13px;font-weight:500;}
.ad-done span{flex:1;}
.ad-done button{background:none;border:none;color:#1E7A4A;display:flex;padding:3px;}

/* ── 다운로드 이력 ── */
.ad-ratio{font-size:12px;padding:4px 11px;border-radius:var(--pill);display:inline-block;}
.ad-ratio[data-k="ok"]{background:var(--bg);color:var(--tx2);}
.ad-ratio[data-k="watch"]{background:#FDF4E7;color:var(--warn);font-weight:600;}
.ad-ratio[data-k="high"]{background:var(--red-tint);color:var(--rd);font-weight:700;}
.ad-st[data-s="정상"]{background:var(--bg);color:var(--tx2);}
.ad-st[data-s="관찰"]{background:#FDF4E7;color:var(--warn);}
.ad-st[data-s="주의"]{background:var(--red-tint);color:var(--rd);}
.ad-st[data-s="진행중"]{background:var(--tint);color:var(--pt);}
.ad-st[data-s="지급완료"]{background:#EAF6EF;color:#1E7A4A;}
.ad-st[data-s="연동 해제"]{background:#F1F1F3;color:var(--tx2);}
.ad-st[data-s="쇼핑몰 탈퇴"]{background:var(--red-tint);color:var(--rd);}
.ad-mem-q{max-width:240px;}
.ad-st{white-space:nowrap;}
.ad-mem-f{padding:var(--s3) var(--s4);border-bottom:1px solid var(--ln);}
.ad-mem-h{font-size:13px;font-weight:600;color:var(--tx);margin:var(--s4) 0 var(--s2);}
.ad-mem-agree td{font-size:13px;}

/* ── 설정 ── */
.ad-wmpv{border:1px solid var(--ln);border-radius:var(--r2);background:#fff;padding:14px 18px;
  font-size:12px;color:#6B6B6B;line-height:1.8;text-align:center;}
.ad-auto.ad-auto-url{display:block;width:100%;box-sizing:border-box;padding:9px 12px;margin-bottom:6px;
  border-radius:var(--r1);background:var(--paper);word-break:break-all;text-align:left;}
.ad-auto-url code{font-size:12px;color:var(--pt);}
/* 공유 미리보기 카드 */
.ad-og-k{font-size:12px;font-weight:600;color:var(--tx2);margin-bottom:8px;}
.ad-og-card{border:1px solid var(--ln);border-radius:10px;overflow:hidden;background:#fff;box-shadow:var(--sh1);}
.ad-og-img{height:150px;background:#F4F2EC;position:relative;display:flex;align-items:center;justify-content:center;
  background-image:repeating-linear-gradient(180deg,transparent 0 13px,#D9D6CC 13px 14px);background-size:72% 100%;
  background-repeat:no-repeat;background-position:center 12px;}
.ad-og-img i{position:absolute;right:8px;bottom:8px;font-style:normal;font-size:12px;font-weight:700;color:#fff;
  background:rgba(0,0,0,.55);padding:2px 7px;border-radius:4px;}
.ad-og-img[data-k="곡집 표지"]{background:#203BA1;}
.ad-og-img[data-k="곡집 표지"] b{color:#C7F04A;font-size:22px;font-weight:800;}
.ad-og-img[data-k="기본 이미지"]{background:var(--pt);}
.ad-og-img[data-k="기본 이미지"] b{color:#fff;font-size:15px;font-weight:700;}
.ad-og-tx{padding:10px 12px 11px;}
.ad-og-tx b{display:block;font-size:13.5px;font-weight:700;color:#111;}
.ad-og-tx span{display:block;font-size:12px;color:#555;margin-top:2px;line-height:1.5;}
.ad-og-tx em{display:block;font-style:normal;font-size:12px;color:#999;margin-top:4px;}
.ad-pfx{font-size:12.5px;color:var(--tx3);white-space:nowrap;font-family:ui-monospace,Menlo,monospace;}
.ad-srch-x{border:none;background:none;color:var(--tx3);padding:2px;display:flex;cursor:pointer;}
.ad-srch-x:hover{color:var(--tx);}
.ad-wmpv[data-pos="상단 왼쪽"]{text-align:left;}
.ad-wmpv[data-pos="상단 오른쪽"]{text-align:right;}
/* 상위 설정이 꺼져 있으면 아래 항목을 흐리게 잠급니다 */
.ad-row[data-off="1"]{opacity:.5;}
.ad-row[data-off="1"] .ad-seg button{cursor:not-allowed;}
.ad-link{display:flex;align-items:center;gap:var(--s3);padding:14px 0;
  border-bottom:1px solid var(--ln2);}
.ad-link:last-child{border-bottom:0;}
.ad-link b{display:block;font-size:14px;font-weight:600;margin-bottom:2px;}
.ad-link em{font-style:normal;font-size:12px;color:var(--tx3);}
.ad-link>div{flex:1;}

/* ── 관리자 로그인 ── */
/* 가운데 정렬에 justify-content:center를 쓰면 내용이 화면보다 길 때
   위아래가 잘리고 스크롤도 되지 않습니다. margin:auto로 가운데를 맞춥니다. */
.al :focus-visible{outline:2px solid var(--pt,#203BA1);outline-offset:2px;border-radius:2px;}
.al{min-height:100vh;min-height:100dvh;background:#EEEFF2;display:flex;flex-direction:column;
  align-items:center;justify-content:flex-start;padding:40px 20px;overflow-y:auto;
  font-family:'Pretendard Variable',Pretendard,'Malgun Gothic',-apple-system,sans-serif;
  color:var(--tx);letter-spacing:-.2px;line-height:1.6;}
.al *{box-sizing:border-box;}
.al button{font-family:inherit;cursor:pointer;}.ad-st[data-s="쓰는 중"]{background:#EAF6EF;color:#1E7A4A;}
.ad-st[data-s="초대함"]{background:#FFF1DC;color:#A15C00;}
.ad-st[data-s="사용 중지"]{background:#F1F1F3;color:var(--tx2);}
.ad-inv{margin:0 20px 16px;padding:18px;border:1px solid var(--ln);border-radius:14px;background:var(--tint);}
.ad-inv-f{display:grid;grid-template-columns:1fr 1.4fr;gap:12px;margin-bottom:12px;}
.ad-inv-f label span{display:block;font-size:12px;font-weight:600;color:var(--tx2);margin-bottom:5px;}
.ad-inv-r{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;}
.ad-inv-r button{display:flex;flex-direction:column;gap:3px;text-align:left;padding:11px 13px;border:1px solid var(--ln);border-radius:10px;background:#fff;cursor:pointer;}
.ad-inv-r button b{font-size:13px;}
.ad-inv-r button em{font-style:normal;font-size:12px;color:var(--tx3);line-height:1.45;}
.ad-inv-r button[data-on="1"]{border-color:var(--pt);box-shadow:inset 0 0 0 1px var(--pt);}
.ad-inv-r button[data-on="1"] b{color:var(--pt);}
.ad-inv-e{margin:10px 0 0;font-size:12.5px;color:var(--rd);}
.ad-inv-b{display:flex;align-items:center;gap:8px;margin-top:14px;}
.ad-inv-b p{flex:1;margin:0;font-size:12.5px;color:var(--tx2);line-height:1.6;}
.ad-me-tag{display:inline-block;width:auto;vertical-align:1px;line-height:16px;margin-left:6px;font-style:normal;font-size:12px;font-weight:700;color:var(--pt);background:#fff;border:1px solid var(--pt);border-radius:99px;padding:0 6px;}
.ad-st-inv{display:flex;flex-direction:column;align-items:flex-start;gap:3px;}
.ad-st-inv em{font-style:normal;font-size:12px;color:var(--tx3);}
.ad-staff-acts{white-space:nowrap;}
.ad-staff-acts .ad-bt + .ad-bt{margin-left:4px;}
.ad-staff-acts .ad-hint{white-space:normal;font-size:12px;}
tr[data-st="disabled"] td{color:var(--tx3);}
.al-rules{list-style:none;display:flex;flex-wrap:wrap;gap:6px 14px;margin:-8px 0 18px;padding:0;font-size:12px;color:var(--tx3);}
.al-rules li{display:flex;align-items:center;gap:4px;}
.al-rules li svg{opacity:.35;}
.al-rules li[data-ok="1"]{color:#1E7A4A;font-weight:600;}
.al-rules li[data-ok="1"] svg{opacity:1;}
.al-box{background:#fff;border-radius:22px;padding:36px 34px 30px;width:100%;
  max-width:420px;box-shadow:0 4px 30px rgba(0,0,0,.08);margin:auto;flex-shrink:0;}

.al-brand{display:flex;align-items:center;gap:12px;padding-bottom:24px;
  border-bottom:1px solid var(--ln2);margin-bottom:24px;}
.al-brand b{display:block;font-size:15px;font-weight:700;letter-spacing:-.4px;}
.al-brand span{font-size:12px;color:var(--tx3);letter-spacing:1px;}


.al h1{font-size:24px;font-weight:700;letter-spacing:-.9px;margin:0 0 8px;}
.al-sub{font-size:13px;color:var(--tx2);line-height:1.8;margin:0 0 24px;}
.al-sub b{color:var(--tx);font-weight:600;}

.al-lb{display:flex;align-items:baseline;justify-content:space-between;gap:8px;
  font-size:13px;color:var(--tx2);margin-bottom:8px;font-weight:600;}

.al-in{width:100%;height:50px;border:1px solid #D6D7DD;border-radius:10px;
  padding:0 15px;font-size:15px;font-family:inherit;color:var(--tx);background:#FAFAFB;
  margin-bottom:18px;transition:border-color .16s,background .16s,box-shadow .16s;}
.al-in:hover{border-color:#B8B9C2;}
.al-in:focus{outline:none;border-color:var(--pt);background:#fff;
  box-shadow:0 0 0 3px rgba(20,40,160,.12);}
.al-in::placeholder{color:#A9AAB4;}
.al-pw{position:relative;margin-bottom:18px;}
.al-pw .al-in{margin-bottom:0;padding-right:48px;}
.al-pw button{position:absolute;right:8px;top:50%;transform:translateY(-50%);background:none;
  border:none;padding:7px;color:var(--tx3);display:flex;border-radius:50%;}
.al-pw button:hover{color:var(--tx);background:#EFEFF2;}

.al-err{display:flex;align-items:flex-start;gap:7px;font-size:13px;color:var(--rd);
  background:var(--red-tint);border-radius:9px;padding:11px 13px;margin:-4px 0 18px;line-height:1.65;}
.al-err svg{flex-shrink:0;margin-top:2px;}

/* 로그인 유지 — 누를 수 있는 영역임이 보이도록 면으로 감쌉니다 */
.al-keep{display:flex;align-items:center;gap:11px;background:#F7F8FA;
  border:1px solid #E4E6EC;border-radius:10px;padding:13px 15px;margin-bottom:20px;
  font-size:13px;color:var(--tx);text-align:left;width:100%;flex-wrap:wrap;
  transition:background .16s,border-color .16s;}
.al-keep:hover{background:#F1F3F7;border-color:#CFD2DC;}
.al-keep i{width:22px;height:22px;border:2px solid var(--ln-i);border-radius:6px;background:#fff;
  display:flex;align-items:center;justify-content:center;color:#fff;flex-shrink:0;
  font-style:normal;transition:background .14s,border-color .14s;}
.al-keep i svg{display:block;stroke:#fff;stroke-width:3.5;}
.al-keep:hover i{border-color:var(--pt);}
.al-keep[data-on="1"]{background:var(--tint);border-color:var(--pt);}
.al-keep[data-on="1"] i{background:var(--pt);border-color:var(--pt);}
.al-keep[data-on="1"] > span{color:var(--pt);font-weight:600;}
.al-keep > span{flex:1;min-width:0;}
.al-keep em{font-style:normal;font-size:12px;color:var(--tx3);width:100%;padding-left:32px;
  margin-top:5px;line-height:1.6;}

.al-go{width:100%;height:52px;background:var(--pt);color:#fff;border:none;border-radius:26px;
  font-size:15px;font-weight:600;font-family:inherit;transition:background .16s;}
.al-go:hover:not(:disabled){background:var(--pt2);}
.al-go:disabled{background:#CBCCD3;cursor:default;}



.al-test{border:1px dashed #C7CBE0;border-radius:12px;padding:14px 15px;margin-top:12px;
  font-size:12px;color:var(--tx2);line-height:1.85;text-align:center;}
.al-test b{display:block;color:var(--pt);font-size:12px;font-weight:700;margin-bottom:5px;}
.al-test button{border:1px solid var(--pt);background:#fff;color:var(--pt);font-size:12px;
  padding:8px 18px;border-radius:20px;margin:11px auto 0;display:block;}
.al-test button:hover{background:var(--pt);color:#fff;}

.al-foot{font-size:12px;color:var(--tx3);text-align:center;line-height:1.9;
  margin:20px 0 0;flex-shrink:0;}

@media (max-width:420px){
  .al{padding:28px 14px;}
  .al-box{padding:30px 22px 26px;}
}

/* ── 알림 패널 ── */
.ad-alveil{position:fixed;top:0;right:0;bottom:0;left:0;background:rgba(0,0,0,.3);z-index:50;}
.ad-al{position:fixed;top:0;right:0;bottom:0;width:100%;max-width:420px;background:#fff;
  z-index:51;display:flex;flex-direction:column;box-shadow:-8px 0 34px rgba(0,0,0,.14);
  animation:ad-slide .22s cubic-bezier(.2,.7,.2,1) both;}
@keyframes ad-slide{from{transform:translateX(24px);opacity:0;}to{transform:none;opacity:1;}}
.ad-al-h{padding:var(--s4);border-bottom:1px solid var(--ln);display:flex;
  align-items:center;justify-content:space-between;}
.ad-al-h b{font-size:17px;font-weight:700;letter-spacing:-.4px;}
.ad-al-h button{background:none;border:none;color:var(--tx3);display:flex;padding:5px;border-radius:50%;}
.ad-al-h button:hover{background:var(--bg);color:var(--tx);}
.ad-al-b{flex:1;overflow-y:auto;}
.ad-al-g{padding:14px var(--s4) 8px;font-size:12px;font-weight:700;display:flex;
  align-items:center;gap:7px;}
.ad-al-g span{font-weight:500;color:var(--tx3);}
.ad-al-g[data-g="긴급"]{color:var(--rd);}
.ad-al-g[data-g="처리 필요"]{color:var(--warn);}
.ad-al-g[data-g="안내"]{color:var(--tx2);}
.ad-al-i{width:100%;display:flex;align-items:flex-start;gap:11px;padding:13px var(--s4);
  background:none;border:none;border-bottom:1px solid var(--ln2);text-align:left;
  font-family:inherit;transition:background .14s;}
.ad-al-i:hover{background:var(--bg);}
.ad-al-i > svg{color:var(--tx3);flex-shrink:0;margin-top:4px;}
.ad-al-d{width:7px;height:7px;border-radius:50%;flex-shrink:0;margin-top:6px;}
.ad-al-d[data-g="긴급"]{background:var(--rd);}
.ad-al-d[data-g="처리 필요"]{background:var(--warn);}
.ad-al-d[data-g="안내"]{background:#C6C6C6;}
.ad-al-x{flex:1;min-width:0;}
.ad-al-x b{display:block;font-size:14px;font-weight:600;color:var(--tx);line-height:1.5;
  margin-bottom:4px;}
.ad-al-x em{display:block;font-style:normal;font-size:12px;color:var(--tx2);line-height:1.7;
  margin-bottom:5px;}
.ad-al-x i{font-style:normal;font-size:12px;color:var(--tx3);}
.ad-al-f{padding:var(--s3) var(--s4);border-top:1px solid var(--ln);display:flex;
  align-items:center;justify-content:space-between;gap:var(--s3);font-size:12px;color:var(--tx3);}
.ad-al-f b{color:var(--tx2);}
.ad-al-f button{background:none;border:1px solid var(--ln);border-radius:var(--pill);
  padding:7px 15px;font-size:12px;color:var(--tx2);flex-shrink:0;}
.ad-al-f button:hover{border-color:var(--pt);color:var(--pt);}
.ad-ico em{position:absolute;top:-4px;right:-4px;min-width:17px;height:17px;padding:0 5px;
  border-radius:var(--pill);background:var(--rd);color:#fff;font-size:12px;font-weight:700;
  font-style:normal;display:flex;align-items:center;justify-content:center;}

/* ── 메인 배너 관리 ── */
.ad-hero-row{display:flex;align-items:center;gap:var(--s3);padding:13px 0;
  border-bottom:1px solid var(--ln2);}
.ad-hero-row:last-child{border-bottom:0;}
.ad-hero-row[data-off="1"]{opacity:.45;}
.ad-hero-n{font-family:var(--mono);font-size:15px;font-weight:700;color:var(--tx3);
  width:26px;flex-shrink:0;}
.ad-hero-th{width:92px;height:52px;border-radius:var(--r1);flex-shrink:0;overflow:hidden;
  display:flex;align-items:center;justify-content:center;}
.ad-hero-th[data-tone="blue"]{background:linear-gradient(150deg,#2A47B8,#141F5E);}
.ad-hero-th[data-tone="wine"]{background:linear-gradient(150deg,#9E2547,#5E1428);}
.ad-hero-th[data-tone="teal"]{background:linear-gradient(150deg,#26616A,#12333A);}
.ad-hero-th em{font-style:normal;font-family:var(--mono);font-size:12px;color:var(--lime);
  letter-spacing:.6px;}
.ad-hero-th img{width:100%;height:100%;object-fit:cover;}
.ad-hero-tx{flex:1;min-width:0;}
.ad-hero-tx b{display:block;font-size:14px;font-weight:700;margin-bottom:3px;
  overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.ad-hero-tx em{display:block;font-style:normal;font-family:var(--mono);font-size:12px;
  color:var(--pt);margin-bottom:3px;}
.ad-hero-tx span{font-size:12px;color:var(--tx3);}
.ad-hero-a{display:flex;align-items:center;gap:5px;flex-shrink:0;}
.ad-pick-n{font-family:var(--mono);font-size:12px;color:var(--tx3);flex-shrink:0;}
.ad-pick .ad-payic{display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:6px;flex:none;}
.ad-pick .ad-payic svg{color:inherit;cursor:default;}

.ad-tones{display:flex;gap:8px;flex-wrap:wrap;}
.ad-tones button{border:1px solid var(--ln);background:#fff;border-radius:var(--r1);
  padding:7px 12px 7px 8px;display:flex;align-items:center;gap:8px;font-size:12px;
  color:var(--tx2);}
.ad-tones button i{width:22px;height:22px;border-radius:4px;flex-shrink:0;}
.ad-tones button[data-tone="blue"] i{background:linear-gradient(150deg,#2A47B8,#141F5E);}
.ad-tones button[data-tone="wine"] i{background:linear-gradient(150deg,#9E2547,#5E1428);}
.ad-tones button[data-tone="teal"] i{background:linear-gradient(150deg,#26616A,#12333A);}
.ad-tones button[data-on="1"]{border-color:var(--pt);color:var(--pt);font-weight:600;
  box-shadow:0 0 0 2px var(--tint);}

/* 메인 배너 관리 — 5장 · 형식 · 규격 검사 (2026.11) */
.ad-hero-th[data-tone="lent"],.ad-tones button[data-tone="lent"] i,.ad-heropv[data-tone="lent"]{background:linear-gradient(150deg,#A82B4C,#4E0F22);}
.ad-hero-th[data-tone="advent"],.ad-tones button[data-tone="advent"] i,.ad-heropv[data-tone="advent"]{background:linear-gradient(150deg,#6A44A8,#28164A);}
.ad-hero-th[data-tone="xmas"],.ad-tones button[data-tone="xmas"] i,.ad-heropv[data-tone="xmas"]{background:linear-gradient(150deg,#D02B3C,#7A0F1C);}
.ad-hero-th[data-tone="green"],.ad-tones button[data-tone="green"] i,.ad-heropv[data-tone="green"]{background:linear-gradient(150deg,#2F7A55,#123A28);}
.ad-hero-th[data-tone="gold"],.ad-tones button[data-tone="gold"] i,.ad-heropv[data-tone="gold"]{background:linear-gradient(150deg,#B9832F,#5A370B);}
.ad-hero-th[data-tone="sky"],.ad-tones button[data-tone="sky"] i,.ad-heropv[data-tone="sky"]{background:linear-gradient(160deg,#A9D3FF,#EAF5FF);}
.ad-hero-th[data-tone="sky"] em{color:#1F6FB2;}
.ad-heropv[data-tone="sky"] em{color:#1F6FB2;}
.ad-heropv[data-tone="sky"] b{color:#12292D;}
.ad-heropv[data-tone="sky"]>span{color:#33465A;}
.ad-heropv[data-tone="sky"] i{background:#1F6FB2;color:#fff;}
.ad-heropv[data-tone="sky"] .ad-heropv-dots u{background:rgba(11,16,48,.2);}
.ad-heropv[data-tone="sky"] .ad-heropv-dots u[data-on="1"]{background:#1F6FB2;}
.ad-hst{display:inline-block;font-family:inherit;font-size:12px;font-weight:600;padding:2px 8px;border-radius:999px;margin-right:4px;}
.ad-hst[data-s="live"]{background:#EAF6EF;color:#1E7A4A;}
.ad-hst[data-s="wait"]{background:var(--tint);color:var(--pt);}
.ad-hst[data-s="end"],.ad-hst[data-s="off"]{background:#F1F1F3;color:var(--tx2);}
.ad-hero-tx em{font-family:inherit;}
.ad-hdel{display:inline-flex;gap:4px;}
.ad-hmax{margin:0;padding:10px 20px;background:#FDF4E7;color:#8A5A12;}
.ad-hspec th,.ad-hspec td{font-size:12px;line-height:1.6;vertical-align:top;}
.ad-hspec td.mono{font-family:var(--mono);white-space:nowrap;}
.ad-hkind{display:grid;grid-template-columns:1fr 1fr;gap:8px;}
.ad-hkind button{text-align:left;border:1px solid var(--ln);background:#fff;border-radius:var(--r2);padding:12px 14px;}
.ad-hkind button b{display:flex;align-items:center;gap:6px;font-size:14px;margin-bottom:4px;}
.ad-hkind button b em{font-style:normal;font-size:11px;font-weight:700;padding:2px 6px;border-radius:999px;background:var(--lime);color:#12292D;}
.ad-hkind button span{font-size:12px;color:var(--tx3);line-height:1.5;}
.ad-hkind button[data-on="1"]{border-color:var(--pt);box-shadow:0 0 0 2px var(--tint);}
.ad-hdrop b{font-family:inherit;}
.ad-hdrop-a{display:flex;flex-direction:column;align-items:center;gap:6px;margin-top:var(--s3);}
.ad-hdrop-a .ad-bt{margin-top:0;}
.ad-link{background:none;border:none;padding:0;font-size:12px;color:var(--tx3);text-decoration:underline;cursor:pointer;}
.ad-hfile[data-ok="0"] .ad-file{border-color:#E3A1AE;background:#FFF7F8;}
.ad-hchk{list-style:none;margin:8px 0 0;padding:0;display:flex;flex-direction:column;gap:4px;}
.ad-hchk li{display:flex;align-items:flex-start;gap:6px;font-size:12px;line-height:1.5;}
.ad-hchk li svg{flex-shrink:0;margin-top:2px;}
.ad-hchk li[data-ok="1"]{color:#1E7A4A;}
.ad-hchk li[data-ok="0"]{color:#B4233F;}
.ad-hint[data-bad="1"]{color:#B4233F;}
.ad-hguide{display:flex;gap:12px;align-items:center;margin-top:10px;padding:10px 12px;background:#FAFAFB;border-radius:var(--r2);}
.ad-hguide p{margin:0;font-size:12px;line-height:1.65;color:var(--tx2);}
.ad-hsafe{display:block;width:180px;flex-shrink:0;border-radius:4px;}
.ad-hsafe.is-sq{width:84px;}
.ad-hsafe.is-art{width:110px;}
.ad-heropv.is-full{padding:0;background:#EEF0F6;}
.ad-heropv.is-full .ad-hsafe{width:100%;border-radius:0;}
.ad-heropv-full{display:flex;align-items:center;justify-content:center;width:100%;aspect-ratio:2880/800;height:auto;min-height:80px;background:repeating-linear-gradient(45deg,#DDE3F3 0 8px,#E8ECF8 8px 16px);
  font-family:var(--mono);font-size:12px;color:var(--pt);}
.ad-hspec-mini{margin-top:10px;padding:12px 14px;border:1px solid var(--ln);border-radius:var(--r2);background:#fff;display:flex;flex-direction:column;gap:4px;font-size:12px;color:var(--tx2);}
.ad-hspec-mini b{font-size:12px;color:var(--tx);}
.ad-hspec-mini em{font-style:normal;font-family:var(--mono);color:var(--pt);margin-left:4px;}
.ad-herr{color:#B4233F;font-weight:600;}
@media (max-width:900px){
  .ad-hkind{grid-template-columns:1fr;}
  .ad-hguide{flex-direction:column;align-items:flex-start;}
  .ad-hero-row{flex-wrap:wrap;}
  .ad-hero-a{flex-wrap:wrap;}
}

/* 휴대폰 Safari는 16px보다 작은 입력칸을 누르면 화면을 확대합니다 — 좁은 화면에서는 16px로 */
@media (max-width:900px){
  .ad input:not([type="checkbox"]):not([type="radio"]),.ad select,.ad textarea,
  .al input:not([type="checkbox"]):not([type="radio"]){font-size:16px !important;}
}
/* 좁은 화면 넘침 정리(2026.11 모바일 전 화면 점검) */
.ad-row > *,.ad-cards > *,.ad-2 > *{min-width:0;}
.ad-file{min-width:0;} .ad-file > div:not(.ad-file-a){min-width:0;}
.ad-file b{overflow-wrap:anywhere;}
@media (max-width:600px){
  .ad-row{grid-template-columns:1fr;gap:6px;}
  .ad-2{grid-template-columns:1fr;}
  .ad-file{flex-wrap:wrap;}
  .ad-file-a{margin-left:0;}
  .ad-cards{grid-template-columns:1fr 1fr;}
  .ad-ph{flex-wrap:wrap;gap:10px;}
  .ad-ph > div:last-child{flex-wrap:wrap;}
  .ad-hero-th{width:72px;height:42px;}
}
@media (max-width:380px){ .ad-cards{grid-template-columns:1fr;} }
@media (max-width:900px){
  .ad-pol{grid-template-columns:1fr !important;}
  .ad-pol > *{min-width:0;}
  .ad-poltabs:not(.ad-cattabs){flex-direction:row;overflow-x:auto;-webkit-overflow-scrolling:touch;padding-bottom:4px;}
  .ad-poltabs button{white-space:nowrap;flex-shrink:0;}
  .ad-cattabs{overflow-x:auto;}
}
/* 눌러서 바뀌는 것이 눈에 보이게(2026.11) */
.ad-toast{position:fixed;left:50%;bottom:84px;transform:translateX(-50%);z-index:300;display:flex;align-items:center;gap:8px;
  background:#12292D;color:#fff;font-size:13px;font-weight:600;padding:12px 18px;border-radius:999px;box-shadow:0 12px 30px rgba(0,0,0,.25);
  max-width:calc(100vw - 32px);animation:ad-toast .25s ease both;}
.ad-toast svg{color:var(--lime);flex-shrink:0;}
.ad-toast-bt{margin-left:6px;background:none;border:1px solid rgba(255,255,255,.45);color:#fff;border-radius:999px;padding:5px 12px;font:inherit;font-size:12px;cursor:pointer;white-space:nowrap;}
.ad-toast-bt:hover{background:rgba(255,255,255,.14);}
@keyframes ad-toast{from{opacity:0;transform:translate(-50%,8px);}to{opacity:1;transform:translate(-50%,0);}}
.ad-set{display:inline-flex;align-items:center;gap:5px;height:32px;padding:0 12px;border-radius:999px;border:1px solid var(--ln);background:#fff;
  font-size:12px;font-weight:700;color:var(--pt);white-space:nowrap;cursor:pointer;}
.ad-set:hover{border-color:var(--pt);background:var(--tint);}
.ad-set[data-on="1"]{background:var(--pt);border-color:var(--pt);color:#fff;}
.ad-auto{display:inline-flex;align-items:center;height:32px;padding:0 12px;border-radius:999px;background:#F1F1F3;color:var(--tx3);font-size:12px;font-weight:600;}
.ad-grip{display:inline-flex;align-items:center;color:var(--tx3);cursor:grab;padding:4px 2px;border-radius:4px;touch-action:none;}
.ad-grip:hover{color:var(--pt);background:var(--tint);}
.ad-grip:active{cursor:grabbing;}
[data-dragover="1"]{outline:2px dashed var(--pt);outline-offset:2px;}
button.ad-pick{width:100%;text-align:left;font:inherit;cursor:pointer;}
.ad-pick-go em{margin-left:auto;display:inline-flex;align-items:center;gap:4px;font-style:normal;font-size:12px;font-weight:700;color:var(--pt);}
.ad-pick-go:hover{border-color:var(--pt);background:var(--tint);}
.ad-fixtx{display:flex;align-items:center;height:40px;padding:0 4px;font-size:14px;font-weight:700;color:var(--tx);}
.ad-addpick{display:flex;gap:6px;margin-top:8px;}
.ad-addpick select{flex:1;min-width:0;}
.ad-hist{list-style:none;margin:0 0 10px;padding:10px 14px;background:#FAFAFB;border-radius:var(--r2);font-size:12px;color:var(--tx2);line-height:1.8;}
.ad-hist b{font-family:var(--mono);font-weight:600;margin-right:6px;}
.ad-pvbox{margin-top:10px;max-width:260px;border:1px solid var(--ln);border-radius:var(--r2);overflow:hidden;background:#fff;}
.ad-pvbox span{display:block;padding:6px 10px;font-size:12px;color:var(--tx3);border-top:1px solid var(--ln2);}
.ad-bt[data-on="1"]{border-color:var(--pt);color:var(--pt);}
.ad-add:disabled{opacity:.55;cursor:not-allowed;}
.ad-blk-x:disabled,.ad-sug-o button:disabled{opacity:.3;cursor:default;}
/* 입력할 수 있는 칸은 흰 바탕 · 테두리, 고칠 수 없는 값은 칸 없이 글자로 — 눌러도 안 바뀌는 칸을 두지 않습니다 */
.ad-in:read-only:not(select){background:#fff;}
/* 악보 등록 중 바로 추가 */
.ad-qrow{display:flex;gap:6px;}
.ad-qrow select{flex:1;min-width:0;}
.ad-qrow .ad-bt{white-space:nowrap;flex-shrink:0;}
.ad-bib-row{align-items:center;}
.ad-bib-row input{flex:1;min-width:0;}
.ad-bib-row select.ad-in{flex:0 0 172px;width:172px;padding:9px 10px;font-size:13px;}
@media (max-width:600px){ .ad-bib-row select.ad-in{flex:1 1 auto;width:auto;} }
.ad-seg-add{border-style:dashed !important;color:var(--pt) !important;display:inline-flex;align-items:center;gap:4px;}
.ad-seg-add[data-on="1"]{background:var(--tint) !important;}
.ad-qa{margin-top:10px;border:1px solid var(--pt);border-radius:var(--r2);background:#FAFBFF;box-shadow:0 0 0 3px var(--tint);}
.ad-qa-h{display:flex;align-items:center;justify-content:space-between;padding:10px 14px;border-bottom:1px solid var(--ln2);}
.ad-qa-h b{display:flex;align-items:center;gap:6px;font-size:13px;color:var(--pt);}
.ad-qa-x{background:none;border:none;color:var(--tx3);padding:4px;cursor:pointer;}
.ad-qa-b{display:grid;grid-template-columns:1fr 1fr;gap:10px 12px;padding:12px 14px;}
.ad-qa-f{display:flex;flex-direction:column;gap:4px;min-width:0;}
.ad-qa-f > span{font-size:12px;font-weight:600;color:var(--tx2);}
.ad-qa-f > span em{color:#B4233F;font-style:normal;margin-left:2px;}
.ad-qa-f > i{font-style:normal;font-size:12px;color:var(--tx3);line-height:1.5;}
.ad-qa > .ad-hint{margin:0 14px 8px;}
.ad-qa-a{display:flex;justify-content:flex-end;gap:6px;padding:0 14px 12px;}
@media (max-width:600px){ .ad-qa-b{grid-template-columns:1fr;} .ad-qrow{flex-wrap:wrap;} }
.ad-drw{position:fixed;top:0;right:0;bottom:0;left:0;z-index:200;display:flex;justify-content:flex-end;}
.ad-drw-bg{position:absolute;top:0;right:0;bottom:0;left:0;border:none;padding:0;background:rgba(11,16,48,.35);cursor:pointer;}
.ad-drw-p{position:relative;width:min(560px,100%);height:100%;background:#fff;display:flex;flex-direction:column;box-shadow:-12px 0 40px rgba(0,0,0,.18);
  animation:ad-drw .25s cubic-bezier(.2,.8,.2,1) both;}
@keyframes ad-drw{from{transform:translateX(40px);opacity:0;}to{transform:none;opacity:1;}}
.ad-drw-h{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding:20px 22px 14px;border-bottom:1px solid var(--ln);}
.ad-drw-h b{display:block;font-size:17px;font-weight:800;}
.ad-drw-h span{display:block;margin-top:4px;font-size:12px;color:var(--tx3);line-height:1.5;}
.ad-drw-b{flex:1;overflow-y:auto;padding:14px 22px;-webkit-overflow-scrolling:touch;}
.ad-drw-b .ad-row{grid-template-columns:104px minmax(0,1fr);}
.ad-drw-p[data-w="wide"]{width:min(640px,100%);}
.ad-del[data-lock="1"]{opacity:.7;border-style:dashed;}
.ad-drw-sh{display:block;margin:18px 0 8px;font-size:13px;font-weight:700;color:var(--ink);}
.ad-dlog{list-style:none;margin:0;padding:0;border-top:1px solid var(--ln2);}
.ad-dlog li{display:grid;grid-template-columns:56px 1fr;gap:2px 10px;padding:9px 0;border-bottom:1px solid var(--ln2);font-size:12.5px;}
.ad-dlog b{font-weight:700;color:var(--ink);}
.ad-dlog span{color:var(--tx2);font-variant-numeric:tabular-nums;}
.ad-dlog em{grid-column:2;font-style:normal;font-size:12px;color:var(--tx3);}
.ad-del-why{display:flex;gap:6px;align-items:flex-start;margin:0 0 12px;padding:9px 12px;border-radius:var(--r2);
  background:#F6F7F9;font-size:12px;color:var(--tx2);line-height:1.6;}
.ad-del-why svg{flex-shrink:0;margin-top:3px;}
.ad-drw-f{display:flex;align-items:center;gap:6px;padding:12px 22px calc(12px + env(safe-area-inset-bottom, 0px));border-top:1px solid var(--ln);flex-wrap:wrap;}
.ad-link-bt{background:none;border:none;padding:0;font:inherit;font-weight:700;color:var(--pt);text-decoration:underline;text-underline-offset:3px;cursor:pointer;}
.ad-kids{display:flex;flex-wrap:wrap;gap:6px;}
.ad-kids span{display:inline-flex;align-items:center;gap:4px;padding:5px 6px 5px 10px;border-radius:999px;background:var(--tint);color:var(--pt);font-size:12px;font-weight:600;}
.ad-kids button{background:none;border:none;padding:2px;color:inherit;cursor:pointer;display:inline-flex;}
.ad-draft{position:fixed;left:50%;top:12px;transform:translateX(-50%);z-index:150;display:inline-flex;align-items:center;gap:6px;
  background:var(--pt);color:#fff;border:none;border-radius:999px;padding:10px 16px;font-size:13px;font-weight:700;box-shadow:0 10px 24px rgba(32,59,161,.35);cursor:pointer;}
@media (max-width:600px){ .ad-drw-b .ad-row{grid-template-columns:1fr;} .ad-draft{top:auto;bottom:calc(16px + env(safe-area-inset-bottom, 0px));} }
/* 도움말 · 접기 */
.ad-tip{position:relative;display:inline-flex;vertical-align:middle;margin-left:4px;}
.ad-tip-b{display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;border:none;background:none;padding:0;border-radius:50%;
  color:var(--tx3);cursor:help;}
.ad-tip-b:hover,.ad-tip[data-open="1"] .ad-tip-b{color:var(--pt);background:var(--tint);}
.ad-tip-p{display:none;position:absolute;left:-6px;top:calc(100% + 6px);z-index:80;width:max-content;max-width:min(300px, calc(100vw - 48px));
  background:#12292D;color:#fff;font-size:12px;font-weight:400;line-height:1.65;letter-spacing:0;padding:10px 12px;border-radius:8px;
  box-shadow:0 10px 28px rgba(0,0,0,.22);white-space:normal;text-align:left;}
.ad-tip-p b{color:var(--lime);font-weight:700;}
.ad-tip-p .ad-link-bt{color:var(--lime);}
.ad-tip-p::after{content:"";position:absolute;left:0;right:0;top:-10px;height:10px;}
.ad-tip-p::before{content:"";position:absolute;left:10px;top:-5px;width:10px;height:10px;background:#12292D;transform:rotate(45deg);}
.ad-tip[data-open="1"] .ad-tip-p{display:block;}
@media (hover:hover){ .ad-tip:hover .ad-tip-p,.ad-tip:focus-within .ad-tip-p{display:block;} }
.ad-hm{display:flex;align-items:flex-start;gap:6px;}
.ad-hm .ad-hint{flex:1;min-width:0;margin-top:0;}
.ad-hm[data-open="0"] .ad-hint{display:-webkit-box;-webkit-line-clamp:1;-webkit-box-orient:vertical;overflow:hidden;}
.ad-hm{margin-top:6px;}
.ad-hm-b{flex-shrink:0;background:none;border:none;padding:0;font:inherit;font-size:12px;font-weight:700;color:var(--pt);cursor:pointer;white-space:nowrap;line-height:1.7;}
.ad-todo-l button{border:0;background:#fff;font:inherit;color:inherit;cursor:pointer;}
.ad-sh-b{border:0;background:#fff;font:inherit;color:inherit;border-radius:var(--r2) var(--r2) 0 0;}
.ad-sect[data-fold="1"] .ad-sh-b{border-radius:var(--r2);}
.ad-msub button,.ad-subtabs button{border:0;background:none;font-family:inherit;cursor:pointer;}
.ad-msub button{border-bottom:2px solid transparent;}
.ad-msub button[data-on="1"]{border-bottom-color:var(--pt);}
.ad-subtabs button[data-on="1"]{background:#fff;}
.ad-note-c{align-items:flex-start;}
.ad-note-x{flex:none;margin-left:6px;width:22px;height:22px;border-radius:6px;display:flex;align-items:center;justify-content:center;color:var(--tx3);background:none;border:0;cursor:pointer;}
.ad-note-x:hover{background:rgba(0,0,0,.06);color:var(--tx);}
.ad-help-b{display:inline-flex;align-items:center;gap:5px;height:32px;padding:0 11px;border-radius:8px;border:1px solid var(--ln);background:#fff;font-size:12.5px;font-weight:600;color:var(--tx3);white-space:nowrap;}
@media (max-width:900px){.ad-help-b span{display:none;}.ad-help-b{padding:0 8px;}}
.ad-help-b[data-on="1"]{color:var(--pt);border-color:#C9D2F3;background:var(--tint);}
.ad-note-in{display:flex;align-items:flex-start;gap:8px;flex:1;min-width:0;}
.ad-note-c[data-open="0"] .ad-note-in > span{display:-webkit-box;-webkit-line-clamp:1;-webkit-box-orient:vertical;overflow:hidden;}
.ad-note-c .ad-hm-b{margin-left:8px;}
.ad-mbox-c{padding-top:0 !important;padding-bottom:0 !important;}
.ad-mbox-h{display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;background:none;border:none;padding:12px 0;font:inherit;text-align:left;cursor:pointer;color:inherit;}
.ad-mbox-h > b{margin:0 !important;}
.ad-mbox-t{display:inline-flex;align-items:center;gap:3px;flex-shrink:0;font-size:12px;font-weight:700;color:var(--pt);}
.ad-mbox-c[data-open="1"]{padding-bottom:12px !important;}
/* 배너 미리보기 */
.ad-heropv{padding:26px 20px 34px;position:relative;overflow:hidden;}
.ad-heropv[data-tone="blue"]{background:linear-gradient(150deg,#2A47B8,#141F5E);}
.ad-heropv[data-tone="wine"]{background:linear-gradient(150deg,#9E2547,#5E1428);}
.ad-heropv[data-tone="teal"]{background:linear-gradient(150deg,#26616A,#12333A);}
.ad-heropv-img{position:absolute;right:0;top:0;bottom:0;width:44%;
  background:repeating-linear-gradient(45deg,rgba(255,255,255,.08) 0 8px,transparent 8px 16px);}
.ad-heropv em{font-style:normal;font-family:var(--mono);font-size:12px;letter-spacing:1.4px;
  color:var(--lime);display:block;margin-bottom:9px;position:relative;z-index:2;}
.ad-heropv b{display:block;font-size:20px;font-weight:750;letter-spacing:-1px;color:#fff;
  line-height:1.2;margin-bottom:8px;position:relative;z-index:2;}
.ad-heropv>span{display:block;font-size:12px;color:rgba(255,255,255,.7);line-height:1.7;
  margin-bottom:14px;position:relative;z-index:2;max-width:78%;}
.ad-heropv i{font-style:normal;display:inline-block;background:var(--lime);color:#12292D;
  font-size:12px;font-weight:700;padding:8px 15px;border-radius:var(--pill);
  position:relative;z-index:2;}
.ad-heropv-dots{display:flex;gap:5px;margin-top:16px;position:relative;z-index:2;}
.ad-heropv-dots u{width:16px;height:3px;border-radius:2px;background:rgba(255,255,255,.3);}
.ad-heropv-dots u[data-on="1"]{background:var(--lime);}
.ad-heropv-pick{background:var(--bg);padding:14px 20px;font-size:12px;font-weight:700;
  color:var(--tx);border-bottom:1px solid var(--ln);}
.ad-heropv-pick div{display:flex;gap:6px;margin-top:9px;}
.ad-heropv-pick s{text-decoration:none;background:#fff;border:1px solid var(--ln);
  border-radius:var(--r1);padding:7px 11px;font-size:12px;font-weight:500;color:var(--tx2);
  flex:1;text-align:center;}

/* 보안 안내 — 인증번호 대신 어떻게 지켜지는지 알립니다 */
.al-sec{background:var(--tint);border-radius:12px;padding:14px 16px;margin-top:22px;}
.al-sec b{display:flex;align-items:center;gap:7px;color:var(--pt);font-size:13px;
  margin-bottom:9px;}
.al-sec ul{margin:0;padding-left:16px;font-size:12px;color:var(--tx2);line-height:1.9;}
.al-sec li b{display:inline;color:var(--tx);font-size:12px;margin:0;}

/* ══════════════════════════════════════════════════════════
   좁은 화면 대응

   관리자는 책상에서 쓰는 도구라 데스크톱이 기본입니다.
   다만 외부에서 주문·환불을 확인하는 일이 있으니
   태블릿과 휴대폰에서도 읽고 누를 수는 있게 합니다.
   표는 칸이 많아 카드로 바꾸지 않고 가로로 밀어 보게 둡니다.
   ══════════════════════════════════════════════════════════ */

@media (max-width:1100px){
  .ad-cards{grid-template-columns:repeat(2,1fr);}
  .ad-side{width:188px;}
}

@media (max-width:900px){
  /* 세로 사이드바를 상단 가로 띠로 바꿉니다.
     아이콘만 남기는 방식은 글자가 텍스트 노드로 붙어 있어 쓸 수 없습니다. */
  .ad{flex-direction:column;min-height:100vh;}
  .ad-side{display:flex;width:100%;height:auto;position:sticky;top:0;z-index:30;
    flex-direction:row;align-items:center;}
  .ad-brand{border-bottom:0;border-right:1px solid rgba(255,255,255,.08);
    flex-shrink:0;padding:12px var(--s3);width:auto;}
  .ad-brand span{display:none;}
  .ad-nav{display:flex;align-items:center;padding:7px var(--s2);
    overflow-x:auto;overflow-y:hidden;scrollbar-width:none;}
  .ad-nav::-webkit-scrollbar{display:none;}
  /* 오른쪽 끝을 살짝 흐려서 옆으로 더 있다는 것을 알립니다 */
  .ad-nav{-webkit-mask-image:linear-gradient(90deg,#000 calc(100% - 28px),transparent);mask-image:linear-gradient(90deg,#000 calc(100% - 28px),transparent);}
  .ad-nav > div{display:flex;align-items:center;gap:2px;}
  .ad-grp{display:none;}          /* 가로로 늘어놓으면 그룹 제목이 흐름을 끊습니다 */
  .ad-nav button{width:auto;white-space:nowrap;padding:9px 12px;}
  .ad-nav em{margin-left:6px;}
  .ad-nav .ad-g{margin:0;display:flex;}
  .ad-sub,.ad-g-c{display:none !important;}          /* 좁은 화면: 하위 메뉴는 본문 위 줄(.ad-msub)로 */
  .ad-nav .ad-g-h[data-in="1"]{background:var(--side-on);}
  .ad-body > .ad-msub{display:flex;}
  .ad-me{border-top:0;border-left:1px solid rgba(255,255,255,.08);
    flex-shrink:0;padding:10px var(--s3);}
  .ad-me span{display:none;}

  /* 메뉴 띠와 상단 바가 둘 다 top:0에 붙으면 서로 겹칩니다.
     좁은 화면에서는 메뉴 띠만 고정하고 상단 바는 함께 스크롤되게 둡니다. */
  .ad-top{position:static;padding:0 var(--s3);}

  /* 표는 칸이 많아 세로로 세우면 오히려 읽기 어렵습니다. 옆으로 밉니다.
     min-width가 모자라면 칸이 짓눌려 제목이 한 글자씩 쪼개집니다. */
  .ad-panel{overflow-x:auto;}
  .ad-tbl{min-width:1000px;}
  .ad-tbl .ad-tt,.ad-tbl .ad-code{white-space:nowrap;}
}

@media (max-width:640px){
  .ad-cards{grid-template-columns:1fr;}
  .ad-top{height:auto;padding:10px var(--s3);flex-wrap:wrap;gap:8px;}
  .ad-srch{width:100%;}
  .ad-srch input{width:100%;}
  .ad-me b{display:none;}
  .ad-brand b{font-size:13px;}
}

.ad-audio{display:flex;align-items:center;justify-content:space-between;gap:10px;border:1px dashed var(--ln);
  border-radius:var(--r1);padding:8px 10px 8px 13px;font-size:13px;color:var(--tx2);}
/* ── 표면 정리 (2026.11) ── */
.ad ::selection,.al ::selection{background:#C7F04A;color:#12292D;}
.ad,.al{font-variant-numeric:tabular-nums;word-break:keep-all;}
.ad input,.al input{caret-color:#203BA1;}


/* 메뉴 구성 */
.ad-home > *{min-width:0;}
.ad-mn-wrap .ad-blk-n{min-width:0;}
.ad-mn-wrap .ad-blk-n span{white-space:normal;overflow-wrap:anywhere;}
.ad-mn-wrap .ad-mn-snb{overflow-x:auto;}
.ad-mn-wrap .ad-mn-snb .ad-tbl{min-width:520px;}
.ad-mn-lock{color:var(--tx3);flex-shrink:0;}
.ad-mn-new{font-style:normal;margin-left:6px;padding:1px 6px;border-radius:999px;background:#C7F04A;color:#12292D;font-size:11px;font-weight:700;vertical-align:1px;}
.ad-mn-type{font-style:normal;display:inline-block;margin-right:6px;padding:1px 7px;border-radius:5px;background:var(--paper);border:1px solid var(--ln);font-size:12px;color:var(--tx2);}
.ad-mn-to{display:flex;gap:8px;align-items:center;flex-wrap:wrap;}
.ad-mn-to > *{flex:1 1 140px;min-width:0;}
.ad-hint[data-bad="1"]{color:#B42318;font-weight:600;}
.ad-mn-snb{margin-top:14px;padding-top:14px;border-top:1px dashed var(--ln);}
.ad-mn-snb-h{display:flex;flex-direction:column;gap:2px;margin-bottom:8px;}
.ad-mn-snb-h b{font-size:13px;}
.ad-mn-snb-h span{font-size:12px;color:var(--tx3);}
.ad-mn-snb tr[data-off="1"] td{opacity:.5;}
.ad-mn-snb td[data-zero="1"]{color:#B42318;font-weight:700;}
.ad-mn-snb td.c{white-space:nowrap;}
.ad-mn-snb td.c .ad-tog{vertical-align:middle;margin:0 4px;}
.ad-mn-pv{background:#fff;font-size:12px;}
.ad-mn-pv-svc{display:flex;gap:2px;background:#203BA1;padding:0 8px;}
.ad-mn-pv-svc span{color:rgba(255,255,255,.72);padding:6px 7px;white-space:nowrap;}
.ad-mn-pv-svc span[data-on="1"]{color:#C7F04A;font-weight:700;box-shadow:inset 0 -2px #C7F04A;}
.ad-mn-pv-gnb{display:flex;flex-wrap:wrap;gap:2px;align-items:center;padding:8px;border-bottom:1px solid var(--ln);}
.ad-mn-pv-gnb span{padding:4px 7px;border-radius:6px;color:var(--tx2);white-space:nowrap;}
.ad-mn-pv-gnb span.is-all{font-weight:700;color:var(--tx);}
.ad-mn-pv-gnb span[data-on="1"]{background:#EEF0FA;color:#203BA1;font-weight:700;}
.ad-mn-pv-gnb em{font-style:normal;margin-left:3px;padding:0 4px;border-radius:999px;background:#C7F04A;color:#12292D;font-size:11px;font-weight:700;}
.ad-mn-pv-gnb i{flex:1;}
.ad-mn-pv-snb{padding:10px 8px 12px;}
.ad-mn-pv-snb small{display:block;color:var(--tx3);font-size:12px;margin-bottom:6px;}
.ad-mn-pv-snb div{display:flex;flex-wrap:wrap;gap:4px;}
.ad-mn-pv-snb span{padding:3px 9px;border-radius:999px;border:1px solid var(--ln);color:var(--tx2);}
.ad-mn-pv-snb span[data-on="1"]{background:#203BA1;border-color:#203BA1;color:#fff;font-weight:700;}
.ad-chk[data-ok="w"] i{background:#FEF0C7;color:#93370D;}
.ad-mn-hist{display:grid;grid-template-columns:52px 1fr;gap:2px 8px;align-items:center;padding:8px 0;border-top:1px solid var(--ln2);font-size:12px;}
.ad-mn-hist span:nth-child(3){grid-column:2;color:var(--tx3);}
.ad-mn-hist button{grid-column:2;justify-self:start;}
/* ── 가사 TXT (2026.11) ── */
.ad-ly-sum{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;font-size:13px;color:var(--tx2);margin-bottom:10px;}
.ad-ly-sum b{color:var(--ink);}
.ad-ly-sum span{display:flex;flex-wrap:wrap;gap:4px;}
.ad-ly-sum i{font-style:normal;font-size:12px;padding:2px 8px;border-radius:999px;background:var(--paper);color:var(--tx3);}
.ad-ly-sum i[data-on="1"]{background:#EAF7EE;color:#1F7A3D;}
.ad-ly-drop{display:flex;align-items:center;gap:12px;padding:14px 16px;border:1.5px dashed var(--ln);border-radius:12px;cursor:pointer;color:var(--tx2);}
.ad-ly-drop:hover{border-color:var(--pt);color:var(--pt);}
.ad-ly-drop input{display:none;}
.ad-ly-drop b{display:block;font-size:13px;color:var(--ink);}
.ad-ly-drop em{display:block;font-style:normal;font-size:12px;color:var(--tx3);margin-top:2px;}
.ad-ly-up{margin-top:12px;border:1px solid var(--ln);border-radius:12px;padding:12px;background:#fff;}
.ad-ly-up-h{margin:0 0 8px;font-size:12.5px;color:var(--tx2);}
.ad-ly-up{overflow:hidden;}
.ad-ly-scroll{max-height:360px;overflow:auto;border:1px solid var(--ln2);border-radius:8px;}
.ad-ly-tb{min-width:0!important;width:100%;font-size:12px;table-layout:fixed;}
.ad-ly-tb th,.ad-ly-tb td{padding:7px 10px!important;vertical-align:middle;}
.ad-ly-tb th:nth-child(2),.ad-ly-tb td:nth-child(2){width:66px;}
.ad-ly-tb th:nth-child(3),.ad-ly-tb td:nth-child(3){width:104px;}
.ad-ly-tb td b{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.ad-ly-tb td b{display:block;font-size:12.5px;}
.ad-ly-tb td em{display:block;font-style:normal;font-size:12px;color:var(--tx3);max-width:260px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.ad-ly-tb tr[data-bad="1"] td{color:var(--tx3);}
.ad-ok{display:inline-flex;align-items:center;gap:3px;font-size:12px;font-weight:700;color:#1F7A3D;}
.ad-warn{font-size:12px;font-weight:600;color:#B5761A;}
.ad-ly-acts{display:flex;justify-content:flex-end;gap:8px;margin-top:10px;}
.ad-ly-ta{width:100%;min-height:200px;font-size:13px;line-height:1.7;resize:vertical;font-family:inherit;}
.ad-ly-foot{display:flex;align-items:center;gap:10px;margin-top:8px;flex-wrap:wrap;}
.ad-ly-file{cursor:pointer;}
.ad-ly-file input{display:none;}
/* ══ 12/22 저녁 — 관리자 화면 개선 ══
   ① 왼쪽 메뉴를 밝게 — 파란 덩어리가 일하는 자리(표 · 숫자)보다 먼저 보이던 것을 뒤집습니다. 파랑은 지금 있는 곳에만.
      기록: 12/22 전 --side-bg:#203BA1(CI 블루) · --side-on:rgba(255,255,255,.18)
   ② 표 — 글자 14px, 줄 사이 여유, 회색 머리 바탕 없음, 주문번호 줄바꿈 없음
   ③ 홈 — 할 일은 누르면 바로 그 일로, 매출은 한 판으로 */
.ad-side{--side-bg:#EEF1F7;--side-tx:#3F5257;--side-mute:#5E6F73;--side-av:#203BA1;--side-on:#203BA1;color:var(--tx);border-right:1px solid #DFE4EC;}
.ad-side :focus-visible{outline-color:var(--pt);}
.ad-brand{border-bottom:0;padding:22px 20px 14px;}
.ad-brand:hover b{color:var(--pt);}
.ad-brand b{font-size:16px;font-weight:800;letter-spacing:-.04em;}
.ad-brand span{letter-spacing:.4px;}
.ad-nav{padding:10px 12px;}
.ad-nav button{font-size:15px;min-height:44px;padding:0 12px;font-weight:500;}
.ad-nav button:hover{background:#E0E6F2;color:var(--tx);}
.ad-nav button[data-on="1"],.ad-nav .ad-sub button[data-on="1"]{background:var(--side-on);color:#fff;font-weight:700;}
.ad-nav .ad-g-h[data-in="1"]{color:var(--tx);font-weight:700;}
.ad-nav button.ad-g-h[data-on="1"]{color:#fff;}
.ad-nav em{background:#D8DFEE;color:#29406B;font-weight:700;}
.ad-nav button[data-on="1"] em{background:rgba(255,255,255,.22);color:#fff;}
.ad-sub::before{background:#CFD7E6;}
.ad-nav .ad-sub button{font-size:14px;min-height:38px;padding:0 12px;}
.ad-me{border-top:1px solid #DFE4EC;}
.ad-me b{font-size:14px;font-weight:700;}
.ad-me span{font-size:12px;}
.ad-top{height:68px;}
.ad-crumb b{font-size:20px;font-weight:800;letter-spacing:-.045em;}
.ad-crumb{font-size:14px;}
.ad-body{padding:28px 32px 56px;}
.ad-save{margin:var(--s4) -32px -56px;padding:var(--s3) 32px;}
.ad{background:#fff;}
.ad-ph b{font-size:17px;font-weight:700;letter-spacing:-.03em;}
/* 표 */
.ad-tbl th{background:none;color:var(--tx3);font-size:13px;font-weight:600;border-bottom:1px solid #C9D1D3;padding:12px 14px;}
.ad-tbl td{font-size:14px;padding:15px 14px;}
.ad-tbl .ad-tt{font-size:15px;font-weight:700;letter-spacing:-.025em;}
.ad-tbl .ad-tsub{font-size:13px;}
.ad-tbl .ad-code{white-space:nowrap;font-size:13px;font-variant-numeric:tabular-nums;}
.ad-tbl td.r,.ad-tbl td.c,.ad-tbl td.ad-nw{font-variant-numeric:tabular-nums;white-space:nowrap;}
/* 아이패드 가로(1100~1300px) — 칸 사이를 좁혀 마지막 「동작」 칸이 잘리지 않게. 그래도 넘치면 표만 옆으로 밉니다(12/24, 전: 넘친 만큼 잘려 보기 버튼을 누르기 어려웠음) */
@media (min-width:901px){ .ad-panel{overflow-x:auto;overflow-y:hidden;} }
@media (min-width:901px) and (max-width:1300px){ .ad-tbl th,.ad-tbl td{padding-left:8px;padding-right:8px;} .ad-tbl th:first-child,.ad-tbl td:first-child{padding-left:16px;} .ad-tbl th:last-child,.ad-tbl td:last-child{padding-right:14px;} }
.ad-tbl tr:hover td{background:#F5F7FC;}
.ad-tbl tr[data-need="1"] td{background:#FFF8EA;}
.ad-tbl tr[data-need="1"] td:first-child{box-shadow:inset 4px 0 0 var(--warn);}
.ad-bt{font-size:14px;}
.ad-bt-sm{font-size:13px;min-height:34px;}
/* 홈 */
.ad-do{display:flex;flex-wrap:wrap;gap:1px;background:var(--ln);border:1px solid var(--ln);border-radius:8px;overflow:hidden;margin-bottom:36px;}
.ad-do>button{flex:1 1 220px;min-width:0;display:grid;grid-template-columns:auto minmax(0,1fr);gap:0 14px;align-items:center;padding:18px 20px;background:#fff;border:0;text-align:left;color:var(--tx);}
.ad-do>button:hover{background:var(--tint);}
.ad-do>button>i{grid-row:1/3;font-style:normal;font-size:34px;font-weight:800;letter-spacing:-.05em;line-height:1;color:var(--pt);min-width:24px;}
.ad-do>button[data-warn="1"]{background:#FFF8EA;}
.ad-do>button[data-warn="1"]>i{color:#8F5A0E;}
.ad-do b{font-size:15px;font-weight:700;letter-spacing:-.03em;}
.ad-do span{font-size:13px;line-height:1.45;color:var(--tx3);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;}
.ad-do-0{margin:0 0 32px;font-size:15px;color:var(--tx2);}
.ad-hd{display:flex;justify-content:space-between;align-items:flex-end;gap:20px;flex-wrap:wrap;margin-bottom:22px;}
.ad-hd h2{margin:0;font-size:26px;font-weight:800;letter-spacing:-.045em;line-height:1.35;word-break:keep-all;}
.ad-hd h2 mark{background:none;color:var(--pt);}
.ad-hd h2 mark[data-d="1"]{color:var(--rd);}
.ad-hd p{margin:4px 0 0;font-size:13px;color:var(--tx3);}
.ad-sales{display:grid;grid-template-columns:minmax(250px,.9fr) minmax(0,2fr);border-top:2px solid var(--tx);border-bottom:1px solid var(--ln);margin-bottom:44px;}
.ad-sales-l{padding:26px 28px 20px 0;border-right:1px solid var(--ln);}
.ad-sales-l>b{display:block;font-size:40px;font-weight:800;letter-spacing:-.055em;line-height:1.2;color:var(--tx);font-variant-numeric:tabular-nums;}
.ad-sales-l>em{display:block;font-style:normal;font-size:14px;color:var(--tx2);margin-top:4px;}
.ad-sales dl{margin:22px 0 0;}
.ad-sales dl div{display:grid;grid-template-columns:1fr auto 52px;gap:8px;align-items:baseline;padding:11px 0;border-top:1px solid var(--ln2);font-size:14px;color:var(--tx2);}
.ad-sales dd{margin:0;font-size:17px;font-weight:700;color:var(--tx);letter-spacing:-.03em;font-variant-numeric:tabular-nums;}
.ad-sales dd+dd{font-size:13px;font-weight:600;color:var(--ok);text-align:right;}
.ad-sales dd+dd[data-d="1"]{color:var(--rd);}
.ad-sales-r{padding:26px 0 18px 28px;min-width:0;}
.ad-sales-r h3,.ad-half h3{margin:0 0 18px;font-size:17px;font-weight:700;letter-spacing:-.03em;}
.ad-half{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:56px;margin-bottom:44px;}
.ad-half h3+p{margin:-12px 0 16px;font-size:14px;color:var(--tx3);}
.ad-next{background:var(--tint);padding:26px 28px;border-radius:8px;}
.ad-heropv-tabs{display:flex;gap:8px;margin-top:18px;}
.ad-heropv-tabs[data-full="1"]{padding:0 16px 14px;}
.ad .ad-heropv-tabs span{flex:1 1 0;min-width:0;margin:0;padding-top:6px;border-top:2px solid rgba(255,255,255,.3);font-size:11px;line-height:1.4;color:#fff;opacity:.75;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.ad .ad-heropv-tabs span[data-on="1"]{border-color:var(--lime);opacity:1;}
.ad .ad-heropv-tabs b{display:block;margin:0;font-size:12px;line-height:1.4;letter-spacing:-.02em;color:inherit;overflow:hidden;text-overflow:ellipsis;}
.ad .ad-heropv[data-tone="sky"] .ad-heropv-tabs span{border-color:rgba(11,16,48,.2);color:#12292D;}
.ad-heropv>span{max-width:62%;}
.ad-heropv[data-tone="sky"] .ad-heropv-tabs span[data-on="1"]{border-color:#1F6FB2;}
.ad-heropv-art{position:absolute;right:16px;top:20px;width:112px;height:118px;}
.ad-heropv-art u{position:absolute;display:block;box-shadow:0 6px 16px rgba(0,0,0,.3);}
.ad-heropv-art u:first-child{left:0;top:18px;width:56px;height:76px;background:rgba(0,0,0,.35);transform:rotate(-4deg);}
.ad-heropv-art u:last-child{right:0;top:4px;width:64px;height:90px;background:#fff;transform:rotate(4deg);}
.ad-heropv-art[data-art="sheet"] u:first-child{background:#E4E7F4;}
.ad-next h3{font-size:22px;font-weight:800;margin-bottom:8px;}
.ad-next p{margin:0 0 18px;font-size:14px;line-height:1.75;color:var(--tx2);}
.ad-next div{display:flex;gap:8px;flex-wrap:wrap;}
.ad-barv b{font-size:14px;}.ad-barv-n{font-size:13px!important;}
.ad-barh-n,.ad-barh-v{font-size:14px!important;}
.ad-bars-note{font-size:13px;}
@media (max-width:1100px){.ad-half{grid-template-columns:minmax(0,1fr);gap:32px;}}
@media (max-width:900px){
  .ad-body{padding:20px 16px 48px;}
  .ad-save{margin:var(--s4) -16px -48px;padding:var(--s3) 16px;}
  .ad-side{border-right:0;border-bottom:1px solid #DFE4EC;}
  .ad-brand{padding:12px 14px;border-right-color:#DFE4EC;}
  .ad-me{border-left-color:#DFE4EC;}
  .ad-nav{padding:7px 8px;}
  .ad-sales{grid-template-columns:minmax(0,1fr);}
  .ad-sales-l{border-right:0;padding-right:0;}
  .ad-sales-r{padding-left:0;border-top:1px solid var(--ln);}
}
@media (max-width:640px){
  .ad-do>button{flex-basis:100%;padding:14px 16px;}
  .ad-hd h2{font-size:22px;}
  .ad-top{height:auto;min-height:60px;}
}
`;

/* ── 로고 (중앙아트 CI 원본) ──
   CI 파일에서 잘라낸 원본 이미지를 그대로 넣었습니다.
   교체가 필요하면 아래 LOGO_SRC 값만 새 파일로 바꾸면 됩니다. ── */

/* 디지털 악보몰 로고 — 고객 사이트·파비콘과 같은 새 로고. 기존 CI(LOGO_SRC)와 구분됩니다 */
const MALL_LOGO_SRC = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"%3E%3Cdefs%3E%3CclipPath id="c"%3E%3Crect x="9" y="9" width="46" height="46"/%3E%3C/clipPath%3E%3Cmask id="m"%3E%3Crect x="-10" y="-10" width="90" height="90" fill="%23fff"/%3E%3Cg fill="%23000" stroke="%23000" stroke-width="3.2"%3E%3Crect x="20.5" y="18.5" width="5.5" height="27.75"/%3E%3Crect x="11.25" y="40" width="14.75" height="6.25"/%3E%3Cpath d="M39.75 18.5H45.5L55 46.25H49.5L42.5 26.75L35.75 46.25H30.5Z"/%3E%3C/g%3E%3C/mask%3E%3C/defs%3E%3Crect x="2.5" y="2.5" width="59.0" height="59.0" rx="6" fill="%23fff" stroke="%23203BA1" stroke-width="5"/%3E%3Cg clip-path="url%28%23c%29"%3E%3Cg transform="translate%2832 32%29 scale%280.8%29 translate%28-33.1 -32.4%29"%3E%3Cg stroke="%23203BA1" stroke-width="1.35" opacity="0.45" mask="url%28%23m%29"%3E%3Cline x1="-10" y1="18.5" x2="80" y2="18.5"/%3E%3Cline x1="-10" y1="25.44" x2="80" y2="25.44"/%3E%3Cline x1="-10" y1="32.38" x2="80" y2="32.38"/%3E%3Cline x1="-10" y1="39.31" x2="80" y2="39.31"/%3E%3Cline x1="-10" y1="46.25" x2="80" y2="46.25"/%3E%3C/g%3E%3C/g%3E%3C/g%3E%3Crect x="51.95" y="4.5" width="1.1" height="13.5" fill="%23203BA1"/%3E%3Crect x="4.5" y="51.95" width="13.5" height="1.1" fill="%23203BA1"/%3E%3Cg transform="translate%2832 32%29 scale%280.8%29 translate%28-33.1 -32.4%29" fill="%23203BA1"%3E%3Crect x="20.5" y="18.5" width="5.5" height="27.75"/%3E%3Crect x="11.25" y="40" width="14.75" height="6.25"/%3E%3Cpath d="M39.75 18.5H45.5L55 46.25H49.5L42.5 26.75L35.75 46.25H30.5Z"/%3E%3C/g%3E%3C/svg%3E';

function Logo({ size = 34 }) {
  return (
    <img src={MALL_LOGO_SRC} width={size} height={size} alt="중앙아트 디지털 악보 관리자"
      style={{ display: 'block', flexShrink: 0 }} />
  );
}

/* ── 악보 페이지 ── */
function ScorePage({ d }) {
  const parts = (d.voice || 'SATB').split('');
  return (
    <svg viewBox="0 0 420 594" style={{ width: '100%', display: 'block', background: '#fff',
      boxShadow: '0 6px 22px rgba(0,0,0,.12)', borderRadius: 6 }}>
      <rect width="420" height="594" fill="#fff" />
      <text x="210" y="52" textAnchor="middle" fontSize="17" fontWeight="600" fill="#101014">
        {d.title || '곡명을 입력하세요'}
      </text>
      <text x="210" y="70" textAnchor="middle" fontSize="9" fill="#8C8C8C">{d.book}</text>
      <text x="392" y="94" textAnchor="end" fontSize="8.5" fill="#545454">{d.arr}</text>
      <text x="28" y="94" fontSize="8.5" fill="#545454">{d.key} · {d.dur}</text>
      {[0, 1, 2, 3, 4, 5].map((sy) => {
        const top = 116 + sy * 78;
        if (top > 500) return null;
        return (
          <g key={sy}>
            {parts.map((pt, pi) => {
              const y = top + pi * 17;
              return (
                <g key={pi}>
                  {[0, 1, 2, 3, 4].map((l) => (
                    <line key={l} x1="40" y1={y + l * 3} x2="392" y2={y + l * 3}
                      stroke="#C9C9CE" strokeWidth="0.5" />
                  ))}
                  <text x="30" y={y + 9} fontSize="6" fill="#8C8C8C">{pt}</text>
                  {Array.from({ length: 9 }).map((_, ni) => {
                    const nx = 56 + ni * 37 + ((sy + pi) % 3) * 4;
                    const ny = y + 2 + ((ni + pi * 2 + sy) % 5) * 2.6;
                    return (
                      <g key={ni}>
                        <ellipse cx={nx} cy={ny} rx="2.6" ry="2" fill="#101014"
                          transform={`rotate(-18 ${nx} ${ny})`} />
                        <rect x={nx + 2.2} y={ny - 11} width="0.7" height="11" fill="#101014" />
                      </g>
                    );
                  })}
                </g>
              );
            })}
            <line x1="40" y1={top} x2="40" y2={top + (parts.length - 1) * 17 + 12}
              stroke="#101014" strokeWidth="1.1" />
          </g>
        );
      })}
      <text x="210" y="586" textAnchor="middle" fontSize="6.5" fill="#C7C7CC">— 1 —</text>
    </svg>
  );
}

/* ══════════ 홈 편성 ══════════ */
/* ══ 공통: 알림 · 되돌리기 · 엑셀 · 끌어서 순서 바꾸기 · 고르기 버튼 (2026.11 — 눌러도 반응 없던 버튼 정리) ══ */
/* 두 번째 값을 주면 알림에 되돌리기 같은 버튼이 붙습니다 — { label, run } */
/* 깊이 들어간 화면 맨 위의 돌아가기 줄 — 아래까지 내려가지 않아도 나올 수 있게 */
function AdBack({ to, label, children }) {
  return (
    <div className="ad-back">
      <button onClick={to} aria-label={`${label}(으)로 돌아가기`}>
        <ChevronLeft size={15} /> {label}
      </button>
      {children && <span className="ad-back-now">{children}</span>}
    </div>
  );
}

/* 개인정보 가리기 — 홍길동 → 홍*동. 회원 · 다운로드 이력에서 함께 씁니다 */
const maskName = (n) => (n.length <= 2 ? n[0] + '*' : n[0] + '*'.repeat(n.length - 2) + n[n.length - 1]);
const maskMail = (m) => { const [a, d] = m.split('@'); return a.slice(0, 3) + '***@' + d; };

/* ── 화면이 함께 쓰는 설정값 ──
   기본 설정에서 바꾼 값을 다른 화면이 바로 따라가야 '설정'입니다.
   예전에는 기준을 골라도 다운로드 이력의 판정이 그대로였습니다 (2026.11 수정). */
const ADCFG = {
  watchMax: 5,         /* 다운로드 횟수 — 이 횟수를 넘으면 (12/19 확정: 부수와 무관한 고정 기준. 전: 구입 부수 × 2) */
  watchPlaces: 3,      /* 접속 지역 수 */
  watchMail: true,     /* 주의가 뜨면 메일 */
  wmPos: '상단 중앙',   /* 워터마크 위치 — 12/20 하단 → 상단(악보 하단에는 원래 저작권 표기). 기록: 전 기본 '하단 중앙' */
  mergeMax: '20곡',     /* 묶어 받기 한 번에 최대 */
  bestRange: '최근 3개월', bestN: '5곡', bestCycle: '매주 주일',
};
const AD_SUBS = new Set();
function setAdCfg(patch) { Object.assign(ADCFG, patch); AD_SUBS.forEach((f) => f()); }
/* 다른 메뉴에 다녀와도 고친 값이 남게 — 화면이 고친 목록을 원래 자료(BOOK_DATA 등)에 그대로 돌려 적습니다 (12/23. 전: 메뉴를 옮기면 처음 값으로 돌아갔음).
   실서비스는 저장할 때 서버(site_doc · book · category · settings)에 적으므로 이 함수가 없습니다 */
function useBacked(arr, after) {
  const [v, set] = useState(() => [...arr]);
  useEffect(() => { arr.splice(0, arr.length, ...v); if (after) after(v); }, [v]);
  return [v, set];
}
const AD_KEEP = {};
function useKept(key, init) {
  const [v, set] = useState(() => (key in AD_KEEP ? AD_KEEP[key] : init));
  useEffect(() => { AD_KEEP[key] = v; }, [v]);
  return [v, set];
}
const nameBack = (names, pick) => (v) => names.splice(0, names.length, ...v.map(pick));
function useAdCfg() {
  const [, bump] = useReducer((x) => x + 1, 0);
  useEffect(() => { AD_SUBS.add(bump); return () => { AD_SUBS.delete(bump); }; }, []);
  return ADCFG;
}
/* 접속 지역 수 — '39.***.201.7 외 6곳' → 7 */
/* PDF 여는 암호 — 실서비스는 주문 때 서버가 무작위로 정해 저장합니다(orders.pdf_pw). 시안은 주문번호로 늘 같은 6자리를 만듭니다 */
const pdfPwOf = (no) => { let x = 7; for (const ch of String(no)) x = (x * 131 + ch.charCodeAt(0)) % 1000003; return String(x % 1000000).padStart(6, '0'); };
const ipPlaces = (ip) => {
  const m = String(ip || '').match(/외\s*(\d+)\s*곳/);
  return m ? Number(m[1]) + 1 : 1;
};
/* 판정은 데이터에 박아 두지 않고 그때그때 기준으로 셉니다 */
function dlFlag(d, cfg = ADCFG) {
  const over = d.cnt > cfg.watchMax;
  const many = ipPlaces(d.ip) >= cfg.watchPlaces;
  return over && many ? 'high' : over || many ? 'watch' : null;
}

/* 목록 줄 전체를 누르면 열립니다 — 오른쪽 끝 ‘수정’ 버튼까지 손을 옮기지 않아도 되게.
   줄 안의 다른 버튼(복제 · 토글 등)를 누른 경우는 그 버튼 동작만 합니다. Enter로도 열립니다 */
const rowGo = (fn, label) => ({
  'data-go': '1', tabIndex: 0, title: label || '눌러서 열기',
  onClick: (e) => { if (e.target.closest('button, a, input, select, textarea, label')) return; fn(); },
  onKeyDown: (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) { e.preventDefault(); fn(); } },
});
/* 펼치는 블록(홈 편성 · 메뉴 · 분류)의 머리 줄 — 머리 아무 곳이나 누르면 ‘설정’과 같은 동작.
   손잡이 · 위아래 · 토글 같은 줄 안의 버튼은 자기 동작만 합니다. 키보드는 ‘설정’ 버튼으로 */
const headGo = (fn) => ({
  'data-go': '1',
  onClick: (e) => { if (e.target.closest('button, a, input, select, textarea, label, [draggable="true"], .ad-grip')) return; fn(); },
});
function adToast(msg, act) { try { window.dispatchEvent(new CustomEvent('ad-toast', { detail: { msg, act } })); } catch (e) { /* 알림 실패는 무시 */ } }

/* ══════════ 실제 파일 고르기 · 읽기 ══════════
   ‘파일 선택’은 진짜 파일 창을 열고, 고른 파일을 브라우저에서 바로 읽어 검사합니다.
   (예전에는 누르기만 하면 예시 파일이 들어갔습니다 — 2026.11 실제 동작으로 바꿈)
   브라우저에서 알 수 없는 것(상단 여백 · 워터마크 시험)은 ‘등록할 때 서버가 검사’로 정직하게 적습니다. */
function pickLocalFile(accept, cb) {
  try {
    const i = document.createElement('input');
    i.type = 'file'; i.accept = accept; i.style.display = 'none';
    i.onchange = () => { const f = i.files && i.files[0]; if (f) cb(f); i.remove(); };
    document.body.appendChild(i); i.click();
  } catch (e) { adToast('파일 창을 열 수 없습니다 — 파일을 끌어다 놓아 주세요'); }
}
const fmtBytes = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
const extOf = (n) => (String(n).split('.').pop() || '').toUpperCase().replace('JPEG', 'JPG');

/* pdf.js — 있으면 면수 · 용지를 정확히 읽고 1면 그림을 만듭니다. 못 불러오면 파일 글자를 직접 훑습니다 */
const PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
let pdfjsP = null;
function loadPdfjs() {
  if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
  if (!pdfjsP) {
    pdfjsP = new Promise((res, rej) => {
      const sc = document.createElement('script'); sc.src = PDFJS; sc.async = true;
      const t = setTimeout(() => rej(new Error('timeout')), 5000);
      sc.onload = () => { clearTimeout(t); const L = window.pdfjsLib; if (!L) { rej(new Error('no lib')); return; }
        L.GlobalWorkerOptions.workerSrc = PDFJS.replace('pdf.min.js', 'pdf.worker.min.js'); res(L); };
      sc.onerror = () => { clearTimeout(t); rej(new Error('load')); };
      document.head.appendChild(sc);
    }).catch((e) => { pdfjsP = null; throw e; });
  }
  return pdfjsP;
}
async function readPdf(f) {
  const buf = new Uint8Array(await f.arrayBuffer());
  let txt = '';
  for (let i = 0; i < buf.length; i += 0x8000) txt += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
  const head = /%PDF-(\d\.\d)/.exec(txt.slice(0, 1024));
  const r = { name: f.name, bytes: f.size, size: fmtBytes(f.size), url: URL.createObjectURL(f),
    isPdf: !!head, ver: head ? head[1] : '', enc: /\/Encrypt\b/.test(txt),
    hasFont: /\/Font\b/.test(txt), emb: /\/FontFile[23]?\b/.test(txt), objStm: /\/ObjStm\b/.test(txt),
    pages: 0, paper: null, thumb: '', how: 'scan' };
  /* 1) 파일 글자에서 직접 */
  const cnt = [...txt.matchAll(/\/Count\s+(\d+)/g)].map((m) => +m[1]);
  const pg = (txt.match(/\/Type\s*\/Page(?![a-zA-Z])/g) || []).length;
  r.pages = pg || (cnt.length ? Math.max(...cnt) : 0);
  const mb = /\/MediaBox\s*\[\s*([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s*\]/.exec(txt);
  if (mb) r.paper = { w: Math.round(((+mb[3]) - (+mb[1])) * 25.4 / 72), h: Math.round(((+mb[4]) - (+mb[2])) * 25.4 / 72) };
  /* 2) pdf.js가 있으면 그 값을 믿습니다 */
  if (head && !r.enc) {
    try {
      const L = await loadPdfjs();
      const doc = await L.getDocument({ data: buf.slice() }).promise;
      r.pages = doc.numPages; r.how = 'pdfjs';
      const p1 = await doc.getPage(1);
      const vp0 = p1.getViewport({ scale: 1 });
      r.paper = { w: Math.round(vp0.width * 25.4 / 72), h: Math.round(vp0.height * 25.4 / 72) };
      const vp = p1.getViewport({ scale: 520 / vp0.width });
      const cv = document.createElement('canvas'); cv.width = vp.width; cv.height = vp.height;
      await p1.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
      r.thumb = cv.toDataURL('image/png');
    } catch (e) { /* pdf.js를 못 쓰면 1)의 값으로 */ }
  }
  return r;
}
const PDF_MAX = 20 * 1048576;
function pdfChecks(r) {
  const c = [];
  c.push(r.isPdf ? { k: '파일 형식', v: `PDF ${r.ver}`, ok: true }
    : { k: '파일 형식', v: 'PDF가 아닙니다', ok: false, block: true, msg: 'PDF 파일만 올릴 수 있습니다. 악보 프로그램에서 PDF로 내보낸 뒤 올려 주세요.' });
  c.push(r.bytes <= PDF_MAX ? { k: '용량', v: `${r.size} / 20 MB`, ok: true }
    : { k: '용량', v: `${r.size} — 20 MB 초과`, ok: false, block: true, msg: '20MB가 넘으면 고객이 받는 데 오래 걸립니다. 해상도를 300dpi 이하로 낮춰 다시 저장해 주세요.' });
  if (!r.isPdf) return c;
  c.push(r.enc ? { k: '암호 설정', v: '걸려 있음', ok: false, block: true, msg: '암호가 걸린 PDF에는 워터마크를 찍을 수 없습니다. 암호를 푼 원본을 올려 주세요.' }
    : { k: '암호 설정', v: '없음', ok: true });
  c.push(r.pages ? (r.pages > 30 ? { k: '면수', v: `${r.pages}면`, ok: false, msg: '30면이 넘습니다. 그대로 팔 수 있지만, 칸타타 전곡이라면 곡별로 나누는 편이 고객이 고르기 쉽습니다.' }
    : { k: '면수', v: `${r.pages}면`, ok: true })
    : { k: '면수', v: '읽지 못함 — 등록할 때 서버가 셉니다', ok: 'n' });
  if (r.paper) {
    const a4 = Math.abs(r.paper.w - 210) <= 3 && Math.abs(r.paper.h - 297) <= 3;
    const land = Math.abs(r.paper.w - 297) <= 3 && Math.abs(r.paper.h - 210) <= 3;
    c.push(a4 ? { k: '용지', v: 'A4 세로', ok: true }
      : { k: '용지', v: `${r.paper.w}×${r.paper.h}mm${land ? ' (A4 가로)' : ''}`, ok: false,
        msg: `A4 세로가 아닙니다. 고객이 A4에 뽑으면 ${r.paper.w > 210 || r.paper.h > 297 ? '줄어들어' : '여백이 커져'} 인쇄됩니다. 판매는 됩니다.` });
  } else c.push({ k: '용지', v: '읽지 못함 — 등록할 때 서버가 확인합니다', ok: 'n' });
  c.push(!r.hasFont ? { k: '글꼴', v: '글자 없음(그림으로 된 악보)', ok: true }
    : r.emb ? { k: '글꼴', v: '파일 안에 포함됨', ok: true }
    : r.objStm ? { k: '글꼴', v: '읽지 못함 — 등록할 때 서버가 확인합니다', ok: 'n' }
    : { k: '글꼴', v: '포함되지 않은 글꼴이 있음', ok: false, msg: '고객 컴퓨터에 그 글꼴이 없으면 가사 · 제목이 다른 글꼴로 보입니다. 내보낼 때 ‘글꼴 포함’을 켜 주세요.' });
  c.push({ k: '상단 여백 · 워터마크', v: '등록할 때 서버가 시험 삽입해 봅니다', ok: 'n' });
  return c;
}
async function readImage(f) {
  const url = URL.createObjectURL(f);
  const dim = await new Promise((res) => { const im = new Image(); im.onload = () => res({ w: im.naturalWidth, h: im.naturalHeight }); im.onerror = () => res(null); im.src = url; });
  return { name: f.name, url, kb: Math.round(f.size / 1024), fmt: extOf(f.name), w: dim ? dim.w : 0, h: dim ? dim.h : 0, bad: !dim };
}
async function readAudio(f) {
  const url = URL.createObjectURL(f);
  const sec = await new Promise((res) => { const a = new Audio(); a.preload = 'metadata';
    a.onloadedmetadata = () => res(a.duration); a.onerror = () => res(0); a.src = url; setTimeout(() => res(0), 4000); });
  const t = sec && isFinite(sec) ? `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, '0')}` : '길이 읽지 못함';
  return { name: f.name, url, bytes: f.size, t };
}
function adRevert(msg) { try { window.dispatchEvent(new CustomEvent('ad-revert')); } catch (e) { /* 무시 */ } adToast(msg || '마지막으로 저장한 상태로 되돌렸습니다'); }
const AD_SAVED = '저장했습니다 — 시안이라 새로고침하면 처음 값으로 돌아갑니다';
function AdToast() {
  const [t, setT] = useState(null);
  useEffect(() => {
    let timer;
    const on = (e) => {
      const d = typeof e.detail === 'string' ? { msg: e.detail } : e.detail;
      setT(d); clearTimeout(timer);
      /* 되돌릴 수 있는 알림은 조금 더 오래 둡니다 */
      timer = setTimeout(() => setT(null), d && d.act ? 6000 : 2600);
    };
    window.addEventListener('ad-toast', on);
    return () => { window.removeEventListener('ad-toast', on); clearTimeout(timer); };
  }, []);
  if (!t) return null;
  return (
    <div className="ad-toast" role="status">
      <Check size={14} /> <span>{t.msg}</span>
      {t.act && (
        <button className="ad-toast-bt" onClick={() => { t.act.run(); setT(null); }}>{t.act.label}</button>
      )}
    </div>
  );
}
/* 엑셀 다운로드 — 같은 패널의 표를 CSV(엑셀에서 열림)로 저장합니다 */
/* ── 엑셀(CSV) 다운로드 ──
   UTF-8 BOM을 앞에 붙여야 엑셀에서 한글이 깨지지 않습니다.
   adCsvRows: 데이터로 직접 만듭니다(표에 안 보이는 줄까지 들어갑니다).
   adCsv: 화면의 표를 그대로 긁습니다. */
function csvSave(rows, name, msg) {
  const body = csvText(rows);
  const blob = new Blob(['\ufeff' + body], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  const d = adNow(); const p2 = (n) => String(n).padStart(2, '0');
  a.href = URL.createObjectURL(blob);
  a.download = `${name}_${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}.csv`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  adToast(msg);
}
/* 아무 형식이나 파일로 저장합니다 (명세서 HTML 등) */
function fileSave(text, filename, mime, msg) {
  const blob = new Blob(['\ufeff' + text], { type: mime + ';charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  adToast(msg);
}
function adCsvRows(rows, name, note) {
  if (!rows || !rows.length) { adToast('다운로드할 내용이 없습니다'); return; }
  csvSave(rows, name, note || `${name}을(를) 다운로드했습니다 — 엑셀에서 열립니다`);
}
function adCsv(e, name) {
  /* 화면의 표를 그대로 긁습니다. 버튼은 반드시 그 표가 든 .ad-panel 안에 있어야 합니다 */
  const panel = e.currentTarget.closest('.ad-panel');
  const t = panel && panel.querySelector('table');
  if (!t) { adToast('다운로드할 표가 없습니다'); return; }
  const rows = [...t.querySelectorAll('tr')].map((tr) => [...tr.children].map((c) => (c.innerText || '')));
  csvSave(rows, name, `${name} ${rows.length - 1}줄을 다운로드했습니다(엑셀에서 열립니다)`);
}
/* 끌어서 순서 바꾸기 — 손잡이(⋮⋮)를 잡고 끕니다. 휴대폰은 위 · 아래 버튼을 쓰세요 */
let AD_DRAG = null;
function useDragSort(key, apply) {
  const [over, setOver] = useState(null);
  return (i) => ({
    row: {
      onDragOver: (e) => { if (AD_DRAG && AD_DRAG.key === key) { e.preventDefault(); if (over !== i) setOver(i); } },
      onDragLeave: () => setOver((v) => (v === i ? null : v)),
      onDrop: (e) => {
        e.preventDefault(); const d = AD_DRAG; AD_DRAG = null; setOver(null);
        if (!d || d.key !== key || d.i === i) return;
        apply((p) => { const n = [...p]; const [x] = n.splice(d.i, 1); n.splice(i, 0, x); return n; });
        adToast('순서를 바꿨습니다');
      },
      'data-dragover': over === i ? '1' : '0',
    },
    grip: {
      className: 'ad-grip', draggable: true, title: '끌어서 순서 바꾸기',
      onDragStart: (e) => { AD_DRAG = { key, i }; try { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(i)); } catch (x) { /* 무시 */ } },
      onDragEnd: () => { AD_DRAG = null; setOver(null); },
    },
  });
}
/* ══ 도움말 정리(2026.11) — 늘 펼쳐 두던 설명을 줄입니다 ══
   Tip: 항목 이름 옆 ? — 마우스를 올리거나 누르면 설명이 뜹니다.
   HintMore: 긴 설명은 한 줄만 보이고 ‘더보기’로 펼칩니다.
   AdNote: 화면 맨 위 안내는 첫 줄만, ‘자세히’로 펼칩니다.
   AdBox: 설명 상자는 제목만, 누르면 펼칩니다. 경고 · 오류 문구는 접지 않습니다. */
function Tip({ children }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const f = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const k = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', f); document.addEventListener('keydown', k);
    return () => { document.removeEventListener('pointerdown', f); document.removeEventListener('keydown', k); };
  }, [open]);
  return (
    <span className="ad-tip" ref={ref} data-open={open ? '1' : '0'}>
      <button type="button" className="ad-tip-b" aria-label="도움말" aria-expanded={open}
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); setOpen(!open); }}><HelpCircle size={13} /></button>
      <span className="ad-tip-p" role="tooltip">{children}</span>
    </span>
  );
}
/* 줄임(-webkit-line-clamp)은 안쪽 글자 덩어리에 걸립니다.
   바깥 상자를 재면 넘침이 잡히지 않아 ‘자세히’가 영영 나오지 않았습니다 (2026.11 수정).
   sel을 주면 그 자식을, 주지 않으면 자기 자신을 잽니다. */
function useOverflow(dep, sel) {
  const ref = useRef(null);
  const [ov, setOv] = useState(false);
  useEffect(() => {
    const host = ref.current; if (!host) return;
    const measure = () => {
      const el = (sel && host.querySelector(sel)) || host;
      setOv(el.scrollHeight > el.clientHeight + 2 || el.scrollWidth > el.clientWidth + 2);
    };
    measure();
    /* 글꼴이 늦게 올라오면 줄 수가 바뀝니다 */
    const t = setTimeout(measure, 300);
    window.addEventListener('resize', measure);
    return () => { clearTimeout(t); window.removeEventListener('resize', measure); };
  }, [dep, sel]);
  return [ref, ov];
}
function HintMore({ children, style }) {
  const [open, setOpen] = useState(false);
  const [ref, ov] = useOverflow(open);
  return (
    <div className="ad-hm" data-open={open ? '1' : '0'} style={style}>
      <p className="ad-hint" ref={ref}>{children}</p>
      {(ov || open) && <button type="button" className="ad-hm-b" onClick={() => setOpen(!open)}>{open ? '접기' : '더보기'}</button>}
    </div>
  );
}
/* 화면 맨 위 안내(page)는 2026.12부터 닫을 수 있습니다 — "안내가 너무 많다"는 피드백.
   한 번 닫으면 다음에도 닫혀 있고, 상단의 ‘안내’ 버튼으로 모두 다시 켜거나 끌 수 있습니다.
   화면 중간의 안내(page 없음)는 그 자리에서 판단에 필요한 내용이라 닫지 않습니다. */
const AD_HELP = { on: true, hid: new Set(), subs: new Set() };
try {
  const v = JSON.parse(localStorage.getItem('ja-ad-help') || 'null');
  if (v) { AD_HELP.on = v.on !== false; AD_HELP.hid = new Set(v.hid || []); }
} catch (e) { /* 저장소를 못 쓰면 늘 켜 둡니다 */ }
const helpSave = () => {
  try { localStorage.setItem('ja-ad-help', JSON.stringify({ on: AD_HELP.on, hid: [...AD_HELP.hid] })); } catch (e) { /* 무시 */ }
  AD_HELP.subs.forEach((f) => f());
};
function useAdHelp() {
  const [, bump] = useReducer((x) => x + 1, 0);
  useEffect(() => { AD_HELP.subs.add(bump); return () => { AD_HELP.subs.delete(bump); }; }, []);
  return AD_HELP;
}
function AdNote({ children, style, page }) {
  const [open, setOpen] = useState(false);
  const [ref, ov] = useOverflow(open, ':scope > span');
  const help = useAdHelp();
  const [key, setKey] = useState(null);
  useEffect(() => { if (page && !key && ref.current) setKey((ref.current.textContent || '').replace(/\s+/g, '').slice(0, 40)); });
  if (page && (!help.on || (key && help.hid.has(key)))) return null;
  return (
    <div className="ad-note ad-note-c" data-open={open ? '1' : '0'} style={style}>
      <div className="ad-note-in" ref={ref}>{children}</div>
      {(ov || open) && <button type="button" className="ad-hm-b" onClick={() => setOpen(!open)}>{open ? '접기' : '자세히'}</button>}
      {page && <button type="button" className="ad-note-x" aria-label="이 안내 닫기" title="이 안내 닫기 — 상단 ‘안내’ 버튼으로 다시 켤 수 있습니다"
        onClick={() => { if (key) { AD_HELP.hid.add(key); helpSave(); } }}><X size={13} /></button>}
    </div>
  );
}
/* ══════════ 해야 할 일 띠 ══════════
   대표님 피드백(2026.11): "올릴 게 너무 많아 어렵다".
   그래서 화면 맨 위에 '이것만 하면 판다'를 먼저 보여 주고, 나머지는 접어 둡니다.
   칸을 누르면 그 자리로 데려갑니다. */
function AdSteps({ items, note }) {
  const done = items.filter((x) => x.ok).length;
  const jump = (k) => {
    const el = document.getElementById(k);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.classList.add('is-point');
    setTimeout(() => el.classList.remove('is-point'), 1400);
  };
  return (
    <div className="ad-steps" data-all={done === items.length ? '1' : '0'}>
      <div className="ad-steps-h">
        <b>{done === items.length
          ? '다 채우셨습니다 — 아래 ‘판매 시작’을 누르시면 됩니다'
          : `이 ${items.length}가지만 채우면 판매를 시작할 수 있습니다`}</b>
        <span>{done} / {items.length}</span>
      </div>
      <div className="ad-steps-l">
        {items.map((x) => (
          <button key={x.k} data-ok={x.ok ? '1' : '0'} onClick={() => jump(x.k)}>
            <i>{x.ok ? <Check size={11} /> : null}</i>
            <span>{x.n}</span>
          </button>
        ))}
      </div>
      {note && <p className="ad-steps-n">{note}</p>}
    </div>
  );
}

/* ══════════ 접어 두는 묶음 ══════════
   지금 안 해도 되는 항목은 기본으로 접습니다. 몇 개가 들어 있는지 미리 알려 줍니다. */
function AdFold({ title, note, children, init = false }) {
  const [open, setOpen] = useState(init);
  return (
    <div className="ad-fold" data-open={open ? '1' : '0'}>
      <button className="ad-fold-h" onClick={() => setOpen(!open)} aria-expanded={open}>
        <i>{open ? <ChevronUp size={13} /> : <ChevronDown size={13} />}</i>
        <b>{title}</b>
        <span>{note}</span>
      </button>
      {open && <div className="ad-fold-b">{children}</div>}
    </div>
  );
}

/* ══════════ 막대 그래프 ══════════
   라이브러리 없이 SVG로 직접 그립니다. 가로(h)는 사람 · 곡처럼 이름이 긴 항목에,
   세로(v)는 월 · 날짜처럼 순서가 있는 항목에 씁니다. */
function AdBars({ data, dir = 'v', unit = '원', fmt, max, note }) {
  const f = fmt || ((x) => x.toLocaleString());
  const top = max || Math.max(1, ...data.map((d) => d.v));
  if (dir === 'h') {
    return (
      <div className="ad-bars-h">
        {data.map((d) => (
          <div className="ad-barh" key={d.n}>
            <span className="ad-barh-n" title={d.n}>{d.n}</span>
            <span className="ad-barh-t">
              <i style={{ width: Math.max(2, (d.v / top) * 100) + '%', background: d.c || 'var(--pt)' }} />
            </span>
            <b className="ad-barh-v">{f(d.v)}{unit}</b>
          </div>
        ))}
        {note && <p className="ad-bars-note">{note}</p>}
      </div>
    );
  }
  return (
    <div className="ad-bars-v">
      <div className="ad-barv-wrap">
        {data.map((d) => (
          <div className="ad-barv" key={d.n}>
            <b>{f(d.v)}</b>
            <span className="ad-barv-t">
              <i style={{ height: Math.max(2, (d.v / top) * 100) + '%', background: d.c || 'var(--pt)' }} />
            </span>
            <span className="ad-barv-n">{d.n}</span>
          </div>
        ))}
      </div>
      {note && <p className="ad-bars-note">{note}</p>}
    </div>
  );
}

function AdBox({ children, style, ...rest }) {
  /* 경고 상자(data-k="warn")는 접지 않습니다 — 되돌릴 수 없는 동작 앞에서 바로 읽혀야 합니다 */
  const warn = rest['data-k'] === 'warn';
  const [open, setOpen] = useState(warn);
  if (warn) return <div className="ad-mbox" data-k="warn" style={style}>{children}</div>;
  const arr = React.Children.toArray(children);
  const head = arr[0]; const body = arr.slice(1);
  return (
    <div className="ad-mbox ad-mbox-c" data-open={open ? '1' : '0'} style={style}>
      <button type="button" className="ad-mbox-h" aria-expanded={open} onClick={() => setOpen(!open)}>
        {head}<span className="ad-mbox-t">{open ? '접기' : '자세히'}{open ? <ChevronUp size={12} /> : <ChevronDown size={12} />}</span>
      </button>
      {open && body}
    </div>
  );
}

/* 고르기 버튼 — 누르면 바뀌는 버튼 묶음(하나 또는 여러 개) */
function SegPick({ opts, init, multi = false, onPick }) {
  const [v, setV] = useState(init);
  const on = (o) => (multi ? v.includes(o) : v === o);
  const pick = (o) => {
    const n = multi ? (v.includes(o) ? v.filter((x) => x !== o) : [...v, o]) : o;
    setV(n); if (onPick) onPick(n);
  };
  return (
    <div className="ad-seg">
      {opts.map((o) => <button key={o} data-on={on(o) ? '1' : '0'} aria-pressed={on(o)} onClick={() => pick(o)}>{o}</button>)}
    </div>
  );
}
function CheckTog({ init = true, children, onPick, disabled }) {
  const [on, setOn] = useState(init);
  return (
    <button className="ad-check" data-on={on ? '1' : '0'} aria-pressed={on} disabled={disabled}
      onClick={() => { const n = !on; setOn(n); if (onPick) onPick(n); }}>
      <i>{on && <Check size={10} />}</i>{children}
    </button>
  );
}

function HomeEditor({ onHero }) {
  /* 바로 찾기 둘째 줄에 어떤 조건 칩을 둘지 — 고객 화면이 이 설정을 그대로 씁니다 */
  const [quick, setQuick] = useState(() => QUICK_CANDIDATES.filter((c) => c.on).map((c) => c.v));
  const quickOn = (v) => quick.includes(v);
  const quickToggle = (c) => setQuick((q) => {
    if (q.includes(c.v)) return q.filter((x) => x !== c.v);
    if (q.length >= QUICK_MAX) { adToast(`조건 칩은 ${QUICK_MAX}개까지입니다 — 하나를 끄고 켜 주세요`); return q; }
    return [...q, c.v];
  });
  const [blocks, setBlocks] = useState([
    { k: 'hero', n: '메인 배너', d: '첫 화면 큰 배너 · 최대 5장', on: true, fixed: true },
    /* 예전에는 절기 선택이 메인 배너에 묶여 있어 끌 수 없었습니다. 따로 뺐습니다. */
    { k: 'pick', n: '바로 찾기', d: '예배는 자동 · 조건은 고른 것만 · 곡 수 자동 · 두 줄', on: true },
    { k: 'welcome', n: '재방문 인사', d: '로그인한 회원에게만 노출', on: true },
    /* D-day · 그 절기 컬렉션을 한 블록으로 합쳤습니다. 절기 순위(지난 시즌)는 홈에 순위가 너무 많아져 뺐습니다(2026.11) —
       순위는 아래 '베스트 순위' 하나만 둡니다. */
    { k: 'up', n: '중앙아트 추천', d: '컬렉션 하나 · 가까운 절기면 남은 날도', on: true },   /* 12/24 — 전 이름: 이번 절기 준비 */
    /* 새 곡을 순위보다 위에 — 순위만 이어지지 않게, 새로 나온 악보를 먼저 보여줍니다(2026.11) */
    { k: 'new', n: '새로 올라온 곡', d: '‘new’ 표시를 켠 곡 중 최근 등록순 4곡', on: true },
    { k: 'best', n: '베스트 순위', d: '최근 판매량 기준 자동 집계', on: true },
    { k: 'books', n: '곡집으로 찾기', d: '노출할 곡집 선택', on: true },
  ]);
  const [open, setOpen] = useState('hero');
  /* 절기 목록·이름은 악보 › 분류 > 절기에서 옵니다. 여기서는 날짜만 확인합니다. */
  const [seasons, setSeasons] = useState(SEASON_DATA.filter((x) => x.date)
    .map(({ n, date, on }) => ({ n, date, on })));
  /* 고객 시안 HOME_LAYOUT.books와 같은 목록·같은 순서 */
  const [pickBooks, setPickBooks] = useState(['중앙성가 52집', '갈보리 고난주간 칸타타',
    '새벽의 노래 부활절 칸타타', '기쁨의 소식 3 Good News Vol. 3']);
  const [bookAdd, setBookAdd] = useState(false);
  const dBlk = useDragSort('home-blocks', setBlocks);
  const dBook = useDragSort('home-books', setPickBooks);

  const move = (i, dir) => setBlocks((p) => {
    const n = [...p]; const j = i + dir;
    if (j < 0 || j >= n.length) return p;
    [n[i], n[j]] = [n[j], n[i]]; return n;
  });
  const toggle = (k) => setBlocks((p) => p.map((b) => (b.k === k ? { ...b, on: !b.on } : b)));

  /* 오늘 기준으로 계산합니다. (예전에는 2026-08-20이 박혀 있었습니다) */
  const today = adNow(); today.setHours(0, 0, 0, 0);
  /* 'YYYY-MM-DD'를 현지 자정으로 — UTC로 읽으면 한국에서 하루가 어긋납니다 */
  const localDay = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const nextSeason = seasons.filter((s) => s.on && localDay(s.date) >= today)
    .map((s) => {
      const days = Math.round((localDay(s.date) - today) / 864e5);
      return { ...s, days, w: Math.ceil(days / 7) };
    })
    .sort((a, b) => a.days - b.days)[0];

  /* 베스트 집계 — 직전 주일 기준, 3개월 */
  const lastSun = new Date(today); lastSun.setDate(today.getDate() - today.getDay());
  const nextSun = new Date(lastSun); nextSun.setDate(lastSun.getDate() + 7);
  const from3m = new Date(lastSun); from3m.setMonth(lastSun.getMonth() - 3);  // 고객 화면 bestMeta와 같은 계산
  const md = (d) => `${d.getMonth() + 1}월 ${d.getDate()}일`;

  /* ── 이번 절기 준비 · 작년 순위 ── 고객 시안 BEST_RULE과 같은 값 */
  const [homeFrom, setHomeFrom] = useState({ '성탄절': 16, '부활절': 20 });  // 고객 BEST_RULE.homeFrom
  /* 추천 블록 — 남은 날 보이기 · 어떤 컬렉션(12/24). 「홈 화면에 반영」을 누르면 같은 브라우저의 고객 홈에 나옵니다 */
  const [reco, setRecoV] = useState(recoLoad); const setReco = (k, v) => setRecoV((p) => ({ ...p, [k]: v }));
  const recoColls = COLLS.filter((c) => collSt(c) === '공개중' && c.codes.length);
  const recoNow = recoPick(reco, recoColls, nextSeason && nextSeason.w <= (homeFrom[nextSeason.n] || 12) ? { k: nextSeason.n } : null);
  /* 베스트 순위 — 고른 값이 아래 '고객 화면에 이렇게 표시됩니다'에 그대로 반영됩니다 */
  const [bestRange, setBestRange] = useState(ADCFG.bestRange);
  const [bestN, setBestN] = useState(ADCFG.bestN);
  const [bestCycle, setBestCycle] = useState(ADCFG.bestCycle);
  const bestFrom = (() => {
    const d = new Date(lastSun);
    if (bestRange === '최근 1개월') d.setMonth(d.getMonth() - 1);
    else if (bestRange === '최근 1년') d.setFullYear(d.getFullYear() - 1);
    else d.setMonth(d.getMonth() - 3);
    return d;
  })();

  /* ── 검색어 ──
     추천 검색어는 사람이 고릅니다 — "무엇을 팔고 싶은가"이므로.
     인기 검색어는 집계합니다 — "무엇을 찾았는가"이므로.
     둘을 섞으면 절기가 지나도 지난 검색어가 위에 남습니다. */
  const [sug, setSug] = useState([
    { t: '성탄 칸타타', from: '2026-10-01', to: '2026-12-25' },
    { t: '대림절', from: '2026-11-01', to: '2026-12-24' },
    { t: '촛불예배', from: '2026-11-15', to: '2026-12-25' },
    { t: '무반주', from: '', to: '' },
    { t: 'SAB', from: '', to: '' },
    { t: '중앙성가 52집', from: '', to: '' },
    { t: '송구영신', from: '2026-12-01', to: '2026-12-31' },
    { t: '부활절', from: '2027-01-20', to: '2027-03-28' },
    { t: '부활절 칸타타', from: '2027-01-01', to: '2027-03-28' },
    { t: '사순절', from: '2027-01-15', to: '2027-03-27' },
    { t: '고난주간', from: '2027-01-20', to: '2027-03-26' },
    { t: '종려주일', from: '2027-01-20', to: '2027-03-21' },
  ]);
  const [sugNew, setSugNew] = useState('');
  const [ban, setBan] = useState(['테스트', 'asdf', '무료 다운로드']);
  const [banNew, setBanNew] = useState('');
  const [hot, setHot] = useState({ every: '1시간', range: '최근 7일', n: '10개' });
  /* toISOString()은 UTC라 한국 새벽 0~9시에는 전날 날짜가 나옵니다 */
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const liveSug = sug.filter((x) => (!x.from || x.from <= iso(today)) && (!x.to || x.to >= iso(today)));
  const moveSug = (i, dir) => setSug((p) => {
    const n = [...p]; const j = i + dir;
    if (j < 0 || j >= n.length) return p;
    [n[i], n[j]] = [n[j], n[i]]; return n;
  });

  return (
    <>
      <AdNote page>
        <AlertCircle size={14} />
        <span>
          <b>홈 화면에 무엇을 어떤 순서로 보여줄지 여기서 정합니다.</b> 순서를 바꾸거나 꺼두면
          고객 화면에 즉시 반영됩니다. 오른쪽 미리보기로 결과를 확인하실 수 있습니다.
        </span>
      </AdNote>

      <div className="ad-home">
        {/* 좌: 블록 편집 */}
        <div className="ad-blocks">
          {blocks.map((b, i) => (
            <div className="ad-blk" key={b.k} data-off={b.on ? '0' : '1'}
              data-open={open === b.k ? '1' : '0'} {...dBlk(i).row}>
              <div className="ad-blk-h" {...(['welcome', 'new'].includes(b.k) ? {} : headGo(() => setOpen(open === b.k ? null : b.k)))}>
                <span {...dBlk(i).grip}><GripVertical size={15} /></span>
                <div className="ad-blk-n">
                  <b>{b.n}</b>
                  <span>{b.d}</span>
                </div>
                <div className="ad-blk-a">
                  {b.fixed && <span className="ad-fixed">고정</span>}
                  <button className="ad-blk-x" onClick={() => move(i, -1)} disabled={i === 0} aria-label="위로">
                    <ChevronUp size={14} />
                  </button>
                  <button className="ad-blk-x" onClick={() => move(i, 1)} disabled={i === blocks.length - 1} aria-label="아래로">
                    <ChevronDown size={14} />
                  </button>
                  <button className="ad-tog" data-on={b.on ? '1' : '0'}
                    onClick={() => toggle(b.k)} aria-label={b.on ? '숨기기' : '노출하기'} />
                  {['welcome', 'new'].includes(b.k) ? (
                    <span className="ad-auto" title="설정할 항목이 없습니다 — 자동으로 채워집니다">자동</span>
                  ) : (
                    <button className="ad-set" data-on={open === b.k ? '1' : '0'} onClick={() => setOpen(open === b.k ? null : b.k)}
                      aria-expanded={open === b.k} aria-label={`${b.n} 설정 ${open === b.k ? '접기' : '펼치기'}`}>
                      {open === b.k ? <><ChevronUp size={13} /> 접기</> : <><Pencil size={12} /> 설정</>}
                    </button>
                  )}
                </div>
              </div>

              {open === b.k && (
                <div className="ad-blk-b">
                  {b.k === 'hero' && (
                    <>
                      <HintMore style={{ marginTop: 0, marginBottom: 12 }}>
                        첫 화면 큰 배너입니다. 이미지를 올리거나 색 배경에 문구만 넣을 수 있고,
                        노출 기간을 정해두면 그 기간에만 나타납니다.
                      </HintMore>
                      <div className="ad-picks" style={{ marginBottom: 10 }}>
                        {HERO_BANNERS.map((x, i) => (
                          <button className="ad-pick ad-pick-go" key={x.id} onClick={() => onHero(x.id)}>
                            <span className="ad-pick-n">{String(i + 1).padStart(2, '0')}</span>
                            <b>{x.t1} {x.t2}</b>
                            <span>{heroState(x)[1] === 'live' ? '' : `${heroState(x)[0]} · `}{x.open} ~ {x.close || '기한 없음'}</span>
                            <em><Pencil size={11} /> 수정</em>
                          </button>
                        ))}
                      </div>
                      <button className="ad-bt ad-bt-p" onClick={() => onHero(null)}>
                        <Pencil size={13} /> 배너 관리하기
                      </button>
                      <HintMore>
                        배너 아래 한 줄짜리 바로가기는 <b>‘바로 찾기’</b> 블록에서 따로 켜고 끕니다.
                      </HintMore>
                    </>
                  )}
                  {b.k === 'pick' && (
                    <>
                      <HintMore style={{ marginTop: 0, marginBottom: 12 }}>
                        <b>뭘 찾을지 아는 분이 바로 가는 입구</b>입니다.
                        누르면 분류와 상관없이 그 절기 악보를 전부 보여줍니다.
                        곡 수는 등록된 악보의 절기 값으로 자동 계산됩니다.
                      </HintMore>
                      <AdBox style={{ marginBottom: 12 }}>
                        <b>남은 주 수는 여기 표시하지 않습니다</b>
                        <p>
                          남은 주 수는 바로 아래 <b>‘중앙아트 추천’</b>이 말합니다.
                          두 곳에서 같은 숫자를 보여주면 중복으로 읽힙니다.
                        </p>
                      </AdBox>
                      <div className="ad-row">
                        <span className="ad-lb">첫째 줄 · 예배로
                          <Tip>절기는 따로 고르지 않습니다 — 등록된 악보의 절기 값에서 자동으로 만들어지고, 곡이 0곡인 절기는 고객 화면에 나오지 않습니다. 절기 날짜는 설정 &gt; 절기에서 바꿉니다.</Tip></span>
                        <div><em className="ad-hint">자동입니다 — 악보에 들어 있는 절기가 곡 수와 함께 나옵니다. 0곡인 절기는 숨깁니다.</em></div>
                      </div>
                      <div className="ad-row">
                        <span className="ad-lb">둘째 줄 · 조건으로
                          <Tip>누르면 켜고 끕니다. 켜진 것만 고객 화면에 나오고, 곡이 0곡인 조건은 켜 두어도 숨깁니다.</Tip></span>
                        <div>
                          {['편성', '반주', '난이도'].map((g) => (
                            <div className="ad-qk" key={g}>
                              <span className="ad-qk-g">{g}</span>
                              <div className="ad-qk-l">
                                {QUICK_CANDIDATES.filter((c) => c.g === g).map((c) => (
                                  <button key={c.v} className="ad-qk-b" data-on={quickOn(c.v) ? '1' : '0'}
                                    aria-pressed={quickOn(c.v)} onClick={() => quickToggle(c)}>
                                    {quickOn(c.v) && <Check size={11} />}{c.n}
                                  </button>
                                ))}
                              </div>
                            </div>
                          ))}
                          <em className="ad-hint">
                            지금 <b>{quick.length}개</b> 켜져 있습니다 (최대 {QUICK_MAX}개).
                            고객 화면에는 켠 순서대로 나오고, 맨 끝에 <b>‘조건 더 보기’</b>가 붙어 나머지 조건을 전부 고를 수 있습니다.
                          </em>
                        </div>
                      </div>
                      <HintMore>
                        <b>지휘자가 실제로 묻는 말을 칩으로 두세요.</b>
                        “반주자가 없다”(무반주) · “남자가 적다”(혼성 3부) · “처음 맡았다”(쉬운 곡)처럼
                        한 번에 누를 수 있는 것이 좋은 칩입니다.
                        여기 없는 조건은 고객이 <b>‘조건 더 보기’</b>로 갑니다 — 그래서 칩을 늘리지 않아도 전부에 닿습니다.
                        오픈 후 이 블록 클릭이 적다면 꺼두셔도 됩니다.
                      </HintMore>
                    </>
                  )}
                  {b.k === 'up' && (
                    <>
                      <div className="ad-row">
                        <span className="ad-lb">어떤 컬렉션<Tip>자동은 가까운 절기의 컬렉션을, 없으면 컬렉션 목록 맨 위의 것을 겁니다. 하나를 고르면 바꿀 때까지 그 컬렉션이 나옵니다.</Tip></span>
                        <div><select className="ad-in" aria-label="추천 블록에 걸 컬렉션" value={recoColls.some((c) => c.id === reco.coll) ? reco.coll : ''} onChange={(e) => setReco('coll', e.target.value)}>
                          <option value="">자동 — 가까운 절기 먼저, 없으면 목록 맨 위</option>
                          {recoColls.map((c) => <option key={c.id} value={c.id}>{c.ko} · {c.codes.length}곡</option>)}
                        </select></div>
                      </div>
                      <div className="ad-row">
                        <span className="ad-lb">남은 날<Tip>「부활절까지 94일」처럼 큰 숫자를 보입니다. 끄면 그 자리에 컬렉션 제목과 악보가 나옵니다. 절기가 멀거나 다른 컬렉션을 걸어 두면 저절로 컬렉션 소개로 바뀝니다.</Tip></span>
                        <div className="ad-seg">{[[true, '보이기'], [false, '끄기']].map(([v, n]) => <button key={n} data-on={reco.dday === v ? '1' : '0'} aria-pressed={reco.dday === v} onClick={() => setReco('dday', v)}>{n}</button>)}</div>
                      </div>
                      <AdBox style={{ marginBottom: 12 }}>
                        <b>고객 홈에는 {recoNow.left === 'days' ? `「${nextSeason.n}까지 ${nextSeason.days}일」${recoNow.coll ? `과 「${recoNow.coll.ko}」의 곡이` : '만'} 나옵니다` : recoNow.left ? `「${recoNow.coll.ko}」 소개와 곡이 나옵니다` : '이 블록이 나오지 않습니다 — 공개중인 컬렉션이 없습니다'}</b>
                        <p>곡은 컬렉션에 담긴 순서로 앞의 4곡입니다. 바꾸려면 악보 › 컬렉션에서 곡 순서를 옮겨 주세요. <a className="ad-bt ad-bt-sm" href="sheet.html?home=a" target="_blank" rel="noopener noreferrer">고객 홈 보기</a></p>
                      </AdBox>
                      <div className="ad-row">
                        <span className="ad-lb">절기 날짜<Tip>부활절은 해마다 날짜가 바뀝니다. 연말에 다음 해 날짜를 한 번 확인해 주세요.</Tip></span>
                        <div>
                          {seasons.map((x) => (
                            <div className="ad-2" key={x.n} style={{ marginBottom: 8 }}>
                              <span className="ad-fixtx" title="절기 이름은 악보 › 분류 > 절기에서 바꿉니다">{x.n}</span>
                              <input className="ad-in" type="date" value={x.date} aria-label={`${x.n} 날짜`}
                                onChange={(e) => setSeasons((p) => p.map((y) => (y.n === x.n ? { ...y, date: e.target.value } : y)))} />
                            </div>
                          ))}
                        </div>
                      </div>
                      <div className="ad-sep" />
                      <div className="ad-row">
                        <span className="ad-lb">남은 날을 보일 때</span>
                        <div className="ad-2">
                          {Object.entries(homeFrom).map(([k, w]) => (
                            <label className="ad-unit" key={k}>
                              <span>{k}</span>
                              <input className="ad-in ad-in-sm" type="number" min="2" max="30" value={w}
                                onChange={(e) => setHomeFrom((p) => ({ ...p, [k]: +e.target.value }))} />
                              <em>주 전부터</em>
                            </label>
                          ))}
                        </div>
                      </div>
                      <p className="ad-hint" style={{ marginTop: 0 }}>
                        너무 일찍 띄우면 ‘성탄절까지 27주’ 같은 소음이 됩니다. 기간 밖에는 남은 날 대신 컬렉션 소개가 나옵니다.
                        {nextSeason && <> 지금은 <b>{nextSeason.n} {nextSeason.w}주 전</b>이라
                          {nextSeason.w <= (homeFrom[nextSeason.n] || 12) ? ' 보일 때입니다.' : ' 아직 보일 때가 아닙니다.'}</>}
                      </p>
                    </>
                  )}
                  {b.k === 'welcome' && (
                    <p className="ad-hint" style={{ margin: 0 }}>
                      로그인한 회원에게 <b>“○○님, 악보 N곡이 악보함에 있습니다”</b>가 표시되고
                      악보함 바로가기가 붙습니다. 별도 설정 항목은 없습니다.
                    </p>
                  )}

                  {b.k === 'best' && (
                    <>
                      <HintMore style={{ marginTop: 0, marginBottom: 12 }}>
                        판매량 기준으로 <b>자동 집계</b>됩니다. 곡을 직접 고르실 필요가 없습니다.
                      </HintMore>
                      <div className="ad-row">
                        <span className="ad-lb">집계 기간</span>
                        <SegPick opts={['최근 1개월', '최근 3개월', '최근 1년']} init={bestRange}
                          onPick={(v) => { setBestRange(v); setAdCfg({ bestRange: v }); }} />
                      </div>
                      <div className="ad-row">
                        <span className="ad-lb">노출 개수</span>
                        <SegPick opts={['3곡', '5곡', '10곡']} init={bestN}
                          onPick={(v) => { setBestN(v); setAdCfg({ bestN: v }); }} />
                      </div>
                      <div className="ad-row">
                        <span className="ad-lb">갱신 주기</span>
                        <SegPick opts={['매일', '매주 주일', '매월 1일']} init={bestCycle}
                          onPick={(v) => { setBestCycle(v); setAdCfg({ bestCycle: v }); }} />
                      </div>
                      <AdBox style={{ marginBottom: 0 }}>
                        <b>고객 화면에 이렇게 표시됩니다</b>
                        <p>
                          <b>성가대가 많이 부른 곡 {bestN}</b><br />
                          {bestFrom.getFullYear()}년 {md(bestFrom)} ~ {md(lastSun)} 판매 부수 기준 · {md(lastSun)} 집계<br />
                          “순위는 <b>{bestCycle}</b>에 새로 집계되며, 다음 갱신은{' '}
                          {bestCycle === '매일' ? '내일' : bestCycle === '매월 1일' ? '다음 달 1일' : `${md(nextSun)} 주일`}입니다.”
                        </p>
                      </AdBox>
                      <HintMore>
                        <b>집계 기간과 갱신일은 고객 화면에 그대로 노출됩니다.</b>{' '}
                        오픈 직후에는 표본이 적어 순위가 흔들리므로, 판매가 쌓일 때까지
                        <b> 최근 1년</b>으로 두시거나 이 블록을 꺼두셔도 됩니다.
                      </HintMore>

                    </>
                  )}
                  {b.k === 'books' && (
                    <>
                      <p className="ad-hint" style={{ marginTop: 0, marginBottom: 12 }}>
                        홈에 노출할 곡집을 <b>4개</b>까지 고르세요.
                      </p>
                      <div className="ad-picks">
                        {pickBooks.map((bk, bi) => (
                          <div className="ad-pick" key={bk} {...dBook(bi).row}>
                            <span {...dBook(bi).grip}><GripVertical size={14} /></span>
                            <b>{bk}</b>
                            <button onClick={() => setPickBooks((p) => p.filter((x) => x !== bk))}
                              aria-label="빼기"><X size={13} /></button>
                          </div>
                        ))}
                      </div>
                      {bookAdd ? (
                        <div className="ad-addpick">
                          <select className="ad-in" defaultValue="" onChange={(e) => { if (e.target.value) { setPickBooks((p) => [...p, e.target.value]); setBookAdd(false); adToast('곡집을 추가했습니다'); } }}>
                            <option value="">추가할 곡집을 고르세요</option>
                            {BOOK_DATA.map((x) => x.n).filter((n) => !pickBooks.includes(n)).map((n) => <option key={n}>{n}</option>)}
                          </select>
                          <button className="ad-bt" onClick={() => setBookAdd(false)}>취소</button>
                        </div>
                      ) : (
                        <button className="ad-add" style={{ marginTop: 8 }} disabled={pickBooks.length >= 4}
                          onClick={() => setBookAdd(true)}>
                          <Plus size={13} /> {pickBooks.length >= 4 ? '4개까지입니다 — 하나를 빼고 추가하세요' : '곡집 추가'}
                        </button>
                      )}
                    </>
                  )}

                  {b.k === 'new' && (
                    <p className="ad-hint" style={{ margin: 0 }}>
                      최근 등록한 악보가 자동으로 노출됩니다. 순서를 직접 정하실 필요가 없습니다.
                    </p>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>

        {/* 우: 미리보기 */}
        <div className="ad-pv">
          <div className="ad-pv-h">
            <b><Eye size={13} /> 고객 화면 미리보기</b>
            <span>순서·노출이 그대로 반영됩니다</span>
          </div>
          <div className="ad-pv-frame">
            <div className="ad-pv-bar">
              <i /><i /><i />
              <span>sheet.joongangart.co.kr</span>
            </div>
            <div className="ad-pv-body">
              {blocks.filter((b) => b.on).map((b) => {
                if (b.k === 'hero') {
                  const hs = HERO_BANNERS.filter((x) => heroState(x)[1] === 'live');
                  return (
                    <div className="ad-mini" data-k="hero" data-tone={hs[0] ? hs[0].tone : ''} key={b.k}>
                      <b>{hs[0] ? <>{hs[0].t1}<br />{hs[0].t2}</> : '노출 중인 배너가 없습니다 — 배너 칸이 빠집니다'}</b>
                      <div className="ad-mini-tabs">{hs.map((x, n) => <i key={x.id} data-on={n ? '0' : '1'}>{(/「(.+?)」/.exec(x.t1 + x.t2) || [])[1] || x.cta || x.alt}</i>)}</div>
                    </div>
                  );
                }
                if (b.k === 'pick') return (
                  <div className="ad-mini" key={b.k}>
                    <b>바로 찾기</b>
                    <div className="ad-mini-chips">
                      <i>부활절</i><i>성탄절</i><i>일반예배</i>
                    </div>
                    <div className="ad-mini-chips">
                      {QUICK_CANDIDATES.filter((c) => quick.includes(c.v)).slice(0, 4).map((c) => <i key={c.v}>{c.n}</i>)}
                      {quick.length > 4 && <i>+{quick.length - 4}</i>}
                      <i data-k="more">조건 더 보기</i>
                    </div>
                  </div>
                );
                if (b.k === 'up') return (
                  <div className="ad-mini" data-k="up" key={b.k}>
                    {recoNow.left === 'days' ? <><div><b>{nextSeason.n}까지</b><strong>{nextSeason.days}<small>일</small></strong></div>
                      {recoNow.coll && <ul><li>{recoNow.coll.ko}</li>{recoNow.coll.codes.slice(0, 3).map((c) => <li key={c} />)}</ul>}</>
                      : recoNow.left ? <><div className="ad-mini-c" data-tone={recoNow.coll.tone}><b>{recoNow.coll.ko}</b><span>{recoNow.coll.codes.length}곡</span></div><ul>{recoNow.coll.codes.slice(0, 4).map((c) => <li key={c} />)}</ul></>
                        : <div><b>공개중인 컬렉션이 없어 나오지 않습니다</b></div>}
                  </div>
                );
                if (b.k === 'welcome') return (
                  <div className="ad-mini" key={b.k}>
                    <b>김도윤님, 다시 오셨네요</b>
                    <span>구매하신 악보 3곡이 악보함에 있습니다.</span>
                  </div>
                );
                if (b.k === 'best') return (
                  <div className="ad-mini" key={b.k}>
                    <b>성가대가 많이 부른 곡</b>
                    <span>{bestRange} · 상위 {bestN} · {bestCycle} 갱신</span>
                    <div className="ad-mini-best"><i>1</i><ul><li>2</li><li>3</li><li>4</li><li>5</li></ul></div>
                  </div>
                );
                if (b.k === 'books') return (
                  <div className="ad-mini" key={b.k}>
                    <b>곡집으로 찾기</b>
                    <span>{pickBooks.length}개 노출</span>
                    <div className="ad-mini-row">
                      {pickBooks.map((x) => <i key={x}>{x.slice(0, 6)}</i>)}
                    </div>
                  </div>
                );
                return (
                  <div className="ad-mini" key={b.k}>
                    <b>새로 올라온 곡</b>
                    <span>‘new’ 켠 곡 중 최근 4곡</span>
                    <div className="ad-mini-row"><i /><i /><i /><i /></div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* ── 검색어 ──
          홈의 블록이 아니라 검색창을 누르면 펼쳐지는 패널이라 순서 목록과 따로 둡니다. */}
      <div className="ad-panel ad-srchset">
        <div className="ad-ph">
          <div><b>검색어</b><span>검색창을 누르면 펼쳐지는 패널의 내용을 정합니다</span></div>
        </div>
        <div className="ad-srchset-b">

          <div className="ad-srchset-col">
            <div className="ad-srchset-h">
              <b>추천 검색어</b><span className="ad-tagm">직접 고름</span>
            </div>
            <HintMore style={{ marginTop: 0 }}>
              <b>무엇을 앞에 내세울지</b>를 정하는 자리라 집계하지 않고 직접 고릅니다.
              기간을 정해두면 그 기간에만 나타나므로, 절기가 바뀔 때마다 지우고 넣을 필요가 없습니다.
            </HintMore>
            <div className="ad-sug">
              {sug.map((x, i) => {
                const live = liveSug.includes(x);
                return (
                  <div className="ad-sug-r" key={x.t} data-live={live ? '1' : '0'}>
                    <div className="ad-sug-o">
                      <button onClick={() => moveSug(i, -1)} disabled={i === 0} aria-label="위로"><ChevronUp size={12} /></button>
                      <button onClick={() => moveSug(i, 1)} disabled={i === sug.length - 1} aria-label="아래로"><ChevronDown size={12} /></button>
                    </div>
                    <b>{x.t}</b>
                    <input type="date" className="ad-in ad-in-sm" value={x.from}
                      aria-label={`${x.t} 시작일`}
                      onChange={(e) => setSug((p) => p.map((y) => (y === x ? { ...y, from: e.target.value } : y)))} />
                    <span className="ad-sug-sep">~</span>
                    <input type="date" className="ad-in ad-in-sm" value={x.to}
                      aria-label={`${x.t} 종료일`}
                      onChange={(e) => setSug((p) => p.map((y) => (y === x ? { ...y, to: e.target.value } : y)))} />
                    <em>{live ? '노출 중' : (x.from > iso(today) ? '예정' : '종료')}</em>
                    <button className="ad-sug-x" onClick={() => setSug((p) => p.filter((y) => y !== x))}
                      aria-label={`${x.t} 삭제`}><X size={13} /></button>
                  </div>
                );
              })}
            </div>
            <div className="ad-sug-add">
              <input className="ad-in" placeholder="검색어 추가" value={sugNew}
                onChange={(e) => setSugNew(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && sugNew.trim()) {
                  setSug((p) => [...p, { t: sugNew.trim(), from: '', to: '' }]); setSugNew(''); } }} />
              <button className="ad-bt" disabled={!sugNew.trim()}
                onClick={() => { setSug((p) => [...p, { t: sugNew.trim(), from: '', to: '' }]); setSugNew(''); }}>
                <Plus size={13} /> 추가
              </button>
            </div>
            <p className="ad-hint">
              지금 노출 중 <b>{liveSug.length}개</b> · 고객 화면에는 위에서부터 <b>최대 9개</b>까지 보입니다.
              기간을 비워두면 계속 노출됩니다.
            </p>
          </div>

          <div className="ad-srchset-col">
            <div className="ad-srchset-h">
              <b>인기 검색어</b><span className="ad-taga">자동 집계</span>
            </div>
            <HintMore style={{ marginTop: 0 }}>
              고객이 실제로 검색한 말을 세어서 순위를 냅니다.
              <b> 목록을 직접 고치지 않습니다</b> — 고치면 ‘인기’가 아니게 됩니다.
            </HintMore>
            <div className="ad-row">
              <span className="ad-lb">집계 주기</span>
              <div className="ad-seg">
                {['1시간', '하루'].map((v) => (
                  <button key={v} data-on={hot.every === v ? '1' : '0'}
                    onClick={() => setHot((p) => ({ ...p, every: v }))}>{v}</button>
                ))}
              </div>
            </div>
            <div className="ad-row">
              <span className="ad-lb">집계 기간</span>
              <div className="ad-seg">
                {['최근 1일', '최근 7일', '최근 30일'].map((v) => (
                  <button key={v} data-on={hot.range === v ? '1' : '0'}
                    onClick={() => setHot((p) => ({ ...p, range: v }))}>{v}</button>
                ))}
              </div>
            </div>
            <div className="ad-row">
              <span className="ad-lb">노출 개수</span>
              <div className="ad-seg">
                {['5개', '10개'].map((v) => (
                  <button key={v} data-on={hot.n === v ? '1' : '0'}
                    onClick={() => setHot((p) => ({ ...p, n: v }))}>{v}</button>
                ))}
              </div>
            </div>

            <div className="ad-srchset-h" style={{ marginTop: 18 }}>
              <b>제외할 검색어</b>
            </div>
            <HintMore style={{ marginTop: 0 }}>
              자동 집계라도 <b>이상한 말이 올라왔을 때 내릴 방법</b>은 있어야 합니다.
              여기 넣은 말은 순위에서 빠집니다. 오타, 시험 입력, 다른 업체 이름 등.
            </HintMore>
            <div className="ad-ban">
              {ban.map((x) => (
                <span key={x}>{x}
                  <button onClick={() => setBan((p) => p.filter((y) => y !== x))} aria-label={`${x} 제외 해제`}>
                    <X size={11} /></button>
                </span>
              ))}
            </div>
            <div className="ad-sug-add">
              <input className="ad-in" placeholder="제외할 말" value={banNew}
                onChange={(e) => setBanNew(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && banNew.trim()) {
                  setBan((p) => [...p, banNew.trim()]); setBanNew(''); } }} />
              <button className="ad-bt" disabled={!banNew.trim()}
                onClick={() => { setBan((p) => [...p, banNew.trim()]); setBanNew(''); }}>
                <Plus size={13} /> 추가
              </button>
            </div>
          </div>

        </div>
      </div>

      <div className="ad-save">
        <div className="ad-save-l">
          <AlertCircle size={14} />
          노출 {blocks.filter((b) => b.on).length}개 · 숨김 {blocks.filter((b) => !b.on).length}개
        </div>
        <div className="ad-save-r">
          <button className="ad-bt" onClick={() => { setRecoV(recoLoad()); adRevert(); }}>되돌리기</button>
          <button className="ad-bt ad-bt-p" onClick={() => { recoStore(reco); adToast('홈 화면에 반영했습니다 — 시안에서는 「중앙아트 추천」만 고객 홈에 이어지고, 나머지는 새로고침하면 처음 값으로 돌아갑니다'); }}><Check size={13} /> 홈 화면에 반영</button>
        </div>
      </div>
    </>
  );
}

/* ══════════ 이용안내 · FAQ ══════════ */
function GuideEditor() {
  const dStep = useDragSort('guide-steps', (f) => setSteps(f));
  const dFaq = useDragSort('guide-faqs', (f) => setFaqs(f));
  const [steps, setSteps] = useState([
    { t: '미리보기로 확인', d: '악보 1면을 열어 편곡과 음역을 먼저 보세요.' },
    { t: '단원 수만큼 구매', d: '구입하신 부수가 악보에 표기됩니다.' },
    { t: '결제 즉시 다운로드', d: '배송을 기다리지 않고 바로 인쇄하세요.' },
  ]);
  const [faqs, setFaqs] = useState([
    { q: '몇 부를 사야 하나요?', a: '성가대 단원 수만큼 구매하시면 됩니다. 반주자와 지휘자 몫을 더해 두세 부 여유를 두시는 분이 많습니다.' },
    { q: '악보에 찍히는 문구가 뭔가요?', a: '악보 맨 위 여백에 작은 글씨 한 줄로 주문번호와 구매자 성함, 구매 부수가 인쇄됩니다.' },
    { q: '단원들에게 파일로 보내도 되나요?', a: '구매하신 부수 범위 안에서 나눠주시면 됩니다.' },
    { q: '환불이 되나요?', a: '한 번도 다운로드하지 않으셨다면 결제일로부터 7일 이내에 전액 환불됩니다.' },
  ]);

  return (
    <>
      <AdNote page>
        <AlertCircle size={14} />
        <span>
          <b>고객이 보는 이용안내 페이지를 직접 편집합니다.</b> 자주 들어오는 문의가 생기면
          여기에 추가해 두시면 전화 응대가 줄어듭니다.
        </span>
      </AdNote>

      <div className="ad-sect">
        <div className="ad-sh"><i>1</i><b>3단계 안내</b><span>이용안내 페이지 상단</span></div>
        <div className="ad-sb">
          {steps.map((s, i) => (
            <div className="ad-item" key={i} {...dStep(i).row}>
              <div className="ad-item-h">
                <span {...dStep(i).grip}><GripVertical size={14} /></span>
                <input value={s.t} onChange={(e) => setSteps((p) => p.map((x, j) =>
                  j === i ? { ...x, t: e.target.value } : x))} />
              </div>
              <textarea value={s.d} onChange={(e) => setSteps((p) => p.map((x, j) =>
                j === i ? { ...x, d: e.target.value } : x))} />
            </div>
          ))}
        </div>
      </div>

      <div className="ad-sect">
        <div className="ad-sh"><i>2</i><b>자주 묻는 질문</b><span>{faqs.length}개</span></div>
        <div className="ad-sb">
          {faqs.map((f, i) => (
            <div className="ad-item" key={i} {...dFaq(i).row}>
              <div className="ad-item-h">
                <span {...dFaq(i).grip}><GripVertical size={14} /></span>
                <input value={f.q} placeholder="질문"
                  onChange={(e) => setFaqs((p) => p.map((x, j) =>
                    j === i ? { ...x, q: e.target.value } : x))} />
                <button onClick={() => setFaqs((p) => p.filter((_, j) => j !== i))}
                  aria-label="삭제"><X size={13} /></button>
              </div>
              <textarea value={f.a} placeholder="답변"
                onChange={(e) => setFaqs((p) => p.map((x, j) =>
                  j === i ? { ...x, a: e.target.value } : x))} />
            </div>
          ))}
          <button className="ad-add" onClick={() => setFaqs((p) => [...p, { q: '', a: '' }])}>
            <Plus size={13} /> 질문 추가
          </button>
        </div>
      </div>

      <div className="ad-save">
        <div className="ad-save-l"><AlertCircle size={14} />수정 내용은 저장 후 즉시 반영됩니다.</div>
        <div className="ad-save-r">
          <button className="ad-bt" onClick={() => adRevert()}>되돌리기</button>
          <button className="ad-bt ad-bt-p" onClick={() => adToast(AD_SAVED)}><Check size={13} /> 저장</button>
        </div>
      </div>
    </>
  );
}

/* ══════════ 약관 · 정책 ══════════ */
const POLICY_DOCS = [
  { k: 'refund', n: '환불 · 청약철회', where: '주문서 필수 동의 · 이용안내',
    txt: `디지털 악보(PDF)는 다운로드하는 순간 상품이 제공된 것으로 보아 청약철회가 제한됩니다.

1. 다운로드 전이라면 결제일로부터 7일 이내에 전액 환불받으실 수 있습니다.
2. 한 번이라도 다운로드하신 경우 환불이 제한됩니다.
3. 파일이 손상되었거나 주문과 다른 악보가 발급된 경우에는 다운로드 여부와 관계없이 환불해 드립니다.` },

  { k: 'notice', n: '주문서 저작권 고지', where: '주문서 · 결제 직전 필수 확인', legal: true,
    txt: `본 악보는 ㈜중앙아트 제이앤에이뮤직이 복제 및 전송 등을 할 권리를 가지고 있는
저작물로서, 구입하신 인쇄 부수 범위 안에서만 인쇄하여 사용하실 수 있습니다.

PDF 파일 자체를 다른 분께 전달하거나 단체 대화방·메일·클라우드에 올리는 행위,
무단 복제·전송·2차적 저작물 작성 등의 방법으로 침해할 경우
저작권법에 의하여 형사 처벌될 수 있습니다.

다운로드하시는 악보에는 주문번호와 구매자 성함이 표기되어,
유출 시 출처를 확인할 수 있습니다.` },

  { k: 'license', n: '이용 범위 (인쇄 라이선스)', where: '주문서 필수 동의 · 상세 · 악보함', legal: true,
    txt: `구매하신 악보는 아래 범위 안에서 이용하실 수 있습니다.

1. 구매하신 부수만큼 인쇄하여 사용하실 수 있습니다. (20부 구매 시 20부 인쇄)
2. 인쇄한 악보는 성가대원 등 실제 연주자에게 배포하실 수 있습니다.
3. PDF 파일 자체를 다른 사람에게 전달하거나, 단체 대화방·이메일·클라우드 등에
   업로드하는 행위는 금지됩니다.
4. 구매 부수를 초과하여 인쇄하거나, 제3자에게 재판매·양도할 수 없습니다.
5. 모든 악보에는 주문번호와 구매자 정보가 표기되며, 무단 배포가 확인될 경우
   해당 주문을 통해 출처를 확인할 수 있습니다.

위 범위를 벗어난 이용은 저작권법상 복제권·공중송신권 침해에 해당할 수 있습니다.` },

  /* 예전 초안은 수집 항목·목적 두 가지뿐이었습니다. 법정 필수 항목을 채운 초안으로 바꿉니다. */
  { k: 'privacy', n: '개인정보처리방침', where: '하단 링크 · 최초 연동 동의 화면', legal: true,
    txt: `중앙아트 제이앤에이뮤직(이하 ‘회사’)은 개인정보보호법에 따라 이용자의 개인정보를 보호합니다.

1. 처리 목적 — 회원 식별, 주문 이행, 저작권 보호, 고객 응대
2. 처리 항목 — 이름, 이메일, 카페24 회원 식별자, 주문·결제 기록, 접속 기록(IP·쿠키)
3. 보유 기간 — 회원 연동 정보: 연동 해제 시까지 / 계약·결제 기록: 5년(전자상거래법) /
   소비자 불만·분쟁 기록: 3년 / 다운로드 이력: 3년(회사 기준)
4. 악보 파일 표기 — 구매하신 악보 파일의 모든 면 상단에 성함, 주문번호, 구매 부수가 표기됩니다.
5. 처리 위탁 — 결제: KG이니시스 / 서버: (호스팅 업체명)
6. 제3자 제공 — (사업자 동일 여부 확정 후 기재)
7. 파기 — 보유 기간이 지나면 지체 없이 복구할 수 없는 방법으로 파기합니다.
8. 정보주체의 권리 — 열람·정정·삭제·처리정지를 고객센터로 요청하실 수 있습니다.
9. 개인정보 보호책임자 — (설정 > 사업자 · 고객센터에서 지정)
10. 권익침해 구제 — 개인정보분쟁조정위원회(1833-6972), 개인정보침해신고센터(118)

※ 초안입니다. 법률 검토 후 확정해 주세요. 개인정보 대응 문서 10장 항목을 기준으로 작성했습니다.` },
  { k: 'terms', n: '이용약관', where: '최초 연동 동의 · 하단 링크', legal: true,
    txt: `제1조 (목적)
이 약관은 (주)중앙아트 제이앤에이뮤직이 제공하는 디지털 악보 판매 서비스의
이용 조건과 절차에 관한 사항을 정함을 목적으로 합니다.

제2조 (회원)
본 서비스는 중앙아트 쇼핑몰(joongangart.co.kr) 회원 계정으로 이용하며,
별도의 회원가입 절차를 두지 않습니다.` },

];

function PolicyEditor() {
  const [cur, setCur] = useState('license');
  const [docs, setDocs] = useState(
    POLICY_DOCS.reduce((a, d) => ({ ...a, [d.k]: d.txt }), {})
  );
  const doc = POLICY_DOCS.find((d) => d.k === cur);
  const [hist, setHist] = useState(false);
  const custUrl = /github\.io/.test(window.location.host) ? 'sheet.html' : 'index.html';

  return (
    <>
      <AdNote page>
        <AlertCircle size={14} />
        <span>
          <b>고객에게 보이는 법적 고지 문구입니다.</b> 특히 환불과 이용 범위는
          주문서에서 동의를 받는 근거가 되므로, <b>법률 자문을 거친 문구</b>를 넣어 주세요.
        </span>
      </AdNote>

      <div className="ad-pol">
        <div className="ad-poltabs">
          {POLICY_DOCS.map((d) => (
            <button key={d.k} data-on={cur === d.k ? '1' : '0'} onClick={() => setCur(d.k)}>
              {d.n}
            </button>
          ))}
        </div>

        <div>
          <div className="ad-panel" style={{ margin: 0 }}>
            <div className="ad-ph">
              <div>
                <b>{doc.n}</b>
                <span>노출 위치 : {doc.where} · 최종 수정 2026-11-14</span>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button className="ad-bt ad-bt-sm" onClick={() => window.open(custUrl, '_blank', 'noopener')}><Eye size={12} /> 고객 화면에서 보기</button>
                <button className="ad-bt ad-bt-sm" data-on={hist ? '1' : '0'} onClick={() => setHist(!hist)}>수정 이력 {hist ? '접기' : ''}</button>
              </div>
            </div>
            <div className="ad-pb">
              {hist && (
                <ul className="ad-hist">
                  <li><b>2026-11-14 14:05</b> 안진영 · 환불 기한 문구 수정(7일 이내 → 다운로드 전 7일 이내)</li>
                  <li><b>2026-11-05 10:31</b> 담당 직원 · 처음 등록</li>
                </ul>
              )}
              <textarea className="ad-in" style={{ minHeight: 320 }} value={docs[cur]}
                onChange={(e) => setDocs({ ...docs, [cur]: e.target.value })} />
            </div>
          </div>

          {cur === 'license' && (
            <AdNote style={{ marginTop: 'var(--s3)' }}>
              <AlertTriangle size={14} />
              <span>
                <b>“인쇄 부수만 허용, 파일 전달은 금지”가 현재 정책입니다.</b>{' '}
                파일을 단체 대화방에 올리면 구매하지 않은 사람에게도 도달해 통제가 불가능합니다.
                해외 악보 유통사(Hal Leonard, Sheet Music Direct 등)도 같은 방식을 사용합니다.
                이 문구를 바꾸시면 상세페이지·주문서·악보함 안내가 함께 달라져야 하므로,
                수정 전 개발 담당자와 상의해 주세요.
              </span>
            </AdNote>
          )}
        </div>
      </div>

      <div className="ad-save">
        <div className="ad-save-l">
          <AlertCircle size={14} />
          {doc.legal ? '법적 효력이 있는 문서입니다. 수정 전 검토해 주세요.' : '저장 후 즉시 반영됩니다.'}
        </div>
        <div className="ad-save-r">
          <button className="ad-bt" onClick={() => adRevert()}>되돌리기</button>
          <button className="ad-bt ad-bt-p" onClick={() => adToast(AD_SAVED)}><Check size={13} /> 저장</button>
        </div>
      </div>
    </>
  );
}


/* ══════════ 가사 TXT (2026.11) ══════════
   교회 자막 프로그램은 TXT를 받아 '빈 줄 = 슬라이드 한 장'으로 자막을 만듭니다.
   중앙아트 곡집 가사 PPT · 한글 파일과 같은 모양 — 맨 앞 덩어리가 제목 · 크레딧, 그 뒤로 두 줄씩.
   한 파일에 여러 곡이 이어져 있어도 'Music/Arr./Words … by' 줄이 있는 덩어리를 곡의 시작으로 보고 나눕니다. */
const LY_CREDIT = /(Music|Arr\.|Words|Lyrics)[^가-힣]*?\bby\b/i;
function parseLyricsTxt(text) {
  const blocks = String(text || '').replace(/^﻿/, '').replace(/\r\n?/g, '\n').split(/\n\s*\n/)
    .map((b) => b.split('\n').map((l) => l.trim()).filter(Boolean)).filter((b) => b.length);
  const songs = []; let cur = null;
  blocks.forEach((b, i) => {
    if (b.some((l) => LY_CREDIT.test(l)) || (i === 0 && !cur)) {
      cur = { title: b[0], credit: b.filter((l) => LY_CREDIT.test(l)).join(' · '), sub: b.slice(1).filter((l) => !LY_CREDIT.test(l)).join(' '), slides: [] };
      songs.push(cur);
    } else if (cur) cur.slides.push(b);
  });
  return songs;
}
const lyKey = (t) => String(t || '').replace(/\(.*?\)|[!?.,·\s/]/g, '').toLowerCase();
/* 시안에 미리 들어 있는 가사 — 고객 화면 시안과 같은 문장(시안용으로 지어 쓴 것) */
const LY_SAMPLE = {
  '사랑한다 말하시네': '사랑한다 말하시네\nArr. by 진선미\n\n어두운 밤 홀로 앉아 울 때에\n가만히 다가와 내 이름 부르시네\n\n너는 내 것이라 너를 지으셨다\n사랑한다 말하시네\n\n내 연약함 다 아시는 주님\n그 손으로 나를 붙드시네\n\n사랑한다 사랑한다\n오늘도 내게 말하시네\n\n사랑한다 말하시네\n아멘',
  '주님을 예배하는 것': '주님을 예배하는 것\nArr. by 시경환\n\n주님을 예배하는 것\n내 삶의 가장 큰 기쁨\n\n주 앞에 나아가는 것\n내 영혼의 참된 쉼\n\n거룩 거룩 거룩한 주\n온 맘 다해 경배해\n\n주님을 예배하는 것\n영원히 나의 노래',
  '높은 곳에 계신 주께': '높은 곳에 계신 주께\nArr. by 김재훈\n\n높은 곳에 계신 주께\n영광 영광 돌리세\n\n낮은 땅에 오신 주께\n찬양 찬양 드리세\n\n하늘과 땅 모든 만물\n주의 이름 높이세\n\n높은 곳에 계신 주께\n영광 아멘',
  '다 이루었다': '다 이루었다\nArr. by 진선미\n\n십자가 위에서\n마지막 말씀하시네\n\n다 이루었다\n다 이루었다\n\n나의 모든 죄 짐\n주님 대신 지셨네\n\n고개 숙여 영혼을\n아버지께 맡기셨네\n\n다 이루었다\n아멘',
};
const lyBody = (txt) => { const s0 = parseLyricsTxt(txt)[0]; return s0 ? s0.slides.map((b) => b.join('\n')).join('\n\n') : ''; };

/* ══════════ 곡집 관리 ══════════ */

/* 곡집 표지 — 세로 3:4, 900×1200px 이상, 1MB 이하 */
function coverBad(im) {
  if (!im || typeof im === 'string') return '';
  if (im.bad) return '그림 파일을 읽지 못했습니다 — JPG · PNG · WebP로 다시 저장해 주세요';
  if (!['JPG', 'PNG', 'WEBP'].includes(im.fmt)) return `${im.fmt} 파일은 쓸 수 없습니다 — JPG · PNG · WebP로 올려 주세요`;
  if (Math.abs(im.w / im.h - 0.75) > 0.02) return `세로 3:4가 아닙니다(${im.w}×${im.h}px) — 고객 화면에서 위아래나 양옆이 잘립니다`;
  if (im.w < 900) return `${im.w}×${im.h}px — 작아서 흐리게 보입니다. 900×1200px 이상으로 올려 주세요`;
  if (im.kb > 1024) return `${(im.kb / 1024).toFixed(1)}MB — 1MB 이하로 줄여 주세요`;
  return '';
}
const coverInfo = (im) => (typeof im === 'string' ? '900×1200px · 세로 3:4'
  : `${im.w}×${im.h}px · ${im.kb.toLocaleString()}KB${coverBad(im) ? ' · ' + coverBad(im) : ' · 규격에 맞습니다'}`);

/* 곡집 이름을 바꾸면 수록곡 · 상품코드 번호표 · 배너가 함께 따라갑니다 */
function bookRename(was, v) {
  if (BOOK_CODE[was]) { BOOK_CODE[v] = BOOK_CODE[was]; delete BOOK_CODE[was]; }
  SCORES.forEach((x) => { if (x.b && (x.b === was || was.startsWith(x.b))) x.b = v; }); Object.values(SCORE_DETAIL).forEach((x) => { if (x.book === was) x.book = v; }); HERO_BANNERS.forEach((x) => { if (x.book === was) { x.book = v; x.link = `곡집 · ${v}`; } });
}
function BookAdmin() {
  /* 곡집 수정 — 고객 화면의 곡집 페이지·홈 곡집 노출·악보 표지가 모두 여기서 나옵니다.
     (예전에는 목록만 있고 수정 버튼이 동작하지 않았습니다) */
  const [rows, setRows] = useBacked(BOOK_DATA, nameBack(BOOKS, (x) => x.n));
  const [edit, setEdit] = useState(null);
  /* 가사 TXT 한 번에 올리기 — 곡집마다 { 곡명: 가사 } (2026.11) */
  const [lyBook, setLyBook] = useState(() => ({ '중앙성가 52집': { '사랑한다 말하시네': lyBody(LY_SAMPLE['사랑한다 말하시네']) } }));
  const [lyUp, setLyUp] = useState(null);   /* 올린 파일을 나눈 결과 — 확인 전 */
  const readLy = (files) => {
    const fs = [...(files || [])].filter((f) => /\.txt$/i.test(f.name));
    if (!fs.length) { adToast('TXT 파일만 올릴 수 있습니다'); return; }
    Promise.all(fs.map((f) => f.text().then((t) => parseLyricsTxt(t).map((sg) => ({ ...sg, file: f.name })))))
      .then((arr) => setLyUp(arr.flat())).catch(() => adToast('파일을 읽지 못했습니다 — UTF-8 TXT로 저장해 다시 올려 주세요'));
  };
  const [catQa, setCatQa] = useState(false);
  const cur = rows.find((r) => r.n === edit);
  const up = (k, v) => setRows((p) => p.map((r) => (r.n === edit ? { ...r, [k]: v } : r)));
  const mv = (i, dir) => {
    const s2 = [...cur.songs]; const j = i + dir;
    if (j < 0 || j >= s2.length) return;
    [s2[i], s2[j]] = [s2[j], s2[i]]; up('songs', s2);
  };
  return (
    <>
      <AdNote page>
        <AlertCircle size={14} />
        <span>
          <b>곡집은 악보를 묶는 상위 단위입니다.</b> 고객은 “중앙성가 52집”처럼 익숙한 이름으로 찾는 경우가 많아,
          곡집을 먼저 만들어 두고 악보를 등록하시면 정리가 쉽습니다.
          <b> 표지는 곡집에 붙습니다</b> — 같은 곡집의 곡은 모두 같은 표지로 나옵니다.
        </span>
      </AdNote>
      <div className="ad-panel">
        <div className="ad-ph">
          <div><b>곡집 {rows.length}종</b><span>표지 · 소개 · 대표곡 · 수록곡 순서</span></div>
          <button className="ad-bt ad-bt-p" onClick={() => {
            let n = '새 곡집'; let k = 2; while (rows.some((r) => r.n === n)) n = `새 곡집 ${k++}`;
            setRows((p) => [...p, { ...p[0], n, cnt: 0, st: '작성중', rev: 0, rep: '', intro: '', shop: '', songs: [] }]);
            setEdit(n); adToast('새 곡집을 만들었습니다 — 이름부터 바꿔 주세요');
          }}><Plus size={13} /> 곡집 등록</button>
        </div>
        <table className="ad-tbl">
          <thead>
            <tr><th style={{ width: 52 }}>표지</th><th>곡집명</th>
              <th className="c" style={{ width: 110 }}>분류</th>
              <th className="c" style={{ width: 80 }}>수록곡</th>
              <th className="c" style={{ width: 90 }}>상태</th>
              <th className="r" style={{ width: 120 }}>누적 매출</th>
              <th className="c" style={{ width: 200 }}>관리</th></tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const cv = COVERS.find((x) => x.k === r.cover);
              return (
                <tr key={r.n} data-sel={edit === r.n ? '1' : '0'} {...rowGo(() => setEdit(r.n), `${r.n} 수정`)}>
                  <td><i className="ad-cv" style={{ background: cv?.bg, color: cv?.fg }}>{cv?.n.slice(0, 2)}</i></td>
                  <td className="ad-tt">{r.n}</td>
                  <td className="c">{r.cat}</td>
                  <td className="c">{r.songs.length}곡</td>
                  <td className="c"><span className="ad-st" data-s={r.st}>{r.st}</span></td>
                  <td className="r" style={{ fontWeight: 600 }}>{won(r.rev)}</td>
                  <td className="c">
                    <div className="ad-acts">
                      <button className="ad-bt ad-bt-sm" data-on={edit === r.n ? '1' : '0'}
                        onClick={() => setEdit(r.n)}>
                        수정
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* 곡집 수정 — 목록 아래로 펼치면 표 밑까지 내려가야 해서, 오른쪽 서랍으로 엽니다.
          목록이 뒤에 그대로 보여 어느 곡집을 고치는지 놓치지 않습니다 */}
      {cur && (() => {
        const lock = cur.songs.length > 0 ? `수록곡 ${cur.songs.length}곡이 있어 지울 수 없습니다 — 곡을 다른 곡집으로 옮기거나, 더 팔지 않으려면 상태를 ‘숨김’으로 바꿔 주세요`
          : cur.rev > 0 ? '판매 기록이 있어 지울 수 없습니다 — 정산 · 저작권료 장부에 남아야 합니다. 상태를 ‘숨김’으로 바꿔 주세요' : '';
        const delBook = () => {
          if (lock) { adToast(lock); return; }
          const keep = rows; const nm = cur.n;
          setRows((p) => p.filter((r) => r.n !== nm)); setEdit(null);
          adToast(`‘${nm}’ 곡집을 지웠습니다`, { label: '되돌리기', run: () => setRows(keep) });
        };
        return (
        <AdDrawer title={cur.n || '곡집'} sub="고객 화면의 곡집 페이지에 그대로 나옵니다 · 고치는 즉시 반영" onClose={() => setEdit(null)}
          foot={<>
            <button className="ad-bt ad-bt-d ad-del" data-lock={lock ? '1' : '0'} onClick={delBook} title={lock || '이 곡집 지우기'}>
              {lock ? <Lock size={12} /> : <Trash2 size={12} />} 곡집 삭제
            </button>
            <span style={{ flex: 1 }} />
            <button className="ad-bt ad-bt-p" onClick={() => { setEdit(null); adToast('곡집을 저장했습니다'); }}><Check size={13} /> 저장하고 닫기</button>
          </>}>
            <div className="ad-row">
              <span className="ad-lb">곡집명<Tip>바꾸면 수록곡 · 고객 화면의 곡집 이름이 함께 바뀝니다.</Tip></span>
              <div>
                <input className="ad-in" value={cur.n} onChange={(e) => { const v = e.target.value; const was = edit; if (rows.some((r) => r.n === v)) { adToast('같은 이름의 곡집이 있습니다'); return; } bookRename(was, v); setRows((p) => p.map((r) => (r.n === was ? { ...r, n: v } : r))); setEdit(v); }} />
              </div>
            </div>
            <div className="ad-row">
              <span className="ad-lb">분류<Tip>분류 목록 · 순서 · 소개 문구는 <b>분류 관리</b> 메뉴에 있습니다. 없는 분류는 여기서 바로 만들 수 있습니다.</Tip></span>
              <div>
                <div className="ad-qrow">
                  <select className="ad-in" value={cur.cat} onChange={(e) => { if (e.target.value === '__new') { setCatQa(true); return; } up('cat', e.target.value); }}>
                    {CATS.map((c) => <option key={c}>{c}</option>)}
                    <option value="__new">＋ 새 분류 만들기…</option>
                  </select>
                  <button className="ad-bt" data-on={catQa ? '1' : '0'} onClick={() => setCatQa(!catQa)}><Plus size={13} /> 새 분류</button>
                </div>
                {catQa && (
                  <CatDrawer onClose={() => setCatQa(false)} onDone={(n) => { up('cat', n); setCatQa(false); adToast(`‘${n}’ 분류를 등록했습니다`); }} />
                )}
              </div>
            </div>
            <div className="ad-row">
              <span className="ad-lb">표지<Tip>이 곡집의 악보 {cur.songs.length}곡 모두 이 표지로 나옵니다.</Tip></span>
              <div>
                <div className="ad-cvpick">
                  {COVERS.map((c) => (
                    <button key={c.k} data-on={cur.cover === c.k ? '1' : '0'}
                      onClick={() => up('cover', c.k)} aria-label={`${c.n} 표지`}>
                      <i style={{ background: c.bg, color: c.fg }}>{c.n.slice(0, 2)}</i>
                      <span>{c.n}</span>
                    </button>
                  ))}
                </div>
                {cur.coverFile ? (
                  <div className="ad-file" style={{ marginTop: 8 }} data-bad={coverBad(cur.coverFile) ? '1' : '0'}>
                    {cur.coverFile.url ? <img className="ad-cvthumb" src={cur.coverFile.url} alt="" /> : <i>{cur.coverFile.fmt || 'JPG'}</i>}
                    <div><b>{cur.coverFile.name || cur.coverFile}</b><span>{coverInfo(cur.coverFile)}</span></div>
                    <div className="ad-file-a"><button className="ad-bt ad-bt-sm ad-bt-d" onClick={() => up('coverFile', null)} aria-label="표지 이미지 빼기"><Trash2 size={12} /></button></div>
                  </div>
                ) : (
                  <button className="ad-add" style={{ marginTop: 8 }} onClick={() => pickLocalFile('image/jpeg,image/png,image/webp', async (f) => { const im = await readImage(f); up('coverFile', im); adToast(coverBad(im) || '표지 이미지를 올렸습니다'); })}>
                    <Plus size={13} /> 표지 이미지 올리기 (JPG · PNG, 900×1200px 세로 3:4)
                  </button>
                )}
              </div>
            </div>
            <div className="ad-row">
              <span className="ad-lb">소개 문구<Tip>곡집 페이지 제목 아래에 나옵니다. 두 문장 이내를 권합니다.</Tip></span>
              <div>
                <textarea className="ad-in" style={{ minHeight: 72 }} value={cur.intro}
                  onChange={(e) => up('intro', e.target.value)} />
              </div>
            </div>
            <div className="ad-row">
              <span className="ad-lb">대표곡<Tip>‘대표곡 미리보기’ 버튼이 이 곡을 엽니다.</Tip></span>
              <div>
                <select className="ad-in" value={cur.rep} onChange={(e) => up('rep', e.target.value)}>
                  {cur.songs.map((x) => <option key={x}>{x}</option>)}
                </select>
              </div>
            </div>
            <div className="ad-row">
              <span className="ad-lb">실물 곡집 주소<Tip>비워두면 ‘실물 곡집으로 구매’ 버튼이 나오지 않습니다.
                  총보처럼 실물을 팔지 않는 곡집은 비워두세요.</Tip></span>
              <div>
                <input className="ad-in" value={cur.shop} placeholder="https://joongangart.co.kr/product/…"
                  onChange={(e) => up('shop', e.target.value)} />
              </div>
            </div>
            {/* 파트연습실 — 곡집에 폴더 하나만 적어 두면 수록곡이 저절로 연결됩니다 */}
            <div className="ad-row">
              <span className="ad-lb">파트연습실 폴더<Tip>파트연습실 주소의 곡집 부분입니다.
                  <b>joongangart.kr/<u>joongang52</u>/01/pop1.html</b>이면 <b>joongang52</b>를 적습니다.
                  적어 두면 수록곡마다 <b>상품코드 뒤 순번</b>으로 주소가 저절로 만들어집니다 — 곡마다 적으실 필요가 없습니다.
                  파트연습 자료가 없는 곡집은 비워 두세요.</Tip></span>
              <div>
                <div className="ad-qrow" style={{ alignItems: 'center' }}>
                  <span className="ad-pfx">joongangart.kr/</span>
                  <input className="ad-in" value={cur.practice || ''} placeholder="예: joongang52"
                    onChange={(e) => up('practice', e.target.value.trim())} />
                </div>
                <em className="ad-hint">
                  {cur.practice
                    ? <>예) 수록곡 1번 → <code>joongangart.kr/{cur.practice}/01/pop1.html</code>
                      {' · '}고객 상세와 악보함에 <b>“파트연습실에서 이 곡 연습하기”</b>가 나옵니다</>
                    : '비워 두면 이 곡집 곡에는 파트연습실 연결이 나오지 않습니다.'}
                </em>
              </div>
            </div>
            <div className="ad-row">
              <span className="ad-lb">수록곡 순서</span>
              <div className="ad-picks">
                {cur.songs.map((x, i) => (
                  <div className="ad-pick" key={x}>
                    <span className="ad-pick-n">{String(i + 1).padStart(2, '0')}</span>
                    <b>{x}</b>
                    {cur.rep === x && <span className="ad-fixed">대표곡</span>}
                    <div className="ad-sug-o" style={{ marginLeft: 'auto' }}>
                      <button onClick={() => mv(i, -1)} disabled={i === 0} aria-label="위로"><ChevronUp size={12} /></button>
                      <button onClick={() => mv(i, 1)} disabled={i === cur.songs.length - 1} aria-label="아래로"><ChevronDown size={12} /></button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            {/* 가사 TXT — 곡집 단위로 한 번에. 곡마다 하나씩 넣는 것은 악보 수정 > 가사에서 (2026.11) */}
            {(() => {
              const have = lyBook[cur.n] || {};
              const nHave = cur.songs.filter((x) => have[x]).length;
              const match = (t) => cur.songs.find((x) => lyKey(x) === lyKey(t));
              return (
                <div className="ad-row">
                  <span className="ad-lb">가사 TXT<Tip>교회 자막 프로그램용입니다. 빈 줄 하나가 슬라이드 한 장 — 곡집 가사 PPT · 한글 파일과 같은 나눔으로 적어 주세요.</Tip></span>
                  <div>
                    <div className="ad-ly-sum">
                      <b>{nHave} / {cur.songs.length}곡</b> 가사 있음
                      <span>{cur.songs.map((x) => <i key={x} data-on={have[x] ? '1' : '0'}>{x}</i>)}</span>
                    </div>
                    <label className="ad-ly-drop"
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => { e.preventDefault(); readLy(e.dataTransfer.files); }}>
                      <input type="file" accept=".txt,text/plain" multiple onChange={(e) => { readLy(e.target.files); e.target.value = ''; }} />
                      <Upload size={15} />
                      <span><b>곡집 가사 TXT 올리기</b><em>곡마다 한 파일이어도, 곡집 전체가 한 파일이어도 됩니다 · 여러 파일을 한꺼번에 끌어다 놓으세요</em></span>
                    </label>
                    <button className="ad-link-bt" onClick={() => setLyUp(cur.songs.filter((x) => LY_SAMPLE[x]).map((x) => ({ ...parseLyricsTxt(LY_SAMPLE[x])[0], file: '예시.txt' })))}>
                      시안: 예시 파일로 해 보기 →</button>
                    {lyUp && (
                      <div className="ad-ly-up">
                        <p className="ad-ly-up-h"><b>{lyUp.length}곡</b>으로 나눴습니다 — 곡명이 수록곡과 맞는 곡만 넣습니다. 맞지 않는 곡은 건너뜁니다.</p>
                        <div className="ad-ly-scroll"><table className="ad-tbl ad-ly-tb">
                          <thead><tr><th>곡명 · 크레딧</th><th>슬라이드</th><th>수록곡</th></tr></thead>
                          <tbody>
                            {lyUp.map((sg, i) => {
                              const m = match(sg.title);
                              return (
                                <tr key={i} data-bad={m ? '0' : '1'}>
                                  <td><b>{sg.title}</b><em>{sg.credit || '크레딧 줄 없음'}</em></td>
                                  <td className="ad-num">{sg.slides.length + 1}장</td>
                                  <td>{m ? <span className="ad-ok"><Check size={11} /> {have[m] ? '바꿈' : '연결'}</span>
                                    : <span className="ad-warn">수록곡에 없음</span>}</td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table></div>
                        <div className="ad-ly-acts">
                          <button className="ad-bt" onClick={() => setLyUp(null)}>취소</button>
                          <button className="ad-bt ad-bt-p" disabled={!lyUp.some((sg) => match(sg.title))} onClick={() => {
                            const add = {}; lyUp.forEach((sg) => { const m = match(sg.title); if (m) add[m] = sg.slides.map((b) => b.join('\n')).join('\n\n'); });
                            setLyBook((q) => ({ ...q, [cur.n]: { ...(q[cur.n] || {}), ...add } }));
                            adToast(`${Object.keys(add).length}곡에 가사를 넣었습니다 — 고객 곡 화면 · 악보함에 ‘가사’가 나옵니다`);
                            setLyUp(null);
                          }}><Check size={13} /> 맞는 곡 {lyUp.filter((sg) => match(sg.title)).length}곡에 넣기</button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}
            <div className="ad-row">
              <span className="ad-lb">상태</span>
              <div className="ad-seg">
                {['판매중', '작성중', '숨김'].map((v) => (
                  <button key={v} data-on={cur.st === v ? '1' : '0'} onClick={() => up('st', v)}>{v}</button>
                ))}
              </div>
            </div>
            {lock && <p className="ad-del-why" style={{ marginTop: 16 }}><Lock size={11} /> 삭제가 잠긴 이유 — {lock}</p>}
        </AdDrawer>
        );
      })()}
    </>
  );
}

/* ══════════ 메인 배너 관리 ══════════
   최대 5장(HERO_MAX). 형식은 두 가지 —
   ① 문구 + 그림(권장): 색 배경에 문구를 입력하고, 오른쪽 그림은 자동(악보 · 곡집 표지 · 칸타타)이나 직접 올린 이미지.
   ② 통이미지: 디자이너가 글자까지 넣어 만든 이미지 한 장(PC용 · 휴대폰용 따로).
   규격은 고객 화면 실측 기준입니다(2026.11) — PC 배너 높이 530px, 오른쪽 그림 칸 480×340px, 휴대폰 폭 390px 기준. */
const HERO_MAX = 5;
/* 컬렉션 배경 분위기 — 절기 전례색 (2026.11.17: 고난주간은 붉은색, 대림절이 보라, 성탄절은 빨강) */
const COLL_TONES = [
  ['passion', '붉은 버건디', '고난주간 · 종려주일'], ['dawn', '하늘 · 새벽', '부활절'],
  ['advent', '보라', '대림절'], ['christmas', '빨강', '성탄절'], ['night', '밤 · 촛불', '성탄 전야 · 저녁 예배'],
  ['harvest', '황금', '추수감사절'], ['green', '초록', '연중'], ['plain', '기본', '절기 없음'],
];
const HERO_TONES = [
  ['blue', '파랑 · 기본'], ['lent', '붉은 버건디 · 고난주간'], ['sky', '하늘색 · 부활절'],
  ['advent', '보라 · 대림절'], ['xmas', '빨강 · 성탄절'], ['green', '초록 · 연중'], ['gold', '황금 · 추수감사'],
  ['wine', '버건디'], ['teal', '딥틸'],
];
/* 올릴 파일 규격 — 화면에 보이는 크기의 2배(선명한 화면 대응) */
const HERO_SPEC = {
  art: { n: '오른쪽 그림', w: 960, h: 680, mb: 1, fmt: ['PNG', 'JPG', 'WebP'],
    show: 'PC 480×340px로 표시 · 태블릿은 문구 아래 · 휴대폰은 숨김',
    safe: '가장자리 40px 안쪽(880×600)에 중요한 내용', tip: '배경이 투명한 PNG가 가장 자연스럽습니다' },
  pc: { n: 'PC 통이미지', w: 2880, h: 800, mb: 1.5, fmt: ['JPG', 'WebP', 'PNG'],
    show: '화면 폭 전체 × 높이 530px로 표시(1280~1920px 화면)',
    safe: '글자 · 얼굴 · 로고는 가운데 1800×660 안에 — 양옆 540px은 작은 화면에서 잘리고, 아래 140px은 배너 번호 · 넘김 버튼이 겹칩니다',
    tip: '사진은 JPG/WebP, 글자 위주 그래픽은 PNG' },
  mo: { n: '휴대폰 통이미지', w: 1080, h: 1080, mb: 0.8, fmt: ['JPG', 'WebP', 'PNG'],
    show: '화면 폭 전체 × 정사각형(390×390px 안팎)으로 표시',
    safe: '글자는 가운데 960×960 안에, 글자 크기는 48px 이상(휴대폰에서 16px로 보입니다)',
    tip: 'PC 이미지를 줄여 쓰면 글자가 너무 작아집니다 — 따로 만들어 주세요' },
};
/* 시안에서 '파일 선택'을 누르면 넣는 예시 파일(실제로는 올린 파일을 읽어 검사합니다) */
function heroCheck(file, spec) {
  if (!file) return [];
  const r = [];
  if (file.bad) return [{ ok: false, t: '그림 파일을 읽지 못했습니다 — JPG · PNG · WebP로 다시 저장해 주세요' }];
  r.push(spec.fmt.map((x) => x.toUpperCase()).includes(String(file.fmt).toUpperCase())
    ? { ok: true, t: `형식 ${file.fmt}` }
    : { ok: false, t: `${file.fmt}는 올릴 수 없습니다 — ${spec.fmt.join(' · ')}로 저장해 주세요` });
  if (file.w === spec.w && file.h === spec.h) r.push({ ok: true, t: `크기 ${file.w}×${file.h}px` });
  else if (Math.abs(file.w / file.h - spec.w / spec.h) < 0.01 && file.w > spec.w) {
    r.push({ ok: true, t: `크기 ${file.w}×${file.h}px — 비율이 같아 ${spec.w}×${spec.h}로 줄여 저장합니다` });
  } else {
    r.push({ ok: false, t: `크기 ${file.w}×${file.h}px — ${spec.w}×${spec.h}px로 맞춰 주세요(비율이 다르면 위아래나 양옆이 잘립니다)` });
  }
  r.push(file.kb <= spec.mb * 1024
    ? { ok: true, t: `용량 ${file.kb.toLocaleString()}KB` }
    : { ok: false, t: `용량 ${(file.kb / 1024).toFixed(1)}MB — ${spec.mb >= 1 ? spec.mb + 'MB' : spec.mb * 1000 + 'KB'} 이하로 줄여 주세요(배너가 늦게 뜹니다)` });
  return r;
}
const HERO_TODAY = (() => { const d = adNow(); const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; })();
/* 배너 이름표 — 고객 화면 heroName과 같은 규칙: 「」 안의 이름 → 없으면 버튼 문구, 통이미지는 대체 텍스트. 둘째 줄은 이름표 설명의 「·」 뒤 */
const heroName = (b) => (b.kind === 'full' ? { n: b.alt || '배너 이름', k: '' }
  : { n: (/「(.+?)」/.exec(`${b.t1} ${b.t2}`) || [])[1] || b.cta || '버튼 문구', k: (b.kicker || '').split('·').pop().trim() });
/* {부활절} · {성탄절} → 남은 주 수 */
const heroFill = (t) => (t || '').replace(/\{(부활절|성탄절)\}/g, (_, k) => { const n = adNow(); let d = k === '부활절' ? new Date(2027, 2, 28) : new Date(n.getFullYear(), 11, 25); if (d < n && k === '성탄절') d = new Date(n.getFullYear() + 1, 11, 25); return String(Math.max(0, Math.floor((d - n) / 864e5 / 7))); });
function HeroTabs({ list, cur, full }) {
  const on = list.filter((b) => heroState(b)[1] === 'live' || b.id === cur.id).map((b) => (b.id === cur.id ? cur : b));
  return <div className="ad-heropv-tabs" data-full={full ? '1' : '0'}>{on.map((b) => { const t = heroName(b); return <span key={b.id} data-on={b.id === cur.id ? '1' : '0'}><b>{t.n}</b>{t.k}</span>; })}</div>;
}
function heroState(b) {
  if (!b.on) return ['꺼짐', 'off'];
  if (b.open && b.open > HERO_TODAY) return [`예약 · ${+b.open.slice(5, 7)}월 ${+b.open.slice(8)}일부터`, 'wait'];
  if (b.close && b.close < HERO_TODAY) return ['기간 끝남', 'end'];
  return ['노출 중', 'live'];
}

function HeroDrop({ k, file, onSet }) {
  const spec = HERO_SPEC[k];
  const [over, setOver] = useState(false);
  const chk = heroCheck(file, spec);
  const pick = () => pickLocalFile('image/jpeg,image/png,image/webp', (f) => readImage(f).then(onSet));
  if (file) {
    return (
      <div className="ad-hfile" data-ok={chk.every((x) => x.ok) ? '1' : '0'}>
        <div className="ad-file">
          {file.url ? <img className="ad-cvthumb" src={file.url} alt="" style={{ width: 54, objectFit: 'cover' }} /> : <i>{file.fmt}</i>}
          <div><b>{file.name}</b><span>{file.w}×{file.h}px · {file.kb.toLocaleString()}KB</span></div>
          <div className="ad-file-a">
            <button className="ad-bt ad-bt-sm" onClick={pick}>다시 올리기</button>
            <button className="ad-bt ad-bt-sm ad-bt-d" onClick={() => onSet(null)} aria-label="이미지 빼기"><Trash2 size={12} /></button>
          </div>
        </div>
        <ul className="ad-hchk">
          {chk.map((x) => <li key={x.t} data-ok={x.ok ? '1' : '0'}>{x.ok ? <Check size={12} /> : <AlertTriangle size={12} />} {x.t}</li>)}
        </ul>
        {!chk.every((x) => x.ok) && <p className="ad-hint" data-bad="1">규격이 맞지 않으면 저장할 수 없습니다.</p>}
      </div>
    );
  }
  return (
    <div className="ad-drop ad-hdrop" data-over={over ? '1' : '0'}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files && e.dataTransfer.files[0]; if (f) readImage(f).then(onSet); }}>
      <i><Upload size={19} /></i>
      <b>{spec.n} — 정확히 {spec.w}×{spec.h}px</b>
      <span>{spec.fmt.join(' · ')} · {spec.mb >= 1 ? spec.mb + 'MB' : spec.mb * 1000 + 'KB'} 이하<br />{spec.show}</span>
      <div className="ad-hdrop-a">
        <button className="ad-bt" onClick={pick}>파일 선택</button>
      </div>
    </div>
  );
}

/* 규격 안내 그림 — 잘리는 곳 · 글자 자리 · 버튼 자리를 한 장으로 */
function HeroSafe({ k }) {
  if (k === 'pc') {
    return (
      <svg viewBox="0 0 288 80" className="ad-hsafe" role="img" aria-label="PC 통이미지 2880×800 안전 영역 그림">
        <rect width="288" height="80" fill="#E8ECF8" />
        <rect x="0" y="0" width="54" height="80" fill="#F6D9DE" /><rect x="234" y="0" width="54" height="80" fill="#F6D9DE" />
        <rect x="54" y="66" width="180" height="14" fill="#FDEFD6" />
        <rect x="54" y="0" width="180" height="66" fill="none" stroke="#203BA1" strokeWidth="1" strokeDasharray="3 2" />
        <text x="144" y="36" textAnchor="middle" fontSize="7" fill="#203BA1" fontWeight="700">글자 · 그림 자리 1800×660</text>
        <text x="27" y="42" textAnchor="middle" fontSize="5.5" fill="#B4233F">잘림 540</text>
        <text x="261" y="42" textAnchor="middle" fontSize="5.5" fill="#B4233F">잘림 540</text>
        <text x="144" y="75.5" textAnchor="middle" fontSize="5.5" fill="#9A5B12">배너 번호 · 넘김 버튼 140</text>
      </svg>
    );
  }
  if (k === 'mo') {
    return (
      <svg viewBox="0 0 108 108" className="ad-hsafe is-sq" role="img" aria-label="휴대폰 통이미지 1080×1080 안전 영역 그림">
        <rect width="108" height="108" fill="#F6D9DE" />
        <rect x="6" y="6" width="96" height="96" fill="#E8ECF8" stroke="#203BA1" strokeWidth="0.8" strokeDasharray="3 2" />
        <text x="54" y="52" textAnchor="middle" fontSize="7" fill="#203BA1" fontWeight="700">글자 자리</text>
        <text x="54" y="62" textAnchor="middle" fontSize="6" fill="#203BA1">960×960</text>
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 96 68" className="ad-hsafe is-art" role="img" aria-label="오른쪽 그림 960×680 안전 영역 그림">
      <rect width="96" height="68" fill="#F6D9DE" />
      <rect x="4" y="4" width="88" height="60" fill="#E8ECF8" stroke="#203BA1" strokeWidth="0.8" strokeDasharray="3 2" />
      <text x="48" y="37" textAnchor="middle" fontSize="6.5" fill="#203BA1" fontWeight="700">880×600</text>
    </svg>
  );
}

function HeroAdmin({ onBack, initEdit = null }) {
  const [list, setList] = useBacked(HERO_BANNERS);
  const [edit, setEdit] = useState(initEdit);
  const [del, setDel] = useState(null);
  const [guide, setGuide] = useState(false);
  const cur = list.find((x) => x.id === edit);
  const live = list.filter((b) => heroState(b)[1] === 'live');

  const set = (k, v) => setList((p) => p.map((x) => (x.id === edit ? { ...x, [k]: v } : x)));
  const move = (i, d) => setList((p) => {
    const n = [...p]; const j = i + d;
    if (j < 0 || j >= n.length) return p;
    [n[i], n[j]] = [n[j], n[i]]; return n;
  });
  const add = () => {
    if (list.length >= HERO_MAX) return;
    const id = 'h' + Date.now();
    setList((p) => [...p, { id, on: false, kind: 'text', tone: 'blue', kicker: '', t1: '', t2: '', sub: '', cta: '자세히 보기',
      link: '분류 · 교회음악', art: 'sheet', book: '', img: null, pc: null, mo: null, alt: '', open: HERO_TODAY, close: '', click: 0 }]);
    setEdit(id);
  };
  const dup = (b) => {
    if (list.length >= HERO_MAX) return;
    const id = 'h' + Date.now();
    setList((p) => { const i = p.findIndex((x) => x.id === b.id); const n = [...p];
      n.splice(i + 1, 0, { ...b, id, on: false, t1: b.t1 + ' (사본)', click: 0 }); return n; });
  };

  const SpecTable = () => (
    <table className="ad-tbl ad-hspec">
      <thead><tr><th>올리는 파일</th><th>정확한 크기</th><th>형식 · 용량</th><th>고객 화면에서</th><th>중요한 내용 자리</th></tr></thead>
      <tbody>
        {['art', 'pc', 'mo'].map((k) => {
          const s = HERO_SPEC[k];
          return (
            <tr key={k}>
              <td><b>{s.n}</b><div className="ad-tsub">{k === 'art' ? '문구 + 그림 형식' : '통이미지 형식'}</div></td>
              <td className="mono"><b>{s.w}×{s.h}px</b></td>
              <td>{s.fmt.join(' · ')}<div className="ad-tsub">{s.mb >= 1 ? s.mb + 'MB' : s.mb * 1000 + 'KB'} 이하 · sRGB</div></td>
              <td>{s.show}</td>
              <td>{s.safe}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );

  if (!cur) {
    return (
      <>
        <AdBack to={onBack} label="홈 편성">메인 배너 관리</AdBack>
        <AdNote page>
          <AlertCircle size={14} />
          <span>
            <b>첫 화면 큰 배너입니다. 최대 {HERO_MAX}장까지 올릴 수 있습니다.</b>{' '}
            6.5초마다 넘어가므로 5장이면 한 바퀴에 33초 — 뒤쪽 배너일수록 늦게 보입니다.
            <b> 가장 알리고 싶은 것을 1번</b>에 두고, 노출 기간을 정해 두면 그 기간에만 나타납니다.
          </span>
        </AdNote>

        <div className="ad-panel">
          <div className="ad-ph">
            <div>
              <b>배너 {list.length} / {HERO_MAX}</b>
              <span>지금 고객 화면에 {live.length}장 · 한 바퀴 {Math.round(live.length * 6.5)}초</span>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button className="ad-bt" onClick={() => setGuide(!guide)}><FileText size={13} /> 이미지 규격 {guide ? '접기' : '보기'}</button>
              <button className="ad-bt" onClick={onBack}>홈 편성으로</button>
              <button className="ad-bt ad-bt-p" disabled={list.length >= HERO_MAX} onClick={add}
                title={list.length >= HERO_MAX ? `최대 ${HERO_MAX}장입니다. 쓰지 않는 배너를 지운 뒤 추가하세요` : ''}>
                <Plus size={13} /> 배너 추가
              </button>
            </div>
          </div>
          {list.length >= HERO_MAX && (
            <p className="ad-hint ad-hmax">최대 {HERO_MAX}장이 찼습니다. 새 배너를 올리려면 쓰지 않는 배너를 지워 주세요(끄기만 하면 자리는 그대로 남습니다).</p>
          )}
          {guide && <div className="ad-pb" style={{ paddingBottom: 0 }}><SpecTable /></div>}

          <div className="ad-pb">
            {list.map((b, i) => {
              const [st, sk] = heroState(b);
              return (
                <div className="ad-hero-row" key={b.id} data-off={sk === 'live' ? '0' : '1'} {...headGo(() => setEdit(b.id))}>
                  <span className="ad-hero-n">{String(i + 1).padStart(2, '0')}</span>
                  <span className="ad-hero-th" data-tone={b.tone}>
                    {b.kind === 'full' ? <em>통이미지</em> : <em>{(b.kicker || '문구').split(' ')[0]}</em>}
                  </span>
                  <div className="ad-hero-tx">
                    <b>{b.t1 || '(제목 없음)'} {b.t2}</b>
                    <em><span className="ad-hst" data-s={sk}>{st}</span> {b.kind === 'full' ? '통이미지' : '문구 + 그림'}</em>
                    <span>
                      {b.open || '오늘'} ~ {b.close || '기한 없음'} · 연결 {b.link} · 클릭 {b.click.toLocaleString()}회
                    </span>
                  </div>
                  <div className="ad-hero-a">
                    <button className="ad-blk-x" onClick={() => move(i, -1)} disabled={i === 0} aria-label="위로"><ChevronUp size={14} /></button>
                    <button className="ad-blk-x" onClick={() => move(i, 1)} disabled={i === list.length - 1} aria-label="아래로"><ChevronDown size={14} /></button>
                    <button className="ad-tog" data-on={b.on ? '1' : '0'}
                      onClick={() => setList((p) => p.map((x) => (x.id === b.id ? { ...x, on: !x.on } : x)))} aria-label="노출" />
                    <button className="ad-bt ad-bt-sm" onClick={() => setEdit(b.id)}>수정</button>
                    <button className="ad-bt ad-bt-sm" disabled={list.length >= HERO_MAX} onClick={() => dup(b)} aria-label="복제"><Copy size={12} /></button>
                    {del === b.id ? (
                      <span className="ad-hdel">
                        <button className="ad-bt ad-bt-sm ad-bt-d" onClick={() => { setList((p) => p.filter((x) => x.id !== b.id)); setDel(null); }}>삭제</button>
                        <button className="ad-bt ad-bt-sm" onClick={() => setDel(null)}>취소</button>
                      </span>
                    ) : (
                      <button className="ad-bt ad-bt-sm ad-bt-d" onClick={() => setDel(b.id)} aria-label="삭제"><Trash2 size={12} /></button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </>
    );
  }

  const full = cur.kind === 'full';
  const chkArt = heroCheck(cur.img, HERO_SPEC.art);
  const chkPc = heroCheck(cur.pc, HERO_SPEC.pc);
  const chkMo = heroCheck(cur.mo, HERO_SPEC.mo);
  const errs = [];
  if (!cur.t1.trim()) errs.push(full ? '배너 이름(관리용)을 입력해 주세요' : '제목 첫 줄을 입력해 주세요');
  if (full && (!cur.pc || !cur.mo)) errs.push('통이미지는 PC용 · 휴대폰용 두 장이 모두 필요합니다');
  if (full && !cur.alt.trim()) errs.push('대체 텍스트를 입력해 주세요 — 이미지 속 글자를 그대로 적습니다');
  if ([...chkArt, ...chkPc, ...chkMo].some((x) => !x.ok)) errs.push('규격이 맞지 않는 이미지가 있습니다');
  if (cur.close && cur.open && cur.close < cur.open) errs.push('끝나는 날이 시작하는 날보다 앞입니다');
  if (!full && (cur.t1.length > 20 || cur.t2.length > 20)) errs.push('제목은 한 줄 20자 이내로 — 넘치면 PC에서 세 줄이 됩니다');
  const [st] = heroState(cur);

  return (
    <>
      <AdBack to={() => setEdit(null)} label="배너 목록">{cur.t1 || '배너 수정'}</AdBack>
      <AdNote page>
        <AlertCircle size={14} />
        <span>
          <b>권장은 ‘문구 + 그림’입니다.</b> 문구를 입력하면 휴대폰 · PC에 맞춰 저절로 줄바꿈되고, 날짜가 바뀌어도 고치기 쉽습니다.
          디자이너가 만든 이미지를 그대로 쓰실 때만 ‘통이미지’를 고르세요.
        </span>
      </AdNote>

      <div className="ad-home">
        <div>
          <div className="ad-sect">
            <div className="ad-sh"><i>1</i><b>형식</b><span>{st}</span></div>
            <div className="ad-sb">
              <div className="ad-hkind">
                {[['text', '문구 + 그림', '색 배경에 문구를 입력 · 오른쪽 그림은 자동 또는 이미지 1장', '권장'],
                  ['full', '통이미지', '글자까지 들어간 완성 이미지 · PC용과 휴대폰용 2장', '']].map(([k, n, d, tag]) => (
                  <button key={k} data-on={cur.kind === k ? '1' : '0'} onClick={() => set('kind', k)}>
                    <b>{n}{tag && <em>{tag}</em>}</b><span>{d}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {!full && (
            <div className="ad-sect">
              <div className="ad-sh"><i>2</i><b>배경과 그림</b></div>
              <div className="ad-sb">
                <div className="ad-row">
                  <span className="ad-lb">배경 색<Tip>절기 배너는 전례색을 따릅니다 — 고난주간 붉은 버건디, 부활절 하늘색, 대림절 보라, 성탄절 빨강, 연중 초록, 추수감사 황금. 하늘색처럼 밝은 바탕은 글자와 버튼이 저절로 짙은 색으로 바뀝니다.</Tip></span>
                  <div>
                    <div className="ad-tones">
                      {HERO_TONES.map(([k, n]) => (
                        <button key={k} data-tone={k} data-on={cur.tone === k ? '1' : '0'} onClick={() => set('tone', k)}>
                          <i /><span>{n}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
                <div className="ad-row">
                  <span className="ad-lb">오른쪽 그림</span>
                  <div>
                    <div className="ad-seg">
                      {[['sheet', '악보 인쇄'], ['cover', '곡집 표지'], ['cantata', '칸타타 곡집'], ['steps', '3단계 안내'], ['img', '이미지 올리기']].map(([k, n]) => (
                        <button key={k} data-on={cur.art === k ? '1' : '0'} onClick={() => set('art', k)}>{n}</button>
                      ))}
                    </div>
                    {cur.art === 'cantata' && (
                      <select className="ad-in" style={{ marginTop: 8 }} value={cur.book} onChange={(e) => set('book', e.target.value)}>
                        <option value="">곡집을 고르세요</option>
                        <option>갈보리 고난주간 칸타타</option>
                        <option>새벽의 노래 부활절 칸타타</option>
                        <option>중앙성가 52집</option>
                      </select>
                    )}
                    {cur.art === 'img' ? (
                      <div style={{ marginTop: 10 }}>
                        <HeroDrop k="art" file={cur.img} onSet={(v) => set('img', v)} />
                        <div className="ad-hguide"><HeroSafe k="art" /><p>
                          <b>960×680px</b> · {HERO_SPEC.art.fmt.join(' · ')} · 1MB 이하<br />
                          {HERO_SPEC.art.safe}. {HERO_SPEC.art.tip}. <b>글자는 넣지 마세요</b> — 문구 칸에 입력합니다.</p></div>
                      </div>
                    ) : (
                      <p className="ad-hint">자동 그림은 등록된 악보 · 곡집 표지로 그려집니다. 따로 올릴 파일이 없습니다.</p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {full && (
            <div className="ad-sect">
              <div className="ad-sh"><i>2</i><b>이미지 2장</b><span>PC · 휴대폰</span></div>
              <div className="ad-sb">
                <div className="ad-row">
                  <span className="ad-lb">PC용<em>*</em></span>
                  <div>
                    <HeroDrop k="pc" file={cur.pc} onSet={(v) => set('pc', v)} />
                    <div className="ad-hguide"><HeroSafe k="pc" /><p>
                      <b>2880×800px</b> · JPG · WebP · PNG · 1.5MB 이하<br />{HERO_SPEC.pc.safe}.</p></div>
                  </div>
                </div>
                <div className="ad-row">
                  <span className="ad-lb">휴대폰용<em>*</em></span>
                  <div>
                    <HeroDrop k="mo" file={cur.mo} onSet={(v) => set('mo', v)} />
                    <div className="ad-hguide"><HeroSafe k="mo" /><p>
                      <b>1080×1080px</b> · JPG · WebP · PNG · 800KB 이하<br />{HERO_SPEC.mo.safe}. {HERO_SPEC.mo.tip}.</p></div>
                  </div>
                </div>
                <div className="ad-row">
                  <span className="ad-lb">대체 텍스트<em>*</em><Tip>이미지 속 글자를 그대로 적어 주세요. 화면 낭독기와 검색엔진은 이 글자만 읽습니다.</Tip></span>
                  <div>
                    <textarea className="ad-in" rows={2} value={cur.alt} placeholder="예) 부활주일 칸타타 새벽의 노래 — 수록곡 보기"
                      onChange={(e) => set('alt', e.target.value)} />
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="ad-sect">
            <div className="ad-sh"><i>3</i><b>{full ? '관리용 이름' : '문구'}</b></div>
            <div className="ad-sb">
              {!full && (
                <div className="ad-row">
                  <span className="ad-lb">이름표 설명<Tip>배너 아래 이름표의 둘째 줄입니다. 「·」가 있으면 그 뒤만 나옵니다. 예: 부활주일 칸타타. 첫 줄은 제목의 「」 안 이름, 없으면 버튼 문구에서 자동으로 가져옵니다.</Tip></span>
                  <div>
                    <input className="ad-in" value={cur.kicker} onChange={(e) => set('kicker', e.target.value)} />
                  </div>
                </div>
              )}
              <div className="ad-row">
                <span className="ad-lb">{full ? '배너 이름' : '제목'}<em>*</em></span>
                <div>
                  <input className="ad-in" value={cur.t1} style={{ marginBottom: full ? 0 : 8 }} maxLength={30}
                    onChange={(e) => set('t1', e.target.value)} />
                  {!full && <input className="ad-in" value={cur.t2} maxLength={30} onChange={(e) => set('t2', e.target.value)} />}
                  <p className="ad-hint" data-bad={!full && (cur.t1.length > 20 || cur.t2.length > 20) ? '1' : '0'}>
                    {full ? '목록에서 구분하는 이름입니다. 고객 화면에는 나오지 않습니다.'
                      : `두 줄로 크게 표시됩니다. 한 줄 20자 이내 — 지금 ${cur.t1.length}자 / ${cur.t2.length}자`}</p>
                </div>
              </div>
              {!full && (
                <div className="ad-row">
                  <span className="ad-lb">설명<Tip><b>{'{성탄}'} {'{부활절}'}</b>을 넣으시면 남은 주 수로 자동 치환됩니다. 60자 이내를 권합니다.</Tip></span>
                  <div>
                    <textarea className="ad-in" rows={2} value={cur.sub} onChange={(e) => set('sub', e.target.value)} />
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="ad-sect">
            <div className="ad-sh"><i>4</i><b>버튼 · 연결 · 기간</b></div>
            <div className="ad-sb">
              {!full && (
                <div className="ad-row">
                  <span className="ad-lb">버튼 문구</span>
                  <input className="ad-in" value={cur.cta} maxLength={16} onChange={(e) => set('cta', e.target.value)} />
                </div>
              )}
              <div className="ad-row">
                <span className="ad-lb">누르면 이동<Tip>{full ? '통이미지는 배너 전체가 눌립니다.' : '버튼을 누르면 이동합니다.'} 클릭 수가 집계됩니다.</Tip></span>
                <div>
                  <select className="ad-in" value={cur.link} onChange={(e) => set('link', e.target.value)}>
                    <option>곡집 · 갈보리 고난주간 칸타타</option>
                    <option>곡집 · 새벽의 노래 부활절 칸타타</option>
                    <option>컬렉션 · 이 산 위에</option>
                    <option>컬렉션 · 갈보리로 가는 길</option>
                    <option>곡집 · 중앙성가 52집</option>
                    <option>분류 · 교회음악</option>
                    <option>분류 · 합창</option>
                    <option>이용안내</option>
                  </select>
                </div>
              </div>
              <div className="ad-row">
                <span className="ad-lb">노출 기간<Tip>끝나는 날을 비우면 끌 때까지 나옵니다. 절기 배너는 절기 다음 날로 정해 두세요.</Tip></span>
                <div>
                  <div className="ad-2">
                    <input className="ad-in" type="date" value={cur.open} onChange={(e) => set('open', e.target.value)} />
                    <input className="ad-in" type="date" value={cur.close} onChange={(e) => set('close', e.target.value)} />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="ad-pv">
          <div className="ad-pv-h">
            <b><Eye size={13} /> 고객 화면 미리보기</b>
            <span>입력하는 대로 반영됩니다</span>
          </div>
          <div className="ad-pv-frame">
            <div className="ad-pv-bar"><i /><i /><i /><span>sheet.joongangart.co.kr</span></div>
            <div className="ad-pv-body" style={{ padding: 0 }}>
              {full ? (
                <div className="ad-heropv is-full">
                  {cur.pc ? (cur.pc.url ? <img className="ad-heropv-full" src={cur.pc.url} alt="" style={{ objectFit: 'cover' }} /> : <span className="ad-heropv-full">PC 이미지 {cur.pc.w}×{cur.pc.h}</span>) : <HeroSafe k="pc" />}
                  <HeroTabs list={list} cur={cur} full />
                </div>
              ) : (
                <div className="ad-heropv" data-tone={cur.tone}>
                  {cur.art === 'img' && cur.img && (cur.img.url ? <img className="ad-heropv-img" src={cur.img.url} alt="" style={{ objectFit: 'contain' }} /> : <span className="ad-heropv-img" />)}
                  <b>{cur.t1 || '제목을 입력하세요'}<br />{cur.t2}</b>
                  <span>{heroFill(cur.sub)}</span>
                  <i>{cur.cta || '버튼 문구'} →</i>
                  {['cantata', 'cover', 'sheet'].includes(cur.art) && <div className="ad-heropv-art" data-art={cur.art} aria-hidden="true"><u /><u /></div>}
                  <HeroTabs list={list} cur={cur} />
                </div>
              )}
              <div className="ad-heropv-pick">
                바로 찾기
                <div><s>부활절</s><s>성탄절</s><s>일반예배</s></div>
              </div>
            </div>
          </div>
          <div className="ad-hspec-mini">
            <b>이 형식에 올릴 파일</b>
            {(full ? ['pc', 'mo'] : cur.art === 'img' ? ['art'] : []).map((k) => (
              <span key={k}>{HERO_SPEC[k].n} <em>{HERO_SPEC[k].w}×{HERO_SPEC[k].h}px</em></span>
            ))}
            {!full && cur.art !== 'img' && <span>없음 — 자동 그림을 씁니다</span>}
          </div>
        </div>
      </div>

      <div className="ad-save">
        <div className="ad-save-l">
          <AlertCircle size={14} />
          {errs.length ? <span className="ad-herr">{errs[0]}{errs.length > 1 ? ` 외 ${errs.length - 1}건` : ''}</span>
            : cur.open > HERO_TODAY ? `${cur.open}부터 노출됩니다` : '저장하면 바로 노출됩니다'}
        </div>
        <div className="ad-save-r">
          <button className="ad-bt" onClick={() => setEdit(null)}>목록으로</button>
          <button className="ad-bt ad-bt-p" disabled={errs.length > 0} onClick={() => { setEdit(null); adToast(AD_SAVED); }}>
            <Check size={13} /> 저장
          </button>
        </div>
      </div>
    </>
  );
}

/* ══════════ 컬렉션 기획전 ══════════ */
/* 상태는 적어 두지 않고 공개 기간으로 정합니다(12/23) — 전에는 글자로 박혀 있어 공개일이 지나도 「예약」으로 남았습니다 */
const collSt = (c) => collState(c, HERO_TODAY);
/* 원본은 src/collections-seed.mjs — 고객 화면과 같은 파일. 여기서 저장하면 같은 브라우저의 고객 화면에 바로 나옵니다(12/24) */
const COLLS = collLoad(COLL_SEED).map((c) => ({ ...c, st: collSt(c), n: c.codes.length }));
const COLL_TITLE = {"JA501024": "종려나무 가지 들고", "JA502012": "십자가 그 사랑", "JA052015": "살아나신 주", "JA504002": "새벽 빛 오던 날", "JA503001": "예루살렘에 들어가시니", "JA503003": "겟세마네의 기도", "JA509008": "골고다 언덕 위에", "JA503006": "다 이루었다", "JA501019": "나는 네 아버지라", "JA052011": "높은 곳에 계신 주께", "JA501012": "행복한 기쁨", "JA509003": "주 사랑 안에", "JA502007": "찬양의 하모니"};
const songOf = (code) => { const x = SCORES.find((q) => q.code === code); return { t: x ? x.t : COLL_TITLE[code] || royTitle(code), b: x ? x.b || '낱곡' : (Object.entries(BOOK_CODE).find(([, v]) => code.startsWith(v[0])) || ['낱곡'])[0] }; };

/* ── 컬렉션 (D-10) ──
   12/24 오후 — 절기뿐 아니라 사람(편곡 · 작곡) · 주제 컬렉션도 같은 화면 틀로 만듭니다(인광님: 「신상우 편곡 컬렉션이라면 운영 페이지에서 구성이 가능한 거야?」).
   고르는 종류는 물어보는 칸과 기본값만 바꾸고, 고객 화면은 하나입니다. 미리보기는 흉내가 아니라 고객 화면(sheet.html)을 그대로 띄웁니다 */
const COLL_SONGS = () => {   /* 넣을 수 있는 악보 — 판매중인 것만. 관리자에서 방금 고친 상태 · 곡명이 앞섭니다 */
  const own = new Map(SCORES.map((x) => [x.code, x]));
  return [...SHOP_SONGS.map((p) => { const o = own.get(p.code); return { code: p.code, t: o ? o.t : p.title, b: p.book || '낱곡', who: peopleOf(p).map((x) => x.name), role: peopleOf(p).map((x) => `${x.role} ${x.name}`).join(', '), s: [].concat(p.season || []), st: o ? o.st : '판매중' }; }),
    ...SCORES.filter((x) => !SHOP_SONGS.some((p) => p.code === x.code)).map((x) => ({ code: x.code, t: x.t, b: x.b || '낱곡', who: (RIGHTS[x.code] || []).map((r) => r.n), role: (RIGHTS[x.code] || []).map((r) => `${r.r} ${r.n}`).join(', '), s: x.season || [], st: x.st }))].filter((x) => x.st === '판매중');
};
const collHit = (x, q) => { const hay = [x.t, x.b, x.code, ...x.who, ...x.s].join(' ').replace(/\s+/g, '').toLowerCase(); return q.trim().toLowerCase().split(/\s+/).every((w) => hay.includes(w)); };

/* 악보 찾아 넣기 — 악보가 수천 곡이어도 쓸 수 있게 고르기 목록(select) 대신 찾기로. 종류에 맞는 말이 미리 들어갑니다 */
function CollFind({ start, picks, onAdd, onClose }) {
  const [q, setQ] = useState(start || ''); const room = COLL_LIMIT.songs - picks.length;
  const hits = COLL_SONGS().filter((x) => !q.trim() || collHit(x, q)); const left = hits.filter((x) => !picks.includes(x.code));
  return (
    <div className="ad-cfind">
      <div className="ad-cfind-h"><input className="ad-in" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="곡명 · 사람 이름 · 곡집 · 절기 · 상품코드" aria-label="넣을 악보 찾기" />
        <button className="ad-bt" onClick={onClose}>닫기</button></div>
      <p>판매중 악보 {hits.length}곡{left.length > 1 && room > 0 && q.trim() ? <> · <button className="ad-bt ad-bt-sm" onClick={() => onAdd(left.slice(0, room).map((x) => x.code))}>{left.length > room ? `앞에서부터 ${room}곡 넣기` : `${left.length}곡 모두 넣기`}</button></> : null}{room <= 0 ? ` · ${COLL_LIMIT.songs}곡을 다 채웠습니다` : ''}</p>
      <ul>{hits.slice(0, 30).map((x) => { const on = picks.includes(x.code); return (
        <li key={x.code}><div><b>{x.t}</b><span>{x.b} · {x.role || '권리자 없음'} · {x.code}</span></div>
          <button className="ad-bt ad-bt-sm" disabled={on || room <= 0} onClick={() => onAdd([x.code])}>{on ? '넣음' : '넣기'}</button></li>); })}</ul>
      {hits.length > 30 && <p>앞의 30곡만 보입니다. 찾는 말을 더 적어 좁혀 주세요.</p>}
      {!hits.length && <p>맞는 악보가 없습니다. 판매 중지했거나 작성중인 악보는 나오지 않습니다.</p>}
    </div>
  );
}

/* 실제 고객 화면 미리보기 — sheet.html?pv=1을 안에 띄우고, 적는 대로 값을 보냅니다 */
function CollLive({ c }) {
  const box = useRef(null); const fr = useRef(null); const now = useRef(c); now.current = c;
  const [w, setW] = useState(390); const [bw, setBw] = useState(400); const ready = useRef(false);
  const send = () => { try { fr.current.contentWindow.postMessage({ type: 'ja-pv', coll: now.current }, '*'); } catch (e) { /* 아직 안 열림 */ } };
  useEffect(() => {
    const m = (e) => { if (fr.current && e.source === fr.current.contentWindow && e.data && e.data.type === 'ja-pv-ready') { ready.current = true; send(); } };
    const r = () => box.current && setBw(box.current.clientWidth); r();
    window.addEventListener('message', m); window.addEventListener('resize', r); return () => { window.removeEventListener('message', m); window.removeEventListener('resize', r); };
  }, []);
  useEffect(() => { if (!ready.current) return undefined; const t = setTimeout(send, 150); return () => clearTimeout(t); }, [JSON.stringify(c)]);
  const k = bw / w; const h = (box.current ? box.current.clientHeight : 640) / k;
  return (
    <div className="ad-pv ad-collv">
      <div className="ad-pv-h"><b><Eye size={13} /> 실제 고객 화면</b>
        <div className="ad-collv-sw">{[[390, '휴대폰'], [1440, 'PC']].map(([v, n]) => <button key={v} data-on={w === v ? '1' : '0'} onClick={() => setW(v)}>{n}</button>)}</div></div>
      <div className="ad-collv-f" ref={box}><iframe ref={fr} title="컬렉션 고객 화면 미리보기" src="sheet.html?home=a&pv=1#/collection/__pv" style={{ width: w, height: h, transform: `scale(${k})` }} /></div>
    </div>
  );
}
const Cnt = ({ v, n }) => { const l = String(v || '').length; return l > n * 0.7 ? <i className="ad-cnt" data-over={l > n ? '1' : '0'}>{l} / {n}</i> : null; };
/* 사진 — 긴 쪽 480px JPEG로 줄여 담습니다. 실서비스는 POST /uploads로 올립니다 */
const photoIn = (f) => new Promise((ok, no) => { const u = URL.createObjectURL(f); const im = new Image(); im.onload = () => { const r = Math.min(1, 480 / Math.max(im.width, im.height)); const cv = document.createElement('canvas'); cv.width = Math.round(im.width * r); cv.height = Math.round(im.height * r); cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height); URL.revokeObjectURL(u); ok(cv.toDataURL('image/jpeg', 0.85)); }; im.onerror = no; im.src = u; });

function CollAdmin() {
  const [edit, setEdit] = useState(null); const [d, setD] = useState({}); const [picks, setPicks] = useState([]);
  const [rows, setRows] = useState(() => [...COLLS]); const [fil, setFil] = useState(''); const [find, setFind] = useState(false); const [bad, setBad] = useState(null); const [del, setDel] = useState(false);
  const keep = (next) => { COLLS.splice(0, COLLS.length, ...next); setRows([...COLLS]); return collStore(COLLS.map(({ st, n, ...x }) => x)); };
  const dRow = useDragSort('colls', (fn) => keep(fn(COLLS))); const dPick = useDragSort('coll-picks', setPicks);
  const set = (k, v) => { setBad(null); setD((p) => ({ ...p, [k]: v })); };
  const who = (k, v) => { setBad(null); setD((p) => ({ ...p, person: { ...(p.person || {}), [k]: v } })); };
  const note = (code, k, v) => setD((p) => ({ ...p, notes: { ...p.notes, [code]: { ...((p.notes || {})[code] || {}), [k]: v } } }));
  const open = (c, id) => { setD({ ...c, person: { ...(c.person || {}) }, notes: { ...(c.notes || {}) } }); setPicks([...(c.codes || [])]); setBad(null); setDel(false); setFind(false); setEdit(id); };
  const blank = (kind) => ({ kind, ko: '', head: '', en: '', season: kind === 'season' ? SEASON_DATA[0].n : '', person: kind === 'person' ? { name: '', role: '편곡', intro: '' } : {}, tone: COLL_KINDS[kind].tone, flow: COLL_KINDS[kind].flow, lead: '', body: '', open: ymd(adNow()), close: '', codes: [], notes: {} });
  const K = COLL_KINDS[d.kind] || COLL_KINDS.theme;
  /* 종류를 바꾸면 그 종류의 기본값(색 · 순서)을 넣되, 이미 적은 글과 악보는 그대로 둡니다 */
  const toKind = (k) => { setBad(null); setD((p) => ({ ...p, kind: k, tone: COLL_KINDS[k].tone, flow: COLL_KINDS[k].flow, season: k === 'season' ? p.season || SEASON_DATA[0].n : p.season, person: k === 'person' ? { role: '편곡', ...(p.person || {}) } : p.person })); };
  const out = () => ({ ...d, season: d.kind === 'season' ? d.season : '', person: d.kind === 'person' ? d.person : null, codes: picks, notes: Object.fromEntries(picks.filter((k) => { const t = (d.notes || {})[k]; return t && (t.label || t.why); }).map((k) => [k, d.notes[k]])) });
  const save = (hold) => {
    const x = { ...out(), hold: !!hold }; const err = collCheck(x, { draft: hold });
    if (err) { setBad(err); adToast(err[1]); setTimeout(() => { const e = document.querySelector(`[data-f="${err[0]}"]`); if (e) e.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 30); return; }
    const id = edit === 'new' ? `c${Date.now().toString(36)}` : edit; const row = { ...x, id, rev: d.rev || 0 }; row.st = collSt(row); row.n = picks.length;
    const ok = keep(edit === 'new' ? [row, ...COLLS] : COLLS.map((c) => (c.id === id ? row : c))); setEdit(null);
    adToast(!ok ? '이 브라우저에 저장하지 못했습니다 — 사진을 줄이거나 빼 주세요' : hold ? '임시 저장했습니다 — 고객에게는 보이지 않습니다' : row.st === '공개중' ? '저장했습니다 — 지금 고객 화면에 나옵니다' : `저장했습니다 — ${row.st}`);
  };
  const names = [...new Set(COLL_SONGS().flatMap((x) => x.who))].sort((a, b) => a.localeCompare(b, 'ko'));

  if (!edit) {
    const list = rows.filter((c) => !fil || c.st === fil); const kindOf = (c) => (c.kind === 'season' ? c.season : c.kind === 'person' ? `${(c.person || {}).name} ${(c.person || {}).role || ''}` : '');
    return (
      <>
        <AdNote page>
          <Sparkles size={14} />
          <span><b>컬렉션은 중앙아트가 고르고 이유를 붙여 건네는 악보 묶음입니다.</b> 절기, 편곡자 한 사람, 주제 어느 것으로도 만들 수 있고 고객 화면의 틀은 같습니다.
            목록의 순서가 고객 화면 「컬렉션」 모음의 순서입니다. 크기는 모두 같습니다. 공개중인 것이 하나뿐이면 모음 없이 바로 그 컬렉션이 열리고, 하나도 없으면 메뉴 「컬렉션」이 숨겨집니다.</span>
        </AdNote>
        <div className="ad-panel">
          <div className="ad-ph">
            <div><b>컬렉션 {rows.length}개</b></div>
            <div className="ad-cfil">{['', '공개중', '예약', '작성중', '기간 끝남'].map((x) => { const n = rows.filter((c) => !x || c.st === x).length; return x && !n ? null : <button key={x || 'all'} data-on={fil === x ? '1' : '0'} onClick={() => setFil(x)}>{x || '전체'} {n}</button>; })}</div>
            <button className="ad-bt ad-bt-p" onClick={() => open(blank('season'), 'new')}><Plus size={13} /> 컬렉션 만들기</button>
          </div>
          <table className="ad-tbl">
            <thead><tr><th style={{ width: 40 }} aria-label="순서" /><th>제목</th><th style={{ width: 170 }}>종류</th><th className="c" style={{ width: 64 }}>곡수</th><th className="c" style={{ width: 190 }}>공개 기간</th><th className="c" style={{ width: 84 }}>상태</th><th className="r" style={{ width: 100 }}>매출</th><th className="c" style={{ width: 190 }}>관리</th></tr></thead>
            <tbody>
              {list.map((c) => { const i = rows.indexOf(c); const g = dRow(i); return (
                <tr key={c.id} {...rowGo(() => open(c, c.id), `${c.ko} 수정`)} {...g.row}>
                  <td onClick={(e) => e.stopPropagation()}>{!fil && <span {...g.grip}><GripVertical size={14} /></span>}</td>
                  <td className="ad-tt">{c.ko}</td>
                  <td>{COLL_KINDS[c.kind].short}{kindOf(c) ? ` · ${kindOf(c)}` : ''}</td>
                  <td className="c">{c.n}곡</td>
                  <td className="c" style={{ fontSize: 12, color: 'var(--tx3)' }}>{c.open} ~ {c.close || '계속'}</td>
                  <td className="c"><span className="ad-st" data-s={c.st}>{c.st}</span></td>
                  <td className="r" style={{ fontWeight: 600 }}>{c.rev ? won(c.rev) : '—'}</td>
                  <td className="c" onClick={(e) => e.stopPropagation()}>
                    <button className="ad-bt ad-bt-sm" onClick={() => open(c, c.id)}>수정</button>{' '}
                    <button className="ad-bt ad-bt-sm" title="내용과 악보를 그대로 가져와 새로 만듭니다" onClick={() => open({ ...c, ko: '', head: '', open: ymd(adNow()), close: '', rev: 0, hold: false }, 'new')}>복제</button>{' '}
                    {c.st === '공개중' && <a className="ad-bt ad-bt-sm" href={`sheet.html?home=a#/collection/${c.id}`} target="_blank" rel="noopener noreferrer">보기</a>}
                  </td>
                </tr>); })}
            </tbody>
          </table>
        </div>
        {collTouched() && <HintMore><span className="ad-csaved">시안에서는 이 브라우저에만 저장됩니다. 같은 브라우저로 악보몰을 열면 바꾼 내용이 보입니다.
          <button className="ad-bt ad-bt-sm" onClick={() => { collReset(); COLLS.splice(0, COLLS.length, ...COLL_SEED.map((c) => ({ ...c, st: collSt(c), n: c.codes.length }))); setRows([...COLLS]); setFil(''); adToast('처음 시안 상태로 되돌렸습니다'); }}><RotateCcw size={12} /> 처음 상태로</button></span></HintMore>}
      </>
    );
  }

  const F = ({ f, children }) => (bad && bad[0] === f ? <p className="ad-cfix">{bad[1]}</p> : null);
  const start = d.kind === 'person' ? (d.person || {}).name : d.kind === 'season' ? d.season : '';
  return (
    <>
      <AdBack to={() => setEdit(null)} label="컬렉션">{d.ko || '새 컬렉션'}</AdBack>
      <div className="ad-home">
        <div>
          <div className="ad-sect">
            <div className="ad-sh"><b>어떤 컬렉션인가요</b></div>
            <div className="ad-sb"><div className="ad-ckind" data-f="kind">{Object.entries(COLL_KINDS).map(([k, v]) => <button key={k} data-on={d.kind === k ? '1' : '0'} aria-pressed={d.kind === k} onClick={() => toKind(k)}><b>{v.n}</b><span>{v.d}</span></button>)}</div></div>
          </div>

          <div className="ad-sect">
            <div className="ad-sh"><b>제목과 소개</b></div>
            <div className="ad-sb">
              {d.kind === 'season' && (
                <div className="ad-row" data-f="season"><span className="ad-lb">절기<em>*</em><Tip>분류 관리의 절기입니다. 절기 날짜가 있으면 고객 화면에 「부활절까지 N일」이 나오고, 날짜가 지나면 컬렉션도 내려갑니다.</Tip></span>
                  <div className="ad-seg">{SEASON_DATA.map((x) => <button key={x.n} data-on={d.season === x.n ? '1' : '0'} onClick={() => set('season', x.n)}>{x.n}</button>)}</div></div>)}
              {d.kind === 'person' && (<>
                <div className="ad-row" data-f="person"><span className="ad-lb">이름<em>*</em><Tip>악보에 등록된 권리자 이름과 같게 적으면 「악보 전체 보기」로 이어집니다.</Tip></span>
                  <div><div className="ad-cwho"><input className="ad-in" list="coll-names" value={(d.person || {}).name || ''} onChange={(e) => who('name', e.target.value)} placeholder="예: 신상우" /><datalist id="coll-names">{names.map((n) => <option key={n} value={n} />)}</datalist>
                    <div className="ad-seg">{COLL_ROLES.map((r) => <button key={r} data-on={(d.person || {}).role === r ? '1' : '0'} onClick={() => who('role', r)}>{r}</button>)}</div></div><F f="person" /></div></div>
                <div className="ad-row"><span className="ad-lb">사람 소개<Tip>선택. 약력은 본인에게 확인한 내용만 적어 주세요. 비우면 자리째 빠집니다.</Tip></span>
                  <div><textarea className="ad-in" rows={2} value={(d.person || {}).intro || ''} onChange={(e) => who('intro', e.target.value)} /><Cnt v={(d.person || {}).intro} n={COLL_LIMIT.intro} /></div></div>
                <div className="ad-row"><span className="ad-lb">사진<Tip>선택. 본인이 쓰도록 허락한 사진만 올려 주세요. 없어도 화면이 비어 보이지 않습니다.</Tip></span>
                  <div className="ad-cphoto">{(d.person || {}).photo && <img src={d.person.photo} alt="" />}
                    <label className="ad-bt"><Upload size={13} /> {(d.person || {}).photo ? '바꾸기' : '사진 올리기'}<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => { const f = e.target.files[0]; if (f) photoIn(f).then((u) => who('photo', u)).catch(() => adToast('이 사진은 열 수 없습니다')); e.target.value = ''; }} /></label>
                    {(d.person || {}).photo && <button className="ad-bt" onClick={() => who('photo', '')}>빼기</button>}</div></div>
              </>)}
              <div className="ad-row" data-f="ko"><span className="ad-lb">제목<em>*</em><Tip>가장 크게 보이는 이름입니다. 곡집 이름과 겹치지 않게 지어 주세요.</Tip></span>
                <div><input className="ad-in" value={d.ko} placeholder={K.ko} onChange={(e) => set('ko', e.target.value)} /><Cnt v={d.ko} n={COLL_LIMIT.ko} /><F f="ko" /></div></div>
              <div className="ad-row" data-f="lead"><span className="ad-lb">한 줄 소개</span>
                <div><textarea className="ad-in" rows={2} value={d.lead} placeholder={K.lead} onChange={(e) => set('lead', e.target.value)} /><Cnt v={d.lead} n={COLL_LIMIT.lead} /><F f="lead" /></div></div>
              <div className="ad-row" data-f="body"><span className="ad-lb">묶은 이유<Tip>왜 이 곡들을 함께 골랐는지 적어 주세요. 고객 화면에서 두 번째로 크게 보입니다. 비우면 바로 악보가 나옵니다.</Tip></span>
                <div><textarea className="ad-in" rows={3} value={d.body} onChange={(e) => set('body', e.target.value)} /><Cnt v={d.body} n={COLL_LIMIT.body} /><F f="body" /></div></div>
              <div className="ad-row" data-f="tone"><span className="ad-lb">색<Tip>머리와 카드 색입니다. 아래 작은 글씨는 어울리는 절기이고, 다른 컬렉션에도 자유롭게 쓰실 수 있습니다.</Tip></span>
                <div className="ad-mood">{COLL_TONES.map(([k, n, x]) => <button key={k} data-on={d.tone === k ? '1' : '0'} onClick={() => set('tone', k)}><i data-tone={k} /><b>{n}</b>{d.kind === 'season' && <span>{x}</span>}</button>)}</div></div>
              <div className="ad-row" data-f="close"><span className="ad-lb">공개 기간<Tip>그 기간에만 보입니다. 끝나는 날을 비우면 계속 보입니다.</Tip></span>
                <div><div className="ad-2"><input className="ad-in" type="date" aria-label="시작하는 날" value={d.open} onChange={(e) => set('open', e.target.value)} /><input className="ad-in" type="date" aria-label="끝나는 날" value={d.close} onChange={(e) => set('close', e.target.value)} /></div><F f="close" /></div></div>
              <div className="ad-row" data-f="head"><span className="ad-lb">제목 윗줄<Tip>비우면 「{d.kind === 'person' ? '신상우 편곡 6곡' : '중앙아트가 고른 6곡'}」처럼 저절로 만들어집니다. 곡 수를 직접 적으면 나중에 어긋날 수 있습니다.</Tip></span>
                <div><input className="ad-in" value={d.head || ''} placeholder="비우면 자동" onChange={(e) => set('head', e.target.value)} /><Cnt v={d.head} n={COLL_LIMIT.head} /><F f="head" /></div></div>
            </div>
          </div>

          <div className="ad-sect" data-f="codes">
            <div className="ad-sh"><b>악보와 고른 이유</b><span>{picks.length} / {COLL_LIMIT.songs}곡</span></div>
            <div className="ad-sb"><F f="codes" /><F f="notes" />
              {picks.length > 1 && <label className="ad-ck ad-cflow"><input type="checkbox" checked={!!d.flow} onChange={(e) => set('flow', e.target.checked)} />
                <span>부르는 순서가 있는 컬렉션 <Tip>켜면 고객 화면에서 곡을 위에서 아래로 선으로 잇습니다. 순서대로 부르는 묶음에만 켜세요.</Tip></span></label>}
              <div className="ad-picks">
                {picks.map((c, pi) => {
                  const sc = COLL_SONGS().find((x) => x.code === c); const nt = (d.notes || {})[c] || {}; const g = dPick(pi); const mv = (to) => setPicks((p) => { const n = [...p]; const [x] = n.splice(pi, 1); n.splice(to, 0, x); return n; });
                  return (
                    <div className="ad-cpick" key={c} {...g.row}>
                      <div className="ad-pick"><span {...g.grip}><GripVertical size={14} /></span><b>{sc ? sc.t : songOf(c).t}</b><span>{sc ? sc.b : '판매중이 아니라 고객에게 보이지 않습니다'}</span>
                        <span className="ad-cmv"><button disabled={!pi} aria-label="위로" onClick={() => mv(pi - 1)}><ChevronUp size={14} /></button><button disabled={pi === picks.length - 1} aria-label="아래로" onClick={() => mv(pi + 1)}><ChevronDown size={14} /></button>
                          <button onClick={() => setPicks((p) => p.filter((x) => x !== c))} aria-label={`${sc ? sc.t : c} 빼기`}><X size={13} /></button></span></div>
                      <div className="ad-cnote">
                        <label><span>{K.label}</span><input className="ad-in" maxLength={COLL_LIMIT.label} value={nt.label || ''} placeholder={K.labelEx} onChange={(e) => note(c, 'label', e.target.value)} /></label>
                        <label><span>고른 이유</span><textarea className="ad-in" rows={2} maxLength={COLL_LIMIT.why} value={nt.why || ''} placeholder="비우면 악보의 소개 글이 나옵니다" onChange={(e) => note(c, 'why', e.target.value)} /></label>
                      </div>
                    </div>);
                })}
              </div>
              {find ? <CollFind key={start} start={start} picks={picks} onAdd={(cs) => { setBad(null); setPicks((p) => [...p, ...cs.filter((x) => !p.includes(x))].slice(0, COLL_LIMIT.songs)); }} onClose={() => setFind(false)} />
                : picks.length < COLL_LIMIT.songs ? <button className="ad-add" style={{ marginTop: 8 }} onClick={() => setFind(true)}><Plus size={13} /> {d.kind === 'person' && start ? `${start} 악보 찾아 넣기` : '악보 찾아 넣기'}</button> : <p className="ad-cfull">한 컬렉션에는 {COLL_LIMIT.songs}곡까지 담을 수 있습니다.</p>}
              {picks.length > 0 && <HintMore>{K.label}{K.label === '묶음' ? '이' : '가'} 같은 곡이 이어져 있으면 고객 화면에서 한 묶음으로 보입니다.</HintMore>}
            </div>
          </div>
          {edit !== 'new' && <p>{del ? <><b className="ad-cfix">지우면 되돌릴 수 없습니다. 잠시 숨기려면 임시 저장을 쓰세요.</b><button className="ad-bt" onClick={() => { keep(COLLS.filter((c) => c.id !== edit)); setEdit(null); adToast('컬렉션을 지웠습니다 — 악보는 그대로입니다'); }}>지웁니다</button> <button className="ad-bt" onClick={() => setDel(false)}>그대로 두기</button></> : <button className="ad-bt" onClick={() => setDel(true)}><Trash2 size={13} /> 컬렉션 지우기</button>}</p>}
        </div>
        <CollLive c={out()} />
      </div>

      <div className="ad-save">
        <div className="ad-save-l"><AlertCircle size={14} />{d.close && d.close < HERO_TODAY ? '끝나는 날이 지나 고객에게 보이지 않습니다' : d.open > HERO_TODAY ? `${d.open}부터 공개됩니다` : '저장하면 바로 공개됩니다'}</div>
        <div className="ad-save-r">
          <button className="ad-bt" onClick={() => setEdit(null)}>목록으로</button>
          <button className="ad-bt" onClick={() => save(true)}>임시 저장</button>
          <button className="ad-bt ad-bt-p" onClick={() => save(false)}><Check size={13} /> 저장</button>
        </div>
      </div>
    </>
  );
}

/* ══════════ 분류 관리 ══════════ */
function CatAdmin() {
  /* 고객 화면에서 "분류처럼" 쓰이는 기준 정보를 모두 여기서 편집합니다.
     분류 · 편성·반주 · 절기 — 악보 등록의 선택지와 고객 화면 문구가 여기서 나옵니다. */
  const [tab, setTab] = useState('cat');
  const [cats, setCats] = useBacked(CAT_DATA, nameBack(CATS, (x) => x.n));
  const dCat = useDragSort('cats', setCats);
  const [open, setOpen] = useState(null);
  const [voices, setVoices] = useBacked(VOICE_DATA, nameBack(VOICES, (x) => x.v));
  const [accs, setAccs] = useBacked(ACC_DATA, nameBack(ACCS, (x) => x.v));
  const [seasons, setSeasons] = useBacked(SEASON_DATA, nameBack(SEASONS, (x) => x.n));
  const [kid, setKid] = useState('');
  const upCat = (n, k, v) => setCats((p) => p.map((c) => (c.n === n ? { ...c, [k]: v } : c)));
  /* 분류 삭제 — 그 분류를 쓰는 악보가 있으면 막습니다. 지운 뒤 되돌릴 수 있습니다 */
  const delCat = (c) => {
    if (c.cnt > 0) { adToast(`‘${c.n}’에 악보 ${c.cnt}곡이 있어 지울 수 없습니다 — 악보를 다른 분류로 옮긴 뒤 지워 주세요`); return; }
    const keep = cats;
    setCats((p) => p.filter((x) => x.n !== c.n));
    if (open === c.n) setOpen(null);
    adToast(`‘${c.n}’ 분류를 지웠습니다`, { label: '되돌리기', run: () => setCats(keep) });
  };
  const mvCat = (i, dir) => setCats((p) => {
    const a = [...p]; const j = i + dir; if (j < 0 || j >= a.length) return p;
    [a[i], a[j]] = [a[j], a[i]]; return a;
  });
  const TABS = [['cat', '분류'], ['code', '편성 · 반주'], ['season', '절기']];

  return (
    <>
      <AdNote page>
        <AlertCircle size={14} />
        <span>
          <b>고객 화면에서 악보를 나누는 기준을 정합니다.</b> 여기 있는 값이
          악보 등록의 선택지가 되고, 상세 페이지·목록·홈 화면의 문구로 나갑니다.
          <b> 코드에 박혀 있는 값은 없습니다.</b><br />
          <b>지우기(×)는 그 값을 쓰는 악보가 한 곡도 없을 때만 됩니다</b> — 분류 · 편성 · 반주 · 절기 모두 같습니다.{' '}
          악보가 있으면 자물쇠(<Lock size={11} style={{ verticalAlign: '-1px' }} />)로 바뀌고,
          눌러 보시면 몇 곡이 남아 있는지 알려 드립니다. 그 악보들을 다른 분류로 옮기면 지울 수 있습니다.
        </span>
      </AdNote>

      <div className="ad-poltabs ad-cattabs">
        {TABS.map(([k, n]) => (
          <button key={k} data-on={tab === k ? '1' : '0'} onClick={() => setTab(k)}>{n}</button>
        ))}
      </div>

      {tab === 'cat' && (
        <div className="ad-panel">
          <div className="ad-ph">
            <div><b>분류 {cats.length}개</b><span>전체 분류 펼침 순서 · 노출 · 소개 문구 · 하위 분류</span></div>
            <button className="ad-bt ad-bt-p" onClick={() => {
              let n = '새 분류'; let k = 2; while (cats.some((c) => c.n === n)) n = `새 분류 ${k++}`;
              setCats((p) => [...p, { n, en: 'NEW', cnt: 0, on: false, sub: '', kids: [] }]); setOpen(n);
              adToast('새 분류를 만들었습니다 — 이름과 소개를 입력한 뒤 켜 주세요');
            }}><Plus size={13} /> 분류 추가</button>
          </div>
          <div className="ad-pb">
            {cats.map((c, i) => (
              <div className="ad-blk" key={c.n} data-off={c.on ? '0' : '1'} data-open={open === c.n ? '1' : '0'} {...dCat(i).row}>
                <div className="ad-blk-h" {...headGo(() => setOpen(open === c.n ? null : c.n))}>
                  <span {...dCat(i).grip}><GripVertical size={15} /></span>
                  <div className="ad-blk-n">
                    <b>{c.n}</b>
                    {/* 곡 수는 등록된 악보로 자동 계산합니다 (예전에는 숫자가 박혀 있어 틀렸습니다) */}
                    <span>악보 {c.cnt}곡 · {c.en}</span>
                  </div>
                  <div className="ad-blk-a">
                    <button className="ad-blk-x" onClick={() => mvCat(i, -1)} disabled={i === 0} aria-label="위로"><ChevronUp size={14} /></button>
                    <button className="ad-blk-x" onClick={() => mvCat(i, 1)} disabled={i === cats.length - 1} aria-label="아래로"><ChevronDown size={14} /></button>
                    <button className="ad-tog" data-on={c.on ? '1' : '0'}
                      onClick={() => upCat(c.n, 'on', !c.on)} aria-label={c.on ? '숨기기' : '노출하기'} />
                    <button className="ad-set" data-on={open === c.n ? '1' : '0'} onClick={() => setOpen(open === c.n ? null : c.n)}
                      aria-expanded={open === c.n} aria-label={`${c.n} 설정 ${open === c.n ? '접기' : '펼치기'}`}>
                      {open === c.n ? <><ChevronUp size={13} /> 접기</> : <><Pencil size={12} /> 설정</>}
                    </button>
                    {/* 비활성 버튼은 '왜 안 되는지'를 말하지 못합니다.
                        그래서 잠금 표시로 바꾸되 눌리게 두고, 누르면 이유를 알려 줍니다 */}
                    <button className="ad-blk-x ad-blk-del" data-lock={c.cnt > 0 ? '1' : '0'}
                      onClick={() => delCat(c)}
                      title={c.cnt > 0
                        ? `악보 ${c.cnt}곡이 이 분류를 쓰고 있어 지울 수 없습니다 — 악보를 옮긴 뒤 지워 주세요`
                        : `‘${c.n}’ 분류 지우기`}
                      aria-label={c.cnt > 0 ? `${c.n} 지우기 — 악보 ${c.cnt}곡이 있어 잠김` : `${c.n} 지우기`}>
                      {c.cnt > 0 ? <Lock size={13} /> : <X size={14} />}
                    </button>
                  </div>
                </div>
                {open === c.n && (
                  <div className="ad-blk-b">
                    <div className="ad-row">
                      <span className="ad-lb">영문 표기</span>
                      <input className="ad-in" value={c.en} onChange={(e) => upCat(c.n, 'en', e.target.value)} />
                    </div>
                    <div className="ad-row">
                      <span className="ad-lb">소개 문구<Tip>분류 페이지 맨 위 큰 제목 아래에 나옵니다.</Tip></span>
                      <div>
                        <input className="ad-in" value={c.sub} onChange={(e) => upCat(c.n, 'sub', e.target.value)} />
                      </div>
                    </div>
                    <div className="ad-row">
                      <span className="ad-lb">하위 분류<Tip>상단 ‘전체 분류’를 펼치면 나오는 메뉴입니다.</Tip></span>
                      <div>
                        <div className="ad-ban">
                          {c.kids.map((k) => (
                            <span key={k}>{k}
                              <button onClick={() => upCat(c.n, 'kids', c.kids.filter((x) => x !== k))}
                                aria-label={`${k} 빼기`}><X size={11} /></button>
                            </span>
                          ))}
                        </div>
                        <div className="ad-sug-add">
                          <input className="ad-in" placeholder="하위 분류 추가" value={kid}
                            onChange={(e) => setKid(e.target.value)} />
                          <button className="ad-bt" disabled={!kid.trim()}
                            onClick={() => { upCat(c.n, 'kids', [...c.kids, kid.trim()]); setKid(''); }}>
                            <Plus size={13} /> 추가
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ))}
            <HintMore>꺼둔 분류는 악보 등록 선택지와 ‘전체 분류’ 펼침에서 빠지고, 그 분류로 연결된 상단 메뉴도 자동으로 숨겨집니다. 해당 악보는 검색으로만 찾을 수 있습니다. <b>상단 메뉴(GNB)의 순서·이름·하위 탭은 화면 관리 › 메뉴 구성</b>에서 정합니다.</HintMore>
          </div>
        </div>
      )}

      {tab === 'code' && (
        <div className="ad-codes">
          {[['편성', voices, setVoices, '상세 페이지 편성 아래 설명으로 나옵니다'],
            ['반주', accs, setAccs, '상세 페이지 반주 항목의 영문 표기로 나옵니다']].map(([nm, list, setList, hint]) => (
            <div className="ad-panel" key={nm}>
              <div className="ad-ph">
                <div><b>{nm} {list.length}종</b><span>{hint}</span></div>
                <button className="ad-bt ad-bt-sm"
                  onClick={() => setList((p) => [...p, { v: '새 항목', d: '', use: 0 }])}>
                  <Plus size={12} /> 추가
                </button>
              </div>
              <table className="ad-tbl">
                <thead><tr><th style={{ width: '38%' }}>값 (악보 등록에서 고르는 이름)</th>
                  <th>고객 화면 설명</th><th style={{ width: 44 }} /></tr></thead>
                <tbody>
                  {list.map((x, i) => (
                    <tr key={i}>
                      <td><input className="ad-in ad-in-sm" style={{ width: '100%' }} value={x.v}
                        onChange={(e) => setList((p) => p.map((y, j) => (j === i ? { ...y, v: e.target.value } : y)))} /></td>
                      <td><input className="ad-in ad-in-sm" style={{ width: '100%' }} value={x.d}
                        onChange={(e) => setList((p) => p.map((y, j) => (j === i ? { ...y, d: e.target.value } : y)))} /></td>
                      <td className="c"><button className="ad-blk-x ad-blk-del" data-lock={x.use > 0 ? '1' : '0'}
                        title={x.use > 0 ? `악보 ${x.use}곡이 ‘${x.v}’을(를) 쓰고 있어 지울 수 없습니다` : `‘${x.v}’ 지우기`}
                        aria-label={x.use > 0 ? `${x.v} 지우기 — 악보 ${x.use}곡이 있어 잠김` : `${x.v} 지우기`}
                        onClick={() => {
                          if (x.use > 0) { adToast(`악보 ${x.use}곡이 ‘${x.v}’을(를) 쓰고 있어 지울 수 없습니다 — 그 악보들의 ${nm}을 바꾼 뒤 지워 주세요`); return; }
                          const keep = list; setList((p) => p.filter((_, j) => j !== i));
                          adToast(`‘${x.v}’을(를) 지웠습니다`, { label: '되돌리기', run: () => setList(keep) });
                        }}>{x.use > 0 ? <Lock size={12} /> : <X size={13} />}</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
          <AdBox style={{ gridColumn: '1 / -1' }}>
            <b>왜 표로 관리하나요</b>
            <p>예전에는 화면에 ‘SATB면 혼성 4부, 아니면 혼성 3부’처럼 두 갈래만 박혀 있어서
              <b> 피아노 악보가 ‘혼성 3부 합창’, 오케스트라 총보가 ‘A Cappella’</b>로 나왔습니다.
              새 편성을 추가하면 여기서 설명까지 함께 넣어 주세요.</p>
          </AdBox>
        </div>
      )}

      {tab === 'season' && (
        <div className="ad-panel">
          <div className="ad-ph">
            <div><b>절기 {seasons.length}개</b><span>악보 등록의 절기 선택지 · 홈 ‘바로 찾기’ · 중앙아트 추천</span></div>
            <button className="ad-bt ad-bt-sm"
              onClick={() => setSeasons((p) => [...p, { n: '새 절기', d: '', date: '', on: false, use: 0 }])}>
              <Plus size={12} /> 절기 추가
            </button>
          </div>
          <table className="ad-tbl">
            <thead><tr><th style={{ width: 130 }}>이름</th><th>설명 (절기 목록 화면에 표시)</th>
              <th style={{ width: 150 }}>날짜</th><th className="c" style={{ width: 70 }}>노출</th><th style={{ width: 44 }} /></tr></thead>
            <tbody>
              {seasons.map((x, i) => {
                const upS = (k, v) => setSeasons((p) => p.map((y, j) => (j === i ? { ...y, [k]: v } : y)));
                return (
                  <tr key={i}>
                    <td><input className="ad-in ad-in-sm" style={{ width: '100%' }} value={x.n}
                      onChange={(e) => upS('n', e.target.value)} /></td>
                    <td><input className="ad-in ad-in-sm" style={{ width: '100%' }} value={x.d}
                      onChange={(e) => upS('d', e.target.value)} /></td>
                    <td><input className="ad-in ad-in-sm" style={{ width: '100%' }} type="date" value={x.date}
                      onChange={(e) => upS('date', e.target.value)} /></td>
                    <td className="c"><button className="ad-tog" data-on={x.on ? '1' : '0'}
                      onClick={() => upS('on', !x.on)} aria-label={x.on ? '숨기기' : '노출하기'} /></td>
                    <td className="c"><button className="ad-blk-x ad-blk-del" data-lock={x.use > 0 ? '1' : '0'}
                      title={x.use > 0 ? `악보 ${x.use}곡이 ‘${x.n}’ 절기로 되어 있어 지울 수 없습니다 — 끄기(노출)를 쓰세요` : `‘${x.n}’ 지우기`}
                      aria-label={x.use > 0 ? `${x.n} 지우기 — 악보 ${x.use}곡이 있어 잠김` : `${x.n} 지우기`}
                      onClick={() => {
                        if (x.use > 0) { adToast(`악보 ${x.use}곡이 ‘${x.n}’ 절기로 되어 있어 지울 수 없습니다 — 고객 화면에서 빼려면 노출을 끄세요`); return; }
                        const keep = seasons; setSeasons((p) => p.filter((_, j) => j !== i));
                        adToast(`‘${x.n}’ 절기를 지웠습니다`, { label: '되돌리기', run: () => setSeasons(keep) });
                      }}>{x.use > 0 ? <Lock size={12} /> : <X size={13} />}</button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="ad-pb" style={{ paddingTop: 0 }}>
            <HintMore>
              날짜가 없는 절기(일반예배)는 D-day를 계산하지 않습니다.
              <b> 부활절은 해마다 날짜가 바뀝니다</b> — 연말에 다음 해 날짜를 넣어 주세요.
              꺼둔 절기는 악보에 지정할 수는 있지만 고객 화면의 ‘바로 찾기’에는 나오지 않습니다.
            </HintMore>
          </div>
        </div>
      )}
    </>
  );
}

/* ══════════ 메뉴 구성 (서비스 탭 · GNB · SNB) ══════════
   고객 사이트 상단의 메뉴를 여기서 정합니다. 고객 시안의 NAV 설정과 같은 구조입니다(기본 정책 N-01~N-09).
   - 분류 관리: 악보를 '무엇으로 나누는가'(악보 등록 선택지 · 전체 분류 펼침)
   - 메뉴 구성: 고객 화면 '어디에 무엇을 보여줄까'(상단 메뉴 · 분류 안 하위 탭)
   연결 종류(to.type)를 하나 더하면 새 메뉴 종류가 생깁니다 — 화면은 모르는 종류를 그리지 않습니다. */
const MENU_LIMITS = { gnb: 8, snb: 10, gnbLabel: 8, snbLabel: 12, svc: 4, newBadge: 1 };
const MENU_TYPES = {
  category: '분류', season: '절기', collection: '컬렉션', book: '곡집', page: '안내 화면', url: '바깥 주소',
  mega: '전체 분류', home: '디지털 악보 홈',
};
const MENU_PAGES = [['guide', '이용안내 · FAQ']];
const SNB_FIELDS = [['book', '곡집 이름에'], ['arr', '편곡자에'], ['voice', '편성이'], ['season', '절기가']];
const MENU_DATA = {
  rev: 7, publishedAt: '2026-11-08 07:40', publishedBy: '송인광',
  service: [
    { id: 's-digital', label: '디지털 악보', to: { type: 'home' }, lock: true },
    { id: 's-shop', label: '실물 악보 쇼핑몰', to: { type: 'url', url: 'https://joongangart.co.kr/' } },
    { id: 's-part', label: '파트연습실', to: { type: 'url', url: 'https://joongangart.kr/partpractice/partpractice.html' } },
  ],
  gnb: [
    { id: 'g-all', label: '전체 분류', to: { type: 'mega' }, lock: 'start' },
    { id: 'g-church', label: '찬양곡', to: { type: 'category', key: '찬양곡' }, snb: [
      { id: 'n-jas', label: '중앙성가', to: { type: 'match', field: 'book', q: '중앙성가' } },
      { id: 'n-har', label: '찬양의 하모니', to: { type: 'match', field: 'book', q: '찬양의 하모니' } },
    ] },
    { id: 'g-orch', label: '오케스트레이션', to: { type: 'category', key: '오케스트레이션' }, snb: [
      { id: 'n-score', label: '총보', to: { type: 'match', field: 'book', q: '총보' } },
      { id: 'n-part', label: '파트보', to: { type: 'match', field: 'book', q: '파트보' } },
    ] },
    { id: 'g-choir', label: '성가곡(일반)', to: { type: 'category', key: '성가곡(일반)' }, snb: [
      { id: 'n-gn', label: '기쁨의 소식', to: { type: 'match', field: 'book', q: '기쁨의 소식' } },
      { id: 'n-cant', label: '칸타타', to: { type: 'match', field: 'book', q: '칸타타' } },
    ] },
    { id: 'g-inst', label: '기악', to: { type: 'category', key: '기악' }, snb: [
      { id: 'n-prel', label: '예배 전주곡', to: { type: 'match', field: 'book', q: '전주곡' } },
    ] },
    { id: 'g-piano', label: '피아노', to: { type: 'category', key: '피아노' }, snb: [
      { id: 'n-acc', label: '예배 반주곡', to: { type: 'match', field: 'book', q: '반주' } },
    ] },
    { id: 'g-coll', label: '컬렉션', to: { type: 'collection', key: '' } },
    { id: 'g-xmas', label: '성탄 준비', to: { type: 'season', key: '성탄절' },
      from: '2026-09-01', until: '2026-12-25', hidden: true },
    { id: 'g-guide', label: '이용안내', to: { type: 'page', key: 'guide' }, lock: 'end' },
  ],
};
const MENU_HISTORY = [
  { rev: 7, at: '2026-11-08 07:40', by: '송인광', note: '분류마다 하위 탭(SNB) 추가' },
  { rev: 6, at: '2026-10-02 10:15', by: '송인광', note: '컬렉션 메뉴 추가' },
  { rev: 5, at: '2026-09-01 09:00', by: '안진영', note: '성탄 준비 메뉴 예약(기간 9/1~12/25)' },
];
/* SNB 탭에 들어갈 곡 수 — 곡집 이름 기준은 곡집 관리의 수록곡 수로, 나머지는 악보 목록에서 셉니다 */
const snbCount = (t) => {
  if (!t.q || !t.q.trim()) return 0;
  if (t.field === 'book') return BOOK_DATA.filter((b) => b.n.includes(t.q)).reduce((a, b) => a + (b.cnt || 0), 0);
  return SCORES.filter((x) => String(x[t.field] || '').includes(t.q)).length;
};

function MenuAdmin() {
  const [m, setM] = useKept('menu', MENU_DATA);
  const dG = useDragSort('menu-gnb', (f) => setM((p) => { const free = p.gnb.filter((g) => !g.lock); const lock = p.gnb.filter((g) => g.lock); const nf = f(free); return { ...p, gnb: [...nf, ...lock] }; }));
  const [tab, setTab] = useState('gnb');
  const [open, setOpen] = useState('g-church');
  const [dirty, setDirty] = useState(false);
  const [done, setDone] = useState(null);
  const d0 = adNow();
  const today = `${d0.getFullYear()}-${String(d0.getMonth() + 1).padStart(2, '0')}-${String(d0.getDate()).padStart(2, '0')}`;

  const set = (fn) => { setDirty(true); setDone(null); setM(fn); };
  const upG = (id, patch) => set((p) => ({ ...p, gnb: p.gnb.map((g) => (g.id === id ? { ...g, ...patch } : g)) }));
  const upTo = (id, patch) => set((p) => ({ ...p, gnb: p.gnb.map((g) => (g.id === id ? { ...g, to: { ...g.to, ...patch } } : g)) }));
  const upS = (gid, sid, patch, toPatch) => set((p) => ({ ...p, gnb: p.gnb.map((g) => (g.id !== gid ? g : {
    ...g, snb: g.snb.map((x) => (x.id !== sid ? x : { ...x, ...patch, to: toPatch ? { ...x.to, ...toPatch } : x.to })),
  })) }));
  const mvG = (id, dir) => set((p) => {
    const a = [...p.gnb]; const i = a.findIndex((g) => g.id === id); let j = i + dir;
    while (a[j] && a[j].lock) j += dir;            /* 고정 자리는 건너뜁니다 */
    if (!a[j]) return p; [a[i], a[j]] = [a[j], a[i]]; return { ...p, gnb: a };
  });
  const mvS = (gid, sid, dir) => set((p) => ({ ...p, gnb: p.gnb.map((g) => {
    if (g.id !== gid) return g; const a = [...g.snb]; const i = a.findIndex((x) => x.id === sid); const j = i + dir;
    if (j < 0 || j >= a.length) return g; [a[i], a[j]] = [a[j], a[i]]; return { ...g, snb: a };
  }) }));
  const addG = () => {
    const id = 'g-' + Date.now().toString(36);
    set((p) => {
      const a = [...p.gnb]; const end = a.findIndex((g) => g.lock === 'end');
      a.splice(end < 0 ? a.length : end, 0, { id, label: '새 메뉴', to: { type: 'category', key: CAT_DATA[0].n }, hidden: true, snb: [] });
      return { ...p, gnb: a };
    });
    setOpen(id);
  };
  const delG = (id) => set((p) => ({ ...p, gnb: p.gnb.filter((g) => g.id !== id) }));
  const addS = (gid) => set((p) => ({ ...p, gnb: p.gnb.map((g) => (g.id !== gid ? g : {
    ...g, snb: [...(g.snb || []), { id: 'n-' + Date.now().toString(36), label: '새 탭', to: { type: 'match', field: 'book', q: '' } }],
  })) }));
  const delS = (gid, sid) => set((p) => ({ ...p, gnb: p.gnb.map((g) => (g.id !== gid ? g : { ...g, snb: g.snb.filter((x) => x.id !== sid) })) }));
  const upSvc = (id, patch) => set((p) => ({ ...p, service: p.service.map((x) => (x.id === id ? { ...x, ...patch } : x)) }));

  const inPeriod = (it) => (!it.from || today >= it.from) && (!it.until || today <= it.until);
  const live = (it) => !it.hidden && inPeriod(it);

  /* ── 게시 전 점검: 오류는 게시를 막고, 주의는 알려만 줍니다 ── */
  const errs = []; const warns = [];
  const free = m.gnb.filter((g) => !g.lock);
  const liveFree = free.filter(live);
  if (liveFree.length > MENU_LIMITS.gnb) errs.push(`상단 메뉴는 ${MENU_LIMITS.gnb}개까지 보입니다. 지금 ${liveFree.length}개 — 기간이 겹치지 않게 하거나 숨겨 주세요.`);
  if (m.gnb.filter((g) => live(g) && g.badge).length > MENU_LIMITS.newBadge) errs.push('NEW 표시는 한 번에 한 메뉴만 붙일 수 있습니다.');
  m.gnb.forEach((g) => {
    const L = g.label.trim();
    if (!L) errs.push('이름이 빈 메뉴가 있습니다.');
    else if (L.length > MENU_LIMITS.gnbLabel) errs.push(`‘${L}’ — 상단 메뉴 이름은 ${MENU_LIMITS.gnbLabel}자까지입니다.`);
    if (g.to.type === 'url' && !/^https:\/\//.test(g.to.url || '')) errs.push(`‘${L}’ — 바깥 주소는 https://로 시작해야 합니다.`);
    if (g.from && g.until && g.until < g.from) errs.push(`‘${L}’ — 끝나는 날이 시작일보다 앞입니다.`);
    if (g.to.type === 'category') {
      const c = CAT_DATA.find((x) => x.n === g.to.key);
      if (c && !c.on && !g.hidden) warns.push(`‘${L}’ — 분류 관리에서 꺼둔 분류라 고객 화면에 나오지 않습니다.`);
    }
    if (!g.hidden && !inPeriod(g)) warns.push(`‘${L}’ — 노출 기간(${g.from || '…'} ~ ${g.until || '…'}) 밖이라 지금은 보이지 않습니다.`);
    const snb = g.snb || [];
    if (snb.filter((x) => !x.hidden).length > MENU_LIMITS.snb) errs.push(`‘${L}’ — 하위 탭은 ${MENU_LIMITS.snb}개까지입니다.`);
    snb.forEach((x) => {
      const sl = x.label.trim();
      if (!sl) errs.push(`‘${L}’ — 이름이 빈 하위 탭이 있습니다.`);
      else if (sl.length > MENU_LIMITS.snbLabel) errs.push(`‘${L} › ${sl}’ — 하위 탭 이름은 ${MENU_LIMITS.snbLabel}자까지입니다.`);
      if (!x.to.q.trim()) errs.push(`‘${L} › ${sl || '새 탭'}’ — 좁히는 기준 값을 넣어 주세요.`);
      else if (!x.hidden && snbCount(x.to) === 0) warns.push(`‘${L} › ${sl}’ — 해당 악보가 없어 고객 화면에서 숨겨집니다.`);
    });
  });
  const names = liveFree.map((g) => g.label.trim());
  names.filter((n, i) => n && names.indexOf(n) !== i).forEach((n) => warns.push(`‘${n}’ — 같은 이름의 메뉴가 둘 있습니다.`));
  m.service.forEach((x) => { if (x.to.type === 'url' && !/^https:\/\//.test(x.to.url || '')) errs.push(`서비스 탭 ‘${x.label}’ — 바깥 주소는 https://로 시작해야 합니다.`); });
  if (m.service.filter((x) => !x.hidden).length > MENU_LIMITS.svc) errs.push(`서비스 탭은 ${MENU_LIMITS.svc}개까지입니다.`);

  const target = (g) => {
    const t = g.to;
    if (t.type === 'url') return t.url;
    if (t.type === 'collection') { const c = COLLS.find((x) => x.id === t.key); return c ? c.ko : t.key || '컬렉션 전체'; }
    if (t.type === 'page') { const pg = MENU_PAGES.find(([k]) => k === t.key); return pg ? pg[1] : t.key; }
    if (t.type === 'mega') return '분류 관리의 분류 트리를 펼칩니다';
    return t.key;
  };
  const cur = m.gnb.find((g) => g.id === open);

  return (
    <>
      <AdNote page>
        <AlertCircle size={14} />
        <span>
          <b>고객 사이트 상단 메뉴를 정합니다.</b> 서비스 탭(맨 위 파란 줄), 상단 메뉴(GNB), 분류 화면 안의 하위 탭(SNB)이 여기서 나옵니다.
          악보를 나누는 기준 자체는 <b>분류 관리</b>에서, 어디에 무엇을 보여줄지는 여기서 정합니다.
          <b> ‘게시’를 눌러야 고객 화면에 반영</b>되고, 지난 게시본으로 되돌릴 수 있습니다.
        </span>
      </AdNote>

      <div className="ad-poltabs ad-cattabs">
        {[['gnb', '상단 메뉴 · 하위 탭'], ['svc', '서비스 탭']].map(([k, n]) => (
          <button key={k} data-on={tab === k ? '1' : '0'} onClick={() => setTab(k)}>{n}</button>
        ))}
      </div>

      <div className="ad-home ad-mn-wrap">
        <div>
          {tab === 'gnb' && (
            <div className="ad-panel">
              <div className="ad-ph">
                <div><b>상단 메뉴 {liveFree.length} / {MENU_LIMITS.gnb}</b>
                  <span>맨 앞 ‘전체 분류’와 맨 뒤 ‘이용안내’는 고정 자리입니다</span></div>
                <button className="ad-bt ad-bt-p" onClick={addG}
                  disabled={free.length >= MENU_LIMITS.gnb + 4}><Plus size={13} /> 메뉴 추가</button>
              </div>
              <div className="ad-pb">
                {m.gnb.map((g) => {
                  const fi = m.gnb.filter((x) => !x.lock).indexOf(g);
                  const dg = g.lock ? { row: {}, grip: {} } : dG(fi);
                  return (
                  <div className="ad-blk" key={g.id} data-off={live(g) ? '0' : '1'} data-open={open === g.id ? '1' : '0'} {...dg.row}>
                    <div className="ad-blk-h" {...headGo(() => setOpen(open === g.id ? null : g.id))}>
                      {g.lock ? <Lock size={14} className="ad-mn-lock" /> : <span {...dg.grip}><GripVertical size={15} /></span>}
                      <div className="ad-blk-n">
                        <b>{g.label || '(이름 없음)'}
                          {g.badge && <em className="ad-mn-new">{g.badge}</em>}</b>
                        <span>
                          <i className="ad-mn-type">{MENU_TYPES[g.to.type] || '알 수 없음'}</i>
                          {g.to.type === 'url' && <ExternalLink size={11} style={{ verticalAlign: -1, marginRight: 3 }} />}
                          {target(g)}
                          {(g.from || g.until) && <> · <Calendar size={11} style={{ verticalAlign: -1 }} /> {g.from || '…'} ~ {g.until || '…'}</>}
                          {g.snb && g.snb.length > 0 && <> · 하위 탭 {g.snb.filter((x) => !x.hidden).length}개</>}
                        </span>
                      </div>
                      <div className="ad-blk-a">
                        {!g.lock && <>
                          <button className="ad-blk-x" onClick={() => mvG(g.id, -1)} disabled={fi === 0} aria-label="위로"><ChevronUp size={14} /></button>
                          <button className="ad-blk-x" onClick={() => mvG(g.id, 1)} disabled={fi === m.gnb.filter((x) => !x.lock).length - 1} aria-label="아래로"><ChevronDown size={14} /></button>
                          <button className="ad-tog" data-on={g.hidden ? '0' : '1'} onClick={() => upG(g.id, { hidden: !g.hidden })}
                            aria-label={g.hidden ? '보이기' : '숨기기'} />
                        </>}
                        <button className="ad-set" data-on={open === g.id ? '1' : '0'} onClick={() => setOpen(open === g.id ? null : g.id)}
                          aria-expanded={open === g.id} aria-label={`${g.label} 설정 ${open === g.id ? '접기' : '펼치기'}`}>
                          {open === g.id ? <><ChevronUp size={13} /> 접기</> : <><Pencil size={12} /> 설정</>}
                        </button>
                      </div>
                    </div>

                    {open === g.id && (
                      <div className="ad-blk-b">
                        {g.lock ? (
                          <p className="ad-hint" style={{ margin: 0 }}>
                            <b>고정 메뉴입니다.</b> {g.lock === 'start'
                              ? '‘전체 분류’는 맨 앞에서 분류 관리의 분류 트리를 펼칩니다. 숨기거나 옮길 수 없습니다.'
                              : '‘이용안내’는 맨 오른쪽에 둡니다. 구매 전 이용 범위를 알리는 자리라 숨길 수 없습니다.'}
                          </p>
                        ) : (
                          <>
                            <div className="ad-row">
                              <span className="ad-lb">이름</span>
                              <div>
                                <input className="ad-in" value={g.label} maxLength={MENU_LIMITS.gnbLabel + 4}
                                  onChange={(e) => upG(g.id, { label: e.target.value })} />
                                <p className="ad-hint" data-bad={g.label.trim().length > MENU_LIMITS.gnbLabel ? '1' : '0'}>
                                  {g.label.trim().length} / {MENU_LIMITS.gnbLabel}자 — 휴대폰에서 한 줄에 보이는 길이입니다</p>
                              </div>
                            </div>
                            <div className="ad-row">
                              <span className="ad-lb">연결</span>
                              <div className="ad-mn-to">
                                <select className="ad-in" value={g.to.type} onChange={(e) => {
                                  const tp = e.target.value;
                                  const first = { category: CAT_DATA[0].n, season: SEASON_DATA[0].n, collection: '',
                                    book: BOOK_DATA[0].n, page: MENU_PAGES[0][0] }[tp];
                                  upG(g.id, { to: tp === 'url' ? { type: 'url', url: 'https://' } : { type: tp, key: first },
                                    snb: tp === 'category' ? (g.snb || []) : [] });
                                }}>
                                  {['category', 'season', 'collection', 'book', 'page', 'url'].map((k) => (
                                    <option key={k} value={k}>{MENU_TYPES[k]}</option>
                                  ))}
                                </select>
                                {g.to.type === 'url' ? (
                                  <input className="ad-in" value={g.to.url} onChange={(e) => upTo(g.id, { url: e.target.value })}
                                    placeholder="https://" />
                                ) : (
                                  <select className="ad-in" value={g.to.key} onChange={(e) => upTo(g.id, { key: e.target.value })}>
                                    {g.to.type === 'category' && CAT_DATA.map((c) => <option key={c.n} value={c.n}>{c.n}{c.on ? '' : ' (꺼짐)'}</option>)}
                                    {g.to.type === 'season' && SEASON_DATA.map((c) => <option key={c.n} value={c.n}>{c.n}</option>)}
                                    {g.to.type === 'collection' && [<option key="all" value="">컬렉션 전체(모음)</option>].concat(COLLS.map((c) => <option key={c.id} value={c.id}>{c.ko} · {c.st}</option>))}
                                    {g.to.type === 'book' && BOOK_DATA.map((c) => <option key={c.n} value={c.n}>{c.n}</option>)}
                                    {g.to.type === 'page' && MENU_PAGES.map(([k, n]) => <option key={k} value={k}>{n}</option>)}
                                  </select>
                                )}
                              </div>
                            </div>
                            {g.to.type === 'url' && (
                              <p className="ad-hint" style={{ marginTop: -6 }}>바깥 주소는 새 창으로 열리고, 메뉴 옆에 새 창 표시가 붙습니다.</p>
                            )}
                            <div className="ad-row">
                              <span className="ad-lb">노출 기간<Tip>비워 두면 늘 보입니다. 절기 메뉴처럼 기간을 정해 두면 그날 자동으로 나타나고 사라집니다.</Tip></span>
                              <div>
                                <div className="ad-mn-to">
                                  <input className="ad-in" type="date" value={g.from || ''} onChange={(e) => upG(g.id, { from: e.target.value || undefined })} />
                                  <input className="ad-in" type="date" value={g.until || ''} onChange={(e) => upG(g.id, { until: e.target.value || undefined })} />
                                </div>
                              </div>
                            </div>
                            <div className="ad-row">
                              <span className="ad-lb">NEW 표시<Tip>한 번에 한 메뉴만 붙일 수 있습니다. 새 컬렉션을 알릴 때 쓰세요.</Tip></span>
                              <div>
                                <button className="ad-tog" data-on={g.badge ? '1' : '0'}
                                  onClick={() => upG(g.id, { badge: g.badge ? undefined : 'NEW' })} aria-label="NEW 표시" />
                              </div>
                            </div>

                            {g.to.type === 'category' && (
                              <div className="ad-mn-snb">
                                <div className="ad-mn-snb-h">
                                  <b>하위 탭 (SNB) {(g.snb || []).filter((x) => !x.hidden).length} / {MENU_LIMITS.snb}</b>
                                  <span>‘{g.to.key}’ 화면 맨 위 탭입니다. ‘전체’는 자동으로 맨 앞에 붙습니다</span>
                                </div>
                                <table className="ad-tbl">
                                  <thead><tr><th style={{ width: '30%' }}>탭 이름</th><th>이 탭에 들어갈 곡</th>
                                    <th className="c" style={{ width: 52 }}>곡 수</th><th style={{ width: 176 }} /></tr></thead>
                                  <tbody>
                                    {(g.snb || []).map((x) => {
                                      const n = x.to.q.trim() ? snbCount(x.to) : 0;
                                      return (
                                        <tr key={x.id} data-off={x.hidden ? '1' : '0'}>
                                          <td><input className="ad-in ad-in-sm" style={{ width: '100%' }} value={x.label}
                                            onChange={(e) => upS(g.id, x.id, { label: e.target.value })} /></td>
                                          <td>
                                            <div className="ad-mn-to">
                                              <select className="ad-in ad-in-sm" value={x.to.field}
                                                onChange={(e) => upS(g.id, x.id, {}, { field: e.target.value })}>
                                                {SNB_FIELDS.map(([k, nm]) => <option key={k} value={k}>{nm}</option>)}
                                              </select>
                                              <input className="ad-in ad-in-sm" value={x.to.q} placeholder="예: 중앙성가"
                                                onChange={(e) => upS(g.id, x.id, {}, { q: e.target.value })} />
                                            </div>
                                          </td>
                                          <td className="c mono" data-zero={n === 0 ? '1' : '0'}>{n}</td>
                                          <td className="c">
                                            <button className="ad-blk-x" onClick={() => mvS(g.id, x.id, -1)} aria-label="위로"><ChevronUp size={13} /></button>
                                            <button className="ad-blk-x" onClick={() => mvS(g.id, x.id, 1)} aria-label="아래로"><ChevronDown size={13} /></button>
                                            <button className="ad-tog" data-on={x.hidden ? '0' : '1'}
                                              onClick={() => upS(g.id, x.id, { hidden: !x.hidden })} aria-label={x.hidden ? '보이기' : '숨기기'} />
                                            <button className="ad-sug-x" onClick={() => delS(g.id, x.id)} aria-label={`${x.label} 삭제`}><X size={13} /></button>
                                          </td>
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                                <button className="ad-add" style={{ marginTop: 8 }} onClick={() => addS(g.id)}
                                  disabled={(g.snb || []).length >= MENU_LIMITS.snb}><Plus size={13} /> 하위 탭 추가</button>
                                <HintMore>곡이 0곡인 탭은 고객 화면에 나오지 않습니다. 하위 탭 아래로 한 단계 더(3단계)는 만들 수 없습니다.</HintMore>
                              </div>
                            )}
                            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 12 }}>
                              <button className="ad-bt ad-bt-sm" onClick={() => delG(g.id)}><Trash2 size={12} /> 이 메뉴 삭제</button>
                            </div>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'svc' && (
            <div className="ad-panel">
              <div className="ad-ph">
                <div><b>서비스 탭 {m.service.filter((x) => !x.hidden).length} / {MENU_LIMITS.svc}</b>
                  <span>사이트 맨 위 파란 줄 — 중앙아트의 다른 서비스로 가는 탭입니다</span></div>
                <button className="ad-bt ad-bt-p" disabled={m.service.length >= MENU_LIMITS.svc}
                  onClick={() => set((p) => ({ ...p, service: [...p.service, { id: 's-' + Date.now().toString(36), label: '새 서비스', to: { type: 'url', url: 'https://' }, hidden: true }] }))}>
                  <Plus size={13} /> 탭 추가</button>
              </div>
              <table className="ad-tbl">
                <thead><tr><th style={{ width: '28%' }}>이름</th><th>연결</th><th className="c" style={{ width: 70 }}>노출</th></tr></thead>
                <tbody>
                  {m.service.map((x) => (
                    <tr key={x.id}>
                      <td>{x.lock ? <b><Lock size={12} className="ad-mn-lock" /> {x.label}</b> : (
                        <input className="ad-in ad-in-sm" style={{ width: '100%' }} value={x.label}
                          onChange={(e) => upSvc(x.id, { label: e.target.value })} />)}</td>
                      <td>{x.lock ? <span className="ad-hint" style={{ margin: 0 }}>이 사이트 — 고정</span> : (
                        <input className="ad-in ad-in-sm" style={{ width: '100%' }} value={x.to.url}
                          onChange={(e) => upSvc(x.id, { to: { type: 'url', url: e.target.value } })} />)}</td>
                      <td className="c">{!x.lock && <button className="ad-tog" data-on={x.hidden ? '0' : '1'}
                        onClick={() => upSvc(x.id, { hidden: !x.hidden })} aria-label={x.hidden ? '보이기' : '숨기기'} />}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="ad-pb" style={{ paddingTop: 0 }}>
                <HintMore>바깥 주소는 새 창으로 열립니다. 기존 쇼핑몰 주소가 바뀌면 여기와 기본 설정의 쇼핑몰 주소를 함께 바꿔 주세요.</HintMore>
              </div>
            </div>
          )}
        </div>

        {/* 우: 미리보기 · 점검 · 이력 */}
        <div className="ad-pv">
          <div className="ad-pv-h">
            <b><Eye size={13} /> 고객 화면 미리보기</b>
            <span>오늘({today}) 기준으로 보이는 메뉴</span>
          </div>
          <div className="ad-pv-frame">
            <div className="ad-pv-bar"><i /><i /><i /><span>sheet.joongangart.co.kr</span></div>
            <div className="ad-mn-pv">
              <div className="ad-mn-pv-svc">
                {m.service.filter((x) => !x.hidden).map((x, i) => <span key={x.id} data-on={i === 0 ? '1' : '0'}>{x.label}</span>)}
              </div>
              <div className="ad-mn-pv-gnb">
                {m.gnb.filter(live).filter((g) => g.lock === 'start').map((g) => <span key={g.id} className="is-all">☰ {g.label}</span>)}
                {liveFree.slice(0, MENU_LIMITS.gnb).map((g) => (
                  <span key={g.id} data-on={open === g.id ? '1' : '0'}>{g.label}{g.badge && <em>NEW</em>}{g.to.type === 'url' && ' ↗'}</span>
                ))}
                <i />
                {m.gnb.filter(live).filter((g) => g.lock === 'end').map((g) => <span key={g.id}>{g.label}</span>)}
              </div>
              {cur && cur.to.type === 'category' && (
                <div className="ad-mn-pv-snb">
                  <small>‘{cur.to.key}’ 화면의 하위 탭</small>
                  <div>
                    <span data-on="1">전체</span>
                    {(cur.snb || []).filter((x) => !x.hidden && x.to.q.trim() && snbCount(x.to) > 0).slice(0, MENU_LIMITS.snb)
                      .map((x) => <span key={x.id}>{x.label} {snbCount(x.to)}</span>)}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="ad-checks" style={{ marginTop: 12 }}>
            <div className="ad-checks-h"><b>게시 전 점검</b>
              <span>{errs.length ? `오류 ${errs.length}` : '오류 없음'}{warns.length ? ` · 주의 ${warns.length}` : ''}</span></div>
            {errs.map((t, i) => <div className="ad-chk" key={'e' + i} data-ok="0"><i><AlertTriangle size={11} /></i><span>{t}</span></div>)}
            {warns.map((t, i) => <div className="ad-chk" key={'w' + i} data-ok="w"><i><AlertCircle size={11} /></i><span>{t}</span></div>)}
            {!errs.length && !warns.length && <div className="ad-chk" data-ok="1"><i><Check size={11} /></i><span>고객 화면에 그대로 게시할 수 있습니다</span></div>}
          </div>

          <AdBox style={{ marginTop: 12 }}>
            <b>게시 이력</b>
            {MENU_HISTORY.map((h) => (
              <div className="ad-mn-hist" key={h.rev}>
                <span className="mono">{h.rev === m.rev && !dirty ? '● ' : ''}{h.rev}판</span>
                <span>{h.at} · {h.by}</span><span>{h.note}</span>
                {h.rev !== m.rev && <button className="ad-bt ad-bt-sm" onClick={() => { setM(MENU_DATA); setDirty(true); }}>이 판으로</button>}
              </div>
            ))}
          </AdBox>
        </div>
      </div>

      <div className="ad-save">
        <div className="ad-save-l">
          <AlertCircle size={14} />
          {done ? done : dirty ? '게시하지 않은 변경이 있습니다. 고객 화면은 아직 그대로입니다.' : `${m.rev}판 게시 중 · ${m.publishedAt} · ${m.publishedBy}`}
        </div>
        <div className="ad-save-r">
          <button className="ad-bt" disabled={!dirty} onClick={() => { setM(MENU_DATA); setDirty(false); setDone(null); }}>되돌리기</button>
          <button className="ad-bt ad-bt-p" disabled={!dirty || errs.length > 0}
            onClick={() => { setDirty(false); setDone(`${m.rev + 1}판으로 게시했습니다. 고객 화면에 바로 반영됩니다.`); setM((p) => ({ ...p, rev: p.rev + 1 })); }}>
            <Check size={13} /> 게시</button>
        </div>
      </div>
    </>
  );
}

/* ══════════ 악보 등록 ══════════ */
/* 화면 이동 — 다른 메뉴로 보냅니다(악보 등록 중이면 작성 중인 내용은 그대로 둡니다) */
/* adGo('royalty', 'payees') — 메뉴를 옮기면서 그 화면 안의 탭까지 고릅니다 */
const AD_SUB = {};
function adGo(k, sub) { if (sub) AD_SUB[k] = sub; try { window.dispatchEvent(new CustomEvent('ad-go', { detail: k })); } catch (e) { /* 무시 */ } }
function useAdSub(k, init) {
  const [t, setT] = useState(() => { const v = AD_SUB[k]; AD_SUB[k] = null; return v || init; });
  useEffect(() => {
    const on = (e) => { if (e.detail === k && AD_SUB[k]) { setT(AD_SUB[k]); AD_SUB[k] = null; } };
    window.addEventListener('ad-go', on); return () => window.removeEventListener('ad-go', on);
  }, [k]);
  return [t, setT];
}
let AD_SCORE_DRAFT = null; /* 작성 중인 새 악보 — 다른 메뉴에 다녀와도 남습니다 */

/* 오른쪽에서 열리는 등록 창 — 지금 화면(작성 중인 악보)을 떠나지 않고 전체 정보를 입력합니다 */
function AdDrawer({ title, sub, onClose, foot, children }) {
  useEffect(() => { const k = (e) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
  return (
    <div className="ad-drw" role="dialog" aria-modal="true" aria-label={title}>
      <button className="ad-drw-bg" onClick={onClose} aria-label="닫기" />
      <div className="ad-drw-p">
        <div className="ad-drw-h"><div><b>{title}</b>{sub && <span>{sub}</span>}</div>
          <button className="ad-qa-x" onClick={onClose} aria-label="닫기"><X size={18} /></button></div>
        <div className="ad-drw-b">{children}</div>
        <div className="ad-drw-f">{foot}</div>
      </div>
    </div>
  );
}

/* 새 곡집 — 곡집 관리 수정 화면과 같은 항목을 모두 받습니다(수록곡 순서만 등록 뒤 곡집 관리에서) */
function BookDrawer({ cat0, songTitle, onDone, onClose }) {
  const [b, setB] = useState({ n: '', cat: cat0 || CATS[0], cover: 'green', coverFile: null, intro: '', repMe: true, shop: '', st: '작성중' });
  const [catOpen, setCatOpen] = useState(false);
  const [, bump] = useState(0);
  const up = (k, v) => setB((p) => ({ ...p, [k]: v }));
  const name = b.n.trim(); const dup = name && BOOKS.includes(name);
  const ok = name && !dup && b.cat;
  const done = () => {
    BOOK_DATA.push({ n: name, cat: b.cat, cover: b.cover, coverFile: b.coverFile, cnt: 0, st: b.st, rev: 0,
      rep: b.repMe && songTitle ? songTitle : '', shop: b.shop, intro: b.intro, songs: songTitle ? [songTitle] : [] });
    BOOKS.push(name); onDone(name, b.cat);
  };
  return (
    <>
      <AdDrawer title="새 곡집 등록" sub="악보 › 곡집 > 수정 화면과 같은 항목입니다 · 등록하면 작성 중인 악보로 돌아옵니다" onClose={onClose}
        foot={<>
          <button className="ad-link-bt" onClick={() => adGo('books')}>곡집 관리 메뉴로 가기 →</button>
          <span style={{ flex: 1 }} />
          <button className="ad-bt" onClick={onClose}>취소</button>
          <button className="ad-bt ad-bt-p" disabled={!ok} onClick={done}><Check size={13} /> 등록하고 선택</button>
        </>}>
        <div className="ad-row"><span className="ad-lb">곡집명<em>*</em></span><div>
          <input className="ad-in" value={b.n} autoFocus placeholder="예: 중앙성가 53집" onChange={(e) => up('n', e.target.value)} />
          <p className="ad-hint" data-bad={dup ? '1' : '0'}>{dup ? `‘${name}’은(는) 이미 있습니다. 목록에서 고르세요.` : '고객 화면의 곡집 이름 그대로 — 실물 책 표지와 같게 적어 주세요.'}</p></div></div>
        <div className="ad-row"><span className="ad-lb">분류<em>*</em></span><div>
          <div className="ad-qrow">
            <select className="ad-in" value={b.cat} onChange={(e) => up('cat', e.target.value)}>{CATS.map((c) => <option key={c}>{c}</option>)}</select>
            <button className="ad-bt" onClick={() => setCatOpen(true)}><Plus size={13} /> 새 분류</button>
          </div></div></div>
        <div className="ad-row"><span className="ad-lb">표지<Tip>이미지를 올리지 않으면 고른 표지 틀에 곡집명이 찍혀 나옵니다. 같은 곡집의 악보는 모두 이 표지를 씁니다.</Tip></span><div>
          <div className="ad-cvpick">
            {COVERS.map((c) => (
              <button key={c.k} data-on={b.cover === c.k ? '1' : '0'} onClick={() => up('cover', c.k)} aria-label={`${c.n} 표지`}>
                <i style={{ background: c.bg, color: c.fg }}>{c.n.slice(0, 2)}</i><span>{c.n}</span>
              </button>
            ))}
          </div>
          {b.coverFile ? (
            <div className="ad-file" style={{ marginTop: 8 }} data-bad={coverBad(b.coverFile) ? '1' : '0'}>
              {b.coverFile.url ? <img className="ad-cvthumb" src={b.coverFile.url} alt="" /> : <i>{b.coverFile.fmt || 'JPG'}</i>}
              <div><b>{b.coverFile.name || b.coverFile}</b><span>{coverInfo(b.coverFile)}</span></div>
              <div className="ad-file-a"><button className="ad-bt ad-bt-sm ad-bt-d" onClick={() => up('coverFile', null)} aria-label="표지 이미지 빼기"><Trash2 size={12} /></button></div>
            </div>
          ) : (
            <button className="ad-add" style={{ marginTop: 8 }} onClick={() => pickLocalFile('image/jpeg,image/png,image/webp', async (f) => { const im = await readImage(f); up('coverFile', im); adToast(coverBad(im) || '표지 이미지를 올렸습니다'); })}>
              <Plus size={13} /> 표지 이미지 올리기 (JPG · PNG, 900×1200px 세로 3:4)</button>
          )}</div></div>
        <div className="ad-row"><span className="ad-lb">소개 문구<Tip>고객 화면 곡집 페이지 맨 위에 나옵니다. 두 문장 이내를 권합니다.</Tip></span><div>
          <textarea className="ad-in" rows={3} value={b.intro} placeholder="예: 중앙아트가 해마다 펴내는 혼성 4부 합창곡집입니다." onChange={(e) => up('intro', e.target.value)} /></div></div>
        <div className="ad-row"><span className="ad-lb">대표곡<Tip>홈 ‘곡집으로 찾기’와 곡집 페이지에서 먼저 보여 줄 곡입니다. 나중에 곡집 관리에서 바꿀 수 있습니다.</Tip></span><div>
          <button className="ad-check" data-on={b.repMe ? '1' : '0'} onClick={() => up('repMe', !b.repMe)}>
            <i>{b.repMe && <Check size={10} />}</i>{songTitle ? `지금 등록 중인 악보(${songTitle})를 대표곡으로` : '지금 등록 중인 악보를 대표곡으로(곡명을 먼저 적으면 이름이 보입니다)'}</button></div></div>
        <div className="ad-row"><span className="ad-lb">실물 곡집 주소<Tip>기존 쇼핑몰의 책 상품 주소 — 곡집 페이지에 ‘실물 곡집 사기’로 나옵니다. 없으면 비워 두세요.</Tip></span><div>
          <input className="ad-in" value={b.shop} placeholder="https://joongangart.co.kr/product/…" onChange={(e) => up('shop', e.target.value)} /></div></div>
        <div className="ad-row"><span className="ad-lb">상태<Tip>‘작성중’이면 고객 화면에 나오지 않습니다. 수록곡이 판매를 시작하면 ‘판매중’으로 바꿔 주세요.</Tip></span><div>
          <div className="ad-seg">{['작성중', '판매중', '숨김'].map((v) => <button key={v} data-on={b.st === v ? '1' : '0'} onClick={() => up('st', v)}>{v}</button>)}</div></div></div>
        <AdBox style={{ marginTop: 8, marginBottom: 0 }}><b>등록한 뒤 곡집 관리에서 할 일</b>
          <p>수록곡이 여러 곡이 되면 <b>수록곡 순서</b>를 악보 › 곡집 &gt; 수정에서 맞춰 주세요.</p></AdBox>
      </AdDrawer>
      {catOpen && <CatDrawer onClose={() => setCatOpen(false)} onDone={(n) => { up('cat', n); setCatOpen(false); bump((x) => x + 1); adToast(`‘${n}’ 분류를 만들었습니다`); }} />}
    </>
  );
}

/* 새 분류 — 분류 관리 수정 화면과 같은 항목 */
function CatDrawer({ onDone, onClose }) {
  const [c, setC] = useState({ n: '', en: '', sub: '', kids: [], on: false });
  const [kid, setKid] = useState('');
  const up = (k, v) => setC((p) => ({ ...p, [k]: v }));
  const name = c.n.trim(); const dup = name && CATS.includes(name);
  const ok = name && !dup;
  const addKid = () => { const k = kid.trim(); if (k && !c.kids.includes(k)) up('kids', [...c.kids, k]); setKid(''); };
  const done = () => { CAT_DATA.push({ n: name, en: (c.en || name).toUpperCase(), cnt: 0, on: c.on, sub: c.sub, kids: c.kids }); CATS.push(name); onDone(name); };
  return (
    <AdDrawer title="새 분류 등록" sub="악보 › 분류 > 설정과 같은 항목입니다" onClose={onClose}
      foot={<>
        <button className="ad-link-bt" onClick={() => adGo('cats')}>분류 관리 메뉴로 가기 →</button>
        <span style={{ flex: 1 }} />
        <button className="ad-bt" onClick={onClose}>취소</button>
        <button className="ad-bt ad-bt-p" disabled={!ok} onClick={done}><Check size={13} /> 등록하고 선택</button>
      </>}>
      <div className="ad-row"><span className="ad-lb">분류 이름<em>*</em></span><div>
        <input className="ad-in" value={c.n} autoFocus placeholder="예: 어린이 성가" onChange={(e) => up('n', e.target.value)} />
        <p className="ad-hint" data-bad={dup ? '1' : '0'}>{dup ? `‘${name}’은(는) 이미 있습니다.` : '고객 화면 상단 ‘전체 분류’와 목록 제목에 나옵니다.'}</p></div></div>
      <div className="ad-row"><span className="ad-lb">영문 표기<Tip>분류 화면 제목 위 작은 글자입니다. 비우면 한글 이름을 씁니다.</Tip></span><div>
        <input className="ad-in" value={c.en} placeholder="예: CHILDREN" onChange={(e) => up('en', e.target.value)} /></div></div>
      <div className="ad-row"><span className="ad-lb">소개 문구<Tip>분류 화면 맨 위 한 줄입니다.</Tip></span><div>
        <input className="ad-in" value={c.sub} placeholder="예: 주일학교 · 어린이 성가대를 위한 악보입니다." onChange={(e) => up('sub', e.target.value)} /></div></div>
      <div className="ad-row"><span className="ad-lb">하위 분류<Tip>전체 분류 펼침에서 이 분류 아래에 나옵니다. 없으면 비워 두세요.</Tip></span><div>
        <div className="ad-kids">{c.kids.map((k) => <span key={k}>{k}<button onClick={() => up('kids', c.kids.filter((x) => x !== k))} aria-label={`${k} 빼기`}><X size={11} /></button></span>)}</div>
        <div className="ad-qrow" style={{ marginTop: 6 }}>
          <input className="ad-in" value={kid} placeholder="예: 유치부" onChange={(e) => setKid(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') addKid(); }} />
          <button className="ad-bt" disabled={!kid.trim()} onClick={addKid}><Plus size={13} /> 추가</button>
        </div></div></div>
      <div className="ad-row"><span className="ad-lb">고객 화면<Tip>악보가 한 곡도 없을 때 노출하면 빈 화면이 나옵니다 — 보통은 끈 채로 만들고, 악보를 올린 뒤 분류 관리에서 켭니다. 순서는 맨 뒤로 들어갑니다.</Tip></span><div>
        <button className="ad-check" data-on={c.on ? '1' : '0'} onClick={() => up('on', !c.on)}><i>{c.on && <Check size={10} />}</i>바로 노출하기</button></div></div>
    </AdDrawer>
  );
}

/* 악보 등록 중 바로 추가 — 목록에 없는 곡집 · 분류 · 편성 · 반주 · 절기를 그 자리에서 만듭니다.
   만든 값은 곡집 관리 · 분류 관리 목록에도 그대로 들어가므로, 표지 · 소개 같은 나머지는 거기서 이어서 채웁니다. */
function QuickAdd({ title, fields, onAdd, onClose, exists }) {
  const [v, setV] = useState(Object.fromEntries(fields.map((f) => [f.k, f.init || ''])));
  const name = (v[fields[0].k] || '').trim();
  const dup = name && exists(name);
  const ok = name && !dup && fields.every((f) => !f.req || String(v[f.k]).trim());
  return (
    <div className="ad-qa" role="group" aria-label={title}>
      <div className="ad-qa-h"><b><Plus size={13} /> {title}</b>
        <button className="ad-qa-x" onClick={onClose} aria-label="닫기"><X size={14} /></button></div>
      <div className="ad-qa-b">
        {fields.map((f) => (
          <label key={f.k} className="ad-qa-f">
            <span>{f.n}{f.req && <em>*</em>}</span>
            {f.opts ? (
              <select className="ad-in" value={v[f.k]} onChange={(e) => setV((p) => ({ ...p, [f.k]: e.target.value }))}>
                {f.opts.map(([k, n]) => <option key={k} value={k}>{n}</option>)}
              </select>
            ) : (
              <input className="ad-in" type={f.type || 'text'} value={v[f.k]} placeholder={f.ph || ''} autoFocus={f === fields[0]}
                onChange={(e) => setV((p) => ({ ...p, [f.k]: e.target.value }))}
                onKeyDown={(e) => { if (e.key === 'Enter' && ok) onAdd({ ...v, [fields[0].k]: name }); }} />
            )}
            {f.hint && <i>{f.hint}</i>}
          </label>
        ))}
      </div>
      {dup && <p className="ad-hint" data-bad="1">‘{name}’은(는) 이미 있습니다. 위 목록에서 고르세요.</p>}
      <div className="ad-qa-a">
        <button className="ad-bt" onClick={onClose}>취소</button>
        <button className="ad-bt ad-bt-p" disabled={!ok} onClick={() => onAdd({ ...v, [fields[0].k]: name })}><Check size={13} /> 추가하고 선택</button>
      </div>
    </div>
  );
}


/* ── 음역 — 올린 악보에서 파트별 최저 · 최고음을 읽어 둡니다 (정책 P-10) ──
   표기는 과학적 음높이(가온 도 = C4). 읽은 값은 관리자가 확인해야 고객에게 보입니다. */
/* 시안용 ‘읽은 결과’ — 실제로는 서버가 PDF를 음표로 바꿔(악보 인식) 계산합니다 */
function readRangeDemo(voice) {
  const parts = partsOf(voice);
  if (!parts) return null;
  const v = { A1: ['A3', 'D5'], A2: ['G3', 'B4'], S: ['D4', 'G5'], A: ['G3', 'C5'], T: ['C3', 'G4'], B: ['F2', 'D4'], S1: ['F4', 'A5'], S2: ['D4', 'F5'],
    T1: ['E3', 'A4'], T2: ['C3', 'F4'], B1: ['A2', 'D4'], B2: ['E2', 'B3'], V: ['D4', 'F5'] };
  return parts.map((k) => ({ k, lo: (v[k] || v[k[0] + '2'])[0], hi: (v[k] || v[k[0] + '2'])[1],
    doubt: k === 'T' || k === 'T1' ? '테너가 ‘8도 낮게 읽는 높은음자리표’로 적혀 있습니다. 한 옥타브 틀렸을 수 있으니 눈으로 확인해 주세요.' : '' }));
}

function ScoreEditor({ onList, editCode }) {
  /* 접어 둔 묶음 — 악보 정보 · 상세 페이지 내용. 고친 적이 있는 악보는 펼쳐서 엽니다 */
  const [more, setMore] = useState(() => ({ info: false, desc: false }));
  const src = editCode ? scoreDetailOf(editCode) : null;
  const meta = editCode ? SCORES.find((x) => x.code === editCode) : null;
  const isEdit = !!src;

  const restored = !src && AD_SCORE_DRAFT;
  const [d, setD] = useState(src ? { minQty: 1, bible: [], ...src, season: seasonsOf(src.season), free: ROY_FREE.has(editCode), code: editCode,
    people: (RIGHTS[editCode] || []).length ? RIGHTS[editCode].map((x) => ({ role: x.r, name: x.n, rate: x.p, note: x.note || '', touched: true })) : [{ role: '작곡', name: '', rate: ROLE_RATE['작곡'], note: '' }] } : restored ? AD_SCORE_DRAFT.d : {
    title: '', book: BOOKS[0], cat: CATS[0], arr: '',
    voice: 'SATB', acc: '반주', level: '보통', season: [], key: '', dur: '',
    price: 1000, minQty: 1, badges: ['new'], desc: '', memo: '', memoBy: '지휘자',
    people: [{ role: '작곡', name: '', rate: ROLE_RATE['작곡'], note: '' }, { role: '편곡', name: '', rate: ROLE_RATE['편곡'], note: '' }],
    bible: [],            /* 성경 본문 — 선택 입력 */
    lyrics: '',           /* 가사 — 자막용 TXT, 선택 입력 (2026.11) */
    practice: '',         /* 파트연습실 주소 — 선택 입력 */
  });
  const [qa, setQa] = useState(null); /* 지금 열린 바로 추가 칸: book · cat · voice · acc · season */
  /* 기존 곡을 열면 시안에 들어 있는 가사를 채워 둡니다 */
  useEffect(() => { if (d.title && !d.lyrics && LY_SAMPLE[d.title]) setD((q) => ({ ...q, lyrics: lyBody(LY_SAMPLE[d.title]) })); }, []);
  const [, bump] = useState(0);
  const addTo = (k, val, msg) => { setD((p) => ({ ...p, [k]: val })); setQa(null); bump((n) => n + 1); adToast(msg); };
  const [file, setFile] = useState(isEdit
    ? { name: `${editCode}_${src.title}.pdf`, size: '1.4 MB', pages: src.pages, existing: true, checks: [] }
    : restored ? AD_SCORE_DRAFT.file : null);
  /* 새 악보는 작성 중인 내용을 기억해 둡니다 — 곡집 관리 등에 다녀와도 그대로 */
  useEffect(() => { if (!isEdit) AD_SCORE_DRAFT = (d.title.trim() || file) ? { d, file } : null; }, [d, file, isEdit]);
  useEffect(() => { if (restored) adToast('작성 중이던 악보를 불러왔습니다'); }, []);
  const [over, setOver] = useState(false);
  const [openPages, setOpenPages] = useState(src ? src.openPages : [1]);
  const [audioName, setAudioName] = useState(src ? `${editCode}.mp3 · ${src.dur || '3:40'} (등록된 음원)` : '');
  const [audioUrl, setAudioUrl] = useState('');
  const [listenRange, setListenRange] = useState('곡 전체');
  const [replacing, setReplacing] = useState(false);
  /* 음역 읽기 — 'idle' | 'reading' | 'done' */
  const [rdState, setRdState] = useState(src && src.range ? 'done' : 'idle');
  const readRange = (voice) => {
    if (!partsOf(voice)) { setD((p) => ({ ...p, range: null, rangeOk: false })); setRdState('none'); return; }
    setRdState('reading');
    setTimeout(() => {
      setD((p) => ({ ...p, range: readRangeDemo(voice), rangeOk: false }));
      setRdState('done');
    }, 1100);
  };
  /* 편성을 바꿔 파트가 달라지면 확인을 풉니다 — 안 맞는 파트가 고객 화면에 나가지 않게(12/26) */
  useEffect(() => { const ks = partsOf(d.voice); if (d.range && d.rangeOk && (!ks || ks.join() !== d.range.map((r) => r.k).join())) setD((q) => ({ ...q, rangeOk: false })); }, [d.voice]);
  /* 직접 적기 — 읽기가 안 되거나 기다리지 않을 때. 빈 칸으로 열어 손으로 적습니다(12/26) */
  const writeRange = (voice) => { const ks = partsOf(voice); if (!ks) { setRdState('none'); return; }
    setD((p) => ({ ...p, range: ks.map((k) => ({ k, lo: '', hi: '', doubt: '' })), rangeOk: false })); setRdState('done'); };
  const setPart = (i, patch) => setD((p) => ({ ...p, rangeOk: false,
    range: p.range.map((x, j) => (j === i ? { ...x, ...patch, doubt: '' } : x)) }));
  const [pvOpen, setPvOpen] = useState(false);
  const [reason, setReason] = useState('오탈자 수정');
  const [notify, setNotify] = useState(true);
  const [status, setStatus] = useState(meta ? meta.st : '작성중');

  const set = (k, v) => setD((p) => ({ ...p, [k]: v }));
  /* 권리자 — 사람별 줄. 지분 합계는 100%가 되어야 정산이 맞습니다. */
  const setPerson = (i, k, v) => setD((p) => ({ ...p, people: p.people.map((x, j) => {
    if (j !== i) return x;
    /* 역할을 바꾸면 요율도 그 역할의 기본값으로 따라갑니다 — 손으로 고친 값은 그대로 둡니다 */
    if (k === 'role') return { ...x, role: v, rate: x.touched ? x.rate : (ROLE_RATE[v] || 0) };
    if (k === 'rate') return { ...x, rate: v, touched: true };
    return { ...x, [k]: v };
  }) }));
  const addPerson = () => setD((p) => ({ ...p, people: [...p.people, { role: '편곡', name: '', rate: ROLE_RATE['편곡'], note: '' }] }));
  const delPerson = (i) => setD((p) => ({ ...p, people: p.people.filter((x, j) => j !== i) }));
  /* 성경 본문 — 여러 구절을 적을 수 있습니다 */
  const setBible = (i, patch) => setD((p) => ({
    ...p, bible: (p.bible || []).map((x, j) => (j === i ? { ...x, ...patch } : x)) }));
  const addBible = () => setD((p) => ({ ...p, bible: [...(p.bible || []), { ref: '', rel: 'quote' }] }));
  const delBible = (i) => setD((p) => ({ ...p, bible: (p.bible || []).filter((x, j) => j !== i) }));
  const rateSum = d.people.reduce((a, x) => a + (Number(x.rate) || 0), 0);
  const payeesAll = usePayees();
  const toggleBadge = (b) => setD((p) => ({
    ...p, badges: p.badges.includes(b) ? p.badges.filter((x) => x !== b) : [...p.badges, b],
  }));
  /* 실제 파일을 읽어 검사합니다. 읽는 동안은 ‘검사 중’ */
  const [reading, setReading] = useState(false);
  async function takeFile(f, replace) {
    if (!f) return;
    setReading(true);
    try {
      const r = await readPdf(f);
      const checks = pdfChecks(r);
      setFile({ ...r, existing: false, checks, replaced: !!replace });
      /* 곡명이 비어 있으면 파일 이름에서 채워 둡니다(상품코드 · 확장자 · 밑줄 정리) */
      if (!replace && r.isPdf) setD((p) => (p.title ? p : { ...p, title: f.name.replace(/\.pdf$/i, '').replace(/^(?:JA\d{6}|[A-Z]{2}\d{5})[_\s-]*/, '').replace(/[_]+/g, ' ').trim().slice(0, 40) }));
      setOpenPages([1]);
      setPvOpen(true);
      if (checks.some((c) => c.block)) adToast('이 파일은 올릴 수 없습니다 — 검사 결과를 확인해 주세요');
      else readRange(d.voice);
    } catch (e) { adToast('파일을 읽지 못했습니다 — 다시 골라 주세요'); }
    setReading(false);
  }
  function pickFile() { pickLocalFile('application/pdf,.pdf', (f) => takeFile(f)); }

  return (
    <>
      <AdBack to={() => { if (!isEdit) AD_SCORE_DRAFT = null; onList(); }} label="악보 목록">
        {isEdit ? `악보 수정 · ${src.title}` : '악보 등록'}
      </AdBack>
      {isEdit && (
        <div className="ad-live">
          <div className="ad-live-l">
            <span className="ad-st" data-s={status}>{status}</span>
            <div>
              <b>{src.title}</b>
              <em>{editCode} · {src.since}부터 판매 · 주문 {src.orders}건 · 다운로드 {src.dl}회</em>
            </div>
          </div>
          <div className="ad-live-r">
            {status === '판매중' ? (
              <button className="ad-bt" onClick={() => { setStatus('숨김'); meta.st = '숨김'; scoreLog(editCode, '판매 중지'); adToast('판매를 중지했습니다 — 이미 사신 분은 계속 받을 수 있습니다'); }}>
                <EyeOff size={13} /> 판매 중지
              </button>
            ) : (
              <button className="ad-bt ad-bt-p" onClick={() => { setStatus('판매중'); meta.st = '판매중'; scoreLog(editCode, '판매 시작'); adToast('판매를 시작했습니다'); }}>
                <Eye size={13} /> 판매 재개
              </button>
            )}
            <button className="ad-bt" onClick={() => {
              const s0 = SCORES.find((x) => x.code === editCode);
              if (s0) scoreCopy(s0);
              adToast('사본을 만들었습니다 — 악보 목록 맨 위 ‘작성중’에 있습니다'); onList();
            }}><Copy size={13} /> 복제해서 새로 만들기</button>
            {/* 삭제 — 한 번도 팔리지 않은 악보만. 팔린 악보는 구매자 악보함 · 정산 · 저작권료 장부에 남아야 해서
                지우지 않고 ‘판매 중지’합니다. 잠긴 버튼도 눌리게 두고 이유를 알려 줍니다 (정책 P-04) */}
            {(() => {
              const sold = (src.orders || 0) > 0 || (src.dl || 0) > 0;
              const why = `주문 ${src.orders}건이 이 악보를 악보함에 보관 중이라 지울 수 없습니다 — 더 팔지 않으려면 ‘판매 중지’를 눌러 주세요`;
              return (
                <button className="ad-bt ad-bt-d ad-del" data-lock={sold ? '1' : '0'} title={sold ? why : '이 악보 지우기'}
                  onClick={() => {
                    if (sold) { adToast(why); return; }
                    const i = SCORES.findIndex((x) => x.code === editCode);
                    if (i < 0) return;
                    const [gone] = SCORES.splice(i, 1);
                    adToast(`‘${gone.t}’ 악보를 지웠습니다`, { label: '되돌리기', run: () => { SCORES.splice(i, 0, gone); adToast('되돌렸습니다 — 악보 관리 목록을 다시 열면 보입니다'); } });
                    onList();
                  }}>
                  {sold ? <Lock size={12} /> : <Trash2 size={13} />} 삭제
                </button>
              );
            })()}
          </div>
        </div>
      )}

      {isEdit && (
        <AdNote>
          <AlertTriangle size={14} />
          <span>
            <b>{src.orders > 0 ? '이미 판매 중인 악보입니다.' : '아직 팔린 적이 없는 악보입니다.'}</b> 곡명·편성을 바꾸시면 이전에 발급된 악보와 정보가 달라집니다.
            {src.orders > 0 ? <>주문 {src.orders}건이 이 악보를 악보함에 보관 중이므로 <b>삭제는 할 수 없고</b>,</> : <>아직 팔린 적이 없어 <b>삭제할 수 있습니다</b>. 판매 기록이 생기면 삭제는 잠기고,</>}
            더 이상 팔지 않으시려면 <b>판매 중지</b>를 눌러 주세요. 기존 구매자는 계속 다운로드하실 수 있습니다.
          </span>
        </AdNote>
      )}

      {!isEdit && (
        <AdSteps
          items={[
            { k: 'st-file', n: '악보 PDF', ok: !!file },
            { k: 'st-title', n: '곡명', ok: !!d.title.trim() },
            { k: 'st-price', n: '판매가', ok: d.price > 0 },
          ]}
          note="나머지 항목은 비워 두셔도 됩니다. 판매를 시작한 뒤에 언제든 채우거나 고치실 수 있습니다." />
      )}

      <div className="ad-home">
        <div>
          <div className="ad-sect" id="st-file">
            <div className="ad-sh"><i>1</i><b>악보 파일</b><span>PDF · 최대 20MB</span></div>
            <div className="ad-sb">
              {!file ? (
                <div className="ad-drop" data-over={over ? '1' : '0'}
                  onDragOver={(e) => { e.preventDefault(); setOver(true); }}
                  onDragLeave={() => setOver(false)}
                  onDrop={(e) => { e.preventDefault(); setOver(false); takeFile(e.dataTransfer.files && e.dataTransfer.files[0]); }}>
                  <i><Upload size={19} /></i>
                  <b>악보 PDF를 여기로 끌어다 놓으세요</b>
                  <span>원본을 그대로 올리시면 됩니다.<br />
                    워터마크는 고객이 다운로드할 때 자동으로 찍힙니다.</span>
                  <button className="ad-bt" onClick={pickFile} disabled={reading}>{reading ? <><Loader2 size={13} className="ad-spin" /> 파일을 읽는 중…</> : '파일 선택'}</button>
                </div>
              ) : (
                <>
                  <div className="ad-file">
                    <i>PDF</i>
                    <div>
                      <b>{file.name}</b>
                      <span>{file.size} · {file.pages ? `${file.pages}면` : "면수 모름"} · {file.existing ? `${src.since} 등록` : '방금 업로드'}</span>
                    </div>
                    <div className="ad-file-a">
                      <button className="ad-bt ad-bt-sm" data-on={pvOpen ? '1' : '0'} onClick={() => setPvOpen(!pvOpen)}><Eye size={12} /> {pvOpen ? '닫기' : '열기'}</button>
                      {file.existing ? (
                        <button className="ad-bt ad-bt-sm" onClick={() => setReplacing(!replacing)}>
                          <Upload size={12} /> 파일 교체
                        </button>
                      ) : (
                        <button className="ad-bt ad-bt-sm ad-bt-d" onClick={() => setFile(null)}>
                          <Trash2 size={12} />
                        </button>
                      )}
                    </div>
                  </div>
                  {pvOpen && (
                    <div className="ad-pvbox">
                      {file.thumb ? <img className="ad-pvimg" src={file.thumb} alt={`${file.name} 1면`} />
                        : file.url && file.isPdf && !file.enc ? <iframe className="ad-pvpdf" src={`${file.url}#page=1&toolbar=0&navpanes=0`} title={`${file.name} 미리보기`} />
                        : file.existing ? <ScorePage d={d} /> : <div className="ad-pvnone">미리 볼 수 없는 파일입니다</div>}
                      <span>{file.name} · 1면{file.existing ? ' (시안 그림 — 등록된 파일)' : ''}</span>
                    </div>
                  )}

                  {replacing && (
                    <div className="ad-repl">
                      <b><AlertTriangle size={13} /> 파일을 교체하면 이후 다운로드하는 모든 고객에게 새 파일이 나갑니다</b>
                      <p>
                        이미 구매하신 {src.orders}분도 악보함에서 다시 받으면 새 파일을 받게 됩니다.
                        오탈자를 고치는 경우라면 문제없지만, <b>다른 곡으로 바꾸는 것은 안 됩니다.</b>{' '}
                        그런 경우에는 새 악보로 등록해 주세요.
                      </p>
                      <div className="ad-row" style={{ padding: '4px 0' }}>
                        <span className="ad-lb">교체 사유</span>
                        <div className="ad-seg">
                          {['오탈자 수정', '음표 오류 수정', '스캔 품질 개선', '편곡 일부 수정'].map((r) => (
                            <button key={r} data-on={reason === r ? '1' : '0'} onClick={() => setReason(r)}>{r}</button>
                          ))}
                        </div>
                      </div>
                      <button className="ad-check" data-on={notify ? '1' : '0'} onClick={() => setNotify(!notify)}>
                        <i>{notify && <Check size={10} />}</i>
                        기존 구매자 {src.orders}분께 “악보가 수정되었습니다” 메일을 보냅니다
                      </button>
                      <div className="ad-repl-a">
                        <button className="ad-bt ad-bt-sm" onClick={() => setReplacing(false)}>취소</button>
                        <button className="ad-bt ad-bt-sm ad-bt-p" onClick={() => {
                          pickLocalFile('application/pdf,.pdf', (f) => {
                            setReplacing(false);
                            takeFile(f, true).then(() => adToast('새 파일로 바꿨습니다 — 저장하면 기존 구매자에게 안내 메일이 갑니다'));
                          });
                        }}>새 파일 선택</button>
                      </div>
                    </div>
                  )}
                  {!file.existing && file.checks.length > 0 && (
                  <div className="ad-checks">
                    <div className="ad-checks-h">
                      <b>파일 검사 결과</b>
                      <span>{file.checks.some((c) => c.block) ? '올릴 수 없는 파일입니다'
                        : `${file.checks.filter((c) => c.ok === true).length} / ${file.checks.filter((c) => c.ok !== 'n').length} 통과${file.checks.some((c) => c.ok === 'n') ? ` · ${file.checks.filter((c) => c.ok === 'n').length}개는 등록할 때 서버가 검사` : ''}`}</span>
                    </div>
                    {file.checks.map((c) => (
                      <div className="ad-chk" key={c.k} data-ok={c.ok === 'n' ? 'n' : c.ok ? '1' : '0'} data-block={c.block ? '1' : '0'}>
                        <i>{c.ok === 'n' ? <Clock size={11} /> : c.ok ? <Check size={11} /> : <AlertTriangle size={11} />}</i>
                        <b>{c.k}</b>
                        <span>{c.v}</span>
                      </div>
                    ))}
                    {file.checks.filter((c) => c.ok === false).map((c) => (
                      <p className="ad-chk-msg" key={c.k}>{c.msg}</p>
                    ))}
                  </div>
                  )}


                  {/* 음역 — 올린 악보에서 읽어 둡니다. 확인 전에는 고객에게 보이지 않습니다 (P-10) */}
                  <div className="ad-rng" data-st={rdState}>
                    <div className="ad-rng-h">
                      <b>파트별 음역대</b>
                      {rdState === 'reading' && <span className="ad-rng-st"><Loader2 size={12} className="ad-spin" /> 악보를 읽는 중…</span>}
                      {rdState === 'done' && d.range && partsOf(d.voice) && (d.rangeOk
                        ? <span className="ad-rng-st" data-ok="1"><Check size={12} /> 확인함 · 고객 화면에 보입니다</span>
                        : <span className="ad-rng-st" data-ok="0">확인 전 · 고객 화면에 아직 안 보입니다</span>)}
                    </div>
                    {rdState === 'done' && d.range && !d.rangeOk && !(file && file.existing) && (
                      <p className="ad-rng-e" style={{ marginTop: 6 }}>
                        <b>시안에서는 예시 값입니다.</b> 악보 인식은 서버에서 돌아가서, 실제 서비스에서는 방금 올린 PDF를 읽은 값이 들어갑니다.
                      </p>
                    )}
                    {rdState === 'done' && d.range && partsOf(d.voice)
                      && d.range.map((r) => r.k).join() !== partsOf(d.voice).join() && (
                      <p className="ad-rng-e" style={{ color: '#A15C07' }}>
                        편성을 {d.voice}(으)로 바꾸셨습니다. 파트가 달라져 다시 읽어야 합니다.{' '}
                        <button className="ad-lnk" onClick={() => readRange(d.voice)}>다시 읽기</button> · <button className="ad-lnk" onClick={() => writeRange(d.voice)}>직접 적기</button>
                      </p>
                    )}
                    {(rdState === 'none' || (d.voice && !partsOf(d.voice))) && (
                      <p className="ad-rng-e">합창과 독창 악보에만 적습니다(2부부터 8부까지, 편성을 SA · SSATB처럼 S · A · T · B로 적은 경우). 이 악보는 음역대를 표시하지 않습니다.</p>
                    )}
                    {rdState === 'idle' && (!d.voice || partsOf(d.voice)) && (
                      <p className="ad-rng-e">
                        악보를 올리면 파트별 가장 낮은 음 · 높은 음을 읽어 채웁니다. 직접 적으셔도 됩니다.{' '}
                        <button className="ad-lnk" onClick={() => readRange(d.voice)}>지금 읽기</button> · <button className="ad-lnk" onClick={() => writeRange(d.voice)}>직접 적기</button>
                      </p>
                    )}
                    {rdState === 'done' && d.range && partsOf(d.voice) && (
                      <>
                        <div className="ad-rng-t">
                          {d.range.map((r, i) => (
                            <div className="ad-rng-r" key={r.k} data-doubt={r.doubt ? '1' : '0'}>
                              <span className="ad-rng-p">{partName(r.k)}</span>
                              <input className="ad-in" value={r.lo} aria-label={`${partName(r.k)} 가장 낮은 음`}
                                onChange={(e) => setPart(i, { lo: e.target.value })} data-bad={midiOf(r.lo) == null ? '1' : '0'} />
                              <span className="ad-rng-dash">~</span>
                              <input className="ad-in" value={r.hi} aria-label={`${partName(r.k)} 가장 높은 음`}
                                onChange={(e) => setPart(i, { hi: e.target.value })} data-bad={midiOf(r.hi) == null ? '1' : '0'} />
                              <span className="ad-rng-tag">
                                {isHigh(r.k, r.hi) && <em data-k="hi">높은 편</em>}
                                {isLow(r.k, r.lo) && <em data-k="lo">낮은 편</em>}
                              </span>
                              {r.doubt && <p className="ad-rng-d"><AlertTriangle size={12} /> {r.doubt}</p>}
                            </div>
                          ))}
                        </div>
                        <div className="ad-rng-a">
                          <em className="ad-hint">표기: 가온 도 = C4 · 반음은 # / b (예: F#5, Bb3). ‘높은 편’은 아마추어 성가대 기준입니다.</em>
                          {!d.rangeOk && (
                            <button className="ad-bt ad-bt-sm ad-bt-p"
                              disabled={d.range.some((r) => midiOf(r.lo) == null || midiOf(r.hi) == null)}
                              onClick={() => { setD((p) => ({ ...p, rangeOk: true, range: p.range.map((x) => ({ ...x, doubt: '' })) })); adToast('음역을 확인했습니다 — 저장하면 고객 화면에 보입니다'); }}>
                              <Check size={12} /> 맞습니다
                            </button>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                  <AdNote style={{ marginTop: 14 }}>
                    <AlertCircle size={14} />
                    <span>
                      <b>미리보기로 공개할 면을 고르세요.</b> 보통 1면이면 충분하지만,
                      1면이 표지나 악기 편성표인 총보는 2면까지 여는 것이 좋습니다.
                      여기서 고르지 않으면 <b>설정 &gt; 미리보기 면</b>을 따릅니다.
                    </span>
                  </AdNote>
                  <div className="ad-pages">
                    {Array.from({ length: Math.max(1, file.pages || 0) }).map((_, i) => (
                      <button key={i} data-on={openPages.includes(i + 1) ? '1' : '0'}
                        onClick={() => setOpenPages((p) =>
                          p.includes(i + 1) ? p.filter((x) => x !== i + 1) : [...p, i + 1])}>
                        {i + 1}
                      </button>
                    ))}
                  </div>
                  {/* 목록 썸네일은 따로 올리지 않습니다 — 공개한 면 중 첫 면을 자동으로 씁니다 (기본 정책 H-09) */}
                  <p className="ad-hint" style={{ marginTop: 8 }}>
                    목록 썸네일 · <b>{openPages.length ? Math.min(...openPages) : 1}면</b> 자동 —
                    공개한 면 중 첫 면이 고객 사이트 카드에 쓰입니다. 따로 올릴 이미지는 없습니다.
                    변환 전이거나 실패하면 곡집 표지로 대신 보여줍니다.
                  </p>

                  {/* 미리듣기 — 기존 쇼핑몰의 곡별 음원과 같은 기능. 없어도 판매됩니다 */}
                  <AdFold title="미리듣기 음원" note="없어도 판매됩니다 · 나중에 올리셔도 됩니다">
                  <div className="ad-row">
                    <span className="ad-lb">미리듣기 음원<Tip>고객은 악보를 보면서 들어봅니다. 스트리밍만 되고 다운로드할 수 없습니다.
                        음원이 없으면 들어보기 버튼이 나오지 않습니다.</Tip></span>
                    <div style={{ flex: 1 }}>
                      <div className="ad-audio">
                        <span>{audioName || '음원 파일(mp3)을 올려 주세요'}</span>
                        {audioUrl && <audio controls preload="metadata" src={audioUrl} style={{ height: 30, maxWidth: 220 }} />}
                        <button className="ad-bt ad-bt-sm" onClick={() => {
                          if (audioName) { setAudioName(''); setAudioUrl(''); return; }
                          pickLocalFile('audio/mpeg,audio/mp4,audio/x-m4a,.mp3,.m4a', async (f) => {
                            if (f.size > 10 * 1048576) { adToast(`${fmtBytes(f.size)} — 미리듣기 음원은 10MB 이하로 올려 주세요`); return; }
                            const a = await readAudio(f);
                            setAudioName(`${a.name} · ${a.t} · ${fmtBytes(a.bytes)}`); setAudioUrl(a.url);
                          });
                        }}>
                          {audioName ? '빼기' : '파일 선택'}
                        </button>
                      </div>
                      <div className="ad-seg" style={{ marginTop: 8 }}>
                        {['곡 전체', '앞 1분', '공개 면까지'].map((r) => (
                          <button key={r} data-on={listenRange === r ? '1' : '0'} onClick={() => setListenRange(r)}>{r}</button>
                        ))}
                      </div>
                    </div>
                  </div>
                  </AdFold>
                </>
              )}
            </div>
          </div>

          <div className="ad-sect">
            <div className="ad-sh"><i>2</i><b>기본 정보</b></div>
            <div className="ad-sb">
              <div className="ad-row" id="st-title">
                <span className="ad-lb">곡명<em>*</em></span>
                <input className="ad-in" value={d.title} placeholder="예: 사랑한다 말하시네"
                  onChange={(e) => set('title', e.target.value)} />
              </div>
              <div className="ad-row" id="st-book">
                <span className="ad-lb">수록 곡집<Tip>곡집 목록은 <button className="ad-link-bt" onClick={() => adGo('books')}>곡집 관리</button>에 있습니다. 없는 곡집은 ‘새 곡집’으로 이 화면을 떠나지 않고 전체 정보를 등록할 수 있습니다. 메뉴로 가도 작성 중인 악보는 그대로 남습니다.</Tip></span>
                <div>
                  <div className="ad-qrow">
                    <select className="ad-in" value={d.book} onChange={(e) => {
                      if (e.target.value === '__new') { setQa('book'); return; }
                      const bk = BOOK_DATA.find((x) => x.n === e.target.value);
                      setD((p) => ({ ...p, book: e.target.value, cat: bk ? bk.cat : p.cat }));
                    }}>
                      <option value="">곡집 없음 — 낱곡으로 판매</option>
                      {BOOKS.map((b) => <option key={b}>{b}</option>)}
                      <option value="__new">＋ 새 곡집 만들기…</option>
                    </select>
                    <button className="ad-bt" data-on={qa === 'book' ? '1' : '0'} onClick={() => setQa(qa === 'book' ? null : 'book')}><Plus size={13} /> 새 곡집</button>
                  </div>
                  {qa === 'book' && (
                    <BookDrawer cat0={d.cat} songTitle={d.title.trim()} onClose={() => setQa(null)}
                      onDone={(n, cat) => { setD((p) => ({ ...p, cat })); addTo('book', n, `‘${n}’ 곡집을 등록하고 선택했습니다`); }} />
                  )}
                </div>
              </div>
              <div className="ad-row">
                <span className="ad-lb">분류<em>*</em><Tip>곡집을 고르면 그 곡집의 분류가 저절로 들어갑니다. 분류 목록은 <button className="ad-link-bt" onClick={() => adGo('cats')}>분류 관리</button>에 있습니다.</Tip></span>
                <div>
                  <div className="ad-qrow">
                    <select className="ad-in" value={d.cat} onChange={(e) => { if (e.target.value === '__new') { setQa('cat'); return; } set('cat', e.target.value); }}>
                      {CATS.map((c) => <option key={c}>{c}</option>)}
                      <option value="__new">＋ 새 분류 만들기…</option>
                    </select>
                    <button className="ad-bt" data-on={qa === 'cat' ? '1' : '0'} onClick={() => setQa(qa === 'cat' ? null : 'cat')}><Plus size={13} /> 새 분류</button>
                  </div>
                  {qa === 'cat' && (
                    <CatDrawer onClose={() => setQa(null)} onDone={(n) => addTo('cat', n, `‘${n}’ 분류를 등록하고 선택했습니다`)} />
                  )}
                </div>
              </div>
              {/* 표지는 악보마다 고르지 않습니다. 같은 곡집이면 같은 표지여야 하므로 */}
              {/* 2026.12 — 표지 · 권리자 · 상품 코드는 접어 둡니다. 접힌 머리에 누가 들어가 있는지 보여 줍니다 */}
              <AdFold title="권리자 · 표지 · 상품 코드"
                init={false}
                note={d.people.filter((x) => x.name).length
                  ? d.people.filter((x) => x.name).map((x) => `${x.role} ${x.name} ${x.rate}%`).join(' · ')
                  : '권리자를 적어야 저작권료가 계산됩니다 · 판매 뒤에 채워도 됩니다'}>
              <div className="ad-row">
                <span className="ad-lb">표지</span>
                <div className="ad-cvline">
                  {(() => {
                    if (!d.book) {
                      return (<>
                        <i style={{ background: '#EEF0FA', color: 'var(--pt)' }}>♪</i>
                        <span>곡집이 없으므로 <b>악보 1면</b>을 썸네일로 씁니다.
                          고객 화면에도 곡집 줄이 나오지 않습니다.</span>
                      </>);
                    }
                    const bk = BOOK_DATA.find((x) => x.n === d.book);
                    const cv = COVERS.find((x) => x.k === bk?.cover);
                    return (<>
                      <i style={{ background: cv?.bg, color: cv?.fg }}>{cv?.n?.slice(0, 2)}</i>
                      <span>곡집 <b>{d.book}</b>의 표지를 씁니다.
                        바꾸시려면 <b>악보 › 곡집 &gt; 수정</b>에서 바꿔 주세요.</span>
                    </>);
                  })()}
                </div>
              </div>
              {/* 12/21 — C안(플레이어형) 곡 그림의 음자리표. 자동이면 편성으로 정하고, 다르게 보이고 싶을 때만 고릅니다(인광님).
                 서버 score.clef(null = 자동) · 고객 화면 jcClef와 같은 규칙 */}
              <div className="ad-row">
                <span className="ad-lb">C안 곡 그림<Tip>C안(플레이어형) 목록 · 상세의 <b>정사각 곡 그림</b>에 들어가는 음자리표입니다.
                  색은 곡집 표지 색을 따릅니다. A안 화면에는 쓰이지 않습니다.</Tip></span>
                {(() => {
                  const auto = d.voice === 'TTBB' || d.voice === '총보' ? 'bass' : 'treble';
                  const cur = d.clef || 'auto'; const shown = d.clef || auto;
                  const cv = COVERS.find((x) => x.k === BOOK_DATA.find((y) => y.n === d.book)?.cover);
                  return (
                    <div className="ad-clef">
                      <i className="ad-clef-pv" style={{ background: cv ? cv.bg : 'linear-gradient(135deg,#7B8CF5,#203BA1)' }} aria-hidden="true">{shown === 'bass' ? '𝄢' : '𝄞'}</i>
                      <div>
                        <div className="ad-seg" role="radiogroup" aria-label="음자리표">
                          {[['auto', `자동 · ${auto === 'bass' ? '낮은음자리' : '높은음자리'}`], ['treble', '높은음자리'], ['bass', '낮은음자리']].map(([k, t]) => (
                            <button key={k} type="button" role="radio" aria-checked={cur === k} data-on={cur === k ? '1' : '0'}
                              onClick={() => setD((q) => ({ ...q, clef: k === 'auto' ? null : k }))}>{t}</button>
                          ))}
                        </div>
                        <p className="ad-clef-n">자동은 편성으로 정합니다 — <b>남성 합창(TTBB) · 오케스트라 총보는 낮은음자리</b>, 나머지는 높은음자리.
                          첼로 · 베이스 독주나 왼손이 중요한 반주곡처럼 다르게 보이고 싶을 때만 고르세요.</p>
                      </div>
                    </div>
                  );
                })()}
              </div>
              <div className="ad-row">
                <span className="ad-lb">권리자<Tip>작곡 · 작사 · 편곡을 <b>사람별로</b> 적습니다.
                  <b>요율은 역할마다 다릅니다</b> — 역할을 고르면 기본값(작곡 {ROLE_RATE['작곡']}% · 편곡 {ROLE_RATE['편곡']}%)이 들어가고, 계약이 다른 곡은 그 자리에서 고치시면 됩니다.
                  여기 적힌 요율이 <button className="ad-link-bt" onClick={() => adGo('royalty')}>정산 › 저작권료</button>의 지급액 계산에 그대로 쓰입니다.
                  한마디는 고객 상세 페이지 ‘만든 사람의 말’에 나옵니다 — <b>작곡자도 편곡자도</b> 쓸 수 있습니다.</Tip></span>
                <div>
                  {d.people.map((pp, i) => (
                    <div className="ad-rights" key={i}>
                      <div className="ad-rights-t">
                        <select className="ad-in" value={pp.role}
                          onChange={(e) => setPerson(i, 'role', e.target.value)}>
                          {ROLES.map((r) => <option key={r}>{r}</option>)}
                        </select>
                        <input className="ad-in" value={pp.name} placeholder="이름" list="ad-payees"
                          onChange={(e) => setPerson(i, 'name', e.target.value)} />
                        <div className="ad-money" title={`${pp.role} 기본 요율 ${ROLE_RATE[pp.role] || 0}%`}>
                          <input className="ad-in" value={pp.rate} inputMode="numeric"
                            onChange={(e) => setPerson(i, 'rate', Math.min(100, Number(e.target.value.replace(/\D/g, '')) || 0))} />
                          <span>%</span>
                        </div>
                        <button className="ad-bt ad-bt-sm ad-bt-d" aria-label="빼기"
                          disabled={d.people.length < 2} onClick={() => delPerson(i)}><Trash2 size={12} /></button>
                      </div>
                      {(pp.note || pp.noteOpen)
                        ? <textarea autoFocus={!!pp.noteOpen && !pp.note} className="ad-in ad-rights-n" rows={2} value={pp.note || ''}
                        placeholder={`${pp.name || '이분'}의 한마디 — 고객 상세 페이지에 나옵니다 (비워 두셔도 됩니다)`}
                        onChange={(e) => setPerson(i, 'note', e.target.value)} />
                        : <button type="button" className="ad-link-bt ad-rights-nb" onClick={() => setPerson(i, 'noteOpen', true)}>+ 고객에게 보일 한마디 적기</button>}
                    </div>
                  ))}
                  {!d.people.some((x) => x.name.trim()) && <label className="ad-chk" style={{ margin: '2px 0 10px' }}><input type="checkbox" checked={!!d.free} onChange={(e) => set('free', e.target.checked)} /> 저작권료를 드릴 분이 없는 곡입니다 (회사 소유 · 공유 저작물)</label>}
                  {!d.people.some((x) => x.name.trim()) && !d.free && <em className="ad-hint ad-rights-new">권리자를 비워 두면 이 곡이 팔린 달의 저작권료를 확정할 수 없습니다. 모르시면 나중에 정산 화면에서 적으셔도 됩니다.</em>}
                  <datalist id="ad-payees">{Object.keys(payeesAll).filter((n) => payeesAll[n].st !== 'stop').map((n) => <option key={n} value={n} />)}</datalist>
                  {d.people.some((x) => x.name.trim() && !Object.keys(payeesAll).map(payKey).includes(payKey(x.name))) && (
                    <em className="ad-hint ad-rights-new">
                      <b>처음 보는 권리자</b> — {d.people.filter((x) => x.name.trim() && !Object.keys(payeesAll).map(payKey).includes(payKey(x.name))).map((x) => x.name.trim()).join(' · ')}.
                      저장하면 <button className="ad-link-bt" onClick={() => adGo('royalty', 'payees')}>정산 › 저작권료 › 받는 사람</button>에 ‘연락처 필요’로 추가됩니다.
                      이미 있는 분이면 목록에서 골라 주세요(같은 사람이 둘로 갈라지지 않게).</em>
                  )}
                  <div className="ad-rights-f">
                    <button className="ad-bt ad-bt-sm" onClick={addPerson}><Plus size={12} /> 사람 추가</button>
                    <em className="ad-hint" data-bad={rateSum > 40 ? '1' : '0'}>
                      이 곡의 저작권료 합계 <b>{rateSum}%</b> ·
                      1부 {won(d.price)} 기준 곡당 <b>{won(Math.round(d.price * rateSum / 100))}</b>
                      {rateSum > 40 ? ' — 너무 높습니다. 계약서를 확인해 주세요' : ''}
                    </em>
                  </div>
                </div>
              </div>

              {/* 상품 코드는 사람이 정하지 않습니다 — 곡집에서 저절로 나옵니다 */}
              <div className="ad-row">
                <span className="ad-lb">상품 코드<Tip><b>곡집을 고르면 저절로 매겨집니다.</b>{' '}
                  JA(중앙아트) + 곡집번호 3자리 + 수록 순번 3자리입니다.
                  <b>JA052017</b>이면 중앙성가 52집(052)의 17번째 곡입니다. 다른 곡집은 500번부터, 낱곡은 000입니다.
                  쇼핑몰에는 「악보번호」로 보입니다. 번호는 <b>저장할 때 확정</b>됩니다(그사이 다른 분이 같은 곡집에 등록하면 다음 번호).</Tip></span>
                <div>
                  <div className="ad-auto">{isEdit ? d.code : nextCode(d.book)}</div>
                  <em className="ad-hint">
                    {isEdit
                      ? '이미 매겨진 코드입니다. 고객 주소와 영수증에 쓰이므로 바꾸지 않습니다.'
                      : d.book
                      ? `‘${d.book}’의 다음 번호입니다. 곡집을 바꾸면 코드도 함께 바뀝니다.`
                      : '곡집에 속하지 않는 낱곡은 곡집번호 000(JA000…)으로 매깁니다. 번호는 한 번 정하면 바뀌지 않아요 — 나중에 곡집에 넣어도 JA000… 그대로입니다.'   /* 12/21 결정. 기록: 전에는 「곡집에 넣으면 코드가 바뀝니다」 */}
                  </em>
                </div>
              </div>
              </AdFold>
            </div>
          </div>

          <div className="ad-sect">
            <div className="ad-sh"><i>3</i><b>판매 설정</b></div>
            <div className="ad-sb">
              <div className="ad-row" id="st-price">
                <span className="ad-lb">판매가<em>*</em><Tip><b>인쇄 부수 단가</b>입니다. 20부 구매 시 {won(d.price * 20)}이 결제되고,
                    구매자는 20부까지 인쇄하실 수 있습니다.</Tip></span>
                <div>
                  <div className="ad-money" style={{ maxWidth: 180 }}>
                    <input className="ad-in" value={d.price}
                      onChange={(e) => set('price', Number(e.target.value.replace(/\D/g, '')) || 0)} />
                    <span>원</span>
                  </div>
                </div>
              </div>
              <div className="ad-row">
                <span className="ad-lb">최소 구매 부수<Tip>고객이 <b>이 부수 아래로는 살 수 없습니다.</b>{' '}
                  성가대가 한 부만 사서 복사하는 것을 막고, 소액 주문에서 결제 수수료가 커지는 것도 줄여 줍니다.
                  칸타타처럼 성가대 전체가 부르는 곡에 쓰시면 좋습니다. <b>1이면 제한이 없습니다.</b></Tip></span>
                <div>
                  <div className="ad-money" style={{ maxWidth: 140 }}>
                    <input className="ad-in" value={d.minQty} inputMode="numeric"
                      onChange={(e) => set('minQty', Math.min(999, Number(e.target.value.replace(/\D/g, '')) || 0))} />
                    <span>부</span>
                  </div>
                  <div className="ad-seg" style={{ marginTop: 8 }}>
                    {[1, 5, 10, 20].map((v) => (
                      <button key={v} data-on={d.minQty === v ? '1' : '0'} onClick={() => set('minQty', v)}>
                        {v === 1 ? '제한 없음' : `${v}부`}
                      </button>
                    ))}
                  </div>
                  <em className="ad-hint">
                    {d.minQty > 1
                      ? <>고객 화면에 “이 곡은 <b>{d.minQty}부부터</b> 구매하실 수 있습니다”가 나오고, 최소 결제액은 <b>{won(d.price * d.minQty)}</b>이 됩니다.</>
                      : '누구나 1부부터 살 수 있습니다. 기본값은 기본 설정에서 바꿉니다.'}
                  </em>
                </div>
              </div>

              <AdFold title="표시 뱃지" note="‘new’는 켜 두는 쪽을 권합니다">
              <div className="ad-row">
                <span className="ad-lb">표시 뱃지</span>
                <div className="ad-seg">
                  {['new', '추천'].map((b) => (
                    <button key={b} data-on={d.badges.includes(b) ? '1' : '0'}
                      onClick={() => toggleBadge(b)}>{b}</button>
                  ))}
                </div>
              </div>
              <div className="ad-row">
                <span />
                <HintMore style={{ margin: 0 }}>
                  ‘베스트’는 손으로 붙이지 않습니다. 판매량으로 자동 집계되며
                  <b> 화면 관리 › 홈 편성 &gt; 베스트 순위</b>에서 기준을 정합니다.
                </HintMore>
              </div>
              </AdFold>
            </div>
          </div>

          <div className="ad-more-l"><b>더 입력하기</b><span>판매는 위 세 칸으로 시작할 수 있습니다. 아래는 고객이 곡을 고를 때 도움이 되는 정보로, 나중에 채우셔도 됩니다.</span></div>

          <div className="ad-sect" data-fold={more.info ? '0' : '1'}>
            <button type="button" className="ad-sh ad-sh-b" aria-expanded={!!more.info} onClick={() => setMore((m) => ({ ...m, info: !m.info }))}>
              <i>4</i><b>악보 정보</b><span>{[d.voice, d.acc, d.level].filter(Boolean).join(' · ')}{d.season.length ? ` · ${d.season.join(' · ')}` : ''}{(!d.season.length || !d.voice) && <u className="ad-miss">{[!d.voice && '편성', !d.season.length && '절기'].filter(Boolean).join(' · ')} 비어 있음 — 고객이 조건으로 찾을 때 나오지 않습니다</u>}{(d.bible || []).filter((x) => x.ref).length ? ` · 성경 ${d.bible.filter((x) => x.ref).length}` : ''}{d.lyrics ? ' · 가사 있음' : ''}{d.range && d.rangeOk ? ' · 음역 확인' : ''}</span>
              <em className="ad-sh-t">{more.info ? '접기' : '편성 · 음역 · 성경 본문 · 가사'}{more.info ? <ChevronUp size={13} /> : <ChevronDown size={13} />}</em>
            </button>
            {more.info && <div className="ad-sb">
              {/* 선택지는 악보 › 분류 > 편성·반주 / 절기에서 옵니다. 없으면 여기서 바로 추가할 수 있고, 분류 관리에도 함께 생깁니다. */}
              {[['편성', 'voice', VOICES, '악보 › 분류 > 편성 · 반주'], ['반주', 'acc', ACCS, '악보 › 분류 > 편성 · 반주'],
                ['난이도', 'level', LEVELS, null], ['절기', 'season', SEASONS, '악보 › 분류 > 절기']].map(([lb, key, opts, where]) => (
                <div className="ad-row" key={key}>
                  <span className="ad-lb">{lb}{key === 'season' && <small className="ad-lb-s">여러 개 가능</small>}<Tip>{where ? <>목록은 <button className="ad-link-bt" onClick={() => adGo('cats')}>{where}</button>에 있습니다. 없는 값은 ‘＋ 추가’로 바로 만드세요(입력할 항목이 이것뿐입니다).</> : '난이도는 쉬움 · 보통 · 어려움 3단계로 고정입니다.'}</Tip></span>
                  <div>
                    <div className="ad-seg">
                      {opts.map((v) => (
                        <button key={v} data-on={(key === 'season' ? d.season.includes(v) : d[key] === v) ? '1' : '0'} aria-pressed={key === 'season' ? d.season.includes(v) : d[key] === v}
                          onClick={() => set(key, key === 'season' ? (d.season.includes(v) ? d.season.filter((x) => x !== v) : [...d.season, v]) : v)}>{v}</button>
                      ))}
                      {where && (
                        <button className="ad-seg-add" data-on={qa === key ? '1' : '0'} onClick={() => setQa(qa === key ? null : key)}
                          aria-label={`${lb} 추가`}><Plus size={12} /> 추가</button>
                      )}
                    </div>
                    {qa === key && key !== 'season' && (
                      <QuickAdd title={`${lb} 추가`} exists={(n) => opts.includes(n)} onClose={() => setQa(null)}
                        fields={[
                          { k: 'v', n: `${lb} 값`, req: true, ph: key === 'voice' ? '예: SSAA' : '예: 현악 4중주', hint: '버튼에 그대로 나옵니다 — 짧게' },
                          { k: 'd', n: key === 'voice' ? '설명' : '영문 표기', req: true, ph: key === 'voice' ? '예: 여성 4부 합창' : '예: String Quartet', hint: '상세 페이지에 함께 나옵니다' },
                        ]}
                        onAdd={(x) => {
                          (key === 'voice' ? VOICE_DATA : ACC_DATA).push({ v: x.v, d: x.d });
                          opts.push(x.v);
                          addTo(key, x.v, `‘${x.v}’ ${lb}을 추가했습니다 — 악보 › 분류 > 편성 · 반주에도 생겼습니다`);
                        }} />
                    )}
                    {qa === key && key === 'season' && (
                      <QuickAdd title="절기 추가" exists={(n) => opts.includes(n)} onClose={() => setQa(null)}
                        fields={[
                          { k: 'n', n: '절기 이름', req: true, ph: '예: 맥추감사절' },
                          { k: 'd', n: '설명', ph: '예: 7월 첫 주일' },
                          { k: 'date', n: '날짜', type: 'date', hint: '날짜가 있어야 홈 ‘중앙아트 추천’에 남은 날이 나옵니다' },
                        ]}
                        onAdd={(x) => {
                          SEASON_DATA.push({ n: x.n, d: x.d, date: x.date, on: false });
                          opts.push(x.n);
                          addTo('season', [...d.season, x.n], `‘${x.n}’ 절기를 추가했습니다 — 고객 화면에는 악보 › 분류 > 절기에서 켜면 나옵니다`);
                        }} />
                    )}
                  </div>
                </div>
              ))}
              {/* 성경 본문 — 지휘자는 "이번 주 본문이 요한복음 19장인데"로 곡을 찾습니다.
                  지금은 절기로만 찾을 수 있어서 그 질문에 답이 없습니다.
                  1차에는 칸만 두고(선택 입력), 검색은 쌓인 뒤에 엽니다 (2026.11). */}
              <AdFold title="성경 본문" init={(d.bible || []).length > 0}
                note={(d.bible || []).filter((x) => x.ref).length ? `${d.bible.filter((x) => x.ref).map((x) => x.ref).join(' · ')} — 고객 곡 화면에 보입니다` : '가사가 어느 말씀에서 나왔는지 · 비워 두셔도 됩니다'}>
                <AdNote style={{ marginBottom: 12 }}>
                  <AlertCircle size={14} />
                  <span>
                    <b>가사가 분명히 인용한 구절만 적어 주세요.</b>{' '}
                    「다 이루었다」면 <b>요한복음 19:30</b>입니다.
                    어렴풋이 관련 있는 것까지 적으면 나중에 본문으로 찾을 때
                    <b> 엉뚱한 곡이 쏟아집니다</b>. 확실하지 않으면 비워 두시는 편이 낫습니다.<br />
                    번역본(개역개정 · 새번역)은 적지 않습니다 — 찾는 분은 장절로 찾으시기 때문입니다.
                  </span>
                </AdNote>
                {(d.bible || []).map((bx, i) => (
                  <div className="ad-row" key={i}>
                    <span className="ad-lb">{i === 0 ? '본문' : ' '}</span>
                    <div className="ad-qrow ad-bib-row">
                      <input className="ad-in" value={bx.ref} placeholder="예: 요한복음 19:30"
                        onChange={(e) => setBible(i, { ref: e.target.value })} />
                      <select className="ad-in ad-in-sm" value={bx.rel}
                        onChange={(e) => setBible(i, { rel: e.target.value })} aria-label="관계">
                        <option value="quote">가사가 그대로 인용</option>
                        <option value="passage">같은 대목을 풀어 씀</option>
                        <option value="theme">주제만 관련</option>
                      </select>
                      <button className="ad-blk-x" onClick={() => delBible(i)} aria-label="이 본문 지우기">
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))}
                <button className="ad-bt ad-bt-sm" onClick={addBible}><Plus size={12} /> 본문 추가</button>
                <em className="ad-hint" style={{ marginTop: 8, display: 'block' }}>
                  적으면 고객 곡 화면에 <b>‘성경 본문’</b> 한 줄로 보입니다.
                  <b>“이번 주 본문으로 곡 찾기”</b>는 본문이 충분히 쌓인 뒤(2차)에 엽니다.
                </em>
              </AdFold>
              {/* 가사 — 교회 자막 프로그램용 TXT. 빈 줄 = 슬라이드 한 장 (2026.11) */}
              {(() => {
                const sl = String(d.lyrics || '').trim() ? String(d.lyrics).trim().split(/\n\s*\n/).length : 0;
                const long = String(d.lyrics || '').split(/\n\s*\n/).filter((b) => b.trim().split('\n').length > 2).length;
                return (
                  <AdFold title="가사 (자막용 TXT)" init={!!d.lyrics}
                    note={sl ? `슬라이드 ${sl + 1}장(제목 장 포함) — 고객 곡 화면 ‘가사 보기’와 악보함 ‘가사 TXT’로 나갑니다` : '비워 두면 고객 화면에 가사가 나오지 않습니다 · 곡집 단위로는 곡집 관리에서 한 번에'}>
                    <AdNote style={{ marginBottom: 12 }}>
                      <AlertCircle size={14} />
                      <span>
                        <b>빈 줄 하나가 슬라이드 한 장</b>입니다. 곡집 가사 PPT처럼 <b>두 줄씩</b> 나눠 주세요.
                        제목 · 크레딧 장은 곡 정보로 저절로 맨 앞에 붙으니 적지 않으셔도 됩니다.
                      </span>
                    </AdNote>
                    <textarea className="ad-in ad-ly-ta" rows={10} value={d.lyrics || ''}
                      placeholder={'주님을 예배하는 것\n내 삶의 가장 큰 기쁨\n\n주 앞에 나아가는 것\n내 영혼의 참된 쉼'}
                      onChange={(e) => setD((q) => ({ ...q, lyrics: e.target.value }))} />
                    <div className="ad-ly-foot">
                      <label className="ad-bt ad-bt-sm ad-ly-file">
                        <input type="file" accept=".txt,text/plain" onChange={(e) => {
                          const f = e.target.files && e.target.files[0]; e.target.value = '';
                          if (f) f.text().then((t) => { const sg = parseLyricsTxt(t)[0]; setD((q) => ({ ...q, lyrics: sg ? sg.slides.map((b) => b.join('\n')).join('\n\n') : t })); adToast('TXT를 불러왔습니다 — 맨 앞 제목 · 크레딧 덩어리는 뺐습니다'); });
                        }} />
                        <Upload size={12} /> TXT 파일 불러오기
                      </label>
                      <span className="ad-hint">{sl ? `슬라이드 ${sl}장` : '아직 없음'}{long ? ` · 세 줄 넘는 장 ${long}개 — 화면에서 넘칠 수 있습니다` : ''}</span>
                    </div>
                  </AdFold>
                );
              })()}
              {/* 파트연습실 — 곡집에 폴더가 있으면 저절로, 없으면 직접 적습니다 */}
              {(() => {
                const bk = BOOK_DATA.find((x) => x.n === d.book);
                const auto = bk && bk.practice;
                const code = isEdit ? d.code : nextCode(d.book);
                const no = (String(code).match(/(\d{3})$/) || [])[1];
                const autoUrl = auto && no ? `joongangart.kr/${auto}/${String(Number(no)).padStart(2, '0')}/pop1.html` : '';
                return (
                  <AdFold title="파트연습실" note={autoUrl ? '곡집 폴더로 저절로 연결됩니다' : '연습 자료가 있으면 주소를 적어 주세요'}
                    init={!!autoUrl}>
                    {autoUrl ? (
                      <div className="ad-row">
                        <span className="ad-lb">연결 주소</span>
                        <div>
                          <div className="ad-auto ad-auto-url"><code>{autoUrl}</code></div>
                          <em className="ad-hint">
                            곡집 <b>{d.book}</b>의 파트연습실 폴더(<b>{auto}</b>)와 상품코드 순번(<b>{Number(no)}번</b>)으로 만들었습니다.
                            주소가 다르면 아래에 직접 적으시면 그쪽이 먼저입니다.
                          </em>
                          <input className="ad-in" style={{ marginTop: 8 }} value={d.practice || ''}
                            placeholder="다를 때만 — https://joongangart.kr/…"
                            onChange={(e) => set('practice', e.target.value)} />
                        </div>
                      </div>
                    ) : (
                      <div className="ad-row">
                        <span className="ad-lb">연습 주소<Tip>곡집에 파트연습실 폴더가 없거나 낱곡이면 여기 직접 적습니다.
                          적으면 고객 상세와 악보함에 <b>“파트연습실에서 이 곡 연습하기”</b>가 나옵니다.</Tip></span>
                        <div>
                          <input className="ad-in" value={d.practice || ''} placeholder="https://joongangart.kr/…/pop1.html"
                            onChange={(e) => set('practice', e.target.value)} />
                          <em className="ad-hint">
                            {d.book
                              ? <>곡집 <b>{d.book}</b>에는 파트연습실 폴더가 없습니다 — 곡집 관리에서 폴더를 적으시면 수록곡이 한꺼번에 연결됩니다.</>
                              : '낱곡입니다 — 연습 자료가 있으면 주소를 적어 주세요. 비워 두면 연결하지 않습니다.'}
                          </em>
                        </div>
                      </div>
                    )}
                  </AdFold>
                );
              })()}
              <AdFold title="조성 · 연주시간" note="적어 두면 지휘자가 고르기 쉬워집니다">
                <div className="ad-row">
                  <span className="ad-lb">조성 · 시간</span>
                  <div className="ad-2">
                    <input className="ad-in" value={d.key} placeholder="예: F → G"
                      onChange={(e) => set('key', e.target.value)} />
                    <input className="ad-in" value={d.dur} placeholder="예: 3:40"
                      onChange={(e) => set('dur', e.target.value)} />
                  </div>
                </div>
              </AdFold>
            </div>}
          </div>

          <div className="ad-sect" data-fold={more.desc ? '0' : '1'}>
            <button type="button" className="ad-sh ad-sh-b" aria-expanded={!!more.desc} onClick={() => setMore((m) => ({ ...m, desc: !m.desc }))}>
              <i>5</i><b>상세 페이지 내용</b><span>{d.desc ? '곡 소개 있음' : '곡 소개 비어 있음'}{d.memo ? ' · 연습 메모 있음' : ''}</span>
              <em className="ad-sh-t">{more.desc ? '접기' : '곡 소개 · 연습 메모'}{more.desc ? <ChevronUp size={13} /> : <ChevronDown size={13} />}</em>
            </button>
            {more.desc && <div className="ad-sb">
              <div className="ad-row">
                <span className="ad-lb">곡 소개<Tip>"부활절 예배에 적합합니다"처럼 <b>쓰이는 상황</b>을 적으시면 고객이 고르기 쉽습니다.</Tip></span>
                <div>
                  <textarea className="ad-in" value={d.desc} rows={3}
                    placeholder="어떤 예배 순서에 어울리는지 한두 문장으로 적어주세요."
                    onChange={(e) => set('desc', e.target.value)} />
                </div>
              </div>
              <AdFold title="연습 메모" note="연습할 때 주의할 점 · 비워 두셔도 됩니다">
                <div className="ad-row">
                  <span className="ad-lb">누가 쓴 메모인가<Tip>고객 상세 페이지에 <b>“○○의 메모”</b>로 나옵니다.
                    같은 내용이라도 <b>누가 썼는지에 따라 무게가 다릅니다</b> — 편곡자의 말과 지휘자의 말은 다르게 읽힙니다.</Tip></span>
                  <div className="ad-seg">
                    {['지휘자', '편곡자', '작곡자', '반주자', '중앙아트 편집부'].map((v) => (
                      <button key={v} data-on={(d.memoBy || '지휘자') === v ? '1' : '0'}
                        onClick={() => set('memoBy', v)}>{v}</button>
                    ))}
                  </div>
                </div>
                <div className="ad-row">
                  <span className="ad-lb">메모 내용</span>
                  <div>
                    <textarea className="ad-in" value={d.memo} rows={2}
                      placeholder={(d.memoBy || '지휘자') === '편곡자'
                        ? '예: 2절 전조는 한 마디 쉼을 넣어 두었습니다.'
                        : '연습할 때 주의할 점을 적어주세요.'}
                      onChange={(e) => set('memo', e.target.value)} />
                    <em className="ad-hint">
                      고객 화면에는 <b>“{d.memoBy || '지휘자'}의 메모”</b>로 나옵니다.
                    </em>
                  </div>
                </div>
              </AdFold>
            </div>}
          </div>
        </div>

        <div className="ad-pv">
          <div className="ad-pv-h">
            <b><Eye size={13} /> 고객 화면 미리보기</b>
            <span>입력하는 대로 반영됩니다</span>
          </div>
          <div className="ad-pv-frame">
            <div className="ad-pv-bar"><i /><i /><i /><span>sheet.joongangart.co.kr</span></div>
            <div className="ad-pv-body">
              <div style={{ background: '#F5F5F7', padding: 12, borderRadius: 10, marginBottom: 12 }}>
                {file && file.thumb ? <img className="ad-pvimg" src={file.thumb} alt="올린 악보 1면" style={{ border: 0 }} /> : <ScorePage d={d} />}
              </div>
              <div style={{ fontSize: 17, fontWeight: 700, letterSpacing: '-.5px', marginBottom: 3 }}>
                {d.title || '곡명을 입력하세요'}
              </div>
              <div style={{ fontSize: 11.5, color: '#8C8C8C', marginBottom: 12 }}>
                {d.book} · {d.people.filter((x) => x.name).map((x) => `${x.role} ${x.name}`).join(' · ') || '권리자 미입력'}
              </div>
              <div className="ad-mini-row" style={{ marginBottom: 12 }}>
                <i>{d.voice}</i><i>{d.acc}</i><i>{d.level}</i>
              </div>
              {d.range && d.rangeOk && partsOf(d.voice) && (
                <div className="ad-mini-rng">
                  <span>음역대</span>
                  {d.range.map((r) => (
                    <em key={r.k}>{r.k === 'V' ? '독창' : r.k} {r.lo}~<b data-high={isHigh(r.k, r.hi) ? '1' : '0'}>{r.hi}</b></em>
                  ))}
                </div>
              )}
              {(d.bible || []).filter((x) => x.ref).length > 0 && (
                <div className="ad-mini-rng"><span>성경 본문</span><em>{d.bible.filter((x) => x.ref).map((x) => x.ref).join(' · ')}</em></div>
              )}
              <div style={{ fontSize: 11.5, color: '#545454', lineHeight: 1.9, marginBottom: 12 }}>
                {d.desc || '곡 소개를 입력하시면 여기에 표시됩니다.'}
              </div>
              <div style={{ borderTop: '1px solid #F0F0F0', paddingTop: 12, display: 'flex',
                justifyContent: 'space-between', alignItems: 'baseline' }}>
                <span style={{ fontSize: 11, color: '#8C8C8C' }}>
                  {won(d.price)} × {Math.max(20, d.minQty)}부{d.minQty > 1 ? ` · 최소 ${d.minQty}부` : ''}
                </span>
                <b style={{ fontSize: 18 }}>{won(d.price * Math.max(20, d.minQty))}</b>
              </div>
            </div>
          </div>
        </div>
      </div>

      {isEdit && (
        <div className="ad-sect" style={{ marginTop: 'var(--s3)' }}>
          <div className="ad-sh"><i>6</i><b>변경 이력</b><span>누가 언제 무엇을 바꿨는지</span></div>
          <div className="ad-sb" style={{ paddingTop: 0 }}>
            <table className="ad-tbl" style={{ minWidth: 0 }}>
              <thead><tr><th style={{ width: 110 }}>일시</th><th style={{ width: 80 }}>담당</th>
                <th>내용</th></tr></thead>
              <tbody>
                {[...(SCORE_LOG[editCode] || []), { at: src.since, by: '안진영', what: '최초 등록' }].slice(0, 6).map((x, i) => <tr key={i}><td className="ad-code">{x.at}</td><td>{x.by}</td><td>{x.what}</td></tr>)}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="ad-save">
        <div className="ad-save-l">
          <AlertCircle size={14} />
          {isEdit
            ? `${status} · 마지막 저장 ${(SCORE_LOG[editCode] || [])[0] ? SCORE_LOG[editCode][0].at : src.since}`
            : !file ? '악보 파일을 올려야 판매를 시작할 수 있습니다.'
            : (file.checks || []).some((c) => c.block) ? '올릴 수 없는 파일입니다 — 검사 결과를 보고 다시 올려 주세요.'
            : !d.title ? '곡명을 입력해 주세요.' : `저장하면 상품코드 ${nextCode(d.book)}로 등록됩니다`}
        </div>
        <div className="ad-save-r">
          <button className="ad-bt" onClick={() => { if (!isEdit) AD_SCORE_DRAFT = null; onList(); }}>{isEdit ? '목록으로' : '취소'}</button>
          {!isEdit && <button className="ad-bt" disabled={!d.title.trim()} onClick={() => { const code = nextCode(d.book); scoreSave(code, d, '작성중', { pages: file ? file.pages : null, openPages }); AD_SCORE_DRAFT = null; adToast(`${code}로 임시 저장했습니다 — 악보 목록 「작성중」에 있습니다`); onList(); }}>임시 저장</button>}
          <button className="ad-bt ad-bt-p" disabled={!file || !d.title || (file.checks || []).some((c) => c.block)} onClick={() => { const code = isEdit ? editCode : nextCode(d.book); const nw = scoreSave(code, d, isEdit ? status : '판매중', { pages: file.pages, openPages }); if (!isEdit) AD_SCORE_DRAFT = null;
            adToast((isEdit ? '저장했습니다' : `${code}로 판매를 시작했습니다`) + (nw.length ? ` · 새 권리자 ${nw.join(' · ')} — 정산 › 저작권료에서 연락처를 채워 주세요` : '')); onList(); }}>
            <Check size={13} /> {isEdit ? '변경사항 저장' : '판매 시작'}
          </button>
        </div>
      </div>
    </>
  );
}

/* ══════════ 악보 목록 ══════════ */
function ScoreList({ onNew, onEdit, q0 = '' }) {
  const [tab, setTab] = useAdSub('scores', '전체');   /* 할 일 T-06에서 오면 「작성중」 탭 */
  const tabs = ['전체', '판매중', '숨김', '작성중'];
  const [rows, setRows] = useState(SCORES);
  /* 곡이 수천 곡이 되면 탭만으로는 못 찾습니다 — 곡명 · 코드 찾기와 곡집 좁히기, 정렬을 둡니다 (2026.11) */
  const [q, setQ] = useState(q0);
  useEffect(() => { if (q0) { setQ(q0); setTab('전체'); setBook('전체'); } }, [q0]);
  const [book, setBook] = useState('전체');
  const [sort, setSort] = useState('new');
  const SORTS = [['new', '최근 등록순'], ['dl', '다운로드 많은 순'], ['rev', '누적 매출 높은 순'], ['t', '곡명 가나다순']];
  /* 비어 있는 정보 찾기 · 한 번에 채우기 (12/23, HANDOFF 9장 1 · 2번) */
  const [missOn, setMissOn] = useState(false); const [pick, setPick] = useState([]); const [bk, setBk] = useState('season'); const [bv, setBv] = useState('');
  const missN = rows.filter((x) => scoreMiss(x).length).length;
  const BULK = { season: ['절기 더하기', SEASONS], voice: ['편성', VOICES], acc: ['반주', ACCS], level: ['난이도', LEVELS], cat: ['분류', CATS] };
  const bulk = () => {
    const prev = pick.map((c) => { const x = SCORES.find((r) => r.code === c); return [x, { ...x }]; });
    prev.forEach(([x]) => { if (bk === 'season') x.season = [...new Set([...(x.season || []), bv])]; else x[bk] = bv; if (SCORE_DETAIL[x.code]) SCORE_DETAIL[x.code][bk] = x[bk]; scoreLog(x.code, `${BULK[bk][0].replace(' 더하기', '')} → ${bk === 'season' ? x.season.join(' · ') : bv} (여러 곡 한 번에)`); });
    setRows([...SCORES]); setPick([]); todoBump();
    adToast(`${prev.length}곡에 ${BULK[bk][0].replace(' 더하기', '')} 「${bv}」 적용했습니다`, { label: '되돌리기', run: () => { prev.forEach(([x, o]) => { Object.assign(x, o); if (SCORE_DETAIL[x.code]) SCORE_DETAIL[x.code][bk] = o[bk]; }); setRows([...SCORES]); adToast('되돌렸습니다'); } });
  };
  const bookOpts = ['전체', ...Array.from(new Set(rows.map((s) => s.b || '낱곡')))];
  const qq = q.trim().toLowerCase();
  const list = rows
    .filter((s) => (tab === '전체' ? true : s.st === tab))
    .filter((s) => !missOn || scoreMiss(s).length)
    .filter((s) => (book === '전체' ? true : (s.b || '낱곡') === book))
    .filter((s) => (!qq ? true : (s.t + ' ' + s.code + ' ' + (s.b || '낱곡') + ' ' + (RIGHTS[s.code] || []).map((x) => x.n).join(' ')).toLowerCase().includes(qq)))
    .slice()
    .sort((a, b2) => (sort === 'dl' ? b2.dl - a.dl : sort === 'rev' ? b2.rev - a.rev
      : sort === 't' ? a.t.localeCompare(b2.t, 'ko') : 0));
  const dup = (s0) => {
    scoreCopy(s0); setRows([...SCORES]); setTab('전체');
    adToast(`‘${s0.t}’ 사본을 만들었습니다 — 맨 위 ‘작성중’에서 이어서 고치세요`);
  };
  return (
    <>
      <div className="ad-tabs">
        {tabs.map((t) => (
          <button key={t} data-on={tab === t ? '1' : '0'} onClick={() => setTab(t)}>
            {t} <span style={{ color: '#8C8C8C' }}>
              {t === '전체' ? rows.length : rows.filter((s) => s.st === t).length}
            </span>
          </button>
        ))}
        {missN > 0 && <button className="ad-tabs-miss" data-on={missOn ? '1' : '0'} aria-pressed={missOn} onClick={() => setMissOn(!missOn)}>빠진 정보 있음 <span>{missN}</span></button>}
      </div>
      <div className="ad-panel">
        <div className="ad-ph">
          <div><b>악보 {list.length}개</b>
            <span>{SORTS.find((x) => x[0] === sort)[1]}{list.length !== rows.length && ` · 전체 ${rows.length}개 중`}</span></div>
          <div className="ad-find">
            <Search size={13} />
            <input value={q} onChange={(e) => setQ(e.target.value)} aria-label="악보 목록에서 찾기"
              placeholder="곡명 · 상품코드 · 곡집 · 권리자" />
            {q && <button className="ad-find-x" onClick={() => setQ('')} aria-label="지우기"><X size={12} /></button>}
          </div>
          <select className="ad-in ad-in-sm" value={book} onChange={(e) => setBook(e.target.value)} aria-label="곡집">
            {bookOpts.map((b2) => <option key={b2}>{b2 === '전체' ? '곡집 전체' : b2}</option>)}
          </select>
          <select className="ad-in ad-in-sm" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="정렬">
            {SORTS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}
          </select>
          <button className="ad-bt ad-bt-p" onClick={onNew}><Plus size={13} /> 악보 등록</button>
        </div>
        {pick.length > 0 && (
          <div className="ad-bulk"><b>{pick.length}곡 고름</b>
            <select className="ad-in ad-in-sm" aria-label="바꿀 항목" value={bk} onChange={(e) => { setBk(e.target.value); setBv(''); }}>{Object.entries(BULK).map(([k, [n]]) => <option key={k} value={k}>{n}</option>)}</select>
            <select className="ad-in ad-in-sm" aria-label="바꿀 값" value={bv} onChange={(e) => setBv(e.target.value)}><option value="">값 고르기</option>{BULK[bk][1].map((v) => <option key={v}>{v}</option>)}</select>
            <button className="ad-bt ad-bt-p" disabled={!bv} onClick={bulk}>{pick.length}곡에 적용</button><button className="ad-link-bt" onClick={() => setPick([])}>고르기 취소</button></div>
        )}
        {list.length === 0 && (
          <div className="ad-empty">
            <b>찾으시는 악보가 없습니다</b>
            <span>‘{q || book}’에 맞는 악보가 없습니다. 조건을 지우면 전체 {rows.length}개가 다시 나옵니다.</span>
            <button className="ad-bt" onClick={() => { setQ(''); setBook('전체'); setTab('전체'); setMissOn(false); }}>조건 지우기</button>
          </div>
        )}
        <table className="ad-tbl">
          <thead>
            <tr>
              <th className="c" style={{ width: 40 }}><input type="checkbox" aria-label="보이는 악보 모두 고르기" checked={list.length > 0 && list.every((x) => pick.includes(x.code))} onChange={(e) => setPick(e.target.checked ? list.map((x) => x.code) : [])} /></th>
              <th style={{ width: 96 }}>상품코드</th><th>곡명</th>
              <th className="c" style={{ width: 88 }}>상태</th>
              <th className="r" style={{ width: 84 }}>판매가</th>
              <th className="r" style={{ width: 86 }}>다운로드</th>
              <th className="r" style={{ width: 72 }} title="관심 악보에 담은 회원 수">관심</th>
              <th className="r" style={{ width: 104 }}>누적 매출</th>
              <th className="c" style={{ width: 172 }}>관리</th>
            </tr>
          </thead>
          <tbody>
            {list.map((s) => (
              <tr key={s.code} {...rowGo(() => onEdit(s.code), `${s.t} 수정`)}>
                <td className="c"><input type="checkbox" aria-label={`${s.t} 고르기`} checked={pick.includes(s.code)} onChange={() => setPick(pick.includes(s.code) ? pick.filter((c) => c !== s.code) : [...pick, s.code])} /></td>
                <td className="ad-code">{s.code}</td>
                <td><div className="ad-tt">{s.t}</div><div className="ad-tsub">{[s.b || '낱곡', s.voice, ...(s.season || [])].filter(Boolean).join(' · ')}</div>{scoreMiss(s).length > 0 && <u className="ad-miss">{scoreMiss(s).map((k) => MISS_N[k]).join(' · ')} 비어 있음</u>}</td>
                <td className="c"><span className="ad-st" data-s={s.st}>{s.st}</span></td>
                <td className="r">{won(s.pr)}</td>
                <td className="r">{s.dl.toLocaleString()}회</td>
                <td className="r">{(s.wish || 0).toLocaleString()}</td>
                <td className="r" style={{ fontWeight: 600 }}>{won(s.rev)}</td>
                <td className="c">
                  <div className="ad-acts">
                    <button className="ad-bt ad-bt-sm" onClick={() => onEdit(s.code)}>수정</button>
                    {/* 아이콘만 두면 무엇을 하는 버튼인지 열어보기 전에는 알 수 없습니다 */}
                    <button className="ad-bt ad-bt-sm" onClick={() => dup(s)}><Copy size={11} /> 복제</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

/* ══════════ 주문 ══════════ */
/* ══════════ 주문 관리 (동작: 재발급 · 환불) ══════════ */
function Orders({ q0 = '', onClearQ }) {
  /* 다운로드 이력과 같은 규칙입니다 — 평소에는 가려 두고, 필요할 때만 펼칩니다.
     한 화면에서는 가리고 다른 화면에서는 그대로 두면 가리는 의미가 없습니다 (2026.11). */
  const [bare, setBare] = useState(false);
  const who = (v) => (bare ? v : maskName(v));
  /* 위 검색칸에서 들고 온 말로 좁혀 봅니다 */
  /* 할 일에서 오면 그 조건만(환불 요청 · 결제 확인 중) — 상세 기획서 D-07 할 일 규칙 */
  const [only, setOnly] = useState(() => { const v = AD_FILTER.orders; AD_FILTER.orders = null; return v || null; });
  const ONLY = { refund: ['환불 요청', (o) => !!o.req && o.st === '결제완료'], checking: ['결제 확인 중', (o) => o.st === '결제 확인 중'] };
  useTodoTick();
  const base = q0 ? ORDERS.filter((o) => (o.no + o.t + o.who).includes(q0)) : ORDERS;
  const list = only && ONLY[only] ? base.filter(ONLY[only][1]) : base;
  const [act, setAct] = useState(null);      // { kind, order }
  const [reason, setReason] = useState('');
  const [resend, setResend] = useState(true);
  const [done, setDone] = useState(null);
  const [view, setView] = useState(null);    // 주문 상세 서랍
  const [rejWhy, setRejWhy] = useState('이미 다운로드해 사용하신 것으로 확인됨');
  const refundTry = (o) => {
    if (AD_ROLE !== 'owner') { adToast('환불은 전체 권한 담당자가 처리합니다'); return; }   // 서버도 owner만 (12/19)
    if (o.st === '환불') { adToast('이미 환불한 주문입니다'); return; }
    if (o.dl > 0) { adToast(`이미 ${o.dl}회 다운로드한 주문이라 환불할 수 없습니다 — 파일이 이미 고객에게 넘어갔습니다`); return; }
    setView(null); open('refund', o);
  };

  const open = (kind, o) => {
    setAct({ kind, o });
    setReason(kind === 'reissue' ? '파일을 받지 못함' : '다운로드 전 단순 변심');
    setDone(null);
  };

  return (
    <>
      <AdNote page>
        <AlertCircle size={14} />
        <span>
          <b>재발급은 상태를 바꾸지 않는 도움 동작이고, 환불은 거래를 되돌리는 동작입니다.</b>{' '}
          환불은 다운로드 0회인 주문에서만 가능합니다.<br />
          <b>주문자 이름은 가려 둡니다</b> — 연락이 필요하실 때만 ‘이름 펼치기’를 누르시면 되고,
          누가 언제 펼쳤는지는 기록에 남습니다. 엑셀로 내보낼 때는 <b>항상 가린 채로</b> 나갑니다.
        </span>
      </AdNote>

      {done && (
        <div className="ad-done">
          <Check size={15} />
          <span>{done}</span>
          <button onClick={() => setDone(null)} aria-label="닫기"><X size={14} /></button>
        </div>
      )}

      <div className="ad-panel">
        <div className="ad-ph">
          <div><b>주문 {list.length}건</b>
            <span>{only && ONLY[only] ? <>{ONLY[only][0]}만 보고 있습니다 <button className="ad-link-bt" onClick={() => setOnly(null)}>전체 보기</button></>
              : q0 ? <>‘{q0}’으로 좁혀 보고 있습니다</> : <>최근 주문, 결제일 순</>}
              {' · '}결제완료 {list.filter((o) => o.st === '결제완료').length}건</span></div>
          {q0 && <button className="ad-bt" onClick={onClearQ}><X size={13} /> 조건 지우기</button>}
          <button className="ad-bt" data-on={bare ? '1' : '0'} onClick={() => {
            setBare(!bare);
            adToast(bare ? '주문자 이름을 다시 가렸습니다'
              : '주문자 이름을 펼쳤습니다 — 누가 언제 펼쳤는지 기록에 남습니다');
          }}>
            {bare ? <><EyeOff size={13} /> 다시 가리기</> : <><Eye size={13} /> 이름 펼치기</>}
          </button>
          <button className="ad-bt" onClick={(e) => adCsv(e, '주문내역')}><Download size={13} /> 엑셀 다운로드</button>
        </div>
        <table className="ad-tbl">
          <thead>
            <tr>
              <th style={{ width: 172 }}>주문번호</th><th style={{ width: 76 }}>주문자</th>
              <th>악보</th><th className="c" style={{ width: 60 }}>부수</th>
              <th className="r" style={{ width: 90 }}>결제금액</th>
              <th className="c" style={{ width: 76 }}>다운로드</th>
              <th className="c" style={{ width: 84 }}>상태</th>
              <th className="c" style={{ width: 184 }}>동작</th>
            </tr>
          </thead>
          <tbody>
            {list.map((o) => (
              <tr key={o.no} data-need={o.req && o.st === '결제완료' ? '1' : '0'} {...rowGo(() => setView(o), '주문 상세 보기')}>
                <td className="ad-code">{o.no}</td>
                <td>{who(o.who)}</td>
                <td className="ad-tt">{o.t}</td>
                <td className="c">{o.qty}부</td>
                <td className="r" style={{ fontWeight: 600 }}>{won(o.amt)}</td>
                <td className="c">{o.dl}회</td>
                <td className="c"><span className="ad-st" data-s={o.req && o.st === '결제완료' ? '환불 요청' : o.st}>{o.req && o.st === '결제완료' ? '환불 요청' : o.st}</span></td>
                <td className="c">
                  {/* 환불은 되돌릴 수 없으므로 재발급과 넉넉히 떼어 둡니다 */}
                  <div className="ad-acts ad-acts-risk">
                    <button className="ad-bt ad-bt-sm" disabled={o.st === '환불'}
                      onClick={() => open('reissue', o)}>재발급</button>
                    {/* 잠겨 있어도 눌리게 두고, 왜 잠겼는지 말해 줍니다.
                        disabled로 막아 두면 이유를 물을 곳이 없습니다 (2026.11). */}
                    <button className="ad-bt ad-bt-sm ad-bt-d" data-lock={o.dl > 0 || o.st === '환불' ? '1' : '0'}
                      onClick={() => {
                        if (o.st === '환불') { adToast('이미 환불한 주문입니다'); return; }
                        if (o.dl > 0) {
                          adToast(`이미 ${o.dl}회 다운로드한 주문이라 환불할 수 없습니다 — 파일이 이미 고객에게 넘어갔습니다`);
                          return;
                        }
                        open('refund', o);
                      }}>환불</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* 주문 상세 — 줄을 누르면 오른쪽 서랍. 재발급 · 환불도 여기서 할 수 있습니다 */}
      {view && (() => {
        const o = view;
        const day = `${o.no.slice(0, 4)}-${o.no.slice(4, 6)}-${o.no.slice(6, 8)}`;
        const unit = Math.round(o.amt / o.qty);
        return (
          <AdDrawer title={`주문 ${o.no}`} sub={`${day} · ${who(o.who)}님 · 이름은 ‘이름 펼치기’를 켰을 때만 보입니다`} onClose={() => setView(null)}
            foot={<>
              <button className="ad-bt ad-bt-d ad-del" data-lock={o.dl > 0 || o.st === '환불' || AD_ROLE !== 'owner' ? '1' : '0'} title={AD_ROLE !== 'owner' ? '환불은 전체 권한 담당자가 처리합니다' : ''} onClick={() => refundTry(o)}>환불</button>
              <span style={{ flex: 1 }} />
              <button className="ad-bt" disabled={o.st === '환불'} onClick={() => { setView(null); open('reissue', o); }}>재발급</button>
              <button className="ad-bt ad-bt-p" onClick={() => setView(null)}>닫기</button>
            </>}>
            {o.req && o.st === '결제완료' && (
              <div className="ad-reqbox">
                <b>고객 환불 요청 · {o.req.at}</b>
                <p>“{o.req.why}”</p>
                {AD_ROLE !== 'owner' ? <p className="ad-reqbox-n">환불 처리 · 거절은 <b>전체 권한 담당자</b>가 합니다 — 전체 권한 담당자에게 알려 주세요.</p> : (
                <div className="ad-reqbox-a">
                  <button className="ad-bt ad-bt-sm ad-bt-d" onClick={() => refundTry(o)}>환불 처리</button>
                  <select className="ad-in ad-in-sm" value={rejWhy} onChange={(e) => setRejWhy(e.target.value)} aria-label="거절 사유">
                    {['이미 다운로드해 사용하신 것으로 확인됨', '판매자 잘못이 아닌 단순 변심(다운로드 후)', '같은 주문으로 이미 환불됨', '기타 — 메일로 따로 안내'].map((v) => <option key={v}>{v}</option>)}
                  </select>
                  <button className="ad-bt ad-bt-sm" onClick={() => {
                    o.req = null; todoBump(); setView(null);
                    setDone(`${o.no} 환불 요청을 거절했습니다 — 고객에게 사유(“${rejWhy}”) 메일이 갑니다.`);
                  }}>요청 거절</button>
                </div>)}
              </div>
            )}
            <dl className="ad-mspec">
              <div><dt>상태</dt><dd><span className="ad-st" data-s={o.st}>{o.st}</span></dd></div>
              <div><dt>주문자</dt><dd>{who(o.who)}</dd></div>
              {AD_ROLE !== 'viewer' && <div><dt>PDF 여는 암호</dt><dd><code>{pdfPwOf(o.no)}</code> <em className="ad-hint">전화 문의 때 알려 드리세요 · 주문마다 다릅니다</em></dd></div>}
              <div><dt>결제일</dt><dd>{day}</dd></div>
              <div><dt>결제 수단</dt><dd>신용카드 (KG이니시스)</dd></div>
            </dl>
            <table className="ad-tbl" style={{ marginTop: 14 }}>
              <thead><tr><th>악보</th><th className="r" style={{ width: 70 }}>단가</th><th className="c" style={{ width: 56 }}>부수</th><th className="r" style={{ width: 84 }}>금액</th></tr></thead>
              <tbody><tr><td className="ad-tt">{o.t}</td><td className="r">{won(unit)}</td><td className="c">{o.qty}부</td><td className="r" style={{ fontWeight: 700 }}>{won(o.amt)}</td></tr></tbody>
            </table>
            <b className="ad-drw-sh">발급 · 다운로드 기록</b>
            {o.dl === 0 ? (
              <p className="ad-hint">아직 다운로드하지 않았습니다{o.st === '결제완료' ? ' — 이 상태에서는 환불할 수 있습니다' : ''}.</p>
            ) : (
              <ol className="ad-dlog">
                {Array.from({ length: o.dl }).map((_, i) => (
                  <li key={i}><b>{i + 1}회차</b><span>{day} {String(19 + i).padStart(2, '0')}:{String(12 + i * 7).padStart(2, '0')}</span>
                    <em>PDF 다운로드 · 상단 표기 “{o.no} · {o.qty}부 · {i + 1}회차”</em></li>
                ))}
              </ol>
            )}
          </AdDrawer>
        );
      })()}

      {act && (
        <div className="ad-veil" onClick={() => setAct(null)}>
          <div className="ad-modal" onClick={(e) => e.stopPropagation()}>
            <div className="ad-modal-h">
              <div>
                <b>{act.kind === 'reissue' ? '악보 재발급' : '주문 환불'}</b>
                <span>{act.o.no} · {who(act.o.who)}님 · {act.o.t}</span>
              </div>
              <button onClick={() => setAct(null)} aria-label="닫기"><X size={17} /></button>
            </div>

            <div className="ad-modal-b">
              {act.kind === 'reissue' ? (
                <>
                  <AdBox>
                    <b>이 동작은 주문 상태를 바꾸지 않습니다</b>
                    <p>
                      결제와 부수는 그대로 유지되고, 고객이 악보를 다시 받을 수 있도록 돕는 것뿐입니다.
                      새로 발급되는 악보에도 <b>같은 주문번호와 {act.o.qty}부</b>가 표기됩니다.
                    </p>
                  </AdBox>

                  <div className="ad-row">
                    <span className="ad-lb">사유<em>*</em></span>
                    <div className="ad-seg">
                      {['파일을 받지 못함', '메일이 오지 않음', '파일 손상', '기타 문의'].map((r) => (
                        <button key={r} data-on={reason === r ? '1' : '0'} onClick={() => setReason(r)}>{r}</button>
                      ))}
                    </div>
                  </div>

                  <button className="ad-check" data-on={resend ? '1' : '0'} onClick={() => setResend(!resend)}>
                    <i>{resend && <Check size={10} />}</i>
                    악보함 링크를 담은 메일을 다시 보냅니다
                  </button>

                  <p className="ad-mnote">
                    처리 후 <b>다운로드 이력</b>에 “관리자 재발급”으로 기록됩니다.
                  </p>
                </>
              ) : (
                <>
                  <AdBox data-k="warn">
                    <b>되돌릴 수 없는 동작입니다</b>
                    <p>
                      결제가 취소되고 고객의 악보함에서 이 악보가 사라집니다.
                      같은 악보가 다시 필요하시면 고객이 새로 구매하셔야 합니다.
                    </p>
                  </AdBox>

                  <dl className="ad-mspec">
                    <div><dt>환불 금액</dt><dd><b>{won(act.o.amt)}</b> 전액</dd></div>
                    <div><dt>결제 수단</dt><dd>신용카드 (KG이니시스)</dd></div>
                    <div><dt>다운로드</dt><dd>{act.o.dl}회 — 환불 가능</dd></div>
                    <div><dt>악보함 권한</dt><dd>즉시 회수</dd></div>
                  </dl>

                  <div className="ad-row">
                    <span className="ad-lb">사유<em>*</em></span>
                    <div className="ad-seg">
                      {['다운로드 전 단순 변심', '중복 결제', '잘못 구매', '판매자 사정'].map((r) => (
                        <button key={r} data-on={reason === r ? '1' : '0'} onClick={() => setReason(r)}>{r}</button>
                      ))}
                    </div>
                  </div>

                  <p className="ad-mnote">
                    카드 취소는 KG이니시스에서 함께 처리됩니다. 고객 계좌 반영까지
                    <b> 영업일 기준 3~5일</b> 걸릴 수 있습니다.
                  </p>
                </>
              )}
            </div>

            <div className="ad-modal-f">
              <button className="ad-bt" onClick={() => setAct(null)}>취소</button>
              <button className={act.kind === 'refund' ? 'ad-bt ad-bt-d' : 'ad-bt ad-bt-p'}
                onClick={() => {
                  if (act.kind === 'refund') { act.o.st = '환불'; act.o.req = null; todoBump(); }   /* 환불하면 할 일 T-03에서 빠집니다 */
                  setDone(act.kind === 'reissue'
                    ? `${act.o.who}님께 ${act.o.t} 재발급을 처리했습니다.${resend ? ' 안내 메일을 보냈습니다.' : ''}`
                    : `${act.o.no} 주문을 환불 처리했습니다. 카드 취소가 함께 요청되었습니다.`);
                  setAct(null);
                }}>
                {act.kind === 'reissue' ? '재발급 처리' : `${won(act.o.amt)} 환불 처리`}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/* ══════════ 다운로드 이력 ══════════ */
function Downloads() {
  const cfg = useAdCfg();      /* 설정 > 이상 감지 기준을 그대로 따릅니다 */
  const [f, setF] = useAdSub('downloads', '전체');   /* 할 일 T-04에서 오면 「확인 필요」 탭 */
  useTodoTick();
  /* 주문자 이름은 기본으로 가립니다. 연락이 필요할 때만 펴고, 편 사실이 기록에 남습니다 */
  const [bare, setBare] = useState(false);
  /* 판정은 기준이 바뀌면 같이 바뀝니다 — 데이터에 박아 두지 않습니다 */
  const all = DOWNLOADS.map((d) => ({ ...d, flag: dlFlag(d, cfg) }));
  /* 「확인 필요」 = 주의 + 관찰. 주의를 먼저, 같은 판정 안에서는 최근 순 그대로 (12/19 — 예전엔 탭 이름이 「주의」였는데 관찰도 함께 나와 헷갈렸음) */
  const FLAG_RANK = { high: 0, watch: 1 };
  /* 12/19: 「확인 필요」 = 주의 + 관찰 중 아직 「확인함」을 누르지 않은 것. 확인한 줄은 「전체」에만 남습니다.
     확인한 뒤 판정이 더 높아지면(관찰 → 주의) 확인이 풀려 다시 「확인 필요」로 돌아옵니다 */
  const need = (d) => d.flag && !ackOk(d, cfg);
  const rows = f === '확인 필요'
    ? all.filter(need).map((d, i) => [d, i]).sort((x, y) => (FLAG_RANK[x[0].flag] - FLAG_RANK[y[0].flag]) || (x[1] - y[1])).map(([d]) => d)
    : all;
  const flagged = all.filter((d) => d.flag).length;
  const needN = all.filter(need).length;
  const ack = (d) => {
    const n = adNow(); const p2 = (x) => String(x).padStart(2, '0');
    AD_ACK[d.no] = { by: '안진영', at: `${n.getMonth() + 1}/${n.getDate()} ${p2(n.getHours())}:${p2(n.getMinutes())}`, flag: d.flag };
    todoBump(); adToast(`${d.no} — 확인함으로 표시했습니다. 확인 필요 목록과 할 일에서 빠집니다`);
  };
  const unack = (d) => { delete AD_ACK[d.no]; todoBump(); adToast(`${d.no} — 확인을 취소했습니다`); };
  const show = (v) => (bare ? v : maskName(v));
  /* 엑셀은 항상 가린 이름으로 나갑니다 — 파일은 밖으로 돌아다니기 때문입니다 */
  const csv = () => adCsvRows(
    [['일시', '주문번호', '주문자', '악보', '다운로드', '구입 부수', '접속 정보', '기기', '판정'],
      ...rows.map((d) => [d.t, d.no, maskName(d.who), d.sc, d.cnt, d.qty, d.ip, d.dev,
        d.flag === 'high' ? '주의' : d.flag === 'watch' ? '관찰' : '정상']),
      [], ['※ 주문자 이름과 접속 주소는 가린 상태로 내보냅니다']],
    '다운로드 이력', `다운로드 이력 ${rows.length}건을 다운로드했습니다 — 이름은 가린 상태입니다`);

  return (
    <>
      <AdNote page>
        <AlertTriangle size={14} />
        <span>
          <b>구입 부수보다 다운로드가 지나치게 많거나 여러 곳에서 접속한 주문을 표시합니다.</b>{' '}
          파일이 외부로 퍼졌는지 확인하는 용도입니다. 표시가 곧 위반은 아니니 정황으로만 참고하세요.<br />
          <b>주문자 이름과 접속 주소는 가려 둡니다</b> — 연락이 필요하실 때만 ‘이름 펼치기’를 누르시면 되고,
          누가 언제 펼쳤는지는 기록에 남습니다. 엑셀로 내보낼 때는 <b>항상 가린 채로</b> 나갑니다.
        </span>
      </AdNote>

      <div className="ad-cards ad-cards-3">
        <div className="ad-card">
          <span className="ad-card-n">다운로드</span>
          <span className="ad-card-p">최근 7일 ({(() => { const b = adNow(); const a = new Date(b); a.setDate(b.getDate() - 6); return `${a.getMonth() + 1}/${a.getDate()} ~ ${b.getMonth() + 1}/${b.getDate()}`; })()})</span>
          <b>1,053회</b>
          <span className="ad-card-b">직전 7일 1,097회</span>
        </div>
        <div className="ad-card">
          <span className="ad-card-n">주의 · 관찰 표시</span>
          <span className="ad-card-p">지금 기준 — 다운로드 {cfg.watchMax}회 초과 · {cfg.watchPlaces}곳 이상</span>
          <b>{flagged}건</b>
          <span className="ad-card-b">기준은 설정 &gt; 이상 감지에서 바꿉니다</span>
        </div>
        <div className="ad-card">
          <span className="ad-card-n">주문당 평균</span>
          <span className="ad-card-p">최근 30일</span>
          <b>2.4회</b>
          <span className="ad-card-b">다운로드 횟수 ÷ 결제한 주문</span>
        </div>
      </div>

      <div className="ad-tabs">
        {['전체', '확인 필요'].map((t) => (
          <button key={t} data-on={f === t ? '1' : '0'} onClick={() => setF(t)}>
            {t} <span style={{ color: '#8C8C8C' }}>{t === '전체' ? DOWNLOADS.length : needN}</span>
          </button>
        ))}
      </div>

      <div className="ad-panel">
        <div className="ad-ph">
          <div><b>다운로드 {rows.length}건</b><span>최근 순{rows.length ? ` · ${rows[rows.length - 1].t.slice(0, 10)} ~ ${rows[0].t.slice(0, 10)}` : ''}</span></div>
          <button className="ad-bt" data-on={bare ? '1' : '0'} onClick={() => {
            setBare(!bare);
            adToast(bare ? '주문자 이름을 다시 가렸습니다'
              : '주문자 이름을 펼쳤습니다 — 누가 언제 펼쳤는지 기록에 남습니다');
          }}>
            {bare ? <><EyeOff size={13} /> 다시 가리기</> : <><Eye size={13} /> 이름 펼치기</>}
          </button>
          <button className="ad-bt" onClick={csv}><Download size={13} /> 엑셀 다운로드</button>
        </div>
        <table className="ad-tbl">
          <thead>
            <tr>
              <th style={{ width: 132 }}>일시</th><th style={{ width: 134 }}>주문번호</th>
              <th style={{ width: 70 }}>주문자</th><th>악보</th>
              <th className="c" style={{ width: 130 }}>다운로드 / 구입</th>
              <th style={{ width: 150 }}>접속 정보</th>
              <th className="c" style={{ width: 80 }}>판정</th>
              <th className="c" style={{ width: 132 }}>확인</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((d, i) => (
              <tr key={i}>
                <td className="ad-code">{d.t}</td>
                <td className="ad-code">{d.no}</td>
                <td>{show(d.who)}</td>
                <td className="ad-tt">{d.sc}</td>
                <td className="c">
                  <span className="ad-ratio" data-k={d.flag || 'ok'}>
                    {d.cnt}회 / {d.qty}부
                  </span>
                </td>
                <td>
                  <div style={{ fontSize: 11.5 }}>{d.ip}</div>
                  <div className="ad-tsub">{d.dev}</div>
                </td>
                <td className="c">
                  {d.flag === 'high' ? <span className="ad-st" data-s="주의">주의</span>
                    : d.flag === 'watch' ? <span className="ad-st" data-s="관찰">관찰</span>
                    : <span className="ad-st" data-s="정상">정상</span>}
                </td>
                <td className="c">
                  {!d.flag ? <span className="ad-tsub">—</span>
                    : ackOk(d, cfg)
                      ? <span className="ad-ack">확인함 · {AD_ACK[d.no].by} {AD_ACK[d.no].at}<button className="ad-link-bt" onClick={() => unack(d)}>취소</button></span>
                      : <button className="ad-bt ad-bt-sm" onClick={() => ack(d)}><Check size={12} /> 확인함</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <AdNote style={{ marginTop: 'var(--s3)' }}>
        <AlertCircle size={14} />
        <span>
          <b>주의</b>는 한 곡을 <b>{cfg.watchMax}회</b>보다 많이 받고 접속 지역이 <b>{cfg.watchPlaces}곳 이상</b>인 경우,
          <b> 관찰</b>은 둘 중 하나만 해당하는 경우입니다.
          기준은 <b>설정 &gt; 이상 감지</b>에서 바꾸시면 이 목록의 판정도 바로 다시 매겨집니다.
        </span>
      </AdNote>
    </>
  );
}

/* ══════════ 정산 ══════════ */
function Settle() {
  const cur = SETTLE[0];
  return (
    <>
      <AdNote page>
        <Receipt size={14} />
        <span>
          <b>결제 금액에서 KG이니시스 수수료(3.4%)와 환불액을 뺀 금액이 실제 입금액입니다.</b>{' '}
          매월 1일에 전월 정산이 확정되고, 10일에 지급됩니다.
        </span>
      </AdNote>

      <div className="ad-cards">
        <div className="ad-card">
          <span className="ad-card-n">이번 달 결제액</span>
          <span className="ad-card-p">{AD_D.month}</span>
          <b>{won(cur.gross)}</b>
          <span className="ad-card-b">주문 {cur.orders}건</span>
        </div>
        <div className="ad-card">
          <span className="ad-card-n">결제 수수료</span>
          <span className="ad-card-p">3.4% (KG이니시스)</span>
          <b style={{ color: 'var(--rd)' }}>-{won(cur.fee)}</b>
          <span className="ad-card-b">결제액 기준 자동 차감</span>
        </div>
        <div className="ad-card">
          <span className="ad-card-n">환불액</span>
          <span className="ad-card-p">{AD_D.month}</span>
          <b style={{ color: 'var(--rd)' }}>-{won(cur.refund)}</b>
          <span className="ad-card-b">1건 (다운로드 전 취소)</span>
        </div>
        <div className="ad-card" style={{ borderColor: 'var(--pt)', background: 'var(--tint)' }}>
          <span className="ad-card-n">정산 예정액</span>
          <span className="ad-card-p">{cur.pay}</span>
          <b style={{ color: 'var(--pt)' }}>{won(cur.net)}</b>
          <span className="ad-card-b">기업 296-055823-04-015</span>
        </div>
      </div>

      <div className="ad-panel">
        <div className="ad-ph"><div><b>월별 정산액</b><span>수수료 · 환불을 뺀 실입금액</span></div></div>
        <div className="ad-pb">
          <AdBars dir="v" unit="" fmt={(v) => (v / 10000).toFixed(0) + '만'}
            data={SETTLE.slice().reverse().map((x, i, a) => ({
              n: x.label.replace(/\s*\(.*\)/, ''), v: x.net,
              c: i === a.length - 1 ? 'var(--tx3)' : undefined }))}
            note="마지막 달(회색)은 아직 진행 중이라 금액이 더 오릅니다." />
        </div>
      </div>

      <div className="ad-panel">
        <div className="ad-ph">
          <div><b>월별 정산 내역</b><span>최근 4개월</span></div>
          <button className="ad-bt" onClick={(e) => adCsv(e, '월별정산')}><Download size={13} /> 엑셀 다운로드</button>
        </div>
        <table className="ad-tbl">
          <thead>
            <tr>
              <th style={{ width: 130 }}>정산 월</th>
              <th className="c" style={{ width: 76 }}>주문</th>
              <th className="r" style={{ width: 116 }}>결제액</th>
              <th className="r" style={{ width: 110 }}>수수료</th>
              <th className="r" style={{ width: 100 }}>환불</th>
              <th className="r" style={{ width: 126 }}>정산액</th>
              <th className="c" style={{ width: 92 }}>상태</th>
              <th className="c" style={{ width: 120 }}>지급일</th>
            </tr>
          </thead>
          <tbody>
            {SETTLE.map((x) => (
              <tr key={x.m}>
                <td className="ad-tt">{x.label}</td>
                <td className="c">{x.orders}건</td>
                <td className="r">{won(x.gross)}</td>
                <td className="r" style={{ color: 'var(--rd)' }}>-{won(x.fee)}</td>
                <td className="r" style={{ color: 'var(--rd)' }}>
                  {x.refund ? `-${won(x.refund)}` : '—'}
                </td>
                <td className="r" style={{ fontWeight: 700 }}>{won(x.net)}</td>
                <td className="c"><span className="ad-st" data-s={x.st}>{x.st}</span></td>
                <td className="c" style={{ fontSize: 11.5, color: 'var(--tx3)' }}>{x.pay}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <AdNote style={{ marginTop: 'var(--s3)' }}>
        <AlertCircle size={14} />
        <span>
          이 화면의 금액은 <b>디지털 악보 매출만</b> 집계한 것입니다.
          실물 악보 매출은 기존 쇼핑몰 관리자에서 따로 확인하셔야 합니다.
        </span>
      </AdNote>
    </>
  );
}

/* ══════════ 기본 설정 ══════════ */
/* ══════════ 저작권료 정산 ══════════
   지금(종이): 주문을 모아 → ERP에 손으로 입력 → 개인정보를 빼고 → 곡별로 나눠 → 권리자에게 지급.
   디지털: 발급 기록이 이미 '어느 곡이 몇 부 나갔나'라서, 가운데 네 단계가 필요 없습니다.
   여기서는 곡별 판매 부수 × 판매가 × 요율을 권리자 지분으로 나눠 보여 줍니다. */
/* 정산 점검 — 권리자 없이 팔린 곡을 그 자리에서 정리합니다 (12/23, S-17) */
function RoyRights({ code, copies, payees, onDone }) {
  const [f, setF] = useState({ r: '작곡', n: '', p: ROLE_RATE['작곡'] });
  const save = () => {
    const n = f.n.trim(); if (!n) { adToast('권리자 이름을 적어 주세요'); return; } if (!(Number(f.p) > 0 && Number(f.p) <= 100)) { adToast('요율을 확인해 주세요'); return; }
    const k = Object.keys(payees).find((x) => payKey(x) === payKey(n)) || n; RIGHTS[code] = [...(RIGHTS[code] || []), { r: f.r, n: k, p: Number(f.p) }]; regPayees([k]); onDone();
    adToast(`‘${royTitle(code)}’의 권리자로 ${k} 님을 적었습니다`);
  };
  return (
    <div className="ad-flow-fix" data-k="block">
      <div><b>「{royTitle(code)}」에 권리자가 없습니다</b><span>{code} · {copies}부 · {won(copies * royPrice(code))} 판매 — 이대로면 이 곡의 저작권료가 아무에게도 가지 않습니다</span></div>
      <div className="ad-flow-in">
        <select className="ad-in" aria-label="역할" value={f.r} onChange={(e) => setF({ ...f, r: e.target.value, p: ROLE_RATE[e.target.value] })}>{ROLES.map((r) => <option key={r}>{r}</option>)}</select>
        <input className="ad-in" aria-label="권리자 이름" list="roy-names" placeholder="권리자 이름" value={f.n} onChange={(e) => setF({ ...f, n: e.target.value })} />
        <datalist id="roy-names">{Object.keys(payees).map((n) => <option key={n} value={n} />)}</datalist>
        <label className="ad-flow-rate"><input className="ad-in" aria-label="요율" inputMode="decimal" value={f.p} onChange={(e) => setF({ ...f, p: e.target.value.replace(/[^\d.]/g, '') })} />%</label>
        <button className="ad-bt ad-bt-p" onClick={save}>권리자 저장</button>
        <button className="ad-bt" onClick={() => { ROY_FREE.add(code); onDone(); adToast(`‘${royTitle(code)}’을 저작권료 없는 곡으로 표시했습니다 — 악보 수정에서 바꿀 수 있습니다`); }}>저작권료 없는 곡</button>
      </div>
    </div>
  );
}
/* 연락처 · 주소를 그 자리에서 채웁니다 — 다른 탭에 다녀오지 않게 */
function RoyContact({ r, pp, fail, busy, onDone }) {
  const [mail, setMail] = useState(pp.mail || ''); const [birth, setBirth] = useState('');
  const needB = !pp.birth && !pp.biz;
  const save = () => {
    const m = mail.trim(); if (!mailOk(m)) { adToast('이메일 주소 형식을 확인해 주세요'); return; } if (needB && !/^\d{6}$/.test(birth)) { adToast('생년월일은 숫자 6자리로 적어 주세요 (예: 800101)'); return; }
    if (m !== pp.mail) payLog(r.n, `이메일 ${pp.mail || '(없음)'} → ${m}`); if (needB) payLog(r.n, '암호(생년월일) 등록'); Object.assign(ROY_PAYEES[r.n], { mail: m, birth: pp.birth || needB }); onDone(); if (!fail) adToast(`${r.n} 님 연락처를 저장했습니다`);
  };
  return (
    <div className="ad-flow-fix" data-k={fail ? 'fail' : 'warn'}>
      <div><b>{r.n} <i>{won(r.pay)}</i></b><span>{fail || (!pp.mail && needB ? '이메일과 생년월일이 없습니다' : !pp.mail ? '이메일이 없습니다' : '생년월일이 없어 명세서에 암호를 걸 수 없습니다')}</span></div>
      <div className="ad-flow-in">
        {(fail || !pp.mail) && <input className="ad-in" type="email" inputMode="email" aria-label={`${r.n} 이메일`} placeholder="이메일" value={mail} onChange={(e) => setMail(e.target.value)} />}
        {needB && <input className="ad-in ad-flow-b6" type="password" autoComplete="off" inputMode="numeric" maxLength={6} aria-label={`${r.n} 생년월일 6자리`} placeholder="생년월일 6자리" value={birth} onChange={(e) => setBirth(e.target.value.replace(/\D/g, ''))} />}
        <button className="ad-bt ad-bt-p" disabled={busy} onClick={save}>{fail ? '고치고 다시 보내기' : '저장'}</button>
      </div>
    </div>
  );
}
function Royalty() {
  /* 2026.12 — 한 화면에 다 있던 것을 탭 세 개로 나눴습니다: 이번 달 정산 · 받는 사람 · 발송 기록 */
  const [tab, setTab] = useAdSub('royalty', 'month');
  const [month, setMonth] = useState(ROY_MONTHS[0]);
  const [open, setOpen] = useState(null);
  /* 표 머리를 누르면 그 칸으로 정렬합니다. 한 번 더 누르면 반대 방향 */
  const [sort, setSort] = useState({ k: 'pay', up: false });
  const monthSentRef = useRef({});
  /* 권리자에게 줄 명세에 구매자 정보를 어디까지 넣을지 (2026.11 — 법적 판단이 필요한 부분) */
  const [buyerLv, setBuyerLv] = useState('none');   /* none · full — 교회명 단계는 없앴습니다 */
  /* 권리자에게 나갈 구매자 명단 — 화면 · 엑셀 · 명세서가 모두 이 목록을 씁니다 */
  const buyerList = Object.keys(ROY_BUYERS).flatMap((code) =>
    ROY_BUYERS[code].map((bb) => ({ ...bb, code })));
  const buyerCount = buyerList.length;
  const buyerOk = buyerList.filter((b) => b.share).length;
  /* 화면은 중앙아트 직원만 보는 곳이라 그대로 보여 주고,
     밖으로 나가는 파일(엑셀 · 지급 명세서)은 항상 가려서 내보냅니다 (2026.11 대표님 지시).
     명세서의 목적은 '연락'이 아니라 '검증'입니다 — 내 곡이 정말 몇 부 팔렸는지.
     그 목적에는 주문번호 · 날짜 · 부수면 충분하고, 가린 이름은 구매자를 구분하는 데만 씁니다.
     가려도 여전히 개인정보이므로 선택 동의는 그대로 받습니다. */
  const rName = (v) => v;
  const rMail = (v) => v;
  const [song, setSong] = useState(null);           /* 구매 내역을 펼친 곡 */
  /* 받는 사람(권리자 연락처) — 바꾸면 누가 언제 무엇을 무엇으로 바꿨는지 남깁니다 */
  const payees = usePayees();
  /* 권리자 추가 · 수정 창 — { mode:'new'|'edit', n0, n, mail, birth(새로 넣을 때만), memo, st, into(합칠 대상) } */
  const [pe, setPe] = useState(null);
  const [needOnly, setNeedOnly] = useState(() => { const v = AD_FILTER.royalty === 'need'; AD_FILTER.royalty = null; return v; });   /* 할 일 T-05에서 오면 연락처 필요한 사람만 */
  /* 발송 · 확정 · 지급 상태는 ROY_STATE에 — 다른 메뉴에 다녀와도 그대로 (12/23. 전: 이 화면을 벗어나면 사라졌음) */
  const S = royOf(month); const conf = S.conf;
  const [sendOpen, setSendOpen] = useState(null);   /* null · 'all' · 이름 하나 */
  const [sendPick, setSendPick] = useState({});
  const [sending, setSending] = useState(false);
  const [view, setView] = useState(null);           /* 사람이 눌러 본 단계. null이면 지금 할 단계 */
  const [ask, setAsk] = useState(false);            /* 확정 전 한 번 더 묻기 */
  const [flt, setFlt] = useState('all');
  const [files, setFiles] = useState(false);
  const [adj, setAdj] = useState(null);             /* 금액 조정 창 { n, sign, amt, why } */
  const [tpl, setTpl] = useState(null);             /* 메일 문구 창 */
  const [payDay, setPayDay] = useState(() => { const d = adNow(); return `${d.getFullYear()}-${AD_P2(d.getMonth() + 1)}-${AD_P2(d.getDate())}`; });
  const stamp = () => { const d = adNow(); return `${d.getMonth() + 1}.${d.getDate()} ${AD_P2(d.getHours())}:${AD_P2(d.getMinutes())}`; };
  const refresh = () => { payBump(); todoBump(); };
  const hit = (k) => setSort((q) => (q.k === k ? { k, up: !q.up } : { k, up: k === 'n' }));
  const sales = ROY_SALES[month] || {};
  const priceOf = royPrice; const titleOf = royTitle;
  const calc = royCalc(month); const { totalCopies, totalPay, noRights = [] } = calc;
  const people = Object.fromEntries(calc.rows.map((r) => [r.n, r]));
  const SORTV = {
    n: (x) => x.n, role: (x) => [...x.roles].join(' · '),
    songs: (x) => x.songs.length, copies: (x) => x.copies, pay: (x) => x.pay, paid: (x) => S.paid[x.n] || '',
    mail: (x) => (monthSentRef.current[x.n] ? (monthSentRef.current[x.n].st === 'ok' ? 2 : 1) : 0),
  };
  const rows = Object.values(people).sort((a, b) => {
    const va = SORTV[sort.k](a); const vb = SORTV[sort.k](b);
    const d = typeof va === 'string' ? va.localeCompare(vb, 'ko') : va - vb;
    return sort.up ? d : -d;
  });
  /* 그래프는 지급액 상위 8명만 — 더 넣으면 이름이 안 보입니다 */
  const chart = Object.values(people).sort((a, b) => b.pay - a.pay).slice(0, 8)
    .map((x) => ({ n: x.n, v: x.pay }));
  const mLabel = `${month.slice(0, 4)}년 ${Number(month.slice(5))}월`;
  const issued = `${adNow().getFullYear()}-${String(adNow().getMonth() + 1).padStart(2, '0')}-${String(adNow().getDate()).padStart(2, '0')}`;
  const rateLine = ROLES.map((r) => `${r} ${ROLE_RATE[r]}%`).join(' · ');

  /* ── 엑셀 ── 화면에 접혀 있는 곡별 내역과 구매 내역까지 전부 넣습니다 */
  const csv = () => {
    const out = [];
    out.push([`${BIZ.company} 저작권료 정산`]);
    out.push(['정산 월', mLabel], ['작성일', issued], ['역할별 기본 요율', rateLine], []);
    out.push(['[1] 권리자별 지급액']);
    out.push(['권리자', '역할', '곡 수', '판매 부수', '조정(원)', '계산액(원)', '이월 차감(원)', '지급액(원)', '다음 달로 이월(원)', '명세서 번호', '지급한 날']);
    rows.forEach((r) => out.push([r.n, [...r.roles].join(' · '), r.songs.length, r.copies, r.adj.reduce((t, x) => t + x.amt, 0), r.gross, r.carryIn, r.pay, r.carryOut, conf ? royNo(month, r.n) : '(확정 전)', S.paid[r.n] || '']));
    out.push(['합계', '', '', totalCopies, '', '', '', totalPay, '', '', ''], []);

    out.push(['[2] 곡별 내역']);
    out.push(['권리자', '역할', '상품 코드', '곡명', '요율(%)', '부수', '단가(원)', '판매액(원)', '지급액(원)']);
    rows.forEach((r) => r.songs.slice().sort((a, b) => b.pay - a.pay).forEach((x) => out.push(
      [r.n, x.role, x.code, x.t, x.rate, x.copies, priceOf(x.code), x.copies * priceOf(x.code), x.pay])));
    out.push([]);

    if (buyerLv !== 'none') {
      const head = ['상품 코드', '곡명', '주문번호', '구매일', '구매자', '이메일', '부수'];
      out.push([`[3] 구매자 명단 — 이름 · 이메일을 가려서 (동의한 건만)`], head);
      let hid = 0;
      Object.keys(ROY_BUYERS).forEach((code) => ROY_BUYERS[code].forEach((bb) => {
        const row = [code, titleOf(code), bb.no, `${month.slice(0, 4)}-${bb.at}`];
        /* 밖으로 나가는 파일은 가려서 내보냅니다 */
        if (bb.share) row.push(maskName(bb.who), maskMail(bb.mail));
        else { row.push('(제공 미동의)', ''); hid += 1; }
        row.push(bb.qty);
        out.push(row);
      }));
      out.push([]);
      out.push([`※ 모두 ${buyerCount}건 가운데 ${buyerCount - hid}건의 이름 · 이메일이 들어 있습니다`]);
      if (hid) out.push([`※ ${hid}건은 구매자가 제공에 동의하지 않아 이름 · 이메일이 비어 있습니다`]);
      out.push(['※ 이름과 이메일은 가려서 나갑니다 (김*윤 · dy.***@메일) — 구매자를 구분하시는 용도입니다']);
      out.push(['※ 구매자에게 연락이 필요하시면 중앙아트로 요청해 주세요 — 직접 연락하실 수는 없습니다']);
      out.push(['※ 가렸더라도 개인정보입니다 — 해당 권리자 외에 전달하지 마세요']);
    } else {
      out.push(['※ 구매자 정보는 들어 있지 않습니다']);
    }
    out.push([`※ 금액은 원 단위이며, 환불된 건은 빼고 집계했습니다`],
      [`※ 문의 ${BIZ.company} ${BIZ.tel} / ${BIZ.mail}`]);
    adCsvRows(out, `중앙아트_저작권료정산_${month.slice(0, 4)}년${String(Number(month.slice(5))).padStart(2, '0')}월`,
      buyerLv === 'full'
        ? `${mLabel} 정산표를 다운로드했습니다 — 개인정보가 들어 있으니 전달에 주의하세요`
        : `${mLabel} 정산표를 다운로드했습니다 (권리자 ${rows.length}명 · 곡별 내역 포함)`);
  };

  /* ── 지급 명세서 ── 사람마다 한 장씩, 열어서 그대로 인쇄하거나 PDF로 저장합니다 */
  const stmtHtml = (list) => {
    const esc = (v) => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const page = (r) => {
      const ss = r.songs.slice().sort((a, b) => b.pay - a.pay);
      const buyers = buyerLv === 'none' ? '' : `
      <h3>구매자 명단</h3>
      <table><thead><tr><th>곡명</th><th>주문번호</th><th>구매일</th><th>구매자</th><th>이메일</th><th class="r">부수</th></tr></thead><tbody>
      ${ss.filter((x) => ROY_BUYERS[x.code]).flatMap((x) => ROY_BUYERS[x.code].map((bb) => `
        <tr><td>${esc(x.t)}</td><td class="m">${esc(bb.no)}</td><td>${month.slice(0, 4)}-${esc(bb.at)}</td>
        <td>${bb.share ? esc(maskName(bb.who)) : '<em>제공 미동의</em>'}</td>
        <td class="m">${bb.share ? esc(maskMail(bb.mail)) : ''}</td>
        <td class="r">${bb.qty}부</td></tr>`)).join('') || `<tr><td colspan="6" class="e">해당 곡의 구매 내역이 없습니다</td></tr>`}
      </tbody></table>
      <p class="n">구매자가 <b>이름 · 이메일 제공에 동의한 건만</b> 적혀 있고, <b>이름과 이메일은 가려서</b> 나갑니다(김*윤 · dy.***@메일).
        구매자를 구분하시는 용도이며, <b>연락이 필요하시면 중앙아트로 요청</b>해 주세요.
        가렸더라도 개인정보이니 본인 외에 전달하지 마세요.</p>`;
      return `<section class="pg">
  <header><div><b>${esc(BIZ.company)}</b><span>${esc(BIZ.addr)} · ${esc(BIZ.tel)} · 사업자등록번호 ${esc(BIZ.bizNo)}</span></div>
    <span class="k">ROYALTY STATEMENT</span></header>
  <h1>저작권료 지급 명세서</h1>
  <table class="hd"><tbody>
    <tr><th>권리자</th><td><b>${esc(r.n)}</b> 귀하</td><th>정산 월</th><td>${esc(mLabel)}</td></tr>
    <tr><th>역할</th><td>${esc([...r.roles].join(' · '))}</td><th>${conf ? '발행일' : '상태'}</th><td>${conf ? esc(issued) : '확정 전 미리보기'}</td></tr>${conf ? `
    <tr><th>명세서 번호</th><td colspan="3">${esc(royNo(month, r.n))}</td></tr>` : ''}
  </tbody></table>
  <h3>곡별 내역</h3>
  <table><thead><tr><th>상품 코드</th><th>곡명</th><th>역할</th><th class="r">요율</th>
    <th class="r">부수</th><th class="r">판매액</th><th class="r">지급액</th></tr></thead>
  <tbody>${ss.map((x) => `<tr><td class="m">${esc(x.code)}</td><td>${esc(x.t)}</td><td>${esc(x.role)}</td>
    <td class="r">${x.rate}%</td><td class="r">${x.copies}부</td>
    <td class="r">${won(x.copies * priceOf(x.code))}</td><td class="r">${won(x.pay)}</td></tr>`).join('')}
  </tbody>
  <tfoot>${r.adj.map((x) => `<tr><td colspan="6">조정 — ${esc(x.why)}</td><td class="r">${won(x.amt)}</td></tr>`).join('')}${r.carryIn < 0 ? `<tr><td colspan="4">이번 달 계산액</td><td class="r">${r.copies}부</td><td></td><td class="r">${won(r.gross)}</td></tr><tr><td colspan="6">${Number(r.carryFrom.slice(0, 4))}년 ${Number(r.carryFrom.slice(5))}월에 남은 금액 차감</td><td class="r">${won(r.carryIn)}</td></tr><tr><td colspan="6">지급액</td><td class="r"><b>${won(r.pay)}</b></td></tr>` : `<tr><td colspan="4">합계</td><td class="r">${r.copies}부</td><td></td><td class="r"><b>${won(r.pay)}</b></td></tr>`}</tfoot></table>
  ${buyers}
  <p class="note">· 지급액은 <b>곡별 판매액 × 역할 요율</b>로 계산했습니다. 같은 역할에 여러 분이면 그 역할 몫을 나눕니다.<br>
   · 환불된 주문은 빼고 집계했습니다. 월 경계에 걸친 환불은 환불이 일어난 달에 차감합니다.<br>
   · <b>세금은 지급 시 관련 법령에 따라 원천징수</b>될 수 있습니다.<br>
   · 내역에 이견이 있으시면 ${esc(BIZ.tel)} 또는 ${esc(BIZ.mail)}로 알려 주세요.</p>
  <footer>${esc(BIZ.company)} · ${esc(mLabel)} 저작권료 지급 명세서 · ${esc(r.n)}</footer>
</section>`;
    };
    const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8">
<title>${esc(mLabel)} 저작권료 지급 명세서 — ${esc(BIZ.company)}</title>
<style>
*{box-sizing:border-box}
body{margin:0;background:#EDEEF0;font-family:'Pretendard Variable',Pretendard,'Malgun Gothic',-apple-system,sans-serif;
 font-size:13px;color:#2B2F36;line-height:1.7;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.pg{background:#fff;max-width:800px;margin:20px auto;padding:44px 46px;box-shadow:0 0 18px rgba(0,0,0,.08)}
header{display:flex;justify-content:space-between;align-items:flex-start;gap:20px;
 padding-bottom:16px;border-bottom:2px solid #101014;margin-bottom:28px}
header b{display:block;font-size:15px;color:#101014}
header span{font-size:11px;color:#8C8C8C}
header .k{font-size:10px;letter-spacing:2px;color:#8C8C8C;white-space:nowrap}
h1{font-size:22px;letter-spacing:-.8px;margin:0 0 20px;color:#101014}
h3{font-size:13px;margin:26px 0 8px;color:#101014}
table{width:100%;border-collapse:collapse;margin:0}
th,td{padding:8px 10px;border-bottom:1px solid #EFEFEF;text-align:left;font-size:12px;vertical-align:top}
thead th{background:#FAFAFA;color:#545454;font-weight:600;border-bottom:1px solid #E0E0E0}
tfoot td{border-top:1px solid #101014;border-bottom:0;font-weight:600;background:#FAFAFA}
.hd th{width:72px;background:#FAFAFA;color:#8C8C8C;font-weight:500}
.hd td{width:auto}
.r{text-align:right;font-variant-numeric:tabular-nums}
.m{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;color:#545454}
.e{color:#8C8C8C;text-align:center}
.note{margin:26px 0 0;padding-top:14px;border-top:1px solid #EFEFEF;font-size:11px;color:#545454;line-height:1.95}
footer{margin-top:26px;padding-top:12px;border-top:1px solid #EFEFEF;font-size:10px;color:#8C8C8C;text-align:center}
.bar{position:sticky;top:0;background:#101014;color:#fff;padding:12px 20px;font-size:12px;
 display:flex;justify-content:space-between;align-items:center;gap:14px;z-index:9}
.bar button{background:#fff;border:0;border-radius:999px;padding:7px 16px;font:inherit;font-size:12px;font-weight:600;cursor:pointer}
@media print{.bar{display:none}body{background:#fff}
 .pg{box-shadow:none;margin:0;max-width:none;padding:0;page-break-after:always}
 .pg:last-child{page-break-after:auto}}
@page{size:A4;margin:16mm}
</style></head><body>
<div class="bar"><span>${esc(mLabel)} 저작권료 지급 명세서 · ${list.length === 1 ? esc(list[0].n) + ' 님' : list.length + '명 — 인쇄하면 <b>한 분당 한 장</b>으로 나옵니다'}</span>
<button onclick="window.print()">인쇄 · PDF로 저장</button></div>
${list.map(page).join('\n')}
</body></html>`;
    return html;
  };
  /* 12/20 — HTML 대신 PDF 파일. 여러 사람을 한 파일로 묶은 것은 회사 보관용이라 암호 없이.
     기록: 전에는 .html로 저장해 열어서 인쇄 · PDF로 저장 */
  const [pdfBusy, setPdfBusy] = useState('');
  const statement = () => {
    setPdfBusy('all');
    stmtPdfBytes(stmtHtml(rows), null)
      .then((b) => blobSave(new Blob([b], { type: 'application/pdf' }), `중앙아트_지급명세서_${month.slice(0, 4)}년${String(Number(month.slice(5))).padStart(2, '0')}월.pdf`,
        `${mLabel} 지급 명세서 ${rows.length}장을 PDF로 만들었습니다(회사 보관용 · 암호 없음)`), (e) => adToast(e.message))
      .finally(() => setPdfBusy(''));
  };

  /* ── 사람별 파일 ── 메일에 한 사람씩 붙이려면 파일도 사람마다 따로여야 합니다 */
  const ym = `${month.slice(0, 4)}년${String(Number(month.slice(5))).padStart(2, '0')}월`;
  const fnStmt = (n) => `지급명세서_${ym}_${n}`;
  const fnXls = (n) => `정산내역_${ym}_${n}`;
  const personCsv = (r) => {
    const out = [[`${BIZ.company} 저작권료 정산 — ${r.n} 님`], ['정산 월', mLabel], ['작성일', issued], [],
      ['상품 코드', '곡명', '역할', '요율(%)', '부수', '단가(원)', '판매액(원)', '지급액(원)']];
    r.songs.slice().sort((a, b) => b.pay - a.pay).forEach((x) => out.push(
      [x.code, x.t, x.role, x.rate, x.copies, priceOf(x.code), x.copies * priceOf(x.code), x.pay]));
    r.adj.forEach((x) => out.push(['', `조정 — ${x.why}`, '', '', '', '', '', x.amt]));
    if (r.carryIn < 0) out.push(['', `이월 차감(${r.carryFrom}부터)`, '', '', '', '', '', r.carryIn]);
    out.push(['지급액', '', '', '', r.copies, '', '', r.pay], [],
      ['※ 금액은 원 단위이며, 환불된 건은 빼고 집계했습니다'], [`※ 문의 ${BIZ.company} ${BIZ.tel} / ${BIZ.mail}`]);
    return out;
  };
  const onePerson = (r, kind) => {
    if (kind === 'xls') { adCsvRows(personCsv(r), fnXls(r.n), `${r.n} 님 정산 내역을 다운로드했습니다`); return; }
    const pw = (payees[r.n] || {}).biz ? null : AD_DEMO_BIRTH;   /* 법인 · 단체는 암호 없이 (12/19) */
    setPdfBusy(r.n);
    stmtPdfBytes(stmtHtml([r]), pw)
      .then((b) => blobSave(new Blob([b], { type: 'application/pdf' }), `${fnStmt(r.n)}.pdf`,
        pw ? `${r.n} 님 명세서 PDF를 만들었습니다 — 여는 암호는 생년월일 6자리(시연: ${pw})` : `${r.n} 님 명세서 PDF를 만들었습니다(법인 · 암호 없음)`), (e) => adToast(e.message))
      .finally(() => setPdfBusy(''));
  };
  const zipAll = async () => {
    setPdfBusy('zip');
    try {
      const files = [];
      for (const r of rows) {
        const pw = (payees[r.n] || {}).biz ? null : AD_DEMO_BIRTH;
        files.push({ name: `${fnStmt(r.n)}.pdf`, bytes: await stmtPdfBytes(stmtHtml([r]), pw) });   /* 12/20 — .html → .pdf */
        files.push({ name: `${fnXls(r.n)}.csv`, text: csvText(personCsv(r)) });
      }
      blobSave(zipBlob(files), `중앙아트_저작권료_${ym}_사람별.zip`,
        `${rows.length}명의 명세서 PDF · 정산 내역 ${files.length}개를 ZIP 하나로 묶었습니다`);
    } catch (e) { adToast(e.message); }
    setPdfBusy('');
  };
  /* ── 메일 ── 보내기 전에 받는 사람 · 주소 · 첨부를 한 번에 보여 주고, 보낸 뒤에는 기록을 남깁니다 */
  const monthSent = S.send;
  monthSentRef.current = monthSent;
  const why = (n) => {
    const pp = payees[n] || {};
    if (pp.st === 'stop') return '보내기 중지';
    if (!pp.mail) return '이메일 없음';
    if (!pp.birth && !pp.biz) return '생년월일 없음 — 암호를 걸 수 없음';
    const r = rows.find((x) => x.n === n); if (r && r.pay <= 0) return '이번 달 지급액 0원 이하 — 보내지 않음';   // 서버도 건너뜀 (12/19)
    return '';
  };
  const openSend = (who) => {
    if (!conf) { setView('confirm'); adToast(`${mLabel}을 먼저 확정해 주세요 — 확정하면 명세서가 발행됩니다`); return; }
    const pick = {};
    rows.forEach((r) => { pick[r.n] = !why(r.n) && (who === 'all' ? !(monthSent[r.n] && monthSent[r.n].st === 'ok') : r.n === who); });
    setSendPick(pick); setSendOpen(who);
  };
  const picked = rows.filter((r) => sendPick[r.n] && !why(r.n));
  const sendTo = (list, done) => {
    setSending(true);
    setTimeout(() => {
      let bad = 0;
      list.forEach((r) => {
        const to = payees[r.n].mail; const ok = mailOk(to) && !/\.con$/i.test(to); if (!ok) bad += 1;
        S.send[r.n] = { st: ok ? 'ok' : 'fail', at: stamp(), to, why: ok ? '' : '받는 메일 서버를 찾을 수 없음 — 주소를 확인하세요', files: [`${fnStmt(r.n)}.pdf`] };
      });
      setSending(false); refresh(); if (done) done();
      adToast(bad ? `${list.length - bad}명에게 보냈습니다 · ${bad}명은 실패했습니다` : `${list.length}명에게 ${mLabel} 명세서를 보냈습니다`);
    }, 900);
  };
  const doSend = () => sendTo(picked, () => { setSendOpen(null); setView('mail'); });   /* 실패 · 연락처 없는 분이 남았는지 보이게 메일 단계에 머뭅니다 */
  const mailOf = (r) => statementMail(ROY_TPL, { name: r.n, month, pay: r.pay, no: royNo(month, r.n), gross: r.gross, carryIn: r.carryIn, carryFrom: r.carryFrom, locked: !(payees[r.n] || {}).biz });
  /* ── 한 달의 순서 — 점검 → 확정 · 발행 → 메일 → 지급 표시 (12/23) ── */
  const due = rows.filter((r) => r.pay > 0);
  const lack = due.filter((r) => payeeState(payees[r.n] || {}) === '연락처 필요' && !(monthSent[r.n] && monthSent[r.n].st === 'ok'));
  const failed = due.filter((r) => monthSent[r.n] && monthSent[r.n].st === 'fail');
  const ready = due.filter((r) => !why(r.n) && !monthSent[r.n]);
  const sentN = due.filter((r) => monthSent[r.n] && monthSent[r.n].st === 'ok').length;
  const unpaid = due.filter((r) => !S.paid[r.n]);
  const cur = !conf ? (noRights.length ? 'check' : 'confirm') : (ready.length || failed.length) ? 'mail' : unpaid.length ? 'pay' : 'done';
  const step = view || cur;
  const doConfirm = () => {
    royConfirm(month, stamp()); setAsk(false); setView(null); refresh();
    adToast(`${mLabel}을 확정하고 명세서 ${rows.length}장을 발행했습니다`);
  };
  const markPaid = (list) => { list.forEach((r) => { S.paid[r.n] = payDay; }); setView(null); refresh(); adToast(`${list.length}명을 ${payDay}에 지급한 것으로 표시했습니다`); };
  const saveAdj = () => {
    const amt = Number(adj.amt) * (adj.sign === '-' ? -1 : 1); const txt = adj.why.trim();
    if (!amt) { adToast('금액을 적어 주세요'); return; } if (txt.length < 2) { adToast('사유를 적어 주세요 — 명세서에 그대로 찍힙니다'); return; }
    const to = adj.to; royOf(to).adj.push({ n: adj.n, amt, why: txt, by: '김담당', at: stamp() }); payLog(adj.n, `${to} 조정 ${amt > 0 ? '+' : ''}${won(amt)} — ${txt}`); setAdj(null); refresh();
    adToast(`${adj.n} 님 ${Number(to.slice(5))}월 정산에 ${amt > 0 ? '+' : ''}${won(amt)}을 넣었습니다`);
  };
  const openAdj = (n) => setAdj({ n, sign: '+', amt: '', why: '', to: [...ROY_MONTHS].reverse().find((m) => !royOf(m).conf) || ROY_CUR });
  const openPe = (n, focus) => {
    if (!n) { setPe({ mode: 'new', n0: '', n: '', mail: '', birth: '', memo: '', st: 'ok', into: '', biz: false }); return; }
    const pp = payees[n]; setPe({ mode: 'edit', n0: n, n, mail: pp.mail, birth: '', memo: pp.memo || '', st: pp.st || 'ok', into: '', focus, biz: !!pp.biz });
  };
  const savePe = () => {
    const n = pe.n.trim(); const mail = pe.mail.trim();
    if (!n) { adToast('이름을 적어 주세요'); return; }
    if (mail && !mailOk(mail)) { adToast('이메일 주소 형식을 확인해 주세요'); return; }
    if (pe.birth && !/^\d{6}$/.test(pe.birth)) { adToast('생년월일은 숫자 6자리로 적어 주세요 (예: 800101)'); return; }
    if (pe.mode === 'new') {
      if (Object.keys(payees).map(payKey).includes(payKey(n))) { adToast(`‘${n}’ 님은 이미 있습니다 — 목록에서 수정해 주세요`); return; }
      payAdd(n, { mail, birth: !!pe.birth, biz: !!pe.biz, memo: pe.memo.trim(), src: '직접 추가' });
      payLog(n, '직접 추가'); payBump(); setPe(null);
      adToast(`${n} 님을 추가했습니다${mail && (pe.birth || pe.biz) ? '' : ' — 연락처를 채우면 메일로 보낼 수 있습니다'}`); return;
    }
    if (n !== pe.n0) {   /* 이름 고치기 — 맡은 곡도 함께. 이미 발행한 명세서는 그때 이름 그대로 */
      if (Object.keys(payees).some((k) => k !== pe.n0 && payKey(k) === payKey(n))) { adToast(`‘${n}’ 님이 이미 있습니다 — 같은 분이면 합치기를 써 주세요`); return; }
      ROY_PAYEES[n] = ROY_PAYEES[pe.n0]; delete ROY_PAYEES[pe.n0]; Object.values(RIGHTS).forEach((l) => l.forEach((r) => { if (r.n === pe.n0) r.n = n; }));
      Object.values(ROY_STATE).forEach((x) => { ['send', 'paid', 'ver'].forEach((k) => { if (x[k][pe.n0] != null) { x[k][n] = x[k][pe.n0]; delete x[k][pe.n0]; } }); x.adj.forEach((q) => { if (q.n === pe.n0) q.n = n; }); if (x.snap) x.snap.rows.forEach((r) => { if (r.n === pe.n0) r.n = n; }); });
      Object.values(ROY_CARRY).forEach((x) => { if (x[pe.n0]) { x[n] = x[pe.n0]; delete x[pe.n0]; } }); payLog(n, `이름 ${pe.n0} → ${n}`); pe.n0 = n; if (mail === ROY_PAYEES[n].mail && !pe.birth) { payBump(); setPe(null); adToast(`이름을 ${n}(으)로 고쳤습니다`); return; }
    }
    const pp = ROY_PAYEES[pe.n0]; const ch = [];
    if (mail !== pp.mail) ch.push(`이메일 ${pp.mail || '(없음)'} → ${mail || '(지움)'}`);
    if (pe.birth) ch.push(pp.birth ? '암호(생년월일) 바꿈' : '암호(생년월일) 등록');
    if ((pe.memo || '') !== (pp.memo || '')) ch.push('메모 수정');
    if (!!pe.biz !== !!pp.biz) ch.push(pe.biz ? '법인 · 단체로 바꿈(명세서 암호 없음)' : '개인으로 바꿈');
    if (pe.st !== pp.st) ch.push(pe.st === 'stop' ? '보내기 중지' : '보내기 다시 켬');
    if (!ch.length) { setPe(null); return; }
    Object.assign(pp, { mail, memo: pe.memo.trim(), st: pe.st, birth: pp.birth || !!pe.birth, biz: !!pe.biz });
    ch.forEach((c) => payLog(pe.n0, c)); payBump(); setPe(null);
    adToast(`${pe.n0} 님 정보를 저장했습니다 — 변경 기록에 남았습니다`);
  };
  /* 같은 사람 합치기 — 맡은 곡과 연락처를 한쪽으로 모읍니다. 이미 지급한 달의 기록은 이름만 바뀌고 금액은 그대로입니다 */
  const mergePe = () => {
    const from = pe.n0; const to = pe.into; if (!to) return;
    const songs = payeeSongs(from);
    Object.keys(RIGHTS).forEach((c) => RIGHTS[c].forEach((r) => { if (r.n === from) r.n = to; }));
    const a = ROY_PAYEES[from]; const b = ROY_PAYEES[to];
    if (!b.mail && a.mail) b.mail = a.mail; if (!b.birth && a.birth) b.birth = true;
    delete ROY_PAYEES[from];
    payLog(to, `‘${from}’과 합침 — 곡 ${songs.length}개를 옮김`); payBump(); setPe(null);
    adToast(`‘${from}’을(를) ‘${to}’ 님으로 합쳤습니다 — 곡 ${songs.length}개가 옮겨 갔습니다`);
  };
  const delPe = () => {
    const n = pe.n0; const gone = ROY_PAYEES[n]; delete ROY_PAYEES[n]; payLog(n, '지움'); payBump(); setPe(null);
    adToast(`${n} 님을 지웠습니다`, { label: '되돌리기', run: () => { ROY_PAYEES[n] = gone; payLog(n, '되돌림'); payBump(); adToast('되돌렸습니다'); } });
  };
  const paidEver = (n) => payeeSongs(n).length > 0 || Object.values(ROY_STATE).some((x) => x.snap && x.snap.rows.some((r) => r.n === n));
  /* 지금까지 발행한 명세서 — 문의가 왔을 때 어느 달 것이 언제 나갔는지 봅니다 (서버 GET /payees/{id}/statements) */
  const issuedOf = (n) => Object.keys(ROY_STATE).sort().reverse().filter((m) => ROY_STATE[m].snap && ROY_STATE[m].snap.rows.some((r) => r.n === n))
    .map((m) => ({ m, no: royNo(m, n), pay: ROY_STATE[m].snap.rows.find((r) => r.n === n).pay, sent: (ROY_STATE[m].send[n] || {}), paid: ROY_STATE[m].paid[n] }));
  /* 엑셀(CSV)로 한 번에 — 이름 · 이메일 · 생년월일(6자리) · 메모. 있는 이름은 비어 있는 칸만 채우고, 없는 이름은 새로 넣습니다 */
  const bulkRows = (text) => {
    const lines = String(text).replace(/^﻿/, '').split(/\r?\n/).map((l) => l.split(',').map((c) => c.replace(/^"|"$/g, '').trim()));
    let add = 0; let upd = 0; const bad = [];
    lines.forEach((c, i) => {
      if (!c[0] || /^이름/.test(c[0])) return;
      const [n, mail = '', birth = '', memo = ''] = c;
      if ((mail && !mailOk(mail)) || (birth && !/^\d{6}$/.test(birth))) { bad.push(i + 1); return; }
      const hit = Object.keys(ROY_PAYEES).find((k) => payKey(k) === payKey(n));
      if (hit) {
        const pp = ROY_PAYEES[hit]; let ch = false;
        if (mail && mail !== pp.mail) { payLog(hit, `엑셀로 이메일 ${pp.mail || '(없음)'} → ${mail}`); pp.mail = mail; ch = true; }
        if (birth && !pp.birth) { pp.birth = true; payLog(hit, '엑셀로 암호(생년월일) 등록'); ch = true; }
        if (memo && !pp.memo) { pp.memo = memo; ch = true; }
        if (ch) upd += 1;
      } else {
        payAdd(n, { mail, birth: !!birth, memo, src: '엑셀' }); payLog(n, '엑셀로 추가'); add += 1;
      }
    });
    payBump();
    adToast(`새로 ${add}명 · 고침 ${upd}명${bad.length ? ` · ${bad.length}줄은 형식이 맞지 않아 건너뜀(${bad.join(', ')}번째 줄)` : ''}`);
  };
  const bulkPick = () => pickLocalFile('.csv,text/csv', (f) => f.text().then(bulkRows).catch(() => adToast('파일을 읽지 못했습니다 — CSV(UTF-8)로 저장해 다시 올려 주세요')));
  const bulkSample = () => bulkRows('이름,이메일,생년월일,메모\n안현순,hs.ahn@example.com,,\n조성은,,790412,\n김하람,haram.kim@example.com,850923,53집 편곡 계약\n이도윤,doyun@example,,');
  const bulkForm = () => csvSave([['이름', '이메일', '생년월일(6자리)', '메모'], ['홍길동', 'gildong@example.com', '800101', '52집 편곡 계약']], '권리자_명단_양식', '양식을 다운로드했습니다 — 한 줄에 한 사람씩 적어 올려 주세요');
  const payNames = Object.keys(payees);
  const needN = payNames.filter((n) => payeeState(payees[n]) === '연락처 필요').length;
  const stChip = (n) => {
    const x = monthSent[n];
    if (x) return <span className="ad-st" data-s={x.st === 'ok' ? '보냄' : '실패'} title={x.why || x.to}>{x.st === 'ok' ? `보냄 ${x.at.split(' ')[0]}` : '실패'}</span>;
    const w = why(n);
    return w ? <span className="ad-st" data-s="못 보냄" title={w}>{w.split(' ')[0] === '이메일' ? '이메일 없음' : '생년월일 없음'}</span>
      : <span className="ad-st" data-s="안 보냄">안 보냄</span>;
  };
  const sentList = rows.filter((r) => monthSent[r.n]);

  return (
    <>
      <div className="ad-subtabs" role="tablist">
        {[['month', '이번 달 정산', null], ['payees', '받는 사람', needN ? `연락처 필요 ${needN}` : null],
          ['log', '발송 기록', sentList.length ? `${sentList.length}명` : null]].map(([k, n, c]) => (
          <button key={k} role="tab" aria-selected={tab === k} data-on={tab === k ? '1' : '0'} onClick={() => setTab(k)}>
            {n}{c && <em data-k={k === 'payees' ? 'warn' : ''}>{c}</em>}
          </button>
        ))}
      </div>

      {tab === 'month' && (<>
      <div className="ad-roy-top">
        <div className="ad-seg ad-roy-ms">
          {ROY_MONTHS.map((m) => { const q = royOf(m); const d = royCalc(m).rows.filter((r) => r.pay > 0); return (
            <button key={m} data-on={month === m ? '1' : '0'} onClick={() => { setMonth(m); setOpen(null); setView(null); setAsk(false); setFlt('all'); }}>
              {Number(m.slice(5))}월 <em>{!q.conf ? '확정 전' : d.every((r) => q.paid[r.n]) ? '마침' : '진행 중'}</em>
            </button>); })}
          <span className="ad-roy-mnow" title="그달이 끝나야 확정할 수 있습니다">{Number(ROY_CUR.slice(5))}월은 집계 중 · {Number(royNext(ROY_CUR).slice(5))}월 1일부터 확정</span>
        </div>
      </div>
      <section className="ad-flow" data-step={step}>
        <div className="ad-flow-h">
          <div><span>{mLabel} 저작권료</span><b>{won(totalPay)}</b></div>
          <p>{calc.songs}곡 {totalCopies.toLocaleString()}부 판매 · 받는 분 {due.length}명{rows.length > due.length ? ` · 지급 0원 ${rows.length - due.length}명` : ''}</p>
          <div className="ad-flow-f">
            <button className="ad-bt" aria-expanded={files} onClick={() => setFiles(!files)}><Download size={14} /> {pdfBusy ? '파일 만드는 중…' : '파일 다운로드'} <ChevronDown size={13} /></button>
            {files && <div className="ad-flow-m" onClick={() => setFiles(false)}>
              <button onClick={csv}><b>전체 정산표 엑셀</b><span>회사 보관용 · 곡별 내역 포함</span></button>
              <button onClick={statement} disabled={!!pdfBusy}><b>명세서 전체 PDF</b><span>한 파일로 묶음 · 암호 없음</span></button>
              <button onClick={zipAll} disabled={!!pdfBusy}><b>사람별 파일 ZIP</b><span>한 분씩 따로 전달할 때 · 명세서마다 암호</span></button>
            </div>}
          </div>
        </div>
        <ol className="ad-flow-s">
          {[['check', '점검', noRights.length ? `고칠 곳 ${noRights.length}` : '이상 없음', !noRights.length], ['confirm', '확정 · 발행', conf ? `명세서 ${rows.length}장` : '확정 전', !!conf],
            ['mail', '메일', conf ? `${sentN} / ${due.length}명` : '', !!conf && sentN === due.length], ['pay', '지급', conf ? `${due.length - unpaid.length} / ${due.length}명` : '', !!conf && !unpaid.length]].map(([k, n, m, ok]) => (
            <li key={k} data-ok={ok ? '1' : '0'} data-cur={cur === k ? '1' : '0'}><button data-on={step === k ? '1' : '0'} aria-current={step === k ? 'step' : undefined} disabled={!conf && (k === 'mail' || k === 'pay')} onClick={() => { setView(k); setAsk(false); }}>
              <i>{ok ? <Check size={13} /> : null}</i><b>{n}</b><span>{m}</span></button></li>))}
        </ol>
        <div className="ad-flow-b">
          {step === 'check' && (<>
            {noRights.map((c) => <RoyRights key={c} code={c} copies={sales[c]} payees={payees} onDone={refresh} />)}
            {lack.length > 0 && <><h4>메일을 받을 수 없는 분 {lack.length}명 <small>{conf ? '채우면 바로 보낼 수 있습니다' : '나중에 채우셔도 확정할 수 있습니다'}</small></h4>{lack.map((r) => <RoyContact key={r.n} r={r} pp={payees[r.n]} onDone={refresh} />)}</>}
            {!noRights.length && !lack.length && <p className="ad-flow-ok"><Check size={16} /> 팔린 곡마다 권리자가 있고, 받는 분 모두 연락처가 있습니다</p>}
            {!conf && <div className="ad-flow-a"><button className="ad-bt ad-bt-p ad-bt-l" disabled={!!noRights.length} onClick={() => setView('confirm')}>금액 확인하러 가기</button>{noRights.length > 0 && <span>권리자가 없는 곡을 먼저 정리해 주세요</span>}</div>}
          </>)}
          {step === 'confirm' && !conf && (<>
            <dl className="ad-flow-d">
              <div><dt>곡별 계산액</dt><dd>{won(rows.reduce((t, r) => t + r.songs.reduce((q, x) => q + x.pay, 0), 0))}</dd></div>
              {rows.some((r) => r.adj.length) && <div><dt>금액 조정</dt><dd>{won(rows.reduce((t, r) => t + r.adj.reduce((q, x) => q + x.amt, 0), 0))}</dd></div>}
              {rows.some((r) => r.carryIn < 0) && <div><dt>지난달에서 넘어온 차감</dt><dd>{won(rows.reduce((t, r) => t + r.carryIn, 0))}</dd></div>}
              <div className="is-sum"><dt>지급 합계</dt><dd>{won(totalPay)}</dd></div>
            </dl>
            <p>확정하면 {mLabel} 금액은 더 바뀌지 않고, 권리자마다 명세서가 번호와 함께 발행됩니다. 뒤늦은 환불이나 고칠 금액은 다음 달 정산에 들어갑니다.</p>
            {noRights.length > 0 ? <div className="ad-flow-a"><button className="ad-bt ad-bt-p ad-bt-l" onClick={() => setView('check')}>권리자 없는 곡 {noRights.length}곡 정리하기</button></div>
              : !ask ? <div className="ad-flow-a"><button className="ad-bt ad-bt-p ad-bt-l" onClick={() => setAsk(true)}>{Number(month.slice(5))}월 확정하고 명세서 {rows.length}장 발행</button></div>
              : <div className="ad-flow-a is-ask"><b>{won(totalPay)}으로 확정할까요? 되돌릴 수 없습니다.</b><button className="ad-bt ad-bt-l" onClick={() => setAsk(false)}>아직 아니요</button><button className="ad-bt ad-bt-p ad-bt-l" onClick={doConfirm}>확정합니다</button></div>}
          </>)}
          {step === 'confirm' && conf && <><p className="ad-flow-ok"><Check size={16} /> {conf.at}에 확정했습니다 · 명세서 {rows.length}장 발행</p><p>금액이 틀렸다면 아래 표에서 그분을 눌러 「금액 조정」을 해 주세요. 다음 정산에 더하거나 뺍니다.</p></>}
          {step === 'mail' && (<>
            {ready.length > 0 && <><p>권리자 한 분께 한 통씩, 자기 명세서만 붙여 보냅니다. 보내는 주소는 {BIZ.mail}입니다.</p>
              <div className="ad-flow-a"><button className="ad-bt ad-bt-p ad-bt-l" onClick={() => openSend('all')}><Mail size={15} /> {ready.length}명에게 보내기</button>
                <button className="ad-bt ad-bt-l" onClick={() => adToast(`${ADMIN_ID}로 ${ready[0].n} 님 명세서를 시험으로 보냈습니다`)}>나에게 먼저 보내 보기</button>
                <button className="ad-link-bt" onClick={() => setTpl({ ...ROY_TPL })}>메일 문구 고치기</button></div></>}
            {failed.length > 0 && <><h4>보내지 못한 분 {failed.length}명 <small>주소를 고치면 그분께만 다시 보냅니다</small></h4>{failed.map((r) => <RoyContact key={r.n} r={r} pp={payees[r.n]} fail={monthSent[r.n].why} busy={sending} onDone={() => { refresh(); sendTo([r], () => setView('mail')); }} />)}</>}
            {lack.length > 0 && <><h4>연락처가 없는 분 {lack.length}명 <small>채우면 바로 보낼 수 있습니다</small></h4>{lack.map((r) => <RoyContact key={r.n} r={r} pp={payees[r.n]} onDone={refresh} />)}</>}
            {!ready.length && !failed.length && sentN > 0 && <><p className="ad-flow-ok" style={{ marginTop: lack.length ? 22 : 0 }}><Check size={16} /> {sentN}명에게 보냈습니다</p>{unpaid.length > 0 && <div className="ad-flow-a"><button className="ad-bt ad-bt-p ad-bt-l" onClick={() => setView('pay')}>지급 표시하러 가기</button></div>}</>}
          </>)}
          {step === 'pay' && (unpaid.length ? <>
            <p>은행에서 이체하신 뒤 날짜를 남겨 주세요. 이 버튼으로 돈이 나가지는 않습니다.</p>
            <div className="ad-flow-a"><label className="ad-flow-day">이체한 날 <input className="ad-in" type="date" value={payDay} max={(() => { const d = adNow(); return `${d.getFullYear()}-${AD_P2(d.getMonth() + 1)}-${AD_P2(d.getDate())}`; })()} onChange={(e) => setPayDay(e.target.value)} /></label>
              <button className="ad-bt ad-bt-p ad-bt-l" disabled={!payDay} onClick={() => markPaid(unpaid)}>{unpaid.length}명 {won(unpaid.reduce((t, r) => t + r.pay, 0))} 지급했습니다</button></div>
          </> : <p className="ad-flow-ok"><Check size={16} /> {due.length}명에게 모두 지급했습니다</p>)}
          {step === 'done' && <p className="ad-flow-ok"><Check size={16} /> {mLabel} 정산을 모두 마쳤습니다{lack.length ? ` — 메일을 못 받은 분 ${lack.length}명은 「메일」에서 확인해 주세요` : ''}</p>}
        </div>
      </section>

      <div className="ad-panel">
        <div className="ad-ph">
          <div><b>권리자별 지급액</b><span>줄을 누르면 곡별 내역과 파일이 나옵니다</span></div>
          <div className="ad-seg ad-roy-flt">{[['all', '전체', rows.length], ['lack', '연락처 필요', lack.length], ['fail', '메일 실패', failed.length], ['unpaid', '지급 전', conf ? unpaid.length : 0]].filter(([k, , n]) => k === 'all' || n).map(([k, lb, n]) => (
            <button key={k} data-on={flt === k ? '1' : '0'} onClick={() => setFlt(k)}>{lb} {n}</button>))}</div>
        </div>
        <table className="ad-tbl ad-roy-t">
          <thead>
            <tr>
              {[['n', '권리자', 170, ''], ['copies', '판매', 110, 'r'], ['pay', '지급액', 170, 'r'],
                ['mail', '메일', 120, 'c'], ['paid', '지급', 110, 'c']].map(([k, lb, w, cl]) => (
                <th key={k} className={cl} style={{ width: w }} data-sort={k}
                  data-on={sort.k === k ? '1' : '0'} onClick={() => hit(k)}
                  title={`${lb} 기준으로 정렬`}>
                  {lb}<i>{sort.k === k ? (sort.up ? '▲' : '▼') : '▾'}</i>
                </th>
              ))}
              <th style={{ width: 40 }} />
            </tr>
          </thead>
          <tbody>
            {rows.filter((r) => ({ all: true, lack: lack.includes(r), fail: failed.includes(r), unpaid: unpaid.includes(r) })[flt]).map((r) => (
              <React.Fragment key={r.n}>
                <tr className="ad-roy-r" onClick={() => setOpen(open === r.n ? null : r.n)}>
                  <td><b>{r.n}</b>{(payees[r.n] || {}).biz && <span className="ad-roy-biz" title="법인 · 단체 — 명세서 PDF에 여는 암호를 걸지 않습니다">법인 · 암호 없음</span>}<small className="ad-roy-role">{[...r.roles].filter((x, i, a) => !a.some((y) => y !== x && y.includes(x))).join(' · ') || '조정'}</small></td>
                  <td className="r">{r.songs.length}곡 {r.copies.toLocaleString()}부</td>
                  <td className="r"><b>{won(r.pay)}</b>
                    {r.adj.length > 0 && <small className="ad-roy-carry" title={r.adj.map((x) => x.why).join(' / ')}>조정 {won(r.adj.reduce((q, x) => q + x.amt, 0))} 포함</small>}
                    {r.carryIn < 0 && <small className="ad-roy-carry" title={`이번 달 계산액 ${won(r.gross)}에서 ${r.carryFrom}부터 남은 금액을 뺐습니다`}>{Number(r.carryFrom.slice(5))}월에 남은 {won(r.carryIn)} 차감</small>}
                    {r.carryOut < 0 && <small className="ad-roy-carry is-out" title="이번 달은 지급하지 않고, 이 금액을 다음 수익 달에서 뺍니다">다음 달로 이월 {won(r.carryOut)}</small>}</td>
                  <td className="c">{r.pay > 0 ? stChip(r.n) : <span className="ad-hide">—</span>}</td>
                  <td className="c">{S.paid[r.n] ? <span className="ad-st" data-s="보냄">{Number(S.paid[r.n].slice(5, 7))}.{Number(S.paid[r.n].slice(8))}</span> : <span className="ad-hide">{conf && r.pay > 0 ? '지급 전' : '—'}</span>}</td>
                  <td className="c">{open === r.n ? <ChevronUp size={13} /> : <ChevronDown size={13} />}</td>
                </tr>
                {open === r.n && (
                  <tr className="ad-roy-d">
                    <td colSpan={6}>
                      <div className="ad-roy-one">
                        <span><b>{conf ? `명세서 ${royNo(month, r.n)}` : '확정 전'}</b> · {payees[r.n] && payees[r.n].mail ? payees[r.n].mail : '이메일 없음'}</span>
                        <button className="ad-bt ad-bt-sm" onClick={() => onePerson(r, 'stmt')} disabled={!!pdfBusy}><FileText size={12} /> {pdfBusy === r.n ? '만드는 중…' : conf ? '명세서 PDF' : '명세서 미리보기'}</button>
                        <button className="ad-bt ad-bt-sm" onClick={() => onePerson(r, 'xls')}><Download size={12} /> 엑셀</button>
                        <button className="ad-bt ad-bt-sm" onClick={() => openAdj(r.n)}><Plus size={12} /> 금액 조정</button>
                        {conf && <button className="ad-bt ad-bt-sm" onClick={() => { S.ver[r.n] += 1; refresh(); adToast(`${r.n} 님 명세서를 다시 발행했습니다 — 새 번호 ${royNo(month, r.n)}. 금액은 그대로입니다`); }}><RotateCcw size={12} /> 다시 발행</button>}
                        {S.paid[r.n] && <button className="ad-bt ad-bt-sm" onClick={() => { delete S.paid[r.n]; refresh(); adToast(`${r.n} 님 지급 표시를 지웠습니다`); }}>지급 표시 지우기</button>}
                        <button className="ad-bt ad-bt-sm" disabled={!!why(r.n) || !conf} title={why(r.n) || ''} onClick={() => openSend(r.n)}>
                          <Mail size={12} /> {monthSent[r.n] ? '이 분께 다시 보내기' : '이 분께만 보내기'}</button>
                      </div>
                      <table className="ad-tbl ad-tbl-in">
                        <thead><tr><th style={{ width: 96 }}>코드</th><th>곡명</th>
                          <th style={{ width: 90 }}>역할</th><th className="r" style={{ width: 70 }}>요율</th>
                          <th className="r" style={{ width: 80 }}>부수</th>
                          <th className="r" style={{ width: 100 }}>판매액</th>
                          <th className="r" style={{ width: 110 }}>지급액</th></tr></thead>
                        <tbody>
                          {r.songs.sort((a, b) => b.pay - a.pay).map((x) => {
                            const bs = ROY_BUYERS[x.code];
                            const k2 = r.n + x.code + x.role;
                            return (
                              <React.Fragment key={k2}>
                                <tr data-has={bs ? '1' : '0'}
                                  className={bs ? 'ad-roy-s' : undefined}
                                  onClick={bs ? () => setSong(song === k2 ? null : k2) : undefined}>
                                  <td className="ad-code">{x.code}</td>
                                  <td>{x.t}{bs && <span className="ad-roy-more">
                                    {song === k2 ? '구매 내역 닫기' : `구매 내역 ${bs.length}건`}</span>}</td>
                                  <td>{x.role}</td>
                                  <td className="r">{x.rate}%</td>
                                  <td className="r">{x.copies}부</td>
                                  <td className="r">{won(x.copies * priceOf(x.code))}</td>
                                  <td className="r">{won(x.pay)}</td>
                                </tr>
                                {bs && song === k2 && (
                                  <tr><td colSpan={7} style={{ background: '#fff', padding: 0 }}>
                                    <table className="ad-tbl ad-tbl-in">
                                      <thead><tr>
                                        <th style={{ width: 120 }}>주문번호</th>
                                        <th style={{ width: 60 }}>날짜</th>
                                        <th style={{ width: 90 }}>구매자</th>
                                        <th>이메일</th>
                                        <th className="r" style={{ width: 70 }}>부수</th>
                                      </tr></thead>
                                      <tbody>
                                        {bs.map((bb) => (
                                          <tr key={bb.no}>
                                            <td className="ad-code">{bb.no}</td>
                                            <td>{bb.at}</td>
                                            {buyerLv === 'none'
                                              ? <td colSpan={2}><em className="ad-hide">넣지 않음 — 위에서 범위를 바꾸시면 보입니다</em></td>
                                              : bb.share
                                              ? <><td>{rName(bb.who)}</td><td className="ad-code">{rMail(bb.mail)}</td></>
                                              : <td colSpan={2}><em className="ad-hide">동의하지 않음 — 제공할 수 없습니다</em></td>}
                                            <td className="r">{bb.qty}부</td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </td></tr>
                                )}
                              </React.Fragment>
                            );
                          })}
                        </tbody>
                      </table>
                    </td>
                  </tr>
                )}
              </React.Fragment>
            ))}
          </tbody>
        </table>
      </div>

      <AdFold title="명세서에 넣을 범위" init={buyerLv === 'full'}
        note={buyerLv === 'full' ? '구매자 이름 · 이메일까지 넣음 (가려서)' : '곡 · 부수 · 금액만 — 구매자 정보는 넣지 않음'}>
      <div className="ad-panel">
        <div className="ad-ph"><div><b>권리자에게 줄 명세에 무엇까지 넣을까</b>
          <span>작곡 · 편곡자에게 나가는 명세서와 엑셀에 들어갈 범위입니다</span></div></div>
        <div className="ad-pb">
          <div className="ad-row">
            <span className="ad-lb">구매자 정보</span>
            <div>
              <div className="ad-seg">
                {[['none', '넣지 않음'], ['full', '구매자 이름 · 이메일까지']].map(([k, lb]) => (
                  <button key={k} data-on={buyerLv === k ? '1' : '0'} onClick={() => setBuyerLv(k)}>{lb}</button>
                ))}
              </div>
              <em className="ad-hint">
                {buyerLv === 'none'
                  ? '곡 · 부수 · 금액만 나갑니다. 정산을 검증하는 데는 이것으로 충분하고, 법적으로 가장 안전합니다.'
                  : '개인정보를 제3자에게 주는 것입니다. 구매자가 동의한 건만 나가고, 동의하지 않은 건은 이름 · 이메일 자리가 비워집니다. 아래에 나갈 명단이 그대로 보입니다.'}
              </em>
            </div>
          </div>
          {buyerLv === 'full' && (
            <AdNote>
              <AlertTriangle size={14} />
              <span>
                <b>이름 · 이메일을 권리자에게 주는 것은 「제3자 제공」입니다.</b>{' '}
                구매자에게 <b>별도 동의</b>를 받지 않으면 개인정보보호법 위반이고 과태료 대상입니다.
                동의는 구매 화면에서 <b>선택 항목</b>으로 받아야 하며, 거부해도 구매는 되어야 합니다.
                <b>동의하지 않은 건은 이 화면과 엑셀 모두에서 빠집니다.</b>
                <br /><b>가려서(김*윤) 주면 되지 않나 — 안 됩니다.</b>{' '}
                같은 표에 주문번호 · 날짜 · 부수가 함께 있어 <b>결합하면 특정됩니다</b>.
                가명처리는 여전히 개인정보이고, 동의 없이 쓸 수 있는 것은 통계 · 연구 · 기록보존 목적뿐이라 정산 명세는 해당하지 않습니다.
                무엇보다 <b>가리면 권리자에게 쓸모가 없어집니다</b> — 쓸모가 있으려면 알아볼 수 있어야 하고, 알아볼 수 있으면 개인정보입니다.
                <br />이 설정은 <b>변호사 자문 뒤에</b> 켜 주세요(법률 자문 요청서 5번).
              </span>
            </AdNote>
          )}
          {buyerLv === 'none' && (
            <AdBox>
              <b>교회명 단계는 없앴습니다</b>
              <p>지난 회의에서 <b>교회명을 받지 않기로</b> 하셨습니다(11월 14일 결정 5). 받지 않는 값은 명세에도 넣을 수 없어
                ‘교회명까지’ 단계를 뺐습니다. 지금은 <b>넣지 않음</b>과 <b>구매자 이름 · 이메일까지</b> 둘뿐입니다.</p>
              <p style={{ marginTop: 8 }}><b>개인정보 없이도 드릴 수 있는 답이 있습니다</b> — “10월에 <b>이 곡을 4곳이 샀습니다</b>”처럼
                <b>건수만</b> 드리는 것은 개인정보가 전혀 아니면서, 권리자가 궁금해하는 것에 가깝습니다. 아래 곡별 표의 구매 건수가 그것입니다.</p>
            </AdBox>
          )}
        </div>
      </div>

      {/* 범위를 '이름 · 이메일까지'로 바꾸면, 실제로 나갈 명단을 바로 보여 줍니다.
          전에는 권리자 → 곡 → 구매 내역으로 두 번 펼쳐야 보여서 "명단이 없다"고 보였습니다 (2026.11). */}
      {buyerLv === 'full' && (
        <div className="ad-panel">
          <div className="ad-ph">
            <div><b>권리자에게 나갈 구매자 명단</b>
              <span>{mLabel} · 모두 {buyerCount}건 가운데 <b>{buyerOk}건</b>의 이름 · 이메일이 나갑니다
                {buyerCount - buyerOk > 0 && ` · 동의하지 않은 ${buyerCount - buyerOk}건은 비워서 나갑니다`}</span></div>
            <button className="ad-bt" onClick={csv}><Download size={13} /> 엑셀 다운로드</button>
            <button className="ad-bt" onClick={statement} disabled={!!pdfBusy}><FileText size={13} /> {pdfBusy === 'all' ? 'PDF 만드는 중…' : '지급 명세서 PDF'}</button>
          </div>
          <table className="ad-tbl">
            <thead><tr>
              <th style={{ width: 92 }}>상품코드</th><th>곡명</th>
              <th style={{ width: 132 }}>주문번호</th><th style={{ width: 96 }}>구매일</th>
              <th style={{ width: 84 }}>구매자</th><th style={{ width: 190 }}>이메일</th>
              <th className="r" style={{ width: 66 }}>부수</th>
            </tr></thead>
            <tbody>
              {buyerList.map((bb) => (
                <tr key={bb.no + bb.code}>
                  <td className="ad-code">{bb.code}</td>
                  <td className="ad-tt">{titleOf(bb.code)}</td>
                  <td className="ad-code">{bb.no}</td>
                  <td>{month.slice(0, 4)}-{bb.at}</td>
                  {bb.share
                    ? <><td>{rName(bb.who)}</td><td className="ad-code">{rMail(bb.mail)}</td></>
                    : <td colSpan={2}><em className="ad-hide">제공에 동의하지 않아 비워서 나갑니다</em></td>}
                  <td className="r">{bb.qty}부</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="ad-pb">
            <AdNote>
              <AlertTriangle size={14} />
              <span>
                <b>화면에는 그대로, 파일에는 가려서 나갑니다.</b>{' '}
                이 화면은 중앙아트 직원만 보는 곳이라 확인하시기 좋게 그대로 둡니다.
                <b>엑셀과 지급 명세서에는 김*윤 · dy.***@메일 로 가려서</b> 들어갑니다 —
                권리자가 “내 곡이 정말 몇 부 팔렸나”를 확인하시는 데는 주문번호 · 날짜 · 부수면 충분하고,
                가린 이름은 <b>구매자를 구분</b>하는 데만 쓰입니다. 밖으로 나간 파일이 새도 피해가 작습니다.
                <br /><b>권리자가 구매자에게 직접 연락할 수는 없습니다.</b>{' '}
                연락이 필요하다는 요청이 오면 중앙아트를 거쳐 전달하는 것으로 합니다.
                <br /><b>가렸다고 동의가 필요 없어지지는 않습니다.</b>{' '}
                가명처리된 정보도 법적으로는 개인정보라, <b>동의한 건만</b> 내보내는 것은 그대로입니다.
                명세서는 권리자마다 한 장씩 나가므로 각 사람은 <b>자기 곡의 구매자만</b> 보게 됩니다.
              </span>
            </AdNote>
          </div>
        </div>
      )}

      </AdFold>

      <AdFold title="그래프로 보기" note={`지급액이 많은 순 상위 ${chart.length}명`}>
      <div className="ad-panel">
        <div className="ad-ph">
          <div><b>지급액이 많은 순</b><span>상위 {chart.length}명 · {Number(month.slice(5))}월</span></div>
        </div>
        <div className="ad-pb">
          <AdBars data={chart} dir="h" unit="원"
            note="한 사람이 여러 곡에 들어가면 모두 더한 금액입니다. 전체는 아래 표에서 보실 수 있습니다." />
        </div>
      </div>

      </AdFold>

      </>)}

      {tab === 'log' && (
        <div className="ad-roy-top"><div className="ad-seg ad-roy-ms">{ROY_MONTHS.map((m) => <button key={m} data-on={month === m ? '1' : '0'} onClick={() => { setMonth(m); setView(null); }}>{Number(m.slice(5))}월</button>)}</div></div>)}
      {tab === 'log' && sentList.length === 0 && (
        <div className="ad-empty-p">
          <b>{mLabel}에 보낸 메일이 아직 없습니다</b>
          <span>‘이번 달 정산’에서 확정한 뒤 보내면 여기에 받은 주소 · 첨부 · 결과가 남습니다.</span>
          <button className="ad-bt ad-bt-p" onClick={() => setTab('month')}>이번 달 정산으로</button>
        </div>
      )}
      {tab === 'log' && sentList.length > 0 && (
        <div className="ad-panel">
          <div className="ad-ph">
            <div><b>발송 기록 · {mLabel}</b>
              <span>보낸 {sentList.filter((r) => monthSent[r.n].st === 'ok').length}명
                {sentList.some((r) => monthSent[r.n].st === 'fail') && ` · 실패 ${sentList.filter((r) => monthSent[r.n].st === 'fail').length}명`}
                {' '}· 보낸 사람 {BIZ.mail}</span></div>
          </div>
          <table className="ad-tbl">
            <thead><tr><th style={{ width: 100 }}>권리자</th><th>받은 주소</th><th style={{ width: 150 }}>명세서 번호</th>
              <th style={{ width: 96 }}>보낸 때</th><th className="c" style={{ width: 80 }}>결과</th><th style={{ width: 120 }} /></tr></thead>
            <tbody>
              {sentList.map((r) => { const x = monthSent[r.n]; return (
                <tr key={r.n}>
                  <td><b>{r.n}</b></td>
                  <td className="ad-code">{x.to}{x.st === 'fail' && <em className="ad-roy-why">{x.why}</em>}</td>
                  <td className="ad-code">{royNo(month, r.n)}</td>
                  <td>{x.at}</td>
                  <td className="c">{stChip(r.n)}</td>
                  <td className="r">
                    {x.st === 'fail'
                      ? <button className="ad-bt ad-bt-sm" onClick={() => openPe(r.n)}><Pencil size={12} /> 주소 고치기</button>
                      : null}
                    <button className="ad-bt ad-bt-sm" disabled={!!why(r.n)} onClick={() => openSend(r.n)}><RotateCcw size={12} /> 다시 보내기</button>
                  </td>
                </tr>); })}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'payees' && (
      <div className="ad-panel" id="roy-payees">
        <div className="ad-ph">
          <div><b>받는 사람 — 권리자 연락처</b>
            <span>{payNames.length}명 · 악보 등록에서 처음 보는 이름을 적으면 여기에 저절로 생깁니다</span></div>
          <button className="ad-bt ad-bt-sm" onClick={bulkForm}><Download size={12} /> 양식</button>
          <button className="ad-bt ad-bt-sm" onClick={bulkPick}><Upload size={12} /> 엑셀로 한 번에 올리기</button>
          <button className="ad-bt ad-bt-sm ad-bt-p" onClick={() => openPe(null)}><Plus size={12} /> 권리자 추가</button>
        </div>
        {needN > 0 && (
          <div className="ad-pb" style={{ paddingBottom: 0 }}>
            <AdNote>
              <AlertTriangle size={14} />
              <span><b>연락처 필요 {needN}명</b> — 이메일이나 암호(생년월일)가 없어 명세서를 메일로 보낼 수 없습니다. 정산 메일을 보내기 전에 채워 주세요.{' '}
                <button className="ad-link-bt" onClick={() => setNeedOnly(!needOnly)}>{needOnly ? '전체 보기' : '필요한 사람만 보기'}</button>
                {' · '}<button className="ad-link-bt" onClick={bulkSample}>시안: 예시 명단 올려 보기 →</button></span>
            </AdNote>
          </div>
        )}
        <table className="ad-tbl ad-roy-pt">
          <thead><tr><th style={{ width: 150 }}>권리자</th><th>이메일</th><th style={{ width: 130 }}>명세서 암호</th>
            <th className="c" style={{ width: 70 }}>맡은 곡</th><th className="c" style={{ width: 100 }}>상태</th><th style={{ width: 70 }} /></tr></thead>
          <tbody>
            {payNames.filter((n) => !needOnly || payeeState(payees[n]) === '연락처 필요')
              .sort((a, b) => (payeeState(payees[a]) === '연락처 필요' ? 0 : 1) - (payeeState(payees[b]) === '연락처 필요' ? 0 : 1) || (people[b] ? people[b].pay : 0) - (people[a] ? people[a].pay : 0))
              .map((n) => {
              const pp = payees[n]; const st = payeeState(pp);
              return (
                <tr key={n} className="ad-roy-r" onClick={() => openPe(n)} data-stop={pp.st === 'stop' ? '1' : '0'}>
                  <td><b>{n}</b>{pp.biz && <span className="ad-roy-biz" title="법인 · 단체 — 명세서 PDF에 여는 암호를 걸지 않습니다">법인 · 암호 없음</span>}{pp.src !== '시작 명단' && <span className="ad-roy-src">{pp.src}</span>}
                    {pp.memo && <em className="ad-roy-memo">{pp.memo}</em>}</td>
                  <td>{pp.mail ? <span className="ad-code">{pp.mail}</span> : <em className="ad-hide">없음</em>}</td>
                  <td>{pp.birth ? <span className="ad-roy-pw"><Lock size={11} /> 생년월일 6자리</span> : <em className="ad-hide">없음</em>}</td>
                  <td className="c">{payeeSongs(n).length}곡</td>
                  <td className="c"><span className="ad-st" data-s={st === '보낼 수 있음' ? '보냄' : st === '중지' ? '안 보냄' : '못 보냄'}>{st}</span></td>
                  <td className="r"><button className="ad-bt ad-bt-sm" onClick={(e) => { e.stopPropagation(); openPe(n); }}>수정</button></td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div className="ad-pb">
          {PAY_LOG.length > 0 && (
            <div className="ad-roy-log"><b>변경 기록</b>
              {PAY_LOG.slice(0, 8).map((l, i) => <p key={i}>{l.at} · {l.by} · <b>{l.n}</b> {l.what}</p>)}</div>
          )}
          <em className="ad-hint">생년월일 값은 화면 어디에도 보이지 않고 암호를 거는 데만 씁니다.
            <b> 주민등록번호는 여기 두지 않습니다</b> — 세무 신고용 지급명세서에 필요하면 따로 암호화해 대표 · 전체 권한만 봅니다.</em>
        </div>
      </div>
      )}

      {pe && (
        <AdDrawer title={pe.mode === 'new' ? '권리자 추가' : `${pe.n0} 님`}
          sub={pe.mode === 'new' ? '곡이 올라오기 전에 계약부터 한 분을 미리 넣을 때 씁니다'
            : `${payees[pe.n0] ? payees[pe.n0].src : ''} · 맡은 곡 ${payeeSongs(pe.n0).length}개`}
          onClose={() => setPe(null)}
          foot={<>
            <span className="ad-roy-cnt">{pe.mode === 'edit' ? '바꾼 내용은 변경 기록에 남습니다' : ''}</span>
            <button className="ad-bt" onClick={() => setPe(null)}>취소</button>
            <button className="ad-bt ad-bt-p" onClick={savePe}><Check size={13} /> {pe.mode === 'new' ? '추가' : '저장'}</button>
          </>}>
          <div className="ad-row"><span className="ad-lb">이름</span>
            {pe
              ? <input className="ad-in" autoFocus={pe.mode === 'new'} value={pe.n} placeholder="예: 김하람" onChange={(e) => setPe({ ...pe, n: e.target.value })} />
              : null}</div>
          <div className="ad-row"><span className="ad-lb">이메일</span>
            <input className="ad-in" autoFocus={pe.mode === 'edit'} value={pe.mail} placeholder="name@example.com" inputMode="email"
              onChange={(e) => setPe({ ...pe, mail: e.target.value })} /></div>
          <div className="ad-row"><span className="ad-lb">구분</span>
            <div><label className="ad-chk"><input type="checkbox" checked={!!pe.biz} onChange={(e) => setPe({ ...pe, biz: e.target.checked })} /> 법인 · 단체(출판사 등) — 명세서를 암호 없이 보냅니다</label></div></div>
          {!pe.biz && <div className="ad-row"><span className="ad-lb">명세서 암호<Tip>첨부 명세서 PDF를 여는 암호입니다. <b>생년월일 6자리</b>(예: 800101). 넣은 값은 다시 보여 주지 않습니다.</Tip></span>
            <div>
              <input className="ad-in" type="password" autoComplete="off" maxLength={6} inputMode="numeric" value={pe.birth}
                placeholder={pe.mode === 'edit' && payees[pe.n0] && payees[pe.n0].birth ? '등록됨 — 바꿀 때만 입력' : '생년월일 6자리'}
                onChange={(e) => setPe({ ...pe, birth: e.target.value.replace(/\D/g, '') })} />
              <em className="ad-hint">본인에게 받은 값만 넣어 주세요. 없으면 메일로 보낼 수 없고, 파일로 받아 따로 전달합니다.</em>
            </div></div>}
          <div className="ad-row"><span className="ad-lb">메모</span>
            <input className="ad-in" value={pe.memo} placeholder="예: 52집 편곡 계약 · 지급은 매월 말" onChange={(e) => setPe({ ...pe, memo: e.target.value })} /></div>
          {pe.mode === 'edit' && (<>
            <div className="ad-row"><span className="ad-lb">명세서 보내기</span>
              <div>
                <div className="ad-seg">
                  {[['ok', '보냄'], ['stop', '중지']].map(([k, lb]) => (
                    <button key={k} data-on={pe.st === k ? '1' : '0'} onClick={() => setPe({ ...pe, st: k })}>{lb}</button>))}
                </div>
                <em className="ad-hint">계약이 끝났거나 지급을 멈춘 분. 지급 이력이 남아야 해서 지우지 않고 멈춥니다. 정산 표에는 그대로 나오고, 메일만 빠집니다.</em>
              </div></div>
            {issuedOf(pe.n0).length > 0 && <><span className="ad-drw-sh">발행한 명세서</span>
              <div className="ad-roy-iss">{issuedOf(pe.n0).map((x) => <p key={x.m}><b>{Number(x.m.slice(0, 4))}년 {Number(x.m.slice(5))}월</b><span className="ad-code">{x.no}</span><span>{won(x.pay)}</span><em>{x.sent.st === 'ok' ? `보냄 ${x.sent.at.split(' ')[0]}` : x.sent.st ? '실패' : '안 보냄'}{x.paid ? ` · 지급 ${Number(x.paid.slice(5, 7))}.${Number(x.paid.slice(8))}` : ''}</em></p>)}</div></>}
            <span className="ad-drw-sh">같은 사람 합치기</span>
            <div className="ad-roy-merge">
              <select className="ad-in" value={pe.into} onChange={(e) => setPe({ ...pe, into: e.target.value })}>
                <option value="">이 분과 같은 사람 고르기…</option>
                {payNames.filter((n) => n !== pe.n0).map((n) => <option key={n} value={n}>{n}{payees[n].mail ? ` · ${payees[n].mail}` : ''}</option>)}
              </select>
              <button className="ad-bt" disabled={!pe.into} onClick={mergePe}>‘{pe.into || '…'}’ 님으로 합치기</button>
            </div>
            <em className="ad-hint">‘진선미’와 ‘진 선미’처럼 한 분이 둘로 등록됐을 때. 맡은 곡 {payeeSongs(pe.n0).length}개와 연락처가 고른 분께 옮겨 가고, 이 이름은 없어집니다. 지난달 금액은 바뀌지 않습니다.</em>
            <span className="ad-drw-sh">지우기</span>
            {paidEver(pe.n0)
              ? <em className="ad-hint"><Lock size={11} /> 맡은 곡이나 보낸 명세서가 있어 지울 수 없습니다 — 정산 장부에 남아야 합니다. 위에서 ‘중지’로 바꿔 주세요.</em>
              : <button className="ad-bt ad-bt-d" onClick={delPe}><Trash2 size={12} /> 이 권리자 지우기</button>}
          </>)}
        </AdDrawer>
      )}

      {adj && (
        <AdDrawer title={`${adj.n} 님 금액 조정`} sub={`${Number(adj.to.slice(0, 4))}년 ${Number(adj.to.slice(5))}월 정산에 들어갑니다${conf ? ' — 확정한 달은 고치지 않습니다' : ''}`} onClose={() => setAdj(null)}
          foot={<><span className="ad-roy-cnt" /><button className="ad-bt" onClick={() => setAdj(null)}>취소</button><button className="ad-bt ad-bt-p" onClick={saveAdj}><Check size={13} /> 저장</button></>}>
          <div className="ad-row"><span className="ad-lb">금액</span><div className="ad-roy-amt">
            <div className="ad-seg">{[['+', '더하기'], ['-', '빼기']].map(([k, lb]) => <button key={k} data-on={adj.sign === k ? '1' : '0'} onClick={() => setAdj({ ...adj, sign: k })}>{lb}</button>)}</div>
            <input className="ad-in" autoFocus inputMode="numeric" value={adj.amt ? Number(adj.amt).toLocaleString() : ''} placeholder="예: 12,000" onChange={(e) => setAdj({ ...adj, amt: e.target.value.replace(/\D/g, '').slice(0, 9) })} /><span>원</span></div></div>
          <div className="ad-row"><span className="ad-lb">사유</span><div><textarea className="ad-in" rows={3} maxLength={200} value={adj.why} placeholder="예: 10월 요율을 5%로 잘못 적어 덜 지급한 금액" onChange={(e) => setAdj({ ...adj, why: e.target.value })} /><em className="ad-hint">이 문장이 권리자 명세서에 그대로 찍힙니다.</em></div></div>
          {royOf(adj.to).adj.filter((x) => x.n === adj.n).length > 0 && <><span className="ad-drw-sh">이미 넣은 조정</span><div className="ad-roy-iss">{royOf(adj.to).adj.filter((x) => x.n === adj.n).map((x, i) => <p key={i}><b>{x.amt > 0 ? '+' : ''}{won(x.amt)}</b><span>{x.why}</span><button className="ad-link-bt" onClick={() => { const l = royOf(adj.to).adj; l.splice(l.indexOf(x), 1); refresh(); setAdj({ ...adj }); }}>지우기</button></p>)}</div></>}
        </AdDrawer>
      )}
      {tpl && (() => { const bad = unknownVars(tpl.subject + tpl.body); const lost = !tpl.body.includes('{안내}'); const r = ready[0] || due[0] || rows[0]; const m = r && statementMail(tpl, { name: r.n, month, pay: r.pay, no: royNo(month, r.n), gross: r.gross, carryIn: r.carryIn, carryFrom: r.carryFrom, locked: true }); return (
        <AdDrawer title="명세서 메일 문구" sub="다음에 보낼 때도 이 문구를 씁니다" onClose={() => setTpl(null)}
          foot={<><button className="ad-link-bt" style={{ marginRight: 'auto' }} onClick={() => setTpl({ ...STATEMENT_MAIL })}>처음 문구로</button><button className="ad-bt" onClick={() => setTpl(null)}>취소</button><button className="ad-bt ad-bt-p" disabled={!!bad.length || lost || !tpl.subject.trim()} onClick={() => { ROY_TPL = { ...tpl }; setTpl(null); adToast('메일 문구를 저장했습니다'); }}><Check size={13} /> 저장</button></>}>
          <div className="ad-row"><span className="ad-lb">제목</span><input className="ad-in" value={tpl.subject} onChange={(e) => setTpl({ ...tpl, subject: e.target.value })} /></div>
          <div className="ad-row"><span className="ad-lb">본문</span><div><textarea className="ad-in" rows={10} value={tpl.body} onChange={(e) => setTpl({ ...tpl, body: e.target.value })} />
            <div className="ad-roy-vars">{MAIL_VARS.map((v) => <button key={v} className="ad-bt ad-bt-sm" onClick={() => setTpl({ ...tpl, body: `${tpl.body}{${v}}` })}>{`{${v}}`}</button>)}</div>
            <em className="ad-hint" data-bad={bad.length || lost ? '1' : '0'}>{bad.length ? `{${bad[0]}} 자리는 없습니다` : lost ? '{안내}가 빠졌습니다 — 첨부 파일 여는 법이 들어가는 자리입니다' : '중괄호 자리는 보낼 때 사람마다 채워집니다.'}</em></div></div>
          <span className="ad-drw-sh">이렇게 나갑니다</span>
          {m && <div className="ad-roy-mail"><p className="h"><b>제목</b> {m.subject}</p><p style={{ whiteSpace: 'pre-line' }}>{m.text}</p></div>}
        </AdDrawer>); })()}

      {sendOpen && (
        <AdDrawer title={sendOpen === 'all' ? `${mLabel} 명세서 메일로 보내기` : `${sendOpen} 님께 보내기`}
          sub={`보내는 사람 ${BIZ.mail} · 한 분께 한 통씩, 자기 명세서만 붙습니다`}
          onClose={() => !sending && setSendOpen(null)}
          foot={<>
            <span className="ad-roy-cnt">{picked.length}명 · 보낸 메일은 되돌릴 수 없습니다</span>
            <button className="ad-bt" onClick={() => setSendOpen(null)} disabled={sending}>취소</button>
            <button className="ad-bt ad-bt-p" disabled={!picked.length || sending} onClick={doSend}>
              {sending ? <><Loader2 size={13} className="ad-spin" /> 보내는 중…</> : <><Mail size={13} /> {picked.length}명에게 보내기</>}</button>
          </>}>
          {/* 보내기 전 요약과 확정 동의 (12/19 UX 검토) — 버튼 한 번에 모르고 그 달이 확정되지 않게 */}
          <div className="ad-roy-gate">
            <p><b>받는 사람 {picked.length}명</b> · 빠지는 사람 {rows.filter((r) => why(r.n)).length}명{rows.some((r) => r.pay <= 0) ? ` (0원 이하 ${rows.filter((r) => r.pay <= 0).length}명 포함)` : ''} · 지급액 합계 {won(picked.reduce((s, r) => s + r.pay, 0))}</p>
          </div>
          <span className="ad-drw-sh">받는 사람과 주소</span>
          <div className="ad-roy-list">
            {rows.map((r) => { const w = why(r.n); const x = monthSent[r.n]; return (
              <label key={r.n} data-off={w ? '1' : '0'}>
                <input type="checkbox" disabled={!!w} checked={!!sendPick[r.n] && !w}
                  onChange={(e) => setSendPick({ ...sendPick, [r.n]: e.target.checked })} />
                <b>{r.n}</b>
                <span className="ad-code">{w || payees[r.n].mail}</span>
                <span className="r">{won(r.pay)}</span>
                {x && <em>{x.st === 'ok' ? `이미 보냄 ${x.at}` : '지난번 실패'}</em>}
              </label>); })}
          </div>
          {rows.some((r) => why(r.n)) && <em className="ad-hint">이메일이나 생년월일이 없는 분은 빠집니다 — 앞 화면의 「메일」 단계에서 바로 채울 수 있습니다.</em>}
          <span className="ad-drw-sh">이렇게 나갑니다</span>
          {(picked[0] || rows[0]) && <div className="ad-roy-mail"><p className="h"><b>제목</b> {mailOf(picked[0] || rows[0]).subject}</p><p style={{ whiteSpace: 'pre-line' }}>{mailOf(picked[0] || rows[0]).text}</p><p className="f"><FileText size={13} /> {fnStmt((picked[0] || rows[0]).n)}.pdf</p></div>}
        </AdDrawer>
      )}

      <AdBox>
        <b>종이 주문도 여기에 합치려면</b>
        <p>전화 · 카톡 · 기존 쇼핑몰로 받은 주문은 아직 이 표에 들어오지 않습니다.
          <b> 2차에서 ‘종이 판매 입력’ 칸을 두어</b> 월말에 곡별 부수만 넣으면 같은 표에 합산되게 할 수 있습니다.
          그러면 ERP에 따로 옮겨 적는 일이 없어집니다.</p>
      </AdBox>
    </>
  );
}


/* 결제 수단 아이콘(12/21) — 고객 화면 PayIc와 같은 색 · 모양. 실서비스에서는 각 사 공식 로고로 바꿉니다. */
const AD_PAY_IC = {
  card: { I: CreditCard, bg: '#EEF1F6', fg: '#3A4256' },
  bank: { I: Landmark, bg: '#EEF1F6', fg: '#3A4256' },
  kakao: { I: Wallet, bg: '#FEE500', fg: '#191919' },
  naver: { I: Wallet, bg: '#03C75A', fg: '#FFFFFF' },
  toss: { I: Wallet, bg: '#0064FF', fg: '#FFFFFF' },
  paypal: { I: Globe, bg: '#003087', fg: '#FFFFFF' },
};
function AdPayIc({ k }) {
  const x = AD_PAY_IC[k] || AD_PAY_IC.card;
  const I = x.I;
  return <span className="ad-payic" aria-hidden="true" style={{ background: x.bg, color: x.fg }}><I size={14} strokeWidth={2} /></span>;
}

function SettingsPage() {
  const cfg = useAdCfg();
  const [t, setT] = useAdSub('settings', 'site');
  const TABS = [
    { k: 'site', n: '사업자 · 고객센터' }, { k: 'pay', n: '결제 수단' },
    { k: 'wm', n: '워터마크' }, { k: 'pdf', n: 'PDF 보호 · 묶어 받기' }, { k: 'file', n: '파일 규격' },
    { k: 'watch', n: '이상 감지 기준' }, { k: 'share', n: '공유 미리보기' }, { k: 'link', n: '연동 상태' },
    { k: 'staff', n: '담당자' },
  ];
  /* 담당자 (A-06, 12/19) — 가입 화면 없음. 전체 권한이 초대 → 받은 분이 메일 링크에서 비밀번호를 정함.
     st: active 쓰는 중 · invited 초대함(비밀번호 아직) · disabled 사용 중지. role은 서버와 같은 owner · manager · viewer
     기록: 12/19 전 — 이름 · 이메일을 표에 바로 적는 줄 추가 방식(계정을 누가 어떻게 만드는지 정해져 있지 않았음) */
  const [staff, setStaff] = useKept('set.staff', [
    { n: '안진영', id: 'finance@joongangart.com', role: 'owner', st: 'active', last: `${demoKo(2026, 11, 14)} 09:12`, me: true },
    { n: '담당 직원', id: 'cs@joongangart.com', role: 'manager', st: 'active', last: `${demoKo(2026, 11, 13)} 17:44` },
    { n: '김성가', id: 'choir@joongangart.com', role: 'viewer', st: 'invited', last: '접속 전', exp: '12월 22일 10:30까지' },
  ]);
  const [inv, setInv] = useState(null);   /* 초대 창 { n, id, role } */
  /* 기본 정책서 L-09 형식과 같아야 합니다 (예전 형식이 남아 있었습니다) */
  const [wm, setWm] = useKept('set.wm', '중앙아트 J&A MUSIC · 주문 {주문번호} · {회차}회차 발급\n{구매자명}님 {부수}부 인쇄 허용 · 파일 재배포 및 초과 인쇄 금지');
  const [pv, setPv] = useState('1면');
  /* 발급 PDF 보호 · 묶어 받기 (2026.11 대표님 요청) */
  const [pdfPw, setPdfPw] = useKept('set.pdfPw', '주문마다 무작위 6자리');   // 12/19 확정 (전: 주문번호 뒤 6자리 — 순번이라 추측 가능)
  const [pdfOn, setPdfOn] = useKept('set.pdfOn', true);
  const [mergeOn, setMergeOn] = useKept('set.mergeOn', true);
  /* 공유 미리보기 — 카카오톡 · 문자로 곡 링크를 보냈을 때 보이는 카드 (2026.11) */
  const [og, setOg] = useKept('set.og', {
    site: '중앙아트 디지털 악보',
    tail: '1부부터 바로 인쇄하는 디지털 악보',
    img: '악보 1면',          /* 악보 1면 · 곡집 표지 · 기본 이미지 */
    fields: ['곡집', '편곡자', '편성', '난이도'],
  });
  const [roleRate, setRoleRate] = useState({ ...ROLE_RATE });
  const [minQ, setMinQ] = useKept('set.minQ', 1);
  /* 푸터 · 주문서 · 개인정보처리방침 · 유출 통지문이 같은 값을 씁니다 */
  const [site, setSite] = useKept('set.site', {
    company: '(주)중앙아트 제이앤에이뮤직', ceo: '안진영', bizNo: '105-87-09404',
    mailOrderNo: '0977', address: '경기도 파주시 문발로 475 (주)중앙아트제이앤에이뮤직',
    tel: '1661-0504', fax: '070-8270-0150', hours: '09:00~18:00',
    csEmail: 'cs@joongangart.com', email: 'finance@joongangart.com', privacyOfficer: '',
    shopUrl: 'https://joongangart.co.kr/',
    partUrl: 'https://joongangart.kr/partpractice/partpractice.html',
    banks: '기업 296-055823-04-015\n신한 100-023-017736\n국민 049701-04-053707\n우리 1005-902-916457\n예금주 (주)중앙아트 제이앤에이뮤직',
  });
  useEffect(() => { Object.assign(ROLE_RATE, roleRate); }, [roleRate]);   /* 요율 기본값 — 다음에 권리자를 적을 때부터. 이미 적은 곡은 그대로 */
  const upSite = (k, v) => setSite((p) => ({ ...p, [k]: v }));
  const [pays, setPays] = useKept('set.pays', [
    { k: 'card', n: '신용·체크카드', on: true, d: '전 카드사 · 할부 가능' },
    { k: 'bank', n: '실시간 계좌이체', on: true, d: '수수료 없음' },
    { k: 'kakao', n: '카카오페이', on: true, d: '간편결제' },
    { k: 'naver', n: '네이버페이', on: true, d: '간편결제' },
    /* 12/21 추가 — 토스페이(대표님 요청), PayPal(고객 화면에는 이미 있었으나 이 목록에 빠져 있었음) */
    { k: 'toss', n: '토스페이', on: true, d: '간편결제' },
    { k: 'paypal', n: 'PayPal', on: true, d: '해외 결제 · 해외 카드 (PayPal 별도 계약)' },
  ]);

  return (
    <>
      <AdNote page>
        <Settings size={14} />
        <span>
          <b>여기서 정한 값은 모든 악보에 한꺼번에 적용됩니다.</b>{' '}
          곡 하나만 다르게 하시려면 해당 악보의 수정 화면에서 조정하세요.
        </span>
      </AdNote>

      <div className="ad-pol">
        <div className="ad-poltabs">
          <div className="ad-poltabs-h">설정 항목</div>
          {TABS.map((x) => (
            <button key={x.k} data-on={t === x.k ? '1' : '0'} onClick={() => setT(x.k)}>{x.n}</button>
          ))}
        </div>

        <div>
          {t === 'site' && (
            <div className="ad-panel" style={{ margin: 0 }}>
              <div className="ad-ph"><div><b>사업자 · 고객센터</b>
                <span>푸터 · 주문서 · 개인정보처리방침 · 유출 통지문에 같은 값이 쓰입니다</span></div></div>
              <div className="ad-pb">
                {[['상호', 'company'], ['대표자', 'ceo'], ['사업자등록번호', 'bizNo'],
                  ['통신판매업 신고', 'mailOrderNo'], ['주소', 'address'],
                  ['고객센터 전화', 'tel'], ['팩스', 'fax'], ['운영 시간', 'hours'],
                  ['고객 문의 메일', 'csEmail'], ['정산·세금 메일', 'email'],
                  ['실물 쇼핑몰 주소', 'shopUrl'], ['파트연습실 주소', 'partUrl']].map(([lb, k]) => (
                  <div className="ad-row" key={k}>
                    <span className="ad-lb">{lb}</span>
                    <input className="ad-in" value={site[k]} onChange={(e) => upSite(k, e.target.value)} />
                  </div>
                ))}
                <div className="ad-row">
                  <span className="ad-lb">개인정보<br />보호책임자<em>*</em><Tip><b>개인정보처리방침에 반드시 들어가야 하는 항목입니다.</b>{' '}
                      소규모 사업자는 대표자가 겸임할 수 있습니다. 개인정보 대응 문서 3장 참고.</Tip></span>
                  <div>
                    <input className="ad-in" value={site.privacyOfficer}
                      placeholder="성명 · 직책 · 연락처 — 아직 지정되지 않았습니다"
                      onChange={(e) => upSite('privacyOfficer', e.target.value)} />
                  </div>
                </div>
                <div className="ad-row">
                  <span className="ad-lb">입금 계좌<Tip>한 줄에 하나씩. 푸터 BANK 영역에 그대로 나옵니다.</Tip></span>
                  <div>
                    <textarea className="ad-in" style={{ minHeight: 110 }} value={site.banks}
                      onChange={(e) => upSite('banks', e.target.value)} />
                  </div>
                </div>
              </div>
            </div>
          )}

          {t === 'pay' && (
            <div className="ad-panel" style={{ margin: 0 }}>
              <div className="ad-ph"><div><b>결제 수단</b>
                <span>결제창에 보여줄 수단과 순서 · PG사 계약에 있는 수단만 켤 수 있습니다</span></div></div>
              <div className="ad-pb">
                <div className="ad-picks">
                  {pays.map((x, i) => (
                    <div className="ad-pick" key={x.n} data-off={x.on ? '0' : '1'}>
                      <span className="ad-pick-n">{String(i + 1).padStart(2, '0')}</span>
                      <AdPayIc k={x.k} />
                      <b>{x.n}</b><span>{x.d}</span>
                      <button className="ad-tog" style={{ marginLeft: 'auto' }} data-on={x.on ? '1' : '0'}
                        onClick={() => setPays((p) => p.map((y, j) => (j === i ? { ...y, on: !y.on } : y)))}
                        aria-label={x.on ? `${x.n} 끄기` : `${x.n} 켜기`} />
                    </div>
                  ))}
                </div>
                <HintMore>
                  <b>가상계좌(무통장)는 넣지 않았습니다.</b> 수수료가 <b>건당 300~400원</b>이라,
                  낱곡 1,000원짜리를 한 부만 사면 수수료율이 30~40%가 됩니다. 팔수록 손해가 나는 구간이 생깁니다.
                  교회 재정부 요청이 많으면 <b>최소 결제금액을 걸고</b> 나중에 여실 수 있습니다.
                </HintMore>
              </div>
            </div>
          )}

          {t === 'wm' && (
            <div className="ad-panel" style={{ margin: 0 }}>
              <div className="ad-ph"><div><b>워터마크 문구</b>
                <span>모든 악보 상단에 한 줄로 자동 삽입 · 올릴 때 위 여백을 검사합니다</span></div></div>
              <div className="ad-pb">
                <div className="ad-row">
                  <span className="ad-lb">문구 형식<Tip><b>{'{주문번호}'} {'{구매자명}'} {'{부수}'} {'{구매일}'} {'{회차}'}</b>를
                      넣으시면 주문 정보로 자동 치환됩니다.
                      <b>{'{교회명}'}은 뺐습니다</b> — 교회명을 받지 않기로 했습니다(2026.11 회의).</Tip></span>
                  <div>
                    <textarea className="ad-in" rows={2} value={wm}
                      onChange={(e) => setWm(e.target.value)} />
                  </div>
                </div>
                <div className="ad-row">
                  <span className="ad-lb">미리보기</span>
                  <div className="ad-wmpv" data-pos={cfg.wmPos}>
                    {/* 12/20 한 줄 — 위 여백이 좁은 악보에서 제목을 덮지 않게. 기록: 두 줄 */}
                    중앙아트 J&amp;A MUSIC · 주문 20261111-0000012 · 1회차 · 김도윤님 24부 인쇄 허용 · 재배포 및 초과 인쇄 금지
                  </div>
                </div>
                <div className="ad-row">
                  <span className="ad-lb">위치 · 크기</span>
                  <SegPick opts={['상단 중앙', '상단 왼쪽', '상단 오른쪽']} init={cfg.wmPos}
                    onPick={(v) => setAdCfg({ wmPos: v })} />
                </div>
              </div>
            </div>
          )}

          {t === 'share' && (
            <div className="ad-panel" style={{ margin: 0 }}>
              <div className="ad-ph"><div><b>공유 미리보기</b>
                <span>곡 링크를 카카오톡 · 문자로 보냈을 때 받는 분 화면에 보이는 카드입니다</span></div></div>
              <div className="ad-pb">
                <AdNote>
                  <AlertCircle size={14} />
                  <span>
                    <b>교회에서는 “이 곡 어떠세요?” 하고 링크를 주고받습니다.</b>{' '}
                    그 링크가 곡명 · 편곡자 · 편성과 함께 보여야 눌러 봅니다. 주소만 덩그러니 오면 지나칩니다.
                    공유되는 것은 <b>곡 소개와 공개된 미리보기 면까지</b>입니다 — 산 악보 파일은 따로 닫힌 주소라 섞이지 않습니다.
                  </span>
                </AdNote>
                <div className="ad-home" style={{ gridTemplateColumns: 'minmax(0,1fr) 320px', marginTop: 'var(--s3)' }}>
                  <div>
                    <div className="ad-row">
                      <span className="ad-lb">사이트 이름</span>
                      <input className="ad-in" value={og.site} onChange={(e) => setOg({ ...og, site: e.target.value })} />
                    </div>
                    <div className="ad-row">
                      <span className="ad-lb">설명에 넣을 것<Tip>곡명 아래 한 줄에 들어갑니다. 카카오톡은 두 줄까지 보이므로 넷을 넘기지 않는 쪽을 권합니다.</Tip></span>
                      <div className="ad-qk-l">
                        {['곡집', '편곡자', '편성', '난이도', '반주', '가격'].map((f) => (
                          <button key={f} className="ad-qk-b" data-on={og.fields.includes(f) ? '1' : '0'}
                            onClick={() => setOg({ ...og, fields: og.fields.includes(f) ? og.fields.filter((x) => x !== f) : [...og.fields, f] })}>
                            {og.fields.includes(f) && <Check size={11} />}{f}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="ad-row">
                      <span className="ad-lb">이미지</span>
                      <div>
                        <SegPick opts={['악보 1면', '곡집 표지', '기본 이미지']} init={og.img}
                          onPick={(v) => setOg({ ...og, img: v })} />
                        <em className="ad-hint">
                          {og.img === '악보 1면' ? '추천 — 받는 분이 어떤 악보인지 바로 압니다. 공개 면만 쓰고 “미리보기” 표시를 붙입니다.'
                            : og.img === '곡집 표지' ? '곡집이 없는 낱곡은 악보 1면으로 나갑니다.'
                            : '모든 곡이 같은 그림으로 나갑니다 — 곡을 구분하기 어렵습니다.'}
                        </em>
                      </div>
                    </div>
                    <div className="ad-row">
                      <span className="ad-lb">곡집 · 분류 페이지</span>
                      <input className="ad-in" value={og.tail} onChange={(e) => setOg({ ...og, tail: e.target.value })} />
                    </div>
                  </div>
                  {/* 미리보기 */}
                  <div className="ad-og">
                    <div className="ad-og-k">카카오톡에서는 이렇게 보입니다</div>
                    <div className="ad-og-card">
                      <div className="ad-og-img" data-k={og.img}>
                        {og.img === '기본 이미지' ? <b>{og.site}</b> : og.img === '곡집 표지' ? <b>중앙성가 52</b> : <i>미리보기</i>}
                      </div>
                      <div className="ad-og-tx">
                        <b>사랑한다 말하시네</b>
                        <span>{og.fields.map((f) => ({ 곡집: '중앙성가 52집', 편곡자: 'arr. 진선미', 편성: 'SATB', 난이도: '보통', 반주: '반주', 가격: '1부 1,000원' }[f])).join(' · ') || og.tail}</span>
                        <em>sheet.joongangart.co.kr</em>
                      </div>
                    </div>
                    <em className="ad-hint" style={{ marginTop: 8 }}>
                      카카오는 한 번 읽은 카드를 한동안 기억합니다. 바꾼 뒤 예전 모양이 보이면
                      카카오 공유 디버거에서 캐시를 지우시면 됩니다.
                    </em>
                  </div>
                </div>
              </div>
            </div>
          )}

          {t === 'pdf' && (
            <>
            <div className="ad-panel" style={{ margin: 0 }}>
              <div className="ad-ph"><div><b>발급 PDF 암호</b>
                <span>받은 파일이 밖으로 새도 열리지 않게 합니다</span></div></div>
              <div className="ad-pb">
                <AdNote>
                  <Lock size={14} />
                  <span>
                    <b>카페24 비밀번호는 쓸 수 없습니다.</b> 비밀번호는 되돌릴 수 없게 저장되어 카페24도 원문을 모릅니다.
                    대신 <b>구매자가 이미 알고 있는 값</b>을 암호로 씁니다 — 악보함과 발급 안내 메일에 같이 적어 드리므로
                    따로 외우실 필요가 없고, 파일마다 암호가 달라집니다.
                  </span>
                </AdNote>
                <div className="ad-row">
                  <span className="ad-lb">암호 걸기</span>
                  <CheckTog init={pdfOn} onPick={setPdfOn}>다운로드하는 PDF에 여는 암호를 겁니다</CheckTog>
                </div>
                <div className="ad-row" data-off={pdfOn ? '0' : '1'}>
                  <span className="ad-lb">암호 규칙</span>
                  <div>
                    {!pdfOn && <em className="ad-hint">암호 걸기를 켜시면 고르실 수 있습니다.</em>}
                    <div className="ad-seg">
                      {['주문마다 무작위 6자리', '휴대폰 뒤 4자리', '구매자가 직접 정함'].map((v) => (
                        <button key={v} data-on={pdfPw === v ? '1' : '0'} disabled={!pdfOn}
                          onClick={() => setPdfPw(v)}>{v}</button>
                      ))}
                    </div>
                    <em className="ad-hint">
                      {pdfPw === '주문마다 무작위 6자리'
                        ? '추천 — 주문마다 서버가 정합니다. 고객은 악보함 · 주문 내역 · 다운로드 창 · 주문 메일에서 바로 보고, 운영은 주문 상세에서 봅니다(전화 문의 응대)'
                        : pdfPw === '휴대폰 뒤 4자리'
                        ? '알림톡을 쓰시면 번호를 받으므로 가능합니다. 번호가 없는 분께는 주문번호 방식으로 나갑니다'
                        : '구매자가 결제 화면에서 직접 정합니다. 잊어버리면 악보함에서 다시 받아야 합니다'}
                    </em>
                  </div>
                </div>
                <div className="ad-row">
                  <span className="ad-lb">인쇄 · 복사</span>
                  <div>
                    <CheckTog init disabled={!pdfOn} onPick={(v) => !v && adToast(
                      '인쇄를 막으면 구입하신 부수만큼 뽑으실 수 없습니다 — 정책 DL-06에 어긋납니다')}>
                      인쇄는 허용합니다 (구입하신 부수만큼 뽑으셔야 하므로)</CheckTog>
                    <CheckTog init disabled={!pdfOn} onPick={(v) => !v && adToast(
                      '글자 복사를 열면 악보를 그대로 옮겨 쓸 수 있게 됩니다 — 권하지 않습니다')}>
                      글자 복사와 편집은 막습니다</CheckTog>
                  </div>
                </div>
                <AdBox>
                  <b>암호는 워터마크를 대신하지 않습니다</b>
                  <p>암호는 <b>남이 못 열게</b> 하고, 워터마크는 <b>누구 것인지 남깁니다.</b>{' '}
                    암호는 구매자가 풀어서 다시 저장할 수 있으므로, 두 가지를 함께 써야 합니다.</p>
                </AdBox>
              </div>
            </div>

            <div className="ad-panel">
              <div className="ad-ph"><div><b>여러 곡 묶어 받기</b>
                <span>여러 곡을 한 번에 인쇄할 때 씁니다</span></div></div>
              <div className="ad-pb">
                <div className="ad-row">
                  <span className="ad-lb">묶어 받기</span>
                  <CheckTog init={mergeOn} onPick={setMergeOn}>악보함에서 여러 곡을 골라 <b>한 PDF로</b> 받을 수 있게 합니다</CheckTog>
                </div>
                <div className="ad-row" data-off={mergeOn ? '0' : '1'}>
                  <span className="ad-lb">묶음 표지</span>
                  <CheckTog init disabled={!mergeOn} onPick={(v) => adToast(v
                    ? '묶어 받기 창에서 목록 장이 기본으로 켜집니다'
                    : '목록 장을 기본으로 끕니다 — 고객이 받는 창에서 다시 켤 수 있습니다')}>
                    맨 앞에 <b>수록 곡 목록</b> 한 장을 기본으로 넣습니다
                    (고객이 받는 창에서 끌 수 있습니다)</CheckTog>
                </div>
                <div className="ad-row" data-off={mergeOn ? '0' : '1'}>
                  <span className="ad-lb">한 번에 최대</span>
                  <div className="ad-seg">
                    {['10곡', '20곡', '제한 없음'].map((v) => (
                      <button key={v} data-on={cfg.mergeMax === v ? '1' : '0'} disabled={!mergeOn}
                        onClick={() => setAdCfg({ mergeMax: v })}>{v}</button>
                    ))}
                  </div>
                </div>
                <em className="ad-hint">
                  묶어도 <b>워터마크와 발급 기록은 곡마다 따로</b> 남습니다. 곡별 판매 부수와 저작권료 정산은 그대로 맞습니다.
                </em>
              </div>
            </div>

            <div className="ad-panel">
              <div className="ad-ph"><div><b>최소 구매 부수 기본값</b>
                <span>새로 등록하는 악보에 처음 들어가는 값입니다</span></div></div>
              <div className="ad-pb">
                <div className="ad-row">
                  <span className="ad-lb">기본값</span>
                  <div>
                    <div className="ad-seg">
                      {[1, 5, 10].map((v) => (
                        <button key={v} data-on={minQ === v ? '1' : '0'} onClick={() => setMinQ(v)}>
                          {v === 1 ? '제한 없음' : `${v}부`}
                        </button>
                      ))}
                    </div>
                    <em className="ad-hint">
                      곡마다 다르게 하시려면 <b>악보 등록 &gt; 판매 설정</b>에서 그 곡만 바꾸시면 됩니다.
                      여기 값은 <b>앞으로 등록할 악보</b>에만 적용되고, 이미 올린 악보는 그대로 둡니다.
                    </em>
                  </div>
                </div>
                <AdBox>
                  <b>최소 부수를 두면 좋은 곳</b>
                  <p>칸타타처럼 <b>성가대 전체가 부르는 곡</b>입니다. 한 부만 사서 복사하는 것을 막고,
                    낱곡 1,000원짜리 단건 주문에서 결제 수수료 비중이 커지는 것도 줄여 줍니다.
                    다만 <b>반주곡 · 독주곡은 한 부만 필요</b>하므로 제한을 두지 마세요.</p>
                </AdBox>
              </div>
            </div>

            <div className="ad-panel">
              <div className="ad-ph"><div><b>저작권료 요율</b>
                <span>역할마다 다릅니다 · 새 악보에 처음 들어가는 값</span></div></div>
              <div className="ad-pb">
                <AdNote>
                  <Coins size={14} />
                  <span>
                    <b>작곡과 편곡은 요율이 다릅니다.</b> 여기서 정한 값이 악보를 등록할 때 자동으로 들어가고,
                    계약이 다른 곡은 <b>악보 등록 &gt; 권리자</b>에서 그 곡만 고치시면 됩니다.
                    지급액은 <b>그 곡 판매액 × 그 사람 요율</b>로 계산합니다.
                  </span>
                </AdNote>
                {ROLES.map((r) => (
                  <div className="ad-row" key={r}>
                    <span className="ad-lb">{r}</span>
                    <div>
                      <div className="ad-money" style={{ maxWidth: 130 }}>
                        <input className="ad-in" value={roleRate[r]} inputMode="numeric"
                          onChange={(e) => setRoleRate((q) => ({ ...q,
                            [r]: Math.min(100, Number(e.target.value.replace(/\D/g, '')) || 0) }))} />
                        <span>%</span>
                      </div>
                    </div>
                  </div>
                ))}
                <div className="ad-row">
                  <span className="ad-lb">보기</span>
                  <em className="ad-hint" style={{ margin: 0 }}>
                    1,000원짜리 곡이 100부 팔리면(판매액 100,000원) —
                    작곡 <b>{won(1000 * roleRate['작곡'])}</b> · 편곡 <b>{won(1000 * roleRate['편곡'])}</b>,
                    합계 <b>{won(1000 * (roleRate['작곡'] + roleRate['편곡']))}</b>이 나갑니다.
                  </em>
                </div>
                <AdBox>
                  <b>계약서를 먼저 확인하세요</b>
                  <p>여기 값은 <b>임시로 넣어 둔 것</b>입니다. 변호사 자문 때 계약서와 함께 확정하시고,
                    곡집마다 다르면 그 곡집의 곡들만 따로 고치시면 됩니다.</p>
                </AdBox>
              </div>
            </div>
            </>
          )}

          {t === 'file' && (
            <div className="ad-panel" style={{ margin: 0 }}>
              <div className="ad-ph"><div><b>업로드 파일 규격</b>
                <span>등록 시 자동으로 검사합니다</span></div></div>
              <div className="ad-pb">
                <table className="ad-tbl">
                  <thead><tr><th>항목</th><th style={{ width: 150 }}>기준</th>
                    <th className="c" style={{ width: 90 }}>위반 시</th></tr></thead>
                  <tbody>
                    <tr><td>최대 용량</td><td>20 MB</td><td className="c">거부</td></tr>
                    <tr><td>최대 면수</td><td>30면</td><td className="c">경고</td></tr>
                    <tr><td>최소 해상도</td><td>150 dpi</td><td className="c">거부</td></tr>
                    <tr><td>위 여백(워터마크 자리)</td><td>9.5 mm</td><td className="c">경고</td></tr>
                    <tr><td>올리는 파일의 암호</td><td>허용 안 함</td><td className="c">거부</td></tr>
                  </tbody>
                </table>
                <div className="ad-row">
                  <span className="ad-lb">미리보기 면</span>
                  <div className="ad-seg">
                    {['1면', '1~2면'].map((v) => (
                      <button key={v} data-on={pv === v ? '1' : '0'} onClick={() => setPv(v)}>{v}</button>
                    ))}
                  </div>
                </div>
                <div className="ad-row">
                  <span />
                  <HintMore style={{ margin: 0 }}>
                    모든 악보의 기본값입니다. 총보처럼 1면이 표지·편성표인 곡은
                    <b> 악보 수정 &gt; 미리보기 면</b>에서 곡마다 따로 정하면 그쪽이 우선합니다.
                  </HintMore>
                </div>
              </div>
            </div>
          )}

          {t === 'watch' && (
            <div className="ad-panel" style={{ margin: 0 }}>
              <div className="ad-ph"><div><b>이상 감지 기준</b>
                <span>지금 기준으로 <b>{DOWNLOADS.filter((d) => dlFlag(d, cfg)).length}건</b>이 표시됩니다 —
                  바꾸시면 다운로드 이력 판정이 바로 다시 매겨집니다</span></div></div>
              <div className="ad-pb">
                <div className="ad-row">
                  <span className="ad-lb">다운로드 횟수<Tip>구입 부수와 상관없이 한 주문의 한 곡을 이 횟수보다 많이 받으면 표시됩니다.</Tip></span>
                  <div>
                    <SegPick opts={['3회', '5회', '10회']} init={`${cfg.watchMax}회`}
                      onPick={(v) => setAdCfg({ watchMax: Number(String(v).replace(/\D/g, '')) })} />
                  </div>
                </div>
                <div className="ad-row">
                  <span className="ad-lb">접속 지역 수<Tip>단원들이 각자 집에서 받는 경우도 있어 너무 낮게 잡으면 정상 주문이 걸립니다.</Tip></span>
                  <div>
                    <SegPick opts={['3곳', '5곳', '10곳']} init={`${cfg.watchPlaces}곳`}
                      onPick={(v) => setAdCfg({ watchPlaces: Number(String(v).replace(/\D/g, '')) })} />
                  </div>
                </div>
                <div className="ad-row">
                  <span className="ad-lb">알림</span>
                  <div>
                    <CheckTog init={cfg.watchMail} onPick={(v) => setAdCfg({ watchMail: v })}>
                      주의 표시가 뜨면 cs@joongangart.com으로 메일을 보냅니다
                    </CheckTog>
                  </div>
                </div>
              </div>
            </div>
          )}

          {t === 'link' && (
            <div className="ad-panel" style={{ margin: 0 }}>
              <div className="ad-ph"><div><b>외부 연동 상태</b>
                <span>문제가 생기면 판매가 중단됩니다</span></div></div>
              <div className="ad-pb">
                {[
                  ['카페24 회원 인증', '정상', '마지막 자동 갱신 2시간마다 · 리프레시 토큰 14일 — 갱신이 실패하면 할 일 T-01(긴급)'],
                  ['KG이니시스 결제', '정상', `가맹점 joongangart_sheet · 마지막 결제 ${demoKo(2026, 11, 14)} 08:52`],
                  ['악보 파일 저장소', '정상', `사용량 4.2GB / 50GB · 백업 ${demoKo(2026, 11, 14)} 04:00`],
                  ['주문 안내 메일', '정상', '최근 7일 발송 142건 · 실패 0건'],
                  ['카페24 게시판 (푸터 공지·문의·후기)', '정상', '기존 쇼핑몰 게시판의 최근 글 6건을 가져옵니다 · 1시간마다'],
                ].map(([n, st, d]) => (
                  <div className="ad-link" key={n}>
                    <span className="ad-st" data-s="정상">{st}</span>
                    <div><b>{n}</b><em>{d}</em></div>
                    <button className="ad-bt ad-bt-sm" onClick={(e) => { const b = e.currentTarget; b.textContent = '확인 중…'; b.disabled = true;
                      setTimeout(() => { b.textContent = '방금 확인 · 정상'; adToast(`${n} — 정상 연결을 확인했습니다`); }, 700); }}>지금 확인</button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {t === 'staff' && (
            <div className="ad-panel" style={{ margin: 0 }}>
              <div className="ad-ph">
                <div><b>담당자</b><span>쓰는 중 {staff.filter((x) => x.st === 'active').length}명{staff.some((x) => x.st === 'invited') ? ` · 초대함 ${staff.filter((x) => x.st === 'invited').length}명` : ''}</span></div>
                {AD_ROLE === 'owner' && <button className="ad-bt ad-bt-p" onClick={() => setInv({ n: '', id: '', role: 'manager' })}><Plus size={13} /> 담당자 초대</button>}
              </div>
              {AD_ROLE !== 'owner' ? (
                <div className="ad-pb"><p className="ad-hint">담당자 초대 · 권한 변경은 <b>전체 권한</b> 담당자만 할 수 있습니다.</p></div>
              ) : (
                <>
                  {inv && (
                    <div className="ad-inv">
                      <div className="ad-inv-f">
                        <label><span>이름</span><input className="ad-in" value={inv.n} placeholder="예) 김성가" autoFocus onChange={(e) => setInv({ ...inv, n: e.target.value })} /></label>
                        <label><span>이메일</span><input className="ad-in" value={inv.id} placeholder="회사 메일을 권합니다" onChange={(e) => setInv({ ...inv, id: e.target.value })} /></label>
                      </div>
                      <div className="ad-inv-r" role="radiogroup" aria-label="권한">
                        {[['manager', '악보 등록 · 주문 조회', '악보 올리기 · 주문 보기 · 재발급 · PDF 암호 보기'], ['viewer', '조회만', '보기만 합니다. 바꾸는 버튼이 없습니다'], ['owner', '전체 권한', '환불 · 저작권료 정산 · 담당자 관리까지']].map(([k, t2, d]) => (
                          <button key={k} role="radio" aria-checked={inv.role === k} data-on={inv.role === k ? '1' : '0'} onClick={() => setInv({ ...inv, role: k })}><b>{t2}</b><em>{d}</em></button>
                        ))}
                      </div>
                      {staff.some((x) => x.id.toLowerCase() === inv.id.trim().toLowerCase()) && <p className="ad-inv-e">이미 등록된 이메일입니다 — 아래 목록에서 「다시 보내기」를 써 주세요</p>}
                      <div className="ad-inv-b">
                        <p>받은 분은 메일의 링크(72시간 · 한 번만)에서 <b>비밀번호를 직접 정하고</b> 바로 들어옵니다. 비밀번호는 누구에게도 보이지 않습니다.</p>
                        <button className="ad-bt" onClick={() => setInv(null)}>닫기</button>
                        <button className="ad-bt ad-bt-p" disabled={!inv.n.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(inv.id.trim()) || staff.some((x) => x.id.toLowerCase() === inv.id.trim().toLowerCase())}
                          onClick={() => { setStaff((p) => [...p, { n: inv.n.trim(), id: inv.id.trim().toLowerCase(), role: inv.role, st: 'invited', last: '접속 전', exp: '72시간 뒤까지' }]); adToast(`${inv.n.trim()} 님께 초대 메일을 보냈습니다`); setInv(null); }}>
                          <Mail size={13} /> 초대 메일 보내기</button>
                      </div>
                    </div>
                  )}
                  <table className="ad-tbl">
                    <thead><tr><th style={{ width: 120 }}>이름</th><th>이메일</th>
                      <th style={{ width: 205 }}>권한</th>
                      <th style={{ width: 140 }}>상태</th>
                      <th className="c" style={{ width: 120 }}>마지막 접속</th>
                      <th className="c" style={{ width: 210 }}>관리</th></tr></thead>
                    <tbody>
                      {staff.map((x, i) => {
                        const put = (v) => setStaff((p) => p.map((y, j) => (j === i ? { ...y, ...v } : y)));
                        const stName = { active: '쓰는 중', invited: '초대함', disabled: '사용 중지' }[x.st];
                        return (
                          <tr key={x.id} data-st={x.st}>
                            <td className="ad-tt">{x.n}{x.me && <em className="ad-me-tag">나</em>}</td>
                            <td className="ad-code">{x.id}</td>
                            <td>{x.me || x.st === 'disabled' ? AD_ROLE_NAME[x.role] : (
                              <select className="ad-in ad-in-sm" value={x.role} aria-label={`${x.n} 권한`}
                                onChange={(e) => { put({ role: e.target.value }); adToast(x.st === 'active' ? `${x.n} 님 권한을 바꿨습니다 — 열려 있던 로그인은 끊기고, 다시 로그인하면 새 권한이 적용됩니다` : `${x.n} 님 권한을 바꿨습니다`); }}>
                                <option value="manager">악보 등록 · 주문 조회</option><option value="viewer">조회만</option><option value="owner">전체 권한</option>
                              </select>)}</td>
                            <td><span className="ad-st-inv"><span className="ad-st" data-s={stName}>{stName}</span>{x.st === 'invited' && <em>{x.exp}</em>}</span></td>
                            <td className="c ad-code">{x.last}</td>
                            <td className="c ad-staff-acts">{x.me ? <span className="ad-hint">본인 권한은 다른 전체 권한 담당자가 바꿉니다</span>
                              : x.st === 'invited' ? (<>
                                <button className="ad-bt ad-bt-sm" onClick={() => { put({ exp: '72시간 뒤까지' }); adToast('초대 메일을 다시 보냈습니다 — 이전 링크는 더 이상 열리지 않습니다'); }}>다시 보내기</button>
                                <button className="ad-bt ad-bt-sm" onClick={() => { setStaff((p) => p.filter((_, j) => j !== i)); adToast('초대를 취소했습니다'); }}>초대 취소</button></>)
                              : x.st === 'active' ? (<>
                                <button className="ad-bt ad-bt-sm" onClick={() => adToast(`${x.n} 님께 비밀번호 재설정 메일을 보냈습니다`)}>비밀번호 재설정</button>
                                <button className="ad-bt ad-bt-sm ad-bt-d" onClick={() => { put({ st: 'disabled' }); adToast(`${x.n} 님을 사용 중지했습니다 — 바로 로그아웃되고 다시 들어올 수 없습니다`); }}>사용 중지</button></>)
                              : <button className="ad-bt ad-bt-sm" onClick={() => { put({ st: 'active' }); adToast(`${x.n} 님을 다시 쓰도록 했습니다`); }}>다시 쓰기</button>}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  <div className="ad-pb" style={{ paddingTop: 0 }}>
                    <HintMore>
                      <b>가입 화면은 없습니다.</b> 전체 권한 담당자가 여기서 초대하면, 받은 분이 메일 링크에서 비밀번호를 정하고 들어옵니다.
                      권한을 바꾸거나 사용 중지하면 그분의 로그인은 <b>바로</b> 끊깁니다. 한 번이라도 쓴 분은 작업 기록이 남아 있어 지우지 않고 「사용 중지」로 둡니다.
                      환불과 저작권료 정산은 전체 권한에서만 가능하니, 직원에게는 「악보 등록 · 주문 조회」를 권합니다.
                    </HintMore>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="ad-save">
        <div className="ad-save-l"><AlertCircle size={14} />모든 악보에 적용되는 값입니다.</div>
        <div className="ad-save-r">
          <button className="ad-bt" onClick={() => adRevert()}>되돌리기</button>
          <button className="ad-bt ad-bt-p" onClick={() => adToast(AD_SAVED)}><Check size={13} /> 저장</button>
        </div>
      </div>
    </>
  );
}

/* ══════════ 대시보드 ══════════ */
/* 기간 버튼(오늘 · 이번 주 · 이번 달 · 올해)에 따라 카드 숫자가 같이 바뀝니다.
   버튼은 눌리는데 숫자가 그대로였습니다 (2026.11 수정). */
/* 기간 표시는 오늘 기준으로 — 12/22 전에는 11월 14일에 고정돼 있어 위 시각과 어긋났습니다(숫자는 시안 예시) */
const AD_D = (() => {
  const n = adNow(); const f = (d) => `${d.getMonth() + 1}월 ${d.getDate()}일`;
  const mon = new Date(n); mon.setDate(n.getDate() - ((n.getDay() + 6) % 7));
  return { today: `${f(n)} (${'일월화수목금토'[n.getDay()]})`, week: `${f(mon)} ~ ${f(n)}`, month: `${n.getMonth() + 1}월 1일 ~ ${f(n)}`, year: `1월 1일 ~ ${f(n)}` };
})();
const DASH_RANGE = {
  '오늘': {
    sale: { period: AD_D.today, v: '106,000원', d: '+12%', base: '어제 95,000원' },
    down: { period: AD_D.today, v: '148회', d: '-6%', base: '어제 158회' },
    ord: { v: '7건', d: '+2', base: '어제 5건' },
    newN: '오늘 신규 등록 1개',
  },
  '이번 주': {
    sale: { period: AD_D.week, v: '438,000원', d: '+5%', base: '지난주 같은 기간 417,000원' },
    down: { period: AD_D.week, v: '1,053회', d: '-4%', base: '직전 7일 1,097회' },
    ord: { v: '38건', d: '+4', base: '지난주 같은 기간 34건' },
    newN: '이번 주 신규 등록 2개',
  },
  '이번 달': {
    sale: { period: AD_D.month, v: '1,428,000원', d: '+8%', base: '지난달 같은 기간 1,322,000원' },
    down: { period: AD_D.month, v: '2,186회', d: '+3%', base: '지난달 같은 기간 2,122회' },
    ord: { v: '84건', d: '+9', base: '지난달 같은 기간 75건' },
    newN: '이번 달 신규 등록 3개',
  },
  '올해': {
    sale: { period: AD_D.year, v: '16,742,000원', d: '+21%', base: '지난해 같은 기간 13,836,000원' },
    down: { period: AD_D.year, v: '24,910회', d: '+18%', base: '지난해 같은 기간 21,110회' },
    ord: { v: '971건', d: '+152', base: '지난해 같은 기간 819건' },
    newN: '올해 신규 등록 27개',
  },
};
/* ══════════ 홈 — 확인할 일 한 줄 ══════════
   12/19: 홈 맨 위 「오늘 할 일」 목록(12/15)은 알림 판과 같은 내용을 두 번 보여 주어, 할 일이 있을 때만 한 줄로 줄였습니다.
   누르면 알림 판(할 일 탭)이 열립니다. 0건이면 이 줄은 없습니다. 긴급은 이 줄이 아니라 화면 맨 위 붉은 띠로 알립니다. */
/* 할 일 — 12/22: 한 줄 요약 + 「모두 보기」를, 누르면 바로 그 일로 가는 칸으로 바꿨습니다(두 번 누르던 것을 한 번으로).
   기록: 12/19에는 알림 판과 내용이 겹쳐 한 줄로 줄였음. 규칙(T-01~T-07) · 권한 · 0건이면 안 보임은 그대로 */
function TodoLine() {
  const { mine } = useTodos();
  const list = mine.filter((t) => !t.urgent);
  if (!list.length) return <p className="ad-do-0">지금 처리할 일이 없습니다.</p>;
  return (
    <div className="ad-do" role="group" aria-label="처리할 일">
      {list.map((t) => (
        <button key={t.id} data-warn={t.warn ? '1' : '0'} onClick={() => todoGo(t)}>
          <i>{t.n}</i><b>{t.short}</b><span>{t.warn ? `${t.days}일이 지났습니다. 먼저 봐 주세요` : t.desc.split(' — ')[0]}</span>
        </button>
      ))}
    </div>
  );
}

/* ══════════ 긴급 띠 — 모든 관리자 화면 맨 위 ══════════
   판매나 로그인이 멈추는 일만(T-01 · T-02). 닫을 수 없고, 해결되면 다음에 셀 때 사라집니다.
   조회만 권한도 봅니다 — 처리 버튼 대신 「전체 권한 담당자에게 알려 주세요」 */
function UrgentBand() {
  const { urgent } = useTodos();
  if (!urgent.length) return null;
  return (
    <div className="ad-urgent" role="alert">
      {urgent.slice(0, 2).map((t) => (
        <div key={t.id} className="ad-urgent-i">
          <AlertTriangle size={15} />
          <span><b>{t.title}</b>{t.desc && <em>{t.desc}</em>}</span>
          {t.act.includes(AD_ROLE)
            ? <button onClick={() => todoGo(t)}>{t.btn}<ChevronRight size={13} /></button>
            : <i>전체 권한 담당자에게 알려 주세요</i>}
        </div>
      ))}
      {urgent.length > 2 && <div className="ad-urgent-more">긴급한 일 {urgent.length - 2}건이 더 있습니다 — 알림 판에서 보세요</div>}
    </div>
  );
}

function Dash({ go }) {
  const nw = adNow(); const hm = `${String(nw.getHours()).padStart(2, '0')}:${String(nw.getMinutes()).padStart(2, '0')}`;
  const [range, setRange] = useState('이번 달');
  const r = DASH_RANGE[range] || DASH_RANGE['이번 달'];
  const onSale = SCORES.filter((x) => x.st === '판매중').length;
  const minus = /^-/.test(r.sale.d);
  const base = { 오늘: '어제', '이번 주': '지난주 이맘때', '이번 달': '지난달 이맘때', 올해: '지난해 이맘때' }[range];
  /* 최근 여섯 달 — 이번 달까지. 숫자는 시안 예시, 달 이름은 오늘 기준 */
  const months = [1180000, 1245000, 1560000, 1710000, 1980000, 1428000].map((v, i, a) => {
    const d = new Date(nw.getFullYear(), nw.getMonth() - (a.length - 1 - i), 1);
    return { n: `${d.getMonth() + 1}월`, v, c: i === a.length - 1 ? 'var(--pt)' : '#B8C3E6' };
  });
  /* 다음 절기 — 고객 홈의 절기 칸과 같은 날짜 */
  const season = [['부활절', 2027, 3, 28], ['성탄절', 2026, 12, 25], ['성탄절', 2027, 12, 25]]
    .map(([k, y, m, d]) => ({ k, at: new Date(y, m - 1, d) }))
    .filter((x) => x.at - nw > 14 * DAY_MS).sort((a, b) => a.at - b.at)[0];
  const weeks = season ? Math.floor((season.at - nw) / DAY_MS / 7) : 0;
  return (
    <>
      <TodoLine />
      <div className="ad-hd">
        <div>
          <h2>{range} 매출이 {base}보다 <mark data-d={minus ? '1' : '0'}>{r.sale.d.replace(/[+-]/, '')} {minus ? '줄었습니다' : '늘었습니다'}</mark></h2>
          <p>{r.sale.period}, 오늘 {hm} 기준. 매시 정각에 갱신되고 환불은 한 시간쯤 늦게 반영됩니다.</p>
        </div>
        <div className="ad-seg">
          {['오늘', '이번 주', '이번 달', '올해'].map((x) => (
            <button key={x} data-on={range === x ? '1' : '0'} onClick={() => setRange(x)}>{x}</button>
          ))}
        </div>
      </div>

      <div className="ad-sales">
        <div className="ad-sales-l">
          <b>{r.sale.v}</b><em>{r.sale.base}</em>
          <dl>
            <div><dt>주문</dt><dd>{r.ord.v}</dd><dd data-d={/^-/.test(r.ord.d) ? '1' : '0'}>{r.ord.d}</dd></div>
            <div><dt>다운로드</dt><dd>{r.down.v}</dd><dd data-d={/^-/.test(r.down.d) ? '1' : '0'}>{r.down.d}</dd></div>
            <div><dt>판매 중인 악보</dt><dd>{onSale}개</dd><dd /></div>
          </dl>
        </div>
        <div className="ad-sales-r">
          <h3>최근 여섯 달 매출</h3>
          <AdBars dir="v" unit="" fmt={(v) => (v / 10000).toFixed(0) + '만'} data={months}
            note={`${nw.getMonth() + 1}월은 ${nw.getDate()}일까지의 금액입니다.`} />
        </div>
      </div>

      <div className="ad-half">
        <div>
          <h3>무엇이 팔렸나요</h3>
          <p>최근 30일, 분류별 매출</p>
          <AdBars dir="h" unit="원"
            data={[{ n: '찬양곡', v: 842000 }, { n: '성가곡(일반)', v: 591000 },
              { n: '오케스트레이션', v: 318000 }, { n: '피아노', v: 142000 }, { n: '기악', v: 87000 }]} />
        </div>
        {season && (
          <div className="ad-next">
            <h3>{season.k}까지 {weeks}주</h3>
            <p>{season.at.getFullYear()}년 {season.at.getMonth() + 1}월 {season.at.getDate()}일입니다. 기획전과 배너를 미리 확인해 두세요.</p>
            <div><button className="ad-bt ad-bt-p" onClick={() => adGo('colls')}>기획전 보기</button><button className="ad-bt" onClick={() => adGo('home')}>홈 편성 보기</button></div>
          </div>
        )}
      </div>

      <div className="ad-panel">
        <div className="ad-ph">
          <div><b>최근 등록한 악보</b><span>최근 30일, 등록일 순</span></div>
          <button className="ad-bt ad-bt-p" onClick={() => go('scores')}>
            <Plus size={13} /> 악보 등록
          </button>
        </div>
        <table className="ad-tbl">
          <thead>
            <tr><th style={{ width: 96 }}>상품코드</th><th>곡명</th>
              <th className="c" style={{ width: 88 }}>상태</th>
              <th className="r" style={{ width: 100 }}>다운로드<br /><i className="ad-th-s">누적</i></th>
              <th className="r" style={{ width: 116 }}>매출<br /><i className="ad-th-s">누적</i></th></tr>
          </thead>
          <tbody>
            {SCORES.slice(0, 4).map((x) => (
              <tr key={x.code}>
                <td className="ad-code">{x.code}</td>
                <td><div className="ad-tt">{x.t}</div><div className="ad-tsub">{x.b || '낱곡'}</div></td>
                <td className="c"><span className="ad-st" data-s={x.st}>{x.st}</span></td>
                <td className="r">{x.dl.toLocaleString()}회</td>
                <td className="r" style={{ fontWeight: 600 }}>{won(x.rev)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}


/* ══════════ 회원 ══════════
   회원 정보의 출처는 쇼핑몰(카페24) 계정입니다. 여기서는 고치지 않고 확인만 합니다.
   이름 · 이메일은 가려서 보여주고, 펼쳐 볼 때는 사유를 남깁니다 — 개인정보 열람 기록(접속 기록 1년 보관). */
const MEMBERS = demoDates([
  { id: 'c24-0192837', name: '김도윤', email: 'christian123@gmail.com', linked: '2026-08-26', last: '2026-11-14 09:12', orders: 6, amt: 118000, dl: 9, st: '정상' },
  { id: 'c24-0187420', name: '박서준', email: 'sjpark.choir@naver.com', linked: '2026-08-27', last: '2026-11-14 08:50', orders: 3, amt: 64000, dl: 3, st: '정상' },
  { id: 'c24-0201554', name: '이하은', email: 'haeun.lee@daum.net', linked: '2026-09-04', last: '2026-11-10 21:04', orders: 2, amt: 36000, dl: 1, st: '정상' },
  { id: 'c24-0166301', name: '정하늘', email: 'sky.jung@gmail.com', linked: '2026-08-29', last: '2026-11-13 22:07', orders: 4, amt: 52000, dl: 31, st: '관찰' },
  { id: 'c24-0178812', name: '최민서', email: 'minseo.c@kakao.com', linked: '2026-09-13', last: '2026-11-10 14:31', orders: 1, amt: 20000, dl: 0, st: '정상' },
  { id: 'c24-0155023', name: '한지우', email: 'jiwoo.han@naver.com', linked: '2026-09-01', last: '2026-11-13 15:48', orders: 2, amt: 36000, dl: 9, st: '정상' },
  { id: 'c24-0149977', name: '오세훈', email: 'shoh1976@gmail.com', linked: '2026-09-07', last: '2026-10-23 10:02', orders: 1, amt: 24000, dl: 2, st: '연동 해제' },
  { id: 'c24-0132206', name: '윤가람', email: 'garam.y@daum.net', linked: '2026-08-26', last: '2026-10-04 19:40', orders: 2, amt: 40000, dl: 2, st: '쇼핑몰 탈퇴' },
]);

function Members() {
  const [f, setF] = useState('전체');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(null);
  const [shown, setShown] = useState({});
  const [ask, setAsk] = useState(null);
  const [why, setWhy] = useState('고객 문의 응대');
  const [logs, setLogs] = useState([
    { t: demoDates('2026-11-13 16:02'), who: '운영 담당 (박지은)', target: '정하늘', why: '이상 다운로드 확인' },
  ]);
  const cnt = (k) => (k === '전체' ? MEMBERS.length : MEMBERS.filter((m) => m.st === k).length);
  const rows = MEMBERS.filter((m) => (f === '전체' || m.st === f) &&
    (!q.trim() || m.name.includes(q.trim()) || m.email.includes(q.trim()) || m.id.includes(q.trim())));
  const reveal = (m) => {
    setShown({ ...shown, [m.id]: true });
    const d = adNow(); const pad = (n) => String(n).padStart(2, '0');
    setLogs([{ t: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`,
      who: '전체 권한 (대표)', target: m.name, why }, ...logs]);
    setAsk(null);
  };
  const cur = open && MEMBERS.find((m) => m.id === open);

  return (
    <>
      <AdNote page>
        <AlertCircle size={14} />
        <span>
          <b>회원 정보는 중앙아트 쇼핑몰 계정에서 옵니다.</b>{' '}
          이름 · 이메일은 여기서 고치지 않습니다. 고객이 쇼핑몰에서 바꾸면 다음 로그인 때 반영됩니다.
        </span>
      </AdNote>

      <div className="ad-panel">
        <div className="ad-ph">
          <div><b>연동 회원 {MEMBERS.length}명</b><span>쇼핑몰 계정으로 처음 연결한 순 · 이름 · 이메일은 가려서 표시</span></div>
          <input className="ad-in ad-mem-q" value={q} onChange={(e) => setQ(e.target.value)}
            placeholder="이름 · 이메일 · 회원번호" aria-label="회원 검색" />
        </div>
        <div className="ad-mem-f">
          <div className="ad-seg">
            {['전체', '정상', '관찰', '연동 해제', '쇼핑몰 탈퇴'].map((k) => (
              <button key={k} data-on={f === k ? '1' : '0'} onClick={() => setF(k)}>{k} {cnt(k)}</button>
            ))}
          </div>
        </div>
        <table className="ad-tbl">
          <thead>
            <tr>
              <th style={{ width: 120 }}>쇼핑몰 회원번호</th><th style={{ width: 90 }}>이름</th>
              <th>이메일</th><th className="c" style={{ width: 96 }}>연결한 날</th>
              <th className="c" style={{ width: 128 }}>최근 로그인</th>
              <th className="r" style={{ width: 120 }}>구매</th>
              <th className="c" style={{ width: 70 }}>다운로드</th>
              <th className="c" style={{ width: 104 }}>상태</th>
              <th className="c" style={{ width: 156 }}>동작</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((m) => (
              <tr key={m.id} {...rowGo(() => setOpen(m.id), '회원 보기')}>
                <td className="ad-code">{m.id}</td>
                <td className="ad-nw">{shown[m.id] ? m.name : maskName(m.name)}</td>
                <td>{shown[m.id] ? m.email : maskMail(m.email)}</td>
                <td className="c">{m.linked.slice(2).replace(/-/g, '.')}</td>
                <td className="c" style={{ color: 'var(--tx3)' }}>{m.last.slice(5)}</td>
                <td className="r">{m.orders}건 · <b>{won(m.amt)}</b></td>
                <td className="c">{m.dl}회</td>
                <td className="c"><span className="ad-st" data-s={m.st}>{m.st}</span></td>
                <td className="c">
                  <div className="ad-acts">
                    <button className="ad-bt ad-bt-sm" onClick={() => setOpen(m.id)}>보기</button>
                    {!shown[m.id] && (
                      <button className="ad-bt ad-bt-sm" onClick={() => setAsk(m)} title="사유를 남기고 가린 정보를 펼칩니다">펼치기</button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={9} className="c" style={{ padding: 40, color: 'var(--tx3)' }}>조건에 맞는 회원이 없습니다.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="ad-panel">
        <div className="ad-ph">
          <div><b>개인정보 열람 기록</b><span>가린 정보를 펼친 기록입니다 · 1년 보관 · 지울 수 없습니다</span></div>
        </div>
        <table className="ad-tbl">
          <thead><tr><th style={{ width: 150 }}>시각</th><th style={{ width: 180 }}>담당자</th><th style={{ width: 110 }}>대상</th><th>사유</th></tr></thead>
          <tbody>
            {logs.map((l, i) => (
              <tr key={i}><td className="ad-code">{l.t}</td><td>{l.who}</td><td>{maskName(l.target)}</td><td>{l.why}</td></tr>
            ))}
          </tbody>
        </table>
      </div>

      {ask && (
        <div className="ad-veil" onClick={() => setAsk(null)}>
          <div className="ad-modal" onClick={(e) => e.stopPropagation()}>
            <div className="ad-modal-h">
              <div><b>가린 정보 펼치기</b><span>{maskName(ask.name)} · {ask.id}</span></div>
              <button onClick={() => setAsk(null)} aria-label="닫기"><X size={17} /></button>
            </div>
            <div className="ad-modal-b">
              <AdBox>
                <b>펼친 기록이 남습니다</b>
                <p>누가, 언제, 어떤 사유로 펼쳤는지 열람 기록에 남고 1년간 보관됩니다. 필요한 경우에만 펼쳐 주세요.</p>
              </AdBox>
              <div className="ad-row">
                <span className="ad-lb">사유<em>*</em></span>
                <div className="ad-seg">
                  {['고객 문의 응대', '환불 처리', '이상 다운로드 확인', '세금계산서 발행'].map((r) => (
                    <button key={r} data-on={why === r ? '1' : '0'} onClick={() => setWhy(r)}>{r}</button>
                  ))}
                </div>
              </div>
              <p className="ad-mnote">운영 담당 권한에서는 펼칠 수 없고, 전체 권한만 가능합니다.</p>
            </div>
            <div className="ad-modal-f">
              <button className="ad-bt" onClick={() => setAsk(null)}>취소</button>
              <button className="ad-bt ad-bt-p" onClick={() => reveal(ask)}>사유 남기고 펼치기</button>
            </div>
          </div>
        </div>
      )}

      {cur && (
        <div className="ad-veil" onClick={() => setOpen(null)}>
          <div className="ad-modal" onClick={(e) => e.stopPropagation()}>
            <div className="ad-modal-h">
              <div><b>{shown[cur.id] ? cur.name : maskName(cur.name)}</b><span>{cur.id} · <span className="ad-st" data-s={cur.st}>{cur.st}</span></span></div>
              <button onClick={() => setOpen(null)} aria-label="닫기"><X size={17} /></button>
            </div>
            <div className="ad-modal-b">
              <dl className="ad-mspec">
                <div><dt>이메일</dt><dd>{shown[cur.id] ? cur.email : maskMail(cur.email)}</dd></div>
                <div><dt>연결한 날</dt><dd>{cur.linked}</dd></div>
                <div><dt>최근 로그인</dt><dd>{cur.last}</dd></div>
                <div><dt>구매</dt><dd>{cur.orders}건 · {won(cur.amt)} · 다운로드 {cur.dl}회</dd></div>
              </dl>
              <div className="ad-mem-h">동의 내역</div>
              <table className="ad-tbl ad-mem-agree">
                <tbody>
                  {['디지털 악보 서비스 이용약관', '개인정보 수집 · 이용 동의', '악보 이용 범위'].map((t) => (
                    <tr key={t}><td>{t}</td><td className="c" style={{ width: 92 }}>2027.01 판</td><td className="c" style={{ width: 96 }}>{cur.linked.slice(2).replace(/-/g, '.')}</td></tr>
                  ))}
                </tbody>
              </table>
              {cur.st === '연동 해제' && (
                <AdBox data-k="warn">
                  <b>고객이 연동을 해제했습니다</b>
                  <p>이름 · 이메일은 지웠고, 계약 · 결제 기록만 법정 보존용으로 따로 보관 중입니다(5년). 문의 응대 외 용도로 쓰지 않습니다.</p>
                </AdBox>
              )}
              {cur.st === '쇼핑몰 탈퇴' && (
                <AdBox data-k="warn">
                  <b>쇼핑몰에서 탈퇴한 계정입니다</b>
                  <p>더 이상 로그인할 수 없습니다. 탈퇴 전 구매한 악보를 어떻게 할지는 정책 확정 전입니다(기본 정책서 M-05).</p>
                </AdBox>
              )}
              {cur.st === '관찰' && (
                <AdBox data-k="warn">
                  <b>이상 다운로드 기준을 넘었습니다</b>
                  <p>다운로드 이력에서 접속 위치와 기기를 확인해 주세요. 회원을 막는 기능은 두지 않고, 연락으로 해결합니다.</p>
                </AdBox>
              )}
              <p className="ad-mnote">주문과 다운로드 상세는 <b>주문 › 주문 · 다운로드 이력</b>에서 회원번호로 찾을 수 있습니다.</p>
            </div>
            <div className="ad-modal-f">
              <button className="ad-bt" onClick={() => setOpen(null)}>닫기</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}


/* ══════════ 관리자 로그인 ══════════ */
function AdminLogin({ onOk }) {
  const [id, setId] = useState('');
  const [pw, setPw] = useState('');
  const [show, setShow] = useState(false);
  const [keep, setKeep] = useState(false);
  const [err, setErr] = useState('');
  const [tries, setTries] = useState(0);
  const [busy, setBusy] = useState(false);

  function submit() {
    if (!id.trim()) { setErr('아이디를 입력해 주세요.'); return; }
    if (!pw.trim()) { setErr('비밀번호를 입력해 주세요.'); return; }
    if (id.trim() !== ADMIN_ID || pw !== ADMIN_PW) {
      const n = tries + 1; setTries(n);
      setErr(n >= 3
        ? `아이디 또는 비밀번호가 맞지 않습니다. (${n}회 실패 · 5회 실패 시 30분간 잠깁니다)`
        : '아이디 또는 비밀번호가 맞지 않습니다.');
      return;
    }
    setErr(''); setBusy(true);
    setTimeout(onOk, 700);
  }

  return (
    <div className="al">
      <style>{CSS}</style>

      <div className="al-box">
        <div className="al-brand">
          <Logo size={38} />
          <div><b>중앙아트 <em className="adm-tag">관리자</em></b><span>DIGITAL SHEET MUSIC</span></div>
        </div>

        <h1>관리자 로그인</h1>
        <p className="al-sub">
          고객용 쇼핑몰 계정과는 <b>별도의 관리자 계정</b>을 사용합니다.
        </p>

        <label className="al-lb" htmlFor="aid">아이디</label>
        <input id="aid" className="al-in" value={id} placeholder="관리자 이메일" autoFocus
          autoComplete="username" onChange={(e) => { setId(e.target.value); setErr(''); }}
          onKeyDown={(e) => e.key === 'Enter' && submit()} />

        <label className="al-lb" htmlFor="apw">비밀번호</label>
        <div className="al-pw">
          <input id="apw" className="al-in" type={show ? 'text' : 'password'} value={pw}
            placeholder="비밀번호" autoComplete="current-password"
            onChange={(e) => { setPw(e.target.value); setErr(''); }}
            onKeyDown={(e) => e.key === 'Enter' && submit()} />
          <button type="button" onClick={() => setShow(!show)}
            aria-label={show ? '비밀번호 숨기기' : '비밀번호 보기'}>
            {show ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        </div>

        {err && <div className="al-err"><AlertTriangle size={13} /> {err}</div>}

        <button className="al-keep" data-on={keep ? '1' : '0'} onClick={() => setKeep(!keep)}
          aria-pressed={keep}>
          <i>{keep && <Check size={14} strokeWidth={3.5} />}</i>
          <span>이 컴퓨터에서 7일간 로그인 유지</span>
          <em>공용 컴퓨터에서는 사용하지 마세요</em>
        </button>

        <button className="al-go" onClick={submit} disabled={busy}>
          {busy ? '확인 중…' : '로그인'}
        </button>

        <div className="al-sec">
          <b><Lock size={12} /> 이 화면은 이렇게 지켜집니다</b>
          <ul>
            <li><b>접속 기록</b> — 언제 어디서 로그인했는지 모두 남습니다</li>
            <li><b>낯선 곳에서 접속하면</b> 등록된 메일로 알림이 갑니다</li>
            <li><b>환불과 정산</b>은 전체 권한을 가진 담당자만 볼 수 있습니다</li>
            <li>5회 실패하면 30분간 잠깁니다</li>
          </ul>
        </div>

        <div className="al-test">
          <b>시연용 계정</b>
          {ADMIN_ID} · {ADMIN_PW}
          <button onClick={() => { setId(ADMIN_ID); setPw(ADMIN_PW); setErr(''); }}>자동 입력</button>
        </div>
      </div>

      <p className="al-foot">
        (주)중앙아트 제이앤에이뮤직 · 접속 기록이 남습니다<br />
        {/* 12/19 — 재설정 메일 흐름이 생겨 바꿈. 기록: 「비밀번호를 잊으셨다면 개발 담당자에게 문의해 주세요.」 */}
        비밀번호를 잊으셨다면 전체 권한 담당자에게 <b>재설정 메일</b>을 요청해 주세요.
      </p>
    </div>
  );
}

/* ══════════ 비밀번호 정하기 — 초대 · 재설정 링크 (A-06, 12/19) ══════════
   가입 화면은 없습니다. 메일의 1회용 링크(72시간)로만 들어옵니다. 서버: GET · POST /api/admin/v1/auth/invite
   시연: admin.html#/invite?t=아무값 (초대) · ?t=reset (재설정) · ?t=expired (기간 지남) */
function AdminInvite({ onOk }) {
  const t = (() => { try { return new URLSearchParams(window.location.hash.split('?')[1] || '').get('t') || ''; } catch (e) { return ''; } })();
  const info = t === 'expired' ? null : { kind: t === 'reset' ? 'reset' : 'invite', name: '김성가', email: 'ch***@joongangart.com', id: 'choir', role: 'viewer', by: '안진영' };
  const [pw, setPw] = useState(''); const [pw2, setPw2] = useState(''); const [show, setShow] = useState(false); const [busy, setBusy] = useState(false);
  const rules = [
    ['10자 이상', pw.length >= 10],
    ['영문과 숫자를 함께', /[A-Za-z]/.test(pw) && /\d/.test(pw)],
    ['이메일 아이디가 들어가지 않게', !!pw && !(info && pw.toLowerCase().includes(info.id))],
  ];
  const ok = rules.every((r) => r[1]) && pw === pw2;
  return (
    <div className="al">
      <style>{CSS}</style>
      <div className="al-box">
        <div className="al-brand">
          <Logo size={38} />
          <div><b>중앙아트 <em className="adm-tag">관리자</em></b><span>DIGITAL SHEET MUSIC</span></div>
        </div>
        {!info ? (
          <>
            <h1>링크를 쓸 수 없습니다</h1>
            <p className="al-sub">기간(72시간)이 지났거나, 이미 쓴 링크이거나, 새 링크가 나가 이 링크는 닫혔습니다.<br /><b>전체 권한 담당자에게 다시 보내 달라고</b> 해 주세요.</p>
            <button className="al-go" onClick={() => { try { window.location.hash = ''; } catch (e) { /* */ } window.location.reload(); }}>로그인 화면으로</button>
          </>
        ) : (
          <>
            <h1>{info.kind === 'invite' ? '비밀번호를 정해 주세요' : '새 비밀번호를 정해 주세요'}</h1>
            <p className="al-sub">{info.kind === 'invite'
              ? <><b>{info.by}</b> 님이 <b>{info.name}</b> 님을 <b>{AD_ROLE_NAME[info.role]}</b> 권한으로 초대했습니다. 정한 비밀번호로 바로 들어갑니다.</>
              : <>비밀번호를 새로 정하면 다른 곳에 열려 있던 로그인은 모두 끊깁니다.</>}</p>
            <label className="al-lb">아이디</label>
            <input className="al-in" value={info.email} readOnly aria-readonly="true" style={{ marginBottom: 18, background: '#F4F5F8' }} />
            <label className="al-lb" htmlFor="npw">비밀번호</label>
            <div className="al-pw">
              <input id="npw" className="al-in" type={show ? 'text' : 'password'} value={pw} autoFocus autoComplete="new-password" onChange={(e) => setPw(e.target.value)} />
              <button type="button" onClick={() => setShow(!show)} aria-label={show ? '비밀번호 숨기기' : '비밀번호 보기'}>{show ? <EyeOff size={16} /> : <Eye size={16} />}</button>
            </div>
            <ul className="al-rules">{rules.map(([k, v]) => <li key={k} data-ok={v ? '1' : '0'}><Check size={12} strokeWidth={3} />{k}</li>)}</ul>
            <label className="al-lb" htmlFor="npw2">비밀번호 확인</label>
            <input id="npw2" className="al-in" type={show ? 'text' : 'password'} value={pw2} autoComplete="new-password" onChange={(e) => setPw2(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && ok && (setBusy(true), setTimeout(onOk, 600))} />
            {pw2 && pw !== pw2 && <div className="al-err"><AlertTriangle size={13} /> 두 비밀번호가 다릅니다.</div>}
            <button className="al-go" disabled={!ok || busy} onClick={() => { setBusy(true); setTimeout(onOk, 600); }} style={{ marginTop: 14 }}>
              {busy ? '저장 중…' : info.kind === 'invite' ? '비밀번호 정하고 들어가기' : '새 비밀번호로 들어가기'}
            </button>
            <p className="al-sub" style={{ marginTop: 14, marginBottom: 0, fontSize: 12 }}>이 링크는 한 번만 쓸 수 있습니다. 요청한 적이 없다면 이 창을 닫아 주세요.</p>
          </>
        )}
      </div>
    </div>
  );
}

/* ══════════ 알림 판 — 할 일 · 소식 ══════════
   12/19: 「긴급 · 처리 필요 · 안내」 한 목록(12/15 전)을 두 탭으로. 종 배지는 할 일 종류 수만 셉니다(소식은 탭에 점). */
function Alerts({ open, onClose, go }) {
  const { mine } = useTodos();
  const [tab, setTab] = useState(open === 'news' ? 'news' : 'todo');
  const [, bump] = useReducer((x) => x + 1, 0);
  useEffect(() => { if (open) setTab(open === 'news' ? 'news' : 'todo'); }, [open]);
  if (!open) return null;
  const unread = NEWS.filter((n) => !NEWS_READ.has(n.id)).length;
  return (
    <>
      <div className="ad-alveil" onClick={onClose} />
      <div className="ad-al" role="dialog" aria-label="알림">
        <div className="ad-al-h">
          <b>알림</b>
          <button onClick={onClose} aria-label="닫기"><X size={16} /></button>
        </div>
        <div className="ad-al-tabs" role="tablist">
          <button role="tab" data-on={tab === 'todo' ? '1' : '0'} onClick={() => setTab('todo')}>할 일 <span>{mine.length}</span></button>
          <button role="tab" data-on={tab === 'news' ? '1' : '0'} onClick={() => setTab('news')}>소식 {unread > 0 && <i className="ad-al-dot" aria-label={`안 읽은 소식 ${unread}건`} />}</button>
        </div>
        <div className="ad-al-b">
          {tab === 'todo' && (AD_ROLE === 'viewer'
            ? <p className="ad-al-empty">조회만 권한에는 할 일이 표시되지 않습니다. 긴급한 일은 화면 맨 위 붉은 띠로 알려 드립니다.</p>
            : mine.length === 0
              ? <p className="ad-al-empty ok"><Check size={15} /> 처리할 일이 없습니다.</p>
              : mine.map((t) => (
                <button className="ad-al-i" key={t.id} onClick={() => { todoGo(t); onClose(); }}>
                  <span className="ad-al-d" data-g={t.urgent ? '긴급' : t.warn ? '처리 필요' : '할 일'} />
                  <span className="ad-al-x">
                    <b>{t.title}</b>
                    <em>{t.desc}</em>
                    <i>{t.id}{t.act.includes(AD_ROLE) ? '' : ' · 보기만 할 수 있습니다'}</i>
                  </span>
                  <ChevronRight size={14} />
                </button>
              )))}
          {tab === 'news' && NEWS.map((n) => (
            <button className="ad-al-i" key={n.id} data-read={NEWS_READ.has(n.id) ? '1' : '0'}
              onClick={() => { NEWS_READ.add(n.id); bump(); go(n.go); onClose(); }}>
              <span className="ad-al-d" data-g={NEWS_READ.has(n.id) ? '읽음' : '안내'} />
              <span className="ad-al-x"><b>{n.t}</b><em>{n.d}</em><i>{n.at}</i></span>
              <ChevronRight size={14} />
            </button>
          ))}
        </div>
        <div className="ad-al-f">
          {tab === 'todo'
            ? <span>할 일은 <b>처리하면 저절로 사라집니다</b> · 화면을 열 때와 5분마다 새로 셉니다</span>
            : <><span>소식은 30일 동안 보관합니다</span>
              <button onClick={() => { NEWS.forEach((n) => NEWS_READ.add(n.id)); bump(); }} disabled={!unread}>모두 읽음</button></>}
        </div>
      </div>
    </>
  );
}

export default function AdminConsole() {
  /* 되돌리기 — 지금 화면을 처음 상태로 다시 그립니다 */
  const [rev, setRev] = useState(0);
  useEffect(() => { const on = () => setRev((v) => v + 1); window.addEventListener('ad-revert', on); return () => window.removeEventListener('ad-revert', on); }, []);
  const [authed, setAuthed] = useState(false);
  /* 초대 · 비밀번호 재설정 메일의 링크 — admin.html#/invite?t=… 로 열리면 비밀번호 정하기 화면 (A-06, 12/19) */
  const [invite, setInvite] = useState(() => { try { return /^#\/invite/.test(window.location.hash); } catch (e) { return false; } });
  const [alerts, setAlerts] = useState(false);   /* false | 'todo' | 'news' */
  useEffect(() => { const on = (e) => setAlerts(e.detail || 'todo'); window.addEventListener('ad-alerts', on); return () => window.removeEventListener('ad-alerts', on); }, []);
  const todos = useTodos(); const navTodos = todos.mine;
  const [nav, setNav] = useState('dash');
  const [mode, setMode] = useState('list');
  const [editCode, setEditCode] = useState(null);
  const [heroEdit, setHeroEdit] = useState(false);
  const [heroInit, setHeroInit] = useState(null);
  /* 위 검색칸 — 상세 기획서 D-00: 주문번호 모양이면 주문 관리로, 아니면 악보 목록으로.
     그동안 글자만 들어가고 아무 데도 가지 않았습니다 (2026.11 수정). */
  const [q, setQ] = useState('');
  const [found, setFound] = useState('');   /* 목록으로 들고 갈 검색어 */
  const topSearch = () => {
    const v = q.trim();
    if (!v) { adToast('찾으실 곡명이나 주문번호를 적어 주세요'); return; }
    const isOrder = /^\d{8}-?\d{0,7}$/.test(v.replace(/\s/g, ''));
    setMode('list');
    setFound(v);
    if (isOrder) {
      const hit = ORDERS.filter((o) => (o.no + o.t + o.who).includes(v)).length;
      setNav('orders');
      adToast(hit ? `주문 ${hit}건을 찾았습니다 — ‘${v}’` : `‘${v}’에 맞는 주문이 없습니다`);
    } else {
      const hit = SCORES.filter((x) => (x.t + x.code + (x.b || '')).toLowerCase().includes(v.toLowerCase()));
      setNav('scores');
      adToast(hit.length ? `악보 ${hit.length}곡을 찾았습니다 — ‘${v}’` : `‘${v}’에 맞는 악보가 없습니다`);
    }
    window.scrollTo?.({ top: 0 });
  };

  const cur = navOf(nav);
  const help = useAdHelp();
  /* 펼침은 한 번에 하나 — 지금 있는 큰 메뉴만 펼칩니다. 그 큰 메뉴를 다시 누르면 접기만 합니다 */
  const [folded, setFolded] = useState(false);
  const goMenu = (k) => { setHeroEdit(false); setNav(k); setMode('list'); window.scrollTo?.({ top: 0 }); };
  useEffect(() => { setFolded(false); }, [cur.k]);
  const editing = nav === 'scores' && mode === 'edit';
  const go = (k) => { setNav(k); setMode(k === 'scores' ? 'edit' : 'list'); window.scrollTo?.({ top: 0 }); };
  useEffect(() => {
    const on = (e) => { setHeroEdit(false); setNav(e.detail); setMode('list'); window.scrollTo?.({ top: 0 }); };
    window.addEventListener('ad-go', on); return () => window.removeEventListener('ad-go', on);
  }, []);
  const draftBack = AD_SCORE_DRAFT && !(nav === 'scores' && mode === 'edit' && !editCode);

  /* 좁은 화면의 가로 메뉴 띠 — 고른 메뉴가 띠 밖에 있으면 보이는 자리로 당겨 옵니다 */
  useEffect(() => {
    const el = document.querySelector('.ad-nav .ad-g-h[data-in="1"]');
    if (el && el.scrollIntoView && window.innerWidth <= 900) el.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [nav]);

  if (invite && !authed) return <AdminInvite onOk={() => { try { window.history.replaceState(null, '', window.location.pathname); } catch (e) { /* 미리보기 */ } setInvite(false); setAuthed(true); }} />;
  if (!authed) return <AdminLogin onOk={() => setAuthed(true)} />;

  return (
    <div className="ad">
      <style>{CSS}</style>
      <Alerts open={alerts} onClose={() => setAlerts(false)} go={go} />

      <aside className="ad-side">
        {/* 로고 = 관리자 홈(대시보드). 고객 사이트로 나가지 않습니다 — 관리 중에 실수로 화면을 떠나지 않게 */}
        <button className="ad-brand" onClick={() => { setNav('dash'); setMode('list'); window.scrollTo?.({ top: 0 }); }}
          aria-label="관리자 홈으로" title="홈으로">
          <Logo size={30} />
          <div><b>중앙아트 <em className="adm-tag">관리자</em></b><span>DIGITAL SHEET MUSIC</span></div>
        </button>
        <nav className="ad-nav">
          {NAV.map((n) => {
            const multi = n.tabs.length > 1;
            const here = cur.k === n.k;
            const open = multi && here && !folded;
            const Bd = ({ v }) => (v ? <em title={`처리할 일 ${v}건`} aria-label={`처리할 일 ${v}건`}>{v}</em> : null);
            const sum = n.k === 'dash' ? 0 : n.tabs.reduce((a, [k]) => a + navBadge(navTodos, k), 0);
            return (
              <div key={n.k} className="ad-g" data-open={open ? '1' : '0'}>
                <button className="ad-g-h" data-k={multi ? undefined : n.tabs[0][0]} data-in={here ? '1' : '0'}
                  data-on={here && !open ? '1' : '0'} aria-expanded={multi ? open : undefined}
                  onClick={() => {
                    /* 다른 큰 메뉴: 그 메뉴의 첫 하위 메뉴로 가면서 펼칩니다. 지금 큰 메뉴: 접기 / 펼치기만 */
                    if (!here) { goMenu(n.tabs[0][0]); return; }
                    if (multi) setFolded(!folded);
                  }}>
                  <n.i size={16} /> <span>{n.n}</span>
                  {(!multi || !open) && <Bd v={sum} />}
                  {multi && <ChevronDown size={14} className="ad-g-c" />}
                </button>
                {multi && open && (
                  <div className="ad-sub">
                    {n.tabs.map(([k, t], i) => (
                      <button key={k} data-k={k} data-on={nav === k ? '1' : '0'} onClick={() => goMenu(k)}>
                        <span>{t}</span><Bd v={navBadge(navTodos, k)} />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </nav>
        <div className="ad-me">
          <i>안</i>
          <div><b>안진영</b><span>대표 · 전체 권한</span></div>
        </div>
      </aside>

      <AdToast />
      {draftBack && (
        <button className="ad-draft" onClick={() => { setNav('scores'); setEditCode(null); setMode('edit'); window.scrollTo?.({ top: 0 }); }}>
          <ChevronLeft size={14} /> 작성 중인 악보로 돌아가기{AD_SCORE_DRAFT.d.title ? ` · ${AD_SCORE_DRAFT.d.title}` : ''}
        </button>
      )}
      <div className="ad-main" key={rev}>
        <header className="ad-top">
          <div className="ad-crumb">
            <b>{cur.n}</b>
            {cur.tabs.length > 1 && !editing && <><ChevronRight size={13} /><span>{tabName(nav)}</span></>}
            {editing && <><ChevronRight size={13} /><span>{editCode ? `악보 수정 · ${editCode}` : '악보 등록'}</span></>}
          </div>
          <div className="ad-topr">
            <div className="ad-srch">
              <Search size={13} color="#8C8C8C" />
              <input value={q} onChange={(e) => setQ(e.target.value)} aria-label="곡명 · 주문번호 검색"
                onKeyDown={(e) => { if (e.key === 'Enter') topSearch(); }}
                placeholder="곡명 · 주문번호 검색 후 Enter" />
              {q && <button className="ad-srch-x" onClick={() => setQ('')} aria-label="지우기"><X size={12} /></button>}
            </div>
            <button className="ad-help-b" data-on={help.on ? '1' : '0'} aria-pressed={help.on}
              title={help.on ? '화면 맨 위 안내를 모두 숨깁니다' : '닫았던 안내까지 모두 다시 보여 줍니다'}
              onClick={() => { AD_HELP.on = !AD_HELP.on; if (AD_HELP.on) AD_HELP.hid.clear(); helpSave(); }}>
              <HelpCircle size={14} /><span>안내 {help.on ? '켬' : '끔'}</span>
            </button>
            <button className="ad-ico" aria-label={`알림 — 할 일 ${todos.mine.length}건`}
              onClick={() => setAlerts('todo')}>
              <Bell size={15} />{todos.mine.length > 0 && <em>{todos.mine.length > 9 ? '9+' : todos.mine.length}</em>}
            </button>
            <button className="ad-ico" aria-label="로그아웃" title="로그아웃"
              onClick={() => setAuthed(false)}><LogOut size={15} /></button>
          </div>
        </header>

        <UrgentBand />
        <div className="ad-body">
          {cur.tabs.length > 1 && !editing && !heroEdit && (
            <div className="ad-msub" aria-label={`${cur.n} 하위 메뉴`}>
              {cur.tabs.map(([k, n]) => (
                <button key={k} data-k={k} aria-current={nav === k ? 'page' : undefined} data-on={nav === k ? '1' : '0'}
                  onClick={() => goMenu(k)}>{n}</button>
              ))}
            </div>
          )}
          {nav === 'dash' && <Dash go={go} />}
          {nav === 'scores' && (mode === 'list'
            ? <ScoreList q0={found} onNew={() => { setEditCode(null); setMode('edit'); }}
                onEdit={(c) => { setEditCode(c); setMode('edit'); }} />
            : <ScoreEditor onList={() => setMode('list')} editCode={editCode} />)}
          {nav === 'books' && <BookAdmin />}
          {nav === 'colls' && <CollAdmin />}
          {nav === 'cats' && <CatAdmin />}
          {nav === 'orders' && <Orders q0={found} onClearQ={() => setFound('')} />}
          {nav === 'home' && (heroEdit
            ? <HeroAdmin onBack={() => setHeroEdit(false)} initEdit={heroInit} />
            : <HomeEditor onHero={(id) => { setHeroInit(id || null); setHeroEdit(true); }} />)}
          {nav === 'menu' && <MenuAdmin />}
          {nav === 'guide' && <GuideEditor />}
          {nav === 'policy' && <PolicyEditor />}
          {nav === 'downloads' && <Downloads />}
          {nav === 'settle' && <Settle />}
          {nav === 'royalty' && <Royalty />}
          {nav === 'members' && <Members />}
          {nav === 'settings' && <SettingsPage />}
        </div>
      </div>
    </div>
  );
}
