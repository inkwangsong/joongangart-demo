import { useState, useEffect, useRef, useMemo, createContext, useContext, useId } from 'react';
import {
  Search, ShoppingCart, Heart, Menu, AlertTriangle, ChevronUp, ChevronDown, ChevronLeft, ChevronRight,
  X, Check, Download, Printer, Play, Pause, Headphones, FolderOpen,
  Lock, Minus, Plus, Mic, HelpCircle, Camera, Receipt,
  User, LogOut, Volume2, Share2, Link2,
  BookOpen, FileText, Copy,
  SkipBack, SkipForward, Music, Music2, Users, Drum, Guitar, Piano, Sparkles, House, LayoutGrid, ExternalLink,
  CreditCard, Landmark, Wallet, Globe,
} from 'lucide-react';
import { PRODUCTS, peopleOf } from '../src/products.mjs';
import { COLL_SEED } from '../src/collections-seed.mjs';
import { partName, midiOf, isHigh, voiceName } from '../lib/range.mjs';
import { COLL_KINDS, collHead, collState, collLoad, recoLoad, recoPick } from '../lib/collections.mjs';

/* ── 오늘 날짜 ──
   12/19부터 실제 오늘 날짜를 씁니다(고정 시연일 없음). 12/19 전 기록: 시연 기준일은 2026년 11월 14일이었습니다 — 관리자 시안의 adNow()와 같은 날 — 오픈 시점에 가장 가까운 장면이라서(2026.11).
   D-day · 절기 블록 · 추천 검색어 · 베스트 집계 기간이 모두 이 날짜를 따릅니다.
   12/19: 홈 시안 전환 버튼 옆의 「시연 기준일 2026. 11. 14」 표시는 뺐습니다(인광님 의견) — 날짜 자체는 그대로 씁니다.
   주소에 ?today=2026-11-09 처럼 붙이면 그 날짜로, ?today=real 이면 실제 오늘로 봅니다. 실제 서비스에서는 쓰지 않습니다. */
const DEMO_TODAY = (() => {
  try {
    const q = new URLSearchParams(window.location.search).get('today');
    if (q === 'real') return null;
    if (q && /^\d{4}-\d{2}-\d{2}$/.test(q)) return q;
  } catch (e) { /* 주소를 못 읽으면 실제 오늘 */ }
  return null; /* 12/19: 고정 시연일(2026-11-14)을 뺐습니다 — 실제 오늘 날짜로 계산 (인광님 의견) */
})();
function nowDate() {
  const r = new Date();
  if (!DEMO_TODAY) return r;
  const [y, m, d] = DEMO_TODAY.split('-').map(Number);
  r.setFullYear(y, m - 1, d);
  return r;
}

/* ── 실제 사이트 카테고리 트리 ── */
/* 전체 분류 하위 메뉴 — 관리자 > 분류 관리 > 하위 분류 */
const MEGA = [
  { t: '찬양곡', c: [
    ['중앙성가', ['총·파트보']],
    ['일반찬양집', ['혼성', '여성&어린이', '남성', '총·파트보']],
    ['쉬운찬양집', ['비전성가', '총·파트보', '기타']],
    ['혼성3부찬양집', ['총·파트보']],
    ['칸타타', ['부활절', '성탄절', '혼성3부 (부활절)', '혼성3부 (성탄절)']],
    ['낱곡 · 단품', ['위촉 초연곡', '절기 단품']],
  ]},
  { t: '성가곡(일반)', c: [
    ['작곡가별 합창집', ['신상우', '이현철', '홍지열', '이기경', '안현순', '진규영', '이건용',
      '허걸재', '조혜영', '스티브 도브로고츠 (STEVE DOBROGOSZ)', '진선미', '지혜정', '윤학준']],
    ['한국 가곡 합창집', ['혼성', '여성', '남성']],
    ['세계 민요 합창집', ['혼성', '무반주']],
    ['낱곡 · 단품', ['위촉 초연곡', '편곡 단품']],
  ]},
  { t: '오케스트레이션', c: [
    ['중앙성가 총·파트보', []], ['일반찬양집 총·파트보', []], ['부활절 총·파트보', []],
    ['성탄절 총·파트보', []], ['하나님의시선 총·파트보', []],
    ['기쁨의 소식 Good News 총·파트보', []], ['비전성가 총·파트보', []],
    ['영광의혼성3부 총·파트보', []], ['찬송가편곡집 총·파트보', []], ['CCM편곡집 총·파트보', []],
  ]},
  { t: '기악', c: [
    ['플루트', []], ['클래식', []], ['실용음악', []], ['국악', []],
    ['예배용 연주악보', []], ['하모니카', []], ['색소폰', []],
  ]},
  { t: '피아노', c: [
    ['예배 반주곡집', []], ['찬송가 편곡', []], ['연주회용', []], ['초급·중급 교재', []],
  ]},
];


/* 곡마다의 권리자 — 작곡 · 작사 · 편곡. 지분(share)은 관리자 > 저작권료 정산에서 씁니다.
   note가 있으면 상세 페이지 ‘만든 사람의 말’에 나옵니다. 작곡자도 편곡자도 쓸 수 있습니다. */
/* 권리자 목록 — 등록되지 않은 곡은 편곡자 한 사람으로 봅니다 */
/* 최소 구매 부수 — 관리자 악보 등록 > 판매 설정에서 곡마다 정합니다.
   비워 두면 기본 설정의 기본값(MIN_QTY_DEFAULT)을 씁니다.
   성가대는 보통 단원 수만큼 사므로, 한 부만 사서 복사하는 것을 막는 장치이기도 합니다. */
const MIN_QTY_DEFAULT = 1;
const minQty = (p) => (p && p.minQty) || MIN_QTY_DEFAULT;

/* 곡집에 묶이지 않은 곡이 있습니다(위촉 초연곡 · 단품 편곡).
   이름을 보여줄 자리에는 '낱곡'이라고 적고, 곡집 페이지로는 보내지 않습니다. */
const bookName = (p) => (p && p.book) || '낱곡';
const hasBook = (p) => !!(p && p.book);

/* 악보 자료(PRODUCTS · PEOPLE)는 src/products.mjs에 있습니다 — 관리자 시안의 악보 찾기와 같은 목록(12/24) */
/* ══ 관리자에서 정하는 값들 ══
   아래는 모두 관리자 화면에 편집 자리가 있습니다. 코드에 박아두지 않습니다.
   실제 서비스에서는 관리자가 저장한 값을 서버에서 받아옵니다. */

/* 곡집 — 관리자 > 곡집 관리 > 수정
   표지는 악보가 아니라 곡집에 붙습니다. 같은 곡집의 곡은 같은 표지를 씁니다.
   (예전에는 악보마다 표지를 따로 들고 있어서, '기쁨의 소식 3'의 곡이
    '예배 피아노' 표지로 나오는 일이 있었습니다) */
const BOOK_INFO = {
  '중앙성가 52집': { cover: 'green', rep: 1, shop: 'https://joongangart.co.kr/', practice: 'joongang52',
    intro: '중앙아트가 해마다 펴내는 혼성 4부 합창곡집입니다. 필요한 곡만 골라 PDF로 받으세요.' },
  '기쁨의 소식 3 Good News Vol. 3': { cover: 'coral', rep: 4, shop: 'https://joongangart.co.kr/',
    intro: '익숙한 CCM을 성가대용으로 편곡했습니다. 젊은 성가대와 청년부 특송에 잘 맞습니다.' },
  '갈보리 고난주간 칸타타': { cover: 'blue', rep: 6, shop: 'https://joongangart.co.kr/',
    intro: '진선미 창작 칸타타입니다. 종려주일부터 성금요일까지 고난주간의 흐름을 따라갑니다. 전곡이 어려우면 마지막 곡만 따로 쓰셔도 됩니다.' },
  '찬양의 하모니 Vol. 2': { cover: 'navy', rep: 7, shop: 'https://joongangart.co.kr/',
    intro: '찬송가를 합창으로 편곡했습니다. 회중이 아는 선율이라 예배 흐름에 자연스럽게 섞입니다.' },
  '새벽의 노래 부활절 칸타타': { cover: 'teal', rep: 8, shop: 'https://joongangart.co.kr/',
    intro: '부활주일 새벽예배부터 낮 예배까지 쓰도록 만든 칸타타입니다. 조용한 새벽에서 시작해 할렐루야로 끝납니다.' },
  '오케스트라 총보 모음 Vol. 1': { cover: 'orch', rep: 9, shop: '',
    intro: '총보와 파트보를 함께 드립니다. 연주자별로 나눠 인쇄하세요.' },
  '예배 전주곡집 Vol. 2': { cover: 'inst', rep: 11, shop: 'https://joongangart.co.kr/',
    intro: '예배 전주와 특순에 쓰기 좋은 독주·실내악 편곡입니다.' },
  /* 일반 합창단용 — 예배가 아닌 자리에서 부르는 곡들입니다 (2026.11) */
  '한국 가곡 합창집 Vol. 1': { cover: 'warm', rep: 24, shop: 'https://joongangart.co.kr/',
    intro: '우리 가곡을 혼성 4부로 편곡했습니다. 시민합창단 정기연주회와 학교 합창부에 두루 쓰입니다.' },
  '세계 민요 합창집': { cover: 'sage', rep: 27, shop: 'https://joongangart.co.kr/',
    intro: '여러 나라 민요를 우리말 노랫말과 함께 엮었습니다. 원어 가사도 같이 실려 있습니다.' },
  '예배 피아노 반주집 Vol. 3': { cover: 'piano', rep: 13, shop: 'https://joongangart.co.kr/',
    intro: '반주자를 위한 예배용 피아노 악보입니다. 독주로도 쓰실 수 있습니다.' },
};
PRODUCTS.forEach((p) => { if (BOOK_INFO[p.book]) p.cover = BOOK_INFO[p.book].cover; });

/* 편성·반주 코드표 — 관리자 > 분류 관리 > 편성·반주
   상세 페이지의 설명 문구가 여기서 나옵니다.
   (예전에는 'SATB면 혼성 4부, 아니면 혼성 3부'처럼 두 갈래로만 나눠서
    피아노 악보가 '혼성 3부 합창', 오케스트라 총보가 'A Cappella'로 표시되었습니다) */

/* 미리보기 공개 면 — 관리자 > 기본 설정 > 미리보기 면 (기본값)
   악보마다 따로 정하면 관리자 > 악보 수정 > 미리보기 면이 우선합니다. */
const PREVIEW_DEFAULT = [1];
const openPagesOf = (p) => p.open || PREVIEW_DEFAULT;
const openLabel = (p) => {
  const o = openPagesOf(p);
  return o.length === 1 ? `${o[0]}면` : `${o[0]}~${o[o.length - 1]}면`;
};

const LEVELS = { 1: '쉬움', 2: '보통', 3: '어려움' };

/* ── 바로 찾기 조건 칩 ──
   관리자 > 홈 편성 > '바로 찾기'에서 켜고 끕니다.
   지휘자가 실제로 묻는 말("반주자가 없다", "남자가 적다", "처음 맡았다")을
   한 번에 누를 수 있게 둔 입구입니다. 곡이 0곡인 조건은 고객 화면에서 숨깁니다.
   맨 끝 '조건 더 보기'는 나머지 조건을 전부 고를 수 있는 판으로 갑니다. */
const QUICK_CONDS = [
  { k: 'acc', v: '무반주', n: '무반주', on: true },
  { k: 'level', v: '쉬움', n: '쉬운 곡', on: true },
  { k: 'voice', v: 'SAB', n: '혼성 3부', on: true },
  { k: 'voice', v: 'SSA', n: '여성 3부', on: true },
  { k: 'voice', v: 'TTBB', n: '남성 4부', on: true },
  { k: 'voice', v: '총보', n: '오케스트라 총보', on: true },
  /* 아래는 꺼 둔 것 — 관리자에서 켜면 바로 나옵니다 */
  { k: 'acc', v: '오르간', n: '오르간', on: false },
  { k: 'acc', v: '오케스트라', n: '오케스트라 반주', on: false },
  { k: 'voice', v: '독창', n: '독창 · 특송', on: false },
  { k: 'voice', v: 'SATB', n: '혼성 4부', on: false },
  { k: 'voice', v: '피아노', n: '피아노 독주', on: false },
  { k: 'level', v: '보통', n: '보통', on: false },
  { k: 'level', v: '어려움', n: '어려운 곡', on: false },
];
/* ── 파트연습실 연결 ──
   중앙아트 파트연습실은 이미 곡마다 주소가 있습니다(2026.11 확인).
     https://joongangart.kr/joongang52/01/pop1.html  ← 중앙성가 52집 1번 곡
   한 곡 안에 합창 · 소프 · 알토 · 테너 · 베이스(Vocal / MIDI) · 반주가 들어 있습니다.
   상품코드 뒤 세 자리가 곡집 안 순번이므로(JA052001 → 01) 곡집에 폴더 하나만 적어 두면
   곡마다 주소를 따로 적지 않아도 됩니다. 곡집이 없거나 폴더가 없으면 연결하지 않습니다.
   ※ 순번이 파트연습실의 곡 번호와 늘 같은지는 대표님 확인이 필요합니다. */
const PRACTICE_BASE = 'https://joongangart.kr';

/* 음역 — 관리자가 악보에서 읽어 확인한 파트별 최저 · 최고음 (정책 P-10) */
const RNG_LO = midiOf('D2'), RNG_HI = midiOf('C6');

/* 성경 본문 — 관리자가 곡마다 적어 둔 장절과 관계 (정책 P-08) */
/* ── 가사 (2026.11) ──
   교회 자막 프로그램은 TXT를 받아 '빈 줄 = 슬라이드 한 장'으로 자막을 만듭니다.
   그래서 가사는 슬라이드 단위(두 줄씩)로 저장하고, 내려줄 때 빈 줄로 잇습니다.
   맨 앞 덩어리는 제목 · 크레딧 — 중앙아트 곡집 PPT의 첫 장과 같은 모양입니다.
   ※ 시안의 가사는 모두 시안용으로 지어 쓴 문장입니다(실제 곡 가사 아님). */
/* 가사 — 12/20부터 노래가 있는 모든 곡(찬양곡 · 성가곡)에 넣었습니다. 시안용으로 지어 쓴 가사입니다.
   기록: 12/19까지는 10곡에만 있어, 그 밖의 곡을 사면 「가사 TXT」 버튼이 나오지 않았음. 기악 · 피아노 · 총보는 가사가 없습니다 */
const LYRICS = {
  JA501012: [['행복한 기쁨이 넘치네', '주 안에 사는 이 하루'], ['작은 일상 속에도', '주의 손길 머무네'], ['노래하리 기뻐하리', '날마다 새로운 은혜'], ['행복한 기쁨이 넘치네', '아멘']],
  JA501019: [['나는 네 아버지라', '두려워 말라 하시네'], ['길을 잃고 헤맬 때', '먼저 찾아오시네'], ['너는 내 사랑하는 자녀', '내 품에 안기라'], ['나는 네 아버지라', '아멘']],
  JA502007: [['한 목소리로 노래해', '서로 다른 소리 모여'], ['높은 음 낮은 음', '주 앞에 어우러지네'], ['찬양의 하모니 되어', '온 땅에 울리게 하소서'], ['할렐루야 할렐루야', '아멘']],
  JA501024: [['종려나무 가지 들고', '호산나 외치네'], ['나귀 타신 왕이', '예루살렘에 오시네'], ['옷을 펴서 길 위에', '겸손한 왕을 맞으리'], ['호산나 다윗의 자손', '호산나 아멘']],
  JA502012: [['십자가 그 사랑', '나를 위해 지신 사랑'], ['가시관 쓰신 머리', '못 박힌 그 손과 발'], ['말로 다 할 수 없는', '주님의 깊은 사랑'], ['십자가 그 사랑', '아멘']],
  JA000004: [['그 밤에 우리에게', '별빛 하나 비치었네'], ['가난한 마구간에', '아기 예수 누이셨네'], ['목자들 달려와서', '엎드려 경배하네'], ['영광 영광', '높은 곳에 영광']],
  JA000005: [['무덤 문이 열리던 아침', '돌이 굴려 있었네'], ['울며 찾아간 여인들', '빈 무덤을 보았네'], ['그가 살아나셨다', '천사가 전하네'], ['할렐루야 주 살아나셨네', '아멘']],
  JA000006: [['낮은 자리에서', '주님을 노래합니다'], ['가진 것 없어도', '주님이 나의 기쁨'], ['작은 목소리 모아', '드리는 이 노래를'], ['받으소서 나의 주님', '아멘']],
  JA505003: [['산을 오르며', '한 걸음씩 걸어가네'], ['숨이 차오를 때', '바람이 등을 미네'], ['저 높은 곳에 서면', '온 세상이 보이리'], ['산을 오르며', '노래하네']],
  JA505007: [['들에 피는 꽃처럼', '누가 보지 않아도'], ['햇살 아래 피어나', '제 빛깔로 웃는다'], ['바람 불면 흔들려도', '다시 고개를 드네'], ['들에 피는 꽃처럼', '살고 싶어라']],
  JA505011: [['겨울 지나 봄', '얼었던 땅이 녹고'], ['가지마다 움이 트며', '새 노래가 시작되네'], ['기다림 끝에 오는', '따스한 이 계절'], ['겨울 지나', '봄이 오네']],
  JA506002: [['고개 넘어 가는 길', '구름도 쉬어 가네'], ['굽이굽이 강물처럼', '흐르는 우리 노래'], ['먼 산 너머 고향에', '그리운 이 계시네'], ['넘어가세 넘어가세', '이 고개를 넘어가세']],
  JA506005: [['푸른 언덕 너머로', '안개가 걷히고'], ['양 떼가 쉬는 들에', '종소리 울리네'], ['먼 길 떠난 이들도', '이 노래 기억하리'], ['푸른 언덕 너머로', '돌아가리']],
  JA506009: [['바다 건너 고향으로', '돛을 올려라'], ['파도가 높아도', '별을 보며 가리'], ['기다리는 사람들', '등불 켜 두었네'], ['바다 건너', '고향으로']],
  JA000001: [['그 저녁의 노래', '창가에 머물고'], ['하루를 마치는 길', '노을이 따라오네'], ['오늘도 지켜 주신', '그 손을 기억하며'], ['그 저녁의 노래', '감사의 노래']],
  JA000002: [['우리가 걸어온 길', '돌아보면 은혜뿐'], ['넘어진 날에도', '일으켜 세우셨네'], ['함께 걸은 발자국', '하나하나 감사해'], ['우리가 걸어갈 길', '주께 맡기네']],
  JA000003: [['저 들판에서', '바람이 노래해'], ['이삭이 익어 가는', '황금빛 물결'], ['땀 흘린 손마다', '기쁨이 가득하네'], ['저 들판에서', '감사를 노래해']],
  JA052001: [['어두운 밤 홀로 앉아 울 때에', '가만히 다가와 내 이름 부르시네'], ['너는 내 것이라 너를 지으셨다', '사랑한다 말하시네'],
    ['내 연약함 다 아시는 주님', '그 손으로 나를 붙드시네'], ['사랑한다 사랑한다', '오늘도 내게 말하시네'], ['사랑한다 말하시네', '아멘']],
  JA052004: [['주님을 예배하는 것', '내 삶의 가장 큰 기쁨'], ['주 앞에 나아가는 것', '내 영혼의 참된 쉼'],
    ['거룩 거룩 거룩한 주', '온 맘 다해 경배해'], ['주님을 예배하는 것', '영원히 나의 노래']],
  JA052011: [['높은 곳에 계신 주께', '영광 영광 돌리세'], ['낮은 땅에 오신 주께', '찬양 찬양 드리세'],
    ['하늘과 땅 모든 만물', '주의 이름 높이세'], ['높은 곳에 계신 주께', '영광 아멘']],
  JA052015: [['무덤 문이 열렸네', '사망 권세 깨졌네'], ['살아나신 주 예수', '영원히 살아계시네'], ['할렐루야 할렐루야', '살아나신 주 찬양해']],
  JA503001: [['종려나무 가지 들고', '호산나 외치네'], ['나귀 타고 오시는 왕', '겸손하신 우리 주'],
    ['호산나 호산나', '찬송하리 다윗의 자손'], ['예루살렘에 들어가시니', '온 성이 들썩이네']],
  JA503003: [['감람산 깊은 밤', '홀로 엎드리신 주'], ['내 원대로 마옵시고', '아버지 뜻대로 하옵소서'],
    ['땀방울 핏방울 되어', '땅에 떨어지네'], ['깨어 있으라 기도하라', '주님 부르시네']],
  JA503006: [['십자가 위에서', '마지막 말씀하시네'], ['다 이루었다', '다 이루었다'], ['나의 모든 죄 짐', '주님 대신 지셨네'],
    ['고개 숙여 영혼을', '아버지께 맡기셨네'], ['다 이루었다', '아멘']],
  JA504002: [['안식 후 첫날 새벽', '여인들 무덤 찾아갈 때'], ['새벽 빛 오던 날', '돌문이 굴려졌네'],
    ['두려워 말라', '그는 살아나셨다'], ['새벽 빛 오던 날', '할렐루야']],
  JA504004: [['빈 무덤 앞에서', '마리아 울고 있을 때'], ['마리아야 부르시는', '그 음성 들었네'], ['랍오니 나의 주님', '살아계신 나의 주']],
  JA504006: [['엠마오 가는 길', '슬픔에 잠긴 두 제자'], ['함께 걸으신 낯선 이', '성경을 풀어 주시네'],
    ['떡을 떼실 때', '눈이 밝아졌네'], ['우리 마음이 뜨겁지 않더냐', '주님 함께 하셨네']],
};
const lyricsOf = (p) => (p && LYRICS[p.code]) || null;
/* ── 서버 연결 ──────────────────────────────────────────────────────────────
   같은 주소에 서버(server/)가 떠 있으면 주문 · 결제 · 발급 · 가사 TXT · 관심 악보를 실제 API로 처리합니다.
   서버가 없으면(GitHub Pages의 시안) 지금까지처럼 화면 안에서 흉내 냅니다.
   악보의 그림 · 음역 · 성경 본문 같은 보여 주는 정보는 아직 이 파일의 예시 값이고,
   가격 · 최소 부수 · 판매 여부 · 주문 · 파일은 서버 값이 기준입니다. */
const LIVE = { on: false, items: {} };   /* items: 상품코드 → 내가 산 주문 항목 번호(가사 · 발급에 씀) */
const csrfOf = () => (document.cookie.split('; ').find((x) => x.startsWith('csrf=')) || '').slice(5);
async function api(method, path, body, headers = {}) {
  const res = await fetch(path, { method, credentials: 'same-origin',
    headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), 'X-CSRF-Token': csrfOf(), ...headers },
    body: body !== undefined ? JSON.stringify(body) : undefined });
  if (res.status === 204) return null;
  const j = await res.json().catch(() => null);
  if (!res.ok || !j) { const e = new Error(j?.error?.message || '잠시 뒤 다시 시도해 주세요'); e.code = j?.error?.code; e.status = res.status; throw e; }
  return j.data;
}
const idemKey = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
/* 서버가 준 주소로 파일 받기 — 화면은 그대로 두고 저장만 됩니다(주소는 10분 뒤 만료) */
/* ── 서버 없는 시안에서도 진짜 PDF 파일을 (12/20) ──
   전에는 서버가 없으면 「PDF 다운로드」가 인쇄 창(HTML 화면)을 열었습니다. 이제 인쇄용으로 그려 둔 악보 면을 그림으로 옮겨
   여는 암호를 건 PDF로 만들어 다운로드합니다. jsPDF는 누를 때만 불러옵니다(첫 화면 무게 그대로).
   ※ 시안 PDF의 암호는 jsPDF가 지원하는 옛 방식(RC4)이라 시연용입니다. 실서비스는 서버가 qpdf로 AES-256 암호를 겁니다(server/src/pdf.mjs) */
/* 12/21 — 세 번째로 이 사이트에 같이 올린 사본(vendor/)을 씀: 시연 장소 망이 CDN을 막아도 PDF가 만들어지게(외부 검토) */
const JSPDF_SRC = ['https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js', 'https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js', 'vendor/jspdf-2.5.1.umd.min.js'];
let jsPdfP = null;
function loadJsPdf() {
  if (typeof window !== 'undefined' && window.jspdf) return Promise.resolve(window.jspdf);
  if (jsPdfP) return jsPdfP;
  const one = (src) => new Promise((ok, no) => { const el = document.createElement('script'); el.src = src; el.async = true;
    el.onload = () => (window.jspdf ? ok(window.jspdf) : no(new Error('load'))); el.onerror = () => { el.remove(); no(new Error('load')); }; document.head.appendChild(el); });
  jsPdfP = JSPDF_SRC.reduce((pr, src) => pr.catch(() => one(src)), Promise.reject(new Error('start')))
    .catch(() => { jsPdfP = null; throw new Error('PDF를 만드는 도구를 불러오지 못했습니다 — 인터넷 연결을 확인하고 다시 눌러 주세요'); });
  return jsPdfP;
}
/** 악보 면(SVG) → 흰 바탕 캔버스. scale 3 ≈ 인쇄용 해상도 */
function svgToCanvas(svg, scale = 3) {
  return new Promise((ok, no) => {
    const vb = svg.viewBox.baseVal; const w = vb.width || 420; const h = vb.height || 594;
    const c0 = svg.cloneNode(true); c0.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); c0.setAttribute('width', w); c0.setAttribute('height', h);
    c0.removeAttribute('class'); c0.removeAttribute('style');
    const img = new Image();
    img.onload = () => { const c = document.createElement('canvas'); c.width = w * scale; c.height = h * scale; const g = c.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height); ok(c); };
    img.onerror = () => no(new Error('악보 면을 그리지 못했습니다'));
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(c0))}`;
  });
}
/** 묶음 표지 한 장 — 화면의 표지(HTML)를 캔버스에 같은 내용으로 */
function coverCanvas({ title, sub, rows, foot }) {
  const c = document.createElement('canvas'); c.width = 1260; c.height = 1782; const g = c.getContext('2d');
  const F = (w, px) => `${w} ${px}px "Pretendard Variable", Pretendard, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif`;
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#203BA1'; g.font = F(700, 22); g.fillText('JOONGANG ART · DIGITAL SHEET MUSIC', 120, 190);
  g.fillStyle = '#12292D'; g.font = F(800, 72); g.fillText(title, 120, 300);
  g.fillStyle = '#5B6B6E'; g.font = F(500, 28); g.fillText(sub, 120, 360);
  g.strokeStyle = '#E3E7E8'; g.lineWidth = 2;
  rows.forEach((r, i) => { const y = 470 + i * 78; g.beginPath(); g.moveTo(120, y - 48); g.lineTo(1140, y - 48); g.stroke();
    g.fillStyle = '#9AA7A9'; g.font = F(700, 26); g.fillText(String(i + 1).padStart(2, '0'), 120, y);
    g.fillStyle = '#12292D'; g.font = F(700, 32); g.fillText(r[0], 190, y);
    g.fillStyle = '#5B6B6E'; g.font = F(500, 26); g.textAlign = 'right'; g.fillText(r[1], 1140, y); g.textAlign = 'left'; });
  g.fillStyle = '#5B6B6E'; g.font = F(500, 24); foot.forEach((t, i) => g.fillText(t, 120, 1560 + i * 40));
  return c;
}
/** 인쇄 레이어(.jm-print)의 면을 순서대로 A4 PDF로 — 여는 암호를 걸고, 인쇄만 허용 */
async function saveScorePdf({ root, password, filename, cover }) {
  const { jsPDF } = await loadJsPdf();
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true,
    encryption: { userPassword: password, ownerPassword: `${password}-JA-owner`, userPermissions: ['print'] } });
  let first = true;
  for (const pg of root.querySelectorAll('.jm-print-pg')) {
    const svg = pg.querySelector('svg.jm-scorepage');
    const c = svg ? await svgToCanvas(svg) : cover ? coverCanvas(cover) : null;
    if (!c) continue;
    if (!first) doc.addPage(); first = false;
    doc.addImage(c.toDataURL('image/jpeg', 0.9), 'JPEG', 0, 0, 210, 297, undefined, 'FAST');
  }
  doc.setProperties({ title: filename.replace(/\.pdf$/, ''), author: '중앙아트 J&A MUSIC', creator: '중앙아트 디지털 악보 (시안)' });
  /* 파일 이름을 확실히 붙이려고 직접 다운로드합니다(아이패드 Safari 포함) */
  const url = URL.createObjectURL(doc.output('blob'));
  const a = document.createElement('a'); a.href = url; a.download = filename; a.rel = 'noopener';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

function fetchFile(url, newTab) { if (newTab) { window.open(url, '_blank', 'noopener'); return; } const a = document.createElement('a'); a.href = url; document.body.appendChild(a); a.click(); a.remove(); }
/* 서버 주문 → 화면이 쓰는 모양 */
function ordersFromApi(list, buyer) {
  const p2 = (n) => String(n).padStart(2, '0');
  const out = list.filter((o) => ['paid', 'partially_refunded', 'refunded'].includes(o.status)).map((o) => {
    const d = new Date(o.paidAt || o.createdAt);
    const items = o.items.filter((i) => i.status === 'active').map((i) => ({ p: PRODUCTS.find((x) => x.code === i.code), qty: i.copies, itemId: i.id, got: i.downloaded })).filter((i) => i.p);
    return { no: o.orderNo, buyer, total: o.amount, method: '카드(개발용 결제)', at: `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}`,
      state: o.status === 'refunded' ? '환불완료' : '결제완료', dl: o.items.filter((i) => i.downloaded).length, items };
  });
  LIVE.items = {}; out.slice().reverse().forEach((o) => o.items.forEach((i) => { LIVE.items[i.p.code] = i.itemId; }));
  LIVE.pw = Object.fromEntries(list.filter((o) => o.pdfPassword).map((o) => [o.orderNo, o.pdfPassword]));   // 서버가 정한 주문별 암호 (12/19)
  return out;
}
/* 한 곡(또는 여러 곡)을 자막 프로그램용 TXT 글로 — 줄바꿈은 윈도우식(CRLF) */
function lyricsText(list) {
  const NL = '\r\n';
  return list.filter((p) => lyricsOf(p)).map((p) => {
    const head = [p.title, (p.arr || '').replace(/^arr\./i, 'Arr. by').trim()].filter(Boolean).join(NL);
    return [head, ...lyricsOf(p).map((sl) => sl.join(NL))].join(NL + NL);
  }).join(NL + NL) + NL;
}
/* 파일로 저장 — UTF-8 BOM을 붙여 메모장 · 자막 프로그램에서 한글이 깨지지 않게 합니다 */
function saveText(name, text) {
  try {
    const blob = new Blob(['﻿' + text], { type: 'text/plain;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name.replace(/[\\/:*?"<>|]/g, '_');
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  } catch (e) { /* 미리보기 등 막힌 곳 */ }
}
/* 가사 보기 — 슬라이드처럼 한 장씩. 누구나 볼 수 있고, TXT 다운로드는 산 분만 */
function LyricsModal({ p, owned, onClose, onBuy }) {
  const ly = lyricsOf(p);
  if (!ly) return null;
  return (
    <div className="jm-veil" onClick={onClose}>
      <div className="jm-md jm-ly" onClick={(e) => e.stopPropagation()}>
        <div className="jm-md-h">
          <b>가사 · {p.title}</b>
          <button onClick={onClose} aria-label="닫기"><X size={16} /></button>
        </div>
        <div className="jm-ly-body">
          <div className="jm-ly-sl is-title"><b>{p.title}</b><em>{(p.arr || '').replace(/^arr\./i, 'Arr. by')}</em><i>1</i></div>
          {ly.map((sl, i) => (
            <div key={i} className="jm-ly-sl">{sl.map((l, j) => <span key={j}>{l}</span>)}<i>{i + 2}</i></div>
          ))}
        </div>
        <p className="jm-ly-note">
          교회 자막 프로그램에 그대로 넣을 수 있는 <b>TXT</b>로 드립니다. 빈 줄 하나가 슬라이드 한 장입니다 — 모두 <b>{ly.length + 1}장</b>.
        </p>
        <div className="jm-md-acts">
          {owned ? (
            <button className="jm-bt jm-bt-main" onClick={() => (LIVE.on && LIVE.items[p.code] ? fetchFile(`/api/v1/library/items/${LIVE.items[p.code]}/lyrics.txt`) : saveText(`${p.title}.txt`, lyricsText([p])))}>
              <FileText size={15} /> 가사 TXT 다운로드
            </button>
          ) : (
            <>
              <span className="jm-ly-lock"><Lock size={13} /> 구매하시면 TXT로 받으실 수 있습니다</span>
              {onBuy && <button className="jm-bt jm-bt-main" onClick={onBuy}>구매하기</button>}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

const BIBLE_REL = { quote: '가사 인용', passage: '본문을 풀어 씀', theme: '주제 관련' };

function practiceUrl(p) {
  if (!p) return null;
  if (p.practice) return p.practice;                     /* 곡마다 직접 적은 주소가 먼저 */
  const dir = p.book && BOOK_INFO[p.book] && BOOK_INFO[p.book].practice;
  /* 12/21 — 번호는 바뀌지 않으므로, 낱곡(JA000…)이었다가 곡집에 들어간 곡은 뒤 세 자리가 곡집 순번이 아님 → 곡마다 적은 주소(p.practice)만 씀 */
  if (/^JA000/.test(p.code || '')) return null;
  const m = String(p.code || '').match(/(\d{3})$/);
  if (!dir || !m) return null;
  return `${PRACTICE_BASE}/${dir}/${String(Number(m[1])).padStart(2, '0')}/pop1.html`;
}
const PRACTICE_PARTS = ['합창', '소프라노', '알토', '테너', '베이스', '반주'];

/* 연주시간 '4:10' → 250초. 비어 있거나 모양이 다르면 0(합계에서 빠짐) */
const durSec = (d) => { const m = String(d || '').match(/(\d+):(\d{2})/); return m ? Number(m[1]) * 60 + Number(m[2]) : 0; };
const durFmt = (sec) => { const m = Math.floor(sec / 60); const ss = sec % 60; return `${m}분${ss ? ` ${ss}초` : ''}`; };
const quickCount = (c) => PRODUCTS.filter((p) =>
  (c.k === 'level' ? LEVELS[p.level] : p[c.k]) === c.v).length;

/* ── 컬렉션 (절기 큐레이션) ── */
/* 컬렉션 — 관리자 > 컬렉션. notes(곡마다 부르는 때 when · 고른 이유 why)와 flow(순서가 있는 묶음)도 관리자가 적는 값입니다(12/24).
   why가 비면 그 곡의 소개 글을, when이 비면 그 줄을 뺍니다 */
/* 원본은 src/collections-seed.mjs. 같은 브라우저의 관리자에서 저장했으면 그 값을 씁니다(실서비스는 GET /collections).
   기록: 12/24 오전까지는 여기에 절기 위주로 따로 적혀 있었음 */
const collIn = (c) => { const ids = (c.codes || []).map((k) => (PRODUCTS.find((p) => p.code === k) || {}).id).filter(Boolean);
  return { ...c, season: c.kind === 'season' ? c.season : '', ids, notes: Object.fromEntries(Object.entries(c.notes || {}).map(([k, v]) => [(PRODUCTS.find((p) => p.code === k) || {}).id, v])) }; };
const COLLECTIONS = [];
const syncColls = (pv) => COLLECTIONS.splice(0, COLLECTIONS.length, ...(pv ? [{ ...collIn(pv), id: '__pv', pv: true }] : []), ...collLoad(COLL_SEED).map(collIn).filter((c) => !c.hold && c.ids.length));
syncColls();
/* 관리자 미리보기 창 안에서 열렸는지 (sheet.html?pv=1) */
const IS_PV = (() => { try { return new URLSearchParams(window.location.search).get('pv') === '1' && window.parent !== window; } catch (e) { return false; } })();
/* 종류를 한 낱말로 — 절기 이름 · 사람 역할 · 주제 */
const collTag = (c) => (c.season ? ['절기', c.season] : c.person && c.person.name ? [c.person.role || '편곡', c.person.name] : ['종류', '주제']);
const collShort = (c) => (c.season ? `${seasonSay(c.season)} ${c.ids.length}곡` : c.person && c.person.name && !c.ko.includes(c.person.name) ? `${c.person.name} ${c.person.role || '편곡'} ${c.ids.length}곡` : `${c.ids.length}곡`);

const FILTERS = {
  season: { label: '절기', opts: ['일반예배', '부활절'] }, /* 시연 카탈로그에 성탄 곡이 없어 뺐습니다 */
  voice: { label: '편성', opts: ['SATB', 'SAB'] },
  acc: { label: '반주', opts: ['반주', '무반주'] },
  level: { label: '난이도', opts: ['쉬움', '보통', '어려움'] },
};

/* 결제 수단 노출 — 관리자 > 기본 설정 > 결제 수단 */
/* 가상계좌는 뺐습니다 — 건당 300~400원이라 낱곡 단가(1,000원)에서는 수수료율이 30~40%가 됩니다(2026.11) */
/* 토스페이 추가 — 대표님 요청(12/21). 12/21 전 기록: 신용카드 · 실시간 계좌이체 · 카카오페이 · 네이버페이 · PayPal 5가지 */
const PAYS = ['신용·체크카드',   /* 12/22 — 결제창 이름과 통일(전: 신용카드) */
  '실시간 계좌이체', '카카오페이', '네이버페이', '토스페이', 'PayPal'];
const PAY_KEY = { '신용카드': 'card', '신용·체크카드': 'card', '실시간 계좌이체': 'bank', '카카오페이': 'kakao', '네이버페이': 'naver', '토스페이': 'toss', 'PayPal': 'paypal' };
/* 결제 수단 아이콘(12/21) — 시안에서는 수단별 색을 입힌 일반 아이콘을 씁니다.
   실서비스에서는 각 사(카카오페이 · 네이버페이 · 토스페이 · PayPal) 가맹점 가이드가 주는 공식 로고 이미지로 바꾸고, 사용 규정을 따릅니다. */
const PAY_IC = {
  card: { I: CreditCard, bg: '#EEF1F6', fg: '#3A4256' },
  bank: { I: Landmark, bg: '#EEF1F6', fg: '#3A4256' },
  kakao: { I: Wallet, bg: '#FEE500', fg: '#191919' },
  naver: { I: Wallet, bg: '#03C75A', fg: '#FFFFFF' },
  toss: { I: Wallet, bg: '#0064FF', fg: '#FFFFFF' },
  paypal: { I: Globe, bg: '#003087', fg: '#FFFFFF' },
};
function PayIc({ k, size = 26 }) {
  const x = PAY_IC[k] || PAY_IC.card;
  const I = x.I;
  return (
    <span className="jm-payic" aria-hidden="true"
      style={{ background: x.bg, color: x.fg, width: size, height: size }}>
      <I size={Math.round(size * 0.56)} strokeWidth={2} />
    </span>
  );
}
/* 푸터 공지·문의·후기 — 관리자가 따로 쓰지 않고 기존 쇼핑몰(카페24) 게시판에서 최근 글을 받아옵니다.
   관리자 > 기본 설정 > 외부 연동에 게시판 연동 상태가 표시됩니다. */
/* 기존 쇼핑몰(카페24) 주소 — 2026.11 실제 푸터에서 가져왔습니다 */
const SHOP = 'https://joongangart.co.kr';
const SHOP_LINK = {
  home: SHOP + '/',
  company: SHOP + '/shopinfo/company.html',
  agreement: SHOP + '/member/agreement.html',
  privacy: SHOP + '/member/privacy.html',
  guide: SHOP + '/shopinfo/guide.html',
  notice: SHOP + '/board/free/list.html?board_no=1',      // 공지사항
  qna: SHOP + '/board/product/list.html?board_no=6',      // 고객 질문 Q&A
  review: SHOP + '/board/product/list.html?board_no=4',   // 상품 사용후기
  biz: 'http://www.ftc.go.kr/bizCommPop.do?wrkr_no=1058709404',  // 공정위 사업자정보확인
  kakao: 'http://plus.kakao.com/home/josw6dre',
  inicis: 'https://www.inicis.com/',
};
/* 인터넷뱅킹 바로가기 — 기존 쇼핑몰 푸터와 같은 목록 */
const IBANKS = [
  ['국민은행', 'http://www.kbstar.com'], ['제일은행', 'http://www.scfirstbank.com'],
  ['우리은행', 'http://www.wooribank.com'], ['기업은행', 'http://www.kiupbank.co.kr'],
  ['광주은행', 'http://www.kjbank.com'], ['대구은행', 'http://www.daegubank.co.kr'],
  ['하나은행', 'http://www.hanabank.com'], ['신한은행', 'http://www.shinhan.com'],
  ['외환은행', 'http://www.keb.co.kr'], ['전북은행', 'http://www.jbbank.co.kr'],
  ['부산은행', 'http://www.pusanbank.co.kr'], ['조흥은행', 'http://www.chb.co.kr'],
  ['한미은행', 'http://www.goodbank.com'], ['제주은행', 'http://www.chejubank.co.kr'],
  ['경남은행', 'http://www.kyongnambank.co.kr'], ['우체국', 'http://www.epostbank.go.kr'],
  ['농협', 'http://banking.nonghyup.com'],
];
/* 푸터 NOTICE — 탭마다 기존 쇼핑몰 게시판이 다릅니다 */
const NOTICE_TABS = [['공지사항', 'notice'], ['상품문의', 'qna'], ['고객후기', 'review']];
const NOTICES = [
  ['Inquiry About Orchestral Score and Pa…', '01.25'],
  ['악보 복사 문의', '01.25'],
  ['파일 구입 문의', '01.25'],
  ['파트별로 연습할수 있는 음원은 없나요?', '01.24'],
  ['결제 확인 부탁드립니다.', '01.24'],
];
/* 사업자·고객센터 정보 — 관리자 > 기본 설정 > 사업자 · 고객센터
   푸터, 주문서, 유출 통지문, 개인정보처리방침에 같은 값이 쓰입니다.
   개인정보 보호책임자는 처리방침에 반드시 들어가야 하는 항목입니다(개인정보 대응 문서 3장). */
const SITE_INFO = {
  shopUrl: 'https://joongangart.co.kr/',
  partUrl: 'https://joongangart.kr/partpractice/partpractice.html',
  company: '(주)중앙아트 제이앤에이뮤직', ceo: '안진영',
  bizNo: '105-87-09404', mailOrderNo: '0977',
  address: '경기도 파주시 문발로 475 (주)중앙아트제이앤에이뮤직',
  tel: '1661-0504', fax: '070-8270-0150', hours: '09:00~18:00',
  csEmail: 'cs@joongangart.com', email: 'finance@joongangart.com',
  webmaster: '중앙아트 제이앤에이뮤직',
  privacyOfficer: '(지정 예정)', /* 대표님이 정하실 항목 — 아직 미정 */
};

/* ── 메뉴 구성: 서비스 탭 · GNB · SNB — 관리자 > 메뉴 구성 ──
   메뉴를 코드에 박아 두지 않고 이 설정 하나에서 그립니다(기본 정책 N-01~N-09).
   항목마다 '어디로 가는지'를 to.type으로 적어 둡니다. 새 종류의 메뉴는 type 하나만 더하면 됩니다.
     home        디지털 악보 홈
     mega        전체 분류 펼침 (고정 항목)
     category    분류 목록        { key: '찬양곡' }
     season      절기 목록        { key: '성탄절' }   — 분류를 가로질러 모읍니다
     collection  컬렉션 기획전    { key: 'xmas26' }
     book        곡집             { key: '중앙성가 52집' }
     page        안내 화면        { key: 'guide' }
     url         바깥 주소(새 창) { url: 'https://…' }
     match       SNB 전용 — 분류 안에서 한 항목으로 좁힘 { field: 'book', q: '중앙성가' }
   from · until(YYYY-MM-DD)을 주면 그 기간에만 보입니다. hidden이면 보이지 않습니다.
   모르는 type은 그리지 않습니다 — 화면보다 새 설정이 먼저 배포돼도 깨지지 않게. */
const NAV_LIMITS = { gnb: 8, snb: 10, gnbLabel: 8, snbLabel: 12, svc: 4, newBadge: 1 };
const NAV_TYPES = ['home', 'mega', 'category', 'season', 'collection', 'book', 'page', 'url', 'match'];
const NAV = {
  rev: 7, publishedAt: '2026-11-08 07:40', publishedBy: '송인광',
  service: [
    { id: 's-digital', label: '디지털 악보', to: { type: 'home' }, lock: true },
    { id: 's-shop', label: '실물 악보 쇼핑몰', to: { type: 'url', url: SITE_INFO.shopUrl } },
    { id: 's-part', label: '파트연습실', to: { type: 'url', url: SITE_INFO.partUrl } },
  ],
  gnb: [
    { id: 'g-all', label: '전체 분류', to: { type: 'mega' }, lock: 'start' },
    { id: 'g-church', label: '찬양곡', to: { type: 'category', key: '찬양곡' }, snb: [
      { id: 'n-jas', label: '중앙성가', to: { type: 'match', field: 'book', q: '중앙성가' } },
      { id: 'n-har', label: '찬양의 하모니', to: { type: 'match', field: 'book', q: '찬양의 하모니' } },
      { id: 'n-gn', label: '기쁨의 소식', to: { type: 'match', field: 'book', q: '기쁨의 소식' } },
      { id: 'n-cant', label: '칸타타', to: { type: 'match', field: 'book', q: '칸타타' } },
      { id: 'n-ch-sg', label: '낱곡', to: { type: 'match', field: 'book', q: '', empty: true } },
    ] },
    { id: 'g-choir', label: '성가곡(일반)', to: { type: 'category', key: '성가곡(일반)' }, snb: [
      { id: 'n-ka', label: '한국 가곡 합창집', to: { type: 'match', field: 'book', q: '한국 가곡' } },
      { id: 'n-wf', label: '세계 민요 합창집', to: { type: 'match', field: 'book', q: '세계 민요' } },
      { id: 'n-sg', label: '낱곡', to: { type: 'match', field: 'book', q: '', empty: true } },
    ] },
    { id: 'g-orch', label: '오케스트레이션', to: { type: 'category', key: '오케스트레이션' }, snb: [
      { id: 'n-score', label: '총보', to: { type: 'match', field: 'book', q: '총보' } },
      { id: 'n-part', label: '파트보', to: { type: 'match', field: 'book', q: '파트보' } },
    ] },
    { id: 'g-inst', label: '기악', to: { type: 'category', key: '기악' }, snb: [
      { id: 'n-prel', label: '예배 전주곡', to: { type: 'match', field: 'book', q: '전주곡' } },
    ] },
    { id: 'g-piano', label: '피아노', to: { type: 'category', key: '피아노' }, snb: [
      { id: 'n-acc', label: '예배 반주곡', to: { type: 'match', field: 'book', q: '반주' } },
    ] },
    { id: 'g-coll', label: '컬렉션', to: { type: 'collection', key: '' } }   /* 12/24 — 컬렉션 모음. 전(기록): 부활절 컬렉션 하나에 묶여 있어 절기가 지나면 끊김 */,
    /* 기간 메뉴 예시 — 관리자에서 켜면 9/1~12/25에만 보입니다 */
    { id: 'g-xmas', label: '성탄 준비', to: { type: 'season', key: '성탄절' },
      from: '2026-09-01', until: '2026-12-25', hidden: true },
    { id: 'g-guide', label: '이용안내', to: { type: 'page', key: 'guide' }, lock: 'end' },
  ],
};
const navToday = () => { const d = nowDate(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
function navLive(it, today = navToday()) {
  if (!it || it.hidden || !it.to || !NAV_TYPES.includes(it.to.type)) return false;
  if (it.from && today < it.from) return false;
  if (it.until && today > it.until) return false;
  if (it.to.type === 'collection') return COLLECTIONS.some((c) => !c.pv && collLive(c) && (!it.to.key || c.id === it.to.key));   /* 볼 수 있는 컬렉션이 없으면 메뉴도 숨김(12/24) */
  return true;
}
function navGo(it, go) {
  const t = it.to;
  if (t.type === 'url') { window.open(t.url, '_blank', 'noopener'); return; }
  if (t.type === 'home') go('home');
  else if (t.type === 'category') go('list', t.key);
  else if (t.type === 'season') go('season', t.key);
  else if (t.type === 'collection') go('collection', t.key);
  else if (t.type === 'book') go('book', t.key);
  else if (t.type === 'page') go(t.key);
}
function navOn(it, st) {
  const t = it.to;
  if (t.type === 'category') return st.view === 'list' && !st.season && st.cat === t.key;
  if (t.type === 'season') return st.view === 'list' && st.season === t.key;
  if (t.type === 'collection') return st.view === 'collection';
  if (t.type === 'book') return st.view === 'book' && st.book === t.key;
  if (t.type === 'page') return st.view === t.key;
  return false;
}
/* SNB 좁히기 — field의 값에 q가 들어가면 그 탭의 곡입니다.
   empty를 켜 두면 그 칸이 비어 있는 곡만 모읍니다(곡집 없는 낱곡). */
const navMatch = (p, t) =>
  t.empty ? !String(p[t.field] || '').trim() : String(p[t.field] || '').includes(t.q);

/* 입금 계좌 — 관리자 > 기본 설정 > 사업자 · 고객센터 */
const BANKS = [
  '기업 296-055823-04-015', '신한 100-023-017736',
  '국민 049701-04-053707', '우리 1005-902-916457',
  '예금주 (주)중앙아트 제이앤에이뮤직',
];

/* PDF 여는 암호 — 실서비스는 주문 때 서버가 무작위 6자리를 정해 저장합니다(DL-05, 12/19). 시안은 주문번호로 늘 같은 6자리를 만듭니다 */
const pdfPwOf = (no) => { if (LIVE.pw && LIVE.pw[no]) return LIVE.pw[no]; let x = 7; for (const ch of String(no)) x = (x * 131 + ch.charCodeAt(0)) % 1000003; return String(x % 1000000).padStart(6, '0'); };

/* 시연용 테스트 계정 */
const TEST_ID = 'christian123@gmail.com';
const TEST_PW = 'christian123!';

/* 최초 연동 동의의 '보기' 전문 — 관리자 > 약관 · 정책에서 고친 최신 판이 나옵니다 */
const CONSENT_DOCS = {
  terms: { t: '디지털 악보 서비스 이용약관', v: '2027.01 판', body: [
    '중앙아트 쇼핑몰(joongangart.co.kr) 계정으로 디지털 악보 서비스를 이용합니다. 이 사이트에서 따로 가입하지 않습니다.',
    '구입한 악보는 내 악보함에서 다운로드하고 인쇄합니다. 주문 한 건의 이용 범위는 구입한 부수까지입니다.',
    '다운로드 전에는 청약철회(환불)를 요청할 수 있고, 다운로드한 뒤에는 디지털 콘텐츠 특성상 환불이 제한됩니다.',
    '쇼핑몰 계정을 탈퇴하시면 이 사이트에도 로그인할 수 없습니다. 미리 필요한 악보를 다운로드해 두세요.',
  ] },
  privacy: { t: '개인정보 수집 · 이용 동의', v: '2027.01 판', body: [
    '받는 항목 — 이름, 이메일, 쇼핑몰 회원 식별번호. 주문 내역 · 결제 정보 · 배송지는 받지 않습니다.',
    '쓰는 곳 — 로그인 연결, 주문 확인, 악보 파일 발급. 구입하신 악보 파일의 모든 면 상단에 성함과 주문번호가 표기됩니다.',
    '보관 기간 — 연동을 해제하실 때까지. 단, 계약 · 결제 기록은 전자상거래법에 따라 5년, 분쟁 처리 기록은 3년 보관합니다.',
    '동의를 거부하실 수 있으며, 이 경우 디지털 악보를 구입하실 수 없습니다.',
  ] },
  license: { t: '악보 이용 범위', v: '2027.01 판', body: [
    '구입한 부수만큼 종이로 인쇄해 성가대원에게 나눠 주실 수 있습니다.',
    'PDF 파일 자체를 단원에게 보내거나 단체 대화방에 올리는 것은 허용되지 않습니다.',
    '부수가 모자라면 같은 악보를 추가로 구입해 주세요. 내 악보함에서 바로 더 살 수 있습니다.',
  ] },
};

const won = (n) => n.toLocaleString('ko-KR') + '원';

const CSS = `
@import url('https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard.css');
@import url('https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500;700&family=Noto+Serif+KR:wght@500;700;900&display=swap');

.jm{
  /* ── color ── */
  /* B3 — CI 블루 + 애시드 라임 · 60 오프화이트 / 30 블루 / 10 라임 */
  --ink:#12292D;--tx:#12292D;--tx2:#4C6165;--tx3:#667577;--ln:#E0E5E6;--ln2:#EEF2F2;--ln-i:#7C8B8D;--warn:#B5761A;
  --teal:#1E4A50;--teal2:#163A3F;--teal-tint:#EAF1F2;
  /* 고난주간 — 수난의 붉은색(버건디). 종려주일 · 성금요일의 전례색입니다.
     보라는 대림절 · 사순절 색이라 여기에는 쓰지 않습니다(2026.11.14). */
  --lent:#8A1F3D;--lent2:#6B1730;--lent-tint:#FBECF0;
  --easter:#1F6FB2;--easter2:#185A93;--easter-sky:#CFE7FF;--easter-tint:#EAF5FF;
  --pt:#203BA1;--pt2:#16297C;--pt-tint:#EEF0FA;--pt-deep:#131E52;
  --lime:#C7F04A;--lime-soft:#F3FAE0;
  /* 카민 버건디 — 깊은 자주. 밝은 면 위 글자 · 짙은 면으로도 사용 */
  --red:#8A1F3D;--red2:#6E1730;--red-tint:#FAEDF1;--rd:#8A1F3D;
  /* 오류 · 위험 전용 — 버건디(브랜드 · 고난주간 전례색)와 나눕니다 (12/19 UX 검토) */
  --danger:#C62828;--danger-tint:#FDECEC;
  /* 선택 · 강조 바탕과 구분선 — 쓰는 곳은 있었는데 선언이 빠져 있었습니다 (12/19 UX 검토) */
  --tint:var(--pt-tint);--rule:var(--ln2);
  --paper:#F9FBFB;--paper2:#FCFDFD;--card:#F1F4F4;
  /* ── radius ── */
  --r1:6px;--r2:10px;--r3:14px;--r4:20px;--pill:999px;
  /* ── shadow ── */
  --sh1:0 1px 2px rgba(18,41,45,.06),0 4px 14px rgba(18,41,45,.06);--sh2:0 2px 6px rgba(18,41,45,.06),0 18px 40px rgba(18,41,45,.12);
  /* ── type ── */
  --t-display:clamp(34px,4.6vw,58px);--t-h1:clamp(24px,2.8vw,36px);--t-h2:20px;
  --t-body:15px;--t-sm:13px;--t-xs:12px;
  --serif:'Noto Serif KR','Nanum Myeongjo','AppleMyungjo',Georgia,serif;
  --mono:'JetBrains Mono',ui-monospace,SFMono-Regular,Menlo,monospace;
  /* ── space ── */
  --s1:4px;--s2:8px;--s3:14px;--s4:22px;--s5:34px;--s6:52px;--s7:78px;--s8:112px;
  --pad:clamp(24px,5vw,64px);
  font-family:'Pretendard Variable',Pretendard,'Malgun Gothic',
    -apple-system,'Apple SD Gothic Neo',sans-serif;
  color:var(--tx);background:#fff;font-size:var(--t-body);line-height:1.6;
  -webkit-font-smoothing:antialiased;letter-spacing:-.2px;}
.jm *,.jm *::before,.jm *::after{box-sizing:border-box;}
.jm button{font-family:inherit;cursor:pointer;}
/* 12/25 — 좁은 버튼에서 아이콘이 너비 0으로 눌려 사라지지 않게(휴대폰 「전체 분류」 ≡ 가 없어지고 간격만 남아 글자가 오른쪽으로 밀려 보였음) */
.jm svg.lucide{flex-shrink:0;} .jm .jm-gnb>button{flex-shrink:0;}
/* 키보드 포커스 — 밝은 면에서는 CI 블루, 짙은 면에서는 라임.
   한 가지 색만 쓰면 파란 배너 위에서 링이 보이지 않습니다. */
.jm :focus-visible{outline:2px solid var(--pt);outline-offset:2px;border-radius:var(--r1);}
.jm-hero :focus-visible,.jm-svc :focus-visible,.jm-up[data-tone] :focus-visible,
.jm-coll :focus-visible,.jm-cathero[data-dark="1"] :focus-visible,
.jm-pw-h :focus-visible{outline-color:var(--lime);}
/* 12/20 — 검색 입력칸은 바깥 상자가 이미 파랗게 테두리를 그리므로 안쪽 입력칸에 초점 테두리를 또 그리지 않습니다.
   (안쪽 칸의 둥근 모서리 · 위치가 바깥 상자와 몇 px 어긋나 보였음 — 인광님) */
.jm .jm-srch input:focus-visible,.jm .jm-srchbig input:focus-visible{outline:none;}
/* 12/21 — 키보드(Tab)로 들어왔을 때는 바깥 상자에 초점 고리를 그립니다. A 상자는 평소에도 파란 테두리라 변화가 안 보였음(외부 UX 검토) */
.jm .jm-srch-box:has(input:focus-visible),.jm .jm-srchbig:has(input:focus-visible){outline:3px solid rgba(32,59,161,.35);outline-offset:2px;}
.jm .jm-srchbig:focus-within{border-color:var(--pt);box-shadow:0 0 0 3px rgba(32,59,161,.12);}
.jm-w{max-width:1200px;margin:0 auto;padding:0 var(--pad);}

/* ── 브랜드 바 (CI 블루) ── */
.jm-svc{background:var(--pt);overflow:hidden;max-height:38px;
  transition:max-height .26s cubic-bezier(.2,.7,.2,1),opacity .2s;}
.jm-hd[data-shrink="1"] .jm-svc{max-height:0;opacity:0;}
.jm-svc-in{max-width:1200px;margin:0 auto;padding:0 var(--pad);height:38px;
  display:flex;align-items:center;justify-content:space-between;gap:var(--s3);}
.jm-svc-t{display:flex;align-items:stretch;height:38px;}
.jm-svc-t button,.jm-svc-t a{background:none;border:none;padding:0 17px;font-size:13px;
  color:rgba(255,255,255,.72);white-space:nowrap;position:relative;transition:color .16s;}
.jm-svc-t button:hover,.jm-svc-t a:hover{color:#fff;}
.jm-svc-t a{display:flex;align-items:center;text-decoration:none;}
.jm-svc-t button[data-on="1"]{color:var(--lime);font-weight:700;}
.jm-svc-t button[data-on="1"]::after{content:'';position:absolute;left:17px;right:17px;
  bottom:0;height:2px;background:var(--lime);}
.jm-svc-r{display:flex;align-items:center;gap:var(--s2);font-size:12px;
  color:rgba(255,255,255,.45);}
/* 자주 쓰는 이동 링크입니다. 글자 높이(15px)만큼만 눌리면 빗나가기 쉬워
   줄 전체 높이를 누를 수 있게 합니다. 글자 크기는 그대로입니다. */
.jm-svc-r button{background:none;border:none;font-size:12px;
  color:rgba(255,255,255,.88);padding:0 7px;height:38px;
  display:flex;align-items:center;white-space:nowrap;}
.jm-svc-r button:hover{color:#fff;}

.jm-link{background:none;border:none;padding:0;font:inherit;color:var(--tx2);
  text-decoration:underline;text-underline-offset:3px;}
.jm-link:hover{color:var(--pt);}

/* ── 본 헤더 ── */
.jm-hd{background:#fff;position:sticky;top:0;z-index:40;border-bottom:1px solid var(--ln);}
html,body{overflow-anchor:none;}
.jm-hd-in{max-width:1200px;margin:0 auto;padding:0 var(--pad);height:98px;   /* 12/23 — 검색창을 키우며 80 → 98 */
  display:flex;align-items:center;gap:var(--s5);
  transition:height .26s cubic-bezier(.2,.7,.2,1);}
.jm-hd[data-shrink="1"] .jm-hd-in{height:70px;}
.jm-hd-cat{display:none;}
@media (min-width:901px){
  .jm-hd[data-shrink="1"] .jm-hd-cat{display:inline-flex;align-items:center;gap:6px;flex-shrink:0;height:38px;padding:0 12px 0 10px;margin-right:4px;
    border:1px solid var(--ln);border-radius:10px;background:#fff;color:var(--tx);font:inherit;font-size:14px;font-weight:600;cursor:pointer;}
  .jm-hd[data-shrink="1"] .jm-hd-cat:hover,.jm-hd[data-shrink="1"] .jm-hd-cat[data-on="1"]{border-color:var(--pt);color:var(--pt);}
}
.jm-hd[data-shrink="1"]{box-shadow:0 2px 12px rgba(18,41,45,.07);}

/* 로고 */
.jm-lg{background:none;border:none;padding:0;display:flex;align-items:center;gap:12px;
  flex-shrink:0;}
.jm-lg-tx{text-align:left;line-height:1.1;}
.jm-lg-tx b{display:block;font-size:20px;font-weight:750;letter-spacing:-1px;color:var(--tx);
  transition:font-size .26s;}
.jm-lg-tx em{display:block;font-style:normal;font-family:var(--mono);font-size:11px;
  color:var(--tx3);letter-spacing:1.4px;margin-top:3px;overflow:hidden;
  transition:max-height .26s,opacity .2s,margin-top .26s;max-height:14px;}
.jm-hd[data-shrink="1"] .jm-lg-tx b{font-size:17px;}
.jm-hd[data-shrink="1"] .jm-lg-tx em{max-height:0;opacity:0;margin-top:0;}

/* 검색 */
.jm-srch-sc{position:relative;flex-shrink:0;}
.jm-srch-sc>button{height:100%;background:none;border:none;padding:0 14px 0 20px;
  display:flex;align-items:center;gap:6px;font-size:15px;font-weight:600;color:var(--tx);
  white-space:nowrap;border-radius:26px 0 0 26px;}
.jm-srch-sc>button:hover{color:var(--pt);}
.jm-srch-sc::after{content:'';position:absolute;right:0;top:50%;transform:translateY(-50%);
  width:1px;height:18px;background:var(--ln);}
.jm-srch-menu{position:absolute;top:calc(100% + 10px);left:8px;min-width:150px;
  background:#fff;border:1px solid var(--ln);border-radius:var(--r2);box-shadow:var(--sh2);
  list-style:none;margin:0;padding:6px;z-index:50;}
.jm-srch-menu button{width:100%;display:flex;align-items:center;justify-content:space-between;
  gap:10px;background:none;border:none;padding:9px 12px;font-size:13px;color:var(--tx2);
  border-radius:var(--r1);text-align:left;}
.jm-srch-menu button:hover{background:var(--paper);color:var(--tx);}
.jm-srch-menu button[data-on="1"]{color:var(--pt);font-weight:700;background:var(--pt-tint);}
.jm-srch input{flex:1;border:none;outline:none;background:none;padding:0 14px;
  font-size:16px;font-family:inherit;color:var(--tx);cursor:pointer;min-width:0;}
.jm-srch input::placeholder{color:var(--tx3);} .jm-srch input{text-overflow:ellipsis;}
.jm-srch-go{flex-shrink:0;width:58px;background:none;border:none;display:flex;
  align-items:center;justify-content:center;color:var(--pt);
  border-radius:0 26px 26px 0;}
.jm-srch-go svg{width:21px;height:21px;}
.jm-srch-go:hover{background:var(--pt-tint);}

/* 기능 */
.jm-hd-ac{display:flex;align-items:center;gap:var(--s1);flex-shrink:0;margin-left:auto;}
.jm-hd-ic{width:44px;height:44px;background:none;border:none;border-radius:50%;
  position:relative;display:flex;align-items:center;justify-content:center;color:var(--tx2);
  transition:background .16s,color .16s;}
.jm-hd-ic:hover{background:var(--paper);color:var(--pt);}
.jm-hd-ic em{position:absolute;top:2px;right:1px;font-style:normal;background:var(--red);
  color:#fff;font-size:11px;font-weight:700;min-width:17px;height:17px;
  border-radius:var(--pill);display:flex;align-items:center;justify-content:center;padding:0 5px;}
.jm-hd-login{background:var(--pt);color:#fff;border:none;font-size:15px;font-weight:600;
  padding:13px 22px;border-radius:var(--pill);margin-left:var(--s2);transition:background .16s;}
.jm-hd-login:hover{background:var(--pt2);}
.jm-hd-me{display:flex;align-items:center;gap:var(--s2);margin-left:var(--s2);}
.jm-hd-me span{font-size:13px;color:var(--tx);font-weight:600;white-space:nowrap;}
.jm-hd-out{background:none;border:1px solid var(--ln);color:var(--tx2);font-size:12px;
  padding:8px 14px;border-radius:var(--pill);white-space:nowrap;}
.jm-hd-out:hover{border-color:var(--pt);color:var(--pt);}

/* 2단 분류 */
.jm-hd-r2{border-top:1px solid var(--ln2);overflow:hidden;max-height:50px;
  transition:max-height .26s cubic-bezier(.2,.7,.2,1),opacity .2s;}
.jm-hd[data-shrink="1"] .jm-hd-r2{max-height:0;opacity:0;border-top-color:transparent;}
.jm-gnb{max-width:1200px;margin:0 auto;padding:0 var(--pad);height:50px;
  display:flex;align-items:center;gap:2px;overflow-x:auto;}
.jm-gnb button{background:none;border:none;padding:8px 14px;font-size:15px;color:var(--tx2);
  white-space:nowrap;border-radius:var(--pill);font-weight:500;letter-spacing:-.3px;
  transition:background .16s,color .16s;}
.jm-gnb button:hover{background:var(--paper);color:var(--tx);}
.jm-gnb button[data-on="1"]{background:var(--pt-tint);color:var(--pt);font-weight:700;}
.jm-bg{display:flex;align-items:center;gap:7px;font-weight:700 !important;color:var(--tx) !important;}
.jm-bg[data-on="1"]{background:var(--pt) !important;color:#fff !important;}
.jm-hd-div{width:1px;height:16px;background:var(--ln);flex-shrink:0;margin:0 8px;}
.jm-gnb-sp{flex:1;}
.jm-gnb a.jm-gnb-a{display:flex;align-items:center;padding:8px 14px;font-size:15px;color:var(--tx2);text-decoration:none;border-radius:var(--r2);white-space:nowrap;}
.jm-gnb a.jm-gnb-a:hover{background:var(--paper);color:var(--tx);}
.jm-gnb-new{font-style:normal;margin-left:5px;padding:1px 5px;border-radius:999px;background:var(--lime,#C7F04A);color:#12292D;
  font-size:10px;font-weight:700;letter-spacing:.02em;vertical-align:1px;}
/* SNB — 분류 화면 안의 하위 탭 */
.jm-snb{display:flex;gap:var(--s2);flex-wrap:wrap;margin:0 0 var(--s4);padding-bottom:var(--s4);border-bottom:1px solid var(--ln2);}
.jm-snb button{height:36px;padding:0 14px;border-radius:999px;border:1px solid var(--ln);background:var(--card);
  color:var(--tx2);font-size:14px;font-weight:500;white-space:nowrap;cursor:pointer;}
.jm-snb button i{font-style:normal;color:var(--tx3);font-size:12px;margin-left:3px;font-variant-numeric:tabular-nums;}
.jm-snb button:hover{border-color:var(--tx3);color:var(--tx);}
.jm-snb button[data-on="1"]{background:var(--pt);border-color:var(--pt);color:#fff;font-weight:700;}
.jm-snb button[data-on="1"] i{color:rgba(255,255,255,.75);}
@media (max-width:640px){
  .jm-snb{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;margin-left:calc(var(--pad) * -1);margin-right:calc(var(--pad) * -1);padding-left:var(--pad);padding-right:var(--pad);}
  .jm-snb::-webkit-scrollbar{display:none;}
}

@media (prefers-reduced-motion:reduce){
  .jm-svc,.jm-hd-in,.jm-hd-r2,.jm-srch,.jm-lg-tx b,.jm-lg-tx em,
  .jm-srch-panel,.jm-srch-inner,.jm-srch-box{transition:none;}
  .jm-srch-veil{animation:none;}
}


/* ── 검색 패널 ──
   자리(jm-srchwrap)는 검색창 높이만 차지하고,
   테두리를 지닌 박스(jm-srch-box)가 그 위에 떠서 아래로 펼쳐집니다.
   이렇게 해야 패널이 열려도 헤더 높이가 변하지 않습니다. ── */
/* 12/23 — 44 → 54px(스크롤 뒤 38 → 46). 큰 배너 · 굵은 제목 옆에서 얇아 보인다는 인광님 의견 */
.jm-srchwrap{flex:1;max-width:620px;position:relative;height:54px;
  transition:height .26s;}
.jm-hd[data-shrink="1"] .jm-srchwrap{height:46px;}
.jm-srchwrap[data-open="1"]{height:54px;transition:none;}
.jm-srch-box{position:absolute;top:0;left:0;right:0;z-index:52;
  border:2px solid var(--pt);border-radius:27px;background:#fff;
  box-shadow:0 0 0 rgba(18,41,45,0);
  transition:border-radius .28s cubic-bezier(.2,.75,.25,1),
    box-shadow .3s ease;}
.jm-srchwrap[data-open="1"] .jm-srch-box{border-radius:27px 27px 20px 20px;
  box-shadow:0 18px 40px rgba(18,41,45,.16);}
.jm-srch{display:flex;align-items:stretch;height:50px;background:none;}
.jm-hd[data-shrink="1"] .jm-srch{height:42px;}
.jm-srchwrap[data-open="1"] .jm-srch{height:50px;}
.jm-srch-x{flex-shrink:0;width:34px;background:none;border:none;display:flex;
  align-items:center;justify-content:center;color:var(--tx3);}
.jm-srch-x:hover{color:var(--tx);}
.jm-srch input{cursor:text;}

.jm-srch-veil{position:fixed;top:0;right:0;bottom:0;left:0;z-index:51;background:rgba(11,11,12,.18);
  animation:jm-veil .26s ease both;}
@keyframes jm-veil{from{opacity:0;}to{opacity:1;}}
/* 패널은 항상 자리에 두고 높이로 여닫습니다 — 그래야 부드럽게 펼쳐집니다 */
.jm-srch-panel{max-height:0;overflow:hidden;border-radius:0 0 18px 18px;
  visibility:hidden;pointer-events:none;
  transition:max-height .3s cubic-bezier(.2,.75,.25,1),visibility 0s .3s;}
.jm-srch-panel[data-open="1"]{max-height:66vh;overflow-y:auto;
  visibility:visible;pointer-events:auto;transition:max-height .3s cubic-bezier(.2,.75,.25,1);}
.jm-srch-inner{border-top:1px solid var(--ln2);padding:var(--s4) var(--s4) 0;
  opacity:0;transform:translateY(-6px);
  transition:opacity .22s ease .06s,transform .28s cubic-bezier(.2,.75,.25,1) .04s;}
.jm-srch-panel[data-open="1"] .jm-srch-inner{opacity:1;transform:none;}
.jm-sp-h{display:block;font-size:13px;font-weight:700;color:var(--tx);margin-bottom:12px;}

/* 추천 검색어 */
.jm-sp-sug{padding-bottom:var(--s4);border-bottom:1px solid var(--ln2);}
.jm-sp-sug div{display:flex;gap:6px;flex-wrap:wrap;}
.jm-sp-sug button{background:var(--paper);border:1px solid var(--ln);border-radius:var(--pill);
  padding:8px 15px;font-size:13px;color:var(--tx2);}
.jm-sp-sug button:hover{background:var(--pt-tint);border-color:var(--pt);color:var(--pt);}

/* 3단 */
.jm-sp-cols{display:grid;grid-template-columns:1fr 1.15fr 1fr;gap:var(--s4);
  padding:var(--s4) 0;}
.jm-sp-col{min-width:0;}
.jm-sp-ch{display:flex;align-items:baseline;justify-content:space-between;gap:8px;
  margin-bottom:11px;}
.jm-sp-ch b{font-size:13px;font-weight:700;color:var(--tx);white-space:nowrap;}   /* 12/20 — 패널이 좁으면 「인기 / 검색어」로 꺾이던 것 */
.jm-sp-ch span{white-space:nowrap;}
.jm-sp-ch span{font-size:11px;color:var(--tx3);}
.jm-sp-ch button{background:none;border:none;font-size:12px;color:var(--tx3);padding:0;}
.jm-sp-ch button:hover{color:var(--red);}
.jm-sp-empty{font-size:12px;color:var(--tx3);margin:0;padding:8px 0;}

.jm-sp-rec{display:flex;align-items:center;gap:8px;}
.jm-sp-rec>button:first-child{flex:1;background:none;border:none;text-align:left;
  font-size:13px;color:var(--tx2);padding:7px 0;overflow:hidden;text-overflow:ellipsis;
  white-space:nowrap;}
.jm-sp-rec>button:first-child:hover{color:var(--pt);}
.jm-sp-rec>button:last-child{background:none;border:none;color:var(--tx3);display:flex;
  padding:4px;border-radius:50%;flex-shrink:0;}
.jm-sp-rec>button:last-child:hover{background:var(--paper);color:var(--red);}

.jm-sp-hit{display:flex;align-items:center;gap:10px;width:100%;background:none;border:none;
  padding:7px 6px;border-radius:var(--r1);text-align:left;}
.jm-sp-hit:hover{background:var(--paper);}
.jm-sp-cv{flex-shrink:0;line-height:0;}
.jm-sp-cv svg{border-radius:var(--r1);box-shadow:0 2px 6px rgba(0,0,0,.14);}
.jm-sth.is-c{display:inline-block;line-height:0;background:none;box-shadow:none;border:none;}
.jm-sth.is-c .jc-art.is-s{width:100%;height:100%;border-radius:9px;}
.jm-sp-cv .jm-sth.is-c svg,.jm-mth .jm-sth.is-c svg{box-shadow:none;border-radius:0;}
.jm-sp-tx{flex:1;min-width:0;}
.jm-sp-tx b{display:block;font-size:13px;font-weight:600;color:var(--tx);
  overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.jm-sp-tx em{display:block;font-style:normal;font-size:11px;color:var(--tx3);margin-top:2px;
  overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.jm-sp-pr{flex-shrink:0;font-size:13px;font-weight:700;color:var(--tx);}

.jm-sp-hot{list-style:none;margin:0;padding:0;}
.jm-sp-hot button{display:flex;align-items:center;gap:10px;width:100%;background:none;
  border:none;padding:5px 4px;border-radius:var(--r1);text-align:left;}
.jm-sp-hot button:hover{background:var(--paper);}
.jm-sp-hot i{font-style:normal;font-family:var(--mono);font-size:12px;color:var(--tx3);
  width:20px;flex-shrink:0;}
.jm-sp-hot i[data-top="1"]{color:var(--pt);font-weight:700;}
.jm-sp-hot span{flex:1;font-size:13px;color:var(--tx2);overflow:hidden;
  text-overflow:ellipsis;white-space:nowrap;}
.jm-sp-hot em{font-style:normal;font-family:var(--mono);font-size:11px;flex-shrink:0;}
.jm-sp-hot em[data-d="up"]{color:var(--red);}
.jm-sp-hot em[data-d="dn"]{color:var(--pt);}
.jm-sp-hot em[data-d="same"]{color:var(--tx3);}

/* 자동완성 */
.jm-sp-auto{padding-bottom:var(--s3);}
.jm-sp-none{font-size:13px;color:var(--tx2);margin:0;padding:var(--s3) 6px;line-height:1.8;}
.jm-sp-more{width:100%;background:var(--paper);border:none;border-radius:var(--r1);
  padding:11px;font-size:13px;font-weight:600;color:var(--pt);margin-top:8px;}
.jm-sp-more:hover{background:var(--pt-tint);}

.jm-sp-foot{display:flex;align-items:center;justify-content:space-between;
  border-top:1px solid var(--ln2);margin:0 calc(var(--s4) * -1);padding:12px var(--s4);
  position:sticky;bottom:0;background:#fff;border-radius:0 0 18px 18px;}
.jm-sp-foot button{background:none;border:none;font-size:13px;color:var(--tx2);padding:4px;}
.jm-sp-foot button:hover{color:var(--pt);}
.jm-sp-foot button:last-child{font-weight:600;color:var(--tx);}

@media (max-width:640px){.jm-sp-cols{grid-template-columns:1fr;gap:var(--s3);}}   /* 12/24 — 900 → 640: 태블릿에서 검색창이 넓어져 세 칸으로 */

/* mega */
.jm-mega{position:absolute;left:0;right:0;top:100%;background:#fff;z-index:40;
  box-shadow:var(--sh2);border-radius:0 0 var(--r3) var(--r3);overflow:hidden;
  animation:jm-fade .2s ease both;}
@keyframes jm-fade{from{opacity:0;transform:translateY(-6px);}to{opacity:1;transform:none;}}
.jm-mega-in{max-width:1200px;margin:0 auto;padding:32px var(--pad) 46px;}
.jm-mega-h{display:flex;align-items:center;justify-content:space-between;margin-bottom:30px;}
.jm-mega-h b{font-size:20px;font-weight:700;color:var(--tx);display:flex;align-items:center;
  gap:10px;letter-spacing:-.6px;}
.jm-mega-h b::before{content:'';width:4px;height:19px;background:var(--pt);border-radius:var(--pill);}
.jm-mega-h button{background:none;border:none;color:var(--tx3);display:flex;padding:6px;border-radius:50%;}
.jm-mega-h button:hover{background:var(--paper);color:var(--tx);}
.jm-mega-cols{display:grid;grid-template-columns:repeat(5,1fr);gap:24px;}
.jm-mega-cols h5{font-size:14px;font-weight:700;color:var(--tx);margin:0 0 16px;letter-spacing:-.4px;}
.jm-mega-cols ul{list-style:none;margin:0;padding:0;}
.jm-mega-cols li{font-size:13px;color:var(--tx2);line-height:2.1;}
.jm-mega-cols li ul li{padding-left:12px;font-size:13px;color:var(--tx3);}
.jm-mega-cols h5 button,.jm-mega-cols li button{background:none;border:none;padding:0;
  font:inherit;color:inherit;text-align:left;}
.jm-mega-cols h5 button:hover,.jm-mega-cols li button:hover{color:var(--pt);}

/* page */
.jm-page{padding-top:var(--s5);padding-bottom:var(--s8);min-height:46vh;}
.jm-crumb{display:flex;align-items:center;justify-content:flex-end;gap:6px;
  font-size:12px;color:var(--tx3);margin-bottom:36px;flex-wrap:wrap;}
.jm-crumb button{background:none;border:none;padding:6px 4px;margin:-6px -4px;
  font-size:12px;color:var(--tx3);}
.jm-crumb button:hover{color:var(--ink);text-decoration:underline;text-underline-offset:2px;}
.jm-crumb-l{justify-content:flex-start;margin-bottom:var(--s3);}
.jm-cathero[data-dark="1"] .jm-crumb,
.jm-cathero[data-dark="1"] .jm-crumb button{color:rgba(255,255,255,.6);}
.jm-cathero[data-dark="1"] .jm-crumb button:hover{color:#fff;}
.jm-mega-cols h5 button,.jm-mega-cols li button{background:none;border:none;padding:0;
  font:inherit;color:inherit;text-align:left;}
.jm-mega-cols h5 button:hover,.jm-mega-cols li button:hover{color:var(--pt);
  text-decoration:underline;text-underline-offset:3px;}
.jm-ttl{text-align:center;margin-bottom:38px;}
.jm-ttl h2{font-size:24px;font-weight:700;letter-spacing:-.8px;margin:0 0 10px;color:#1A1A1A;}
.jm-ttl p{font-size:13px;color:var(--tx3);margin:0;}

/* ── category hero ── */
.jm-cathero{position:relative;min-height:300px;overflow:hidden;display:flex;align-items:center;}
.jm-cathero-in{position:relative;z-index:2;max-width:1200px;width:100%;margin:0 auto;
  padding:var(--s6) var(--pad);}
.jm-cathero-en{display:block;font-family:var(--mono);font-size:11px;letter-spacing:1.8px;
  color:var(--pt);margin-bottom:var(--s3);font-weight:500;}
.jm-cathero h2{font-size:clamp(32px,4.6vw,58px);font-weight:750;letter-spacing:-2.6px;
  color:var(--tx);margin:0 0 var(--s3);line-height:1.1;}
.jm-cathero p{font-size:15px;color:var(--tx2);margin:0 0 var(--s4);line-height:1.8;}
.jm-cathero-n{display:inline-flex;align-items:center;gap:8px;font-size:14px;letter-spacing:-.2px;font-weight:500;
  color:var(--tx2);}
.jm-cathero-n::before{content:"";width:18px;height:2px;background:currentColor;opacity:.5;}
.jm-cathero-n b{font-weight:800;color:var(--tx);}
.jm-cathero[data-dark="1"] .jm-cathero-en{color:#fff;}
.jm-cathero[data-dark="1"] h2{color:#fff;}
.jm-cathero[data-dark="1"] p{color:rgba(255,255,255,.75);}
.jm-cathero[data-dark="1"] .jm-cathero-n{color:rgba(255,255,255,.78);}
.jm-cathero[data-dark="1"] .jm-cathero-n b{color:#fff;}

/* ── 곡집 페이지 ── */
.jm-bookhero{background:var(--paper);}
.jm-bookhero-in{max-width:1200px;margin:0 auto;padding:var(--s7) var(--pad);display:grid;
  grid-template-columns:auto 1fr;gap:var(--s6);align-items:center;}
.jm-bookhero-art svg{filter:drop-shadow(0 18px 40px rgba(0,0,0,.2));border-radius:var(--r2);}
.jm-bookhero .jm-hero-k{color:var(--pt);font-weight:600;}
.jm-bookhero h2{font-size:40px;font-weight:600;letter-spacing:-1.5px;color:var(--ink);
  margin:var(--s2) 0 var(--s3);line-height:1.35;}
.jm-bookhero p{font-size:15px;color:var(--tx2);line-height:2;margin:0 0 var(--s4);max-width:460px;}
.jm-bookhero-a{display:flex;align-items:center;gap:var(--s4);flex-wrap:wrap;}
.jm-booktbl{width:100%;border-collapse:collapse;}
.jm-booktbl th{border-top:1px solid var(--ink);border-bottom:1px solid var(--ln);
  background:#FAFAFA;padding:11px 12px;font-size:var(--t-xs);color:var(--tx2);font-weight:400;text-align:left;}
.jm-booktbl td{border-bottom:1px solid var(--ln2);padding:15px 12px;font-size:13px;
  color:var(--tx2);vertical-align:middle;}
.jm-booktbl tr:hover td{background:#FCFCFB;}
.jm-bt-no{font-size:var(--t-xs);color:var(--tx3);letter-spacing:.5px;}
.jm-booktitle{background:none;border:none;padding:0;font-size:15px;color:var(--ink);
  font-weight:500;text-align:left;}
.jm-booktitle:hover{color:var(--pt);text-decoration:underline;text-underline-offset:3px;}

/* ── 검색 ── */
.jm-srchtabs{display:flex;gap:4px;margin-bottom:var(--s3);flex-wrap:wrap;}
.jm-srchtabs button{background:#fff;border:1px solid var(--ln);border-radius:var(--pill);
  padding:9px 17px;font-size:13px;color:var(--tx2);font-weight:500;display:flex;
  align-items:center;gap:7px;}
.jm-srchtabs button:hover{border-color:var(--pt);color:var(--pt);}
.jm-srchtabs button[data-on="1"]{background:var(--pt);border-color:var(--pt);color:#fff;
  font-weight:700;}
.jm-srchtabs em{font-style:normal;font-family:var(--mono);font-size:11px;opacity:.75;}
.jm-srchbig{display:flex;align-items:center;gap:var(--s3);background:#fff;
  border:2px solid var(--pt);border-radius:var(--pill);padding:var(--s3) var(--s4);
  margin-bottom:var(--s5);}
.jm-srchbig input{flex:1;border:none;outline:none;font-size:20px;font-family:inherit;
  color:var(--ink);letter-spacing:-.6px;background:none;}
.jm-srchbig input::placeholder{color:var(--tx3);font-weight:300;}
.jm-srchbig button{background:none;border:none;color:var(--tx3);display:flex;padding:4px;}
.jm-srch-sug{padding:var(--s5) 0;}
.jm-srch-sug>span{display:block;font-size:var(--t-sm);color:var(--tx3);margin-bottom:var(--s3);}
.jm-srch-sug div{display:flex;gap:7px;flex-wrap:wrap;}
.jm-srch-sug button{border:1px solid var(--ln);background:#fff;font-size:13px;color:var(--tx2);
  padding:10px 18px;border-radius:var(--pill);}
.jm-srch-sug button:hover{border-color:var(--pt);color:var(--pt);}
.jm-srch-n{font-size:var(--t-sm);color:var(--tx2);margin:0 0 var(--s2);}
.jm-srch-n b{color:var(--ink);font-weight:600;}

/* ── 이용 안내 ── */
.jm-steps3{display:grid;grid-template-columns:repeat(3,1fr);gap:var(--s3);margin-top:var(--s5);}
.jm-steps3>div{padding:var(--s5) var(--s4);background:var(--paper);border-radius:var(--r3);}
.jm-steps3 span{display:block;font-size:var(--t-xs);color:var(--pt);letter-spacing:1.6px;
  font-weight:600;margin-bottom:var(--s2);}
.jm-steps3 b{display:block;font-size:17px;font-weight:600;color:var(--ink);letter-spacing:-.7px;
  margin-bottom:var(--s2);}
.jm-steps3 p{font-size:var(--t-sm);color:var(--tx2);line-height:1.9;margin:0;}
.jm-faq>div{border-bottom:1px solid var(--ln2);padding:var(--s4) 0;}
.jm-guide-cs{background:var(--paper);border-radius:var(--r4);padding:var(--s6);
  text-align:center;margin-top:var(--s7);}
.jm-guide-cs b{display:block;font-size:20px;font-weight:700;color:var(--ink);
  letter-spacing:-.7px;margin-bottom:var(--s2);}
.jm-guide-cs span{display:block;font-size:var(--t-sm);color:var(--tx2);margin-bottom:var(--s5);
  line-height:1.85;}
.jm-guide-cs-a{display:inline-flex;align-items:center;gap:9px;background:var(--pt);color:#fff;
  border:none;border-radius:var(--pill);height:52px;padding:0 32px;font-size:15px;
  font-weight:600;letter-spacing:-.3px;transition:background .16s,transform .16s,box-shadow .16s;}
.jm-guide-cs-a:hover{background:var(--pt2);transform:translateY(-1px);
  box-shadow:0 8px 20px rgba(20,40,160,.24);}
.jm-guide-cs-a i{font-style:normal;transition:transform .22s;display:inline-block;}
.jm-guide-cs-a:hover i{transform:translateX(4px);}


/* ══ C 플레이어형(12/19 초안 · 3차) ══
   3차(저녁): 분류(GNB)를 왼쪽 메뉴로 옮기고 헤더는 한 줄. 강조색은 CI 파랑(메뉴 · 숫자)과 라임(듣기)만.
   기록: 2차 — 왼쪽 메뉴 없음 · 먹색 강조 / 1차 — 왼쪽 메뉴 + 분홍·보라 그라데이션 */
.jc{--jc-ink:#101223;--jc-sub:#6C7085;--jc-ln:#E9E9F0;--jc-bg:#F6F6F9;position:relative;
  background:var(--jc-bg);color:var(--jc-ink);padding:0 0 72px;   /* 12/20 — 아래 재생 바를 빼서 140 → 72 */font-family:var(--sans,'Pretendard Variable',Pretendard,sans-serif);}
.jc-shell{display:block;}
/* C 컬렉션 (12/20) */
.jc-coll .jc-main{padding-top:22px;gap:36px;}
.jc-coll-hero{grid-template-columns:minmax(0,1fr);min-height:320px;}
.jc-coll-hero .jc-hero-tx{max-width:640px;}
.jc-coll-h{margin:0;font-size:clamp(36px,4.4vw,58px);font-weight:900;line-height:1.02;letter-spacing:-.05em;}
.jc-coll-st{display:flex;gap:28px;margin:0 0 24px;}
.jc-coll-st dt{font-size:12px;color:rgba(255,255,255,.72);}
.jc-coll-st dd{margin:3px 0 0;font-size:20px;font-weight:800;letter-spacing:-.02em;font-variant-numeric:tabular-nums;}
.jc-coll-body{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,2fr);gap:20px;align-items:start;}
.jc-coll-why{font-size:15px;line-height:1.8;}
.jc-coll-sum{font-size:13px;color:var(--jc-sub);}
.jc-coll-more{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px;}
.jc-coll-card{position:relative;display:block;padding:0;border:none;background:none;cursor:pointer;border-radius:20px;overflow:hidden;text-align:left;}
.jc-coll-card .jc-art{transition:transform .35s ease;}
.jc-coll-card:hover .jc-art{transform:scale(1.03);}
.jc-coll-card > span{position:absolute;left:16px;top:14px;z-index:3;font-size:11px;font-weight:700;letter-spacing:.12em;color:rgba(255,255,255,.85);}
@media (max-width:1000px){ .jc-coll-body{grid-template-columns:minmax(0,1fr);} .jc-coll-more{grid-template-columns:repeat(2,minmax(0,1fr));} }
@media (max-width:760px){ .jm-hero-in{grid-template-columns:1fr;padding-bottom:var(--s6);} .jm-hero-art{height:220px;} .jm-bookhero-in{grid-template-columns:1fr;justify-items:start;gap:var(--s4);} .jm-bookhero-art svg{width:160px;} }
@media (max-width:760px){ .jc-coll-st{gap:18px;} .jc-coll-st dd{font-size:17px;} }

/* 본문 */
.jc-main{min-width:0;max-width:1200px;margin:0 auto;padding:36px 24px 0;display:flex;flex-direction:column;gap:44px;}   /* 12/20 다시 가운데 */
.jc-chips{display:none;}
.jc-greet{margin-bottom:-18px;display:flex;align-items:flex-end;justify-content:space-between;gap:20px;}
.jc-greet-go{flex:none;display:flex;align-items:center;gap:12px;padding:9px 12px 9px 9px;border:1px solid var(--jc-ln,#E6E6EE);border-radius:16px;background:#fff;cursor:pointer;color:inherit;font:inherit;text-align:left;transition:border-color .15s,box-shadow .15s;}
.jc-greet-go:hover{border-color:var(--pt,#203BA1);box-shadow:0 6px 18px rgba(32,59,161,.10);}
.jc-greet-d{display:grid;place-items:center;min-width:58px;height:40px;padding:0 10px;border-radius:11px;background:var(--pt,#203BA1);color:#fff;font-weight:900;font-size:16px;letter-spacing:-.02em;font-variant-numeric:tabular-nums;}
.jc-greet-go b{display:block;font-size:14.5px;font-weight:800;}
.jc-greet-go em{display:block;margin-top:2px;font-style:normal;font-size:12px;color:var(--jc-sub);}
@media (max-width:760px){ .jc-greet{flex-direction:column;align-items:stretch;gap:12px;} .jc-greet-go{align-self:flex-start;} }
.jc-greet p{margin:0 0 6px;font-size:14px;font-weight:600;color:var(--jc-sub);}
.jc-greet h1{margin:0;font-size:clamp(24px,2.4vw,32px);font-weight:800;letter-spacing:-.035em;line-height:1.3;}
.jc-greet h1 b{color:var(--pt,#203BA1);}
.jc-top-row{display:grid;grid-template-columns:minmax(0,1fr);gap:20px;}   /* 12/20 — 절기 카드를 빼서 배너 한 칸. 기록: minmax(0,1fr) 288px */
.jc-mid-row{display:grid;grid-template-columns:minmax(0,1fr) 288px;gap:20px;align-items:start;}
.jc-card{background:#fff;border-radius:24px;padding:24px;border:1px solid var(--jc-ln);}
.jc-card-h{margin:0 0 14px;font-size:13px;font-weight:600;color:var(--jc-sub);}
.jc-sec-h{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;margin:0 0 16px;}
.jc-sec-k{margin:0 0 4px;font-size:11px;font-weight:800;letter-spacing:.16em;color:var(--pt,#203BA1);}
.jc-sec-h h2{margin:0;font-size:22px;font-weight:800;letter-spacing:-.03em;}
.jc-more{display:inline-flex;align-items:center;gap:2px;border:none;background:none;color:var(--jc-sub);font-size:13px;font-weight:600;cursor:pointer;padding:6px 0;}
.jc-more:hover{color:var(--jc-ink);}

.jc-bt{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:46px;padding:0 22px;border-radius:999px;font-size:14px;font-weight:700;cursor:pointer;border:1px solid transparent;transition:background .18s,color .18s,transform .18s;}
.jc-bt.is-lime{background:var(--lime,#C7F04A);color:#12292D;}
.jc-bt.is-lime:hover{background:#fff;}
.jc-bt.is-glass{background:rgba(255,255,255,.12);border-color:rgba(255,255,255,.35);color:#fff;-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);}
.jc-bt.is-glass:hover{background:rgba(255,255,255,.22);}
.jc-bt.is-soft{width:100%;background:#F3F4F8;color:var(--jc-ink);}
.jc-bt.is-soft:hover{background:#E9EAF1;}
.jc-bt.is-ink{background:var(--jc-ink);color:#fff;}
.jc-bt.is-ink:hover{background:#2A2D45;}

/* 곡 그림 — 번지는 색면 + 잘린 반투명 음자리표 + 고운 알갱이 */
.jc-art{position:relative;overflow:hidden;aspect-ratio:1;border-radius:18px;isolation:isolate;
  background:radial-gradient(120% 90% at var(--x) 0%,var(--c) 0,transparent 55%),radial-gradient(90% 80% at 100% 100%,var(--b) 0,transparent 60%),radial-gradient(80% 70% at 0% 100%,var(--a) 0,transparent 70%),var(--a);}
.jc-art::after{content:"";position:absolute;inset:0;z-index:1;opacity:.18;mix-blend-mode:overlay;pointer-events:none;
  background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='140' height='140'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");}
.jc-clef{position:absolute;inset:0;width:100%;height:100%;}
.jc-art-t{position:absolute;inset:auto 0 0 0;z-index:2;display:flex;flex-direction:column;align-items:flex-start;text-align:left;gap:3px;padding:40px 16px 14px;
  background:linear-gradient(180deg,transparent,color-mix(in srgb,var(--b) 72%,#000) 100%);color:#fff;}
.jc-art-t b{font-size:18px;font-weight:800;letter-spacing:-.03em;line-height:1.25;word-break:keep-all;}
.jc-art-t span{font-size:12px;font-weight:500;opacity:.8;}
.jc-art.is-s{width:44px;flex:none;border-radius:10px;}
.jc-art.is-s::after{display:none;}

/* ① 배너 */
.jc-hero{position:relative;overflow:hidden;min-height:360px;border-radius:28px;color:#fff;display:grid;grid-template-columns:minmax(0,1fr) 340px;align-items:end;gap:20px;padding:36px;}
.jc-hero > .jc-art{position:absolute;inset:0;aspect-ratio:auto;border-radius:0;}
.jc-hero::before{content:"";position:absolute;inset:0;z-index:1;background:linear-gradient(90deg,rgba(10,10,25,.74) 0,rgba(10,10,25,.38) 50%,rgba(10,10,25,.12) 100%);}
.jc-hero-tx{position:relative;z-index:2;max-width:520px;}
.jc-eyebrow{margin:0 0 14px;font-size:12px;font-weight:700;letter-spacing:.14em;color:rgba(255,255,255,.78);}
.jc-hero h2{margin:0;font-size:clamp(36px,4.4vw,58px);font-weight:900;line-height:1.02;letter-spacing:-.05em;}
.jc-hero-lead{margin:14px 0 26px;font-size:15px;line-height:1.6;color:rgba(255,255,255,.86);}
.jc-hero-acts{display:flex;flex-wrap:wrap;gap:10px;}
.jc-hero-list{position:relative;z-index:2;list-style:none;margin:0;padding:8px;border-radius:20px;background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.22);
  -webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);}
.jc-hero-list li{display:grid;grid-template-columns:20px minmax(0,1fr) 34px;align-items:center;gap:10px;padding:8px 8px 8px 10px;border-radius:14px;}
.jc-hero-list li + li{border-top:1px solid rgba(255,255,255,.14);}
.jc-hero-list li:hover{background:rgba(255,255,255,.1);}
.jc-hl-no{font-size:12px;font-weight:700;color:rgba(255,255,255,.6);font-variant-numeric:tabular-nums;}
.jc-hl-t{display:flex;flex-direction:column;min-width:0;padding:0;border:none;background:none;color:#fff;text-align:left;cursor:pointer;}
.jc-hl-t b{font-size:14px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.jc-hl-t em{font-style:normal;font-size:11.5px;color:rgba(255,255,255,.7);}
.jc-hl-p{width:34px;height:34px;border-radius:50%;border:none;background:var(--lime,#C7F04A);color:#12292D;display:grid;place-items:center;cursor:pointer;}

/* 절기 카드 */
.jc-count{display:flex;flex-direction:column;}
.jc-count-n b{display:block;font-size:52px;font-weight:900;letter-spacing:-.05em;line-height:1;font-variant-numeric:tabular-nums;color:var(--pt,#203BA1);}
.jc-count-n span{display:block;margin-top:10px;font-size:15px;font-weight:700;}
.jc-count-n em{display:block;margin-top:2px;font-style:normal;font-size:13px;font-weight:500;color:var(--jc-sub);}
.jc-count-s{display:grid;grid-template-columns:1fr 1fr;margin:22px 0 auto;padding:16px 0 22px;border-top:1px solid var(--jc-ln);}
.jc-count-s div + div{padding-left:16px;border-left:1px solid var(--jc-ln);}
.jc-count-s dt{font-size:12px;color:var(--jc-sub);}
.jc-count-s dd{margin:4px 0 0;font-size:18px;font-weight:800;letter-spacing:-.02em;}

/* ② 새 악보 */
.jc-arrows{display:flex;gap:6px;}
.jc-arrows button{width:36px;height:36px;border-radius:50%;border:1px solid var(--jc-ln);background:#fff;color:var(--jc-ink);display:grid;place-items:center;cursor:pointer;}
.jc-arrows button:hover{background:var(--jc-ink);color:#fff;border-color:var(--jc-ink);}
.jc-rail{display:flex;gap:16px;overflow-x:auto;scroll-snap-type:x mandatory;padding:2px 2px 8px;scrollbar-width:none;}
.jc-rail::-webkit-scrollbar{display:none;}
.jc-tile{position:relative;flex:0 0 220px;width:220px;min-width:0;scroll-snap-align:start;}
.jc-tile-m span{min-width:0;}
.jc-tile-art{display:block;width:100%;padding:0;border:none;background:none;cursor:pointer;border-radius:18px;overflow:hidden;}
.jc-tile-art .jc-art{transition:transform .35s ease;}
.jc-tile:hover .jc-tile-art .jc-art{transform:scale(1.03);}
.jc-tile-play{position:absolute;right:12px;top:12px;width:40px;height:40px;border-radius:50%;border:none;background:var(--lime,#C7F04A);color:#12292D;display:grid;place-items:center;cursor:pointer;
  box-shadow:0 6px 16px rgba(0,0,0,.18);opacity:0;transform:translateY(-4px);transition:opacity .2s,transform .2s;z-index:3;}
.jc-tile:hover .jc-tile-play,.jc-tile-play:focus-visible{opacity:1;transform:none;}
@media (hover:none){.jc-tile-play{opacity:1;transform:none;}}
.jc-tile-m{display:flex;justify-content:space-between;gap:10px;margin:10px 2px 0;font-size:13px;}
.jc-tile-m span{color:var(--jc-sub);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.jc-tile-m b{font-weight:700;white-space:nowrap;}

/* ③ 곡 목록 */
.jc-top{padding-bottom:12px;}
.jc-tracks{list-style:none;margin:0;padding:0;}
.jc-tracks li{display:grid;grid-template-columns:24px minmax(0,1fr) 80px 48px 70px 32px 34px;align-items:center;gap:12px;padding:8px;border-radius:14px;}
.jc-tracks li + li{border-top:1px solid #F1F1F5;}
.jc-tracks li:hover{background:#F8F8FB;}
.jc-tracks li[data-on="1"]{background:var(--pt-tint,#EEF1FB);}
.jc-tr-no{font-size:13px;font-weight:700;color:#A6A8B8;text-align:center;font-variant-numeric:tabular-nums;}
.jc-tr-main{display:flex;align-items:center;gap:12px;min-width:0;padding:0;border:none;background:none;text-align:left;cursor:pointer;color:inherit;}
.jc-tr-main span,.jc-hist li button span,.jc-pl-song span{display:flex;flex-direction:column;min-width:0;}
.jc-tr-main b,.jc-hist b,.jc-pl-song b{font-size:14px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.jc-tr-main em,.jc-hist em,.jc-pl-song em{font-style:normal;font-size:12px;color:var(--jc-sub);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.jc-tr-v,.jc-tr-d{font-size:13px;color:var(--jc-sub);}
.jc-tr-d{font-variant-numeric:tabular-nums;}
.jc-tr-p{font-size:13px;font-weight:700;text-align:right;}
.jc-tr-like{width:32px;height:32px;border:none;border-radius:50%;background:none;color:#C5C7D4;display:grid;place-items:center;cursor:pointer;}
.jc-tr-like:hover,.jc-tr-like[data-on="1"]{color:#E5486E;}
.jc-tr-like[data-on="1"] svg{fill:currentColor;}
.jc-tr-play{width:34px;height:34px;border-radius:50%;border:1px solid var(--jc-ln);background:#fff;color:var(--jc-ink);display:grid;place-items:center;cursor:pointer;}
.jc-tr-play:hover,.jc-tracks li[data-on="1"] .jc-tr-play{background:var(--lime,#C7F04A);border-color:var(--lime,#C7F04A);color:#12292D;}

/* 최근 들은 곡 */
.jc-hist ul{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:2px;}
.jc-hist li button{display:flex;align-items:center;gap:12px;width:100%;min-width:0;padding:6px;border:none;background:none;border-radius:12px;cursor:pointer;text-align:left;color:inherit;}
.jc-hist li button span{flex:1;}
.jc-hist-ic{flex:none;color:#B5B8C6;}
.jc-hist li button:hover{background:#F8F8FB;}
.jc-hist li button:hover .jc-hist-ic{color:var(--jc-ink);}
.jc-hist-n{margin:14px 0 0;font-size:12px;color:#9A9DB0;}
.jc-conds li button{display:flex;align-items:center;gap:10px;width:100%;padding:12px 8px;border:none;border-bottom:1px solid #F0F0F5;background:none;cursor:pointer;text-align:left;color:inherit;}
.jc-conds li:last-child button{border-bottom:none;}
.jc-conds li button span{flex:1;min-width:0;}
.jc-conds li button b{font-size:14px;font-weight:700;}
.jc-conds li button em{font-style:normal;font-size:12px;color:var(--jc-sub);}
.jc-conds li button:hover{background:#F8F8FB;}
.jc-conds li button:hover .jc-hist-ic{color:var(--jc-ink);}
.jc-hist-clr{border:none;background:none;padding:4px 2px;font-size:12px;color:#9A9DB0;cursor:pointer;}
.jc-hist-clr:hover{color:var(--jc-ink);text-decoration:underline;}
.jc-sec-sub{margin:4px 0 0;font-size:12px;color:#9A9DB0;}

/* ④ 곡집 */
.jc-books{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:20px;}
.jc-book-cv svg{width:100%;height:auto;}
.jc-book{display:flex;flex-direction:column;align-items:flex-start;gap:4px;padding:0;border:none;background:none;cursor:pointer;text-align:left;color:inherit;}
.jc-book-cv{display:block;width:100%;margin-bottom:10px;border-radius:6px;overflow:hidden;box-shadow:0 10px 24px rgba(20,20,40,.14);transition:transform .25s;}
.jc-book:hover .jc-book-cv{transform:translateY(-4px);}
.jc-book b{font-size:14px;font-weight:700;line-height:1.35;word-break:keep-all;}
.jc-book em{font-style:normal;font-size:12px;color:var(--jc-sub);}

/* ⑤ 미리듣기 바 — 왼쪽 메뉴를 뺀 본문 가운데 */
.jc-player{position:fixed;left:50%;bottom:16px;bottom:calc(16px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:58;width:min(1100px,calc(100% - 32px));
  display:grid;grid-template-columns:minmax(0,260px) auto minmax(0,1fr) auto;align-items:center;gap:20px;padding:10px;
  background:rgba(255,255,255,.92);border:1px solid rgba(16,18,35,.06);border-radius:20px;box-shadow:0 18px 40px rgba(16,18,35,.14);-webkit-backdrop-filter:blur(16px);backdrop-filter:blur(16px);}
.jc-pl-song{display:flex;align-items:center;gap:12px;min-width:0;padding:0;border:none;background:none;text-align:left;cursor:pointer;color:inherit;}
.jc-pl-ctl{display:flex;align-items:center;gap:4px;}
.jc-pl-ctl button{width:36px;height:36px;border:none;border-radius:50%;background:none;color:var(--jc-ink);display:grid;place-items:center;cursor:pointer;}
.jc-pl-ctl button:hover{background:#F1F2F6;}
.jc-pl-ctl button.is-main{width:42px;height:42px;background:var(--lime,#C7F04A);color:#12292D;}
.jc-pl-bar{display:flex;align-items:center;gap:10px;font-size:12px;color:var(--jc-sub);font-variant-numeric:tabular-nums;}
.jc-pl-bar i{flex:1;height:4px;border-radius:99px;background:#ECECF2;}
.jc-pl-go{min-height:42px;}
.jm-hsw.is-up{bottom:100px;bottom:calc(100px + env(safe-area-inset-bottom,0px));}

/* C안 헤더 (12/20 6차) — A와 같은 세 줄 구조를 쓰고, 검색창 · 분류 버튼 모양만 C 카드 느낌으로 둥글게.
   인광님: 한 줄 + 아래 검색은 영역이 어색하고 A 헤더가 안정적. 아래 slim 규칙은 지금 쓰지 않음(기록으로 둠) */
.jm[data-skin="c"] .jm-hd{border-bottom:1px solid #E9E9F0;}
.jm[data-skin="c"] .jm-srch-box{border:2px solid #DADDE6;border-radius:27px;background:#F6F6F9;}   /* 12/20 — 1.5px는 둥근 아래 모서리에서 선이 끊겨 보였습니다(인광님) → A와 같은 2px */
.jm[data-skin="c"] .jm-srch-box:hover{border-color:#C3C7D3;}
.jm[data-skin="c"] .jm-srchwrap[data-open="1"] .jm-srch-box{border-color:var(--pt);background:#fff;border-radius:27px 27px 20px 20px;}   /* 아래 모서리는 안쪽 패널(18px) + 선 2px에 맞춤 */
.jm[data-skin="c"] .jm-hd-r2{border-top-color:#EFEFF4;}
.jm[data-skin="c"] .jm-gnb button[data-on="1"]{background:#EEF0FB;}
@media (min-width:901px){ .jm[data-skin="c"] .jm-svc-in,.jm[data-skin="c"] .jm-hd-in,.jm[data-skin="c"] .jm-gnb{padding-left:24px;padding-right:24px;} } .jm[data-skin="c"] .jm-hd-ac{margin-left:auto;}   /* C 본문(1200 · 좌우 24)과 양쪽 끝을 맞춤 */
/* 기록 — C안 헤더 한 줄: 로고 · 분류 · 검색 · 장바구니 · 로그인 (12/20 오전). 파란 서비스 띠와 둘째 줄은 숨김.
   기록: 12/19 저녁 3차 = 로고 · 검색 · 장바구니 · 로그인 + 분류는 왼쪽 메뉴 */
.jm-hd[data-slim="1"]{border-bottom:1px solid #E9E9F0;box-shadow:none;}
.jm-hd[data-slim="1"] .jm-svc,.jm-hd[data-slim="1"] .jm-hd-r2{display:none;}
.jm-gnb-in{display:none;}
@media (min-width:901px){
/* 12/20 — 검색을 헤더 아래 줄 가운데로(넓게). 위 줄: 로고 · 분류 · 장바구니 · 로그인. 기록: 4차는 한 줄 안에 230px 검색 */
.jm-hd[data-slim="1"] .jm-hd-in,.jm-hd[data-slim="1"][data-shrink="1"] .jm-hd-in{max-width:1200px;padding:0 24px;height:auto;
  display:grid;grid-template-columns:auto minmax(0,1fr) auto;grid-template-rows:68px auto;column-gap:18px;row-gap:0;align-items:center;}
.jm-hd[data-slim="1"] .jm-lg-tx em{display:none;}
.jm-hd[data-slim="1"] .jm-lg-tx b{font-size:17px;}
.jm-hd[data-slim="1"] .jm-gnb-in{display:flex;min-width:0;max-width:none;height:auto;margin:0;padding:0;gap:2px;overflow:hidden;}
.jm-hd[data-slim="1"] .jm-gnb-in button,.jm-hd[data-slim="1"] .jm-gnb-in a{flex:none;padding:8px 11px;font-size:14.5px;border-radius:10px;}
.jm-hd[data-slim="1"] .jm-gnb-in .jm-gnb-sp,.jm-hd[data-slim="1"] .jm-gnb-in .jm-gnb-sp ~ *{display:none;}   /* 이용안내는 아래 바닥글 · 전체 분류에 있음 */
.jm-hd[data-slim="1"] .jm-gnb-in .jm-hd-div{margin:0 4px;}
.jm-hd[data-slim="1"] .jm-hd-ac{grid-column:3;grid-row:1;}
.jm-hd[data-slim="1"] .jm-srchwrap,.jm-hd[data-slim="1"][data-shrink="1"] .jm-srchwrap{grid-column:1 / -1;grid-row:2;justify-self:center;width:min(720px,100%);max-width:none;height:50px;margin:2px 0 16px;}
.jm-hd[data-slim="1"][data-shrink="1"] .jm-srchwrap{height:44px;margin:0 0 10px;}
.jm-hd[data-slim="1"] .jm-srch-box{border:1.5px solid #E1E3EA;background:#fff;border-radius:26px;}
.jm-hd[data-slim="1"] .jm-srch-box:hover{border-color:#C9CCD8;}
.jm-hd[data-slim="1"] .jm-srchwrap[data-open="1"] .jm-srch-box{border-color:var(--pt);}
.jm-hd[data-slim="1"] .jm-srch,.jm-hd[data-slim="1"][data-shrink="1"] .jm-srch{height:47px;}
.jm-hd[data-slim="1"][data-shrink="1"] .jm-srch{height:41px;}
.jm-hd[data-slim="1"] .jm-srch input{text-overflow:ellipsis;font-size:15px;}
}
@media (min-width:901px) and (max-width:1100px){
  .jm-hd[data-slim="1"] .jm-lg-tx{display:none;}
  .jm-hd[data-slim="1"] .jm-gnb-in button,.jm-hd[data-slim="1"] .jm-gnb-in a{padding:8px 8px;font-size:14px;}
}

@media (max-width:1280px){
  .jc-hero{grid-template-columns:minmax(0,1fr);}
  .jc-hero-list{display:none;}
  .jc-books{grid-template-columns:repeat(3,minmax(0,1fr));}
}
@media (max-width:1100px){
  .jc-main{padding:28px 24px 0;}
  .jc-top-row,.jc-mid-row{grid-template-columns:minmax(0,1fr);}
  /* 절기 카드는 배너 아래 한 줄로 — 숫자 · 남은 주 · 버튼을 가로로 */
  .jc-count{display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:center;gap:8px 28px;}
  .jc-count .jc-card-h{grid-column:1 / -1;margin:0;}
  .jc-count-n b{font-size:44px;}
  .jc-count-s{margin:0;padding:0 0 0 24px;border-top:none;border-left:1px solid var(--jc-ln);}
  .jc-count .jc-bt{width:auto;}
}
@media (max-width:700px){
  .jc-count{display:flex;}
  .jc-count-s{margin:22px 0 auto;padding:16px 0 22px;border-left:none;border-top:1px solid var(--jc-ln);}
  .jc-count .jc-bt{width:100%;}
}
@media (max-width:900px){
  .jc-main{padding:18px 16px 0;gap:32px;}
  .jc-chips{display:none;}   /* 12/20 6차 — 헤더 분류 줄이 돌아와 겹침. 기록: 좁은 화면에서 가로로 넘기는 분류 칩 */
  .jc-chips::-webkit-scrollbar{display:none;}
  .jc-chips button{flex:none;display:inline-flex;align-items:center;gap:6px;height:36px;padding:0 14px;border-radius:99px;border:1px solid var(--jc-ln);background:#fff;font-size:13.5px;font-weight:600;color:var(--jc-ink);cursor:pointer;}
  .jc-greet{margin-bottom:-12px;}
}
@media (max-width:700px){
  .jc-hero{min-height:380px;padding:24px;}
  .jc-hero::before{background:linear-gradient(0deg,rgba(10,10,25,.78) 0,rgba(10,10,25,.2) 70%);}
  .jc-tile{flex-basis:200px;width:200px;}
  .jc-tracks li{grid-template-columns:minmax(0,1fr) 64px 34px;gap:8px;}
  .jc-tr-no,.jc-tr-v,.jc-tr-d,.jc-tr-like{display:none;}
  .jc-books{grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;}
  .jc-player{grid-template-columns:minmax(0,1fr) auto;gap:8px;}
  .jc-pl-bar,.jc-pl-go,.jc-pl-ctl button:not(.is-main){display:none;}
  .jm-hsw.is-up{bottom:92px;}
}

/* ══ C안 악보 상세 (12/20) ══ */
.jc-dt{--jc-ink:#101223;--jc-sub:#6C7085;--jc-ln:#E9E9F0;background:#F6F6F9;color:var(--jc-ink);padding-bottom:120px;font-family:var(--sans,'Pretendard Variable',Pretendard,sans-serif);}
.jc-dt-band{position:relative;overflow:hidden;color:#fff;
  background:radial-gradient(90% 120% at 15% 0%,color-mix(in srgb,var(--c) 70%,transparent) 0,transparent 60%),radial-gradient(80% 100% at 100% 100%,var(--b) 0,transparent 65%),
  linear-gradient(135deg,color-mix(in srgb,var(--b) 88%,#000),color-mix(in srgb,var(--a) 75%,#000));}
.jc-dt-band::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,0) 40%,rgba(0,0,0,.25));pointer-events:none;}
.jc-dt-band-in{position:relative;z-index:1;max-width:1200px;margin:0 auto;padding:22px 24px 44px;}
.jc-dt-crumb{display:flex;align-items:center;gap:6px;font-size:13px;color:rgba(255,255,255,.72);margin-bottom:26px;}
.jc-dt-crumb button{border:none;background:none;padding:0;color:inherit;cursor:pointer;font:inherit;}
.jc-dt-crumb button:hover{color:#fff;}
.jc-dt-top{display:grid;grid-template-columns:300px minmax(0,1fr);gap:44px;align-items:end;}
.jc-dt-art{position:relative;display:block;padding:0;border:none;background:none;cursor:pointer;border-radius:24px;overflow:hidden;box-shadow:0 30px 60px rgba(0,0,0,.35);}
.jc-dt-art .jc-art{border-radius:24px;transition:transform .4s ease;}
.jc-dt-art:hover .jc-art{transform:scale(1.03);}
.jc-dt-art-ov{position:absolute;left:12px;right:12px;bottom:12px;z-index:3;display:flex;align-items:center;justify-content:center;gap:6px;height:40px;border-radius:99px;
  background:rgba(255,255,255,.9);color:var(--jc-ink);font-size:13px;font-weight:700;opacity:0;transform:translateY(6px);transition:opacity .2s,transform .2s;}
.jc-dt-art:hover .jc-dt-art-ov,.jc-dt-art:focus-visible .jc-dt-art-ov{opacity:1;transform:none;}
@media (hover:none){.jc-dt-art-ov{opacity:1;transform:none;}}
.jc-dt-k{margin:0 0 12px;font-size:12.5px;font-weight:700;letter-spacing:.08em;color:rgba(255,255,255,.78);}
.jc-dt-info h1{margin:0;font-size:clamp(34px,4.6vw,60px);font-weight:900;line-height:1.05;letter-spacing:-.045em;word-break:keep-all;}
.jc-dt-by{display:flex;align-items:center;gap:8px;margin:14px 0 22px;font-size:15px;color:rgba(255,255,255,.88);}
.jc-dt-by button{border:none;background:none;padding:0;color:inherit;font:inherit;font-weight:600;cursor:pointer;text-decoration:underline;text-decoration-color:rgba(255,255,255,.35);text-underline-offset:4px;}
.jc-dt-by i{font-style:normal;opacity:.5;}
.jc-dt-chips{display:flex;flex-wrap:wrap;gap:8px;list-style:none;margin:0 0 26px;padding:0;}
.jc-dt-chips li{display:flex;flex-direction:column;gap:1px;min-width:74px;padding:9px 14px;border-radius:14px;background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.18);
  -webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);}
.jc-dt-chips em{font-style:normal;font-size:11px;color:rgba(255,255,255,.7);}
.jc-dt-chips b{font-size:15px;font-weight:800;}
.jc-dt-acts{display:flex;flex-wrap:wrap;align-items:center;gap:10px;}
.jc-dt-acts .jc-bt{min-height:48px;white-space:nowrap;}
.jc-dt-ic{width:48px;height:48px;border-radius:50%;border:1px solid rgba(255,255,255,.35);background:rgba(255,255,255,.12);color:#fff;display:grid;place-items:center;cursor:pointer;}
.jc-dt-ic[data-on="1"] svg,.jc-dt-ic[aria-pressed="true"] svg{fill:#fff;}
.jc-dt-share .jm-share-bt{height:48px;padding:0 18px;border-radius:99px;border:1px solid rgba(255,255,255,.35);background:rgba(255,255,255,.12);color:#fff;}

.jc-dt-body{max-width:1200px;margin:0 auto;padding:28px 24px 0;display:grid;grid-template-columns:minmax(0,1fr) 340px;gap:24px;align-items:start;}
.jc-dt2{padding-top:0;}
.jc-dt2-in{max-width:1200px;margin:0 auto;padding:22px 24px 8px;}
.jc-dt2-crumb{display:flex;align-items:center;gap:6px;margin-bottom:22px;font-size:13px;color:var(--jc-sub);}
.jc-dt2-crumb button{border:none;background:none;padding:0;color:inherit;cursor:pointer;font:inherit;}
.jc-dt2-crumb button:hover{color:var(--jc-ink);}
.jc-dt2-top{display:grid;grid-template-columns:420px minmax(0,1fr);gap:48px;align-items:start;}
.jc-dt2-l{position:sticky;top:96px;}
.jc-dt2-l .jc-dt-art{width:100%;box-shadow:0 24px 48px rgba(16,18,35,.16);}
.jc-dt2-pv{display:grid;grid-template-columns:auto minmax(0,1fr);gap:8px;margin-top:14px;}
.jc-dt2-pv .jc-bt{min-height:48px;white-space:nowrap;}
.jc-dt2-pv .jc-bt.is-soft{background:#fff;border:1px solid var(--jc-ln);}
.jc-dt2-pv .jc-bt.is-soft:hover{border-color:#C9CCD8;}
.jc-dt2-k{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0 12px;}
.jc-dt2-k span{padding:4px 10px;border-radius:99px;background:#fff;border:1px solid var(--jc-ln);font-size:12px;font-weight:700;color:var(--jc-sub);}
.jc-dt2-k span:first-child{background:var(--a);border-color:transparent;color:#fff;}
.jc-dt2-hrow{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;}
.jc-dt2-hrow h1{margin:0;font-size:clamp(30px,3.4vw,44px);font-weight:900;line-height:1.12;letter-spacing:-.04em;word-break:keep-all;}
.jc-dt2-ic{flex:none;display:flex;align-items:center;gap:6px;margin-top:6px;}
.jc-dt2-ic .jc-dt-ic{position:static;width:40px;height:40px;border-radius:50%;border:1px solid var(--jc-ln);background:#fff;color:var(--jc-ink);}
.jc-dt2-by{display:flex;align-items:center;gap:8px;margin:12px 0 2px;font-size:15px;color:var(--jc-sub);}
.jc-dt2-by button{border:none;background:none;padding:0;font:inherit;font-weight:700;color:var(--jc-ink);cursor:pointer;text-decoration:underline;text-decoration-color:rgba(16,18,35,.2);text-underline-offset:3px;}
.jc-dt2-by i{font-style:normal;opacity:.5;}
.jc-dt2-chips{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:8px;list-style:none;margin:18px 0 20px;padding:0;}
.jc-dt2-chips li{display:flex;flex-direction:column;gap:2px;padding:11px 12px;border-radius:14px;background:#fff;border:1px solid var(--jc-ln);}
.jc-dt2-chips em{font-style:normal;font-size:11.5px;color:var(--jc-sub);}
.jc-dt2-chips b{font-size:15px;font-weight:800;white-space:nowrap;}
.jc-dt2-r > .jc-dt-desc{margin:0 0 16px;font-size:15.5px;line-height:1.75;}
.jc-dt2-r .jc-dt-buy{margin-top:20px;padding:22px;border-radius:22px;background:#fff;border:1px solid var(--jc-ln);}
.jc-dt2-r > .jm-prac,.jc-dt2-r > * + .jm-prac{margin-top:14px;}
.jc-dt2-body{display:block;padding-top:36px;}
.jc-dt2-body .jc-dt-main{display:flex;flex-direction:column;gap:20px;}
@media (max-width:1100px){ .jc-dt2-top{grid-template-columns:340px minmax(0,1fr);gap:32px;} .jc-dt2-chips{grid-template-columns:repeat(3,minmax(0,1fr));} }
@media (max-width:760px){
  .jc-dt2-in{padding:14px 16px 0;}
  .jc-dt2-top{grid-template-columns:minmax(0,1fr);gap:20px;}
  .jc-dt2-l{position:static;}
  .jc-dt2-l .jc-dt-art{max-width:240px;margin:0 auto;}
  .jc-dt2-pv{grid-template-columns:1fr;}
  .jc-dt2-hrow h1{font-size:30px;}
  .jc-dt2-chips{grid-template-columns:repeat(3,minmax(0,1fr));}
}
.jc-dt-main{display:flex;flex-direction:column;gap:20px;min-width:0;}
.jc-dt-two{display:grid;grid-template-columns:1fr 1fr;gap:20px;}
.jc-dt-sec .jc-sec-h{margin-bottom:14px;}
.jc-dt-sec .jc-sec-h h2{font-size:19px;}
.jc-dt-desc{margin:0 0 18px;font-size:15.5px;line-height:1.75;color:#2E3245;}
.jc-dt-p{margin:0;font-size:14.5px;line-height:1.7;color:#3E4257;}
.jc-dt-q{margin:0 0 12px;padding-left:14px;border-left:3px solid var(--pt,#203BA1);font-size:15.5px;font-weight:600;line-height:1.65;}
.jc-dt-coll{display:flex;align-items:center;gap:12px;width:100%;margin-top:14px;padding:10px;border:1px solid var(--jc-ln);border-radius:14px;background:#FAFAFC;cursor:pointer;text-align:left;color:inherit;}
.jc-dt-coll span{flex:1;display:flex;flex-direction:column;min-width:0;}
.jc-dt-coll b{font-size:14px;}
.jc-dt-coll em{font-style:normal;font-size:12px;color:var(--jc-sub);}
.jc-dt-coll:hover{border-color:#D5D7E2;background:#fff;}
.jc-dt-says{display:flex;flex-direction:column;gap:16px;}
.jc-dt-says figure{display:flex;gap:12px;margin:0;}
.jc-dt-says i{flex:none;width:38px;height:38px;border-radius:50%;background:var(--pt-tint,#EEF1FB);color:var(--pt,#203BA1);display:grid;place-items:center;font-style:normal;font-weight:800;}
.jc-dt-says b{font-size:14.5px;}
.jc-dt-says b em{font-style:normal;font-size:12px;font-weight:600;color:var(--jc-sub);margin-left:6px;}
.jc-dt-says p{margin:4px 0 0;font-size:14px;line-height:1.7;color:#3E4257;}
.jc-dt-tracks li{grid-template-columns:24px minmax(0,1fr) 70px 70px 34px;}
.jc-dt-faq{margin:0;display:flex;flex-direction:column;}
.jc-dt-faq div{padding:14px 0;border-top:1px solid #F1F1F5;}
.jc-dt-faq div:first-child{border-top:none;padding-top:0;}
.jc-dt-faq dt{font-size:14.5px;font-weight:700;margin-bottom:4px;}
.jc-dt-faq dd{margin:0;font-size:14px;line-height:1.7;color:#4A4E63;}
/* 이 곡은 카드 안의 음역 · 성경 · 가사 — A안 조각을 그대로 쓰고 모양만 */
.jc-dt .jm-rng{margin:0 0 14px;border-radius:16px;}
.jc-dt .jm-bib{border-radius:14px;}
.jc-dt .jm-dt-sku{margin-top:10px;}

.jc-dt-side{position:sticky;top:150px;display:flex;flex-direction:column;gap:14px;}
.jc-dt-buy{background:#fff;border:1px solid var(--jc-ln);border-radius:24px;padding:22px;box-shadow:0 18px 40px rgba(16,18,35,.06);}
.jc-dt-price{display:flex;align-items:baseline;gap:8px;margin-bottom:14px;}
.jc-dt-price span{font-size:13px;color:var(--jc-sub);}
.jc-dt-price b{font-size:26px;font-weight:900;letter-spacing:-.03em;}
.jc-dt-price em{margin-left:auto;font-style:normal;font-size:11.5px;color:#A2A5B6;}
.jc-dt .jm-buy{border:none;padding:0;margin:0;background:none;box-shadow:none;}
.jc-dt .jm-buy .jm-bt-main{border-radius:99px;}
.jc-dt .jm-acts .jm-bt{border-radius:99px;}
.jc-dt .jm-assure{margin:16px 0 0;padding-top:14px;border-top:1px solid #F1F1F5;}
.jc-dt .jm-prac{border-radius:20px;background:#fff;}

@media (max-width:1100px){
  .jc-dt-body{grid-template-columns:minmax(0,1fr) 300px;}
  .jc-dt-top{grid-template-columns:240px minmax(0,1fr);gap:32px;}
}
@media (max-width:900px){
  .jc-dt-body{grid-template-columns:minmax(0,1fr);padding:20px 16px 0;}
  .jc-dt-side{position:static;order:-1;}
  .jc-dt-two{grid-template-columns:1fr;}
  .jc-dt-band-in{padding:16px 16px 28px;}
  .jc-dt-top{grid-template-columns:1fr;gap:22px;align-items:start;}
  .jc-dt-art{width:min(260px,70%);}
}
@media (max-width:600px){
  .jc-dt-chips li{min-width:0;flex:1 1 30%;}
  .jc-dt-acts .jc-bt{flex:1 1 auto;white-space:nowrap;padding:0 16px;}
  .jc-dt-art{width:180px;}
  .jc-dt-info h1{font-size:32px;}
  .jc-dt-tracks li{grid-template-columns:minmax(0,1fr) 64px 34px;}
  .jc-dt-tracks .jc-tr-no,.jc-dt-tracks .jc-tr-v{display:none;}
}
/* C안 공통 — 다른 화면도 바탕색 · 둥근 정도를 맞춥니다 */
.jm[data-skin="c"]{background:#F6F6F9;}
@media (min-width:901px){ .jm[data-skin="c"] .jm-w{max-width:1200px;padding-left:24px;padding-right:24px;} }   /* 헤더 · 띠와 같은 왼쪽 끝 */

/* ══ C안 목록 (12/20) ══ */
.jc-cat{position:relative;overflow:hidden;min-height:300px;color:#fff;display:flex;align-items:flex-end;}
.jc-cat > .jc-art{position:absolute;inset:0;aspect-ratio:auto;border-radius:0;}
.jc-cat::before{content:"";position:absolute;inset:0;z-index:1;background:linear-gradient(90deg,rgba(10,10,25,.72) 0,rgba(10,10,25,.3) 55%,rgba(10,10,25,.05));}
.jc-cat-in{position:relative;z-index:2;width:100%;max-width:1200px;margin:0 auto;padding:22px 24px 40px;}
.jc-cat h1{margin:0;font-size:clamp(40px,5vw,64px);font-weight:900;letter-spacing:-.05em;line-height:1;}
.jc-cat-sub{margin:14px 0 0;font-size:15px;color:rgba(255,255,255,.86);}
.jc-cat-n{margin:18px 0 0;font-size:14px;color:rgba(255,255,255,.8);}
.jc-cat-n b{font-size:18px;color:#fff;}
.jc-cat .jc-dt-crumb{margin-bottom:40px;}
.jc-view{display:inline-flex;gap:2px;margin-left:8px;padding:3px;border-radius:12px;background:#ECEDF2;}
.jc-view button{width:32px;height:28px;border:none;border-radius:9px;background:none;color:#7B7F92;display:grid;place-items:center;cursor:pointer;}
.jc-view button[data-on="1"]{background:#fff;color:#101223;box-shadow:0 1px 3px rgba(16,18,35,.12);}
.jc-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:28px 20px;}
.jc-card2{position:relative;min-width:0;}
.jc-card2-art{display:block;width:100%;padding:0;border:none;background:none;cursor:pointer;border-radius:18px;overflow:hidden;}
.jc-card2-art .jc-art{transition:transform .35s ease;}
.jc-card2:hover .jc-card2-art .jc-art{transform:scale(1.03);}
.jc-card2-ov{position:absolute;right:12px;top:12px;z-index:3;display:flex;gap:6px;opacity:0;transform:translateY(-4px);transition:opacity .2s,transform .2s;}
.jc-card2:hover .jc-card2-ov,.jc-card2:focus-within .jc-card2-ov{opacity:1;transform:none;}
@media (hover:none){.jc-card2-ov{opacity:1;transform:none;}}
.jc-card2-ov button{width:38px;height:38px;border-radius:50%;border:none;background:rgba(255,255,255,.92);color:#101223;display:grid;place-items:center;cursor:pointer;box-shadow:0 6px 14px rgba(0,0,0,.16);}
.jc-card2-ov button[data-listen]{background:var(--lime,#C7F04A);color:#12292D;}
.jc-card2-wish{position:absolute;left:12px;top:12px;z-index:3;width:34px;height:34px;border-radius:50%;border:none;background:rgba(255,255,255,.22);color:#fff;display:grid;place-items:center;cursor:pointer;-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);}
.jc-card2-wish[aria-pressed="true"] svg,.jc-card2-wish[data-on="1"] svg{fill:#fff;}
.jc-card2-tx{display:flex;justify-content:space-between;gap:10px;width:100%;margin-top:10px;padding:0 2px;border:none;background:none;cursor:pointer;text-align:left;color:#101223;font-size:13px;}
.jc-card2-tx span{color:#6C7085;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.jc-card2-tx b{font-weight:800;white-space:nowrap;}
.jc-card2-pdf{position:absolute;top:12px;right:12px;z-index:3;padding:4px 9px;border-radius:99px;background:rgba(255,255,255,.9);color:#1B1F3A;font-size:11.5px;font-weight:700;letter-spacing:-.01em;pointer-events:none;box-shadow:0 2px 8px rgba(10,14,40,.12);transition:opacity .2s;}
.jc-card2:hover .jc-card2-pdf,.jc-card2:focus-within .jc-card2-pdf{opacity:0;}   /* 마우스를 올리면 같은 자리에 듣기 · 미리보기 버튼 */
.jc-card2-bk{display:block;margin:3px 2px 0;font-size:12px;color:#A2A5B6;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.jc-list-rows{background:#fff;border:1px solid #E9E9F0;border-radius:24px;padding:10px 14px;}
.jc-list-rows li{grid-template-columns:28px minmax(0,1fr) 80px 56px 70px 32px 34px;}
.jc-list-rows .jc-tr-like{display:grid;}
/* C안 목록 바 · 조건 칩을 둥글게 */
.jm-page[data-skin="c"] .jm-snb button,.jm-page[data-skin="c"] .jm-fbt{border-radius:99px;}
.jm-page[data-skin="c"] .jm-lbar{border-color:#E9E9F0;}
@media (max-width:700px){
  .jc-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:20px 12px;}
  .jc-art-t b{font-size:15px;}
  .jc-list-rows li{grid-template-columns:minmax(0,1fr) 64px 34px;}
  .jc-list-rows .jc-tr-no,.jc-list-rows .jc-tr-v,.jc-list-rows .jc-tr-d,.jc-list-rows .jc-tr-like{display:none;}
  .jc-cat{min-height:240px;}
}
/* ══ 홈 시안 전환 버튼 ══ */
.jm-hsw{position:fixed;left:50%;bottom:18px;bottom:calc(18px + env(safe-area-inset-bottom, 0px));transform:translateX(-50%);z-index:60;display:flex;align-items:center;gap:4px;
  padding:5px 6px 5px 14px;background:rgba(18,22,30,.92);border-radius:999px;box-shadow:0 10px 30px rgba(0,0,0,.25);
  -webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);}
.jm-hsw span{color:#AEB6C4;font-size:12px;font-weight:600;margin-right:6px;white-space:nowrap;}
.jm-hsw-d{font-style:normal;color:var(--lime,#C7F04A);}
@media (max-width:520px){.jm-hsw-d{display:none;}}
.jm-hsw button{height:32px;padding:0 13px;border-radius:999px;border:none;background:transparent;color:#E6E9EF;font-size:13px;font-weight:600;cursor:pointer;white-space:nowrap;}
.jm-hsw button:hover{background:rgba(255,255,255,.1);}
.jm-hsw button[data-on="1"]{background:var(--lime,#C7F04A);color:#12292D;}
@media (max-width:480px){ .jm-hsw span{display:none;} .jm-hsw{padding:5px;} .jm-hsw button{padding:0 10px;font-size:12px;} }

/* ══ B 서점형 ══ */
.jb{--paper2:#FAF8F3;--ink2:#1B1F24;--rule:#E3DED3;background:var(--paper2);padding-bottom:96px;}
.jb button{font:inherit;color:inherit;background:none;border:none;padding:0;text-align:left;cursor:pointer;}
.jb-mast{display:grid;grid-template-columns:1.05fr 1fr;gap:48px;align-items:end;padding:72px 0 56px;border-bottom:2px solid var(--ink2);}
.jb-mast h1{font-size:clamp(36px,5vw,58px);line-height:1.12;font-weight:800;letter-spacing:-.045em;color:var(--ink2);margin:0 0 20px;}
.jb-mast-l > p{font-size:17px;line-height:1.75;color:#4A5058;margin:0 0 28px;max-width:30em;}
.jb-cats{display:flex;flex-wrap:wrap;gap:0;margin-bottom:28px;border-top:1px solid var(--rule);border-bottom:1px solid var(--rule);}
.jb-cats button{padding:13px 18px 13px 0;margin-right:18px;font-size:15px;font-weight:600;color:var(--ink2);position:relative;}
.jb-cats button:hover{color:var(--pt);}
.jb-cats button + button::before{content:"";position:absolute;left:-18px;top:16px;bottom:16px;width:1px;background:var(--rule);}
.jb-cats button + button{padding-left:0;}
.jb-facts{display:flex;gap:32px;margin:0;}
.jb-facts div{display:flex;flex-direction:column;gap:2px;}
.jb-facts dt{font-size:12px;color:#7A808A;}
.jb-facts dd{margin:0;font-size:20px;font-weight:700;color:var(--ink2);font-variant-numeric:tabular-nums;letter-spacing:-.02em;}
.jb-shelf{position:relative;padding:0 8px;}
.jb-shelf-row{display:flex;align-items:flex-end;justify-content:center;gap:0;}
.jb-shelf-b{display:block;margin-left:-26px;transition:transform .35s cubic-bezier(.2,.8,.2,1);filter:drop-shadow(0 12px 18px rgba(27,31,36,.22));}
.jb-shelf-b:first-child{margin-left:0;}
.jb-shelf-b[data-i="0"]{transform:rotate(-3deg);} .jb-shelf-b[data-i="1"]{transform:translateY(-6px);}
.jb-shelf-b[data-i="2"]{transform:rotate(2deg);} .jb-shelf-b[data-i="3"]{transform:rotate(5deg) translateY(4px);}
.jb-shelf-b:hover{transform:translateY(-12px) !important;z-index:2;}
.jb-shelf-b svg{display:block;width:clamp(96px,11vw,150px);height:auto;}
.jb-shelf-line{display:block;height:10px;margin-top:-2px;background:linear-gradient(#D9D2C3,#EDE8DE);border-radius:2px;box-shadow:0 10px 20px rgba(27,31,36,.12);}
.jb-sec{padding:64px 0 0;}
.jb-h{display:grid;grid-template-columns:auto 1fr auto;gap:14px;align-items:baseline;padding-bottom:16px;border-bottom:1px solid var(--ink2);margin-bottom:28px;}
.jb-h-n{font-size:15px;font-weight:700;color:var(--pt);font-variant-numeric:tabular-nums;}
.jb-h h3{margin:0;font-size:28px;font-weight:800;letter-spacing:-.035em;color:var(--ink2);}
.jb-h p{margin:4px 0 0;font-size:14px;color:#7A808A;}
.jb-more{display:inline-flex;align-items:center;gap:2px;font-size:14px !important;font-weight:600 !important;color:var(--ink2) !important;border-bottom:1px solid currentColor !important;padding-bottom:2px !important;}
.jb-more:hover{color:var(--pt) !important;}
.jb-books{display:grid;grid-template-columns:repeat(4,1fr);gap:44px 32px;}
.jb-book{display:flex;flex-direction:column;gap:6px;}
.jb-book-cv{display:block;margin-bottom:12px;transition:transform .35s cubic-bezier(.2,.8,.2,1);}
.jb-book-cv svg{display:block;width:100%;max-width:170px;height:auto;filter:drop-shadow(0 10px 18px rgba(27,31,36,.18));}
.jb-book:hover .jb-book-cv{transform:translateY(-6px);}
.jb-book b{font-size:17px;font-weight:700;letter-spacing:-.02em;color:var(--ink2);}
.jb-book > span{font-size:13px;line-height:1.6;color:#5C626B;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;}
.jb-book em{font-style:normal;font-size:13px;font-weight:600;color:var(--pt);margin-top:4px;}
.jb-season{display:grid;grid-template-columns:300px 1fr;gap:48px;align-items:start;margin-top:64px;padding-top:40px;border-top:2px solid var(--ink2);}
.jb-dd{display:block;font-size:64px;line-height:1;font-weight:800;letter-spacing:-.05em;color:var(--pt);font-variant-numeric:tabular-nums;}
.jb-season-l b{display:block;font-size:20px;font-weight:700;margin:10px 0 8px;color:var(--ink2);}
.jb-season-l p{font-size:14px;line-height:1.7;color:#5C626B;margin:0 0 16px;}
.jb-season-l p em{font-style:normal;font-weight:700;color:var(--ink2);}
.jb-rows,.jb-best{list-style:none;margin:0;padding:0;}
.jb-rows li,.jb-best li{display:grid;grid-template-columns:36px 1fr auto auto auto;gap:18px;align-items:center;padding:16px 0;border-bottom:1px solid var(--rule);}
.jb-rows li:first-child{border-top:1px solid var(--rule);}
.jb-rn,.jb-bn{font-size:15px;font-weight:700;color:#9AA0A8;font-variant-numeric:tabular-nums;}
.jb-rt{display:flex;flex-direction:column;gap:3px;min-width:0;}
.jb-rt b{font-size:16px;font-weight:700;color:var(--ink2);}
.jb-rt:hover b{color:var(--pt);}
.jb-rt em{font-style:normal;font-size:13px;color:#7A808A;}
.jb-rm{font-size:13px;color:#5C626B;white-space:nowrap;}
.jb-rp{font-size:15px;font-weight:700;color:var(--ink2);font-variant-numeric:tabular-nums;white-space:nowrap;}
.jb-listen{display:inline-flex !important;align-items:center;gap:5px;height:34px;padding:0 14px !important;border-radius:999px;border:1px solid var(--ink2) !important;font-size:13px !important;font-weight:600 !important;white-space:nowrap;}
.jb-listen:hover{background:var(--ink2) !important;color:#fff !important;}
.jb-best{display:grid;grid-template-columns:1fr 1fr;column-gap:56px;}
.jb-best li{grid-template-columns:44px 1fr auto;}
.jb-best li:nth-child(-n+2){border-top:1px solid var(--rule);}
.jb-bn{font-size:26px;font-weight:800;color:var(--ink2);letter-spacing:-.04em;}
.jb-best li:nth-child(n+4) .jb-bn{color:#9AA0A8;}
.jb-new{display:grid;grid-template-columns:repeat(4,1fr);gap:40px 28px;}
.jb-new-i{display:flex;flex-direction:column;gap:4px;}
.jb-new-th{display:block;margin-bottom:14px;width:100%;}
.jb-new-i b{font-size:16px;font-weight:700;color:var(--ink2);}
.jb-new-i em{font-style:normal;font-size:13px;color:#7A808A;}
.jb-new-i > span:last-child{font-size:13px;color:#5C626B;}
@media (hover:hover){
  .jb-new-i:hover .jm-sth.is-book .jm-sth-cv{transform:translate3d(-3%,1.5%,0) rotate(-5.5deg);}
  .jb-new-i:hover .jm-sth.is-book .jm-sth-pg{transform:translate3d(3%,-6%,0) rotate(1.8deg);}
}
@media (max-width:900px){
  .jb-mast{grid-template-columns:1fr;gap:36px;padding:44px 0 36px;}
  .jb-books,.jb-new{grid-template-columns:repeat(2,1fr);gap:32px 20px;}
  .jb-season{grid-template-columns:1fr;gap:20px;}
  .jb-best{grid-template-columns:1fr;}
  .jb-best li:nth-child(2){border-top:0;}
}
@media (max-width:640px){
  .jb-cats{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;}
  .jb-cats::-webkit-scrollbar{display:none;}
  .jb-cats button{white-space:nowrap;}
  .jb-rows li{grid-template-columns:28px 1fr auto;row-gap:8px;}
  .jb-rows .jb-rm{grid-column:2;grid-row:2;}
  .jb-rows .jb-rp{grid-column:3;grid-row:1;}
  .jb-rows .jb-listen{grid-column:3;grid-row:2;justify-self:end;}
  .jb-h h3{font-size:23px;}
  .jb-dd{font-size:52px;}
  .jb-facts{gap:22px;}
}


/* B: 악보가 주인공인 머리 · 목록 썸네일 · 작은 서가 */
.jb-mast > *{min-width:0;}
.jb-steps{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(3,1fr);gap:18px;}
.jb-steps li{display:flex;gap:10px;align-items:flex-start;}
.jb-steps b{flex-shrink:0;width:26px;height:26px;border-radius:50%;border:1.5px solid var(--ink2);display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:700;color:var(--ink2);}
.jb-steps span{font-size:14px;line-height:1.55;color:#4A5058;}
.jb-stage{position:relative;display:flex;justify-content:center;align-items:flex-end;min-height:360px;}
.jb-stage-sheet{display:block;width:100%;max-width:330px;margin-right:110px;}
.jb-memo{position:absolute;right:0;bottom:24px;width:210px;display:flex;flex-direction:column;gap:8px;padding:18px 18px 16px;background:#fff;
  border:1px solid var(--rule);border-radius:4px;box-shadow:0 16px 34px rgba(27,31,36,.14);transform:rotate(2deg);}
.jb-memo-t{font-size:13px;font-weight:700;color:var(--ink2);padding-bottom:8px;border-bottom:1px dashed var(--rule);}
.jb-memo-r,.jb-memo-sum{display:flex;justify-content:space-between;align-items:baseline;font-variant-numeric:tabular-nums;}
.jb-memo-r em,.jb-memo-sum em{font-style:normal;font-size:12px;color:#7A808A;}
.jb-memo-r b{font-size:14px;color:var(--ink2);}
.jb-memo-sum{padding-top:8px;border-top:1.5px solid var(--ink2);}
.jb-memo-sum b{font-size:20px;font-weight:800;color:var(--pt);letter-spacing:-.02em;}
.jb-memo .jb-listen{justify-content:center;margin-top:4px;}
.jb-rows li{grid-template-columns:36px 40px 1fr auto auto auto;}
.jb-rth{display:block;line-height:0;}
.jb-best2 .jb-bn{font-size:24px;}
.jb-best2 li:nth-child(n+4) .jb-bn{color:#9AA0A8;}
.jb-books-s{grid-template-columns:repeat(8,1fr);gap:24px 18px;}
.jb-books-s .jb-book-cv svg{max-width:110px;}
.jb-books-s .jb-book b{font-size:13px;line-height:1.4;}
.jb-books-s .jb-book em{font-size:12px;margin-top:0;}
@media (max-width:900px){
  .jb-stage{min-height:0;justify-content:flex-start;}
  .jb-stage-sheet{max-width:250px;margin-right:0;}
  .jb-memo{right:0;bottom:10px;width:180px;}
  .jb-books-s{grid-template-columns:repeat(4,1fr);}
}
@media (max-width:640px){
  .jb-steps{grid-template-columns:1fr;gap:10px;}
  .jb-steps span br{display:none;}
  .jb-stage-sheet{max-width:200px;}
  .jb-memo{width:160px;padding:14px;}
  .jb-memo-sum b{font-size:17px;}
  .jb-rows li{grid-template-columns:24px 34px 1fr auto;}
  .jb-rows .jb-rm{grid-column:3;grid-row:2;}
  .jb-rows .jb-rp{grid-column:4;grid-row:1;}
  .jb-rows .jb-listen{grid-column:4;grid-row:2;justify-self:end;}
  .jb-rows .jb-rn,.jb-rows .jb-bn{grid-column:1;grid-row:1 / span 2;}
  .jb-rows .jb-rth{grid-column:2;grid-row:1 / span 2;}
  .jb-rows .jb-rt{grid-column:3;grid-row:1;}
  .jb-books-s{grid-template-columns:repeat(3,1fr);}
}


/* B 콘텐츠: 다가오는 주일 · 예배 순서 · 성가대 맞춤 · 첫 소절 · 편곡자 */
.jb-mast + .jb-season{border-top:0;margin-top:0;padding-top:48px;}
.jb-sun{display:block;font-size:14px;font-weight:700;color:var(--pt);margin-bottom:8px;}
.jb-sunname{font-size:44px !important;line-height:1.15 !important;color:var(--ink2) !important;letter-spacing:-.045em !important;}
.jb-sun-hint{display:block;font-size:13px;color:#7A808A;}
.jb-use{font-size:12px !important;font-weight:700 !important;color:var(--pt) !important;white-space:nowrap;}
.jb-rows li{grid-template-columns:44px 40px 1fr auto auto auto;}
.jb-uses{display:grid;grid-template-columns:repeat(5,1fr);margin-top:-28px;}
.jb-use-c{padding:20px 18px 22px;border-right:1px solid var(--rule);display:flex;flex-direction:column;gap:4px;}
.jb-use-c:last-child{border-right:0;}
.jb-use-c > b{font-size:20px;font-weight:800;letter-spacing:-.03em;color:var(--ink2);}
.jb-use-c > em{font-style:normal;font-size:12px;color:#7A808A;margin-bottom:10px;}
.jb-use-c ul{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px;}
.jb-use-c li button{font-size:14px;color:#3A4048;line-height:1.4;}
.jb-use-c li button:hover{color:var(--pt);text-decoration:underline;}
.jb-fit{display:grid;grid-template-columns:320px 1fr;gap:40px;align-items:start;}
.jb-fit-f{display:flex;flex-direction:column;gap:16px;padding:22px;background:#fff;border:1px solid var(--rule);border-radius:4px;}
.jb-fit-r > span{display:block;font-size:12px;font-weight:700;color:#7A808A;margin-bottom:8px;}
.jb-fit-r > div{display:flex;flex-wrap:wrap;gap:6px;}
.jb-fit-r button{height:34px;padding:0 13px !important;border-radius:999px;border:1px solid var(--rule) !important;font-size:13px !important;color:#3A4048 !important;}
.jb-fit-r button[data-on="1"]{background:var(--ink2) !important;border-color:var(--ink2) !important;color:#fff !important;font-weight:700 !important;}
.jb-fit-n{margin:4px 0 0;padding-top:14px;border-top:1px solid var(--rule);font-size:14px;color:#4A5058;}
.jb-fit-n b{font-size:22px;color:var(--pt);margin-right:2px;font-variant-numeric:tabular-nums;}
.jb-fit-l li:first-child{border-top:0;}
.jb-fit-l{margin-top:-12px;}
.jb-fit-empty{padding:40px 0;color:#7A808A;font-size:14px;border-top:1px solid var(--rule);}
.jb-incs{display:grid;grid-template-columns:repeat(3,1fr);gap:28px 24px;}
.jb-inc{display:flex;flex-direction:column;gap:10px;}
.jb-inc-sh{position:relative;display:block;width:100%;aspect-ratio:420/178;overflow:hidden;background:#FFFEFB;border:1px solid var(--rule) !important;border-radius:3px;}
.jb-inc-pg{display:block;margin-top:-6.5%;}
.jb-inc-pg .jm-scorepage{display:block;width:100%;height:auto;max-width:none;}
.jb-inc-sh i{position:absolute;right:10px;bottom:10px;width:34px;height:34px;border-radius:50%;background:var(--ink2);color:#fff;display:flex;align-items:center;justify-content:center;
  opacity:.9;transition:transform .25s,background .25s;}
.jb-inc-sh:hover i{background:var(--pt);transform:scale(1.08);}
.jb-inc-t{display:flex;flex-direction:column;gap:3px;}
.jb-inc-t b{font-size:16px;font-weight:700;color:var(--ink2);}
.jb-inc-t:hover b{color:var(--pt);}
.jb-inc-t em{font-style:normal;font-size:13px;color:#7A808A;}
.jb-arrs{display:grid;grid-template-columns:repeat(3,1fr);margin-top:-28px;}
.jb-arr{display:flex;gap:14px;padding:20px 18px 20px 0;border-bottom:1px solid var(--rule);}
.jb-arr-i{flex-shrink:0;width:44px;height:44px;border-radius:50%;background:#EDE8DE;color:var(--ink2);display:flex;align-items:center;justify-content:center;font-size:18px;font-weight:800;}
.jb-arr b{display:block;font-size:17px;font-weight:700;color:var(--ink2);}
.jb-arr em{display:block;font-style:normal;font-size:12px;color:#7A808A;margin:2px 0 8px;}
.jb-arr ul{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:4px;}
.jb-arr li button{font-size:14px;color:#3A4048;}
.jb-arr li button:hover{color:var(--pt);text-decoration:underline;}
@media (max-width:900px){
  .jb-uses{grid-template-columns:repeat(2,1fr);}
  .jb-use-c{border-bottom:1px solid var(--rule);}
  .jb-use-c:nth-child(2n){border-right:0;}
  .jb-fit{grid-template-columns:1fr;gap:20px;}
  .jb-incs{grid-template-columns:repeat(2,1fr);}
  .jb-arrs{grid-template-columns:repeat(2,1fr);}
  .jb-sunname{font-size:36px !important;}
}
@media (max-width:640px){
  .jb-rows li{grid-template-columns:44px 34px 1fr auto;}
  .jb-incs,.jb-arrs{grid-template-columns:1fr;}
}

/* ══ B 매거진형(2026.11 개편) — CI 파랑 · 라임 · 먹색 세 면 ══ */
.jx{--ink:#0B1030;--lime:#C7F04A;--ci:#203BA1;padding-bottom:96px;}
.jx button{font:inherit;cursor:pointer;}
.jx-label{display:flex;gap:18px;flex-wrap:wrap;margin:0 0 18px;font-family:var(--mono);font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;opacity:.85;}
.jx-label.is-lime{color:var(--lime);opacity:1;}
.jx-acts{display:flex;flex-wrap:wrap;gap:10px;}
.jx-bt{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:52px;padding:10px 24px;border-radius:999px;font-size:15px;font-weight:700;
  line-height:1.3;word-break:keep-all;text-align:center;
  border:2px solid transparent;transition:transform .2s,background .2s,color .2s;}
.jx-bt:hover{transform:translateY(-2px);}
.jx-bt.is-lime{background:var(--lime);color:var(--ink);}
.jx-bt.is-line{background:transparent;border-color:rgba(255,255,255,.7);color:#fff;}
.jx-bt.is-line:hover{background:#fff;color:var(--ink);}

/* 1. 표지 */
.jx-hero{position:relative;overflow:hidden;background:var(--ci);color:#fff;}
.jx-hero-in{position:relative;z-index:2;padding-top:64px;padding-bottom:132px;}
.jx-h1{margin:0;display:flex;flex-direction:column;line-height:.9;font-weight:900;letter-spacing:-.06em;}
.jx-h1-s{font-size:clamp(28px,4vw,48px);letter-spacing:-.04em;margin-bottom:10px;}
.jx-big{position:relative;display:inline-flex;align-items:baseline;align-self:flex-start;gap:.06em;}
/* 오선 다섯 줄 — 큰 숫자가 오선 위에 앉게. 표지 밖으로 끝까지 그어 화면 전체가 악보처럼 */
.jx-big::before{content:"";position:absolute;left:-100vw;right:-100vw;top:14%;height:72%;z-index:-1;
  background:repeating-linear-gradient(180deg,rgba(255,255,255,.32) 0 1px,transparent 1px 25%);border-bottom:1px solid rgba(255,255,255,.32);}
.jx-big b{font-size:clamp(150px,24vw,340px);font-weight:900;color:var(--lime);font-variant-numeric:tabular-nums;}
.jx-big small{font-size:clamp(40px,6vw,88px);font-weight:900;}
.jx-big.is-word b{font-size:clamp(56px,10vw,140px);line-height:1;color:#fff;}
.jx-lead{margin:26px 0 30px;font-size:clamp(16px,1.6vw,20px);line-height:1.6;max-width:30em;color:rgba(255,255,255,.88);}
.jx-lead b{color:#fff;}
.jx-stats{display:flex;flex-wrap:wrap;gap:0;margin:44px 0 0;max-width:560px;border-top:1px solid rgba(255,255,255,.35);}
.jx-stats > div{flex:1 1 0;padding:16px 18px 0 0;}
.jx-stats > div + div{padding-left:18px;border-left:1px solid rgba(255,255,255,.25);}
.jx-stats dt{font-size:12px;font-weight:600;color:rgba(255,255,255,.7);}
.jx-stats dd{margin:4px 0 0;font-size:40px;font-weight:900;letter-spacing:-.05em;line-height:1;font-variant-numeric:tabular-nums;}
.jx-stats small{font-size:15px;font-weight:700;margin-left:2px;letter-spacing:0;}
.jx-hero-pg{position:absolute;z-index:1;right:-3%;top:56px;width:min(36vw,500px);padding:0;border:none;background:#fff;
  transform:rotate(5deg);box-shadow:0 40px 80px rgba(5,10,40,.45);transition:transform .5s cubic-bezier(.2,.8,.2,1);}
.jx-hero-pg svg{display:block;width:100%;height:auto;}
.jx-hero-pg:hover{transform:rotate(2deg) translateY(-10px);}
.jx-tick{position:absolute;z-index:3;left:0;right:0;bottom:0;background:var(--lime);color:var(--ink);overflow:hidden;border-top:2px solid var(--ink);}
.jx-tick-in{display:flex;width:max-content;animation:jx-tick 48s linear infinite;}
.jx-tick:hover .jx-tick-in,.jx-tick[data-run="0"] .jx-tick-in{animation-play-state:paused;}
.jx-tick span{display:inline-flex;align-items:center;gap:22px;padding:14px 0 14px 22px;font-size:18px;font-weight:800;letter-spacing:-.02em;white-space:nowrap;}
.jx-tick i{display:inline-block;width:9px;height:9px;background:var(--ink);transform:rotate(45deg);}
@keyframes jx-tick{to{transform:translateX(-50%);}}

.jx-cant{display:grid;grid-template-columns:1fr 1fr;}
.jx-cant-h{position:relative;overflow:hidden;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:24px;align-items:center;
  padding:56px max(24px,calc((100vw - 1200px) / 2 + 24px)) 56px 48px;}
.jx-cant-h:first-child{padding-left:max(24px,calc((100vw - 1200px) / 2 + 24px));padding-right:48px;}
.jx-cant-h[data-k="lent"]{background:linear-gradient(150deg,#A82B4C,#4E0F22);color:#fff;}
.jx-cant-h[data-k="easter"]{background:linear-gradient(160deg,#A9D3FF,#EAF5FF);color:var(--ink);}
.jx-cant-h .jx-label{opacity:1;}
.jx-cant-h[data-k="lent"] .jx-label{color:#F2C7D2;}
.jx-cant-h[data-k="easter"] .jx-label{color:var(--easter);}
.jx-cant-h h2{margin:0 0 12px;font-size:clamp(32px,3.6vw,48px);font-weight:900;letter-spacing:-.05em;line-height:1.05;}
.jx-cant-d{margin:0 0 22px;font-size:15px;line-height:1.65;max-width:24em;}
.jx-cant-h[data-k="lent"] .jx-cant-d{color:rgba(255,255,255,.85);}
.jx-cant-h[data-k="easter"] .jx-cant-d{color:#33465A;}
.jx-bt.is-cant{min-height:46px;padding:8px 20px;font-size:14px;}
.jx-bt.is-cant-line{min-height:46px;padding:8px 18px;font-size:14px;background:transparent;}
.jx-cant-h[data-k="lent"] .jx-bt.is-cant{background:#fff;color:#4E0F22;}
.jx-cant-h[data-k="lent"] .jx-bt.is-cant-line{border-color:rgba(255,255,255,.6);color:#fff;}
.jx-cant-h[data-k="easter"] .jx-bt.is-cant{background:var(--easter);color:#fff;}
.jx-cant-h[data-k="easter"] .jx-bt.is-cant-line{border-color:rgba(11,16,48,.35);color:var(--ink);}
.jx-cant-cv{border:none;background:none;padding:0;line-height:0;transform:rotate(4deg);
  box-shadow:0 2px 4px rgba(0,0,0,.2),0 24px 48px rgba(0,0,0,.35);transition:transform .4s cubic-bezier(.2,.8,.2,1);}
.jx-cant-cv:hover{transform:rotate(1deg) translateY(-6px);}
@media (max-width:900px){
  .jx-cant{grid-template-columns:1fr;}
  .jx-cant-h,.jx-cant-h:first-child{padding:40px var(--pad);grid-template-columns:minmax(0,1fr) 110px;}
  .jx-cant-cv svg{width:96px;height:auto;}
  .jx-cant-h,.jx-cant-h:first-child{grid-template-columns:minmax(0,1fr) 96px;gap:16px;}
  .jx-cant .jx-acts{flex-wrap:nowrap;gap:8px;}
  .jx-bt.is-cant{padding:0 14px;}
  .jx-bt.is-cant-line{padding:0 14px;}
}

/* 섹션 머리 — 번호 · 큰 제목 · 한 줄 */
.jx-sec{padding-top:96px;}
.jx-sh{display:grid;grid-template-columns:auto 1fr;column-gap:18px;align-items:end;padding-bottom:18px;margin-bottom:0;border-bottom:3px solid var(--ink);}
.jx-sn{grid-row:span 2;align-self:start;font-family:var(--mono);font-size:14px;font-weight:700;padding:6px 10px;background:var(--ink);color:var(--lime);}
.jx-sh h2{margin:0;font-size:clamp(32px,4.4vw,56px);font-weight:900;letter-spacing:-.05em;line-height:1.05;color:var(--ink);}
.jx-sh p{margin:6px 0 0;font-size:14px;color:var(--tx2);}
.jx-sh.is-ink{border-color:var(--ink);}
.jx-sh.is-ink p{color:var(--ink);opacity:.75;}

/* 2. 번호 목록 */
.jx-list{position:relative;list-style:none;margin:0;padding:0;}
.jx-row{display:grid;grid-template-columns:64px minmax(0,1fr) auto 56px;align-items:center;gap:20px;padding:22px 12px;
  border-bottom:1px solid var(--ink);transition:background .2s;}
.jx-n{font-family:var(--mono);font-size:14px;font-weight:700;color:var(--tx3);}
.jx-mth{display:none;}
.jx-t{background:none;border:none;padding:0;text-align:left;min-width:0;color:var(--ink);}
.jx-t b{display:block;font-size:clamp(24px,3.4vw,48px);font-weight:800;letter-spacing:-.045em;line-height:1.1;
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.jx-t em{display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px;margin-top:6px;font-style:normal;font-size:13px;color:var(--tx2);}
.jx-new{font-style:normal;font-family:var(--mono);font-size:11px;font-weight:700;padding:2px 6px;background:var(--ci);color:#fff;}
.jx-pr{font-family:var(--mono);font-size:15px;font-weight:700;color:var(--ink);white-space:nowrap;}
.jx-play{width:56px;height:56px;border-radius:50%;border:none;background:var(--ink);color:var(--lime);display:grid;place-items:center;
  transition:transform .2s;}
.jx-play:hover{transform:scale(1.08);}
@media (hover:hover){.jx-row:hover .jx-play{transform:translateY(-3px);box-shadow:0 8px 16px rgba(11,16,48,.3);}}
.jx-play svg{margin-left:2px;}
.jx-play.is-ink{width:48px;height:48px;}
.jx-float{display:none;}
@media (hover:hover) and (min-width:901px){
  .jx-row:hover{background:var(--lime);}
  .jx-row:hover .jx-n{color:var(--ink);}
  .jx-float{display:block;position:absolute;left:0;top:0;width:190px;pointer-events:none;z-index:5;
    opacity:0;transition:opacity .2s;will-change:transform;}
  .jx-float[data-on="1"]{opacity:1;}
  .jx-float span{display:none;background:#fff;box-shadow:0 24px 48px rgba(11,16,48,.28);transform:rotate(-4deg);}
  .jx-float span[data-on="1"]{display:block;}
  .jx-float svg{display:block;width:100%;height:auto;}
  .jx-row .jx-t,.jx-row .jx-pr{position:relative;z-index:6;}
}

/* 3. 이 주의 한 곡 */
/* Spotify식 — 곡집 표지 색에서 먹색으로 내려오는 바탕(곡이 바뀌면 바탕색도 바뀝니다) */
.jx-feat{position:relative;overflow:hidden;margin-top:112px;background:linear-gradient(155deg,var(--tone,var(--ci)) 0%,var(--ink) 58%);color:#fff;}
.jx-feat-pg{position:absolute;right:-6%;top:-18%;width:58%;opacity:.95;transform:rotate(-6deg);background:#fff;}
.jx-feat-pg svg{display:block;width:100%;height:auto;}
.jx-feat::after{content:"";position:absolute;top:0;right:0;bottom:0;left:0;background:linear-gradient(90deg,rgba(11,16,48,.55) 40%,rgba(11,16,48,.35) 62%,rgba(11,16,48,0) 100%);}
.jx-feat-in{position:relative;z-index:2;padding-top:96px;padding-bottom:96px;}
.jx-feat-tx{max-width:560px;}
.jx-feat-tx h2{margin:0 0 26px;font-size:clamp(40px,6vw,80px);font-weight:900;letter-spacing:-.055em;line-height:1;}
.jx-feat-tx blockquote{margin:0 0 22px;font-size:clamp(20px,2.4vw,30px);font-weight:700;line-height:1.45;letter-spacing:-.03em;}
.jx-feat-tx cite{display:block;margin-top:12px;font-style:normal;font-size:13px;font-weight:700;color:var(--lime);}
.jx-meta{margin:0 0 30px;font-size:14px;color:rgba(255,255,255,.7);}

/* 4. 순위 — 라임 면 */
.jx-chart{background:var(--lime);padding:88px 0 96px;}
.jx-chart .jx-sh h2{color:var(--ink);}
.jx-chart .jx-sn{background:var(--ink);color:var(--lime);}
.jx-top{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(5,minmax(0,1fr));}
.jx-top li{display:flex;flex-direction:column;gap:14px;padding:26px 18px 0 0;border-right:1px solid rgba(11,16,48,.25);padding-left:18px;}
.jx-top li:first-child{padding-left:0;}
.jx-top li:last-child{border-right:none;}
.jx-top-n{font-size:clamp(96px,11vw,168px);font-weight:900;line-height:.82;letter-spacing:-.06em;color:var(--ink);font-variant-numeric:tabular-nums;}
.jx-top-n[data-first="1"]{color:var(--ci);}
.jx-top-t{background:none;border:none;padding:0;text-align:left;color:var(--ink);min-width:0;}
.jx-top-t b{display:block;font-size:19px;font-weight:800;letter-spacing:-.03em;line-height:1.3;}
.jx-top-t:hover b{text-decoration:underline;text-underline-offset:4px;}
.jx-top-t em{display:block;margin-top:4px;font-style:normal;font-size:13px;color:rgba(11,16,48,.7);}
.jx-top-o{display:inline-block;margin-bottom:6px;padding:3px 7px;background:var(--ink);color:var(--lime);font-size:11px;font-weight:700;}
.jx-top-s{display:block;margin-top:10px;font-family:var(--mono);font-size:13px;font-weight:700;color:var(--ink);}
.jx-top .jx-play{margin-top:auto;}

/* 5. 옆으로 넘기는 컬렉션 */
.jx-rail{display:flex;gap:16px;overflow-x:auto;scroll-snap-type:x mandatory;padding:28px max(24px,calc((100vw - 1200px) / 2)) 8px;
  scroll-padding:0 max(24px,calc((100vw - 1200px) / 2));scrollbar-width:thin;}
.jx-cc{position:relative;flex:0 0 min(420px,80vw);height:480px;overflow:hidden;border:none;padding:0;text-align:left;color:#fff;
  scroll-snap-align:start;display:flex;flex-direction:column;justify-content:space-between;}
.jx-cc svg{transition:transform .7s cubic-bezier(.2,.8,.2,1);}
.jx-cc:hover svg{transform:scale(1.06);}
.jx-cc::after{content:"";position:absolute;top:0;right:0;bottom:0;left:0;background:linear-gradient(180deg,rgba(0,0,0,.15) 0%,rgba(0,0,0,0) 30%,rgba(8,12,32,.72) 100%);}
.jx-cc-n{position:relative;z-index:1;padding:22px 24px;font-family:var(--mono);font-size:13px;font-weight:700;letter-spacing:.1em;}
.jx-cc-tx{position:relative;z-index:1;display:flex;flex-direction:column;gap:10px;padding:28px 24px;}
.jx-cc-tx em{font-style:normal;font-family:var(--mono);font-size:12px;letter-spacing:.08em;color:var(--lime);}
.jx-cc-tx b{font-size:clamp(34px,3.6vw,46px);font-weight:900;letter-spacing:-.05em;line-height:1.05;}
.jx-cc-tx i{font-style:normal;font-size:15px;line-height:1.6;opacity:.92;}
/* 넓은 화면은 3칸 격자(첫 묶음은 2칸), 좁은 화면은 옆으로 넘깁니다 */
@media (min-width:901px){
  .jx-rail{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));overflow:visible;max-width:1200px;margin:0 auto;padding:28px var(--pad) 0;}
  /* 크기를 달리한 모듈 — 첫 묶음을 두 칸으로 크게 */
  .jx-rail > :first-child{grid-column:span 2;}
  .jx-rail > :only-child{grid-column:1 / -1;}
  .jx-rail[data-n="3"] > :first-child{grid-column:auto;}
}

@media (max-width:900px){
  .jx-hero-in{padding-top:40px;padding-bottom:300px;}
  .jx-stats{margin-top:32px;}
  .jx-stats dd{font-size:30px;}
  .jx-stats > div + div{padding-left:12px;}
  .jx-stats > div{padding-right:12px;}
  .jx-hero-pg{top:auto;bottom:-40px;right:-6%;width:54%;max-width:280px;}
  .jx-sec{padding-top:72px;}
  .jx-row{grid-template-columns:44px minmax(0,1fr) 48px;gap:12px;padding:16px 0;}
  .jx-n{display:none;}
  .jx-mth{display:block;}
  .jx-mth .jm-sth{box-shadow:0 1px 4px rgba(0,0,0,.18);}
  .jx-pr{display:none;}
  .jx-play{width:48px;height:48px;}
  .jx-t b{font-size:21px;white-space:normal;}
  .jx-feat-pg{width:110%;right:-40%;top:-6%;opacity:.35;}
  .jx-feat::after{background:linear-gradient(180deg,rgba(11,16,48,.5) 0%,var(--ink) 55%);}
  .jx-feat-in{padding-top:72px;padding-bottom:72px;}
  .jx-top{grid-template-columns:1fr;}
  .jx-top li{flex-direction:row;align-items:center;gap:16px;padding:16px 0;border-right:none;border-bottom:1px solid rgba(11,16,48,.25);}
  .jx-top li:first-child{padding-left:0;}
  .jx-top-n{font-size:64px;width:64px;flex:0 0 64px;}
  .jx-top-t{flex:1;}
  .jx-top .jx-play{margin-top:0;}
  .jx-cc{height:420px;}
  .jx-rail{padding:24px var(--pad) 8px;scroll-padding:0 var(--pad);}
}
@media (prefers-reduced-motion:reduce){
  .jx-tick-in{animation:none;}
  .jx-hero-pg,.jx-cc svg,.jx-bt,.jx-play{transition:none;}
}

/* ── product card ── */
.jm-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:var(--s5) var(--s3);
  padding-top:var(--s4);}
.jm-card{display:block;position:relative;}
.jm-thumb{display:block;width:100%;position:relative;overflow:hidden;background:var(--card);
  padding:var(--s5) var(--s4);margin-bottom:var(--s3);border:none;border-radius:var(--r3);
  transition:box-shadow .45s cubic-bezier(.22,.8,.24,1),transform .45s cubic-bezier(.22,.8,.24,1);}
.jm-card:hover .jm-thumb{box-shadow:var(--sh2);transform:translateY(-3px);}
.jm-thumb svg{filter:drop-shadow(0 10px 24px rgba(0,0,0,.16));border-radius:var(--r1);
  transition:transform .45s cubic-bezier(.2,.7,.2,1);margin:0 auto;}
.jm-card:hover .jm-thumb svg{transform:scale(1.05);}
.jm-thumb-wrap{position:relative;}
.jm-pv-pnote[data-warn="1"]{color:var(--danger);font-weight:600;}
/* 낱곡 썸네일: 악보 1면이 주인공. 스티커 없이 종이만, 메타는 카드 왼쪽 위 글자로 */
.jm-sth{position:relative;display:block;margin:0 auto;}
.jm-sth .jm-scorepage{display:block;width:100%;height:auto;max-width:none;}
.jm-thumb .jm-sth svg{filter:none;border-radius:0;}
.jm-sth.is-mini .jm-scorepage{height:100%;border-radius:2px;box-shadow:0 0 0 1px rgba(18,41,45,.10),0 2px 6px rgba(18,41,45,.10);}
.jm-sth-pg{display:block;position:relative;background:#FFFFFF;}
/* crop: 위쪽만 크게. 종이 윗변은 곡집 표지 색 띠, 아래는 카드 바탕으로 사라짐 */
.jm-sth.is-crop{overflow:hidden;padding:0 10px;margin:0 -10px;box-sizing:content-box;
  -webkit-mask-image:linear-gradient(#000 58%,transparent 98%);mask-image:linear-gradient(#000 58%,transparent 98%);}
.jm-sth.is-crop .jm-sth-pg{border-radius:3px 3px 0 0;
  box-shadow:0 1px 2px rgba(18,41,45,.08),0 8px 20px rgba(18,41,45,.10);}
/* book: 곡집 표지(뒤) + 악보 1면(앞).
   평소에는 반듯하게 겹쳐 차분하게(B), 마우스를 올리면 표지가 비스듬히 빠지며 악보가 앞으로 나옵니다(A) —
   '곡집에서 악보 한 장을 꺼내는' 동작입니다. 손가락으로 쓰는 기기에는 마우스 올림이 없어 B로 둡니다.
   움직임을 줄여 달라고 설정한 분께는 움직이지 않습니다. */
.jm-sth.is-book{aspect-ratio:1/1.02;}
/* 움직임은 transform(이동 · 회전 · 확대)으로만 — 위치 · 크기 속성을 바꾸면 매 프레임 악보 그림을 다시 그려 끊깁니다.
   그림자는 움직이지 않고, 두 장은 각자 한 겹(layer)으로 올려 GPU가 옮기게 합니다. */
.jm-sth.is-book .jm-sth-cv{position:absolute;left:4%;top:0;width:54%;
  transform:rotate(-3deg);transform-origin:50% 50%;
  filter:drop-shadow(0 8px 14px rgba(18,41,45,.2));
  will-change:transform;backface-visibility:hidden;
  transition:transform .55s cubic-bezier(.22,.8,.24,1);}
.jm-sth.is-book .jm-sth-cv svg{display:block;width:100%;height:auto;border-radius:2px;}
.jm-sth.is-book .jm-sth-pg{position:absolute;right:2%;bottom:0;width:64%;aspect-ratio:420/594;overflow:hidden;border-radius:2px;
  box-shadow:2px 2px 0 -0.5px #FFFFFF,2px 2px 0 0 rgba(18,41,45,.13),4px 4px 0 -0.5px #FFFFFF,4px 4px 0 0 rgba(18,41,45,.11),6px 6px 0 -0.5px #FFFFFF,6px 6px 0 0 rgba(18,41,45,.09),-6px 0 14px rgba(18,41,45,.10),0 14px 28px rgba(18,41,45,.15);
  transform:translate3d(0,0,0);transform-origin:50% 100%;
  will-change:transform;backface-visibility:hidden;
  transition:transform .55s cubic-bezier(.22,.8,.24,1);}
.jm-sth.is-book .jm-sth-pg .jm-scorepage{height:100%;}
@media (hover:hover){
  /* '곡집에서 악보 한 장을 꺼내는' 동작 — 표지는 제자리에서 조금만 젖혀지고,
     악보는 위 · 오른쪽으로 빠져나옵니다. 카드 상자는 움직이지 않습니다(움직임이 겹치면 어색해집니다). */
  .jm-card:hover .jm-sth.is-book .jm-sth-cv,
  .jm-thumb:focus-visible .jm-sth.is-book .jm-sth-cv{transform:translate3d(-3%,1.5%,0) rotate(-5.5deg);}
  .jm-card:hover .jm-sth.is-book .jm-sth-pg,
  .jm-thumb:focus-visible .jm-sth.is-book .jm-sth-pg{transform:translate3d(3%,-6%,0) rotate(1.8deg);}
  .jm-card:hover .jm-thumb.is-book{transform:none;}
  /* 올릴 때는 0.45초로 천천히, 뗄 때는 0.3초로 빨리 돌아갑니다 */
  .jm-sth.is-book .jm-sth-cv,.jm-sth.is-book .jm-sth-pg{transition:transform .3s cubic-bezier(.3,.7,.3,1);}
  .jm-card:hover .jm-sth.is-book .jm-sth-cv,.jm-card:hover .jm-sth.is-book .jm-sth-pg{transition:transform .45s cubic-bezier(.2,.8,.2,1);}
  /* 미리보기 버튼은 종이가 다 나온 뒤에 */
  .jm-card:hover .jm-thumb.is-book + .jm-thumb-ov{transition-delay:.15s;}
}
@media (prefers-reduced-motion:reduce){
  .jm-sth.is-book .jm-sth-cv,.jm-sth.is-book .jm-sth-pg{transition:none;}
}
/* stack: 종이 전체 + 뒤로 두 장이 비켜 보여 여러 면짜리 PDF로 읽힘 */
.jm-sth.is-stack{aspect-ratio:420/594;}
/* 낱곡 — 곡집 곡과 같은 크기의 칸 안에, 표지 없이 악보 1면만 가운데에 둡니다 */
.jm-sth.is-solo{aspect-ratio:1/1.02;}
.jm-sth.is-solo .jm-sth-in{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);
  display:block;width:64%;aspect-ratio:420/594;}
.jm-sth.is-solo .jm-sth-pg{position:absolute;top:0;right:0;bottom:0;left:0;height:100%;overflow:hidden;
  border-radius:2px;
  box-shadow:2px 2px 0 -0.5px #FFFFFF,2px 2px 0 0 rgba(18,41,45,.13),4px 4px 0 -0.5px #FFFFFF,4px 4px 0 0 rgba(18,41,45,.11),6px 6px 0 -0.5px #FFFFFF,6px 6px 0 0 rgba(18,41,45,.09),0 10px 22px rgba(18,41,45,.12);}
.jm-sth.is-solo .jm-sth-pg .jm-scorepage{height:100%;}
/* aspect-ratio를 모르는 브라우저(iOS 14 이하 등) — 비율 상자를 padding으로 만들어 썸네일이 납작해지지 않게 */
@supports not (aspect-ratio:1/1){
  .jm-sth.is-book{height:0 !important;padding-top:102%;}
  .jm-sth.is-stack{height:0 !important;padding-top:141.4%;}
  .jm-sth.is-solo{height:0 !important;padding-top:102%;}
  .jm-sth.is-solo .jm-sth-in{height:0 !important;padding-top:90.5%;width:64%;}
  .jm-sth.is-book .jm-sth-pg{height:auto;}
  .jb-inc-sh{height:0;padding-top:42.4%;}
}
/* 휴대폰 Safari는 16px보다 작은 입력칸을 누르면 화면을 확대합니다 — 좁은 화면에서는 16px로 */
@media (max-width:900px){
  .jm input:not([type="checkbox"]):not([type="radio"]),.jm select,.jm textarea{font-size:16px !important;}
}
.jm-sth.is-stack .jm-sth-pg{height:100%;overflow:hidden;border-radius:2px;box-shadow:0 1px 2px rgba(18,41,45,.10),0 10px 22px rgba(18,41,45,.12);}
.jm-sth-sh{position:absolute;top:0;right:0;bottom:0;left:0;background:#FFFFFF;border-radius:2px;box-shadow:0 1px 3px rgba(18,41,45,.12);}
.jm-sth-sh:nth-child(1){transform:translate(9px,7px) rotate(2.2deg);background:#F7F7F7;}
.jm-sth-sh:nth-child(2){transform:translate(5px,3.5px) rotate(1deg);}
.jm-card:hover .jm-thumb .jm-sth svg{transform:none;}
.jm-card:hover .jm-thumb .jm-sth.is-stack{transform:translateY(-3px);}
.jm-card:hover .jm-thumb .jm-sth.is-solo .jm-sth-in{transform:translate(-50%,-50%) translateY(-4px);}
.jm-sth.is-solo .jm-sth-in{transition:transform .45s cubic-bezier(.2,.7,.2,1);}
.jm-card .jm-thumb .jm-sth.is-stack{transition:transform .45s cubic-bezier(.2,.7,.2,1);}
.jm-thumb-meta{position:absolute;top:14px;left:16px;z-index:1;font-size:11px;font-weight:600;color:var(--tx3);
  letter-spacing:.02em;pointer-events:none;font-variant-numeric:tabular-nums;}
.jm-thumb-ov{position:absolute;left:0;right:0;bottom:0;display:flex;justify-content:center;
  padding:var(--s3);opacity:0;transform:translateY(6px);pointer-events:none;
  transition:opacity .22s,transform .22s;}
.jm-card:hover .jm-thumb-ov,
.jm-thumb-ov:focus-within{opacity:1;transform:none;pointer-events:auto;}
/* 터치 기기에는 hover가 없습니다. 항상 보이게 두지 않으면
   휴대폰·태블릿에서는 미리보기 버튼에 영원히 닿을 수 없습니다. */
@media (hover:none){
  .jm-thumb-ov{opacity:1;transform:none;pointer-events:auto;}
}
.jm-thumb-ov{gap:6px;}
.jm-pv-bt{display:inline-flex;align-items:center;gap:5px;background:#fff;color:var(--tx);
  font-size:13px;font-weight:600;padding:10px 15px;
  border-radius:var(--pill);border:none;box-shadow:var(--sh2);letter-spacing:-.2px;
  white-space:nowrap;cursor:pointer;font-family:inherit;}
.jm-pv-bt[data-listen]{background:var(--lime);color:var(--ink);}
.jm-pv-bt[data-listen]:hover{background:var(--ink);color:var(--lime);}
@media (max-width:520px){ .jm-pv-bt{padding:9px 12px;font-size:12.5px;} }
.jm-pv-bt:hover{background:var(--pt);color:#fff;}
.jm-pv-bt:hover{background:var(--pt);color:#fff;}
.jm-card-tx{display:block;width:100%;text-align:left;background:none;border:none;padding:0 var(--s1);}
.jm-nm{display:block;font-size:15px;color:var(--tx);font-weight:600;line-height:1.45;
  margin-bottom:4px;letter-spacing:-.4px;transition:color .16s;}
.jm-card:hover .jm-nm{color:var(--pt);}
.jm-sub{display:block;font-size:12px;color:var(--tx3);
  margin-bottom:9px;letter-spacing:0;}
.jm-tags{display:flex;gap:5px;margin-bottom:10px;flex-wrap:wrap;}
.jm-tags i{font-style:normal;font-size:11px;color:var(--tx2);background:var(--paper);
  padding:4px 10px;line-height:1.5;border-radius:var(--pill);}
.jm-pr{display:block;font-size:17px;font-weight:700;color:var(--tx);letter-spacing:-.5px;}
.jm-bd{display:flex;gap:5px;margin-bottom:var(--s2);}
.jm-dt-sku{margin:8px 0 0;font-size:12px;color:var(--tx3);}
/* 악보번호 (12/20) — 제목이 비슷한 곡이 많아 번호로 부릅니다 */
.jm-cd{display:inline-block;margin-right:6px;padding:1px 5px;border-radius:5px;background:rgba(15,40,50,.06);font:600 11px/1.5 'JetBrains Mono',ui-monospace,monospace;letter-spacing:.02em;color:var(--tx2,#4A5A5C);vertical-align:1px;}
.jm-code{display:inline-flex;align-items:center;gap:6px;margin:8px 0 2px;padding:4px 9px 4px 10px;border:1px solid var(--line,#E2E6E7);border-radius:8px;background:#fff;cursor:pointer;color:var(--tx2,#4A5A5C);font:inherit;}
.jm-code em{font-style:normal;font-size:11.5px;color:var(--tx3,#8B9A9C);}
.jm-code b{font:700 13px/1 'JetBrains Mono',ui-monospace,monospace;letter-spacing:.03em;color:var(--tx,#18262A);}
.jm-code:hover{border-color:#9FB0B2;}
.jm-code.is-glass{margin:6px 0 0;background:rgba(255,255,255,.14);border-color:rgba(255,255,255,.28);color:rgba(255,255,255,.85);}
.jm-code.is-glass em{color:rgba(255,255,255,.7);}
.jm-code.is-glass b{color:#fff;}
.jc-dt-tracks .jm-cd,.jc-tracks .jm-cd{background:rgba(15,20,40,.06);}
.jc-card2-bk .jm-cd{margin-right:5px;}
.jm-song-a{border:none;background:none;padding:0;font:inherit;color:inherit;cursor:pointer;text-align:left;text-decoration:underline;text-decoration-color:rgba(0,0,0,.2);text-underline-offset:3px;}
.jm-song-a:hover{color:var(--pt,#203BA1);text-decoration-color:currentColor;}
.jm-song-me{font-weight:700;}
.jm-song-me em{margin-left:6px;font-style:normal;font-size:11px;font-weight:600;padding:1px 6px;border-radius:99px;background:var(--pt,#203BA1);color:#fff;}
.jm-bd i{font-style:normal;font-size:11px;letter-spacing:0;padding:4px 10px;line-height:1.5;
  font-weight:600;border-radius:var(--pill);}
.jm-bd i[data-k="new"]{background:var(--red-tint);color:var(--red);}
.jm-bd i[data-k="추천"]{background:var(--teal-tint);color:var(--teal);}
.jm-bd i[data-k="PDF"]{background:var(--pt-tint);color:var(--pt);}
.jm-use{display:inline-block;font-size:13px;padding:3px 10px;border-radius:999px;margin-right:4px;}
.jm-use[data-k="lent"]{background:var(--lent-tint);color:var(--lent);}
.jm-use[data-k="easter"]{background:var(--easter-tint);color:var(--easter);}
.jm-bd i[data-k="고난주간"]{background:var(--lent-tint);color:var(--lent);font-weight:700;}
.jm-bd i[data-k="부활절"]{background:var(--easter-tint);color:var(--easter);font-weight:700;}

/* ── filters ── */
.jm-lbar{display:flex;align-items:center;justify-content:space-between;gap:var(--s4);
  border-bottom:1px solid var(--ln);padding-bottom:var(--s3);flex-wrap:wrap;}
.jm-lbar-l{display:flex;align-items:center;gap:var(--s3);flex-wrap:wrap;min-width:0;}
.jm-lbar-r{display:flex;align-items:center;gap:var(--s4);}
@media (max-width:520px){ .jm-lbar{flex-wrap:wrap;row-gap:10px;} .jm-lbar-r{flex-wrap:wrap;row-gap:8px;margin-left:auto;} }   /* 12/21 — C 목록 정렬 줄이 휴대폰에서 14px 삐져나오던 것 */
.jm-fbt{display:flex;align-items:center;gap:7px;border:1px solid var(--ln);background:#fff;
  font-size:13px;color:var(--tx2);padding:10px 18px;border-radius:var(--pill);
  transition:all .16s;font-weight:500;}
.jm-fbt:hover{border-color:var(--pt);color:var(--pt);}
.jm-fbt[data-on="1"]{border-color:var(--pt);color:var(--pt);background:var(--pt-tint);}
.jm-fbt[data-on="1"] .jm-fbt-c{transform:rotate(180deg);}
.jm-fbt-c{transition:transform .22s;}
.jm-fbt em{font-style:normal;background:var(--pt);color:#fff;font-size:11px;font-weight:600;
  min-width:17px;height:17px;border-radius:var(--pill);display:flex;align-items:center;
  justify-content:center;padding:0 5px;}
.jm-chips{display:flex;gap:5px;flex-wrap:wrap;align-items:center;}
.jm-chips button{display:flex;align-items:center;gap:6px;background:var(--pt-tint);
  border:none;color:var(--pt);font-size:12px;padding:8px 14px;border-radius:var(--pill);
  font-weight:500;}
.jm-chips button:hover{background:#E2E7F8;}
.jm-chips .jm-chip-all{background:none;border:none;color:var(--tx3);text-decoration:underline;
  text-underline-offset:2px;padding:6px 4px;}
.jm-fpanel{background:var(--paper);border-radius:var(--r2);padding:var(--s3) var(--s4);
  margin-top:var(--s3);animation:jm-fdown .2s ease both;}
@keyframes jm-fdown{from{opacity:0;transform:translateY(-6px);}to{opacity:1;transform:none;}}
.jm-frow{display:flex;align-items:center;gap:var(--s4);padding:7px 0;}
.jm-flab{font-size:var(--t-xs);color:var(--tx3);letter-spacing:1px;width:46px;flex-shrink:0;}
.jm-fopts{display:flex;gap:6px;flex-wrap:wrap;}
.jm-fopts button{border:1px solid var(--ln);background:#fff;font-size:13px;color:var(--tx2);
  padding:8px 16px;border-radius:var(--pill);transition:all .16s;}
.jm-fopts button:hover{border-color:var(--pt);color:var(--pt);}
.jm-fopts button[data-on="1"]{background:var(--pt);border-color:var(--pt);color:#fff;}
.jm-lcount{font-size:13px;color:var(--tx2);}
.jm-lcount b{color:var(--ink);font-weight:600;}
.jm-lsort{display:flex;gap:10px;align-items:center;font-size:12px;color:var(--tx3);}
.jm-lsort button{background:none;border:none;padding:8px 4px;margin:-8px 0;
  font-size:12px;color:var(--tx3);white-space:nowrap;}
.jm-lsort button[data-on="1"]{color:var(--ink);font-weight:600;}
.jm-lsort i{font-style:normal;color:#DDD;}
.jm-empty{padding:var(--s8) var(--s4);text-align:center;}
.jm-empty b{display:block;font-size:17px;color:var(--ink);font-weight:600;margin-bottom:var(--s2);}
.jm-empty span{display:block;font-size:var(--t-sm);color:var(--tx2);margin-bottom:var(--s4);}
.jm-empty button{background:#fff;border:1px solid var(--ln);font-size:var(--t-sm);
  color:var(--tx);padding:11px 24px;border-radius:var(--pill);}

/* ── preview modal ── */
.jm-pv{background:#fff;width:100%;max-width:900px;max-height:90vh;display:flex;
  flex-direction:column;border-radius:var(--r4);overflow:hidden;}
.jm-pv-h{display:flex;align-items:flex-start;justify-content:space-between;gap:var(--s4);
  padding:var(--s4);border-bottom:1px solid var(--ln);}
.jm-pv-h b{display:block;font-size:17px;font-weight:600;color:var(--ink);margin-bottom:4px;}
.jm-pv-h span{font-size:var(--t-sm);color:var(--tx2);}
.jm-pv-h button{background:none;border:none;color:var(--tx3);display:flex;padding:4px;}
.jm-pv-h button:hover{color:var(--ink);}
.jm-pv-body{display:grid;grid-template-columns:1fr 268px;gap:0;overflow:hidden;flex:1;min-height:0;}
.jm-pv-stage{background:var(--card);padding:var(--s5);display:flex;align-items:center;
  justify-content:center;position:relative;overflow-y:auto;}
.jm-scorepage{width:100%;max-width:330px;height:auto;display:block;
  box-shadow:0 12px 36px rgba(0,0,0,.16);background:#fff;border-radius:var(--r1);}
.jm-pv-lock{position:absolute;top:var(--s4);right:var(--s4);bottom:var(--s4);left:var(--s4);display:flex;flex-direction:column;
  align-items:center;justify-content:center;gap:var(--s2);text-align:center;color:var(--ink);}
.jm-pv-lock b{font-size:14px;font-weight:600;}
.jm-pv-lock span{font-size:var(--t-xs);color:var(--tx2);max-width:230px;line-height:1.8;}
.jm-pv-side{padding:var(--s4);border-left:1px solid var(--ln);overflow-y:auto;
  display:flex;flex-direction:column;}
.jm-pv-pages{display:flex;gap:5px;flex-wrap:wrap;margin-bottom:var(--s4);}
.jm-pv-pages button{width:34px;height:34px;border:1px solid var(--ln);background:#fff;
  font-size:12px;color:var(--tx2);border-radius:50%;}
.jm-pv-pages button[data-on="1"]{border-color:var(--ink);color:var(--ink);font-weight:600;}
.jm-pv-pages button[data-lock="1"]{color:var(--tx3);background:#FAFAFA;}
.jm-pv-spec{margin:0 0 var(--s4);}
.jm-pv-spec div{display:flex;justify-content:space-between;padding:9px 0;
  border-bottom:1px solid var(--ln2);}
.jm-pv-spec dt{font-size:var(--t-sm);color:var(--tx3);margin:0;}
.jm-pv-spec dd{font-size:var(--t-sm);color:var(--ink);margin:0;}
.jm-pv-tip{background:var(--pt-tint);border-radius:var(--r2);padding:15px 17px;
  font-size:var(--t-sm);color:var(--tx2);line-height:1.85;margin:0 0 var(--s4);}
.jm-pv-tip b{display:block;color:var(--ink);font-size:var(--t-xs);letter-spacing:.6px;margin-bottom:5px;}
.jm-pv-side .jm-bt{margin-top:auto;flex:none;width:100%;}
/* 12/19 아이패드 점검 — 악보 한 면이 늘 통째로(A4 비율 그대로) 보이게.
   창 높이를 정해 두고, 악보는 그 높이에 맞춰 줄입니다. 기록: 전에는 1100px 아래에서 설명을 아래로 내려
   아이패드 세로(1032px)에서 악보가 가로로 꽉 차 위아래가 잘렸음 */
.jm-veil{overscroll-behavior:contain;overflow-y:auto;-webkit-overflow-scrolling:touch;align-items:flex-start;}
/* 창이 화면보다 길면 위가 잘리지 않고 덮개 안에서 내려 봅니다. 짧으면 margin:auto로 가운데 */
.jm-veil > *{margin:auto 0;flex:none;}
.jm-md-stage svg.jm-scorepage{max-height:52vh;max-height:52dvh;width:auto;max-width:100%;}
.jm-pv{height:min(90vh,1000px);height:min(90dvh,1000px);max-height:none;max-width:980px;}
.jm-pv-body{grid-template-columns:minmax(0,1fr) 280px;}
.jm-pv-stage{padding:20px;overflow:hidden;min-height:0;}
.jm-pv-stage svg.jm-scorepage{width:auto;height:100%;max-width:100%;max-height:100%;aspect-ratio:420/594;}
.jm-pv-side{overscroll-behavior:contain;-webkit-overflow-scrolling:touch;}
.jm-pv-h,.jm-pv-play{flex:none;}

/* ── detail ── */
.jm-dt{display:grid;grid-template-columns:390px 1fr;gap:var(--s6);align-items:start;}
.jm-dt-img{display:block;width:100%;background:var(--card);padding:var(--s5);border:none;
  border-radius:var(--r4);position:relative;overflow:hidden;}
.jm-dt-img .jm-scorepage.jm-scorethumb{box-shadow:3px 3px 0 -1px #FFFFFF,3px 3px 0 0 rgba(18,41,45,.13),6px 6px 0 -1px #FFFFFF,6px 6px 0 0 rgba(18,41,45,.11),9px 9px 0 -1px #FFFFFF,9px 9px 0 0 rgba(18,41,45,.09),0 14px 30px rgba(18,41,45,.12);border-radius:2px;}
.jm-dt-img .jm-scorepage{max-width:none;transition:transform .4s cubic-bezier(.2,.7,.2,1);}
.jm-dt-img:hover .jm-scorepage{transform:scale(1.02);}
.jm-dt-imgov{position:absolute;left:0;right:0;bottom:0;background:rgba(0,0,0,.62);color:#fff;
  font-size:var(--t-xs);padding:11px;opacity:0;transition:opacity .22s;}
.jm-dt-img:hover .jm-dt-imgov{opacity:1;}
.jm-dt-pv{margin-top:var(--s2);width:100%;}
.jm-dt-h{font-size:30px;font-weight:600;color:var(--ink);letter-spacing:-1.2px;margin:0 0 6px;}
.jm-dt-sub{font-size:var(--t-sm);color:var(--tx2);margin:0 0 var(--s4);}
.jm-facts{display:grid;grid-template-columns:repeat(3,1fr);gap:var(--s2);
  margin:0 0 var(--s4);}
.jm-facts div{background:var(--paper);padding:15px 17px;border-radius:var(--r2);}
.jm-facts dt{font-size:var(--t-xs);color:var(--tx3);margin:0 0 4px;}
.jm-facts dd{font-size:14px;color:var(--ink);margin:0;font-weight:500;}
.jm-dt-desc{font-size:var(--t-body);color:var(--tx2);line-height:1.95;margin:0 0 var(--s4);}

.jm-buy{background:var(--paper);border-radius:var(--r3);padding:var(--s5) var(--s4);}
.jm-buy-h{margin-bottom:var(--s3);}
.jm-buy-h span{display:block;font-size:15px;font-weight:600;color:var(--ink);margin-bottom:3px;}
.jm-buy-h b{font-size:var(--t-xs);color:var(--tx2);font-weight:400;}
.jm-buy-qty{display:flex;align-items:center;gap:var(--s3);flex-wrap:wrap;margin-bottom:var(--s3);}
.jm-buy-presets{display:flex;gap:5px;}
.jm-buy-presets button{border:1px solid var(--ln);background:#fff;font-size:13px;
  color:var(--tx2);padding:9px 16px;border-radius:var(--pill);}
.jm-buy-presets button:hover{border-color:var(--pt);color:var(--pt);}
.jm-buy-presets button[data-on="1"]{border-color:var(--pt);color:#fff;background:var(--pt);}
.jm-buy-note{font-size:13px;color:var(--tx2);line-height:1.8;margin:0 0 var(--s3);
  background:#fff;padding:13px 15px;border-radius:var(--r2);}
.jm-buy-note b{color:var(--pt);font-weight:600;}
.jm-buy-total{display:flex;align-items:baseline;justify-content:space-between;
  padding:var(--s3) 0;border-top:1px solid var(--ln2);margin-bottom:var(--s3);}
.jm-buy-total span{font-size:var(--t-sm);color:var(--tx2);}
.jm-buy-total b{font-size:24px;color:var(--ink);font-weight:600;}
.jm-bt-icon{flex:0 0 52px;}
.jm-assure{list-style:none;margin:var(--s4) 0 0;padding:0;}
.jm-assure li{display:flex;align-items:center;gap:8px;font-size:var(--t-sm);color:var(--tx2);
  padding:6px 0;}
.jm-assure svg{color:var(--pt);flex-shrink:0;}

.jm-faq{margin:0;}
.jm-faq dt{font-size:var(--t-body);color:var(--ink);font-weight:600;margin-bottom:6px;}
.jm-faq dd{font-size:var(--t-sm);color:var(--tx2);margin:0 0 var(--s4);line-height:1.9;}
.jm-pg{display:flex;justify-content:center;gap:5px;margin-top:64px;}
.jm-pg button{width:34px;height:34px;border:none;background:#fff;border-radius:50%;
  display:flex;align-items:center;justify-content:center;font-size:13px;color:var(--tx2);
  transition:background .16s,color .16s;}
.jm-pg button:hover{background:var(--paper);}
.jm-pg button[data-on="1"]{background:var(--pt);color:#fff;font-weight:600;}

/* detail */
.jm-buy-min{display:flex;align-items:center;gap:7px;margin:10px 0 0;
  font-size:var(--t-sm);color:var(--tx2);background:var(--paper);
  border-radius:var(--r2);padding:9px 12px;line-height:1.6;}
.jm-buy-min svg{flex:none;color:var(--tx3);}
.jm-buy-min b{color:var(--ink);font-weight:600;}
.jm-qty{display:inline-flex;align-items:center;border:1px solid var(--ln);height:40px;
  background:#fff;border-radius:var(--pill);padding:0 4px;}
.jm-qty button{width:32px;height:32px;background:none;border:none;border-radius:50%;display:flex;
  align-items:center;justify-content:center;color:var(--tx2);transition:background .16s;}
.jm-qty button:hover:not(:disabled){background:var(--paper);color:var(--pt);}
.jm-qty button:disabled{color:#CCC;}
.jm-qty span{width:46px;text-align:center;font-size:14px;}
.jm-acts{display:flex;gap:6px;margin-top:16px;}
/* 버튼 이름은 항상 한 줄로 둡니다. 두 줄로 접히면 알약 모양이 무너지고
   무엇을 하는 버튼인지 한눈에 읽히지 않습니다. 좁아지면 글자가 아니라
   버튼 폭이 줄도록 min-width:0을 함께 둡니다. */
.jm-bt{min-height:52px;border:1px solid var(--ln);background:#fff;color:var(--tx);font-size:15px;
  font-weight:600;display:flex;align-items:center;justify-content:center;gap:7px;flex:1;
  min-width:0;white-space:nowrap;padding:9px 16px;line-height:1.3;
  border-radius:var(--pill);letter-spacing:-.3px;
  transition:border-color .16s,color .16s,background .16s,box-shadow .16s;}
.jm-bt:hover{border-color:var(--pt);color:var(--pt);}
.jm-bt-main{background:var(--pt);border-color:var(--pt);color:#fff;flex:1.7;}
.jm-bt-main:hover{background:var(--pt2);border-color:var(--pt2);color:#fff;
  box-shadow:0 8px 20px rgba(20,40,160,.24);}
.jm-bt-main:disabled{background:#C6C6C6;border-color:#C6C6C6;color:#fff;cursor:default;box-shadow:none;}
.jm-bt-sm{min-height:30px;font-size:12px;padding:5px 13px;flex:none;}
.jm-flash{border:1px solid #C9CEE6;background:#F5F6FC;padding:13px 15px;margin-top:16px;
  font-size:12px;display:flex;gap:9px;align-items:flex-start;line-height:1.75;}
.jm-flash button{background:none;border:none;padding:0;font-size:12px;color:var(--pt);
  text-decoration:underline;text-underline-offset:2px;}

/* tabs */
.jm-songs{width:100%;border-collapse:collapse;margin-top:18px;}
@media (max-width:520px){ .jm-songs th:nth-child(4),.jm-songs td:nth-child(4){display:none;} }   /* 휴대폰은 난이도 칸을 빼고 악보번호 · 곡목을 살림 */
.jm-songs th{background:#5B6B7C;color:#fff;font-size:12px;font-weight:400;padding:9px 12px;text-align:left;}
.jm-songs td{border-bottom:1px solid var(--ln2);padding:9px 12px;font-size:12px;color:#555;}
.jm-songs tr[data-me="1"] td{background:#F5F6FC;color:var(--pt);font-weight:500;}

/* order tables */
.jm-otb{width:100%;border-collapse:collapse;margin-top:24px;}
.jm-otb thead th{border-top:1px solid #333;border-bottom:1px solid var(--ln);background:#FAFAFA;
  padding:11px 10px;font-size:12px;color:#666;font-weight:400;}
.jm-otb td{border-bottom:1px solid var(--ln2);padding:16px 10px;font-size:13px;vertical-align:middle;}
.jm-c{text-align:center;} .jm-r{text-align:right;}
.jm-mini{display:flex;gap:14px;align-items:center;}
.jm-mth{width:54px;flex-shrink:0;}
.jm-mth svg{filter:drop-shadow(2px 3px 5px rgba(0,0,0,.14));}
.jm-mnm{font-size:13px;color:#333;margin-bottom:3px;}
.jm-msb{font-size:11px;color:var(--tx3);}
.jm-x{background:none;border:1px solid #DDD;color:var(--tx3);font-size:12px;padding:4px 9px;}
.jm-x:hover{border-color:#AAA;color:#666;}
.jm-sum{border-top:1px solid #333;background:#FAFAFA;padding:20px 18px;display:flex;
  align-items:baseline;justify-content:flex-end;gap:14px;}
.jm-sum span{font-size:12px;color:var(--tx2);}
.jm-sum b{font-size:24px;color:var(--pt);}
.jm-mid{display:flex;justify-content:center;gap:6px;margin-top:34px;}
.jm-mid .jm-bt{flex:none;min-width:180px;}
.jm-blank{border:1px solid var(--ln);padding:76px 20px;text-align:center;color:var(--tx3);
  font-size:13px;margin-top:24px;line-height:2.1;}
.jm-blank button{background:none;border:none;color:var(--pt);font-size:13px;
  text-decoration:underline;text-underline-offset:3px;padding:9px 8px;margin-top:4px;}
.jm-steps{display:flex;justify-content:center;gap:32px;margin:0 0 40px;font-size:12px;color:var(--tx3);}
.jm-steps b{color:var(--pt);font-weight:500;}
.jm-sec{font-size:14px;font-weight:500;color:#222;margin:44px 0 0;padding-bottom:12px;
  border-bottom:1px solid #333;letter-spacing:-.3px;}
.jm-ftb{width:100%;border-collapse:collapse;}
.jm-ftb th{width:130px;border-bottom:1px solid var(--ln2);padding:13px 4px;font-size:12px;
  color:var(--tx3);font-weight:400;text-align:left;}
.jm-ftb td{border-bottom:1px solid var(--ln2);padding:13px 4px;font-size:13px;color:#444;}
.jm-pays{display:flex;flex-wrap:wrap;gap:6px;padding:22px 0 6px;}
.jm-pay{border:1px solid #DDD;background:#fff;padding:11px 18px;font-size:13px;color:#555;
  display:flex;align-items:center;gap:7px;}
.jm-pay[data-on="1"]{border-color:var(--pt);color:var(--pt);font-weight:500;background:#F7F8FD;}
.jm-rd{width:12px;height:12px;border:1px solid #CCC;border-radius:50%;display:flex;
  align-items:center;justify-content:center;}
.jm-pay[data-on="1"] .jm-rd{border-color:var(--pt);}
.jm-pay[data-on="1"] .jm-rd::after{content:'';width:6px;height:6px;border-radius:50%;background:var(--pt);}
.jm-pw-now{display:flex;align-items:center;gap:12px;padding-bottom:18px;margin-bottom:18px;border-bottom:1px solid var(--ln);}
.jm-pw-now b{flex:1;font-size:17px;font-weight:700;}
.jm .jm-pw-now button{min-height:40px;padding:0 6px;border:0;background:none;color:var(--pt);font-size:14px;font-weight:600;text-decoration:underline;text-underline-offset:4px;}
.jm-payic{display:inline-flex;align-items:center;justify-content:center;border-radius:7px;flex:none;}
.jm-agree{border:1px solid var(--ln);background:#FCFCFC;padding:15px 16px;margin-top:24px;
  display:flex;gap:9px;align-items:flex-start;font-size:12px;color:#555;line-height:1.85;
  width:100%;text-align:left;}
.jm-ck{width:18px;height:18px;border:1px solid #BBB;flex-shrink:0;margin-top:2px;background:#fff;
  display:flex;align-items:center;justify-content:center;color:#fff;}
.jm-agree[data-on="1"] .jm-ck{background:var(--pt);border-color:var(--pt);}
.jm-hint{font-size:11px;color:var(--tx3);margin-top:9px;line-height:1.8;}
.jm-done{border:1px solid var(--ln);background:#FCFCFC;padding:46px 20px;text-align:center;}
.jm-done-i{width:44px;height:44px;border:1px solid var(--pt);border-radius:50%;margin:0 auto 18px;
  display:flex;align-items:center;justify-content:center;color:var(--pt);}
.jm-done h3{font-size:17px;font-weight:500;color:#222;margin:0 0 8px;}
.jm-done p{font-size:12px;color:var(--tx2);margin:0;}

/* overlays */
.jm-veil{position:fixed;top:0;right:0;bottom:0;left:0;background:rgba(0,0,0,.5);z-index:60;display:flex;
  align-items:center;justify-content:center;padding:20px;}
@keyframes jm-rot{to{transform:rotate(360deg);}}

/* cafe24 login */
/* ── 기존 쇼핑몰 로그인 페이지 (전체 화면 이동) ── */
.c2{position:fixed;top:0;right:0;bottom:0;left:0;background:#fff;z-index:70;overflow-y:auto;}
.c2-hd{border-bottom:1px solid var(--ln);background:#fff;}
.c2-hd-in{max-width:1200px;margin:0 auto;padding:0 var(--pad);height:64px;
  display:flex;align-items:center;justify-content:space-between;gap:var(--s3);}
.c2-brand{display:flex;align-items:center;gap:9px;}
.c2-brand b{font-size:15px;font-weight:700;letter-spacing:-.5px;color:var(--tx);}
.c2-back{background:none;border:1px solid var(--ln);border-radius:var(--pill);
  padding:9px 16px;font-size:13px;color:var(--tx2);display:flex;align-items:center;gap:6px;
  white-space:nowrap;}
.c2-back:hover{border-color:var(--pt);color:var(--pt);}
.c2-body{max-width:390px;margin:0 auto;padding:var(--s7) var(--pad) var(--s8);}
/* 12/19 아이패드 점검 — 좌우 여백(--pad)이 넓은 폭에서는 글 폭이 286px까지 줄어 글이 잘게 꺾였습니다. 글 폭을 400px로 */
@media (min-width:600px){ .c2-body{max-width:calc(400px + var(--pad) * 2);} }
.c2-from{background:var(--pt-tint);color:var(--pt);border-radius:var(--r2);
  padding:13px 16px;font-size:13px;line-height:1.75;margin-bottom:var(--s5);}
.c2-h{font-size:30px;font-weight:700;letter-spacing:-1.2px;color:var(--tx);margin:0 0 var(--s2);}
.c2-sub{font-size:14px;color:var(--tx2);margin:0 0 var(--s5);}
.c2-lb{display:block;font-size:13px;color:var(--tx2);margin-bottom:7px;font-weight:500;}
.c2-in{width:100%;border:1px solid var(--ln);border-radius:var(--r2);padding:14px 15px;
  font-size:14px;font-family:inherit;margin-bottom:var(--s3);color:var(--tx);}
.c2-in:focus{outline:none;border-color:var(--pt);}
.c2-in::placeholder{color:#B8B8B8;}
.c2-err{font-size:13px;color:var(--rd);margin:-8px 0 var(--s3);}
.c2-keep{display:flex;align-items:center;gap:8px;font-size:13px;color:var(--tx2);
  background:none;border:none;padding:0 0 var(--s4);font-family:inherit;}
.c2-kb{width:16px;height:16px;border:1px solid var(--ln);border-radius:var(--r1);display:flex;
  align-items:center;justify-content:center;color:#fff;}
.c2-keep[data-on="1"] .c2-kb{background:var(--pt);border-color:var(--pt);}
.c2-go{width:100%;background:var(--pt);color:#fff;border:none;border-radius:var(--pill);
  padding:16px;font-size:15px;font-weight:600;font-family:inherit;transition:background .16s;}
.c2-go:hover{background:var(--pt2);}
.c2-go:disabled{background:#C6C6C6;}
.c2-links{display:flex;justify-content:center;align-items:center;gap:var(--s3);margin-top:var(--s4);}
.c2-links button{background:none;border:none;color:var(--tx2);font-size:13px;font-family:inherit;padding:0;}
.c2-links button:hover{color:var(--pt);}
.c2-links i{width:1px;height:11px;background:var(--ln);}
.c2-scope{background:var(--paper);border-radius:var(--r2);padding:15px 17px;margin-top:var(--s5);
  font-size:12px;color:var(--tx2);line-height:1.85;}
.c2-scope b{color:var(--tx);font-weight:600;}
.c2-test{border:1px dashed #C5CAE2;background:#fff;border-radius:var(--r2);padding:14px 16px;
  margin-top:var(--s3);font-size:12px;color:var(--tx2);line-height:1.85;text-align:center;}
.c2-test b{display:block;color:var(--pt);font-size:11px;font-weight:700;margin-bottom:5px;}
.c2-test button{border:1px solid var(--pt);background:#fff;color:var(--pt);font-size:12px;
  padding:7px 16px;border-radius:var(--pill);margin-top:10px;font-family:inherit;display:block;
  margin-left:auto;margin-right:auto;}
.c2-test button:hover{background:var(--pt);color:#fff;}
.c2-cancel{display:block;width:100%;background:none;border:none;color:var(--tx3);font-size:13px;
  font-family:inherit;margin-top:var(--s5);padding:8px;text-decoration:underline;
  text-underline-offset:3px;}
.c2-cancel:hover{color:var(--tx);}

/* download modal */
.jm-md{background:#fff;width:100%;max-width:392px;border-radius:var(--r4);overflow:hidden;}
.jm-md-h{border-bottom:1px solid var(--ln);padding:14px 18px;display:flex;
  align-items:center;justify-content:space-between;}
.jm-md-h b{font-size:13px;font-weight:500;}
.jm-md-h button{background:none;border:none;color:var(--tx3);display:flex;padding:3px;
  border-radius:50%;}
.jm-md-h button:hover{background:var(--paper);color:var(--tx);}
.jm-md-stage{background:var(--card);padding:var(--s4);display:flex;justify-content:center;}
.jm-md-f{list-style:none;margin:0;padding:var(--s3) var(--s4) 0;
  font-size:var(--t-xs);color:var(--tx2);line-height:1.75;}
.jm-md-f li{position:relative;padding-left:13px;margin-bottom:5px;}
.jm-md-f li:last-child{margin-bottom:0;}
.jm-md-f li::before{content:'';position:absolute;left:1px;top:8px;
  width:4px;height:4px;border-radius:50%;background:var(--tx3);}
.jm-md-f b{color:var(--ink);font-weight:600;}
.jm-md-acts{display:flex;gap:10px;padding:var(--s3) var(--s4) 0;flex-wrap:wrap;}
/* 12/20 — 버튼 줄이 창의 마지막이면 아래 여백이 0이라 버튼이 창 바닥에 붙었습니다(가사 창 — 인광님). 마지막일 때 아래 여백을 줌 */
.jm-md > .jm-md-acts:last-child{padding-bottom:var(--s4);}
.jm-ly .jm-md-acts{align-items:center;}
.jm-ly .jm-md-acts .jm-bt-main{flex:0 1 auto;min-width:160px;}
/* 묶음 표지 — 인쇄할 때만 나오는 장입니다 */
.jm-mcov{padding:52px 46px;font-family:'Pretendard Variable',Pretendard,sans-serif;}
.jm-mcov-k{display:block;font-size:10px;letter-spacing:2px;color:var(--tx3);margin-bottom:26px;}
.jm-mcov h1{font-size:26px;font-weight:700;letter-spacing:-1px;color:var(--ink);margin:0 0 6px;}
.jm-mcov-sub{font-size:12px;color:var(--tx2);margin:0 0 28px;}
.jm-mcov-l{list-style:none;margin:0 0 28px;padding:0;border-top:1px solid var(--ink);}
.jm-mcov-l li{display:grid;grid-template-columns:30px 1fr auto;gap:4px 12px;
  padding:13px 0;border-bottom:1px solid var(--rule);align-items:baseline;}
.jm-mcov-l i{font-style:normal;font-size:11px;color:var(--tx3);font-variant-numeric:tabular-nums;}
.jm-mcov-l b{font-size:15px;font-weight:600;color:var(--ink);}
.jm-mcov-l em{grid-column:2;font-style:normal;font-size:11.5px;color:var(--tx3);}
.jm-mcov-l span{grid-column:3;grid-row:1 / span 2;align-self:center;
  font-size:11.5px;color:var(--tx2);text-align:right;white-space:nowrap;}
.jm-mcov-f{font-size:11.5px;color:var(--tx2);line-height:1.9;margin:0;
  padding-top:16px;border-top:1px solid var(--rule);}
.jm-md-list{list-style:none;margin:0 0 14px;padding:0;border:1px solid var(--ln);
  border-radius:var(--r2);overflow:hidden;}
.jm-md-list li{display:flex;align-items:baseline;gap:10px;padding:10px 14px;
  border-bottom:1px solid var(--ln2);font-size:var(--t-sm);}
.jm-md-list li:last-child{border-bottom:0;}
.jm-md-list i{flex:none;font-style:normal;font-size:var(--t-xs);color:var(--tx3);
  font-variant-numeric:tabular-nums;}
.jm-md-list b{font-weight:600;color:var(--ink);}
.jm-md-list em{font-style:normal;margin-left:auto;font-size:var(--t-xs);color:var(--tx3);}
.jm-mergebar{display:flex;align-items:center;gap:18px;flex-wrap:wrap;margin-top:18px;
  border:1px solid var(--ln);border-radius:var(--r3);padding:16px 18px;background:#fff;}
.jm-mergebar[data-on="1"]{border-color:var(--pt);background:var(--tint);}
.jm-mergebar>div{min-width:0;flex:1;}
.jm-mergebar b{display:block;font-size:var(--t-body);font-weight:600;color:var(--ink);
  letter-spacing:-.3px;margin-bottom:4px;}
.jm-mergebar span{font-size:var(--t-sm);color:var(--tx2);line-height:1.8;}
.jm-mergebar .jm-bt{flex:none;}
.jm-otb tr[data-pick="1"]{background:var(--tint);}
/* 악보함 — 주문번호 아래 구입일, 다운로드 아래 받은 횟수 */
.jm-lb-no{font-size:12px;color:var(--tx3);font-variant-numeric:tabular-nums;}   /* 12/19 — 전: 11px #999(대비 2.8:1) */
.jm-lb-at{font-size:11px;color:var(--tx3);margin-top:3px;}
.jm-lb-seq{font-size:11px;color:var(--tx3);margin-top:6px;white-space:nowrap;}
@media(max-width:720px){.jm-mergebar .jm-bt{width:100%;}}
/* 묶어 받기 — 목록 장을 넣을지 고르는 칸 */
.jm-md-opt{display:flex;gap:10px;align-items:flex-start;margin:0 var(--s4) var(--s3);
  padding:13px 15px;border:1px solid var(--ln);border-radius:var(--r2);cursor:pointer;}
.jm-md-opt:hover{border-color:var(--tx3);}
.jm-md-opt input{width:16px;height:16px;margin-top:1px;flex-shrink:0;accent-color:var(--pt);}
.jm-md-opt b{display:block;font-size:13px;font-weight:600;color:var(--ink);margin-bottom:3px;}
.jm-md-opt em{display:block;font-style:normal;font-size:11.5px;color:var(--tx3);line-height:1.75;}
.jm-md-pw{background:var(--paper);border-radius:var(--r2);padding:14px 16px;margin:var(--s3) var(--s4) 0;}
.jm-md-pw-h{display:flex;align-items:center;gap:7px;font-size:var(--t-sm);font-weight:600;color:var(--ink);}
.jm-md-pw-h svg{color:var(--tx3);}
.jm-md-pw-row{display:flex;align-items:center;gap:10px;margin-top:10px;}
.jm-md-pw-k{font-size:12.5px;color:var(--tx2);}
.jm-md-pw .jm-md-pw-row code{font-size:17px;font-weight:700;padding:4px 10px;letter-spacing:2px;color:var(--ink);}
.jm-md-pw-n{margin:8px 0 0;font-size:12px;color:var(--tx3);line-height:1.65;}
.jm-md-pw .jm-md-inapp{margin-top:10px;}
@media (min-width:600px){ .jm-md{max-width:460px;} }
.jm-md-pw>svg{flex:none;margin-top:2px;color:var(--tx3);}
.jm-md-copy{margin-left:auto;flex:none;display:inline-flex;align-items:center;gap:5px;height:32px;padding:0 11px;border:1px solid var(--ln);border-radius:var(--r1);background:#fff;font:inherit;font-size:12.5px;font-weight:600;color:var(--pt);cursor:pointer;white-space:nowrap;}
.jm-md-copy:hover{border-color:var(--pt);}
.jm-md-inapp{display:flex;gap:6px;align-items:flex-start;margin:10px var(--s4) 0;padding:10px 12px;border-radius:var(--r2);background:var(--danger-tint);color:var(--danger);font-size:12.5px;line-height:1.6;}
.jm-md-inapp svg{flex:none;margin-top:3px;}
.jm-md-pw>div>b{display:block;font-size:var(--t-sm);font-weight:600;color:var(--ink);margin-bottom:3px;}
.jm-md-pw span b{display:inline;font-weight:600;color:var(--tx);}
.jm-md-pw span{font-size:var(--t-xs);color:var(--tx2);line-height:1.8;}
.jm-md-pw code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;
  background:#fff;border:1px solid var(--ln);border-radius:4px;padding:1px 6px;letter-spacing:.5px;}
.jm-md-demo{padding:12px var(--s4) var(--s4);margin:0;font-size:11.5px;color:var(--tx3);line-height:1.8;}

/* 공유 */
.jm-dt-hrow{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;}
.jm-dt-hrow .jm-dt-h{flex:1;min-width:0;}
.jm-share{position:relative;flex-shrink:0;margin-top:6px;}
.jm-share-b{display:inline-flex;align-items:center;gap:6px;height:36px;padding:0 14px;
  border:1px solid var(--ln);border-radius:var(--pill);background:#fff;font-size:13px;font-weight:600;
  color:var(--tx2);cursor:pointer;}
.jm-share-b:hover,.jm-share-b[aria-expanded="true"]{border-color:var(--pt);color:var(--pt);}
.jm-share-pop{position:absolute;right:0;top:calc(100% + 8px);z-index:40;width:340px;
  background:#fff;border:1px solid var(--ln);border-radius:var(--r3);padding:16px;
  box-shadow:0 12px 36px rgba(18,24,40,.16);}
.jm-share-h{display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;}
.jm-share-h b{font-size:14px;font-weight:700;color:var(--ink);}
.jm-share-h button{border:none;background:none;color:var(--tx3);padding:2px;cursor:pointer;display:flex;}
.jm-og{border:1px solid var(--ln2);border-radius:10px;overflow:hidden;background:#fff;}
.jm-og-img{position:relative;height:150px;overflow:hidden;background:#F4F2EC;
  display:flex;justify-content:center;align-items:flex-start;padding-top:10px;}
.jm-og-img .jm-scorepage{width:72%;max-width:none;box-shadow:0 2px 10px rgba(0,0,0,.12);}
.jm-og-img i{position:absolute;right:8px;bottom:8px;font-style:normal;font-size:10.5px;font-weight:700;
  color:#fff;background:rgba(0,0,0,.55);padding:2px 7px;border-radius:4px;}
.jm-og-tx{padding:10px 12px 11px;background:#fff;}
.jm-og-tx b{display:block;font-size:13.5px;font-weight:700;color:#111;}
.jm-og-tx span{display:block;font-size:12px;color:#555;margin-top:2px;line-height:1.5;}
.jm-og-tx em{display:block;font-style:normal;font-size:12px;color:var(--tx3);margin-top:4px;}
.jm-share-cap{font-size:11.5px;color:var(--tx3);margin:7px 0 12px;}
.jm-share-a{display:flex;gap:6px;}
.jm-share-a .jm-bt{flex:1;min-height:42px;}
.jm-share-n{font-size:11.5px;color:var(--tx3);line-height:1.7;margin:10px 0 0;}
/* 12/19 아이패드 점검 — 설명이 아래로 내려가는 폭(1100px 이하)에서는 공유 창이 화면 밖 · 아래 구매 막대 밑으로 숨었습니다.
   그 폭부터는 화면 아래 가운데, 구매 막대 위에 띄웁니다 */
@media (max-width:1100px) and (min-width:521px){
  .jm-share-pop{position:fixed;left:50%;right:auto;top:auto;bottom:calc(92px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);width:380px;z-index:65;box-shadow:0 18px 50px rgba(18,41,45,.22);}
}
@media (max-width:520px){
  .jm-share-pop{position:fixed;left:12px;right:12px;top:auto;bottom:12px;width:auto;z-index:65;}   /* 12/19 — 75 → 65: 구매 막대(60) 위, 로그인 화면(70) 아래 */   /* 하단 구매 바(60) 위로 (12/19 UX 검토 — 전: 40이라 바에 가려 눌리지 않음) */
}

/* 파트연습실 */
.jm-rng{margin:var(--s3) 0 0;padding:12px 14px;border:1px solid var(--ln2);border-radius:var(--r2);}
.jm-rng-h{display:flex;align-items:baseline;justify-content:space-between;gap:10px;margin-bottom:6px;}
.jm-rng-h b{font-size:12.5px;font-weight:700;color:var(--ink);}
.jm-rng-h span{font-size:11.5px;color:var(--tx3);display:inline-flex;align-items:center;gap:5px;}
.jm-rng-c{display:inline-block;width:1px;height:10px;background:#9AA4AE;margin-left:2px;}
.jm-rng-key{margin-left:8px;display:inline-block;width:14px;height:6px;border-radius:3px;background:var(--danger);}
.jm-rng-r{display:grid;grid-template-columns:64px 1fr 92px;align-items:center;gap:10px;padding:3px 0;}
.jm-rng-p{font-size:12.5px;color:var(--tx2);}
.jm-rng-bar{position:relative;height:8px;border-radius:4px;background:#EEF1F4;}
.jm-rng-bar i{position:absolute;top:0;bottom:0;border-radius:4px;background:var(--pt);opacity:.85;}
.jm-rng-bar i[data-high="1"]{background:linear-gradient(90deg,var(--pt) 70%,var(--danger));}
.jm-rng-bar u{position:absolute;top:-3px;bottom:-3px;width:1px;background:#9AA4AE;}
.jm-rng-v{font-size:12.5px;color:var(--tx2);font-variant-numeric:tabular-nums;text-align:right;white-space:nowrap;}
.jm-rng-v b{color:var(--ink);font-weight:700;}
.jm-rng-v b[data-high="1"]{color:var(--danger);}
.jm-bib{display:flex;align-items:center;flex-wrap:wrap;gap:6px 14px;margin:var(--s3) 0 0;
  padding:11px 14px;background:#F2F5FC;border:1px solid #DCE3F5;border-radius:var(--r2);font-size:14px;}
.jm-bib-k{display:inline-flex;align-items:center;gap:6px;flex-shrink:0;color:var(--pt);
  font-size:12.5px;font-weight:700;}
.jm-bib-v{display:flex;flex-wrap:wrap;gap:4px 16px;}
.jm-bib-v b{color:var(--ink);font-weight:700;}
.jm-bib-v em{font-style:normal;color:var(--tx3);font-size:12.5px;margin-left:6px;}
.jm-prac{display:flex;align-items:center;gap:12px;margin-top:var(--s3);padding:14px 16px;
  border:1px solid var(--ln);border-radius:var(--r2);background:#fff;text-decoration:none;
  transition:border-color .16s,background .16s;}
.jm-prac:hover{border-color:var(--pt);background:var(--tint);}
.jm-prac-i{width:36px;height:36px;border-radius:50%;background:var(--lime);color:var(--ink);
  display:flex;align-items:center;justify-content:center;flex-shrink:0;}
.jm-prac-t{flex:1;min-width:0;}
.jm-prac-t b{display:block;font-size:14px;font-weight:700;color:var(--ink);letter-spacing:-.2px;}
.jm-prac-t em{display:block;font-style:normal;font-size:12px;color:var(--tx3);margin-top:2px;line-height:1.6;}
.jm-prac-a{font-size:16px;color:var(--tx3);flex-shrink:0;}
.jm-lb-prac{display:inline-flex;align-items:center;gap:4px;margin-top:6px;font-size:11.5px;
  color:var(--pt);text-decoration:none;font-weight:600;white-space:nowrap;}
.jm-lb-prac:hover{text-decoration:underline;text-underline-offset:2px;}

/* 관심 악보 — 고른 곡 합계 */
.jm-wish-sum{display:flex;flex-wrap:wrap;gap:6px 28px;align-items:baseline;margin:0 0 var(--s3);
  padding:13px 18px;background:var(--tint);border-radius:var(--r2);}
.jm-wish-sum span{display:flex;align-items:baseline;gap:8px;}
.jm-wish-sum em{font-style:normal;font-size:12px;color:var(--tx3);}
.jm-wish-sum b{font-size:15px;font-weight:700;color:var(--ink);font-variant-numeric:tabular-nums;}
.jm-wish-sum small{font-size:11px;color:var(--tx3);}

/* ── 따라붙는 구매 띠 ── 휴대폰 상세에서만.
   곡 설명이 길어 구매 영역이 화면 밖으로 나가면 아래에 붙습니다.
   PC에서는 구매 영역이 오른쪽에 계속 보이므로 띄우지 않습니다. */
/* 아래 고정 구매 막대 — 구매 상자가 화면에서 벗어나면 모든 폭에서 띄웁니다 (예전엔 900px 이하만, 2026.11) */
.jm-buybar{display:block;position:fixed;left:0;right:0;bottom:0;z-index:60;
    background:rgba(255,255,255,.97);backdrop-filter:blur(8px);
    border-top:1px solid var(--ln);box-shadow:0 -4px 18px rgba(18,24,40,.08);
    padding:16px var(--pad);padding-bottom:calc(16px + env(safe-area-inset-bottom));-webkit-backdrop-filter:blur(8px);
    transform:translateY(102%);transition:transform .22s cubic-bezier(.2,.8,.2,1);}
  .jm-buybar[data-on="1"]{transform:translateY(0);}
  /* 12/24 저녁 — 높이를 키움(인광님: 「하이트가 좀 낮은 거 같은데」). PC 88 · 휴대폰 78, 버튼 54, 부수 버튼 폭 44. PC는 왼쪽에 곡명, 휴대폰은 금액을 구매 버튼 안에.
     전(기록): 띠 63 · 버튼 42 · 부수 버튼 폭 28, 태블릿에서는 장바구니 버튼만 길게 늘어났고 380px 이하에서는 금액이 없었음 */
  .jm-buybar-in{display:flex;align-items:center;gap:10px;max-width:1072px;margin:0 auto;}
  .jm-buybar-n{flex:1;min-width:0;} .jm-buybar-n b{display:block;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-size:19px;font-weight:800;letter-spacing:-.045em;line-height:1.35;color:var(--ink);} .jm-buybar-n span{display:block;font-size:14px;color:var(--tx2);}
  .jm-buybar-q{display:flex;align-items:center;height:54px;border:1px solid #C9CFDC;border-radius:99px;background:#fff;flex-shrink:0;}
  .jm-buybar-q button{width:46px;height:52px;border:none;background:none;font-size:20px;color:var(--tx);}
  .jm-buybar-q button:disabled{color:#CFCFD6;}
  .jm-buybar-q b{min-width:46px;text-align:center;font-size:17px;font-weight:700;color:var(--ink);font-variant-numeric:tabular-nums;}
  .jm-buybar-t{min-width:104px;padding:0 8px;text-align:right;font-size:24px;font-weight:800;letter-spacing:-.04em;color:var(--ink);white-space:nowrap;font-variant-numeric:tabular-nums;}
  .jm .jm-buybar .jm-buybar-go{flex:0 0 200px;min-height:54px;margin:0;padding:0 14px;white-space:nowrap;font-size:17px;} .jm-buybar-go i{display:none;}
  .jm .jm-buybar .jm-bt{font-weight:700;}
  .jm .jm-buybar .jm-buybar-cart{flex:0 0 54px;width:54px;min-height:54px;margin:0;padding:0;} .jm-buybar-cart span{display:none;}
  @media (min-width:901px){ .jm .jm-buybar .jm-buybar-cart{flex:0 0 auto;width:auto;padding:0 24px;font-size:16px;} .jm-buybar-cart span{display:inline;} }
  @media (max-width:900px){ .jm-buybar{padding-top:12px;padding-bottom:calc(12px + env(safe-area-inset-bottom));} .jm-buybar-n{display:none;} .jm-buybar-t{margin-left:auto;} }
  @media (max-width:620px){ .jm-buybar-in{gap:8px;} .jm-buybar-q button{width:42px;} .jm-buybar-q b{min-width:38px;font-size:16px;} .jm-buybar-t{display:none;} .jm .jm-buybar .jm-buybar-go{flex:1 1 0;min-width:0;flex-direction:column;gap:0;line-height:1.25;font-size:16px;} .jm-buybar-go i{display:block;font-style:normal;font-size:14px;font-weight:600;font-variant-numeric:tabular-nums;} }
  /* 띠가 떠 있을 때 — 알림은 띠 위로, 바닥글 끝은 띠에 가리지 않게 */
  body:has(.jm-buybar[data-on="1"]) .jm-toast{bottom:calc(104px + env(safe-area-inset-bottom));} body:has(.jm-buybar) .jm{padding-bottom:88px;}
  body:has(.jm-veil) .jm-buybar{transform:translateY(102%);}

/* ── 인쇄 ──
   화면에서는 숨기고 인쇄할 때만 꺼냅니다. 한 면씩 끊어 A4로 나갑니다.
   이 인쇄 CSS는 "어떻게 보이는지"를 위한 것이고, 실제 보호는
   다운로드하는 시점에 서버가 PDF 안에 워터마크를 구워 넣는 것으로 합니다. */
.jm-print{display:none;}
@media print{
  /* position:fixed/absolute 안에서는 면 나눔이 생기지 않습니다.
     인쇄할 때는 덮개를 평범한 흐름으로 되돌려야 한 면씩 끊깁니다. */
  .jm > *{display:none !important;}
  .jm > .jm-veil{display:block !important;position:static !important;top:auto !important;right:auto !important;bottom:auto !important;left:auto !important;
    background:none !important;padding:0 !important;overflow:visible !important;}
  .jm-veil > .jm-md{display:none !important;}
  .jm-print{display:block !important;width:100% !important;}
  .jm-print-pg{break-after:page;page-break-after:always;width:100%;}
  .jm-print-pg:last-child{break-after:auto;page-break-after:auto;}
  /* 화면용 .jm-scorepage의 max-width:330px와 그림자를 종이에서는 풉니다 */
  .jm-print-pg .jm-scorepage{display:block;width:100% !important;max-width:none !important;
    height:auto;box-shadow:none !important;border-radius:0 !important;}
  @page{size:A4 portrait;margin:8mm;}
}


/* ── 1. 메인 배너 캐러셀 ── */
.jm-hero{position:relative;overflow:hidden;transition:background .5s ease;}
.jm-hero[data-tone="blue"]{background:linear-gradient(150deg,#2A47B8,#141F5E);}
.jm-hero[data-tone="wine"]{background:linear-gradient(150deg,#9E2547,#5E1428);}
.jm-hero[data-tone="teal"]{background:linear-gradient(150deg,#26616A,#12333A);}
/* 고난주간 — 버건디 / 부활주일 — 하늘색 · 흰색(밝은 면이라 글자 · 조작부를 짙게) */
.jm-hero[data-tone="lent"]{background:linear-gradient(150deg,#A82B4C,#4E0F22);}
/* 대림절 — 보라 / 성탄절 — 빨강 / 연중 — 초록 / 추수감사 — 황금 (2026.11.17 대표님 확인) */
.jm-hero[data-tone="advent"]{background:linear-gradient(150deg,#6A44A8,#28164A);}
.jm-hero[data-tone="xmas"]{background:linear-gradient(150deg,#D02B3C,#7A0F1C);}
.jm-hero[data-tone="green"]{background:linear-gradient(150deg,#2F7A55,#123A28);}
.jm-hero[data-tone="gold"]{background:linear-gradient(150deg,#B9832F,#5A370B);}
.jm-hero[data-tone="sky"]{background:linear-gradient(160deg,#A9D3FF 0%,#DCEEFF 55%,#FFFFFF 100%);}
.jm-hero[data-tone="sky"] .jm-hero-k{color:var(--easter);}
.jm-hero[data-tone="sky"] .jm-hero-tx h1{color:var(--ink);}
.jm-hero[data-tone="sky"] .jm-hero-tx p{color:#33465A;}
.jm-hero[data-tone="sky"] .jm-hero-cta{background:var(--easter);color:#fff;}
.jm-hero[data-tone="sky"] .jm-hero-cta:hover{background:var(--easter2);}
.jm-hero[data-tone="sky"] .jm-hero-idx button{color:rgba(11,16,48,.55);}
.jm-hero[data-tone="sky"] .jm-hero-idx button[data-on="1"]{color:var(--easter);}
.jm-hero[data-tone="sky"] .jm-hero-idx i{background:rgba(11,16,48,.15);}
.jm-hero[data-tone="sky"] .jm-hero-idx i em{background:var(--easter);}
.jm-hero[data-tone="sky"] .jm-arw{border-color:rgba(11,16,48,.25);color:var(--ink);}
.jm-hero[data-tone="sky"] .jm-arw:hover{background:var(--ink);color:#fff;}
.jm-hero[data-tone="sky"] .jm-ha-glow{background:radial-gradient(closest-side,rgba(255,255,255,.9),rgba(255,255,255,0));}
.jm-hero[data-tone="sky"] .jm-ha-chip svg{color:var(--easter);}
.jm-hero-full{display:block;width:100%;height:530px;border:0;padding:0;background:none;cursor:pointer;}
.jm-hero-full picture,.jm-hero-full img{display:block;width:100%;height:100%;}
.jm-hero-full img{object-fit:cover;object-position:center;}
@media (max-width:900px){.jm-hero-full{height:auto;}.jm-hero-full img{height:auto;max-height:620px;}}
/* 12/20 — 아이패드(761~1100px)에서는 그림 배너도 400px로 (세로 화면 반을 넘지 않게) */
@media (min-width:761px) and (max-width:1100px){.jm-hero-full{height:400px;}.jm-hero-full img{height:100%;max-height:none;}}
.jm-hero-in{max-width:1200px;margin:0 auto;padding:var(--s7) var(--pad) var(--s8);
  display:grid;grid-template-columns:1.06fr .94fr;gap:var(--s6);align-items:center;
  min-height:340px;
  animation:jm-slidein .5s cubic-bezier(.2,.7,.2,1) both;}
.jm-hero-tx{min-height:250px;display:flex;flex-direction:column;justify-content:center;}
@keyframes jm-slidein{from{opacity:0;transform:translateY(14px);}to{opacity:1;transform:none;}}

.jm-hero-k{display:inline-block;font-family:var(--mono);font-size:11px;letter-spacing:1.6px;
  color:var(--lime);margin-bottom:var(--s4);}
.jm-hero-tx h1{font-size:clamp(32px,4.4vw,54px);font-weight:750;letter-spacing:-2.6px;
  color:#fff;margin:0 0 var(--s3);line-height:1.14;}
.jm-hero-tx p{font-size:17px;color:rgba(255,255,255,.72);margin:0 0 var(--s5);line-height:1.8;
  max-width:440px;}
/* 부모(.jm-hero-tx)가 세로 flex라 그냥 두면 글자 폭이 아니라 칸 폭(541px)으로
   늘어납니다. align-self로 글자만큼만 차지하게 합니다.
   휴대폰에서는 아래 640px 규칙에서 일부러 꽉 채웁니다 — 엄지로 누르기 쉽게. */
.jm-hero-cta{background:var(--lime);color:var(--ink);border:none;border-radius:var(--pill);
  padding:16px 36px;font-size:15px;font-weight:700;display:inline-flex;align-items:center;
  justify-content:center;min-width:240px;
  gap:10px;transition:background .16s,transform .16s;align-self:flex-start;white-space:nowrap;}
.jm-hero-cta:hover{background:#D6F76B;transform:translateY(-1px);}
.jm-hero-cta i{font-style:normal;transition:transform .22s;display:inline-block;}
.jm-hero-cta:hover i{transform:translateX(4px);}

/* 슬라이드마다 그림 높이가 달라 화면이 밀리지 않도록 고정합니다 */
.jm-hero-art{display:flex;align-items:center;justify-content:center;
  height:340px;flex-shrink:0;}
.jm-hero-art-svg{width:100%;max-width:460px;height:100%;display:block;}
.jm-hero-img{width:100%;max-width:460px;height:100%;object-fit:cover;
  border-radius:var(--r3);display:block;box-shadow:0 18px 44px rgba(0,0,0,.3);}
.jm-hero-covers{position:relative;display:flex;align-items:center;justify-content:center;
  width:100%;}
.jm-hero-covers .a{position:relative;z-index:2;
  filter:drop-shadow(0 20px 46px rgba(0,0,0,.42));}
.jm-hero-covers .b{position:absolute;left:16%;top:8%;transform:rotate(-7deg);opacity:.85;
  filter:drop-shadow(0 14px 34px rgba(0,0,0,.34));}

/* 컨트롤 */
.jm-hero-ctl{position:absolute;left:0;right:0;bottom:0;z-index:4;max-width:1200px;
  margin:0 auto;padding:0 var(--pad) var(--s5);display:flex;align-items:center;
  justify-content:space-between;gap:var(--s4);pointer-events:none;}
.jm-hero-ctl>*{pointer-events:auto;}
.jm-hero-idx{display:flex;align-items:center;gap:var(--s3);}
.jm-hero-idx button{background:none;border:none;padding:9px 5px;font-family:var(--mono);
  font-size:11px;color:rgba(255,255,255,.62);transition:color .2s;}
.jm-hero-idx button[data-on="1"]{color:var(--lime);font-weight:700;}
.jm-hero-idx button:hover{color:#fff;}
.jm-hero-idx i{width:86px;height:3px;background:rgba(255,255,255,.2);display:block;
  overflow:hidden;border-radius:var(--pill);}
.jm-hero-idx i em{display:block;height:100%;width:100%;background:var(--lime);
  transform-origin:left;transform:scaleX(0);border-radius:var(--pill);}
.jm-hero-idx i em[data-play="1"]{animation:jm-prog 6.5s linear forwards;}
@keyframes jm-prog{from{transform:scaleX(0);}to{transform:scaleX(1);}}
.jm-hero-arws{display:flex;gap:6px;}
.jm-arw{width:40px;height:40px;border:1px solid rgba(255,255,255,.32);background:none;
  color:#fff;font-size:15px;line-height:1;display:flex;align-items:center;
  justify-content:center;border-radius:50%;transition:background .16s,color .16s;}
.jm-arw:hover{background:#fff;color:var(--ink);}

/* 절기 선택 바 */
.jm-quick{background:var(--paper);border-bottom:1px solid var(--ln);}
/* 바로 찾기 — 이정표. 콘텐츠처럼 보이지 않게 얇은 한 줄 */
.jm-quick-in{display:flex;align-items:center;gap:10px;padding-top:14px;padding-bottom:14px;flex-wrap:wrap;}
.jm-quick-q{font-size:13px;font-weight:700;color:var(--tx);margin-right:6px;white-space:nowrap;}
.jm-quick-g{display:flex;gap:6px;flex-wrap:wrap;}
.jm-quick-g button{display:inline-flex;align-items:center;gap:6px;background:#fff;border:1px solid var(--ln);
  border-radius:var(--pill);padding:8px 14px;font-size:13px;font-weight:600;color:var(--tx);white-space:nowrap;
  transition:border-color .16s,color .16s;}
.jm-quick-g button:hover{border-color:var(--pt);color:var(--pt);}
.jm-quick-g button svg{flex-shrink:0;}
.jm-quick-g button em{font-style:normal;font-family:var(--mono);font-size:11px;color:var(--tx3);font-weight:500;}
.jm-quick-g button[data-k="cond"]{font-weight:500;color:var(--tx2);}
/* '조건 더 보기' — 칩이 아니라 더 들어가는 길이라 테두리를 점선으로 구분합니다 */
.jm-quick-g button[data-k="more"]{border-style:dashed;font-weight:500;color:var(--tx3);background:none;}
.jm-quick-g button[data-k="more"] span{font-family:var(--mono);font-size:13px;}
.jm-quick-g button[data-k="more"]:hover{border-style:solid;border-color:var(--pt);color:var(--pt);}
.jm-quick-div{width:1px;height:20px;background:var(--ln);margin:0 4px;}
/* 두 줄 — 예배로 / 조건으로. 한 줄에 열 개를 몰면 이정표가 아니라 벽이 됩니다 */
.jm-quick-rows{display:flex;flex-direction:column;gap:7px;min-width:0;flex:1;}
.jm-quick-r{display:flex;align-items:center;gap:10px;min-width:0;}
.jm-quick-l{font-size:11.5px;color:var(--tx3);white-space:nowrap;width:46px;flex-shrink:0;}

/* ── 이번 절기 준비 ── 띠(D-day) + 아래 두 칸(중앙아트 추천 · 지난 절기 많이 부른 곡) */
.jm-season{margin-top:var(--s6);}
.jm-season .jm-up{margin-top:0;}
.jm-season .jm-up:not(:last-child){border-radius:var(--r3) var(--r3) 0 0;}
.jm-now{display:grid;grid-template-columns:1fr 1fr;border:1px solid var(--ln);border-top:0;
  border-radius:0 0 var(--r3) var(--r3);background:#fff;}
.jm-now[data-cols="1"]{grid-template-columns:1fr;}
@media (min-width:901px){
  .jm-now[data-cols="1"] .jm-now-col{display:grid;grid-template-columns:300px minmax(0,1fr);column-gap:48px;
    grid-template-areas:"h list" "lead list" "more list";align-content:start;}
  .jm-now[data-cols="1"] .jm-now-h{grid-area:h;flex-direction:column;align-items:flex-start;gap:4px;}
  .jm-now[data-cols="1"] .jm-now-lead{grid-area:lead;}
  .jm-now[data-cols="1"] .jm-now-list{grid-area:list;margin:0;}
  .jm-now[data-cols="1"] .jm-now-more{grid-area:more;align-self:start;justify-self:start;}
}
.jm-now-ls{margin-left:auto;padding:7px 13px !important;font-size:12px !important;}
.jm-now-col{padding:var(--s4) var(--s5) var(--s5);min-width:0;}
.jm-now-col + .jm-now-col{border-left:1px solid var(--ln2);}
.jm-now-h{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;margin-bottom:4px;}
.jm-now-h b{font-size:17px;font-weight:700;color:var(--tx);letter-spacing:-.4px;}
.jm-now-h span{font-size:12px;color:var(--tx3);}
.jm-now-lead{font-size:13px;color:var(--tx2);line-height:1.7;margin:0 0 10px;}
.jm-now-list{list-style:none;margin:0;padding:0;}
.jm-now-list li{display:grid;grid-template-columns:18px 36px 1fr auto;align-items:center;gap:12px;
  padding:9px 0;border-top:1px solid var(--ln2);}
.jm-now-n{font-family:var(--mono);font-size:12px;color:var(--tx3);text-align:center;}
.jm-now-cv{background:none;border:none;padding:0;display:block;border-radius:var(--r1);overflow:hidden;
  box-shadow:0 1px 4px rgba(0,0,0,.14);}
.jm-now-tx{background:none;border:none;padding:0;text-align:left;min-width:0;}
.jm-now-tx b{display:block;font-size:14px;font-weight:600;color:var(--tx);white-space:nowrap;
  overflow:hidden;text-overflow:ellipsis;}
.jm-now-tx:hover b{color:var(--pt);}
.jm-now-tx em{display:block;font-style:normal;font-size:12px;color:var(--tx3);margin-top:1px;}
.jm-now-r{font-family:var(--mono);font-size:12px;color:var(--tx2);white-space:nowrap;}
.jm-now-more{background:none;border:none;padding:10px 0 0;text-align:left;font-size:13px;font-weight:600;color:var(--pt);}
.jm-now-more i{font-style:normal;display:inline-block;transition:transform .2s;}
.jm-now-more:hover i{transform:translateX(3px);}

.jm-bk-bt{background:var(--pt);color:#fff;border:none;border-radius:var(--pill);
  padding:14px 28px;font-size:14px;font-weight:600;transition:background .16s;}
.jm-bk-bt:hover{background:var(--pt2);}
.jm-bk-link{background:#fff;border:1px solid var(--ln);border-radius:var(--pill);
  padding:14px 24px;font-size:14px;font-weight:600;color:var(--tx);display:flex;
  align-items:center;gap:8px;text-decoration:none;}
.jm-bk-link:hover{border-color:var(--pt);color:var(--pt);}
.jm-bk-link span{transition:transform .22s;display:inline-block;}
.jm-bk-link:hover span{transform:translateX(4px);}



/* ── 다가오는 절기 (D-day) ──
   메인 배너는 색이 꽉 찬 넓은 면이므로, 여기는 밝은 카드로 형식을 달리합니다.
   배너가 어떤 색으로 바뀌어도 겹쳐 보이지 않습니다. ── */
.jm-up{position:relative;overflow:hidden;border-radius:var(--r3);margin-top:var(--s6);
  padding:var(--s5);background:#fff;border:1px solid var(--ln);box-shadow:var(--sh1);}
.jm-up-bg{position:absolute;right:0;top:0;bottom:0;width:46%;height:100%;
  pointer-events:none;}
.jm-up-in{position:relative;z-index:2;display:flex;align-items:flex-end;
  justify-content:space-between;gap:var(--s5);flex-wrap:wrap;}
.jm-up-l{display:flex;align-items:flex-end;gap:var(--s4);}
.jm-up-d{font-family:var(--mono);font-size:clamp(38px,5.2vw,66px);font-weight:700;
  letter-spacing:-3px;line-height:.84;flex-shrink:0;}
.jm-up[data-tone="xmas"] .jm-up-d{color:var(--red);}
.jm-up[data-tone="easter"] .jm-up-d{color:var(--easter);}
.jm-up[data-tone="easter"]{background:linear-gradient(180deg,var(--easter-tint) 0%,#fff 70%);border-color:#D6E8F8;}
.jm-up-tag{display:block;font-family:var(--mono);font-size:11px;letter-spacing:1.4px;
  margin-bottom:8px;}
.jm-up[data-tone="xmas"] .jm-up-tag{color:var(--red);}
.jm-up[data-tone="easter"] .jm-up-tag{color:var(--easter);}
.jm-up-l b{display:block;font-size:clamp(18px,2vw,24px);font-weight:700;color:var(--tx);
  letter-spacing:-1px;margin-bottom:6px;line-height:1.2;}
.jm-up-l em{font-style:normal;font-size:14px;color:var(--tx2);line-height:1.75;
  display:block;max-width:430px;}
.jm-up-bt{border:none;border-radius:var(--pill);color:#fff;
  padding:14px 26px;font-size:14px;font-weight:700;white-space:nowrap;display:flex;
  align-items:center;gap:9px;transition:background .16s,transform .16s;flex-shrink:0;}
.jm-up[data-tone="xmas"] .jm-up-bt{background:var(--red);}
.jm-up[data-tone="xmas"] .jm-up-bt:hover{background:var(--red2);}
.jm-up[data-tone="easter"] .jm-up-bt{background:var(--easter);}
.jm-up[data-tone="easter"] .jm-up-bt:hover{background:var(--easter2);}
.jm-up-bt:hover{transform:translateY(-1px);}
.jm-up-bt i{font-style:normal;transition:transform .22s;display:inline-block;}
.jm-up-bt:hover i{transform:translateX(4px);}

/* ── sections ── */
.jm-sect{display:flex;align-items:flex-end;justify-content:space-between;gap:var(--s4);
  margin:var(--s8) 0 var(--s4);}
.jm-sect-l{display:flex;align-items:flex-start;gap:var(--s3);}
.jm-sect-n{font-size:var(--t-xs);color:var(--pt);background:var(--pt-tint);
  padding:5px 12px;border-radius:var(--pill);flex-shrink:0;margin-top:7px;font-weight:600;}
.jm-sect h3{font-size:var(--t-h1);font-weight:700;color:var(--tx);letter-spacing:-1.4px;
  margin:0 0 5px;line-height:1.25;}
.jm-sect p{font-size:var(--t-sm);color:var(--tx2);margin:0;}
.jm-sect-more{background:#fff;border:1px solid var(--ln);font-size:14px;color:var(--tx);
  padding:11px 20px;border-radius:var(--pill);display:flex;align-items:center;gap:7px;
  white-space:nowrap;font-weight:600;transition:border-color .16s,color .16s;}
.jm-sect-more:hover{border-color:var(--pt);color:var(--pt);}
.jm-sect-more span{transition:transform .22s;display:inline-block;}
.jm-sect-more:hover span{transform:translateX(4px);}

/* ── 곡집 ── */
.jm-books{display:grid;grid-template-columns:repeat(4,1fr);gap:var(--s3);}
.jm-book-c{background:var(--card);border:none;border-radius:var(--r3);padding:var(--s5) var(--s3);
  text-align:center;transition:box-shadow .22s,transform .22s;display:block;}
.jm-book-c:hover{box-shadow:var(--sh2);transform:translateY(-3px);}
.jm-book-img{display:block;margin-bottom:var(--s3);}
.jm-book-img svg{margin:0 auto;border-radius:var(--r1);
  filter:drop-shadow(0 10px 24px rgba(0,0,0,.16));transition:transform .4s cubic-bezier(.2,.7,.2,1);}
.jm-book-c:hover .jm-book-img svg{transform:scale(1.04);}
.jm-book-c b{display:block;font-size:15px;font-weight:600;color:var(--tx);letter-spacing:-.4px;
  line-height:1.45;margin-bottom:4px;}
.jm-book-c em{font-style:normal;font-size:12px;color:var(--tx2);}

/* ── 재방문 인사 ── */
.jm-wel{display:flex;align-items:center;justify-content:space-between;gap:var(--s4);
  border:1px solid var(--ln);border-radius:var(--r3);padding:var(--s4) var(--s5);
  margin-top:var(--s6);flex-wrap:wrap;}
.jm-wel b{display:block;font-size:17px;font-weight:600;color:var(--tx);letter-spacing:-.5px;
  margin-bottom:3px;}
.jm-wel em{font-style:normal;font-size:13px;color:var(--tx2);}
.jm-wel button{background:var(--pt);color:#fff;border:none;border-radius:var(--pill);
  padding:12px 22px;font-size:14px;font-weight:600;white-space:nowrap;}
.jm-wel button:hover{background:var(--pt2);}

/* ── footer ── */
.jm-ft{border-top:1px solid var(--ln);margin-top:var(--s7);position:relative;}
.jm-ft-mark{background:#fff;padding:var(--s6) var(--pad) var(--s4);text-align:center;
  border-bottom:1px solid var(--ln2);}
.jm-ft-mark span{display:block;font-size:clamp(26px,4.2vw,44px);font-weight:700;color:var(--tx);
  letter-spacing:-1.6px;line-height:1.1;}
.jm-ft-mark em{display:block;font-style:normal;font-size:var(--t-xs);color:var(--tx3);
  letter-spacing:1px;margin-top:var(--s2);}
.jm-ft-hex{position:absolute;top:-8px;left:50%;transform:translateX(-50%) rotate(45deg);
  width:14px;height:14px;background:var(--pt);border-radius:var(--r1);}
.jm-ft-in{max-width:1200px;margin:0 auto;padding:46px var(--pad) 40px;display:grid;
  grid-template-columns:1.1fr 1.15fr .75fr 1.5fr;}
.jm-ft-col{padding:0 var(--s5);border-right:1px solid var(--ln2);}
.jm-ft-col:first-child{padding-left:0;}
.jm-ft-col:last-child{border-right:0;padding-right:0;position:relative;}
.jm-ft h4{font-size:15px;letter-spacing:.4px;color:var(--tx);font-weight:600;margin:0 0 18px;}
.jm-cs{font-size:clamp(20px,2vw,28px);color:var(--tx);font-weight:700;letter-spacing:-1px;line-height:1.25;white-space:nowrap;}
.jm-cs-l{font-size:14px;color:var(--tx2);margin:14px 0 2px;}
.jm-hr{width:32px;height:3px;background:var(--pt);border-radius:var(--pill);margin:18px 0 14px;}
.jm-ft-sm{font-size:12px;color:var(--tx2);line-height:2;}
.jm-bank{font-size:12px;color:var(--tx2);line-height:1.95;margin-top:8px;}
.jm-ibank{border:1px solid var(--ln);background:#fff;border-radius:var(--pill);padding:11px 16px;
  margin-top:18px;display:flex;align-items:center;justify-content:space-between;gap:14px;
  font-size:12px;color:var(--tx2);width:100%;white-space:nowrap;}
.jm-ibank:hover{border-color:var(--pt);color:var(--pt);}
.jm-gset{margin-bottom:16px;}
.jm-gcap{display:block;font-size:10px;letter-spacing:.6px;color:var(--tx3);margin-bottom:8px;}
.jm-gcap em{font-style:normal;font-size:9px;}
.jm-gicons{display:flex;gap:14px;flex-wrap:wrap;align-items:flex-start;}
.jm-gicons a,.jm-gicons button{background:none;border:0;padding:0;cursor:pointer;display:flex;
  flex-direction:column;align-items:center;gap:6px;text-decoration:none;font:inherit;}
.jm-gicons b{font-size:11px;font-weight:500;color:var(--tx2);white-space:nowrap;}

.jm-ihint{font-size:11px;color:var(--tx3);line-height:1.7;margin:10px 0 0;}
.jm-ilinks button{font:inherit;cursor:pointer;text-align:left;}
.jm-ilinks em{font-style:normal;font-size:9px;color:var(--tx3);vertical-align:1px;}
.jm-cs-a{text-decoration:none;display:block;}
.jm-cs-a:hover{color:var(--pt);}
.jm-gicons a:hover b,.jm-gicons button:hover b{color:var(--pt);}
.jm-gicons a:hover i,.jm-gicons button:hover i{border-color:var(--pt);color:var(--pt);}
.jm-gicons i{width:38px;height:38px;border-radius:50%;background:var(--paper);border:1px solid transparent;transition:border-color .15s,color .15s;display:flex;
  align-items:center;justify-content:center;color:var(--tx2);font-style:normal;}
.jm-ntabs{display:flex;gap:4px;border-bottom:1px solid var(--ln);margin-bottom:14px;}
.jm-ntabs button{background:none;border:none;padding:8px 14px;font-size:12px;color:var(--tx3);
  border-radius:var(--r1) var(--r1) 0 0;}
.jm-ntabs button[data-on="1"]{background:var(--paper);color:var(--tx);font-weight:600;}
.jm-nlist{list-style:none;margin:0;padding:0;}
.jm-nlist li{display:flex;justify-content:space-between;gap:12px;font-size:12px;color:var(--tx2);
  line-height:2.15;}
.jm-nlist li span{color:var(--tx3);font-size:11px;flex-shrink:0;}
.jm-nlist li b{font-weight:400;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.jm-ilinks{display:flex;flex-direction:column;gap:8px;}
.jm-ilinks a{text-decoration:none;color:inherit;}
.jm-ilinks a:hover,.jm-ilinks button:hover{border-color:var(--pt);color:var(--pt);}
.jm-ilinks i,.jm-ilinks a,.jm-ilinks button{font-style:normal;background:#fff;border:1px solid var(--ln);border-radius:var(--r1);
  padding:11px 15px;font-size:13px;color:var(--tx2);}
.jm-ilinks i[data-on="1"],.jm-ilinks a[data-on="1"],.jm-ilinks button[data-on="1"]{color:var(--pt);font-weight:700;border-color:var(--pt);}
.jm-co{font-size:12px;color:var(--tx2);line-height:2.05;}
.jm-co em{font-style:normal;color:var(--pt);}
.jm-rex{margin-top:22px;}
.jm-rex h4{margin-bottom:12px;}
.jm-rbt{display:flex;gap:6px;margin-top:14px;flex-wrap:wrap;}
.jm-rbt i{font-style:normal;font-size:12px;padding:8px 14px;border:1px solid var(--ln);
  border-radius:var(--pill);color:var(--tx2);display:flex;align-items:center;gap:6px;}
.jm-rbt i:first-child{background:var(--pt);color:#fff;border-color:var(--pt);}
.jm-ft-up{position:absolute;right:0;top:0;background:none;border:1px solid var(--ln);
  border-radius:50%;width:44px;height:44px;padding:0;display:flex;align-items:center;justify-content:center;
  color:var(--tx2);}
.jm-ft-up:hover{border-color:var(--pt);color:var(--pt);}
.jm-ft-bot{border-top:1px solid var(--ln2);padding:26px 0 40px;}
.jm-ft-bot-in{max-width:1200px;margin:0 auto;padding:0 var(--pad);display:flex;
  justify-content:space-between;align-items:flex-start;gap:30px;flex-wrap:wrap;}
.jm-pays-lg{display:flex;gap:12px;align-items:center;}
.jm-paypal{border:1px solid var(--ln);border-radius:var(--r1);padding:9px 18px;font-size:15px;
  font-weight:700;font-style:italic;}
.jm-paypal span{color:#253B80;}
.jm-paypal em{color:#179BD7;font-style:italic;}
.jm-paypal{background:#fff;border:1px solid var(--ln);border-radius:var(--r1);
  padding:10px 16px;font-size:13px;font-weight:700;color:#253B80;letter-spacing:-.2px;}
.jm-katalk{background:#FEE500;border-radius:var(--r1);padding:10px 16px;font-size:13px;
  color:#3C1E1E;display:flex;align-items:center;gap:7px;}
.jm-certs{text-align:right;font-size:11px;color:var(--tx3);line-height:2;}
.jm-certs .jm-kg{background:var(--paper);padding:2px 8px;border-radius:var(--r1);color:var(--tx2);}
.jm-certs button{border:1px solid var(--ln);background:none;border-radius:var(--pill);
  font-size:11px;color:var(--tx2);padding:4px 11px;}

/* ── 베스트 순위 ── */
.jm-best{list-style:none;margin:0;padding:0;border-top:1px solid var(--ln);}
.jm-best li{display:flex;align-items:center;gap:var(--s3);padding:var(--s3) var(--s2);
  border-bottom:1px solid var(--ln2);transition:background .16s;}
.jm-best li:hover{background:var(--paper2);}
.jm-best-r{width:34px;flex-shrink:0;text-align:center;font-size:20px;font-weight:700;
  color:var(--tx3);letter-spacing:-1px;}
.jm-best-r[data-top="1"]{color:var(--pt);}
.jm-best-th{background:none;border:none;padding:0;flex-shrink:0;line-height:0;
  transition:transform .22s;}
.jm-best-th svg{border-radius:var(--r1);box-shadow:0 3px 10px rgba(0,0,0,.14);}
.jm-best li:hover .jm-best-th{transform:scale(1.05);}
.jm-best-tx{flex:1;min-width:0;background:none;border:none;padding:0;text-align:left;}
.jm-best-tx b{display:block;font-size:15px;font-weight:600;color:var(--tx);letter-spacing:-.4px;
  margin-bottom:3px;}
.jm-best-tx:hover b{color:var(--pt);}
.jm-best-tx em{display:block;font-style:normal;font-size:12px;color:var(--tx3);margin-bottom:6px;}
.jm-best-tags{display:flex;gap:4px;flex-wrap:wrap;}
.jm-best-tags i{font-style:normal;font-size:11px;color:var(--tx2);background:var(--paper);
  padding:3px 9px;border-radius:var(--pill);}
.jm-best-m{flex-shrink:0;font-size:11px;font-weight:600;width:44px;text-align:center;}
.jm-best-m[data-k="up"]{color:var(--red);}
.jm-best-m[data-k="dn"]{color:#1F6FD0;}
.jm-best-m[data-k="same"]{color:var(--tx3);}
.jm-best-m[data-k="new"]{color:#fff;background:var(--pt);border-radius:var(--pill);
  padding:3px 0;font-size:11px;letter-spacing:.4px;}
.jm-best-p{flex-shrink:0;font-size:15px;font-weight:700;color:var(--tx);width:82px;text-align:right;}
.jm-best-bt{flex-shrink:0;background:#fff;border:1px solid var(--ln);border-radius:var(--pill);
  padding:9px 18px;font-size:13px;font-weight:600;color:var(--tx);}
.jm-best-bt:hover{background:var(--pt);border-color:var(--pt);color:#fff;}
.jm-best-acts{display:flex;gap:6px;flex-shrink:0;}
.jm-best-ls{display:inline-flex;align-items:center;gap:5px;background:var(--lime);border:1px solid var(--lime);border-radius:var(--pill);
  padding:9px 15px;font-size:13px;font-weight:700;color:var(--ink);cursor:pointer;}
.jm-best-ls:hover{filter:brightness(.95);}
.jm-best-none{padding:var(--s6);text-align:center;color:var(--tx3);font-size:13px;
  border-top:1px solid var(--ln);}
.jm-best-note{font-size:12px;color:var(--tx3);margin:var(--s3) 0 0;line-height:1.8;}

/* ── 최초 연동 동의 ── */
.c2-give{background:var(--paper);border-radius:var(--r2);padding:var(--s4);margin-bottom:var(--s4);}
.c2-give>b{display:block;font-size:13px;color:var(--tx);font-weight:700;margin-bottom:var(--s3);}
.c2-give div{display:flex;justify-content:space-between;gap:var(--s3);padding:7px 0;
  border-bottom:1px solid var(--ln2);font-size:13px;}
.c2-give div:last-of-type{border-bottom:0;}
.c2-give span{color:var(--tx3);}
.c2-give em{font-style:normal;color:var(--tx);font-weight:500;}
.c2-give p{font-size:12px;color:var(--tx3);margin:var(--s3) 0 0;line-height:1.7;}
.c2-all{display:flex;align-items:center;gap:10px;width:100%;background:#fff;
  border:1px solid var(--ln);border-radius:var(--r2);padding:16px;font-family:inherit;
  margin-bottom:var(--s2);transition:border-color .16s;}
.c2-all[data-on="1"]{border-color:var(--pt);background:var(--pt-tint);}
.c2-all i{width:22px;height:22px;border-radius:50%;border:1px solid var(--ln);background:#fff;
  display:flex;align-items:center;justify-content:center;color:#fff;flex-shrink:0;font-style:normal;}
.c2-all[data-on="1"] i{background:var(--pt);border-color:var(--pt);}
.c2-all b{font-size:15px;font-weight:700;color:var(--tx);}
.c2-agrees{display:flex;flex-direction:column;gap:2px;margin-bottom:var(--s5);}
.c2-agree{display:flex;align-items:center;gap:var(--s2);}
.c2-agree>button:first-child{flex:1;display:flex;align-items:flex-start;gap:10px;background:none;
  border:none;padding:11px 4px;font-family:inherit;text-align:left;}
.c2-agree i{width:18px;height:18px;border-radius:50%;border:1px solid var(--ln);background:#fff;
  display:flex;align-items:center;justify-content:center;color:#fff;flex-shrink:0;
  font-style:normal;margin-top:1px;}
.c2-agree>button[data-on="1"] i{background:var(--pt);border-color:var(--pt);}
.c2-agree b{display:block;font-size:13px;font-weight:500;color:var(--tx);margin-bottom:2px;}
.c2-agree em{font-style:normal;font-size:12px;color:var(--tx3);line-height:1.6;}
.c2-view{background:none;border:none;font-size:12px;color:var(--tx3);font-family:inherit;
  text-decoration:underline;text-underline-offset:3px;padding:6px;flex-shrink:0;}
.c2-view:hover{color:var(--pt);}
.c2-need{font-size:12px;color:var(--rd);text-align:center;margin:var(--s3) 0 0;}
.c2-note{background:var(--paper);border-radius:var(--r2);padding:12px 14px;margin-top:var(--s3);
  font-size:13px;color:var(--tx2);line-height:1.7;}
.c2-note b{color:var(--tx);font-weight:600;}
.c2-note span{display:block;font-size:12px;color:var(--tx3);margin-top:4px;}
.c2-doc-veil{position:fixed;top:0;right:0;bottom:0;left:0;background:rgba(18,41,45,.42);z-index:300;display:flex;
  align-items:center;justify-content:center;padding:var(--s4);}
.c2-doc{background:#fff;border-radius:var(--r3);max-width:460px;width:100%;padding:var(--s5);
  box-shadow:0 24px 60px rgba(0,0,0,.18);max-height:86vh;overflow:auto;}
.c2-doc-h{display:flex;align-items:flex-start;gap:10px;margin-bottom:var(--s3);}
.c2-doc-h b{display:block;font-size:17px;color:var(--tx);letter-spacing:-.5px;line-height:1.4;}
.c2-doc-h span{display:block;font-size:12px;color:var(--tx3);margin-top:2px;}
.c2-doc-h button{margin-left:auto;background:none;border:none;color:var(--tx3);cursor:pointer;
  width:32px;height:32px;display:flex;align-items:center;justify-content:center;border-radius:50%;}
.c2-doc-h button:hover{background:var(--paper);color:var(--tx);}
.c2-doc ol{margin:0 0 var(--s4);padding-left:18px;font-size:13px;color:var(--tx2);line-height:1.8;}
.c2-doc li{margin-bottom:8px;}
.jm-hd-name{background:none;border:none;font:inherit;font-size:13px;color:var(--tx);cursor:pointer;
  padding:6px 4px;border-radius:var(--r1);text-decoration:underline;text-decoration-color:transparent;
  text-underline-offset:4px;transition:text-decoration-color .15s;}
.jm-hd-name:hover{text-decoration-color:currentColor;}
.jm-me-grid{display:grid;grid-template-columns:1fr 1fr;gap:var(--s4);margin-bottom:var(--s4);}
.jm-me-card{border:1px solid var(--ln);border-radius:var(--r3);padding:var(--s5);background:#fff;}
.jm-me-card h3{font-size:17px;margin:0 0 var(--s3);letter-spacing:-.4px;color:var(--tx);}
.jm-me-card dl{display:grid;grid-template-columns:96px 1fr;gap:10px 12px;margin:0 0 var(--s3);font-size:14px;}
.jm-me-card dt{color:var(--tx3);}
.jm-me-card dd{margin:0;color:var(--tx);word-break:break-all;}
.jm-me-card dd em{font-style:normal;color:var(--tx3);font-size:12px;margin-left:6px;}
.jm-me-hint{font-size:12px;color:var(--tx3);line-height:1.7;margin:0 0 var(--s3);}
.jm-me-note{font-size:12px;color:var(--pt);margin:var(--s2) 0 0;}
.jm-me-tb{width:100%;border-collapse:collapse;margin-bottom:var(--s3);}
.jm-me-tb td{border-bottom:1px solid var(--ln2);padding:10px 0;vertical-align:middle;}
.jm-me-tb td:last-child{text-align:right;width:52px;}
.jm-me-tb b{display:block;font-size:13px;font-weight:500;color:var(--tx);}
.jm-me-tb span{font-size:12px;color:var(--tx3);}
.jm-me-out p{font-size:13px;color:var(--tx2);margin:0 0 var(--s2);line-height:1.75;}
.jm-me-out ul{margin:0 0 var(--s4);padding-left:18px;font-size:13px;color:var(--tx2);line-height:1.8;}
.jm-me-danger{color:var(--rd)!important;border-color:#E9C9D2!important;}
.jm-me-confirm{border-top:1px solid var(--ln2);padding-top:var(--s3);}
.jm-me .jm-bt-sm{min-height:38px;font-size:13px;padding:7px 16px;}
.jm-me-acts{display:flex;gap:8px;margin-top:var(--s3);}
.jm-me-danger-go{background:var(--rd)!important;border-color:var(--rd)!important;}
.jm-me-danger-go:disabled{opacity:.4;cursor:not-allowed;}
.jm-toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:250;background:var(--tx);
  color:#fff;border-radius:var(--pill);padding:12px 14px 12px 20px;font-size:13px;display:flex;
  align-items:center;gap:12px;box-shadow:0 12px 32px rgba(0,0,0,.2);max-width:calc(100% - 32px);}
.jm-toast button{background:rgba(255,255,255,.14);border:none;color:#fff;width:28px;height:28px;
  border-radius:50%;display:flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0;}
@media (max-width:760px){.jm-me-grid{grid-template-columns:1fr;}.jm-me-card{padding:var(--s4);}
  .jm-me-card dl{grid-template-columns:84px 1fr;}}

/* ── 상세 스토리 섹션 (ARC 방식) ── */
.jm-spec3{list-style:none;margin:var(--s4) 0;padding:var(--s4) 0;
  border-top:1px solid var(--ln2);border-bottom:1px solid var(--ln2);}
.jm-spec3 li{display:flex;align-items:baseline;gap:var(--s3);padding:6px 0;}
.jm-spec3 b{font-size:14px;font-weight:600;color:var(--tx);min-width:170px;}
.jm-spec3 span{font-size:13px;color:var(--tx3);}
.jm-spec3 li::before{content:'';width:5px;height:5px;border-radius:50%;background:var(--pt);
  flex-shrink:0;transform:translateY(-2px);}

.jm-story{margin-top:var(--s8);border-top:1px solid var(--ln);}
.jm-st{display:grid;grid-template-columns:220px 1fr;gap:var(--s6);
  padding:var(--s7) 0;border-bottom:1px solid var(--ln2);}
.jm-st:last-child{border-bottom:0;}
.jm-st-h{position:sticky;top:120px;align-self:start;min-width:0;}
.jm-st-h h3{overflow-wrap:anywhere;}   /* 12/21 — 휴대폰에서 「arr. 진선미의 다른 악보」가 12px 삐져나오던 것 */
.jm-st-h span{display:block;font-size:var(--t-xs);letter-spacing:1.6px;color:var(--pt);
  font-weight:600;margin-bottom:8px;}
.jm-st-h h3{font-size:20px;font-weight:700;color:var(--tx);letter-spacing:-.9px;margin:0;
  line-height:1.35;}
.jm-st-b p{font-size:15px;color:var(--tx2);line-height:2;margin:0 0 var(--s3);}
.jm-st-b p:last-of-type{margin-bottom:0;}
.jm-st-b b{color:var(--tx);font-weight:600;}
.jm-st-sub{font-size:13px !important;color:var(--tx3) !important;}
.jm-says{display:flex;gap:14px;padding:16px 0;border-bottom:1px solid var(--rule);}
.jm-says:last-child{border-bottom:0;padding-bottom:0;}
.jm-says>i{flex:none;width:38px;height:38px;border-radius:50%;background:var(--paper);
  color:var(--pt);display:flex;align-items:center;justify-content:center;
  font-size:15px;font-weight:700;font-style:normal;margin-top:2px;}
.jm-says>div{min-width:0;}
.jm-says b{display:block;font-size:14px;font-weight:600;color:var(--ink);
  letter-spacing:-.3px;margin-bottom:5px;}
.jm-says b em{font-style:normal;font-size:var(--t-xs);font-weight:500;color:var(--tx3);
  margin-left:7px;padding:2px 7px;border:1px solid var(--ln);border-radius:var(--r1);}
.jm-says p{margin:0;font-size:var(--t-sm);color:var(--tx2);line-height:1.95;}
.jm-st-q{font-size:17px !important;color:var(--tx) !important;font-weight:500;
  line-height:1.85 !important;padding-left:var(--s4);border-left:3px solid var(--pt);}
.jm-st-spec{list-style:none;margin:0;padding:0;display:grid;
  grid-template-columns:repeat(2,1fr);gap:1px;background:var(--ln2);
  border:1px solid var(--ln2);border-radius:var(--r2);overflow:hidden;}
.jm-st-spec li{background:#fff;padding:15px 18px;}
.jm-st-spec b{display:block;font-size:var(--t-xs);letter-spacing:.8px;color:var(--tx3);
  font-weight:500;margin-bottom:5px;}
.jm-st-spec em{display:block;font-style:normal;font-size:15px;font-weight:600;color:var(--tx);}
.jm-st-spec span{display:block;font-size:12px;color:var(--tx3);margin-top:2px;}
.jm-st-sku{font-size:12px !important;color:var(--tx3) !important;letter-spacing:.4px;
  margin-top:var(--s3) !important;}
.jm-st-more{background:none;border:none;padding:var(--s3) 0 0;font-size:14px;font-weight:600;
  color:var(--pt);display:flex;align-items:center;gap:7px;}
.jm-st-more span{transition:transform .22s;display:inline-block;}
.jm-st-more:hover span{transform:translateX(4px);}

/* ── 컬렉션 ── */
.jm-colls{display:grid;grid-template-columns:repeat(3,1fr);gap:var(--s3);}
.jm-coll{position:relative;height:230px;border:none;border-radius:var(--r3);overflow:hidden;
  padding:0;display:block;text-align:left;transition:transform .24s,box-shadow .24s;}
.jm-coll:hover{transform:translateY(-3px);box-shadow:var(--sh2);}
.jm-coll svg{transition:transform .5s cubic-bezier(.2,.7,.2,1);}
.jm-coll:hover svg{transform:scale(1.05);}
.jm-coll-tx{position:absolute;left:0;right:0;bottom:0;padding:var(--s4);z-index:2;}
.jm-coll-tx em{display:block;font-style:normal;font-size:var(--t-xs);letter-spacing:1.8px;
  margin-bottom:6px;}
.jm-coll-tx b{display:block;font-size:24px;font-weight:700;letter-spacing:-1px;margin-bottom:6px;}
.jm-coll-tx i{font-style:normal;font-size:12px;}
/* 어두운 면(밤 · 고난주간 · 연중 붉은 면)은 흰 글자, 밝은 면(부활절 새벽)은 짙은 글자 */
.jm-coll:is([data-tone="night"],[data-tone="plain"],[data-tone="passion"],[data-tone="advent"],[data-tone="christmas"],[data-tone="green"]) .jm-coll-tx{background:linear-gradient(transparent,rgba(8,10,24,.78) 55%);}
.jm-coll:is([data-tone="night"],[data-tone="plain"],[data-tone="passion"],[data-tone="advent"],[data-tone="christmas"],[data-tone="green"]) em{color:#E8F7B0;}
.jm-coll:is([data-tone="night"],[data-tone="plain"],[data-tone="passion"],[data-tone="advent"],[data-tone="christmas"],[data-tone="green"]) b{color:#fff;}
.jm-coll:is([data-tone="night"],[data-tone="plain"],[data-tone="passion"],[data-tone="advent"],[data-tone="christmas"],[data-tone="green"]) i{color:rgba(255,255,255,.8);}
.jm-coll[data-tone="dawn"] .jm-coll-tx{background:linear-gradient(transparent,rgba(255,255,255,.94) 55%);}
.jm-coll[data-tone="harvest"] .jm-coll-tx{background:linear-gradient(transparent,rgba(255,249,236,.95) 55%);}
.jm-coll[data-tone="harvest"] em{color:#9A5B12;}
.jm-coll[data-tone="harvest"] b{color:var(--tx);}
.jm-coll[data-tone="harvest"] i{color:var(--tx2);}
.jm-coll[data-tone="dawn"] em{color:var(--easter);}
.jm-coll[data-tone="dawn"] b{color:var(--tx);}
.jm-coll[data-tone="dawn"] i{color:var(--tx2);}

.jm-collhero{position:relative;min-height:380px;display:flex;align-items:center;overflow:hidden;}
.jm-collhero-in{position:relative;z-index:2;max-width:1200px;width:100%;margin:0 auto;
  padding:var(--s7) var(--pad) var(--s7);display:grid;grid-template-columns:minmax(0,1fr) 380px;gap:48px;align-items:center;}
.jm-collhero-en{display:block;font-size:12px;letter-spacing:2.4px;font-weight:700;margin-bottom:var(--s2);}
.jm-collhero h2{font-size:clamp(36px,5vw,60px);font-weight:800;letter-spacing:-.05em;margin:0 0 var(--s3);line-height:1.08;}
.jm-collhero p{font-size:17px;line-height:1.75;margin:0 0 var(--s5);max-width:520px;font-weight:500;}
.jm-collhero-acts{display:flex;flex-wrap:wrap;align-items:center;gap:10px;}
.jm-collhero-n{display:inline-flex;align-items:center;height:44px;font-size:14px;font-weight:500;padding:0 0 0 8px;background:none!important;box-shadow:none!important;}
.jm-collhero-n b{font-weight:800;margin-right:2px;}
.jm-collhero-ls{display:inline-flex;align-items:center;gap:8px;height:44px;padding:0 20px;border:none;border-radius:var(--pill);
  font-size:14px;font-weight:700;background:var(--pt);color:#fff;}
.jm-collhero-ls:hover{background:var(--pt2);}
/* 오른쪽 — 수록곡 악보 1면을 겹쳐 놓아 '악보 묶음'임을 보여줍니다 */
.jm-collhero-pg{position:relative;height:300px;}
.jm-collhero-pg > span{position:absolute;top:0;width:190px;box-shadow:0 18px 40px rgba(20,24,40,.22);background:#fff;}
.jm-collhero-pg > span:nth-child(1){left:150px;transform:rotate(5deg);z-index:1;}
.jm-collhero-pg > span:nth-child(2){left:75px;top:14px;transform:rotate(-1deg);z-index:2;}
.jm-collhero-pg > span:nth-child(3){left:0;top:30px;transform:rotate(-6deg);z-index:3;}
.jm-collhero-pg .jm-sth{width:100% !important;height:auto !important;display:block;}
.jm-collhero-pg svg{display:block;width:100%;height:auto;}
/* 밝은 면 — 부활절 새벽 */
.jm-collhero[data-tone="dawn"]{background:var(--easter-tint);}
.jm-collhero[data-tone="dawn"] .jm-collhero-en{color:var(--easter);}
.jm-collhero[data-tone="dawn"] h2{color:var(--tx);}
.jm-collhero[data-tone="dawn"] p{color:#3B4650;}
.jm-collhero[data-tone="dawn"] .jm-collhero-n{color:var(--tx2);}
.jm-collhero[data-tone="dawn"] .jm-crumb,.jm-collhero[data-tone="dawn"] .jm-crumb button{color:#4A5B6B;}
.jm-collhero[data-tone="dawn"] .jm-collhero-ls{background:var(--easter);}
.jm-collhero[data-tone="dawn"] .jm-collhero-ls:hover{background:var(--easter2);}
/* 어두운 면 — 밤 · 고난주간 · 연중 */
.jm-collhero[data-tone="passion"]{background:#4E0F22;}
.jm-collhero:is([data-tone="night"],[data-tone="plain"]){background:#1A1430;}
.jm-collhero[data-tone="passion"]{background:var(--lent2);}
.jm-collhero[data-tone="advent"]{background:#2E1A52;}
.jm-collhero[data-tone="christmas"]{background:#8E1424;}
.jm-collhero[data-tone="green"]{background:#17432F;}
.jm-collhero[data-tone="harvest"]{background:#FBF1DE;}
.jm-collhero[data-tone="harvest"] .jm-collhero-en{color:#9A5B12;}
.jm-collhero[data-tone="harvest"] h2{color:var(--tx);}
.jm-collhero[data-tone="harvest"] p{color:#4A3B28;}
.jm-collhero[data-tone="harvest"] .jm-collhero-n{color:#4A3B28;}
.jm-collhero[data-tone="harvest"] .jm-crumb,.jm-collhero[data-tone="harvest"] .jm-crumb button{color:#6B5A42;}
.jm-collhero[data-tone="harvest"] .jm-collhero-ls{background:#9A5B12;color:#fff;}
.jm-collhero:is([data-tone="night"],[data-tone="plain"],[data-tone="passion"],[data-tone="advent"],[data-tone="christmas"],[data-tone="green"])::after{content:"";position:absolute;top:0;right:0;bottom:0;left:0;z-index:1;
  background:linear-gradient(90deg,rgba(8,10,24,.55) 0%,rgba(8,10,24,.25) 55%,rgba(8,10,24,0) 100%);}
.jm-collhero:is([data-tone="night"],[data-tone="plain"],[data-tone="passion"],[data-tone="advent"],[data-tone="christmas"],[data-tone="green"]) .jm-collhero-en{color:var(--lime,#C7F04A);}
.jm-collhero:is([data-tone="night"],[data-tone="plain"],[data-tone="passion"],[data-tone="advent"],[data-tone="christmas"],[data-tone="green"]) h2{color:#fff;}
.jm-collhero:is([data-tone="night"],[data-tone="plain"],[data-tone="passion"],[data-tone="advent"],[data-tone="christmas"],[data-tone="green"]) p{color:rgba(255,255,255,.88);}
.jm-collhero:is([data-tone="night"],[data-tone="plain"],[data-tone="passion"],[data-tone="advent"],[data-tone="christmas"],[data-tone="green"]) .jm-collhero-n{color:rgba(255,255,255,.85);}
.jm-collhero:is([data-tone="night"],[data-tone="plain"],[data-tone="passion"],[data-tone="advent"],[data-tone="christmas"],[data-tone="green"]) .jm-collhero-ls{background:var(--lime,#C7F04A);color:#12292D;}
.jm-collhero:is([data-tone="night"],[data-tone="plain"],[data-tone="passion"],[data-tone="advent"],[data-tone="christmas"],[data-tone="green"]) .jm-crumb,
.jm-collhero:is([data-tone="night"],[data-tone="plain"],[data-tone="passion"],[data-tone="advent"],[data-tone="christmas"],[data-tone="green"]) .jm-crumb button{color:rgba(255,255,255,.7);}
@media (max-width:900px){
  .jm-collhero{min-height:0;}
  .jm-collhero-in{grid-template-columns:1fr;gap:0;padding-top:var(--s6);padding-bottom:var(--s6);}
  .jm-collhero-pg{display:none;}
  /* 휴대폰에서는 그림이 글자 뒤로 오므로 어두운 면을 한 겹 더 깔아 글자를 살립니다 */
  .jm-collhero:is([data-tone="night"],[data-tone="plain"],[data-tone="passion"],[data-tone="advent"],[data-tone="christmas"],[data-tone="green"])::after{background:rgba(8,10,24,.55);}
  .jm-collhero[data-tone="dawn"]::after{content:"";position:absolute;top:0;right:0;bottom:0;left:0;z-index:1;background:rgba(255,255,255,.5);}
  .jm-collhero p{font-size:15px;}
}

/* ── 컬렉션 화면 · B 매거진형 — 목차형 표지 ── */
.jx.jx-ch{--chbg:var(--ci);--chtx:#fff;--chac:var(--lime);--chln:rgba(255,255,255,.3);padding-bottom:0;background:var(--chbg);color:var(--chtx);}
/* 전례색 — 고난주간 버건디 · 부활절 하늘색 · 대림절 보라 · 성탄절 빨강 · 연중 초록 · 추수감사 황금 */
.jx-ch[data-tone="dawn"]{--chbg:var(--easter-sky);--chtx:var(--ink);--chac:var(--easter);--chln:rgba(11,16,48,.25);}
.jx-ch[data-tone="passion"]{--chbg:var(--lent);}
.jx-ch[data-tone="plain"]{--chbg:#8A1F3D;}
.jx-ch[data-tone="advent"]{--chbg:#3B2268;}
.jx-ch[data-tone="christmas"]{--chbg:#A3192B;}
.jx-ch[data-tone="night"]{--chbg:#16233D;}
.jx-ch[data-tone="green"]{--chbg:#1E5A3D;}
.jx-ch[data-tone="harvest"]{--chbg:#F6E3BE;--chtx:var(--ink);--chac:#9A5B12;--chln:rgba(11,16,48,.22);}
.jx-ch-in{display:grid;grid-template-columns:minmax(0,1.05fr) minmax(0,1fr);gap:56px;padding-top:48px;padding-bottom:72px;}
.jx-ch .jm-crumb,.jx-ch .jm-crumb button{color:var(--chtx);opacity:.75;}
.jx-ch .jx-label{margin-top:28px;}
.jx-ch h1{margin:0 0 20px;word-break:keep-all;font-size:clamp(48px,6.4vw,96px);font-weight:900;letter-spacing:-.06em;line-height:.95;}
.jx-ch-lead{margin:0 0 8px;font-size:18px;line-height:1.65;font-weight:500;max-width:28em;}
.jx-ch .jx-stats{border-top-color:var(--chln);margin-top:36px;}
.jx-ch .jx-stats > div + div{border-left-color:var(--chln);}
.jx-ch .jx-stats dt{color:var(--chtx);opacity:.75;}
.jx-ch .jx-acts{margin-top:32px;}
.jx-bt.is-ink{background:var(--chtx);color:var(--chbg);}
.jx-toc{list-style:none;margin:0;padding:0;border-top:3px solid var(--chtx);align-self:start;margin-top:28px;}
.jx-toc li{display:grid;grid-template-columns:40px minmax(0,1fr) 48px;align-items:center;gap:14px;padding:18px 0;border-bottom:1px solid var(--chln);}
.jx-toc-n{font-family:var(--mono);font-size:13px;font-weight:700;opacity:.8;}
.jx-toc-t{background:none;border:none;padding:0;text-align:left;color:inherit;min-width:0;}
.jx-toc-t b{display:block;font-size:clamp(22px,2.4vw,30px);font-weight:800;letter-spacing:-.04em;line-height:1.15;}
.jx-toc-t:hover b{text-decoration:underline;text-underline-offset:5px;}
.jx-toc-t em{display:block;margin-top:4px;font-style:normal;font-size:13px;opacity:.75;}
.jx-toc .jx-play{width:48px;height:48px;background:var(--chtx);color:var(--chbg);}
@media (max-width:900px){
  .jx-ch-in{grid-template-columns:1fr;gap:8px;padding-top:28px;padding-bottom:48px;}
  .jx-ch-lead{font-size:16px;}
}

.jm-coll-sum{text-align:right;flex-shrink:0;}
.jm-coll-sum span{display:block;font-size:12px;color:var(--tx3);margin-bottom:3px;}
.jm-coll-sum b{font-size:20px;font-weight:700;color:var(--tx);letter-spacing:-.6px;}

/* ── 곡집 다중 선택 ── */
.jm-sck{width:20px;height:20px;border:1.5px solid var(--ln-i);border-radius:var(--r1);background:#fff;
  display:flex;align-items:center;justify-content:center;color:#fff;transition:all .14s;}
.jm-sck:hover{border-color:var(--pt);}
.jm-sck[data-on="1"]{background:var(--pt);border-color:var(--pt);}
.jm-booktbl tr[data-on="1"] td{background:var(--pt-tint);}
.jm-selbar{position:sticky;bottom:var(--s3);z-index:30;margin-top:var(--s4);
  background:#fff;border:1px solid var(--pt);border-radius:var(--r3);
  box-shadow:0 12px 34px rgba(20,40,160,.16);animation:jm-selup .22s ease both;}
@keyframes jm-selup{from{opacity:0;transform:translateY(10px);}to{opacity:1;transform:none;}}
.jm-selbar-in{display:flex;align-items:center;gap:var(--s4);padding:var(--s4);flex-wrap:wrap;}
.jm-sel-l{flex:1;min-width:200px;}
.jm-sel-l b{display:block;font-size:15px;font-weight:700;color:var(--pt);margin-bottom:3px;}
.jm-sel-l span{display:block;font-size:12px;color:var(--tx3);overflow:hidden;
  text-overflow:ellipsis;white-space:nowrap;max-width:340px;}
.jm-sel-q{display:flex;align-items:center;gap:var(--s2);flex-shrink:0;}
.jm-sel-q>span:first-child{font-size:13px;color:var(--tx2);}
.jm-sel-p{text-align:right;flex-shrink:0;}
.jm-sel-p span{display:block;font-size:12px;color:var(--tx3);margin-bottom:2px;}
.jm-sel-p b{font-size:20px;font-weight:700;color:var(--tx);letter-spacing:-.7px;}
.jm-sel-a{display:flex;gap:6px;flex-shrink:0;}
.jm-sel-a .jm-bt{min-height:44px;padding:7px 20px;flex:none;}
.jm-sel-done{display:flex;align-items:center;gap:9px;font-size:14px;font-weight:600;
  color:var(--pt);flex-shrink:0;}
.jm-sel-done button{background:none;border:none;font-size:13px;color:var(--tx2);
  text-decoration:underline;text-underline-offset:3px;padding:0;}
.jm-sel-done button:hover{color:var(--pt);}
.jm-sel-note{font-size:12px;color:var(--tx3);margin:0;padding:0 var(--s4) var(--s3);
  border-top:1px solid var(--ln2);padding-top:var(--s3);line-height:1.7;}

/* 베스트 집계일 */
.jm-best-upd{display:inline-block;margin-left:9px;padding-left:9px;
  border-left:1px solid var(--ln);color:var(--tx3);font-size:12px;}
/* 곡집 다중 선택 — 곡별 부수 */
.jm-qty-sm{height:32px;padding:0 3px;}
.jm-qty-sm button{width:30px;height:30px;}
@media (max-width:720px){.jm-qty-sm{height:40px;}.jm-qty-sm button{width:40px;height:40px;}.jm-wish-q button{width:40px;height:40px;}}   /* 손가락으로 누르기 — 40px (12/19 UX 검토) */
.jm-qty-sm input{width:34px;font-size:13px;}
.jm-qty-add{background:none;border:1px dashed var(--ln);border-radius:var(--pill);
  padding:7px 16px;font-size:12px;color:var(--tx3);}
.jm-qty-add:hover{border-color:var(--pt);border-style:solid;color:var(--pt);}
.jm-sel-mix{font-style:normal;font-size:11px;color:var(--pt);background:var(--pt-tint);
  padding:4px 10px;border-radius:var(--pill);white-space:nowrap;}
/* ── PG 결제창 ── */
.jm-pwveil{position:fixed;top:0;right:0;bottom:0;left:0;background:rgba(11,11,12,.55);z-index:70;display:flex;
  align-items:center;justify-content:center;padding:20px;animation:jm-fade .16s ease both;}
.jm-pw{background:#fff;border-radius:var(--r3);width:100%;max-width:420px;overflow:hidden;
  box-shadow:0 20px 50px rgba(0,0,0,.3);max-height:90vh;display:flex;flex-direction:column;}
.jm-pw-h{background:#1B1B1F;color:#fff;padding:14px 18px;display:flex;align-items:center;
  justify-content:space-between;flex-shrink:0;}
.jm-pw-lg{font-size:14px;font-weight:700;letter-spacing:-.3px;}
.jm-pw-h button{background:none;border:none;color:rgba(255,255,255,.7);display:flex;padding:3px;}
.jm-pw-h button:hover{color:#fff;}
.jm-pw-sum{padding:16px 18px;background:var(--paper);border-bottom:1px solid var(--ln);
  text-align:center;flex-shrink:0;}
.jm-pw-sum span{display:block;font-size:12px;color:var(--tx3);margin-bottom:4px;}
.jm-pw-sum b{display:block;font-size:24px;font-weight:750;letter-spacing:-1px;color:var(--tx);}
.jm-pw-sum em{font-style:normal;font-size:12px;color:var(--tx3);}
.jm-pw-b{padding:18px;overflow-y:auto;flex:1;}
.jm-pw-lb{display:block;font-size:12px;font-weight:600;color:var(--tx2);margin-bottom:9px;}
.jm-pw-ms{display:flex;flex-direction:column;gap:6px;}
.jm-pw-ms button{border:1px solid var(--ln);background:#fff;border-radius:var(--r1);
  padding:12px 14px;text-align:left;transition:border-color .14s,background .14s;
  display:flex;align-items:center;gap:12px;}
.jm-pw-ms button b{display:block;font-size:14px;font-weight:600;color:var(--tx);margin-bottom:2px;}
.jm-pw-ms button em{font-style:normal;font-size:12px;color:var(--tx3);}
.jm-pw-ms button[data-on="1"]{border-color:var(--pt);background:var(--pt-tint);}
.jm-pw-ms button[data-on="1"] b{color:var(--pt);}
.jm-pw-cards{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;}
.jm-pw-cards button{border:1px solid var(--ln);background:#fff;border-radius:var(--r1);
  padding:11px 4px;font-size:13px;color:var(--tx2);}
.jm-pw-cards button[data-on="1"]{border-color:var(--pt);background:var(--pt-tint);
  color:var(--pt);font-weight:700;}
.jm-pw-inst{display:flex;gap:6px;}
.jm-pw-inst button{flex:1;border:1px solid var(--ln);background:#fff;border-radius:var(--r1);
  padding:10px 4px;font-size:13px;color:var(--tx2);}
.jm-pw-inst button[data-on="1"]{border-color:var(--pt);background:var(--pt-tint);
  color:var(--pt);font-weight:700;}
.jm-pw-inst button:disabled{opacity:.4;}
.jm-pw-hint{font-size:12px;color:var(--tx3);margin:9px 0 0;line-height:1.7;}
.jm-pw-warn{display:flex;align-items:flex-start;gap:7px;font-size:12px;color:var(--warn);
  background:#FDF6EA;border-radius:var(--r1);padding:10px 12px;margin:12px 0 0;line-height:1.7;}
.jm-pw-warn svg{flex-shrink:0;margin-top:2px;}
.jm-pw-f{padding:14px 18px;border-top:1px solid var(--ln);display:flex;gap:7px;flex-shrink:0;}
.jm-pw-go{flex:1;background:var(--pt);color:#fff;border:none;border-radius:var(--r1);
  padding:14px;font-size:15px;font-weight:700;}
.jm-pw-go:hover:not(:disabled){background:var(--pt2);}
.jm-pw-go:disabled{background:#C6C6C6;}
.jm-pw-back{background:#fff;border:1px solid var(--ln);border-radius:var(--r1);
  padding:14px 20px;font-size:14px;color:var(--tx2);}
.jm-pw-note{font-size:11px;color:var(--tx3);text-align:center;padding:0 0 12px;margin:0;}

/* ── 결제 실패 ── */
.jm-fail{max-width:520px;margin:var(--s6) auto;text-align:center;}
.jm-fail-ic{width:56px;height:56px;border-radius:50%;background:var(--red-tint,#FAEDF1);
  color:var(--red);display:flex;align-items:center;justify-content:center;margin:0 auto var(--s4);}
.jm-fail h2{font-size:24px;font-weight:750;letter-spacing:-1.2px;margin:0 0 var(--s2);}
.jm-fail-r{font-size:14px;color:var(--red);font-weight:600;margin:0 0 var(--s3);}
.jm-fail-d{font-size:14px;color:var(--tx2);line-height:1.9;margin:0 0 var(--s5);}
.jm-fail-a{display:flex;gap:8px;justify-content:center;margin-bottom:var(--s6);}
.jm-fail-a .jm-bt{flex:none;padding:0 26px;}
.jm-fail-help{background:var(--paper);border-radius:var(--r2);padding:18px 20px;text-align:left;}
.jm-fail-help b{display:block;font-size:13px;margin-bottom:9px;}
.jm-fail-help ul{margin:0 0 12px;padding-left:17px;font-size:13px;color:var(--tx2);
  line-height:1.9;}
.jm-fail-help p{font-size:13px;color:var(--tx2);margin:0;line-height:1.85;}

/* ── 주문 내역 ── */
.jm-ords{display:flex;flex-direction:column;gap:var(--s3);}
.jm-ord{border:1px solid var(--ln);border-radius:var(--r3);overflow:hidden;background:#fff;}
.jm-ord-h{display:flex;align-items:center;justify-content:space-between;gap:var(--s3);
  padding:13px var(--s4);background:var(--paper);border-bottom:1px solid var(--ln);}
.jm-ord-no{font-family:var(--mono);font-size:13px;font-weight:700;color:var(--tx);
  margin-right:9px;}
.jm-ord-h em{font-style:normal;font-size:12px;color:var(--tx3);}
.jm-ord-st{font-size:11px;font-weight:700;padding:5px 12px;border-radius:var(--pill);}
.jm-ord-st[data-s="결제완료"]{background:var(--pt-tint);color:var(--pt);}
.jm-ord-st[data-s="입금대기"]{background:#FDF6EA;color:#B5761A;}
.jm-ord-st[data-s="환불완료"]{background:var(--card);color:var(--tx2);}
.jm-ord-b{padding:var(--s3) var(--s4);}
.jm-ord-i{display:flex;align-items:center;gap:12px;padding:9px 0;}
.jm-ord-cv{flex-shrink:0;line-height:0;}
.jm-ord-cv svg{border-radius:var(--r1);box-shadow:0 2px 6px rgba(0,0,0,.14);}
.jm-ord-tx{flex:1;min-width:0;}
.jm-ord-tx b{display:block;font-size:14px;font-weight:600;color:var(--tx);}
.jm-ord-tx em{display:block;font-style:normal;font-size:12px;color:var(--tx3);margin-top:2px;}
.jm-ord-q{font-size:13px;color:var(--tx2);flex-shrink:0;}
.jm-ord-p{font-size:14px;font-weight:700;color:var(--tx);flex-shrink:0;width:88px;
  text-align:right;}
.jm-ord-f{display:flex;align-items:flex-end;justify-content:space-between;gap:var(--s4);
  padding:var(--s3) var(--s4);border-top:1px solid var(--ln2);flex-wrap:wrap;}
.jm-ord-pay{margin:0;display:flex;gap:var(--s5);flex-wrap:wrap;}
.jm-ord-pay div{display:flex;flex-direction:column;gap:2px;}
.jm-ord-pay dt{font-size:11px;color:var(--tx3);margin:0;}
.jm-ord-pay dd{font-size:13px;color:var(--tx);margin:0;}
.jm-ord-pay dd b{font-size:15px;font-weight:700;}
.jm-ord-a{display:flex;gap:6px;flex-shrink:0;}
.jm-ord-a .jm-bt{flex:none;}
.jm-ord-note{font-size:12px;color:var(--tx2);background:var(--paper);margin:0;
  padding:12px var(--s4);border-top:1px solid var(--ln2);line-height:1.8;}
.jm-ord-note[data-k="warn"]{background:#FDF6EA;color:#7A5A18;}

/* ── 환불 요청 ── */
.jm-rf{background:#fff;border-radius:var(--r3);width:100%;max-width:440px;overflow:hidden;
  display:flex;flex-direction:column;max-height:88vh;}
.jm-rf-h{padding:var(--s4);border-bottom:1px solid var(--ln);display:flex;
  align-items:center;justify-content:space-between;}
.jm-rf-h b{font-size:17px;font-weight:700;letter-spacing:-.4px;}
.jm-rf-h button{background:none;border:none;color:var(--tx3);display:flex;padding:4px;
  border-radius:50%;}
.jm-rf-h button:hover{background:var(--paper);color:var(--tx);}
.jm-rf-b{padding:var(--s4);overflow-y:auto;}
.jm-rf-box{background:var(--pt-tint);border-radius:var(--r2);padding:14px 16px;
  margin-bottom:var(--s4);}
.jm-rf-box b{display:block;font-size:13px;color:var(--pt);margin-bottom:6px;}
.jm-rf-box p{font-size:13px;color:var(--tx2);line-height:1.85;margin:0;}
.jm-rf-spec{margin:0 0 var(--s3);border:1px solid var(--ln);border-radius:var(--r2);
  overflow:hidden;}
.jm-rf-spec div{display:flex;justify-content:space-between;gap:var(--s3);padding:11px 16px;
  border-bottom:1px solid var(--ln2);font-size:13px;}
.jm-rf-spec div:last-child{border-bottom:0;}
.jm-rf-spec dt{color:var(--tx3);margin:0;}
.jm-rf-spec dd{color:var(--tx);margin:0;font-weight:500;}
.jm-rf-spec dd b{font-size:15px;font-weight:700;}
.jm-rf-note{font-size:12px;color:var(--tx3);line-height:1.8;margin:0;}
.jm-rf-f{padding:var(--s3) var(--s4);border-top:1px solid var(--ln);display:flex;
  justify-content:flex-end;gap:7px;}
.jm-rf-f .jm-bt{flex:none;padding:0 22px;}
.jm-bt-d{border-color:var(--red) !important;color:var(--red) !important;}
.jm-bt-d:hover{background:var(--red) !important;color:#fff !important;}

.jm-pt{font-size:clamp(26px,3.4vw,38px);font-weight:750;letter-spacing:-1.8px;
  margin:0 0 var(--s2);line-height:1.15;}
.jm-psub{font-size:14px;color:var(--tx2);margin:0 0 var(--s5);line-height:1.85;}


/* ── 저작권 고지 (주문서) ──
   약관 목록에 묻히지 않도록 독립된 블록으로 둡니다.
   형사 처벌 가능성까지 명시하는 것이 이 고지의 목적입니다. */
.jm-copy{border:1px solid var(--ln);border-radius:var(--r3);overflow:hidden;
  margin-top:var(--s5);background:#fff;}
.jm-copy-b{display:flex;gap:var(--s4);padding:var(--s4);align-items:flex-start;}
.jm-copy-ic{width:46px;height:46px;border-radius:var(--r2);background:var(--pt-tint);
  color:var(--pt);display:flex;align-items:center;justify-content:center;flex-shrink:0;}
.jm-copy-tx{flex:1;min-width:0;}
.jm-copy-tx p{font-size:13px;color:var(--tx2);line-height:1.9;margin:0 0 8px;}
.jm-copy-tx p:last-child{margin-bottom:0;}
.jm-copy-tx b{color:var(--tx);font-weight:600;}
.jm-copy-mark{padding-top:9px;border-top:1px dashed var(--ln);margin-top:11px !important;
  font-size:13px !important;color:var(--tx3) !important;}
.jm-copy-mark b{color:var(--pt) !important;}
.jm-copy-ck{width:100%;display:flex;align-items:center;justify-content:flex-end;gap:14px;
  padding:14px var(--s4);border:none;border-top:1px solid var(--ln2);background:var(--paper);
  font-size:14px;color:var(--tx2);transition:background .16s;}
.jm-copy-ck:hover{background:var(--pt-tint);}
.jm-copy-ck em{font-style:normal;font-size:12px;color:var(--pt);font-weight:600;}
.jm-copy-ck i{width:30px;height:30px;border-radius:50%;border:2px solid var(--ln-i);background:#fff;
  display:flex;align-items:center;justify-content:center;color:#fff;flex-shrink:0;
  transition:background .16s,border-color .16s;}
.jm-copy-ck:hover i{border-color:var(--pt);}
.jm-copy-ck[data-on="1"]{background:var(--pt-tint);color:var(--tx);font-weight:600;}
.jm-copy-ck[data-on="1"] i{background:var(--pt);border-color:var(--pt);}


/* ══════════════════════════════════════════════════════════
   좁은 화면 대응

   악보는 결국 PC에서 인쇄하는 분이 많지만, 둘러보고 담는 일은
   휴대폰으로 하는 분이 많습니다. 그래서 "구경하고 고르는" 화면을
   먼저 맞추고, 표가 많은 화면은 카드로 바꿉니다.

   끊는 지점
     1100px  2단 → 1단 (상세·곡집·히어로)
      860px  4열 → 2열, 푸터 세로로
      640px  휴대폰. 표를 카드로, 헤더 한 줄로
   ══════════════════════════════════════════════════════════ */

/* 어느 폭에서도 가로로 삐져나가지 않게 하는 안전장치 */
.jm{overflow-x:clip;}   /* 12/20 — hidden은 머리(sticky)를 붙잡지 못해 머리가 같이 스크롤됐습니다. clip은 가로 넘침만 자르고 sticky를 살립니다.
   12/21 — 앞에 두던 hidden 대체값을 뺌: clip을 모르는 옛 Safari(iOS 15 이하)에서는 아무것도 안 자르고 머리 고정이 살아 있게(외부 검토).
   대신 가로로 삐져나오던 곳(상세 소제목 · C 목록 정렬 줄)을 고쳐, 자르지 않아도 넘치지 않음 — tools/qa/crawl.cjs가 넘침을 봄 */
.jm img,.jm svg{max-width:100%;}



/* ── 메인 배너 그림 (2026.11) ── */
.jm-ha{position:relative;width:100%;max-width:500px;height:340px;}
.jm-ha-glow{position:absolute;left:50%;top:50%;width:420px;height:420px;transform:translate(-50%,-50%);
  background:radial-gradient(closest-side,rgba(255,255,255,.16),rgba(255,255,255,0));pointer-events:none;}
.jm-ha-pg{position:absolute;width:228px;border-radius:3px;overflow:hidden;background:#fff;
  box-shadow:0 2px 4px rgba(6,14,48,.22),0 22px 48px rgba(6,14,48,.38);}
.jm-ha-pg .jm-scorepage{max-width:none;width:100%;}
.jm-ha-pg-b{left:70px;top:22px;transform:rotate(-7deg);opacity:.9;}
.jm-ha-pg-a{left:182px;top:4px;transform:rotate(3deg);}
.jm-ha-chip{position:absolute;right:6px;bottom:22px;display:flex;align-items:center;gap:9px;
  background:rgba(255,255,255,.94);color:var(--ink);border-radius:var(--r2);padding:9px 14px 9px 12px;
  box-shadow:0 6px 18px rgba(6,14,48,.18);backdrop-filter:blur(6px);
  -webkit-backdrop-filter:blur(6px);}
.jm-ha-chip svg{color:var(--tx3);flex:none;}
.jm-ha-chip span{font-size:12px;line-height:1.45;}
.jm-ha-chip b{display:block;font-size:14px;}
.jm-ha-covers{display:flex;align-items:center;justify-content:center;}
.jm-ha-cant-pg{left:190px;top:18px;transform:rotate(5deg);}
.jm-ha-cant-cv{position:absolute;left:40px;top:34px;line-height:0;transform:rotate(-4deg);
  box-shadow:0 2px 4px rgba(0,0,0,.2),0 24px 50px rgba(0,0,0,.38);}
.jm-ha-covers span{position:absolute;top:50%;left:50%;line-height:0;display:block;
  box-shadow:0 2px 4px rgba(0,0,0,.2),0 24px 50px rgba(0,0,0,.42);}
.jm-ha-covers .cv1{transform:translate(-128%,-46%) rotate(-9deg);}
.jm-ha-covers .cv3{transform:translate(28%,-46%) rotate(8deg);}
.jm-ha-covers .cv2{transform:translate(-50%,-50%);z-index:2;}
.jm-ha-steps{display:block;}
.jm-ha-card{position:absolute;background:#fff;border-radius:var(--r3);padding:14px 16px;color:var(--tx);
  box-shadow:0 2px 4px rgba(0,0,0,.14),0 18px 40px rgba(0,0,0,.32);}
.jm-ha-card em{display:block;font-style:normal;font-size:12px;font-weight:700;color:var(--teal);margin-bottom:8px;}
.jm-ha-card span{display:block;font-size:12px;color:var(--tx2);margin-top:8px;}
.jm-ha-card.s1{left:8px;top:14px;width:176px;transform:rotate(-3deg);}
.jm-ha-mini{height:150px;overflow:hidden;border:1px solid var(--ln2);border-radius:4px;position:relative;}
.jm-ha-mini::after{content:'';position:absolute;top:auto;right:0;bottom:0;left:0;height:56px;
  background:linear-gradient(rgba(255,255,255,0),#fff);}
.jm-ha-mini .jm-scorepage{max-width:none;width:100%;}
.jm-ha-card.s2{left:196px;top:60px;width:206px;z-index:2;}
.jm-ha-qty{display:flex;align-items:center;justify-content:space-between;border:1px solid var(--ln);
  border-radius:var(--pill);padding:6px;}
.jm-ha-qty i{font-style:normal;width:30px;height:30px;border-radius:50%;background:var(--paper);display:flex;
  align-items:center;justify-content:center;font-size:16px;color:var(--tx2);}
.jm-ha-qty b{font-size:24px;font-weight:700;}
.jm-ha-qty small{font-size:12px;font-weight:500;margin-left:2px;color:var(--tx2);font-family:'Pretendard Variable',Pretendard,sans-serif;}
.jm-ha-sum{display:flex;justify-content:space-between;align-items:baseline;margin-top:12px;
  border-top:1px solid var(--ln2);padding-top:10px;}
.jm-ha-sum span{margin:0;font-size:12px;}
.jm-ha-sum b{font-size:17px;}
.jm-ha-card.s3{left:250px;top:212px;width:232px;background:var(--lime);transform:rotate(2deg);}
.jm-ha-card.s3 em{color:var(--ink);}
.jm-ha-print{display:flex;align-items:center;gap:10px;color:var(--ink);}
.jm-ha-print span{margin:0;color:var(--ink);font-size:13px;font-weight:600;}
@media (max-width:1100px){.jm-ha{transform:scale(.86);transform-origin:center;}}


/* ── 분류 배너: 실제 곡집 표지 ── */
.jm-cathero-lines{position:absolute;top:0;right:0;bottom:0;left:0;pointer-events:none;}
.jm-cathero-lines i{position:absolute;left:0;right:0;height:1px;background:currentColor;opacity:.08;}
.jm-cathero[data-dark="1"] .jm-cathero-lines i{background:#fff;opacity:.09;}
.jm-cathero-covers{position:absolute;right:max(var(--pad),calc((100% - 1200px) / 2 + 64px));top:50%;
  transform:translateY(-42%);width:300px;height:200px;pointer-events:none;}
.jm-cathero[data-scene="staff"]{background:linear-gradient(160deg,#F5F8F8,#E9EFF0);color:var(--teal);}
.jm-cathero[data-scene="orch"]{background:linear-gradient(150deg,#22379A,#0F1A52);}
.jm-cathero[data-scene="choir"]{background:linear-gradient(150deg,#94223F,#56122A);}
.jm-cathero[data-scene="wave"]{background:linear-gradient(160deg,#EEF4F3,#DCE9E7);color:var(--teal);}
.jm-cathero[data-scene="keys"]{background:linear-gradient(160deg,#FBF3F5,#F1E2E7);color:var(--red);}
.jm-cathero-covers span{position:absolute;display:block;line-height:0;
  box-shadow:0 2px 4px rgba(0,0,0,.18),0 18px 40px rgba(0,0,0,.30);}
.jm-cathero-covers span[data-i="0"]{left:84px;top:-12px;z-index:3;}
.jm-cathero-covers span[data-i="1"]{left:0;top:16px;transform:rotate(-8deg);z-index:2;}
.jm-cathero-covers span[data-i="2"]{left:190px;top:18px;transform:rotate(7deg);z-index:1;}
@media (max-width:860px){.jm-cathero-covers{display:none;}}


/* ── 미리듣기 ── */
.jm-pv-synth{grid-column:1/-1;display:flex;align-items:flex-start;gap:8px;
  background:var(--paper);border-radius:var(--r2);padding:10px 13px;margin-bottom:2px;
  font-style:normal;font-size:var(--t-xs);color:var(--tx2);line-height:1.7;}
.jm-pv-synth svg{flex:none;margin-top:3px;color:var(--tx3);}
.jm-pv-synth b{color:var(--tx);font-weight:600;}
.jm-pv-play{display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:14px;
  padding:12px var(--s4);border-bottom:1px solid var(--ln);background:var(--paper);}
.jm-pv-pb{width:44px;height:44px;border-radius:50%;border:none;background:var(--lime);color:var(--ink);
  display:flex;align-items:center;justify-content:center;flex-shrink:0;transition:transform .15s;}
.jm-pv-pb:hover{transform:scale(1.05);}
.jm-pv-pi{min-width:0;}
.jm-pv-pt{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:7px;}
.jm-pv-pt b{font-size:13px;color:var(--tx);}
.jm-pv-pt span{font-size:12px;color:var(--tx3);}
.jm-pv-track{height:6px;border-radius:var(--pill);background:var(--ln);cursor:pointer;position:relative;overflow:hidden;}
.jm-pv-track i{position:absolute;left:0;top:0;bottom:0;background:var(--pt);border-radius:var(--pill);}
.jm-pv-pnote{font-style:normal;font-size:11px;color:var(--tx3);max-width:240px;line-height:1.5;}
.jm-pv-pnote b{color:var(--tx2);font-weight:600;}
/* 미리보기(넓게) + 들어보기(글자만큼) — 왼쪽 칸 폭 안에서만 나눕니다 */
.jm-dt-pvs{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;margin-top:var(--s2);}
.jm-dt-pvs .jm-dt-pv{margin:0!important;width:auto;min-width:0;max-width:none!important;padding:0 14px;
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.jm-dt-listen{padding:0 18px!important;background:var(--lime)!important;border-color:var(--lime)!important;color:var(--ink)!important;font-weight:700;}
.jm-bk-acts{display:flex;gap:6px;justify-content:center;}
.jm-bk-listen{display:inline-flex;align-items:center;gap:4px;}
@media (max-width:640px){
  .jm-pv-play{grid-template-columns:auto 1fr;}
  .jm-pv-pnote{grid-column:1 / -1;max-width:none;}
}


/* 곡집 수록곡 — 휴대폰에서는 표 대신 카드. 표를 그대로 두면 버튼이 화면 밖으로 밀려납니다 */
@media (max-width:640px){
  .jm-booktbl thead{display:none;}
  .jm-booktbl,.jm-booktbl tbody{display:block;width:100%;}
  .jm-booktbl tr{display:grid;grid-template-columns:30px minmax(0,1fr) auto;
    grid-template-areas:"ck ti ti" "ck me lv" "ck qt am" "ck ac ac";gap:8px 10px;
    padding:16px 0;border-bottom:1px solid var(--ln2);align-items:center;}
  .jm-booktbl td{border:0!important;padding:0!important;background:none!important;}
  .jm-booktbl td:nth-child(1){grid-area:ck;align-self:start;padding-top:2px!important;}
  .jm-booktbl td:nth-child(2){display:none;}
  .jm-booktbl td:nth-child(3){grid-area:ti;}
  .jm-booktbl td:nth-child(4){grid-area:me;font-size:12px;color:var(--tx2);}
  .jm-booktbl td:nth-child(5){grid-area:lv;font-size:12px;color:var(--tx2);text-align:right;}
  .jm-booktbl td:nth-child(6){grid-area:qt;text-align:left!important;}
  .jm-booktbl td:nth-child(7){grid-area:am;text-align:right;}
  .jm-booktbl td:nth-child(8){grid-area:ac;}
  .jm-booktbl .jm-bk-acts{justify-content:flex-start;}
  .jm-booktbl tr[data-on="1"]{background:var(--pt-tint);}
}


/* ── 관심 악보 ── */
.jm-wish{position:absolute;top:10px;right:10px;width:36px;height:36px;border-radius:50%;border:none;
  background:rgba(255,255,255,.92);color:var(--tx2);display:flex;align-items:center;justify-content:center;
  box-shadow:0 1px 3px rgba(0,0,0,.12);z-index:3;transition:transform .15s,color .15s;}
.jm-wish:hover{color:var(--red);transform:scale(1.06);}
.jm-wish[data-on="1"]{color:var(--red);}
.jm-wish-dt[data-on="1"]{color:var(--red)!important;border-color:#E9C9D2!important;background:var(--red-tint)!important;}
.jm-hd-ic{position:relative;}
.jm-toast-a{background:none!important;width:auto!important;border-radius:0!important;color:var(--lime)!important;
  font-weight:700;font-size:13px;text-decoration:underline;text-underline-offset:3px;padding:0 4px;}
.jm-wish-done{display:flex;align-items:center;gap:8px;background:var(--lime-soft);color:var(--ink);
  border-radius:var(--r2);padding:12px 16px;font-size:13px;margin-bottom:var(--s3);}
.jm-wish-done button{margin-left:auto;background:none;border:none;color:var(--pt);font-weight:700;
  text-decoration:underline;text-underline-offset:3px;}
.jm-wish-bar{display:flex;align-items:center;gap:14px;flex-wrap:wrap;padding:12px 0;
  border-top:1px solid var(--ink);border-bottom:1px solid var(--ln);}
.jm-wish-n{font-size:12px;color:var(--tx3);}
.jm-wish-q{display:flex;align-items:center;gap:6px;margin-left:auto;font-size:13px;color:var(--tx2);}
.jm-wish-q button{width:30px;height:30px;border-radius:50%;border:1px solid var(--ln);background:#fff;
  display:flex;align-items:center;justify-content:center;color:var(--tx2);}
.jm-wish-q b{min-width:30px;text-align:center;font-size:15px;color:var(--tx);}
.jm-wish-list{list-style:none;margin:0;padding:0;}
.jm-wish-list li{display:grid;grid-template-columns:28px 56px minmax(0,1fr) auto auto;gap:16px;align-items:center;
  padding:16px 0;border-bottom:1px solid var(--ln2);}
.jm-wish-list li[data-off="1"]{opacity:.55;}
.jm-wish-ck{margin:0!important;}
.jm-wish-cv{background:none;border:none;padding:0;line-height:0;}
.jm-wish-tx{min-width:0;display:flex;flex-direction:column;gap:2px;}
.jm-wish-tx>span{font-size:12px;color:var(--tx3);}
.jm-wish-st{display:flex;gap:6px;margin-top:4px;}
.jm-wish-st em{font-style:normal;font-size:11px;padding:2px 8px;border-radius:var(--pill);font-weight:600;}
.jm-wish-st em[data-k="off"]{background:#F1F1F3;color:var(--tx2);}
.jm-wish-st em[data-k="own"]{background:var(--teal-tint);color:var(--teal);}
.jm-wish-st em[data-k="pr"]{background:#FDF4E7;color:var(--warn);}
.jm-wish-pr{font-size:15px;color:var(--tx);text-align:right;white-space:nowrap;}
.jm-wish-pr small{display:block;font-size:11px;color:var(--tx3);font-weight:400;}
.jm-wish-a{display:flex;gap:6px;align-items:center;}
.jm-wish-a .jm-bt{display:inline-flex;align-items:center;gap:4px;}
.jm-wish-x{width:32px;height:32px;border-radius:50%;border:none;background:none;color:var(--tx3);
  display:flex;align-items:center;justify-content:center;}
.jm-wish-x:hover{background:var(--paper);color:var(--tx);}
@media (max-width:760px){
  .jm-wish-list li{grid-template-columns:24px 48px minmax(0,1fr) auto;
    grid-template-areas:"ck cv tx pr" "ac ac ac ac";row-gap:12px;}
  .jm-wish-ck{grid-area:ck;align-self:start;}
  .jm-wish-cv{grid-area:cv;align-self:start;}
  .jm-wish-tx{grid-area:tx;}
  .jm-wish-pr{grid-area:pr;align-self:start;}
  .jm-wish-a{grid-area:ac;flex-wrap:nowrap;justify-content:flex-end;}
  .jm-wish-a .jm-bt{padding:0 12px!important;}
  .jm-toast{left:16px;right:16px;transform:none;max-width:none;border-radius:var(--r3);}
  .jm-wish-q{margin-left:0;}
  .jm-wish-bar .jm-bt{width:100%;}
}

/* ══ 타이포그래피 · 표면 정리 (2026.11) ══
   웹 화면 글꼴은 Pretendard 하나. 명조(Noto Serif KR)는 곡집 표지 · 악보 그림 안에서만 씁니다.
   고정폭 글꼴은 주문번호 같은 코드에만 씁니다. */
/* 웹 화면의 제목은 모두 고딕(Pretendard)입니다. 명조는 올드해 보여 쓰지 않고,
   곡집 표지와 악보 그림 안에서만 씁니다 */
.jm-ttl h2,.jm-dt-h,.jm-sect h3,.jm-st-h h3,.jm-fail h2,.jm-done h3,.jm-me-card h3{
  font-weight:700;letter-spacing:-.035em;text-wrap:balance;}
.jm-hero-tx h1,.jm-cathero h2,.jm-collhero h2,.jm-bookhero h2,.jm-up-h b{
  font-family:'Pretendard Variable',Pretendard,sans-serif;text-wrap:balance;}
.jm-hero-tx h1{font-weight:800;letter-spacing:-.04em;line-height:1.2;}
.jm-cathero h2,.jm-collhero h2{font-weight:800;letter-spacing:-.04em;}
.jm-up-d{font-family:'Pretendard Variable',Pretendard,sans-serif!important;font-weight:800!important;letter-spacing:-.05em!important;}
.jm-sp-hot i,.jm-sp-hot em,.jm-srchtabs em,.jm-quick-g button em,.jm-now-n,.jm-now-r,.jm-up-tag,
.jm-hero-idx button,.jm-lg-tx em{font-family:inherit!important;font-variant-numeric:tabular-nums;}
.jm{font-variant-numeric:tabular-nums;}
.jm p{text-wrap:pretty;}
/* 한글은 낱말 중간에서 줄을 바꾸지 않습니다 */
.jm{word-break:keep-all;}
/* ══ 12/22 저녁 — 홈 A+ (.jp) · 숫자 칸(.jq) · 장바구니/주문서 두 칸(.jo) · 악보함 목록(.jl) ══ */
.jp button{background:none;border:0;padding:0;color:inherit;font:inherit;text-align:left;letter-spacing:inherit;}
.jp h1,.jp h2{font-weight:800;margin:0;color:inherit;word-break:keep-all;}
.jp h2{font-size:clamp(28px,3.1vw,40px);line-height:1.22;letter-spacing:-.045em;}
.jp em{font-style:normal;}
.jp ul,.jp ol{list-style:none;margin:0;padding:0;}
.jp-hero{background:var(--pt);color:#fff;}
.jp-hero :focus-visible{outline-color:var(--lime);}
.jp-hero-in{display:grid;grid-template-columns:minmax(0,.8fr) minmax(0,1.2fr);gap:clamp(28px,4vw,56px);align-items:center;padding-top:64px;padding-bottom:72px;}
.jp-ask h1{font-size:clamp(38px,3.95vw,56px);line-height:1.34;letter-spacing:-.05em;}
.jp-ask p{margin:28px 0 0;max-width:27em;font-size:16px;line-height:1.75;color:#D5DCF5;}
.jp-ph{display:block;}
.jp-row b,.jp-pick-t b,.jp-best-t b{display:-webkit-box!important;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere;}
.jp-row em i{font-style:normal;font-weight:700;color:var(--pt);margin-right:6px;}
.jp-sel{position:relative;display:inline-flex;align-items:center;gap:.08em;color:var(--lime);border-bottom:3px solid var(--lime);line-height:1.14;}
.jp-sel b{font-weight:800;}
.jp-sel svg{width:.5em;height:.5em;stroke-width:3;flex:none;}
.jp-sel select{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer;font-size:16px;}
.jp-sel:focus-within,.jp-num:focus-within{outline:2px solid var(--lime);outline-offset:6px;border-radius:4px;}
.jp-num{display:inline-block;border-bottom:3px solid var(--lime);line-height:1.14;margin-right:.04em;}
.jm .jp-num input:not([type="checkbox"]):not([type="radio"]){font-size:1em!important;}
.jp-num input{border:0;background:none;color:var(--lime);font:inherit;font-size:1em!important;letter-spacing:inherit;line-height:1.14;padding:0;text-align:center;outline:none!important;border-radius:0;}
.jp-res{background:#fff;color:var(--tx);border-radius:4px;padding:26px 28px 24px;min-width:0;}
.jp-res :focus-visible{outline-color:var(--pt);}
.jp-res-h{display:flex;justify-content:space-between;align-items:baseline;gap:16px;}
.jp-res-h b{font-size:19px;font-weight:800;letter-spacing:-.03em;}
.jp-res-h span{font-size:13px;color:var(--tx3);}
.jp-conds{display:flex;flex-wrap:wrap;gap:4px 20px;margin-top:18px;}
.jp .jp-conds button{min-height:40px;font-size:15px;font-weight:600;color:#fff;text-decoration:underline;text-decoration-color:rgba(255,255,255,.45);text-underline-offset:6px;}
.jp .jp-conds button:hover{color:var(--lime);text-decoration-color:var(--lime);}
.jp-res-b{display:grid;grid-template-columns:236px minmax(0,1fr);gap:24px;margin-top:18px;}
.jp .jp-cur-th{position:relative;display:block;width:100%;padding:22px 20px 58px;border-radius:4px;cursor:pointer;}
.jp-cur-th>span:last-child{position:absolute;left:0;right:0;bottom:0;min-height:42px;display:flex;align-items:center;justify-content:center;font-size:14px;font-weight:700;color:var(--tx);text-decoration:underline;text-underline-offset:5px;}
.jp-cur p{margin:12px 0 0;font-size:13px;line-height:1.65;color:var(--tx2);}
.jp-cur p b{display:block;font-size:13px;font-weight:700;color:var(--tx);letter-spacing:.01em;}
.jp-cur p span{display:block;}
.jp .jp-mth{flex:none;line-height:0;border-radius:2px;}
.jp-res li .jp-mth{display:none;}
.jp-res li{display:flex;align-items:center;gap:12px;border-top:1px solid var(--ln);}
.jp-res li:first-child{border-top:0;}
.jp-res li[data-on="1"] .jp-row b{color:var(--pt);}
.jp .jp-play{flex:none;width:40px;height:40px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:var(--pt-tint);color:var(--pt);transition:background .15s,color .15s;}
.jp .jp-play svg{fill:currentColor;margin-left:2px;}
.jp .jp-play:hover{background:var(--pt);color:#fff;}
.jp .jp-row{flex:1;min-width:0;padding:13px 0;}
.jp-row b{display:block;font-size:17px;font-weight:700;letter-spacing:-.03em;line-height:1.4;}
.jp-row em{display:block;font-size:13px;color:var(--tx3);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.jp-row strong{display:block;margin-top:2px;font-size:15px;font-weight:700;letter-spacing:-.02em;}
.jp .jp-all{width:100%;margin-top:14px;min-height:50px;background:var(--tx);color:#fff;text-align:center;font-weight:700;font-size:15px;border-radius:4px;}
.jp .jp-all:hover{background:var(--pt);}
.jp .jp-line-bt{min-height:44px;font-size:15px;font-weight:700;color:var(--pt);text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:5px;}
.jp .jp-line-bt:hover{text-decoration-thickness:2px;}
/* 절기 */
.jp-plan{padding:88px 0 0;}
.jp-plan>header{display:grid;grid-template-columns:auto 1fr auto;align-items:baseline;gap:8px 24px;}
.jp-plan dl{display:flex;flex-wrap:wrap;gap:4px 26px;margin:0;}
.jp-plan dl div{display:flex;gap:8px;font-size:16px;}
.jp-plan dt{color:var(--tx2);}
.jp-plan dd{margin:0;font-weight:700;color:var(--tx);}
.jp-picks{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,2.6fr);gap:32px;margin-top:20px;padding-top:26px;border-top:1px solid var(--ln);}
.jp-picks-h b{display:block;font-size:20px;font-weight:800;letter-spacing:-.03em;}
.jp-picks-h span{display:block;margin:6px 0 4px;font-size:14px;line-height:1.65;color:var(--tx2);}
.jp-picks ol{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 36px;}
.jp-picks li{display:flex;align-items:center;gap:18px;padding:14px 0;border-bottom:1px solid var(--ln);}
.jp-picks li:nth-last-child(-n+2){border-bottom:0;}
.jp .jp-pick-t{flex:1;min-width:0;}
.jp-pick-t b{display:block;font-size:18px;font-weight:700;letter-spacing:-.03em;line-height:1.4;}
.jp-pick-t em{display:block;font-size:13px;color:var(--tx3);}
.jp-pick-t strong{display:block;margin-top:3px;font-size:15px;font-weight:700;}
.jp-pick-t:hover b,.jp-best-t:hover b,.jp-books li button:hover b,.jp-row:hover b{color:var(--pt);}
.jp-ban{margin-top:88px;}
/* 새 곡 · 순위 */
.jp-new{padding-top:88px;padding-bottom:88px;}
.jp-new header,.jp-books header,.jp-best header{display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:baseline;gap:8px 24px;margin-bottom:30px;}
.jp-new header p,.jp-best header p{margin:0;font-size:15px;color:var(--tx2);}
.jp-cards{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:24px;}
.jp-cards .jm-card{height:100%;}
.jp-cards .jm-thumb{background:var(--tint)!important;}
/* 긴 곡명 — 띄어쓰기가 없어도 옆 칸으로 넘치지 않게, 카드는 두 줄까지 */
.jm-nm{overflow-wrap:anywhere;}
.jp-cards .jm-nm{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;}
.jp-cards .jm-nm{font-size:18px;font-weight:700;letter-spacing:-.03em;}
.jp-best{background:#E9EDF8;padding:80px 0 72px;}
.jp-best li{display:grid;grid-template-columns:64px 62px minmax(0,1fr) 56px auto 48px;align-items:center;gap:20px;padding:16px 0;border-top:1px solid #CFD7EA;}
.jp-best li:first-child{border-top:2px solid var(--tx);}
.jp-rk{font-size:46px;font-weight:800;letter-spacing:-.05em;line-height:1;color:var(--pt);}
.jp-best li:nth-child(n+4) .jp-rk{color:#7E8AA8;}
.jp-best-t b{display:block;font-size:clamp(19px,1.9vw,24px);font-weight:700;letter-spacing:-.04em;line-height:1.35;}
.jp-best-t em{display:block;margin-top:2px;font-size:14px;color:var(--tx2);}
.jp-mv{font-size:14px;font-weight:700;text-align:center;color:var(--tx3);}
.jp-mv[data-k="up"],.jp-mv[data-k="new"]{color:var(--red);}
.jp-mv[data-k="dn"]{color:var(--pt);}
.jp-best li strong{font-size:18px;font-weight:700;letter-spacing:-.02em;}
.jp .jp-best .jp-play{width:48px;height:48px;background:#fff;}
.jp .jp-best .jp-play:hover{background:var(--pt);}
.jp-best-note{margin:20px 0 0;font-size:13px;line-height:1.7;color:var(--tx2);}
/* 곡집 */
.jp-books{padding-top:88px;padding-bottom:112px;}
.jp-books header p{margin:0;font-size:16px;color:var(--tx2);}
.jp-books ul{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:28px;}
.jp-books li button{width:100%;}
.jp-books li button>span{display:block;}
.jp-books li button>span svg,.jp-books li button>span img{display:block;}
.jp-books li b{display:block;margin-top:18px;font-size:16px;font-weight:700;letter-spacing:-.03em;line-height:1.45;}
.jp-books li em{font-size:14px;color:var(--tx3);}
@media (max-width:900px){
  .jp-hero-in{grid-template-columns:minmax(0,1fr);padding-top:40px;padding-bottom:44px;gap:32px;}
  .jp-plan>header{grid-template-columns:minmax(0,1fr);gap:6px;}
  .jp-picks{grid-template-columns:minmax(0,1fr);gap:22px;}
  .jp-new header,.jp-books header,.jp-best header{grid-template-columns:minmax(0,1fr);gap:4px;margin-bottom:22px;}
  .jp-cards{grid-template-columns:repeat(2,minmax(0,1fr));gap:20px 14px;}
}
@media (max-width:640px){
  .jp-res{padding:22px 18px 18px;}
  .jp-ask p{margin-top:20px;font-size:15px;}
  .jp-plan{padding-top:60px;}
  .jp-cur{display:none;}
  .jp-res-b{grid-template-columns:minmax(0,1fr);margin-top:8px;}
  .jp-res li .jp-mth{display:block;}
  .jp-picks ol{grid-template-columns:minmax(0,1fr);}
  .jp-picks li:nth-last-child(2){border-bottom:1px solid var(--ln);}
  .jp-ban{margin-top:56px;}
  .jp-new{padding-top:56px;padding-bottom:56px;}
  .jp-best{padding:56px 0 48px;}
  .jp-best li{grid-template-columns:30px 48px minmax(0,1fr) 44px;gap:4px 12px;}
  .jp-best .jp-mth .jm-sth{width:48px!important;height:68px!important;}
  .jp-rk{font-size:28px;}
  .jp-best li .jp-mv{grid-column:1;grid-row:2;font-size:12px;}
  .jp-best li strong{grid-column:3;grid-row:2;font-size:16px;}
  .jp .jp-best .jp-play{grid-column:4;grid-row:1/3;width:44px;height:44px;}
  .jp-best .jp-mth{grid-row:1/3;grid-column:2;}
  .jp-books{padding-top:60px;padding-bottom:80px;}
  .jp-books header{display:block;}.jp-books header p{margin-top:8px;}
  .jp-books ul{grid-template-columns:repeat(2,minmax(0,1fr));gap:28px 18px;}
}
/* 숫자 칸 */
.jq{display:inline-flex;align-items:center;height:44px;border:1px solid var(--ln-i);border-radius:6px;background:#fff;overflow:hidden;}
.jm .jq button{width:40px;height:100%;border:0;background:none;color:var(--tx2);display:flex;align-items:center;justify-content:center;}
.jm .jq button:hover:not(:disabled){background:var(--pt-tint);color:var(--pt);}
.jm .jq button:disabled{color:#C3CCCD;cursor:default;}
.jq input{width:44px;height:100%;border:0;background:none;text-align:center;font:inherit;font-size:16px;font-weight:700;color:var(--tx);outline:none!important;}
.jq:focus-within{border-color:var(--pt);box-shadow:0 0 0 2px rgba(32,59,161,.18);}
.jq i{font-style:normal;font-size:14px;color:var(--tx3);margin-left:-6px;padding-right:4px;}
/* 장바구니 · 주문서 — 왼쪽 내용, 오른쪽에 따라오는 합계 */
.jo{display:grid;grid-template-columns:minmax(0,1fr) 340px;gap:56px;align-items:start;}
.jo .jm-sec:first-child{margin-top:0;}
.jo-bulk{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;padding:16px 20px;background:var(--pt-tint);border-radius:6px;}
.jo-bulk b{display:block;font-size:15px;font-weight:700;letter-spacing:-.02em;}
.jo-bulk span.jo-bulk-d{font-size:13px;color:var(--tx2);}
.jo-bulk-c{display:flex;gap:8px;align-items:center;}
.jm .jo-bulk-c>button{height:44px;padding:0 18px;border:0;border-radius:6px;background:var(--pt);color:#fff;font-size:14px;font-weight:700;}
.jm .jo-bulk-c>button:hover{background:var(--pt2);}
.jo-list{list-style:none;margin:0;padding:0;}
.jo-list li{display:grid;grid-template-columns:auto minmax(0,1fr) auto 104px 36px;gap:18px;align-items:center;padding:22px 0;border-bottom:1px solid var(--ln);}
.jo-th{background:none;border:0;padding:0;}
.jo-tx{min-width:0;}
.jm .jo-tx button{background:none;border:0;padding:0;text-align:left;font-size:17px;font-weight:700;letter-spacing:-.03em;color:var(--tx);line-height:1.4;}
.jm .jo-tx button:hover{color:var(--pt);text-decoration:underline;text-underline-offset:4px;}
.jo-tx span{display:block;margin-top:3px;font-size:13px;color:var(--tx3);}
.jo-list strong{text-align:right;font-size:17px;font-weight:700;letter-spacing:-.02em;}
.jm .jo-del{width:36px;height:36px;border:0;border-radius:50%;background:none;color:var(--tx3);display:flex;align-items:center;justify-content:center;}
.jm .jo-del:hover{background:var(--danger-tint);color:var(--danger);}
.jo-side{position:sticky;top:140px;border-top:2px solid var(--tx);padding-top:20px;}
.jo-side dl{margin:0;}
.jo-side dl div{display:flex;justify-content:space-between;padding:5px 0;font-size:15px;color:var(--tx2);}
.jo-side dd{margin:0;color:var(--tx);font-weight:600;}
.jo-tot{display:flex;justify-content:space-between;align-items:baseline;margin:14px 0 20px;padding-top:18px;border-top:1px solid var(--ln);}
.jo-tot span{font-size:15px;font-weight:700;}
.jo-tot b{font-size:30px;font-weight:800;letter-spacing:-.045em;color:var(--pt);}
.jm .jo-side .jm-bt{width:100%;min-height:56px;font-size:17px;font-weight:700;}
.jm .jo-more{display:block;width:100%;margin-top:8px;min-height:44px;background:none;border:0;font-size:14px;color:var(--tx2);text-decoration:underline;text-underline-offset:4px;}
.jo-note{margin:14px 0 0;font-size:13px;line-height:1.7;color:var(--tx3);}
.jo-need{margin:12px 0 0;font-size:14px;line-height:1.6;color:var(--tx2);text-align:center;}
/* 내 악보함 */
.jl{list-style:none;margin:20px 0 0;padding:0;border-top:2px solid var(--tx);}
.jl li{display:grid;grid-template-columns:24px auto minmax(0,1fr) auto auto;gap:18px;align-items:center;padding:20px 8px;border-bottom:1px solid var(--ln);}
.jl li[data-pick="1"]{background:var(--pt-tint);}
.jl input[type=checkbox],.jl-top input{width:20px;height:20px;accent-color:var(--pt);cursor:pointer;margin:0;}
.jl-tx{min-width:0;}
.jm .jl-tx button{background:none;border:0;padding:0;text-align:left;font-size:17px;font-weight:700;letter-spacing:-.03em;color:var(--tx);line-height:1.4;}
.jm .jl-tx button:hover{color:var(--pt);text-decoration:underline;text-underline-offset:4px;}
.jl-tx span{display:block;margin-top:3px;font-size:13px;color:var(--tx3);}
.jl-sub{display:flex;gap:4px;justify-content:flex-end;}
.jm .jl-sub a,.jm .jl-sub button{display:inline-flex;align-items:center;gap:6px;min-height:40px;padding:0 12px;border:0;border-radius:6px;background:none;color:var(--pt);font-size:14px;font-weight:600;text-decoration:none;white-space:nowrap;}
.jm .jl-sub a:hover,.jm .jl-sub button:hover{background:var(--pt-tint);}
.jl-dl{text-align:center;min-width:132px;}
.jm .jl-dl .jm-bt{width:100%;min-height:44px!important;font-size:15px!important;}
.jl-dl em{display:block;margin-top:5px;font-style:normal;font-size:12.5px;color:var(--tx3);}
.jl-top{display:flex;align-items:center;gap:12px;font-size:14px;color:var(--tx2);}
.jl-top label{display:flex;align-items:center;gap:10px;cursor:pointer;padding:0 8px;}
.jl-bar{position:sticky;bottom:16px;z-index:20;display:flex;align-items:center;justify-content:space-between;gap:20px;margin-top:20px;padding:16px 16px 16px 24px;background:var(--pt-deep);color:#fff;border-radius:8px;}
.jl-bar b{display:block;font-size:16px;font-weight:700;}
.jl-bar span{font-size:13.5px;color:#C9D2F0;}
.jm .jl-bar .jm-bt{background:var(--lime);border-color:var(--lime);color:var(--tx);flex:none;font-weight:700;}
/* 거래 화면 제목 — 왼쪽 내용과 같은 선에서 시작 */
.jm-page:has(.jo,.jl) .jm-ttl{text-align:left;margin-bottom:30px;}
.jm-page:has(.jo,.jl) .jm-ttl h2{font-size:clamp(28px,3vw,38px);font-weight:800;letter-spacing:-.045em;}
.jm-page:has(.jo,.jl) .jm-ttl p{font-size:15px;}
.jm-page:has(.jo,.jl) .jm-crumb{text-align:left;justify-content:flex-start;}
.jm-page:has(.jo) .jm-steps{justify-content:flex-start;gap:14px;font-size:14px;margin-bottom:34px;}
.jm-page:has(.jo) .jm-steps b{font-weight:700;}
.jo .jm-sec{font-size:18px;font-weight:700;letter-spacing:-.03em;}
.jo-list.is-read li{grid-template-columns:auto minmax(0,1fr) auto 104px;padding:16px 0;}
.jo-list.is-read b{font-size:16px;font-weight:700;letter-spacing:-.03em;}
.jo-list.is-read em{font-style:normal;font-size:15px;color:var(--tx2);}
.jo .jm-pays{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;}
.jm .jo .jm-pay{border-radius:6px;min-height:58px;padding:0 16px;font-size:15px;justify-content:flex-start;width:100%;}
@media (max-width:900px){
  .jo{grid-template-columns:minmax(0,1fr);gap:28px;}
  .jo-side{position:static;}
  .jl li{grid-template-columns:24px auto minmax(0,1fr) auto;}
  .jl-sub{grid-column:3/-1;grid-row:2;justify-content:flex-start;margin:-10px 0 0 -12px;}
}
@media (max-width:640px){
  .jo-list li{grid-template-columns:auto minmax(0,1fr) auto;gap:12px 14px;}
  .jm .jo-list .jo-del{grid-column:3;grid-row:1;justify-self:end;align-self:start;margin-right:-10px;}
  .jo-list.is-read li{grid-template-columns:auto minmax(0,1fr) auto;}
  .jo-list.is-read em{grid-column:3;grid-row:1;text-align:right;align-self:start;}
  .jo-list.is-read strong{grid-column:3;grid-row:1;align-self:end;}
  .jo .jm-pays{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;}
  .jm .jo .jm-pay{padding:0 12px;font-size:14px;}
  .jl-top label{white-space:nowrap;}
  .jo-list .jq{grid-column:1/3;grid-row:2;justify-self:start;}
  .jo-list strong{grid-column:3;grid-row:2;white-space:nowrap;}
  .jl li{grid-template-columns:24px auto minmax(0,1fr);gap:12px;padding:18px 0;}
  .jl-tx span{word-break:normal;}
  .jl-dl{grid-column:1/-1;}
  .jl-sub{grid-column:1/-1;grid-row:auto;margin:0;justify-content:center;}
  .jl-bar{flex-direction:column;align-items:stretch;padding:16px;}
}
/* ══ 12/22 A안 가시성 업그레이드(.jm-hx) — B(매거진형)의 구조 요소 ══
   기록: 12/22 전 A는 「신규 · 베스트 · 곡집」 작은 알약 라벨, 줄 없는 머리, 흰 바탕만, 순위 숫자 20px, 연한 D-day 상자 */
.jm-hx .jm-sect{margin:96px 0 28px;padding-bottom:18px;border-bottom:2px solid var(--tx);}
.jm-hx .jm-sect-l{gap:16px;}
.jm-hx .jm-sect h3{font-size:clamp(28px,3.2vw,40px);font-weight:800;letter-spacing:-1.8px;margin:0 0 6px;}
.jm-hx .jm-sect p{font-size:14px;}
.jm-hx .jm-card .jm-nm{font-size:17px;font-weight:700;letter-spacing:-.4px;}
/* 순위 — 띠 배경으로 섹션을 구획하고, 숫자를 크게 */
.jm-hx-band{margin:96px calc(50% - 50vw) 0;padding:1px calc(50vw - 50%) 72px;background:#EEF1FA;}
.jm-hx-band .jm-sect{margin-top:64px;}
.jm-hx-band .jm-best{background:#fff;border-top:0;border-radius:var(--r3);padding:6px 18px;box-shadow:var(--sh1);}
.jm-hx .jm-best li{padding:18px 8px;}
.jm-hx .jm-best li:last-child{border-bottom:0;}
.jm-hx .jm-best-r{width:56px;font-family:'Pretendard Variable',Pretendard,sans-serif;font-size:38px;font-weight:800;
  letter-spacing:-1.5px;color:#B9BECC;line-height:1;}
.jm-hx .jm-best-r[data-top="1"]{color:var(--pt);}
.jm-hx .jm-best-tx b{font-size:18px;font-weight:700;}
.jm-hx .jm-best-tx em{font-size:13px;}
.jm-hx .jm-best-p{font-size:17px;font-weight:800;}
/* 이번 절기 D-day — 화면에서 가장 크게 보일 한 점 */
.jm-hx .jm-up[data-tone="easter"]{background:var(--easter);border-color:var(--easter);}
.jm-hx .jm-up[data-tone="xmas"]{background:var(--red);border-color:var(--red);}
.jm-hx .jm-up .jm-up-d{color:var(--lime)!important;font-size:clamp(56px,7.4vw,104px);}
.jm-hx .jm-up .jm-up-tag{color:rgba(255,255,255,.82)!important;}
.jm-hx .jm-up-l b{color:#fff;font-size:clamp(20px,2.4vw,30px);}
.jm-hx .jm-up-l em{color:rgba(255,255,255,.84);}
.jm-hx .jm-up .jm-up-bt{background:#fff!important;color:var(--tx)!important;}
.jm-hx .jm-up .jm-up-bt:hover{background:var(--lime)!important;}
.jm-hx .jm-up-bg{opacity:.16;}
@media (max-width:720px){
  .jm-hx .jm-sect{margin-top:64px;}
  .jm-hx-band{margin-top:64px;padding-bottom:48px;}
  .jm-hx-band .jm-sect{margin-top:44px;}
  .jm-hx-band .jm-best{padding:2px 10px;}
  .jm-hx .jm-best-r{font-size:26px;width:auto;}
  .jm-hx .jm-best-tx b{font-size:16px;}
  .jm-hx .jm-best-p{font-size:15px;}
}
.jm-up-bg{opacity:.75;}
@media (max-width:640px){.jm-up-bg{display:none;}}

/* ══ 12/23 A안(배너형) 다듬기 — 구성은 그대로, 약한 곳만 ══
   기록 12/23 전: 배너 번호 01 · 02 · 03, 표지가 악보 제목을 가림, 휴대폰 배너에 그림 없음, 바로 찾기 34px 알약,
   절기 칸은 위아래로 쌓고 오른쪽이 빔, 순위 다섯 줄이 같은 크기, 듣기 버튼 9개가 모두 라임 */
/* 배너 — 그림을 키우고 이름표를 답니다 */
/* 배너 높이는 통이미지 규격과 같은 530px(태블릿 400px) — 달라지면 넘길 때 아래 화면이 출렁입니다 */
.jm-hero-in{padding-top:40px;padding-bottom:118px;grid-template-columns:minmax(0,1fr) minmax(0,1fr);}
.jm-hero-tx p{color:rgba(255,255,255,.86);}
.jm-hero-art{height:372px;}
.jm-ha{height:372px;max-width:536px;}
.jm-hero-img{height:auto;max-width:500px;max-height:372px;aspect-ratio:480/340;}
.jm-ha-cant-pg{left:226px;top:14px;width:250px;}
.jm-ha-cant-cv{left:30px;top:44px;}
.jm-ha-pg-a{left:226px;width:250px;}
.jm-ha-pg-b{left:58px;width:250px;}
.jm-ha-chip{right:0;bottom:14px;}
.jm-hero-ctl{align-items:flex-end;padding-bottom:26px;gap:40px;}
.jm-hero-tabs{display:flex;align-items:flex-start;gap:20px;flex:1;min-width:0;max-width:760px;}
.jm-hero-tabs button{flex:1 1 0;min-width:0;max-width:240px;background:none;border:0;padding:0 0 4px;text-align:left;color:rgba(255,255,255,.74);}
.jm-hero-tabs i{display:block;height:3px;margin-bottom:12px;background:rgba(255,255,255,.26);overflow:hidden;}
.jm-hero-tabs i em{display:block;height:100%;width:100%;background:var(--lime);transform-origin:left;}
.jm-hero-tabs i em[data-play="1"]{animation:jm-prog 6.5s linear forwards;}
.jm-hero-tabs b,.jm-hero-tabs span{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.jm-hero-tabs b{font-size:15px;font-weight:700;letter-spacing:-.02em;}
.jm-hero-tabs span{font-size:13px;margin-top:1px;opacity:.86;}
.jm-hero-tabs button[data-on="1"],.jm-hero-tabs button:hover{color:#fff;}
.jm-hero[data-tone="sky"] .jm-hero-tabs button{color:rgba(11,16,48,.7);}
.jm-hero[data-tone="sky"] .jm-hero-tabs button[data-on="1"],.jm-hero[data-tone="sky"] .jm-hero-tabs button:hover{color:var(--ink);}
.jm-hero[data-tone="sky"] .jm-hero-tabs i{background:rgba(11,16,48,.16);}
.jm-hero[data-tone="sky"] .jm-hero-tabs i em{background:var(--easter);}
.jm-hero-no{display:none;font-size:14px;color:rgba(255,255,255,.8);font-variant-numeric:tabular-nums;}
.jm-hero-no b{color:#fff;font-weight:800;}
.jm-hero[data-tone="sky"] .jm-hero-no,.jm-hero[data-tone="sky"] .jm-hero-no b{color:var(--ink);}
.jm-hero-arws .jm-arw{width:44px;height:44px;}
/* 바로 찾기 — 누르기 쉬운 크기로 */
.jm-quick{background:#fff;}
.jm-quick-in{padding-top:22px;padding-bottom:22px;gap:28px;}
.jm-quick-q{font-size:24px;font-weight:800;letter-spacing:-.03em;margin:0;}
.jm-quick-rows{gap:8px;}
.jm-quick-l{font-size:14px;font-weight:600;color:var(--tx2);width:32px;}
.jm-quick-g{gap:8px;}
.jm-quick-g svg:empty{display:none;}  /* 그림이 없는 새 절기는 글자만 */
.jm-quick-g button{min-height:46px;padding:0 17px;font-size:16px;font-weight:600;color:var(--tx);}
.jm-quick-g button[data-k="cond"]{font-weight:600;color:var(--tx);}
.jm-quick-g button em{font-family:inherit;font-size:13px;font-weight:600;color:var(--pt);}
.jm-quick-g button[data-k="more"]{border:0;padding:0 8px;color:var(--tx2);font-weight:600;}
/* 이번 절기 — 왼쪽 색 판(남은 날), 오른쪽 추천 곡. 가운데가 비지 않게 나란히 */
.jm-hx .jm-season{margin-top:56px;}
.jm-hx .jm-up{margin-top:0;}
.jm-hx .jm-up-l b span{white-space:nowrap;}
@media (min-width:901px){
  .jm-hx .jm-season[data-picks="1"]{display:grid;grid-template-columns:392px minmax(0,1fr);border:1px solid var(--ln);border-radius:var(--r3);overflow:hidden;}
  .jm-hx .jm-season[data-picks="1"] .jm-up{border:0;border-radius:0;height:100%;padding:0;box-shadow:none;}
  .jm-hx .jm-season[data-picks="1"] .jm-up-in{height:100%;flex-direction:column;align-items:flex-start;justify-content:space-between;gap:28px;padding:34px 34px 34px;}
  .jm-hx .jm-season[data-picks="1"] .jm-up-l{flex-direction:column;align-items:flex-start;gap:18px;}
  .jm .jm-hx .jm-season[data-picks="1"] .jm-up-d{font-size:188px;}
  .jm .jm-hx .jm-season[data-picks="1"] .jm-up-d[data-len="3"]{font-size:136px;}   /* 최대 140일 전부터 나옵니다 */
  .jm-hx .jm-season[data-picks="1"] .jm-up-bg{width:100%;height:70%;top:auto;}
  .jm-hx .jm-season[data-picks="1"] .jm-now{border:0;border-radius:0;box-shadow:none;}
  .jm-hx .jm-now[data-cols="1"] .jm-now-col{display:block;padding:30px 34px 26px;}
  .jm-hx .jm-now[data-cols="1"] .jm-now-h{display:flex;flex-direction:row;align-items:baseline;gap:12px;}
  .jm-hx .jm-now[data-cols="1"] .jm-now-list{margin-top:6px;}
}
.jm-up-k{display:block;font-size:30px;font-weight:800;letter-spacing:-.04em;line-height:1.2;color:#fff;}
.jm .jm-hx .jm-up-d{display:block;font-size:150px;line-height:.86;letter-spacing:-.065em;}
.jm-up-d i{font-style:normal;font-size:.3em;letter-spacing:-.04em;margin-left:.1em;color:#fff;}
.jm-up-w{display:block;font-size:18px;font-weight:600;line-height:1.6;color:#fff;}
.jm-hx .jm-now-h b{font-size:26px;font-weight:800;letter-spacing:-.04em;}
.jm-hx .jm-now-h span{font-size:15px;color:var(--tx2);}
.jm-hx .jm-now-lead{font-size:15px;margin-bottom:0;}
.jm-hx .jm-now-list li{grid-template-columns:54px minmax(0,1fr) auto auto;gap:18px;padding:11px 0;}
.jm-now-p{font-size:17px;font-weight:800;letter-spacing:-.02em;}
.jm-hx .jm-now-n{display:none;}
.jm-hx .jm-now-cv{overflow:visible;line-height:0;}
.jm-hx .jm-now-tx b{font-size:21px;font-weight:700;letter-spacing:-.035em;line-height:1.35;}
.jm-hx .jm-now-tx em{font-size:15px;color:var(--tx2);margin-top:2px;}
.jm-hx .jm-now-more{font-size:15px;padding-top:14px;}
/* 듣기 — 홈에서 라임은 배너 버튼 하나만. 목록의 듣기는 옅은 파랑 */
.jm-hx .jm-best-ls{background:var(--tint2,#E9EDFA);border-color:transparent;color:var(--pt);font-weight:700;}
.jm-hx .jm-best-ls:hover{background:var(--pt);color:#fff;filter:none;}
.jm-hx .jm-now-ls{min-height:40px;padding:0 16px!important;font-size:14px!important;}
/* 새 곡 · 곡집 바탕 */
.jm-gi{min-width:0;}
.jm-gi>*{height:100%;}
.jm-gi .jm-thumb{background:var(--tint)!important;}
.jm-hx .jm-gi .jm-nm{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:22px;font-weight:700;letter-spacing:-.04em;line-height:1.35;}
.jm-line{display:block;margin-top:4px;font-size:15px;color:var(--tx);}
.jm-hx .jm-gi .jm-sub{margin-top:6px;font-size:14px;color:var(--tx3);}
.jm-hx .jm-gi .jm-pr{font-size:20px;font-weight:800;}
.jm-hx .jm-book-c{background:var(--tint);}
.jm-hx .jm-book-c b{font-size:19px;font-weight:700;letter-spacing:-.035em;line-height:1.35;}
.jm-hx .jm-book-c em{font-size:15px;color:var(--tx2);}
.jm-hx .jm-sect h3{font-size:44px;}
.jm-hx .jm-sect p{font-size:16px;}
.jm-hx .jm-best-note{font-size:14px;color:var(--tx2);}
/* 순위 — 1위를 크게, 2~5위는 옆에. 칸 이름: k 순위 · th 그림 · tx 글 · f 가격과 버튼 */
.jm .jm-hx-band .jm-best{padding:0;overflow:hidden;}
.jm .jm-hx-band .jm-best li{display:grid;grid-template-columns:56px 58px minmax(0,1fr) auto;grid-template-areas:"k th tx f";align-items:center;gap:0 20px;padding:17px 28px;}
.jm-best-k{grid-area:k;display:block;text-align:center;}
.jm .jm-hx-band .jm-best-th{grid-area:th;line-height:0;}
.jm .jm-hx-band .jm-best-tx{grid-area:tx;min-width:0;}
.jm-best-ls svg{flex:none;}
.jm-best-f{grid-area:f;display:flex;align-items:center;gap:20px;}
.jm .jm-hx-band .jm-best-r{display:block;width:auto;font-size:44px;line-height:1;font-weight:800;letter-spacing:-.05em;color:var(--pt);text-align:center;}
.jm .jm-hx-band .jm-best-r[data-top="0"]{color:#8C97B8;}
.jm .jm-hx-band .jm-best-m{display:block;width:auto;margin-top:5px;font-size:13px;text-align:center;}
.jm .jm-hx-band .jm-best-tx b{font-size:21px;font-weight:700;letter-spacing:-.035em;line-height:1.35;}
.jm .jm-hx-band .jm-best-tx em{display:block;margin-top:2px;font-size:15px;color:var(--tx);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.jm .jm-hx-band .jm-best-tx .jm-best-bk{font-size:14px;color:var(--tx3);}
.jm .jm-hx-band .jm-best-p{width:auto;text-align:right;}
.jm-hx-band .jm-best-p b{display:block;font-size:18px;font-weight:800;letter-spacing:-.02em;}
.jm-hx-band .jm-best-p em{display:block;font-style:normal;font-size:13px;font-weight:600;color:var(--pt);}
.jm-hx .jm-best-ls,.jm-hx .jm-best-bt{font-size:15px;min-height:42px;padding:0 15px;}
.jm .jm-hx-band .jm-best li[data-first="1"]{grid-template-columns:auto minmax(0,1fr);grid-template-areas:"k th" "tx tx" "f f";align-content:space-between;gap:16px 0;padding:30px 34px;border:0;background:var(--tint);}
.jm-hx-band li[data-first="1"] .jm-best-k{align-self:start;text-align:left;}
.jm .jm-hx-band li[data-first="1"] .jm-best-r{font-size:104px;line-height:.86;text-align:left;}
.jm .jm-hx-band li[data-first="1"] .jm-best-m{margin-top:14px;font-size:16px;text-align:left;}
.jm .jm-hx-band li[data-first="1"] .jm-best-th{justify-self:end;width:216px;margin:0;}
.jm .jm-hx-band li[data-first="1"] .jm-best-tx b{font-size:30px;font-weight:800;letter-spacing:-.045em;}
.jm .jm-hx-band li[data-first="1"] .jm-best-tx em{font-size:16px;}
.jm .jm-hx-band li[data-first="1"] .jm-best-tx .jm-best-bk{color:var(--tx2);font-size:15px;}
.jm-hx-band li[data-first="1"] .jm-best-f{justify-content:space-between;}
.jm .jm-hx-band li[data-first="1"] .jm-best-p{text-align:left;}
.jm-hx-band li[data-first="1"] .jm-best-p b{font-size:24px;}
.jm-hx-band li[data-first="1"] .jm-best-p em{font-size:15px;}
.jm-hx-band li[data-first="1"] .jm-best-th svg{box-shadow:none;}
@media (min-width:901px){
  .jm .jm-hx-band .jm-best{display:grid;grid-template-columns:392px minmax(0,1fr);grid-template-rows:repeat(4,1fr);}
  .jm .jm-hx-band .jm-best li{grid-column:2;}
  .jm .jm-hx-band .jm-best li[data-first="1"]{grid-column:1;grid-row:1/-1;}
}
/* 아이패드 */
@media (min-width:761px) and (max-width:1100px){
  .jm .jm-hero-in{grid-template-columns:minmax(0,1.02fr) minmax(0,.98fr);padding-top:26px;padding-bottom:98px;}
  .jm .jm-hero-art{height:276px;}
  .jm .jm-hero-art>.jm-ha{flex:none;width:510px;max-width:none;}
}
@media (min-width:761px) and (max-width:900px){
  .jm .jm-hx-band .jm-best li[data-first="1"]{grid-template-columns:auto 200px minmax(0,1fr);grid-template-areas:"k th tx" "k th f";gap:12px 26px;}
}
/* 휴대폰 — 배너에 그림이 나오게, 옆으로 밀어 넘기게 */
@media (max-width:760px){
  .jm-hx .jm-book-c{align-self:stretch;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;}
  .jm-hx .jm-up{padding:0;}
  .jm .jm-hero-in{display:flex;flex-direction:column;align-items:stretch;gap:0;padding:26px var(--pad) 0;min-height:0;}
  .jm-hero-tx{display:contents;}
  .jm .jm-hero-tx h1{order:1;font-size:clamp(27px,7.8vw,34px);margin:0 0 10px;}
  .jm .jm-hero-tx p{order:2;font-size:15px;line-height:1.6;margin:0;max-width:none;}
  .jm .jm-hero-art{order:3;display:flex;height:232px;margin:12px 0 12px;}
  .jm .jm-hero-art>*{flex:none;width:510px;max-width:none;transform:scale(.6);transform-origin:center;}
  .jm .jm-hero-art>.jm-hero-img{width:100%;transform:none;}
  .jm .jm-ha-chip{transform:scale(1.25);transform-origin:right bottom;}
  .jm-hero-cta{order:4;align-self:stretch;}
  .jm-hero-tabs{display:none;}
  .jm-hero-no{display:block;}
  .jm .jm-hero-ctl{align-items:center;justify-content:space-between;padding:14px var(--pad) 14px;}
  .jm-quick-in{flex-direction:column;align-items:stretch;gap:12px;padding-top:20px;padding-bottom:20px;}
  .jm-quick-q{padding:0;}
  /* 12/24 — 줄이 내용만큼 넓어져 밀리지 않고 잘리던 것: 폭을 화면에 묶어야 그 안에서 밀립니다 */
  .jm .jm-quick-in{grid-template-columns:minmax(0,1fr);} .jm .jm-quick-rows{width:100%;max-width:100%;flex:none;}
  .jm-quick-r{margin-right:calc(var(--pad) * -1);padding-right:var(--pad);}
  .jm-quick-g button{min-height:44px;padding:0 15px;font-size:15px;}
  .jm-hx .jm-season{margin-top:36px;}
  .jm-hx .jm-up-in{padding:26px 22px;}
  .jm-hx .jm-up-l{flex-direction:column;align-items:flex-start;gap:14px;}
  .jm .jm-hx .jm-up-d{font-size:128px;}
  .jm-up-k{font-size:26px;}
  .jm-hx .jm-now-col{padding:22px 20px 20px;}
  .jm-hx .jm-now-ls{min-height:44px;}
  /* 머리 — 「전체 보기」를 제목 옆으로 */
  .jm-hx .jm-sect{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:start;gap:0 10px;margin:56px 0 20px;padding-bottom:14px;}
  .jm-hx .jm-sect h3{font-size:30px;}
  .jm-hx .jm-gi .jm-nm{font-size:20px;}
  .jm-hx .jm-sect-more{width:auto;justify-self:end;min-height:44px;padding:0 4px;border:0;background:none;}
  .jm .jm-hx-band .jm-best li{grid-template-columns:38px 58px minmax(0,1fr);grid-template-areas:"k th tx" "k th f";gap:8px 14px;padding:18px 16px;}
  .jm .jm-hx-band .jm-best-r{font-size:36px;}
  .jm .jm-hx-band .jm-best-tx b{font-size:20px;white-space:normal;}
  .jm-best-f{justify-content:space-between;gap:8px;}
  .jm .jm-hx-band .jm-best-p{text-align:left;}
  .jm .jm-hx-band .jm-best li[data-first="1"]{padding:24px 20px 20px;gap:14px 0;}
  .jm .jm-hx-band li[data-first="1"] .jm-best-r{font-size:92px;}
  .jm .jm-hx-band li[data-first="1"] .jm-best-th{width:176px;}
  .jm .jm-hx-band li[data-first="1"] .jm-best-tx b{font-size:27px;}
  .jm-hx .jm-best-ls,.jm-hx .jm-best-bt{min-height:44px;padding:0 13px;}
  .jm-hx .jm-now-list li{grid-template-columns:54px minmax(0,1fr) auto;gap:2px 14px;}
  .jm .jm-hx .jm-now-cv{grid-row:1/3;}
  .jm .jm-hx .jm-now-p{grid-column:2;grid-row:2;text-align:left;}
  .jm .jm-hx .jm-now-ls{grid-column:3;grid-row:1/3;}
}
  .jm-hx .jm-best li{padding:16px 14px;}
  .jm-hx-band .jm-best li[data-first="1"]{display:grid;grid-template-columns:44px 124px minmax(0,1fr);grid-template-areas:"r th tx" "m th p" "bt bt bt";background:var(--tint);padding:22px 16px 16px;column-gap:14px;}
  .jm-hx-band li[data-first="1"] .jm-best-r{font-size:46px;text-align:left;}
  .jm-hx-band li[data-first="1"] .jm-best-m{text-align:left;align-self:start;}
  .jm-hx-band li[data-first="1"] .jm-best-p{align-self:start;font-size:18px;}
  .jm-hx-band li[data-first="1"] .jm-best-th{width:124px;}
  .jm-hx-band li[data-first="1"] .jm-best-acts{margin-top:10px;}
  .jm-hx-band li[data-first="1"] .jm-best-acts button{flex:1;justify-content:center;}
  .jm-hx .jm-best li:not([data-first="1"]){grid-template-columns:24px 52px minmax(0,1fr) auto;}
  .jm-hx-band li[data-first="1"] .jm-best-tx b{font-size:19px;white-space:normal;}
}
/* ══ 악보 상세 — A 배너형 · B 매거진형 (12/23) ══ */
.jd-crumb{display:flex;align-items:center;flex-wrap:wrap;gap:6px;font-size:14px;color:var(--tx2);}
.jd-crumb button{background:none;border:0;padding:4px 0;font:inherit;color:inherit;}
.jd-crumb button:hover{text-decoration:underline;}
.jd-bt{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:50px;padding:0 20px;border-radius:99px;border:0;background:#fff;color:var(--tx);font-size:15px;font-weight:700;letter-spacing:-.02em;}
.jd-bt:hover{color:var(--pt);}
.jd-bt.is-lime{background:var(--lime);color:var(--ink);}
.jd-lead{margin:0 0 12px;font-size:19px;font-weight:600;line-height:1.7;letter-spacing:-.025em;color:var(--tx);}
.jd-p{margin:0 0 16px;font-size:16px;line-height:1.75;color:var(--tx2);}
.jd-coll{display:flex;align-items:center;gap:10px;width:100%;margin:0 0 12px;padding:14px 18px;border:0;border-radius:8px;background:var(--tint2,#E9EDFA);text-align:left;color:var(--tx);}
.jd-coll b{font-size:16px;} .jd-coll span{flex:1;font-size:14px;color:var(--tx2);}
/* 구매 칸 공통 — 안내 두 줄은 한 줄로 줄이고 수량 · 합계를 크게 */
.jd .jm-buy,.jd-b .jm-buy{background:none;border-radius:0;padding:0;}
.jd .jm-buy-h,.jd-b .jm-buy-h{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;}
.jd .jm-buy-h span,.jd-b .jm-buy-h span{font-size:17px;font-weight:700;letter-spacing:-.03em;margin:0;}
.jd .jm-buy-h b,.jd-b .jm-buy-h b{font-size:14px;}
.jd .jm-buy-presets button,.jd-b .jm-buy-presets button{min-height:44px;font-size:15px;}
.jd .jm-buy-total b{font-size:34px;font-weight:800;letter-spacing:-.04em;}
.jd .jm-buy-total span{font-size:15px;}
/* A */
.jd-a-top{background:var(--tint);padding:22px 0 56px;}
.jd-a-g{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.08fr);gap:48px;align-items:center;margin-top:14px;}
.jd-a-art{text-align:center;}
.jd .jd-a-th{display:block;width:min(100%,430px);margin:0 auto;padding:0;border:0;background:none;}
.jd-a-pv{display:flex;justify-content:center;gap:10px;margin-top:30px;flex-wrap:wrap;}
.jd-a-card{background:#fff;border-radius:14px;padding:32px 36px 34px;}
.jd-a-hd{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:40px;}
.jd-a-card h1{margin:8px 0 0;font-size:clamp(32px,3.6vw,50px);font-weight:800;line-height:1.18;letter-spacing:-.05em;color:var(--tx);overflow-wrap:anywhere;}
.jd-a-line{margin:10px 0 0;font-size:18px;font-weight:600;color:var(--tx);}
.jd-a-by{display:flex;flex-wrap:wrap;align-items:center;gap:6px 16px;margin:8px 0 22px;font-size:15px;color:var(--tx2);}
.jd-a-by>button:not(.jm-code){background:none;border:0;padding:4px 0;font:inherit;color:inherit;text-decoration:underline;text-decoration-color:rgba(18,41,45,.25);text-underline-offset:5px;}
.jd-a-card .jm-buy{border-top:2px solid var(--tx);padding-top:20px;}
.jd-a-facts{display:grid;grid-template-columns:repeat(var(--n),minmax(0,1fr));margin:0;border-bottom:1px solid var(--ln);}
.jd-a-facts div{padding:30px 0 28px 22px;border-left:1px solid var(--ln);}
.jd-a-facts div:first-child{padding-left:0;border-left:0;}
.jd-a-facts dt{font-size:14px;color:var(--tx2);}
.jd-a-facts dd{margin:4px 0 0;font-size:23px;font-weight:800;letter-spacing:-.04em;color:var(--tx);}
.jd-a-two{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:56px;padding:56px 0 8px;}
.jd-a h2{margin:0 0 20px;font-size:27px;font-weight:800;letter-spacing:-.045em;color:var(--tx);}
.jd .jm-rng,.jd-b .jm-rng{margin:0;padding:0;border:0;}
.jd .jm-rng-h b,.jd-b .jm-rng-h b{font-size:16px;} .jd .jm-rng-h span,.jd-b .jm-rng-h span{font-size:13px;}
.jd .jm-rng-r,.jd-b .jm-rng-r{grid-template-columns:72px 1fr 104px;padding:9px 0;}
.jd .jm-rng-p,.jd-b .jm-rng-p{font-size:16px;font-weight:600;color:var(--tx);} .jd .jm-rng-v,.jd-b .jm-rng-v{font-size:15px;}
.jd .jm-rng-bar,.jd-b .jm-rng-bar{height:12px;border-radius:6px;} .jd .jm-rng-bar i,.jd-b .jm-rng-bar i{border-radius:6px;}
.jd-q{margin:26px 0 20px;padding:0;font-size:19px;font-weight:600;line-height:1.7;letter-spacing:-.03em;color:var(--tx);}
.jd-q cite{display:block;margin-top:6px;font-style:normal;font-size:14px;font-weight:500;color:var(--tx2);}
.jd-says{padding:48px 0 0;} .jd-says>div{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:20px;}
.jd-says figure{margin:0;padding:24px 26px;border-radius:10px;background:#F3F5FB;} .jd-says p{margin:0 0 12px;font-size:16px;line-height:1.75;} .jd-says figcaption{font-size:14px;color:var(--tx2);}
.jd-a-use{margin-top:80px;padding:64px 0 72px;background:#E9EDF8;}
.jd-a-use dl{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:32px;margin:26px 0 22px;padding-top:26px;border-top:2px solid var(--tx);}
.jd-a-use dt{font-size:18px;font-weight:700;letter-spacing:-.03em;} .jd-a-use dd{margin:8px 0 0;font-size:15px;line-height:1.75;color:var(--tx2);}
.jd-a-use .jm-assure,.jd-b-use .jm-assure{display:flex;flex-wrap:wrap;gap:8px 28px;margin:0;font-size:15px;}
.jd-a-use .jm-assure li,.jd-b-use .jm-assure li{font-size:15px;margin:0;}
/* B */
.jd-b .jd-b-hero{min-height:0;} .jd-b-hero .jx-hero-in{padding-top:30px;padding-bottom:52px;min-height:500px;display:flex;flex-direction:column;align-items:flex-start;}
.jd-b-hero .jd-crumb{color:rgba(255,255,255,.8);}
.jd-b .jd-b-t{max-width:760px;margin:auto 0 0;padding-top:34px;font-weight:900;letter-spacing:-.065em;line-height:1.04;color:var(--lime);overflow-wrap:anywhere;text-wrap:balance;}
.jd-b-t[data-len="s"]{font-size:clamp(68px,11vw,158px);} .jd-b-t[data-len="m"]{font-size:clamp(54px,8.4vw,118px);} .jd-b-t[data-len="l"]{font-size:clamp(42px,5.8vw,80px);} .jd-b-t[data-len="x"]{font-size:clamp(32px,4vw,54px);}
.jd-b-by{display:flex;flex-wrap:wrap;gap:4px 18px;margin:20px 0 24px;font-size:19px;font-weight:600;color:#fff;}
.jd-b-by button{background:none;border:0;padding:0;font:inherit;color:inherit;text-decoration:underline;text-decoration-color:rgba(255,255,255,.45);text-underline-offset:6px;}
.jd-b-hero .jm-code{margin-top:20px;}
.jd-b-buy{background:var(--lime);color:var(--ink);padding:26px 0 24px;}
.jd-b-buy .jm-buy{display:grid;grid-template-columns:auto minmax(0,1fr) auto;grid-template-areas:"h total acts" "qty total acts" "note note note";gap:10px 32px;align-items:center;}
.jd-b-buy .jm-buy-h{grid-area:h;margin:0;} .jd-b-buy .jm-buy-h span{font-size:22px;font-weight:800;letter-spacing:-.045em;color:var(--ink);} .jd-b-buy .jm-buy-h b{color:var(--ink);}
.jd-b-buy .jm-buy-qty{grid-area:qty;margin:0;} .jd-b-buy .jm-buy-min{grid-column:1/-1;}
.jd-b-buy .jm-buy-total{grid-area:total;flex-direction:column;align-items:flex-end;gap:0;margin:0;padding:0;border:0;}
.jd-b-buy .jm-buy-total span{font-size:15px;color:var(--ink);} .jd-b-buy .jm-buy-total b{font-size:46px;font-weight:900;letter-spacing:-.055em;line-height:1.1;}
.jd-b-buy .jm-acts{grid-area:acts;margin:0;}
.jd-b-buy .jm-buy-note{grid-area:note;margin:4px 0 0;padding:0;background:none;font-size:14px;color:var(--ink);} .jd-b-buy .jm-buy-note b{color:var(--ink);font-weight:700;}
.jd-b-buy .jm-qty{background:#fff;} .jd-b-buy .jm-buy-presets button{background:transparent;border-color:rgba(11,16,48,.35);color:var(--ink);} .jd-b-buy .jm-buy-presets button[data-on="1"]{background:var(--ink);border-color:var(--ink);color:#fff;}
.jd-b-buy .jm-bt-main{background:var(--ink)!important;border-color:var(--ink)!important;color:var(--lime)!important;}
.jd-b-facts{display:grid;grid-template-columns:repeat(var(--n),minmax(0,1fr));margin:0;}
.jd-b-facts div{padding:22px 0 30px;} .jd-b-facts dt{font-size:14px;color:var(--tx2);} .jd-b-facts dd{margin:6px 0 0;font-size:clamp(22px,2.7vw,36px);font-weight:900;letter-spacing:-.055em;color:var(--pt);}
.jd-b-two{display:grid;grid-template-columns:1.1fr .9fr;gap:64px;padding-top:34px;border-top:1px solid var(--ink);}
.jd-b .jd-b-feat .jx-feat-in{padding-top:64px;padding-bottom:64px;}
.jd-b-say{margin:22px 0 0;max-width:560px;font-size:16px;line-height:1.8;color:rgba(255,255,255,.86);} .jd-b-say b{display:block;color:var(--lime);font-size:14px;}
.jd-b-more{display:inline-flex;align-items:center;gap:6px;min-height:48px;margin-top:18px;padding:0;background:none;border:0;font-size:18px;font-weight:800;letter-spacing:-.03em;color:var(--pt);}
.jd-b-use dl{margin:0 0 26px;} .jd-b-use dl div{display:grid;grid-template-columns:minmax(0,.8fr) minmax(0,1fr);gap:32px;padding:26px 0;border-bottom:1px solid var(--ink);}
.jd-b-use dt{font-size:26px;font-weight:800;letter-spacing:-.05em;line-height:1.35;} .jd-b-use dd{margin:0;font-size:16px;line-height:1.8;color:var(--tx2);} .jd-b-use .jm-prac{margin-top:22px;}
.jd-b-feat .jx-feat-tx{max-width:860px;} .jd-b-feat .jx-feat-in{padding-top:72px;padding-bottom:72px;}
/* 홈 추천 블록 왼쪽 — 남은 날 대신 컬렉션 소개 (12/24) */
.jm .jm-upc{position:relative;display:flex;align-items:flex-start;width:100%;min-height:480px;border:0;padding:0;overflow:hidden;text-align:left;color:#fff;font-family:inherit;cursor:pointer;background:linear-gradient(150deg,var(--c1),var(--c2));border-radius:0;}
.jm-upc-tx{position:relative;z-index:2;display:block;width:100%;padding:34px 34px 0;} .jm-upc-tx em{display:block;font-style:normal;font-size:16px;font-weight:600;color:var(--lime);} .jm-upc-tx b{display:block;margin-top:8px;font-size:54px;font-weight:900;letter-spacing:-.06em;line-height:1.08;word-break:keep-all;text-wrap:balance;} .jm-upc-tx b[data-len="l"]{font-size:42px;} .jm-upc-tx i{display:block;margin-top:14px;font-style:normal;font-size:17px;line-height:1.6;color:rgba(255,255,255,.94);word-break:keep-all;} .jm-upc-tx u{display:inline-flex;align-items:center;gap:4px;margin-top:20px;min-height:46px;padding:0 16px 0 20px;border-radius:99px;background:#fff;color:var(--ink);text-decoration:none;font-size:16px;font-weight:700;} .jm-upc:hover u{background:var(--lime);}
.jm-upc .ca-card-pg svg{display:block;width:100%;height:auto;} .jm-upc .ca-card-pg>span{width:168px;} .jm-upc .ca-card-pg>span:nth-child(n){top:auto;} .jm-upc .ca-card-pg>span:nth-child(1){right:208px;bottom:-176px;} .jm-upc .ca-card-pg>span:nth-child(2){right:116px;bottom:-138px;} .jm-upc .ca-card-pg>span:nth-child(3){right:24px;bottom:-100px;} .jm-upc .ca-card-pg>span:only-child{right:24px;bottom:-100px;}
.jm-season:not([data-picks="1"]) .jm-upc{border-radius:var(--r3);}
@media (max-width:900px){ .jm .jm-upc{min-height:390px;border-radius:var(--r3) var(--r3) 0 0;} .jm-upc-tx{padding:26px 22px 0;} .jm-upc-tx b{font-size:44px;} .jm-upc-tx b[data-len="l"]{font-size:36px;} .jm-upc-tx i{font-size:16px;} .jm-upc .ca-card-pg>span{width:128px;} .jm-upc .ca-card-pg>span:nth-child(1){right:176px;bottom:-128px;} .jm-upc .ca-card-pg>span:nth-child(2){right:100px;bottom:-102px;} .jm-upc .ca-card-pg>span:nth-child(3){right:22px;bottom:-76px;} }
/* ── A 악보 상세 (12/24 오후) — 흰 바탕에 왼쪽 악보, 오른쪽 설명과 구매, 그 아래 정보 ── */
.da :is(.ca-bt,.da-by>button,.da-coll,.da-pg,.da-rel button){font-family:inherit;cursor:pointer;}
.da-top{padding:10px 0 44px;background:#fff;}
.da-g{display:grid;grid-template-columns:452px minmax(0,1fr);grid-template-areas:"cr cr" "pg tx" "pg mo" "pg bx" "in in";grid-template-rows:auto auto auto 1fr auto;column-gap:60px;reading-flow:grid-rows;}
.da-cr{grid-area:cr;display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;} .jm .da-top .jd-crumb{color:var(--tx2);}
.da .da-pg{grid-area:pg;align-self:start;width:100%;margin:0;padding:0;border:0;background:none;} .da-pg>*{border-radius:4px;overflow:hidden;box-shadow:0 0 0 1px rgba(20,26,52,.06),0 14px 34px rgba(20,26,52,.15);transition:transform .25s;} .da-pg:hover>*{transform:translateY(-5px);} .da-pg .jm-sth{width:100%!important;height:auto!important;display:block;} .da-pg svg{display:block;width:100%;height:auto;}
.da-tx{grid-area:tx;min-width:0;} .da-bd{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;margin-bottom:8px;}
.jm .da-tx h1{margin:0;font-weight:800;letter-spacing:-.055em;line-height:1.16;color:var(--ink);word-break:keep-all;overflow-wrap:anywhere;text-wrap:balance;font-size:clamp(36px,3.7vw,52px);} .jm .da-tx h1[data-len="m"]{font-size:clamp(32px,3.2vw,46px);} .jm .da-tx h1[data-len="l"]{font-size:clamp(27px,2.7vw,37px);letter-spacing:-.045em;line-height:1.24;}
.jm .da-by{display:flex;flex-wrap:wrap;gap:0 20px;align-items:center;margin:6px 0 0;font-size:16px;}
.da .da-by>button{min-height:30px;padding:0;font-size:16px;border:0;background:none;color:var(--ink);font-weight:600;text-align:left;} .da-by>button span,.da-one{margin-right:3px;font-weight:400;color:var(--tx2);} .da .da-by>button:hover{color:var(--pt);text-decoration:underline;text-underline-offset:5px;}
.da-more-tx{grid-area:mo;min-width:0;} .jm .da-desc{margin:8px 0 0;font-size:17px;line-height:1.7;color:var(--tx);word-break:keep-all;}
.da-spec{margin:12px 0 0;border-top:2px solid var(--ink);border-bottom:1px solid var(--ln);} .da-spec dl{display:grid;grid-template-columns:repeat(var(--n,3),minmax(0,1fr));margin:0;} .da-spec dl+dl{border-top:1px solid var(--ln);}
.da-spec dl>div{padding:11px 12px 12px 20px;border-left:1px solid var(--ln);min-width:0;} .da-spec dl>div:first-child{padding-left:0;border-left:0;} .da-spec dt{font-size:14px;color:var(--tx2);} .da-spec dd{margin:1px 0 0;font-size:25px;font-weight:800;letter-spacing:-.045em;line-height:1.25;color:var(--ink);overflow-wrap:anywhere;}
.da-spec dl[data-top="0"]>div{display:flex;flex-wrap:wrap;align-items:baseline;gap:0 9px;padding-top:9px;padding-bottom:10px;} .da-spec dl[data-top="0"] dd{margin:0;font-size:17px;font-weight:700;letter-spacing:-.03em;}
.da-code{display:inline-flex;} .da .da-code .jm-code,.da .da-bd .jm-bd{margin:0;} .da-code .jm-code>:first-child:not(svg):not(:only-child){display:none;}
.da-acts{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin-top:12px;}
.da .ca-bt{display:inline-flex;align-items:center;justify-content:center;gap:9px;min-height:50px;padding:0 24px;border-radius:99px;border:1px solid #C9CFDC;background:#fff;color:var(--ink);font-size:16px;font-weight:700;} .da .ca-bt:hover{border-color:var(--ink);} .da .ca-bt.is-main{background:var(--lime);border-color:var(--lime);color:var(--ink);} .ca-bt em{font-style:normal;font-weight:500;font-variant-numeric:tabular-nums;}
.da-box{grid-area:bx;align-self:start;min-width:0;margin-top:16px;border-radius:16px;padding:18px 24px 20px;background:#F4F6FB;color:var(--tx);} .da-box .jm-qty,.da-box .jm-buy-presets button:not([data-on="1"]),.da-box .jm-acts .jm-bt:not(.jm-bt-main){background:#fff;}
.da-box .jm-buy{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:0 24px;align-items:center;}
.da-box .jm-buy>*{grid-column:1/-1;} .jm .da-box .jm-buy-h{margin:0;} .jm .da-box .jm-buy-h span{font-size:19px;font-weight:800;letter-spacing:-.045em;color:var(--ink);} .da-box .jm-buy-h b{font-weight:400;color:var(--tx2);}
.da-box .jm-buy-qty{margin:10px 0 0;} .da-box .jm-qty{height:46px;} .da-box .jm-qty button{width:38px;height:38px;} .da-box .jm-qty>span{min-width:34px;font-size:18px;font-weight:700;text-align:center;}
.jm .da-box .jm-buy-note{margin:9px 0 0;padding:0;background:none;font-size:13.5px;line-height:1.6;color:var(--tx2);} .da-box .jm-buy-min{margin:9px 0 0;}
.da-box .jm-buy .jm-buy-total{grid-column:1;display:block;margin:10px 0 0;padding:0;border:0;} .da-box .jm-buy-total span{display:block;font-size:14px;color:var(--tx2);} .jm .da-box .jm-buy-total b{display:block;font-size:31px;line-height:1.2;}
.da-box .jm-buy .jm-acts{grid-column:2;display:flex;gap:8px;margin:12px 0 0;} .da-box .jm-acts .jm-bt{flex:none;width:auto;min-height:54px;margin:0;padding:0 22px;} .da-box .jm-acts .jm-bt-main{order:2;padding:0 32px;font-size:17px;} .da-box .jm-acts .jm-wish-dt{order:0;width:54px;padding:0;justify-content:center;} .da-box .jm-acts .jm-bt:not(.jm-bt-main):not(.jm-wish-dt){order:1;}
.da-info{grid-area:in;min-width:0;margin-top:48px;} .da-info:empty{display:none;}
.da-colls{display:grid;grid-template-columns:minmax(0,1fr);gap:14px;margin:0;} .da-colls[data-n="2"]{grid-template-columns:repeat(2,minmax(0,1fr));}
.da .da-coll{display:flex;align-items:center;gap:18px;width:100%;height:auto;margin:0;padding:16px 20px 16px 16px;border:1px solid var(--ln);border-radius:14px;text-align:left;color:var(--tx);background:#fff;} .da .da-coll:hover{border-color:var(--ink);} .da-coll::before{content:'';flex:none;width:52px;height:52px;border-radius:10px;background:linear-gradient(135deg,var(--c1),var(--c2));} .da-coll>span{flex:1;min-width:0;} .da-coll i{font-style:normal;font-size:14px;color:var(--tx2);} .da-coll b{margin-left:8px;font-size:18px;font-weight:800;letter-spacing:-.04em;color:var(--ink);} .da-coll em{display:block;margin-top:3px;font-style:normal;font-size:15px;line-height:1.6;color:var(--tx2);word-break:keep-all;} .da-coll svg{flex:none;color:var(--tx3);}
.da-two{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:56px 64px;} .da-colls+.da-two{padding-top:56px;} .da-two>section:last-child:nth-child(odd){grid-column:1/-1;} .jm .da-two h2{margin:0 0 18px;font-size:clamp(23px,2.2vw,28px);font-weight:800;letter-spacing:-.05em;color:var(--ink);}
.da .da-info .jm-rng-h b{display:none;} .da .da-info .jm-rng-h{justify-content:flex-start;}
.da-rel{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:44px 64px;padding-top:64px;padding-bottom:12px;} .da-rel[data-n="1"]{grid-template-columns:minmax(0,1fr);}
.da-rel header{display:flex;align-items:center;justify-content:space-between;gap:12px;padding-bottom:10px;border-bottom:1px solid var(--ink);} .jm .da-rel h2{margin:0;font-size:20px;font-weight:800;letter-spacing:-.045em;line-height:1.35;color:var(--ink);word-break:keep-all;}
.da .da-rel header button{display:inline-flex;align-items:center;gap:2px;flex:none;min-height:44px;padding:0;border:0;background:none;font-size:14px;color:var(--tx2);} .da .da-rel header button:hover{color:var(--pt);}
.da-rel ul{margin:0;padding:0;list-style:none;} .da-rel li{display:flex;align-items:center;gap:14px;border-bottom:1px solid var(--ln);} .da-rel li i{flex:none;font-style:normal;font-size:15px;font-weight:600;color:var(--ink);font-variant-numeric:tabular-nums;}
.da .da-rel-t{flex:1;min-width:0;min-height:68px;padding:11px 0;border:0;background:none;text-align:left;} .da-rel-t b{display:block;font-size:17px;font-weight:700;letter-spacing:-.035em;line-height:1.4;color:var(--ink);word-break:keep-all;} .da-rel-t span{display:block;font-size:14px;line-height:1.5;color:var(--tx2);} .da .da-rel-t:hover b{color:var(--pt);text-decoration:underline;text-underline-offset:4px;}
.da .da-rel-p{flex:none;display:flex;align-items:center;justify-content:center;width:44px;height:44px;padding:0;border:1px solid var(--ln);border-radius:50%;background:#fff;color:var(--ink);} .da .da-rel-p:hover{border-color:var(--ink);}
.da-tip{margin:22px 0 0;padding:20px 24px;border-radius:14px;background:#F4F6FB;} .jm .da-tip p{margin:0;font-size:17px;font-weight:600;line-height:1.7;letter-spacing:-.025em;color:var(--tx);word-break:keep-all;} .da-tip cite{display:block;margin-top:5px;font-style:normal;font-size:14px;color:var(--tx2);}
.da-prep>*{margin:0 0 12px!important;} .da .da-prep .jm-ly-open{min-height:48px;font-size:15px;} .da-prep .jm-dt-sku{display:none;}
.da-says{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(300px,100%),1fr));gap:26px 64px;} .da-say{margin:0;} .jm .da-say p{margin:0;font-size:17px;line-height:1.8;color:var(--tx);word-break:keep-all;} .da-say figcaption{margin-top:6px;font-size:15px;color:var(--tx2);}
@media (max-width:1180px){ .da-g{grid-template-columns:340px minmax(0,1fr);column-gap:38px;} .da-box .jm-buy .jm-buy-total{grid-column:1/-1;display:flex;align-items:baseline;justify-content:space-between;} .da-box .jm-buy .jm-acts{grid-column:1/-1;} .da-box .jm-acts .jm-bt-main{flex:1;} }
@media (max-width:860px){
  .da-top{padding:12px 0 0;} .da-g{grid-template-columns:min(36%,230px) minmax(0,1fr);grid-template-areas:"cr cr" "pg tx" "mo mo" "in in" "bx bx";grid-template-rows:auto;column-gap:18px;} .da-cr{margin-bottom:8px;} .da-tx{align-self:center;} .da-bd{margin-bottom:8px;}
  .jm .da-tx h1,.jm .da-tx h1[data-len]{font-size:clamp(25px,6.6vw,42px);} .jm .da-tx h1[data-len="l"]{font-size:clamp(21px,5.2vw,32px);} .jm .da-by{display:block;margin-top:6px;} .da .da-by>button{display:block;min-height:30px;font-size:15px;line-height:1.35;} .da-one{font-size:15px;} .jm .da-desc{margin-top:18px;font-size:16px;} .da-acts{margin-top:16px;} .da .ca-bt{flex:1 1 auto;padding:0 14px;}
  .da-spec dl>div{padding:12px 8px 13px 14px;} .da-spec dd{font-size:clamp(19px,5.6vw,25px);} .da-spec dl[data-top="0"]>div{display:block;padding-top:10px;padding-bottom:11px;}
  .da-box{margin:40px calc(var(--pad) * -1) 0;border-radius:0;padding:24px var(--pad) 26px;} .da-info{margin-top:28px;}
  .da-colls,.da-colls[data-n="2"],.da-two,.da-rel{grid-template-columns:minmax(0,1fr);} .da-rel{gap:36px;padding-top:48px;padding-bottom:0;} .da-two{gap:44px;} .da-colls+.da-two{padding-top:40px;}
}
/* ── A 컬렉션 — 중앙아트의 제안 (12/24) ── */
.ca,.ca-card{--c1:#2A47B8;--c2:#141F5E;--ac:#2A47B8;}
.ca[data-tone="plain"],.ca-card[data-tone="plain"]{--c1:#46546F;--c2:#1C2434;--ac:#46546F;}
.ca[data-tone="dawn"],.ca-card[data-tone="dawn"]{--c1:#2A7FC9;--c2:#124A84;--ac:#1C67A8;}
.ca[data-tone="passion"],.ca-card[data-tone="passion"]{--c1:#A3294C;--c2:#4A0F22;--ac:#8F2240;}
.ca[data-tone="green"],.ca-card[data-tone="green"]{--c1:#2F7D56;--c2:#143C2A;--ac:#256A47;}
.ca[data-tone="advent"],.ca-card[data-tone="advent"]{--c1:#6A45A8;--c2:#2E1A52;--ac:#5A3894;}
.ca[data-tone="christmas"],.ca-card[data-tone="christmas"]{--c1:#C12C3C;--c2:#6E0F1C;--ac:#A82231;}
.ca[data-tone="harvest"],.ca-card[data-tone="harvest"]{--c1:#B8741F;--c2:#6A3C0B;--ac:#8F5410;}
.ca button{font:inherit;cursor:pointer;}
.ca-hero{background:linear-gradient(115deg,var(--c1),var(--c2));color:#fff;overflow:hidden;}
.ca-hero-in{max-width:1200px;margin:0 auto;padding:0 var(--pad);min-height:500px;display:grid;grid-template-columns:minmax(0,1fr) 560px;gap:48px;}
.ca-hero-tx{align-self:center;padding:52px 0;}
.jm .ca .jm-crumb,.jm .ca .jm-crumb button{color:rgba(255,255,255,.8);} .jm .ca .jm-crumb{margin-bottom:26px;}
.jm .ca-by{display:flex;flex-wrap:wrap;align-items:center;gap:8px 14px;margin:0 0 12px;font-size:18px;font-weight:600;color:#fff;} .ca-by b{font-weight:700;color:var(--lime);}
.jm .ca-hero h1{margin:0;font-size:clamp(44px,6.6vw,92px);font-weight:900;letter-spacing:-.06em;line-height:1.06;color:#fff;word-break:keep-all;text-wrap:balance;} .jm .ca-hero h1[data-len="l"]{font-size:clamp(38px,5vw,68px);}
.jm .ca-lead{margin:20px 0 0;max-width:440px;font-size:18px;line-height:1.7;color:rgba(255,255,255,.92);word-break:keep-all;}
.ca-acts{display:flex;flex-wrap:wrap;gap:10px;margin-top:32px;}
.ca .ca-bt{display:inline-flex;align-items:center;gap:9px;min-height:54px;padding:0 26px;border-radius:99px;border:1.5px solid rgba(255,255,255,.6);background:none;color:#fff;font-size:16px;font-weight:700;} .ca .ca-bt:hover{background:rgba(255,255,255,.14);}
.ca .ca-bt.is-main{background:var(--lime);border-color:var(--lime);color:var(--ink);} .ca .ca-bt.is-main:hover{filter:brightness(1.05);}
.ca-steps{position:relative;align-self:stretch;}
.ca-steps>span{position:absolute;width:200px;background:#fff;box-shadow:0 18px 44px rgba(0,0,0,.3);border-radius:3px;overflow:hidden;}
.ca-steps .jm-sth,.ca-card-pg .jm-sth{width:100%!important;height:auto!important;display:block;} .ca-steps svg,.ca-card-pg svg{display:block;width:100%;height:auto;}
.ca-steps>span:nth-child(1){left:0;top:276px;} .ca-steps>span:nth-child(2){left:120px;top:196px;} .ca-steps>span:nth-child(3){left:240px;top:116px;} .ca-steps>span:nth-child(4){left:360px;top:36px;}
.ca-steps[data-n="5"]>span{width:176px;} .ca-steps[data-n="5"]>span:nth-child(n){left:calc((var(--i,0)) * 96px);}
.ca-steps[data-n="5"]>span:nth-child(1){--i:0;top:300px;} .ca-steps[data-n="5"]>span:nth-child(2){--i:1;top:234px;} .ca-steps[data-n="5"]>span:nth-child(3){--i:2;top:168px;} .ca-steps[data-n="5"]>span:nth-child(4){--i:3;top:102px;} .ca-steps[data-n="5"]>span:nth-child(5){--i:4;top:36px;}
.ca-steps[data-n="3"]>span{width:220px;} .ca-steps[data-n="3"]>span:nth-child(1){left:20px;top:256px;} .ca-steps[data-n="3"]>span:nth-child(2){left:180px;top:150px;} .ca-steps[data-n="3"]>span:nth-child(3){left:340px;top:44px;}
.ca-steps[data-n="2"]>span{width:240px;} .ca-steps[data-n="2"]>span:nth-child(1){left:60px;top:200px;} .ca-steps[data-n="2"]>span:nth-child(2){left:270px;top:70px;} .ca-steps[data-n="1"]>span{width:290px;left:180px;top:60px;}
.ca-body{display:grid;grid-template-columns:minmax(0,1fr) 344px;gap:72px;padding-top:72px;padding-bottom:110px;}
.jm .ca-say{margin:0 0 56px;font-size:clamp(23px,2.5vw,32px);font-weight:700;letter-spacing:-.045em;line-height:1.5;color:var(--ink);word-break:keep-all;text-wrap:pretty;}
.ca-list{list-style:none;margin:0;padding:0;}
.ca-list>li{position:relative;display:grid;grid-template-columns:216px minmax(0,1fr);gap:0 34px;padding-bottom:52px;}
.ca-list[data-flow="1"]>li{padding-left:34px;} .ca-list[data-flow="1"]>li::before{content:'';position:absolute;left:7px;top:14px;bottom:-14px;width:2px;background:var(--ln);} .ca-list[data-flow="1"]>li:last-child::before{display:none;}
.ca-list[data-flow="1"]>li::after{content:'';position:absolute;left:0;top:7px;width:16px;height:16px;border-radius:50%;background:var(--ac);box-shadow:0 0 0 5px #fff;}
.jm .ca-when{grid-column:1/-1;margin:0 0 16px;font-size:19px;font-weight:800;letter-spacing:-.03em;line-height:30px;color:var(--ac);}
.ca .ca-th{display:flex;align-items:center;justify-content:center;height:236px;border:0;border-radius:16px;background:var(--tint);padding:0;overflow:hidden;}
.ca-tx{align-self:center;min-width:0;} .jm .ca-tx h2{margin:0;font-size:clamp(23px,2.3vw,30px);line-height:1.25;} .ca .ca-tx h2 button{border:0;background:none;padding:0;text-align:left;font-weight:800;letter-spacing:-.05em;color:var(--ink);overflow-wrap:anywhere;} .ca .ca-tx h2 button:hover{color:var(--ac);}
.jm .ca-spec{margin:5px 0 0;font-size:15px;color:var(--tx2);} .jm .ca-why{margin:14px 0 0;font-size:17px;line-height:1.7;color:var(--tx);word-break:keep-all;}
.ca-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:18px;} .ca .ca-row button{display:inline-flex;align-items:center;gap:7px;min-height:44px;padding:0 18px;border:1px solid var(--ln);border-radius:99px;background:#fff;font-size:15px;font-weight:600;color:var(--tx);} .ca .ca-row button[data-listen]{border-color:transparent;background:#EEF1FA;color:var(--pt);} .ca .ca-row button:hover{border-color:var(--ac);color:var(--ac);} .ca-row span{margin-left:6px;font-size:15px;color:var(--tx2);}
.ca-list[data-many="1"]>li{grid-template-columns:132px minmax(0,1fr);gap:0 24px;padding-bottom:32px;} .ca-list[data-many="1"] .ca-th{height:150px;} .ca-list[data-many="1"] .ca-th>*{transform:scale(.62);} .ca-list[data-many="1"] .ca-why{font-size:16px;margin-top:8px;}
.ca-box{position:sticky;top:96px;border:1px solid var(--ln);border-radius:20px;padding:26px 24px 24px;background:#fff;box-shadow:0 10px 34px rgba(16,20,40,.07);} .ca-side{min-width:0;}
.jm .ca-box h3{margin:0 0 16px;font-size:22px;font-weight:800;letter-spacing:-.045em;color:var(--ink);}
.ca-q{display:flex;align-items:center;justify-content:space-between;padding-bottom:16px;font-size:15px;color:var(--tx2);} .ca-q .jm-qty input{width:48px;border:0;background:none;text-align:center;font:inherit;font-size:17px;font-weight:700;color:var(--ink);padding:0;}
.ca-box ul{list-style:none;margin:0;padding:6px 0;max-height:max(168px,calc(100vh - 420px));overflow-y:auto;border-top:1px solid var(--ln2);border-bottom:1px solid var(--ln2);} .ca-box li{display:flex;align-items:flex-start;gap:10px;font-size:15px;} .ca-box li label{flex:1;min-width:0;display:flex;align-items:flex-start;gap:10px;padding:10px 0;cursor:pointer;color:var(--tx);line-height:1.4;} .ca-box li input{flex:none;width:19px;height:19px;margin:1px 0 0;accent-color:var(--ac);} .ca-box li em{display:block;font-style:normal;font-size:13px;color:var(--tx3);} .ca-box li b{flex:none;padding:10px 0;font-weight:600;line-height:1.4;font-variant-numeric:tabular-nums;color:var(--tx);} .ca-box li[data-on="0"] :is(label,b){color:var(--tx3);} .ca-box li[data-on="0"] b{text-decoration:line-through;}
.jm .ca-sum{display:flex;align-items:baseline;justify-content:space-between;margin:18px 0 16px;font-size:15px;color:var(--tx2);} .ca-sum b{font-size:27px;font-weight:800;letter-spacing:-.04em;color:var(--ink);font-variant-numeric:tabular-nums;}
.ca .ca-add{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;min-height:56px;border:0;border-radius:99px;background:var(--pt);color:#fff;font-size:17px;font-weight:700;} .ca .ca-add:hover:not(:disabled){background:var(--pt2);} .ca .ca-add:disabled{background:#E3E6EE;color:#7A8090;cursor:default;} .ca .ca-add[data-done="1"]{background:var(--ink);}
.ca-who{display:flex;gap:26px;align-items:center;margin:0 0 56px;padding:26px 28px;border-radius:16px;background:#F4F6FB;} .ca-who img{flex:none;width:124px;height:124px;border-radius:14px;object-fit:cover;} .jm .ca-who h2{margin:0;font-size:25px;font-weight:800;letter-spacing:-.045em;color:var(--ink);} .ca-who h2 span{margin-left:9px;font-size:15px;font-weight:600;letter-spacing:-.02em;color:var(--tx2);} .jm .ca-who p{margin:7px 0 0;font-size:16.5px;line-height:1.7;color:var(--tx);word-break:keep-all;} .ca .ca-who button,.ca .ca-more-h button{display:inline-flex;align-items:center;gap:3px;min-height:44px;margin-top:6px;border:0;background:none;padding:0;font-size:16px;font-weight:700;color:var(--ac);} .ca .ca-who button:hover,.ca .ca-more-h button:hover{text-decoration:underline;text-underline-offset:5px;}
.ca-list[data-flow="1"]>li[data-head="0"]::after,.ca-list[data-flow="1"]>li[data-none="1"]::after{width:8px;height:8px;left:4px;} .ca-list>li:has(+li[data-head="0"]){padding-bottom:28px;}
.ca-more-h{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-bottom:28px;} .jm .ca .ca-more-h h2{margin:0;} .ca .ca-more-h button{margin:0;color:var(--pt);}
.jm .ci{padding:26px 0 110px;} .jm .ci .jm-crumb,.jm .ci .jm-crumb button{color:var(--tx2);} .jm .ci h1{margin:0;font-size:clamp(44px,6vw,80px);font-weight:900;letter-spacing:-.06em;line-height:1.1;color:var(--ink);} .jm .ci-lead{margin:12px 0 40px;font-size:18px;color:var(--tx2);} .ci-tabs{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 24px;} .ci .ci-tabs button{min-height:44px;padding:0 20px;border:1px solid var(--ln);border-radius:99px;background:#fff;font-size:16px;font-weight:600;color:var(--tx);} .ci .ci-tabs button[aria-pressed="true"]{background:var(--ink);border-color:var(--ink);color:#fff;} .ci-none{padding:60px 0;font-size:17px;color:var(--tx2);}
.ca .ci-more{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;min-height:60px;margin-top:18px;border:1px solid var(--ln);border-radius:99px;background:#fff;font-size:17px;font-weight:700;color:var(--ink);} .ci-more span{font-size:15px;font-weight:500;color:var(--tx2);} .ca .ci-more:hover{border-color:var(--ink);}
.ca-more{background:#F4F6FB;padding:76px 0 96px;} .jm .ca-more h2{margin:0 0 28px;font-size:clamp(27px,3vw,38px);font-weight:800;letter-spacing:-.055em;color:var(--ink);}
.ca-cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px;}
.ca .ca-card{position:relative;display:flex;align-items:flex-start;height:360px;border:0;border-radius:20px;padding:0;overflow:hidden;text-align:left;color:#fff;background:linear-gradient(140deg,var(--c1),var(--c2));}
.ca-card-tx{position:relative;z-index:2;display:block;padding:28px 28px 0;} .ca-card-tx{width:100%;} .ca-card-tx b{display:block;font-size:29px;font-weight:800;letter-spacing:-.05em;line-height:1.2;} .ca-card-tx i{display:block;font-style:normal;margin-top:10px;font-size:15px;line-height:1.6;color:rgba(255,255,255,.9);word-break:keep-all;} .ca-card-tx em{display:block;font-style:normal;margin-top:10px;font-size:14px;font-weight:700;color:var(--lime);}
.ca-card-pg>span{position:absolute;width:128px;background:#fff;box-shadow:0 10px 26px rgba(0,0,0,.28);border-radius:2px;overflow:hidden;transition:transform .25s;} .ca-card-pg>span:nth-child(1){right:172px;top:262px;} .ca-card-pg>span:nth-child(2){right:98px;top:230px;} .ca-card-pg>span:nth-child(3){right:24px;top:198px;} .ca-card:hover .ca-card-pg>span{transform:translateY(-8px);}
@media (prefers-reduced-motion:reduce){.ca-card-pg>span{transition:none;}}
@media (max-width:1180px){ .ca-hero-in{grid-template-columns:minmax(0,1fr) 440px;gap:24px;} .ca-steps{transform:scale(.8);transform-origin:0 100%;width:560px;} .ca-body{grid-template-columns:minmax(0,1fr) 310px;gap:40px;} .ca-list>li{grid-template-columns:170px minmax(0,1fr);gap:0 24px;} .ca .ca-th{height:196px;} }
@media (max-width:900px){
  .ca-hero-in{display:block;min-height:0;padding-bottom:0;} .ca-hero-tx{padding:26px 0 0;} .jm .ca .jm-crumb{margin-bottom:18px;} .jm .ca-by{font-size:16px;} .jm .ca-lead{font-size:16px;margin-top:14px;max-width:none;} .ca-acts{margin-top:24px;}
  .ca-steps{transform:none;width:auto;height:176px;margin:30px 0 0;} .jm .ca-steps[data-n]>span:nth-child(n){width:30%;max-width:150px;left:calc((100% - min(30%,150px)) * var(--k,0));top:calc(84px - 28px * var(--s,0));}
  .ca-steps>span:nth-child(1){--k:0;--s:0;} .ca-steps>span:nth-child(2){--k:.333;--s:1;} .ca-steps>span:nth-child(3){--k:.667;--s:2;} .ca-steps>span:nth-child(4){--k:1;--s:3;} .ca-steps[data-n="5"]>span:nth-child(2){--k:.25;} .ca-steps[data-n="5"]>span:nth-child(3){--k:.5;--s:1.6;} .ca-steps[data-n="5"]>span:nth-child(4){--k:.75;--s:2.3;} .ca-steps[data-n="5"]>span:nth-child(5){--k:1;--s:3;} .ca-steps[data-n="3"]>span:nth-child(2){--k:.5;} .ca-steps[data-n="3"]>span:nth-child(3){--k:1;} .ca-steps[data-n="2"]>span:nth-child(1){--k:.2;} .ca-steps[data-n="2"]>span:nth-child(2){--k:.8;} .ca-steps[data-n="1"]>span:nth-child(1){--k:.5;--s:1;}
  .ca-body{display:block;padding-top:44px;padding-bottom:64px;} .jm .ca-say{margin-bottom:40px;font-size:22px;} .ca-list>li{padding-bottom:44px;} .ca-side{margin-top:4px;} .ca-box{position:static;} .ca-box ul{max-height:none;}
  .ca-who{margin-bottom:40px;padding:22px 20px;gap:18px;} .ca-who img{width:92px;height:92px;} .jm .ci{padding-bottom:64px;} .jm .ci-lead{font-size:16px;margin-bottom:28px;}
  .ca-more{padding:52px 0 64px;} .ca-cards{grid-template-columns:repeat(2,minmax(0,1fr));}
}
@media (max-width:620px){
  .ca-list>li,.ca-list[data-many="1"]>li{grid-template-columns:104px minmax(0,1fr);gap:0 16px;} .ca-list[data-flow="1"]>li{padding-left:26px;} .ca .ca-th,.ca-list[data-many="1"] .ca-th{height:128px;border-radius:12px;align-self:start;} .ca-list .ca-th>*,.ca-list[data-many="1"] .ca-th>*{transform:scale(.5);}
  .ca-tx{display:contents;} .ca-tx h2{grid-column:2;align-self:end;} .jm .ca-tx h2{font-size:22px;} .ca-list>li{grid-template-rows:auto auto auto auto auto;} .ca .ca-th{grid-row:2/4;} .jm .ca-spec{grid-column:2;align-self:start;} .jm .ca-why{grid-column:1/-1;margin-top:14px;font-size:16px;} .ca-row{grid-column:1/-1;margin-top:14px;}
  /* 휴대폰 모음 — 모두 같은 낮은 줄(글은 왼쪽, 악보는 오른쪽)로 길이를 줄입니다 */
  .ca .ci-cards>.ca-card.ca-card{height:184px;} .ci-cards .ca-card .ca-card-tx{padding:22px 0 0 22px;max-width:63%;} .ci-cards .ca-card b{font-size:23px;} .ci-cards .ca-card i{font-size:14px;margin-top:6px;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;} .ci-cards .ca-card em{margin-top:6px;} .ca .ci-cards .ca-card-pg>span:nth-child(n){display:none;} .ca .ci-cards .ca-card-pg>span:last-child{display:block;width:104px;right:18px;top:60px;}
  .ca .ca-bt{flex:1 1 auto;justify-content:center;padding:0 16px;} .ca-cards{grid-template-columns:minmax(0,1fr);} .ca .ca-card{height:300px;} .ca-who[data-photo="1"]{flex-direction:column;align-items:flex-start;} .ca-more-h{flex-wrap:wrap;gap:4px 16px;} .ca-card-pg>span:nth-child(1){top:216px;} .ca-card-pg>span:nth-child(2){top:186px;} .ca-card-pg>span:nth-child(3){top:156px;}
}
/* ── 곡집 상세 ── */
.bk .jm-qty input{width:46px;border:0;background:none;text-align:center;font:inherit;font-weight:600;font-size:16px;color:var(--ink);padding:0;-moz-appearance:textfield;outline-offset:3px;} .bk .jm-qty-sm input{width:36px;}
.bk .jm-hero-k{display:none;}
.bk-t{display:flex;align-items:center;gap:18px;} .bk .bk-th{flex:none;padding:0;border:0;background:none;line-height:0;}
.bk-t>span{min-width:0;} .bk .jm-booktitle{display:block;font-size:21px;font-weight:700;letter-spacing:-.035em;line-height:1.35;text-align:left;overflow-wrap:anywhere;}
.bk-t em{display:block;font-style:normal;font-size:15px;color:var(--tx);} .bk-t i{display:block;font-style:normal;font-size:13px;color:var(--tx3);}
.bk .jm-booktbl th:nth-child(4),.bk .jm-booktbl th:nth-child(5),.bk .jm-booktbl td:nth-child(4),.bk .jm-booktbl td:nth-child(5){display:none;}
.bk .jm-booktbl td{font-size:16px;} .bk .jm-booktbl .jm-bk-acts button,.bk .jm-qty-add{min-height:42px;font-size:15px;}
.bk .jm-bookhero h2{font-size:clamp(34px,4.4vw,58px);font-weight:800;letter-spacing:-.055em;line-height:1.14;} .bk .jm-bookhero p{font-size:17px;line-height:1.75;}
.bk .jm-sect h3{font-size:36px;font-weight:800;letter-spacing:-.05em;} .bk .jm-sect p{font-size:16px;}
.bk[data-v="a"] .jm-bookhero{background:var(--tint);}
/* B — 파란 표지 · 라임 곡집명 · 큰 글자 목록 */
.bk[data-v="b"] .jm-bookhero{background:var(--pt);overflow:hidden;}
.bk[data-v="b"] .jm-bookhero-in{grid-template-columns:minmax(0,1fr) auto;min-height:420px;} .bk[data-v="b"] .jm-bookhero-art{order:2;transform:rotate(5deg) scale(1.35);transform-origin:center;margin-right:52px;}
.bk[data-v="b"] .jm-bookhero h2{font-size:clamp(44px,7vw,100px);font-weight:900;letter-spacing:-.065em;line-height:1.04;color:var(--lime);text-wrap:balance;}
.bk[data-v="b"] .jm-bookhero p,.bk[data-v="b"] .jm-crumb,.bk[data-v="b"] .jm-crumb button{color:#fff;}
.bk[data-v="b"] .jm-bk-bt{background:var(--lime);color:var(--ink);} .bk[data-v="b"] .jm-bk-link{background:transparent;color:#fff;border-color:rgba(255,255,255,.55);}
.bk[data-v="b"] .jm-booktbl td{border-bottom:1px solid var(--ink);padding-top:20px;padding-bottom:20px;} .bk[data-v="b"] .jm-booktbl th{border-top:3px solid var(--ink);}
.bk[data-v="b"] .jm-booktitle{font-size:clamp(21px,2.7vw,36px);font-weight:900;letter-spacing:-.06em;line-height:1.2;} .bk[data-v="b"] .jm-sect h3{font-size:44px;font-weight:900;}
/* C — 회색 바닥 위의 둥근 색 카드와 재생 목록 */
.bk[data-v="c"] .jm-bookhero{background:none;padding:22px 24px 0;} .bk[data-v="c"] .jm-bookhero-in{max-width:1152px;border-radius:28px;padding:44px 48px;background:linear-gradient(125deg,var(--b),var(--a) 55%,var(--c) 140%);}
.bk[data-v="c"] .jm-bookhero h2,.bk[data-v="c"] .jm-bookhero p,.bk[data-v="c"] .jm-crumb,.bk[data-v="c"] .jm-crumb button{color:#fff;} .bk[data-v="c"] .jm-bookhero h2{font-weight:900;}
.bk[data-v="c"] .jm-bk-bt{background:var(--lime);color:var(--ink);} .bk[data-v="c"] .jm-bk-link{background:rgba(255,255,255,.16);color:#fff;border-color:transparent;}
.bk[data-v="c"] .jm-booktbl{background:#fff;border-radius:22px;border-collapse:separate;border-spacing:0;padding:8px 14px 14px;} .bk[data-v="c"] .jm-booktbl th{border-top:0;background:none;} .bk[data-v="c"] .jm-sect{border-bottom:0;padding-bottom:0;margin-bottom:16px;}
@media (max-width:760px){
  .jm .bk .jm-bookhero-in{grid-template-columns:108px minmax(0,1fr);gap:20px;align-items:start;padding-top:26px;padding-bottom:28px;} .jm .bk .jm-bookhero-art svg{width:108px;}
  .jm .bk .jm-bookhero h2{font-size:28px;} .jm .bk .jm-bookhero p{font-size:15px;margin-bottom:14px;} .jm .bk .jm-bookhero-a{gap:8px;} .bk .jm-bk-bt,.bk .jm-bk-link{white-space:nowrap;}
  .jm .bk[data-v="b"] .jm-bookhero-in{grid-template-columns:minmax(0,1fr);} .jm .bk[data-v="b"] .jm-bookhero-art svg{width:190px;} .jm .bk[data-v="b"] .jm-bookhero h2{font-size:46px;}
  .bk .jm-booktbl tr{grid-template-columns:30px minmax(0,1fr) auto;grid-template-areas:"ck ti ti" "ck ac qt" "ck am am";} .bk .jm-booktbl tr[data-on="0"] td:nth-child(7){display:none;}
  .bk .jm-booktbl td{font-size:15px;} .bk .bk-t{gap:14px;} .bk .jm-booktitle{font-size:19px;} .bk .jm-sect h3{font-size:27px;}
  .bk[data-v="b"] .jm-bookhero-in{grid-template-columns:minmax(0,1fr);min-height:0;} .bk[data-v="b"] .jm-bookhero-art{transform:rotate(4deg);margin:10px 0 14px;}
  .bk[data-v="c"] .jm-bookhero{padding:14px 16px 0;} .bk[data-v="c"] .jm-bookhero-in{padding:26px 22px;border-radius:22px;} .bk[data-v="c"] .jm-booktbl{padding:4px 14px;}
}
/* C — 구매를 첫 화면으로 */
.jc-dt2-chips{grid-template-columns:repeat(var(--n,6),minmax(0,1fr));}
.jc-dt-info-g{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:40px;} .jc-dt-info .jm-rng{margin:0;padding:0;border:0;} .jc-dt-info .jm-prac{margin-top:14px;} .jc-dt-info .jc-dt-desc{margin:0 0 14px;font-size:17px;line-height:1.75;}
.jc-dt-info .jm-rng-r{padding:7px 0;} .jc-dt-info .jm-rng-p,.jc-dt-info .jm-rng-v{font-size:15px;} .jc-dt-info .jm-rng-bar{height:11px;border-radius:6px;}
@media (max-width:1100px){
  .jd-a-g{gap:28px;} .jd-a-card{padding:26px 24px 28px;}
  .jd-b-buy .jm-buy{grid-template-columns:minmax(0,1fr) auto;grid-template-areas:"h total" "qty total" "acts acts" "note note";}
}
@media (max-width:760px){
  .jd-a-top{padding:12px 0 0;} .jd-a-g{grid-template-columns:minmax(0,1fr);gap:22px;margin-top:8px;}
  .jd .jd-a-th{width:76%;} .jd-a-pv{gap:8px;margin-top:18px;} .jd-bt{padding:0 16px;font-size:14.5px;}
  .jd-a-card{margin:0 calc(var(--pad) * -1);border-radius:20px 20px 0 0;padding:22px var(--pad) 28px;}
  .jd-a-facts,.jd-b-facts{grid-template-columns:repeat(3,minmax(0,1fr));} .jd-a-facts div,.jd-a-facts div:first-child{padding:18px 0;border:0;} .jd-a-facts dd{font-size:19px;} .jd-b-facts div{padding:14px 0;}
  .jd-a-two,.jd-b-two,.jc-dt-info-g{grid-template-columns:minmax(0,1fr);gap:40px;} .jd-a-two{padding-top:40px;} .jd-a h2{font-size:24px;margin-bottom:14px;}
  .jd-a-use{margin-top:56px;padding:44px 0 52px;} .jd-a-use dl{grid-template-columns:minmax(0,1fr);gap:22px;}
  .jd-b-hero .jx-hero-in{min-height:0;padding-top:16px;padding-bottom:250px;} .jd-b .jd-b-t{margin:0;padding-top:28px;} .jd-b-by{font-size:17px;margin:14px 0 18px;}
  .jd-b-buy .jm-buy{grid-template-columns:minmax(0,1fr);grid-template-areas:"h" "qty" "total" "acts" "note";gap:14px;} .jd-b-buy .jm-buy-total{flex-direction:row;align-items:baseline;justify-content:space-between;width:100%;}
  .jd-b-use dl div{grid-template-columns:minmax(0,1fr);gap:8px;padding:20px 0;} .jd-b-use dt{font-size:21px;}
  .jc-dt2-chips{grid-template-columns:repeat(3,minmax(0,1fr));}
}
.jm h1,.jm h2,.jm h3,.jm h4,.jm p,.jm-sect h3{word-break:keep-all;overflow-wrap:break-word;}
/* 머리말 라벨(eyebrow)은 쓰지 않습니다 — 제목이 스스로 말하게 둡니다 */
.jm-hero .jm-hero-k,.jm-cathero-en,.jm-sect-n{display:none!important;}
/* 브라우저 기본 면 */
.jm ::selection{background:var(--lime);color:var(--ink);}
.jm{scrollbar-color:#C9D2D3 transparent;}
.jm input{caret-color:var(--pt);}
.jm a,.jm button{text-underline-offset:3px;}
/* 버튼 크기 3단계 — 큼 52 · 보통 44 · 작음 36 */
.jm-bt-sm{min-height:36px!important;font-size:13px!important;padding:6px 14px!important;}
.jm-hd-login,.jm-hd-out{min-height:36px;}

@media (max-width:1100px){
  /* 악보 이미지와 설명을 위아래로 */
  .jm-dt{grid-template-columns:1fr;gap:var(--s5);}
  .jm-dt-img{max-width:420px;margin:0 auto;}
  .jm-dt-pv{max-width:420px;margin-left:auto;margin-right:auto;}
  .jm-dt-pvs{max-width:420px;margin-left:auto;margin-right:auto;}
  /* 12/20 — 아이패드 세로(768~1100px)에서 글 · 그림을 위아래로 쌓으면 배너가 화면 반을 넘었습니다(820px).
     이 폭에서는 두 칸을 그대로 두고 그림만 작게. 위아래 쌓기는 760px 아래(휴대폰)로. 기록: 전에는 1100px 아래면 한 칸 */
  .jm-hero-in{grid-template-columns:minmax(0,1.15fr) minmax(0,.85fr);gap:var(--s4);min-height:0;padding-top:var(--s6);padding-bottom:calc(var(--s6) + 44px);}
  .jm-hero-tx{min-height:0;}
  .jm-hero-tx h1{font-size:clamp(28px,4.2vw,40px);letter-spacing:-1.6px;}
  .jm-hero-tx p{font-size:15.5px;line-height:1.7;}
  .jm-hero-art{height:260px;}
  .jm-hero-art > *{transform:scale(.78);transform-origin:center;}
  @media (max-width:900px){ .jm-hero-art > *{transform:scale(.66);} }
  /* 12/20 — 아이패드 세로에서 표지 · 글을 쌓으면 735px. 두 칸(표지 200px)으로 두고 쌓기는 760px 아래만. 기록: 1100px 아래면 한 칸 */
  .jm-bookhero-in{grid-template-columns:200px minmax(0,1fr);align-items:center;gap:var(--s5);padding-top:var(--s6);padding-bottom:var(--s6);}
  .jm-bookhero-art svg{width:200px;height:auto;}
  .jm-bookhero h2{font-size:32px;}
  .jm-st{grid-template-columns:minmax(0,1fr);gap:var(--s4);}   /* 12/21 — 1fr은 표(악보번호 칸 추가)가 칸을 밀어 휴대폰에서 12px 넘쳤음 */
  .jm-st-b{min-width:0;overflow-x:auto;}
  .jm-books{grid-template-columns:repeat(3,1fr);}
  .jm-colls{grid-template-columns:repeat(2,1fr);}
  .jm-mega-cols{grid-template-columns:repeat(3,1fr);gap:16px;}
  /* 미리보기 모달 — 12/19부터 760px 아래에서만 설명을 아래로 (기록: 전에는 1100px 아래) */

  /* 푸터 4칸은 1100px부터 이미 좁습니다. 2칸씩 두 줄로. */
  .jm-ft-in{grid-template-columns:repeat(2,1fr);row-gap:0;}
  .jm-ft-col:nth-child(2n){border-right:0;padding-right:0;}
  .jm-ft-col:nth-child(-n+2){border-bottom:1px solid var(--ln2);padding-bottom:24px;}
  .jm-ft-col:nth-child(n+3){padding-top:24px;}
}

@media (max-width:760px){
  .jm-pv{height:auto;max-height:92vh;max-height:92dvh;}
  .jm-pv-body{grid-template-columns:1fr;overflow-y:auto;overscroll-behavior:contain;}
  .jm-pv-stage{overflow:visible;padding:16px;min-height:auto;display:block;}
  .jm-pv-stage svg.jm-scorepage{width:100%;height:auto;max-width:420px;max-height:none;margin:0 auto;}
  .jm-pv-side{border-left:none;border-top:1px solid var(--ln);overflow:visible;}
}
@media (max-width:860px){
  .jm-grid{grid-template-columns:repeat(2,1fr);gap:var(--s4) var(--s3);}
  .jm-books{grid-template-columns:repeat(2,1fr);}
  .jm-colls{grid-template-columns:1fr;}
  .jm-steps3{grid-template-columns:1fr;}
  .jm-facts{grid-template-columns:repeat(3,1fr);gap:6px;}
  .jm-facts div{padding:11px 12px;}
  .jm-mega-cols{grid-template-columns:repeat(2,1fr);}
  .jm-pw-cards{grid-template-columns:repeat(3,1fr);}

  /* 푸터 — 4칸을 세로로 쌓고 칸 사이 선을 가로선으로 */
  .jm-ft-in{grid-template-columns:1fr;padding:34px var(--pad) 30px;}
  .jm-ft-col{padding:22px 0;border-right:0;border-bottom:1px solid var(--ln2);}
  .jm-ft-col:first-child{padding-top:0;}
  .jm-ft-col:last-child{border-bottom:0;padding-bottom:0;}
  .jm-cs{font-size:24px;}
}

/* 12/24 — 태블릿(641~1140px · 아이패드 미니 가로 1133px까지): 검색창을 헤더 둘째 줄로. 로그인하면 이름 · 로그아웃 · 아이콘에 밀려 802px에서 188px까지 눌렸습니다(인광님 아이패드).
   너비는 로고 · 메뉴 줄과 양쪽 끝을 맞춤. 12/24 전 기록: 641px부터 로고 옆 한 줄 */
@media (min-width:641px) and (max-width:1140px){
  .jm-hd-in{height:auto;padding-top:14px;padding-bottom:14px;flex-wrap:wrap;gap:12px var(--s4);}
  .jm-hd[data-shrink="1"] .jm-hd-in{height:auto;padding-top:8px;padding-bottom:10px;row-gap:6px;}
  .jm-srchwrap,.jm-srchwrap[data-open="1"]{order:3;flex:0 0 100%;max-width:none;}
}
/* 한 줄 헤더에서는 스크롤 뒤 분류 버튼까지 끼어 378px까지 줄어듭니다 — 열었을 때만 오른쪽 아이콘 위로 넓게 */
@media (min-width:1141px){
  .jm-srchwrap[data-open="1"] .jm-srch-box{right:auto;width:max(100%,600px);}
}

@media (max-width:640px){
  /* 좌우 여백을 16px로 줄여 화면을 넓게 씁니다 */
  :root,.jm{--pad:16px;}

  /* 상단 유틸바 — 서비스 탭만 남기고 우측 링크는 숨깁니다.
     같은 기능이 헤더 아이콘과 푸터에 있습니다. */
  .jm-svc-r{display:none;}
  .jm-svc-t button,.jm-svc-t a{padding:0 12px;font-size:12px;}

  /* 헤더 — 로고와 아이콘만 한 줄, 검색은 그 아래 줄로 내립니다 */
  .jm-hd-in{height:auto;padding:12px var(--pad);flex-wrap:wrap;gap:10px;}
  .jm-hd[data-shrink="1"] .jm-hd-in{height:auto;}
  .jm-lg-tx b{font-size:17px;}
  .jm-srchwrap,.jm-srchwrap[data-open="1"]{order:3;flex-basis:100%;max-width:none;height:50px;} .jm-srch,.jm-srchwrap[data-open="1"] .jm-srch{height:46px;}
  .jm-hd[data-shrink="1"] .jm-srchwrap{height:44px;} .jm-hd[data-shrink="1"] .jm-srch{height:40px;}
  .jm-hd-div{display:none;}

  .jm-gnb{height:46px;gap:0;}
  .jm-gnb button{padding:8px 11px;font-size:14px;}

  /* 히어로 — 글자를 줄이고 장식 도형은 뺍니다 */
  .jm-hero-in{padding:var(--s5) var(--pad) var(--s6);}
  .jm-hero-art{display:none;}
  .jm-hero h2,.jm-hero-t{font-size:clamp(24px,7vw,32px);letter-spacing:-1px;}
  .jm-hero-ctl{position:static;padding:0 var(--pad) var(--s4);}
  .jm-hero-cta{align-self:stretch;justify-content:center;}

  /* 상품 그리드는 2열 유지 — 1열로 만들면 표지가 지나치게 커집니다 */
  .jm-grid{gap:var(--s4) 10px;}
  /* 1열로 세우면 6개가 화면 한 장을 다 먹습니다 */
  .jm-facts{grid-template-columns:repeat(2,1fr);}
  .jm-pw-cards{grid-template-columns:repeat(2,1fr);}
  .jm-st-spec{grid-template-columns:1fr;}
  .jm-mega-cols{grid-template-columns:1fr;}
  .jm-books{grid-template-columns:repeat(2,1fr);gap:10px;}  /* 1열이면 곡집 4개가 화면 한 장 반 */

  /* 표 → 카드
     좁은 화면에서 표를 가로로 밀면 헤더가 사라져 무슨 값인지 알 수 없습니다.
     행 하나를 카드 하나로 세우고, 각 칸 앞에 제목을 붙입니다. */
  .jm-otb,.jm-otb tbody,.jm-otb tr,.jm-otb td{display:block;width:100%;}
  .jm-otb thead{display:none;}
  .jm-otb tr{border:1px solid var(--ln);border-radius:var(--r2);
    margin-bottom:10px;padding:4px 14px 12px;background:#fff;}
  .jm-otb td{border:0;padding:8px 0;text-align:left !important;
    display:flex;align-items:center;justify-content:space-between;gap:12px;}
  .jm-otb td::before{content:attr(data-th);flex-shrink:0;
    font-size:12px;color:var(--tx3);font-weight:600;}
  .jm-otb td:not([data-th])::before{display:none;}
  .jm-otb td[data-th="상품정보"]{display:block;padding-top:12px;}
  .jm-otb td[data-th="상품정보"]::before{display:block;margin-bottom:7px;}

  /* 모달·결제창을 화면 아래에서 올라오는 시트로 */
  .jm-veil,.jm-pwveil{align-items:flex-end;justify-content:stretch;padding:0;}
  .jm-md,.jm-pw{max-width:none;border-radius:18px 18px 0 0;max-height:92vh;overflow-y:auto;}
  .jm-md-acts{flex-direction:column-reverse;}
  .jm-ly .jm-md-acts .jm-bt-main{width:100%;}
  .jm-ly .jm-ly-lock{margin:0 auto;}

  .jm-crumb{justify-content:flex-start;margin-bottom:22px;}
  .jm-ttl h2{font-size:24px;}
  .jm-coll{height:180px;}
  .jm-ord-h{flex-wrap:wrap;}

  /* 합계 — 좁은 폭에서는 설명과 금액을 위아래로 */
  .jm-sum{flex-direction:column;align-items:flex-start;gap:6px;padding:16px 14px;}
  .jm-sum span{display:flex;flex-direction:column;gap:3px;}
  .jm-sum b{font-size:24px;align-self:flex-end;}
  /* 계속 쇼핑하기 / 주문하기 — 최소폭 180px이라 두 개가 한 줄에 안 들어갑니다 */
  .jm-mid{flex-direction:column;gap:8px;margin-top:22px;}
  .jm-mid .jm-bt{min-width:0;width:100%;}

  /* 섹션 제목과 탭을 한 줄에 두면 탭이 폭을 다 가져가
     제목이 한 글자씩 세로로 쪼개집니다. 위아래로 나눕니다. */
  .jm-sect{flex-direction:column;align-items:stretch;gap:var(--s3);}
  .jm-sect h3{font-size:20px;letter-spacing:-.8px;}
  .jm-sect-l{align-items:center;}

  /* 탭이 한 줄에 다 안 들어가면 옆으로 밀어 볼 수 있게 합니다.
     스크롤바는 숨기고, 잘린 느낌이 나도록 오른쪽 여백을 둡니다. */
  .jm-ntabs{overflow-x:auto;scrollbar-width:none;
    -webkit-overflow-scrolling:touch;padding-right:var(--pad);}
  .jm-ntabs::-webkit-scrollbar,
  .jm-gnb::-webkit-scrollbar{display:none;}
  .jm-gnb{scrollbar-width:none;}
  .jm-ntabs button{flex-shrink:0;}

  /* 푸터 '접기'는 마지막 칸 기준으로 떠 있어 세로로 쌓으면 자리를 잃습니다 */
  .jm-ft-up{position:static;margin-top:14px;}
}


/* ── 홈 개편 후 좁은 화면 ── (CSS 맨 끝에 두어 앞의 규칙보다 우선) */
@media (max-width:860px){
  .jm-now{grid-template-columns:1fr;}
  .jm-now-col + .jm-now-col{border-left:0;border-top:1px solid var(--ln);}
}
@media (max-width:640px){
  .jm-sect-l{flex-direction:column;gap:8px;}
  .jm-sect-n{margin-top:0;}
}
@media (max-width:640px){
  /* 바로 찾기 — 줄바꿈 대신 옆으로 밀기. 두세 줄로 쌓이면 이정표가 아니라 벽이 됩니다 */
  .jm-quick-in{flex-wrap:nowrap;padding-top:12px;padding-bottom:12px;align-items:flex-start;}
  .jm-quick-q{padding-top:5px;}
  /* 휴대폰에서는 줄마다 옆으로 밀어 봅니다 */
  .jm-quick-r{overflow-x:auto;scrollbar-width:none;
    margin-right:calc(var(--pad) * -1);padding-right:var(--pad);}
  .jm-quick-r::-webkit-scrollbar{display:none;}
  .jm-quick-l{width:auto;}
  .jm-quick-g{flex-wrap:nowrap;}
  .jm-quick-g button{padding:7px 12px;font-size:13px;}
  .jm-now-col{padding:var(--s3) var(--s3) var(--s4);}

  /* 베스트 목록 — 예전에는 한 줄에 순위·표지·곡명·변동·가격·버튼을 다 넣어
     곡명 칸이 몇 px만 남아 한 글자씩 세로로 쪼개졌습니다(휴대폰에서 목록 하나가 화면 세 장).
     곡명을 위 줄 전체에, 가격과 구매 버튼을 아래 줄로 내립니다. */
  .jm-best li{display:grid;grid-template-columns:22px 46px minmax(0,1fr) auto;
    grid-template-areas:"r th tx tx" "m th p bt";column-gap:12px;row-gap:6px;
    align-items:center;padding:14px 4px;}
  .jm-best-r{grid-area:r;width:auto;font-size:17px;}
  .jm-best-th{grid-area:th;}
  .jm-best-tx{grid-area:tx;}
  .jm-best-m{grid-area:m;width:auto;font-size:11px;text-align:center;}
  .jm-best-p{grid-area:p;width:auto;text-align:left;font-size:14px;}
  .jm-best-acts{grid-area:bt;}
  .jm-best-ls,.jm-best-bt{padding:8px 13px;}

  /* 손가락으로 누르는 버튼은 44px 이상으로 — 목록의 듣기 · 구매가 작았습니다(2026.11.14) */
  .jm-best-ls,.jm-best-bt,.jm-now-ls,.jb-listen,.jm-pv-bt,.jm-hd-login,.jm-bt-sm{min-height:44px;}
  /* 좁은 화면: 버튼이 글자보다 작아질 때 밖으로 넘치지 않고 두 줄로 접히게 */
  .jm-bt,.jx-bt{white-space:normal;word-break:keep-all;text-align:center;}
  .jm-best-acts{gap:8px;}
  .jm-best-tx b{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
  .jm-best-tx em{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
}
/* ══ 마감 다듬기 (2026.11.13) ══ */
.jm-mo-ic{display:none;}
.jm-hd-name span{font:inherit;color:inherit;font-weight:inherit;}
.jm-hd-out span{font:inherit;color:inherit;font-weight:inherit;}
/* 주문서 — 다른 화면과 같은 둥근 모서리 */
.jm-pays{gap:8px;}
.jm-pay{border-radius:999px;border-color:var(--ln);padding:11px 20px;transition:border-color .15s,background .15s;}
.jm-pay:hover{border-color:var(--pt);}
.jm-agree{border-radius:14px;background:var(--paper);align-items:flex-start;transition:border-color .15s;}
.jm-agree:hover{border-color:var(--pt);}
.jm-agree .jm-ck{border-radius:6px;width:18px;height:18px;flex-shrink:0;display:inline-flex;align-items:center;justify-content:center;}
.jm-agree[data-on="1"]{border-color:var(--pt);background:var(--pt-tint);}
@media (max-width:640px){
  /* 블록 사이를 좁혀 휴대폰에서 스크롤이 늘어지지 않게 */
  .jm-w > .jm-sect{margin-top:60px;}
  .jm-sect-l{align-items:flex-start;text-align:left;}
  .jm-story{margin-top:var(--s6);}
  .jm-st{padding:var(--s6) 0;}
  .jm-ft{margin-top:48px;}
  /* 로그인 후에도 로고 · 아이콘이 한 줄에 */
  .jm-mo-ic{display:block;}
  .jm-hd-name span,.jm-hd-out span{display:none;}
  .jm-hd-name,.jm-hd-out{width:38px;height:38px;min-height:38px;padding:0;border:0;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;color:var(--tx);text-decoration:none;}
  .jm-hd-me{gap:2px;margin-left:0;}
  .jm-hd-ac{margin-left:auto;gap:2px;}
  .jm-hd-in:has(.jm-hd-me) .jm-lg-tx em{display:none;}
  .jm-hd-in:has(.jm-hd-me) .jm-hd-ic,.jm-hd-in:has(.jm-hd-me) .jm-hd-name,.jm-hd-in:has(.jm-hd-me) .jm-hd-out{width:36px;height:36px;min-height:36px;}
  /* 바닥 INTRODUCE — 다섯 줄을 한 줄 묶음으로 */
  .jm-ilinks{flex-direction:row;flex-wrap:wrap;gap:6px;}
  .jm-ilinks a,.jm-ilinks button{display:inline-flex;align-items:center;gap:4px;min-height:44px;padding:0 16px;font-size:13px;border-radius:999px;}   /* 12/23 — COMPANY만 모양이 달랐음(a와 button이 다른 규칙) */
}
/* ══ 푸터 링크 (2026.11.13) — 기존 쇼핑몰과 같은 주소로 연결 ══ */
.jm-ibank{position:relative;display:inline-flex;align-items:center;border:none;background:none;padding:0;border-radius:0;}
.jm-ibank:hover{border-color:transparent;}
.jm-ibank select{appearance:none;-webkit-appearance:none;border:1px solid var(--ln);background:#fff;
  border-radius:var(--pill);padding:11px 38px 11px 16px;font:inherit;font-size:12.5px;color:var(--tx2);
  cursor:pointer;width:100%;transition:border-color .15s,color .15s;}
.jm-ibank select:hover{border-color:var(--pt);color:var(--pt);}
.jm-ibank > svg{position:absolute;right:15px;pointer-events:none;color:var(--tx3);}
.jm-nmore{margin-left:auto;align-self:center;font-size:11.5px;color:var(--tx3);text-decoration:none;padding:0 2px;white-space:nowrap;}
.jm-nmore:hover{color:var(--pt);}
.jm-nlist li a{color:inherit;text-decoration:none;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.jm-nlist li a:hover{color:var(--pt);text-decoration:underline;}
.jm-co a{color:inherit;text-decoration:none;border-bottom:1px solid var(--ln);}
.jm-co a:hover{color:var(--pt);border-color:var(--pt);}
.jm-rbt a,.jm-rbt button{font-style:normal;font-size:12px;padding:8px 14px;border:1px solid var(--ln);
  border-radius:var(--pill);background:#fff;color:var(--tx2);text-decoration:none;cursor:pointer;font-family:inherit;
  transition:border-color .15s,color .15s;}
.jm-rbt a:hover,.jm-rbt button:hover{border-color:var(--pt);color:var(--pt);}
.jm-rbt > :first-child{background:var(--pt);color:#fff;border-color:var(--pt);}
.jm-rbt > :first-child:hover{color:#fff;opacity:.9;}
a.jm-katalk{text-decoration:none;color:#3C1E1E;display:inline-block;}
.jm-inicis{background:none;border:1px solid var(--ln);border-radius:var(--r1);padding:3px 9px;
  font-size:11px;color:var(--tx2);text-decoration:none;display:inline-block;}
.jm-inicis:hover{border-color:var(--pt);color:var(--pt);}

/* ── 가사 (2026.11) ── */
.jm-ly-open{display:inline-flex;align-items:center;gap:6px;margin-top:10px;height:34px;padding:0 14px;border:1px solid var(--ln);border-radius:var(--pill);background:#fff;color:var(--ink);font-size:12.5px;font-weight:600;cursor:pointer;}
.jm-ly-open:hover{border-color:var(--pt);color:var(--pt);}
.jm-ly-open em{font-style:normal;color:var(--tx3);font-weight:500;}
.jm-ly{max-width:520px;}
.jm-ly-body{max-height:min(56vh,520px);overflow-y:auto;padding:var(--s4);display:grid;gap:10px;background:var(--card);}
.jm-ly-sl{position:relative;background:#fff;border:1px solid var(--ln);border-radius:12px;padding:18px 16px;text-align:center;display:flex;flex-direction:column;gap:4px;font-size:14px;line-height:1.6;color:var(--ink);}
.jm-ly-sl.is-title b{font-size:16px;font-weight:800;}
.jm-ly-sl.is-title em{font-style:normal;font-size:12px;color:var(--tx3);}
.jm-ly-sl i{position:absolute;left:10px;top:8px;font-style:normal;font-size:10.5px;font-weight:700;color:var(--tx3);}
.jm-ly-note{margin:0;padding:var(--s3) var(--s4) 0;font-size:12.5px;line-height:1.7;color:var(--tx2);}
.jm-ly-note b{color:var(--ink);}
.jm-ly-lock{display:inline-flex;align-items:center;gap:6px;font-size:12.5px;color:var(--tx3);margin-right:auto;}
.jm-lb-noly{display:inline-flex;align-items:center;font-size:11.5px;color:var(--tx3);}
.jm-lb-ly{display:inline-flex;align-items:center;gap:4px;margin-top:6px;margin-left:8px;border:none;background:none;padding:0;font-size:11.5px;color:var(--pt);font-weight:600;cursor:pointer;}
.jm-lb-ly:hover{text-decoration:underline;}

`;

/* ── 메인 배너 (관리자 > 홈 편성 > 메인 배너에서 관리) ──
   최대 5장(관리자 HERO_MAX). 첫 장에 가장 중요한 내용을 둡니다.
   형식 두 가지: 문구 + 그림(색 배경 · 입력한 문구 · 오른쪽 그림 960×680) / 통이미지(full: PC 2880×800 · 휴대폰 1080×1080 · 대체 텍스트).
   절기에는 그 절기의 칸타타 곡집을 걸 수 있습니다. 남은 날짜 · 추천곡은 아래 '이번 절기 준비'가 맡습니다. ── */
/* 메인 배너 — 관리자 > 홈 편성 > 메인 배너 > 배너 관리 */
const HERO_SLIDES = [
  /* 절기 칸타타 배너(2026.11) — 고난주간은 버건디, 부활주일은 하늘색(전례색).
     남은 날짜 · 추천곡은 아래 '이번 절기 준비'가 맡고, 배너는 '무엇을 파는가'(칸타타 곡집)만 말합니다. */
  {
    id: 'h-lent', tone: 'lent', kicker: 'PASSION WEEK · 고난주간 칸타타',
    t1: '고난주간 한 주를 따라,', t2: '칸타타 「갈보리」',
    sub: '진선미 창작 칸타타. 고난주간 한 주를 따라가는 곡을 낱곡으로 골라 오늘 바로 인쇄하세요.',
    cta: '갈보리 수록곡 보기', go: ['book', '갈보리 고난주간 칸타타'],
    art: 'cantata', cover: 'blue', song: 6, img: null,
  },
  {
    id: 'h-easter', tone: 'sky', kicker: 'EASTER SUNDAY · 부활주일 칸타타',
    t1: '새벽에서 할렐루야까지,', t2: '칸타타 「새벽의 노래」',
    sub: '부활주일 새벽예배부터 낮 예배까지. 부활절까지 {부활절}주 남았습니다.',
    cta: '새벽의 노래 수록곡 보기', go: ['book', '새벽의 노래 부활절 칸타타'],
    art: 'cantata', cover: 'teal', song: 8, img: null,
  },
  {
    id: 'h1', tone: 'blue', kicker: '',
    t1: '필요한 곡만 골라', t2: '오늘 바로 인쇄하세요.',
    sub: '배송을 기다리지 않습니다. 결제하시면 그 자리에서 PDF가 발급됩니다.',
    cta: '악보 둘러보기', go: ['list', '찬양곡'],
    art: 'sheet', img: null,
  },
];

/* 배너 문구의 {성탄} {부활절} 자리를 실제 남은 주 수로 바꿉니다.
   문구에 숫자를 직접 적으면 절기가 지나도 옛 숫자가 남습니다. */
function fillDate(t) {
  return (t || '')
    .replace('{성탄}', String(weeksUntil('2027-12-25')))
    .replace('{부활절}', String(weeksUntil('2027-03-28')));
}

/* ══════════ 주문 내역 · 환불 ══════════ */
function OrdersPage({ orders, go, onRefund, user, onLogin }) {
  const [ask, setAsk] = useState(null);

  if (!user) {
    return (
      <div className="jm-w jm-page">
        <div className="jm-crumb">
          <button onClick={() => go('home')}>홈</button> <span>·</span> 주문 내역
        </div>
        <div className="jm-empty">
          <b>로그인하시면 주문 내역이 열립니다</b>
          <span>중앙아트 쇼핑몰 계정으로 로그인해 주세요.</span>
          <button className="jm-bt jm-bt-main" onClick={onLogin}>로그인하기</button>
        </div>
      </div>
    );
  }

  if (!orders.length) {
    return (
      <div className="jm-w jm-page">
        <div className="jm-crumb">
          <button onClick={() => go('home')}>홈</button> <span>·</span> 주문 내역
        </div>
        <div className="jm-empty">
          <b>주문 내역이 없습니다</b>
          <span>악보를 구매하시면 여기에 표시됩니다.</span>
          <button className="jm-bt jm-bt-main" onClick={() => go('list', '찬양곡')}>
            악보 보러가기
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="jm-w jm-page">
      <div className="jm-crumb">
        <button onClick={() => go('home')}>홈</button> <span>·</span> 주문 내역
      </div>
      <h2 className="jm-pt">주문 내역</h2>
      <p className="jm-psub">
        결제 정보와 영수증을 확인하실 수 있습니다.
        악보를 받으시려면 <button className="jm-link" onClick={() => go('library')}>내 악보함</button>으로 가세요.
      </p>

      <div className="jm-ords">
        {orders.map((o) => {
          const done = o.state === '결제완료';
          const canRefund = done && o.dl === 0;
          return (
            <div className="jm-ord" key={o.no}>
              <div className="jm-ord-h">
                <div>
                  <span className="jm-ord-no">{o.no}</span>
                  <em>{o.at}</em>
                </div>
                <span className="jm-ord-st" data-s={o.state}>{o.state}</span>
              </div>

              <div className="jm-ord-b">
                {o.items.map(({ p, qty }) => (
                  <div className="jm-ord-i" key={p.id}>
                    <span className="jm-ord-cv"><SongThumb p={p} w={28} mini /></span>
                    <span className="jm-ord-tx">
                      <b>{p.title}</b>
                      <em>{bookName(p)} · {p.arr}</em>
                    </span>
                    <span className="jm-ord-q">{qty}부</span>
                    <span className="jm-ord-p">{won(p.price * qty)}</span>
                  </div>
                ))}
              </div>

              <div className="jm-ord-f">
                <dl className="jm-ord-pay">
                  <div><dt>결제 수단</dt>
                    <dd>{o.method}{o.card ? ` · ${o.card}` : ''}{o.inst && o.inst !== '일시불' ? ` · ${o.inst}` : ''}</dd></div>
                  <div><dt>결제 금액</dt><dd><b>{won(o.total)}</b></dd></div>
                  <div><dt>다운로드</dt><dd>{o.dl}회</dd></div>
                </dl>
                <div className="jm-ord-a">
                  <button className="jm-bt jm-bt-sm">영수증</button>
                  {done && (
                    <button className="jm-bt jm-bt-sm"
                      onClick={() => go('library')}>악보 받기</button>
                  )}
                  {canRefund && (
                    <button className="jm-bt jm-bt-sm jm-bt-d"
                      onClick={() => setAsk(o)}>환불 요청</button>
                  )}
                </div>
              </div>

              {done && o.dl > 0 && (
                <p className="jm-ord-note">
                  이미 다운로드하신 악보는 환불이 어렵습니다.
                  문제가 있으시면 <b>1661-0504</b>로 연락 주세요.
                </p>
              )}
            </div>
          );
        })}
      </div>

      {ask && (
        <div className="jm-veil" onClick={() => setAsk(null)}>
          <div className="jm-rf" onClick={(e) => e.stopPropagation()}>
            <div className="jm-rf-h">
              <b>환불 요청</b>
              <button onClick={() => setAsk(null)} aria-label="닫기"><X size={17} /></button>
            </div>
            <div className="jm-rf-b">
              <div className="jm-rf-box">
                <b>아직 다운로드하지 않으셔서 환불이 가능합니다</b>
                <p>
                  환불하시면 이 주문의 악보가 <b>악보함에서 사라집니다.</b>{' '}
                  다시 필요하시면 새로 구매하셔야 합니다.
                </p>
              </div>
              <dl className="jm-rf-spec">
                <div><dt>주문번호</dt><dd>{ask.no}</dd></div>
                <div><dt>환불 금액</dt><dd><b>{won(ask.total)}</b> 전액</dd></div>
                <div><dt>환불 수단</dt><dd>{ask.method}{ask.card ? ` · ${ask.card}` : ''}</dd></div>
              </dl>
              <p className="jm-rf-note">
                카드 취소는 결제하신 카드사로 요청됩니다.
                계좌에 반영되기까지 <b>영업일 기준 3~5일</b> 걸릴 수 있습니다.
              </p>
            </div>
            <div className="jm-rf-f">
              <button className="jm-bt" onClick={() => setAsk(null)}>취소</button>
              <button className="jm-bt jm-bt-d"
                onClick={() => { onRefund(ask.no); setAsk(null); }}>
                {won(ask.total)} 환불 요청
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ══════════ PG 결제창 (KG이니시스 모사) ══════════
   실제로는 PG사가 제공하는 화면이 뜹니다.
   시안에서는 어떤 흐름으로 진행되는지 보여주기 위해 재현했습니다. */
const PAY_METHODS = [
  { k: 'card', n: '신용·체크카드', d: '전 카드사 · 할부 가능' },
  { k: 'bank', n: '실시간 계좌이체', d: '은행 계좌에서 바로 결제, 현금영수증 발급' },
  { k: 'kakao', n: '카카오페이', d: '간편결제' },
  { k: 'naver', n: '네이버페이', d: '간편결제' },
  { k: 'toss', n: '토스페이', d: '간편결제' }, /* 12/21 추가 */
  /* 해외 결제 — 해외 한인교회 주문이 실제로 있어 1차에 넣습니다 (2026.11 회의) */
  { k: 'paypal', n: 'PayPal', d: '해외 결제 · 해외 카드', intl: true },
];

const CARDS = ['신한', '삼성', '현대', 'KB국민', '롯데', '하나', 'BC', '농협'];

function PayWindow({ order, method, onDone, onFail, onClose }) {
  /* 12/22 — 주문서에서 고른 수단으로 바로 엽니다. 전에는 결제창에서 다시 고르게 했고, 무엇을 골랐든 카드가 선택돼 있었습니다 */
  const [card, setCard] = useState('신한');
  const [inst, setInst] = useState('일시불');
  const [busy, setBusy] = useState(false);

  const total = order.reduce((a, i) => a + i.p.price * i.qty, 0);

  function submit() {
    setBusy(true);
    setTimeout(() => {
      setBusy(false);
      /* 시연을 위해 카드사가 '롯데'면 한도 초과로 실패시킵니다 */
      if (card === '롯데') { onFail('한도 초과 또는 승인 거절'); return; }
      onDone({ method: PAY_METHODS.find((m) => m.k === method).n, card, inst });
    }, 1500);
  }

  return (
    <div className="jm-pwveil" onClick={onClose}>
      <div className="jm-pw" onClick={(e) => e.stopPropagation()}>
        <div className="jm-pw-h">
          <span className="jm-pw-lg">KG이니시스</span>
          <button onClick={onClose} aria-label="결제 취소"><X size={16} /></button>
        </div>

        <div className="jm-pw-sum">
          <span>중앙아트 디지털 악보</span>
          <b>{won(total)}</b>
          <em>{order.length}곡 · 총 {order.reduce((a, i) => a + i.qty, 0)}부</em>
        </div>

          <>
            <div className="jm-pw-b">
              <div className="jm-pw-now"><PayIc k={method} size={34} /><b>{PAY_METHODS.find((m) => m.k === method).n}</b><button onClick={onClose}>바꾸기</button></div>
              {method === 'card' && (
                <>
                  <span className="jm-pw-lb">카드사</span>
                  <div className="jm-pw-cards">
                    {CARDS.map((c) => (
                      <button key={c} data-on={card === c ? '1' : '0'}
                        onClick={() => setCard(c)}>{c}</button>
                    ))}
                  </div>
                  <span className="jm-pw-lb" style={{ marginTop: 18 }}>할부</span>
                  <div className="jm-pw-inst">
                    {['일시불', '2개월', '3개월', '6개월'].map((v) => (
                      <button key={v} data-on={inst === v ? '1' : '0'}
                        onClick={() => setInst(v)} disabled={total < 50000 && v !== '일시불'}>
                        {v}
                      </button>
                    ))}
                  </div>
                  {total < 50000 && (
                    <p className="jm-pw-hint">5만원 미만은 할부가 되지 않습니다.</p>
                  )}
                </>
              )}
              {method !== 'card' && (
                <p className="jm-pw-hint" style={{ padding: '20px 0' }}>
                  다음 화면에서 {PAY_METHODS.find((m) => m.k === method).n} 인증이 진행됩니다.
                </p>
              )}
            </div>
            <div className="jm-pw-f">
              <button className="jm-pw-go" onClick={submit} disabled={busy}>
                {busy ? '승인 요청 중…' : `${won(total)} 결제하기`}
              </button>
            </div>
          </>

        <p className="jm-pw-note">시안입니다. 실제로 결제되지 않습니다.</p>
      </div>
    </div>
  );
}

/* ══════════ 결제 실패 ══════════ */
function PayFail({ reason, go, onRetry }) {
  return (
    <div className="jm-w jm-page">
      <div className="jm-fail">
        <span className="jm-fail-ic"><X size={26} /></span>
        <h2>결제가 완료되지 않았습니다</h2>
        <p className="jm-fail-r">{reason}</p>
        <p className="jm-fail-d">
          <b>장바구니는 그대로 있습니다.</b> 다시 시도하시거나 다른 결제 수단을 선택해 주세요.
          결제가 이루어지지 않았으므로 <b>금액이 빠져나가지 않습니다.</b>
        </p>

        <div className="jm-fail-a">
          <button className="jm-bt jm-bt-main" onClick={onRetry}>다시 결제하기</button>
          <button className="jm-bt" onClick={() => go('cart')}>장바구니로</button>
        </div>

        <div className="jm-fail-help">
          <b>자주 있는 원인</b>
          <ul>
            <li>카드 한도를 넘었거나 승인이 거절된 경우</li>
            <li>해외 결제 차단이 걸려 있는 경우</li>
            <li>결제창을 닫았거나 시간이 초과된 경우</li>
          </ul>
          <p>
            같은 문제가 반복되면 <b>1661-0504</b>로 연락 주세요.
            결제가 두 번 된 것 같으시면 주문 내역에서 확인하실 수 있습니다.
          </p>
        </div>
      </div>
    </div>
  );
}

/* ── 절기 정보 ── */
/* 홈 화면 블록 켜기·끄기
   실제 서비스에서는 관리자 > 홈 편성에서 저장한 값을 받아옵니다.
   시안에서는 고정값으로 두고, 관리자 시안에서 같은 이름의 스위치를 보여줍니다. */
const HOME_LAYOUT = {
  pick: true, season: true,
  books: ['중앙성가 52집', '갈보리 고난주간 칸타타', '새벽의 노래 부활절 칸타타',
    '기쁨의 소식 3 Good News Vol. 3'],
};

/* 절기 목록·설명·날짜 — 관리자 > 분류 관리 > 절기 */
const SEASON_INFO = [
  /* date = 다가오는 날짜(D-day용) · prev = 지난 날짜(베스트 절기 탭의 '직전 시즌'용) */
  { k: '부활절', d: '사순절 · 종려주일 포함', date: '2027-03-28', prev: '2026-04-05' },
  { k: '성탄절', d: '대림절 · 성탄 칸타타', date: '2027-12-25', prev: '2026-12-25' },
  { k: '일반예배', d: '연중 주일 예배', date: null },
];

/* 베스트 순위 규칙 — 관리자 > 홈 편성 > 베스트 순위
   전체 탭은 최근 기간으로 셉니다.
   절기 탭은 '직전 그 절기의 판매 시즌'으로 셉니다. 비시즌에 최근 기간으로 세면
   성탄 곡이 거의 안 팔린 기간을 세게 되어 2부 팔린 곡이 1위가 됩니다.
   성가대는 해마다 같은 절기에 비슷한 곡을 고르므로, 지난 성탄 순위는 6월에 봐도 쓸모 있습니다. */
const BEST_RULE = {
  weeks: { '성탄절': 12, '부활절': 10 },   // 절기 전 몇 주부터를 판매 시즌으로 볼지
  homeFrom: { '성탄절': 16, '부활절': 20 },// 절기 몇 주 전부터 홈에 '이번 절기 준비'를 띄울지
  minQty: 50,                              // 시즌 합계가 이보다 적으면 탭을 숨깁니다
  minSongs: 3,                             // 순위를 매길 곡이 이보다 적어도 숨깁니다
};

/* 직전 시즌 판매 부수 — 실제로는 주문 기록에서 집계합니다 */
const PREV_SEASON_SALES = { 6: 486, 8: 612, 10: 58, 14: 734, 1: 389 };

/* 절기 탭이 보여줄 기간과 표시 여부 */

/* 오늘부터 해당 날짜까지 남은 주 수 */
/* 오늘 날짜를 기준으로 계산합니다.
   시연 중 날짜가 지나도 숫자가 저절로 맞습니다. */
/* 'YYYY-MM-DD'를 현지 자정으로 읽습니다.
   new Date('2026-12-25')는 UTC 자정이라 한국에서는 오전 9시가 되고,
   그 9시간 때문에 올림하면 D-day가 하루 많게 나옵니다. */
function localDay(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}
function daysUntil(date) {
  if (!date) return null;
  const now = nowDate(); now.setHours(0, 0, 0, 0);
  return Math.round((localDay(date) - now) / 864e5);
}
function weeksUntil(date) {
  const d = daysUntil(date);
  if (d === null) return null;
  /* 올림하면 134일(19주 1일)이 20주가 되어 실제보다 넉넉해 보입니다.
     연습 기간 안내는 보수적인 쪽이 안전하므로 내림합니다 (2026.11). */
  const w = Math.max(1, Math.floor(d / 7));
  return d > 0 ? w : null;
}

/* ── 검색 ── */
/* 12/20 — 악보번호를 모두 JA로 시작하게 바꿨습니다(JA + 곡집번호 3자리 + 순번 3자리).
   예전 번호로 공유된 주소(#/score/JA52001 · GN30012 · SG00001)도 새 번호 상세로 열리게 옮겨 줍니다 */
const LEGACY_BOOK = { JA52: '052', GN30: '501', HM20: '502', CV27: '503', DW27: '504', KA01: '505', WF01: '506', OR26: '507', IN26: '508', PN26: '509', SG00: '000' };
function legacyCode(c) {
  const m = /^([A-Z]{2}\d{2})(\d{3})$/.exec(String(c || '').toUpperCase());
  return m && LEGACY_BOOK[m[1]] ? 'JA' + LEGACY_BOOK[m[1]] + m[2] : c;
}
const SCOPES = ['통합검색', '곡명', '곡집', '편곡자', '악보번호'];
/* ── 검색 (12/20) ── 부분일치. 띄어쓰기 · 대소문자 · 하이픈은 따지지 않고, 낱말이 여럿이면 모두 들어간 곡만.
   악보번호(관리자 화면의 상품코드, JA052001)로도 찾습니다 — 'ja052001', 'JA052-001', '052001', 'ja052'처럼 일부만 넣어도.
   통합검색은 곡명 · 곡집 · 편곡자 · 작곡 · 작사 · 절기 · 편성 · 악보번호를 함께 봅니다.
   기록: 12/20 전에는 곡명 · 곡집 · 편곡자 · 절기 · 편성만, 띄어쓰기까지 똑같아야 찾았습니다 */
const normQ = (v) => String(v || '').toLowerCase().replace(/[\s\-_.·,()]/g, '');
const SCOPE_FIELDS = {
  '곡명': (p) => [p.title],
  '곡집': (p) => [p.book],
  '편곡자': (p) => [p.arr],
  '악보번호': (p) => [p.code],
  '통합검색': (p) => [p.title, p.book, p.arr, p.season, p.voice, p.code, p.cat, ...peopleOf(p).map((x) => x.name)],
};
/* 12/21 — 영문 · 숫자만 1~2자(「0」 「JA」)는 통합검색에서 악보번호에 대 보지 않습니다(거의 모든 곡이 걸리던 것 · 외부 검토).
   범위를 「악보번호」로 고르면 그대로 봅니다. 서버 GET /api/v1/scores?q= 도 같은 규칙(server/src/customer.mjs) */
const codeable = (t) => !/^[a-z0-9]{1,2}$/.test(t);
function searchHit(p, q, scope = '통합검색') {
  const raw = String(q || '').trim(); if (!raw) return false;
  const all = scope === '통합검색' || !SCOPE_FIELDS[scope];
  const hay = (all ? SCOPE_FIELDS['통합검색'](p).filter((v) => v !== p.code) : SCOPE_FIELDS[scope](p)).map(normQ).join('|');
  const code = all ? normQ(p.code) : '';
  const hit = (t) => hay.includes(t) || (code && codeable(t) && code.includes(t));
  const words = raw.split(/\s+/).map(normQ).filter(Boolean);
  return hit(normQ(raw)) || words.every(hit);
}
/* 순서: 악보번호 그대로 > 악보번호 앞부분 > 곡명 앞부분 > 나머지(원래 순서) */
const searchAll = (q, scope) => {
  const n = normQ(q);
  const rank = (p) => (normQ(p.code) === n ? 0 : normQ(p.code).startsWith(n) ? 1 : normQ(p.title).startsWith(n) ? 2 : 3);
  return PRODUCTS.filter((p) => searchHit(p, q, scope)).map((p, i) => [rank(p), i, p]).sort((x, y) => x[0] - y[0] || x[1] - y[1]).map((x) => x[2]);
};
/* 악보번호 표시 — 제목이 비슷한 곡이 많아 번호로 이야기하는 일이 많습니다(12/20 대표님). 누르면 복사 */
function CodeTag({ p, className = 'jm-code' }) {
  const [ok, setOk] = useState(false);
  return (
    <button type="button" className={className} title="악보번호 복사" onClick={(e) => { e.stopPropagation();
      try { navigator.clipboard && navigator.clipboard.writeText(p.code); } catch (_) {}
      setOk(true); setTimeout(() => setOk(false), 1400); }}>
      <em>악보번호</em><b>{p.code}</b>{ok ? <Check size={12} /> : <Copy size={12} />}
    </button>
  );
}
const SCOPE_HINT = {
  '통합검색': '곡명 · 곡집 · 편곡자 · 악보번호로 검색해 보세요',
  '곡명': '예) 사랑한다 말하시네',
  '곡집': '예) 중앙성가 52집',
  '악보번호': '예) JA052001 · 052001 · ja052',
  '편곡자': '예) 진선미',
};
/* 추천 검색어 — 운영자가 관리자 > 홈 편성 > 검색어에서 직접 고릅니다.
   "무엇을 팔고 싶은가"라서 집계로 정하지 않습니다. 절기마다 바뀝니다. */
/* 관리자 시안과 같은 목록·같은 기간입니다. 기간 밖은 고객 화면에 나오지 않습니다. */
const SUGGEST_ALL = [
  { t: '성탄 칸타타', from: '2026-10-01', to: '2026-12-25' },
  { t: '대림절', from: '2026-11-01', to: '2026-12-24' },
  { t: '촛불예배', from: '2026-11-15', to: '2026-12-25' },
  { t: '무반주' }, { t: 'SAB' }, { t: '중앙성가 52집' },
  { t: '송구영신', from: '2026-12-01', to: '2026-12-31' },
  { t: '부활절', from: '2027-01-20', to: '2027-03-28' },
  { t: '부활절 칸타타', from: '2027-01-01', to: '2027-03-28' },
  { t: '사순절', from: '2027-01-15', to: '2027-03-27' },
  { t: '고난주간', from: '2027-01-20', to: '2027-03-26' },
  { t: '종려주일', from: '2027-01-20', to: '2027-03-21' },
];
/* daysUntil은 함수 선언이라 파일 아래쪽에 있어도 여기서 쓸 수 있습니다 */
const SUGGEST = SUGGEST_ALL
  .filter((x) => (!x.from || daysUntil(x.from) <= 0) && (!x.to || daysUntil(x.to) >= 0))
  .slice(0, 9).map((x) => x.t);

/* 인기 검색어 집계 시각 — 실제로는 집계 작업이 돈 시각을 받아옵니다.
   시안에서는 1시간 단위 집계를 가정해 현재 시각의 정시로 보여줍니다.
   (예전에는 '8월 25일 22:00'이 박혀 있어 시연 날짜와 어긋났습니다) */
function hotStamp() {
  const d = nowDate();
  return `${d.getMonth() + 1}월 ${d.getDate()}일 ${String(d.getHours()).padStart(2, '0')}:00`;
}
const HOT = [
  { n: '부활절 칸타타', d: 2 }, { n: '사랑한다 말하시네', d: 0 },
  { n: '갈보리 칸타타', d: 5 }, { n: '중앙성가 52집', d: 0 },
  { n: '종려주일', d: 3 }, { n: '무반주', d: -1 },
  { n: '진선미', d: 0 }, { n: 'SAB 합창', d: -2 },
  { n: '기쁨의 소식', d: 0 }, { n: '쉬운 곡', d: 4 },
];

/* ── 로고 (중앙아트 CI 원본) ──
   CI 파일에서 잘라낸 원본 이미지를 그대로 넣었습니다.
   실제 개발 시에는 아래 LOGO_SRC 값을 /images/logo.png 경로로 바꾸면 됩니다. ── */
const LOGO_SRC = 'data:image/png;base64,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';

/* 디지털 악보몰 로고 — 원래 JA 로고에 오선을 넣고 흰 바탕·파란 테두리로 반전, 원래 로고의 가는 실선(오른쪽 위·왼쪽 아래)도 유지 (파비콘과 같은 모양) */
const MALL_LOGO_SRC = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"%3E%3Cdefs%3E%3CclipPath id="c"%3E%3Crect x="9" y="9" width="46" height="46"/%3E%3C/clipPath%3E%3Cmask id="m"%3E%3Crect x="-10" y="-10" width="90" height="90" fill="%23fff"/%3E%3Cg fill="%23000" stroke="%23000" stroke-width="3.2"%3E%3Crect x="20.5" y="18.5" width="5.5" height="27.75"/%3E%3Crect x="11.25" y="40" width="14.75" height="6.25"/%3E%3Cpath d="M39.75 18.5H45.5L55 46.25H49.5L42.5 26.75L35.75 46.25H30.5Z"/%3E%3C/g%3E%3C/mask%3E%3C/defs%3E%3Crect x="2.5" y="2.5" width="59.0" height="59.0" rx="6" fill="%23fff" stroke="%23203BA1" stroke-width="5"/%3E%3Cg clip-path="url%28%23c%29"%3E%3Cg transform="translate%2832 32%29 scale%280.8%29 translate%28-33.1 -32.4%29"%3E%3Cg stroke="%23203BA1" stroke-width="1.35" opacity="0.45" mask="url%28%23m%29"%3E%3Cline x1="-10" y1="18.5" x2="80" y2="18.5"/%3E%3Cline x1="-10" y1="25.44" x2="80" y2="25.44"/%3E%3Cline x1="-10" y1="32.38" x2="80" y2="32.38"/%3E%3Cline x1="-10" y1="39.31" x2="80" y2="39.31"/%3E%3Cline x1="-10" y1="46.25" x2="80" y2="46.25"/%3E%3C/g%3E%3C/g%3E%3C/g%3E%3Crect x="51.95" y="4.5" width="1.1" height="13.5" fill="%23203BA1"/%3E%3Crect x="4.5" y="51.95" width="13.5" height="1.1" fill="%23203BA1"/%3E%3Cg transform="translate%2832 32%29 scale%280.8%29 translate%28-33.1 -32.4%29" fill="%23203BA1"%3E%3Crect x="20.5" y="18.5" width="5.5" height="27.75"/%3E%3Crect x="11.25" y="40" width="14.75" height="6.25"/%3E%3Cpath d="M39.75 18.5H45.5L55 46.25H49.5L42.5 26.75L35.75 46.25H30.5Z"/%3E%3C/g%3E%3C/svg%3E';

function Logo({ size = 34, ci = false }) {
  /* ci: 기존 쇼핑몰 화면을 재현할 때는 실제 CI 로고를 씁니다 */
  return (
    <img src={ci ? LOGO_SRC : MALL_LOGO_SRC} width={size} height={size} alt="중앙아트 J&A MUSIC"
      style={{ display: 'block', flexShrink: 0 }} />
  );
}

/* ── 성탄 모티프 ── */


/* ── 곡집 표지 — 활자와 괘선만으로 구성 ── */
const COVER_SPEC = {
  green: { ground: '#203BA1', ink: '#FFFFFF', rule: '#C7F04A',
    series: 'JOONGANG CHORAL', no: '52', roman: 'LII', ko: '중앙성가', sub: '혼성 4부 합창곡집' },
  coral: { ground: '#8A1F3D', ink: '#FFFFFF', rule: '#FFFFFF',
    series: 'GOOD NEWS', no: '3', roman: 'III', ko: '기쁨의 소식', sub: 'CCM 합창 편곡집' },
  navy: { ground: '#15171C', ink: '#FFFFFF', rule: '#8C8F99',
    series: 'HYMN ARRANGEMENTS', no: '2', roman: 'II', ko: '찬양의 하모니', sub: '찬송가 합창 편곡집' },
  blue: { ground: '#4E0F22', ink: '#FFFFFF', rule: '#EDBCC8',
    series: 'PASSION CANTATA', no: '27', roman: 'MMXXVII', ko: '갈보리', sub: '진선미 창작 칸타타' },
  teal: { ground: '#EAF5FF', ink: '#1F5E99', rule: '#C08A2B',
    series: 'EASTER CANTATA', no: '27', roman: 'MMXXVII', ko: '새벽의 노래', sub: '부활절 칸타타' },
  /* 일반 합창곡집 — 예배용 표지와 구분되게 따뜻한 계열로 둡니다 */
  warm: { ground: '#7A4318', ink: '#FFFFFF', rule: '#E8C79A',
    series: 'KOREAN ART SONGS', no: '1', roman: 'I', ko: '한국 가곡 합창집', sub: '혼성 4부 편곡' },
  sage: { ground: '#2F5147', ink: '#FFFFFF', rule: '#BBD6C6',
    series: 'FOLK SONGS OF THE WORLD', no: '1', roman: 'I', ko: '세계 민요 합창집', sub: '우리말 · 원어 가사' },
  orch: { ground: '#16297C', ink: '#FFFFFF', rule: '#8E9BC9',
    series: 'ORCHESTRA SCORE', no: '1', roman: 'I',
    ko: '오케스트라 총보', sub: '총보 · 파트보 모음' },
  inst: { ground: '#E8EFEE', ink: '#1E4A50', rule: '#7FA39C',
    series: 'PRELUDE', no: '2', roman: 'II',
    ko: '예배 전주곡집', sub: '독주 · 실내악' },
  piano: { ground: '#F5EAEE', ink: '#8A1F3D', rule: '#C79AAB',
    series: 'PIANO', no: '3', roman: 'III',
    ko: '예배 피아노', sub: '반주 · 독주' },
};

/* ── 곡집 표지 ──
   곡집마다 성격이 다른 표지입니다. 실제 표지 이미지가 오면 관리자 > 곡집 관리에서 바꿉니다.
   공통: 왼쪽 책등 그림자 · 명조 제목 · 아래 출판사 표기. 작은 크기에서는 제목과 번호만 읽히면 됩니다. */
let COVER_UID = 0;
const SERIF = "'Noto Serif KR', 'Nanum Myeongjo', Georgia, serif";
const SANS = "'Pretendard Variable', Pretendard, sans-serif";

function CoverArt({ k, c, id }) {
  if (k === 'green') {
    /* 중앙성가 — 천 장정 느낌의 짙은 청색, 이중 테두리, 큰 권호 */
    return (
      <>
        <rect x="11" y="11" width="128" height="170" fill="none" stroke={c.rule} strokeWidth="0.9" opacity="0.9" />
        <rect x="14.5" y="14.5" width="121" height="163" fill="none" stroke={c.rule} strokeWidth="0.35" opacity="0.7" />
        {[[11, 11], [139, 11], [11, 181], [139, 181]].map(([x, y]) => (
          <rect key={x + '-' + y} x={x - 2.6} y={y - 2.6} width="5.2" height="5.2" fill={c.rule}
            transform={`rotate(45 ${x} ${y})`} />
        ))}
        <text x="75" y="34" textAnchor="middle" fill={c.rule} fontSize="5.2" letterSpacing="2.8" fontFamily={SANS} fontWeight="600">JOONGANG CHORAL</text>
        <text x="75" y="64" textAnchor="middle" fill="#fff" fontSize="19" fontWeight="700" fontFamily={SERIF} letterSpacing="1">중앙성가</text>
        <text x="75" y="122" textAnchor="middle" fill={c.rule} fontSize="58" fontWeight="500" fontFamily={SERIF} letterSpacing="-2">{c.no}</text>
        <text x="75" y="136" textAnchor="middle" fill="#fff" fontSize="7" fontFamily={SERIF} opacity="0.85" letterSpacing="3">제 {c.no} 집</text>
        <g opacity="0.5">{[0, 1, 2, 3, 4].map((n) => <line key={n} x1="38" y1={148 + n * 2.2} x2="112" y2={148 + n * 2.2} stroke={c.rule} strokeWidth="0.3" />)}</g>
        <text x="75" y="172" textAnchor="middle" fill="#fff" fontSize="5.6" opacity="0.75" fontFamily={SANS}>{c.sub}</text>
      </>
    );
  }
  if (k === 'coral') {
    /* 기쁨의 소식 — CCM. 큰 윤곽 숫자가 표지 밖으로 나가는 현대적인 구성 */
    return (
      <>
        <text x="168" y="168" textAnchor="end" fill="none" stroke="#fff" strokeWidth="1.1" opacity="0.32"
          fontSize="190" fontWeight="900" fontFamily={SERIF}>{c.no}</text>
        <rect x="16" y="22" width="22" height="2.2" fill="#fff" />
        <text x="16" y="36" fill="#fff" fontSize="5.4" letterSpacing="2.4" fontFamily={SANS} fontWeight="600">GOOD NEWS · VOL. {c.no}</text>
        <text x="16" y="146" fill="#fff" fontSize="21" fontWeight="900" fontFamily={SERIF} letterSpacing="-0.6">기쁨의</text>
        <text x="16" y="168" fill="#fff" fontSize="21" fontWeight="900" fontFamily={SERIF} letterSpacing="-0.6">소식</text>
        <text x="16" y="180" fill="#fff" fontSize="5.4" opacity="0.75" fontFamily={SANS}>{c.sub}</text>
      </>
    );
  }
  if (k === 'navy') {
    /* 찬양의 하모니 — 찬송가 편곡. 펼친 찬송가 */
    return (
      <>
        <g fill="none" stroke="#E9D9A6" strokeLinejoin="round">
          <path d="M75 62 C62 54 44 54 30 58 L30 104 C44 100 62 100 75 108 Z" strokeWidth="0.9" />
          <path d="M75 62 C88 54 106 54 120 58 L120 104 C106 100 88 100 75 108 Z" strokeWidth="0.9" />
          <line x1="75" y1="62" x2="75" y2="108" strokeWidth="0.6" />
          {[0, 1].map((side) => [0, 1].map((blk) => [0, 1, 2, 3, 4].map((l) => {
            const y = 68 + blk * 18 + l * 2.2;
            return side === 0
              ? <line key={`${side}${blk}${l}`} x1="36" y1={y - 2 + l * 0} x2="69" y2={y + 1.4} strokeWidth="0.3" opacity="0.7" />
              : <line key={`${side}${blk}${l}`} x1="81" y1={y + 1.4} x2="114" y2={y - 2} strokeWidth="0.3" opacity="0.7" />;
          })))}
        </g>
        <text x="75" y="30" textAnchor="middle" fill={c.rule} fontSize="5" letterSpacing="2.8" fontFamily={SANS}>HYMN ARRANGEMENTS</text>
        <text x="75" y="148" textAnchor="middle" fill="#fff" fontSize="16" fontWeight="700" fontFamily={SERIF}>찬양의 하모니</text>
        <text x="75" y="162" textAnchor="middle" fill="#E9D9A6" fontSize="9" fontFamily={SERIF} letterSpacing="2">Vol. {c.roman}</text>
        <text x="75" y="178" textAnchor="middle" fill="#fff" fontSize="5.4" opacity="0.6" fontFamily={SANS}>{c.sub}</text>
      </>
    );
  }
  if (k === 'blue') {
    /* 갈보리 — 고난주간 칸타타. 수난의 붉은 면, 언덕 위 세 십자가 */
    return (
      <>
        <rect width="150" height="192" fill={c.ground} />
        <circle cx="96" cy="74" r="34" fill={c.rule} opacity="0.08" />
        <path d="M0 120 C34 110 60 96 96 92 C120 90 136 96 150 100 L150 192 L0 192 Z" fill="#33091670" />
        <g fill={c.rule}>
          <rect x="94.6" y="52" width="2.8" height="42" /><rect x="86" y="62" width="20" height="2.6" />
          <rect x="72.2" y="70" width="1.8" height="26" opacity="0.7" /><rect x="66.6" y="76" width="13" height="1.8" opacity="0.7" />
          <rect x="118.2" y="70" width="1.8" height="25" opacity="0.7" /><rect x="112.6" y="76" width="13" height="1.8" opacity="0.7" />
        </g>
        <text x="16" y="30" fill={c.rule} fontSize="5" letterSpacing="2.6" fontFamily={SANS} fontWeight="600">PASSION · {c.roman}</text>
        <text x="16" y="146" fill="#fff" fontSize="27" fontWeight="700" fontFamily={SERIF} letterSpacing="1">갈보리</text>
        <rect x="16" y="156" width="26" height="1.4" fill={c.rule} />
        <text x="16" y="172" fill="#fff" fontSize="6.6" fontFamily={SERIF}>고난주간 칸타타</text>
        <text x="16" y="181" fill="#fff" fontSize="5" opacity="0.6" fontFamily={SANS}>{c.sub}</text>
      </>
    );
  }
  if (k === 'teal') {
    /* 새벽의 노래 — 하늘색 종이에 파란 잉크: 지평선 위로 떠오르는 해와 굴려진 돌 */
    return (
      <>
        <g stroke={c.ink} fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d="M51 104 A24 24 0 0 1 99 104" strokeWidth="1" />
          {[-60, -30, 0, 30, 60].map((d) => (
            <line key={d} x1="75" y1="72" x2="75" y2="62" strokeWidth="0.8" transform={`rotate(${d} 75 104)`} />
          ))}
          <line x1="14" y1="104" x2="136" y2="104" strokeWidth="0.9" />
          <path d="M98 104 C98 94 104 88 112 88 C120 88 126 94 126 104" strokeWidth="0.8" />
          <circle cx="132" cy="99" r="5" strokeWidth="0.7" />
        </g>
        <text x="75" y="28" textAnchor="middle" fill={c.rule} fontSize="5" letterSpacing="2.8" fontFamily={SANS} fontWeight="600">EASTER CANTATA</text>
        <text x="75" y="146" textAnchor="middle" fill={c.ink} fontSize="18" fontWeight="900" fontFamily={SERIF}>새벽의 노래</text>
        <text x="75" y="160" textAnchor="middle" fill={c.ink} fontSize="6" fontFamily={SERIF} opacity="0.8">Song of the Dawn</text>
        <text x="75" y="178" textAnchor="middle" fill={c.ink} fontSize="5.2" opacity="0.6" fontFamily={SANS}>{c.sub}</text>
      </>
    );
  }
  if (k === 'orch') {
    /* 오케스트라 총보 — 여러 단이 묶인 총보의 구조 */
    return (
      <>
        <g opacity="0.22" stroke="#fff">
          {[0, 1, 2].map((sys) => (
            <g key={sys}>
              <path d={`M14 ${24 + sys * 40} q-5 18 0 36`} fill="none" strokeWidth="0.8" />
              {[0, 1, 2, 3, 4, 5].map((st) => (
                <g key={st}>{[0, 1, 2, 3, 4].map((l) => <line key={l} x1="18" y1={24 + sys * 40 + st * 6 + l * 1} x2="150" y2={24 + sys * 40 + st * 6 + l * 1} strokeWidth="0.22" />)}</g>
              ))}
            </g>
          ))}
        </g>
        <rect x="0" y="128" width="150" height="64" fill={c.ground} opacity="0.92" />
        <text x="16" y="28" fill={c.rule} fontSize="5" letterSpacing="2.6" fontFamily={SANS} fontWeight="600">FULL SCORE</text>
        <text x="16" y="150" fill="#fff" fontSize="17" fontWeight="700" fontFamily={SERIF}>오케스트라 총보</text>
        <text x="16" y="165" fill={c.rule} fontSize="9" fontFamily={SERIF} letterSpacing="1.5">Vol. {c.roman}</text>
        <text x="16" y="179" fill="#fff" fontSize="5.2" opacity="0.65" fontFamily={SANS}>{c.sub}</text>
      </>
    );
  }
  if (k === 'warm') {
    /* 한국 가곡 합창집 — 네 성부를 가로줄로, 가운데에 느슨한 보표 */
    return (
      <>
        <rect x="14" y="14" width="122" height="164" fill="none" stroke={c.rule} strokeWidth="0.7" opacity="0.8" />
        <g opacity="0.9">
          {[0, 1, 2, 3].map((i) => (
            <line key={i} x1="34" y1={74 + i * 9} x2="116" y2={74 + i * 9} stroke={c.rule} strokeWidth="0.7" />
          ))}
          <path d="M34 74 q20 -16 41 0 q21 16 41 0" fill="none" stroke={c.ink} strokeWidth="1.1" opacity="0.9" />
          <circle cx="54" cy="92" r="2.6" fill={c.ink} /><circle cx="75" cy="83" r="2.6" fill={c.ink} />
          <circle cx="96" cy="101" r="2.6" fill={c.ink} />
        </g>
        <text x="75" y="40" textAnchor="middle" fill={c.rule} fontSize="4.6" letterSpacing="2.6" fontFamily={SANS} fontWeight="600">{c.series}</text>
        <text x="75" y="140" textAnchor="middle" fill={c.ink} fontSize="15.5" fontWeight="900" fontFamily={SERIF}>한국 가곡</text>
        <text x="75" y="156" textAnchor="middle" fill={c.ink} fontSize="11" fontWeight="700" fontFamily={SERIF} opacity="0.9">합창집</text>
        <text x="75" y="170" textAnchor="middle" fill={c.ink} fontSize="5.6" fontFamily={SERIF} opacity="0.75">{c.sub} · VOL. {c.no}</text>
      </>
    );
  }
  if (k === 'sage') {
    /* 세계 민요 합창집 — 경위선을 머금은 둥근 지구 */
    return (
      <>
        <g opacity="0.95">
          <circle cx="75" cy="88" r="40" fill="none" stroke={c.rule} strokeWidth="0.9" />
          {[-20, 0, 20].map((d, i) => (
            <ellipse key={i} cx="75" cy={88 + d} rx={Math.sqrt(Math.max(1, 1600 - d * d))} ry="4.6"
              fill="none" stroke={c.rule} strokeWidth="0.5" opacity="0.7" />
          ))}
          {[14, 28].map((r, i) => (
            <ellipse key={'v' + i} cx="75" cy="88" rx={r} ry="40" fill="none" stroke={c.rule} strokeWidth="0.5" opacity="0.7" />
          ))}
          <line x1="75" y1="48" x2="75" y2="128" stroke={c.rule} strokeWidth="0.5" opacity="0.7" />
          <circle cx="60" cy="74" r="2.4" fill={c.ink} /><circle cx="92" cy="98" r="2.4" fill={c.ink} />
        </g>
        <text x="75" y="34" textAnchor="middle" fill={c.rule} fontSize="4.4" letterSpacing="2.2" fontFamily={SANS} fontWeight="600">{c.series}</text>
        <text x="75" y="152" textAnchor="middle" fill={c.ink} fontSize="15.5" fontWeight="900" fontFamily={SERIF}>세계 민요</text>
        <text x="75" y="167" textAnchor="middle" fill={c.ink} fontSize="11" fontWeight="700" fontFamily={SERIF} opacity="0.9">합창집</text>
        <text x="75" y="180" textAnchor="middle" fill={c.ink} fontSize="5" fontFamily={SANS} opacity="0.65">{c.sub}</text>
      </>
    );
  }
  if (k === 'inst') {
    /* 예배 전주곡집 — 오르간 파이프 */
    const hs = [40, 52, 64, 76, 64, 52, 40];
    return (
      <>
        <g>
          {hs.map((h, i) => (
            <g key={i}>
              <rect x={38 + i * 11} y={112 - h} width="7" height={h} rx="3.5" fill="none" stroke={c.ink} strokeWidth="0.8" />
              <path d={`M${38 + i * 11} ${112 - h + 10} l3.5 3 l3.5 -3`} fill="none" stroke={c.ink} strokeWidth="0.6" />
            </g>
          ))}
          <rect x="32" y="112" width="86" height="4" fill={c.ink} opacity="0.85" />
        </g>
        <text x="75" y="26" textAnchor="middle" fill={c.rule} fontSize="5" letterSpacing="2.8" fontFamily={SANS} fontWeight="600">PRELUDE · VOL. {c.no}</text>
        <text x="75" y="148" textAnchor="middle" fill={c.ink} fontSize="17" fontWeight="900" fontFamily={SERIF}>예배 전주곡집</text>
        <text x="75" y="162" textAnchor="middle" fill={c.ink} fontSize="6.4" fontFamily={SERIF} opacity="0.8">독주 · 실내악</text>
        <text x="75" y="180" textAnchor="middle" fill={c.ink} fontSize="5" opacity="0.6" fontFamily={SANS}>JOONGANG ART</text>
      </>
    );
  }
  /* piano — 예배 피아노 반주집: 아래쪽 건반 */
  const whites = Array.from({ length: 15 });
  return (
    <>
      <g transform="translate(0 142)">
        <rect x="0" y="0" width="150" height="50" fill="#fff" />
        {whites.map((_, i) => <line key={i} x1={i * 10} y1="0" x2={i * 10} y2="50" stroke={c.rule} strokeWidth="0.6" />)}
        {whites.map((_, i) => ([1, 2, 4, 5, 6].includes(i % 7) && i < 14
          ? <rect key={'b' + i} x={i * 10 - 3} y="0" width="6" height="30" fill={c.ink} /> : null))}
        <line x1="0" y1="0.5" x2="150" y2="0.5" stroke={c.ink} strokeWidth="1" />
      </g>
      <text x="16" y="30" fill={c.ink} fontSize="5" letterSpacing="2.6" fontFamily={SANS} fontWeight="600" opacity="0.8">PIANO · VOL. {c.no}</text>
      <text x="16" y="96" fill={c.ink} fontSize="19" fontWeight="900" fontFamily={SERIF}>예배 피아노</text>
      <text x="16" y="116" fill={c.ink} fontSize="19" fontWeight="900" fontFamily={SERIF}>반주집</text>
      <text x="16" y="130" fill={c.ink} fontSize="5.4" opacity="0.7" fontFamily={SANS}>{c.sub}</text>
      <text x="134" y="52" textAnchor="end" fill={c.ink} fontSize="34" fontWeight="500" fontFamily={SERIF} opacity="0.85">{c.no}</text>
    </>
  );
}

function Cover({ k, w = 150 }) {
  const c = COVER_SPEC[k] || COVER_SPEC.green;
  const [id] = useState(() => 'cv' + (++COVER_UID));
  return (
    <svg width={w} height={w * 1.28} viewBox="0 0 150 192" style={{ display: 'block' }} role="img" aria-label={c.ko + ' 표지'}>
      <defs>
        <linearGradient id={`${id}-spine`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#000" stopOpacity="0.28" />
          <stop offset="0.06" stopColor="#000" stopOpacity="0.06" />
          <stop offset="0.085" stopColor="#fff" stopOpacity="0.10" />
          <stop offset="0.12" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.05" />
        </linearGradient>
        <linearGradient id={`${id}-sky`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#0A1238" /><stop offset="0.7" stopColor="#1B2A6E" /><stop offset="1" stopColor="#24357F" />
        </linearGradient>
        <radialGradient id={`${id}-glow`}>
          <stop offset="0" stopColor="#FFF3C4" stopOpacity="0.55" /><stop offset="1" stopColor="#FFF3C4" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="150" height="192" fill={c.ground} />
      <CoverArt k={k} c={c} id={id} />
      <rect width="150" height="192" fill={`url(#${id}-spine)`} />
      <rect x="0.5" y="0.5" width="149" height="191" fill="none" stroke="rgba(0,0,0,.16)" strokeWidth="1" />
    </svg>
  );
}

/* ── 절기 표시 — 개신교에서 통용되는 최소 형태 ── */
function SeasonArt({ k, size = 38 }) {
  const S = '#203BA1';
  const L = { fill: 'none', stroke: S, strokeLinecap: 'square' };
  const art = {
    '부활절': (<><rect x="27.6" y="10" width="4.8" height="40" fill={S} />
      <rect x="17" y="21" width="26" height="4.8" fill={S} /></>),
    '성탄절': (<>
      <path d="M30 11 L33 26 L48 29 L33 32 L30 47 L27 32 L12 29 L27 26 Z" fill={S} />
      <g opacity="0.45">
        <line x1="13" y1="13" x2="19" y2="19" {...L} strokeWidth="1.2" />
        <line x1="47" y1="13" x2="41" y2="19" {...L} strokeWidth="1.2" />
        <line x1="13" y1="47" x2="19" y2="41" {...L} strokeWidth="1.2" />
        <line x1="47" y1="47" x2="41" y2="41" {...L} strokeWidth="1.2" />
      </g></>),
    '일반예배': (<>
      <path d="M30 20 C25 16 18 15 11 16 L11 43 C18 42 25 43 30 47" {...L} strokeWidth="1.9" />
      <path d="M30 20 C35 16 42 15 49 16 L49 43 C42 42 35 43 30 47" {...L} strokeWidth="1.9" />
      <line x1="30" y1="20" x2="30" y2="47" {...L} strokeWidth="1.4" />
      {[0, 1].map((n) => (
        <g key={n} opacity="0.45">
          <line x1={16} y1={24 + n * 6} x2={26} y2={24 + n * 6} {...L} strokeWidth="1.1" />
          <line x1={34} y1={24 + n * 6} x2={44} y2={24 + n * 6} {...L} strokeWidth="1.1" />
        </g>
      ))}</>),
  }[k];
  return (
    <svg viewBox="0 0 60 60" width={size} height={size} aria-hidden="true"
      style={{ display: 'block' }}>{art}</svg>
  );
}



/* ── 다가오는 절기 (D-day) ──
   메인 배너와 확실히 구분되도록 성탄은 버건디 면을 씁니다.
   파랑(메인 배너) vs 버건디(D-day)로 한 화면에서 겹쳐 보이지 않습니다. ── */
/* 절기 띠 그림 — 장식을 줄이고 상징 하나만 둡니다. 성탄은 베들레헴의 별, 부활은 떠오르는 해 */
function XmasArt() {
  const C = '#8A1F3D';
  return (
    <svg className="jm-up-bg" viewBox="0 0 420 240" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
      <defs>
        <radialGradient id="xa-glow"><stop offset="0" stopColor="#F2C46D" stopOpacity="0.45" /><stop offset="1" stopColor="#F2C46D" stopOpacity="0" /></radialGradient>
      </defs>
      <g opacity="0.16">{[0, 1, 2, 3, 4].map((l) => <line key={l} x1="0" y1={150 + l * 9} x2="420" y2={150 + l * 9} stroke={C} strokeWidth="0.8" />)}</g>
      <circle cx="300" cy="78" r="70" fill="url(#xa-glow)" />
      <path d="M300 30 L305 72 L346 78 L305 84 L300 126 L295 84 L254 78 L295 72 Z" fill={C} opacity="0.22" />
      <path d="M300 52 L302.5 75.5 L326 78 L302.5 80.5 L300 104 L297.5 80.5 L274 78 L297.5 75.5 Z" fill={C} opacity="0.35" />
      {[[214, 46, 1.6], [372, 40, 1.2], [394, 120, 1.4], [232, 120, 1], [158, 70, 1.1]].map(([x, y, r], i) => (
        <circle key={i} cx={x} cy={y} r={r} fill={C} opacity="0.35" />
      ))}
    </svg>
  );
}

function EasterArt() {
  const C = '#3D8BD0'; /* 부활절 — 하늘색 */
  return (
    <svg className="jm-up-bg" viewBox="0 0 420 240" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
      <g opacity="0.16">{[0, 1, 2, 3, 4].map((l) => <line key={l} x1="0" y1={150 + l * 9} x2="420" y2={150 + l * 9} stroke={C} strokeWidth="0.8" />)}</g>
      {[46, 70, 94, 118].map((r, i) => (
        <path key={r} d={`M${300 - r} 150 A${r} ${r} 0 0 1 ${300 + r} 150`} fill="none" stroke={C} strokeWidth={1.2 - i * 0.2} opacity={0.32 - i * 0.06} />
      ))}
      <circle cx="300" cy="150" r="24" fill={C} opacity="0.16" />
    </svg>
  );
}

/* ── 이번 절기 준비 ──
   11월에 들어온 지휘자의 질문은 하나입니다: "성탄 준비, 뭘 부르지?"
   예전에는 그 답이 절기 버튼 · D-day · 베스트 성탄 탭 · 성탄 컬렉션 네 곳에 흩어져 있었습니다.
   여기 한 블록에 모읍니다 — 언제까지(D-day) · 중앙아트 추천(컬렉션) · 지난 절기에 많이 부른 곡(직전 시즌 순위).
   12/24 — 남은 날을 끄거나 가까운 절기가 없어도 자리가 비지 않습니다(인광님: 「Dday 기능을 끌 경우 해당 영역이 너무 허전해 보이지 않을까?」).
   왼쪽 판이 그 컬렉션의 소개(제목 · 한 줄 · 악보)로 바뀌고 오른쪽 곡 목록은 그대로입니다. 어떤 컬렉션을 걸지는 관리자 > 홈 편성(자동 또는 하나 고름).
   기록: 전에는 절기가 가까울 때만 나타나, 부활절이 지난 뒤부터 성탄절 16주 전(9월 초)까지 다섯 달 넘게 자리가 통째로 없었음 */
function SeasonNow({ go, onOpen, onPreview }) {
  const next = SEASON_INFO
    .filter((x) => x.date && daysUntil(x.date) >= 0)
    .map((x) => ({ ...x, days: daysUntil(x.date), w: weeksUntil(x.date) }))
    .sort((a, b) => a.days - b.days)[0];
  /* 너무 이르면 남은 날을 띄우지 않습니다 — 6월에 '성탄절까지 27주'는 정보가 아니라 소음입니다 */
  const near = next && next.days <= (BEST_RULE.homeFrom[next.k] || 12) * 7 ? next : null;
  /* 시안 확인용 주소 — ?dday=off 이면 남은 날을 끈 모습, &reco=컬렉션 id 이면 그 컬렉션을 건 모습. 저장값은 건드리지 않습니다(12/26) */
  const qs = (() => { try { const q = new URLSearchParams(window.location.search); return { ...(q.get('dday') ? { dday: q.get('dday') !== 'off' } : {}), ...(q.get('reco') ? { coll: q.get('reco') } : {}) }; } catch (e) { return {}; } })();
  const { coll, left } = recoPick({ ...recoLoad(), ...qs }, COLLECTIONS.filter((c) => !c.pv && collLive(c)), near);
  if (!left) return null;
  const xmas = !!near && near.k === '성탄절';
  const d = near && localDay(near.date);
  const all = near ? PRODUCTS.filter((p) => p.season === near.k) : [];
  /* 중앙아트 추천은 최대 4곡 — 컬렉션에 더 넣어도 홈에는 앞의 4곡만(나머지는 컬렉션 화면에서) */
  const picks = coll ? coll.ids.map((i) => PRODUCTS.find((p) => p.id === i)).filter(Boolean).slice(0, 4) : [];

  const Row = ({ p, i, right }) => (
    <li>
      <span className="jm-now-n">{i + 1}</span>
      <button className="jm-now-cv" onClick={() => onPreview(p)} aria-label={`${p.title} 미리보기`}>
        <SongThumb p={p} w={54} mini />
      </button>
      <button className="jm-now-tx" onClick={() => onOpen(p.id)}>
        <b>{p.title}</b><em>{lineKo(p)}</em>
      </button>
      <strong className="jm-now-p">{won(p.price)}</strong>
      {right && <span className="jm-now-r">{right}</span>}
      <button className="jm-best-ls jm-now-ls" data-listen onClick={() => onPreview({ ...p, _play: true })}
        aria-label={`${p.title} 들어보기`}><Play size={12} /> 듣기</button>
    </li>
  );

  return (
    <section className="jm-season" data-picks={picks.length ? '1' : '0'} aria-label={left === 'days' ? `${next.k} 준비` : '중앙아트 추천'}>
      {left === 'coll' ? (
        <button className="ca-card jm-upc" data-tone={coll.tone} onClick={() => go('collection', coll.id)}>
          <span className="jm-upc-tx"><em>{collHead(coll, coll.ids.length)}</em><b data-len={coll.ko.length > 7 ? 'l' : 's'}>{coll.ko}</b>{coll.lead && <i>{coll.lead}</i>}<u>컬렉션 보기 <ChevronRight size={17} /></u></span>
          <span className="ca-card-pg" aria-hidden="true"><CollPages list={picks} k={3} /></span>
        </button>
      ) : <div className="jm-up" data-tone={xmas ? 'xmas' : 'easter'}>
        {xmas ? <XmasArt /> : <EasterArt />}
        <div className="jm-up-in">
          <div className="jm-up-l">
            {/* 12/23 — 「D-95」와 설명 네 줄을 「부활절까지 95일」 하나로. 기록: D-95 / 이번 절기 · 부활절 3월 28일 / 부활절 준비, 지금 시작하세요 / 사순절 순서까지 … 13주 남았습니다 */}
            <span className="jm-up-k">{next.k}까지</span>
            {next.days > 0
              ? <span className="jm-up-d" data-len={String(next.days).length}>{next.days}<i>일</i></span>
              : <span className="jm-up-d"><i>오늘입니다</i></span>}
            <span className="jm-up-w">{d.getMonth() + 1}월 {d.getDate()}일 {'일월화수목금토'[d.getDay()]}요일{next.w > 0 ? <><br />{next.w}주 남았습니다</> : null}</span>
          </div>
          <button className="jm-up-bt" onClick={() => go('season', next.k)}>
            {next.k} 악보 전체 {all.length}곡 <i>→</i>
          </button>
        </div>
      </div>}

      {/* 절기 순위(지난 시즌)는 두지 않습니다 — 홈의 순위는 '성가대가 많이 부른 곡' 하나(2026.11) */}
      {picks.length > 0 && (
        <div className="jm-now" data-cols="1">
          {picks.length > 0 && (
            <div className="jm-now-col">
              <div className="jm-now-h">
                <b>중앙아트 추천 {picks.length}곡</b>
                {left === 'days' && <span>컬렉션 · {coll.ko}</span>}
              </div>
              {left === 'days' && coll.lead && <p className="jm-now-lead">{coll.lead}</p>}
              <ol className="jm-now-list">
                {picks.map((p, i) => <Row key={p.id} p={p} i={i} />)}
              </ol>
              <button className="jm-now-more" onClick={() => go('collection', coll.id)}>
                {coll.flow ? '고른 이유와 부를 순서 보기' : coll.body || Object.values(coll.notes).some((x) => x.why) ? `고른 이유와 ${coll.ids.length}곡 보기` : `${coll.ids.length}곡 모두 보기`} <i>→</i>
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

/* ── 메인 배너 캐러셀 ── */
/* ══════════ 3D 악보 (메인 배너 1번 전용) ══════════
   Three.js로 악보가 떠 있는 장면을 그립니다.
   ── 안전장치 ──
   1) 평면 그림을 먼저 보여주고, 3D가 준비되면 바꿉니다
   2) 저사양 기기·애니메이션 최소화 설정이면 3D를 띄우지 않습니다
   3) 화면 밖으로 나가면 멈춥니다 (배터리·발열)
   4) 실패하면 조용히 평면 그림으로 남습니다 */
/* ── 메인 배너 그림 ──
   12/19: 배너 속 악보 종이도 목록 썸네일과 같은 표지형(ScoreThumb) — 가짜 음표 악보(ScorePage)는 미리보기 · 다운로드 창에서만.
   일러스트 대신 실제 화면에서 쓰는 악보 · 표지 · 구매 요소로 그립니다.
   실제 사진이 생기면 관리자 > 홈 편성 > 메인 배너에서 이미지로 바꿀 수 있습니다. */
function HeroArt({ kind, s: sl }) {
  const sample = PRODUCTS[0];
  if (kind === 'cantata' && sl) {
    /* 칸타타 곡집 — 표지 뒤로 수록곡 악보 1면이 빠져나온 모습(낱곡 썸네일과 같은 문법) */
    const song = PRODUCTS.find((x) => x.id === sl.song) || sample;
    const inBook = PRODUCTS.filter((x) => x.book === song.book);
    const n = inBook.length;
    return (
      <div className="jm-ha jm-ha-cant" aria-hidden="true">
        <div className="jm-ha-glow" />
        <div className="jm-ha-pg jm-ha-cant-pg"><ScoreThumb p={song} /></div>
        <span className="jm-ha-cant-cv"><Cover k={sl.cover} w={214} /></span>
        <div className="jm-ha-chip">
          <Headphones size={15} />
          <span><b>{n}곡 수록 · 미리듣기</b>낱곡 {won(Math.min(...inBook.map((x) => x.price)))}부터</span>
        </div>
      </div>
    );
  }
  if (kind === 'sheet') {
    return (
      <div className="jm-ha jm-ha-sheet" aria-hidden="true">
        <div className="jm-ha-glow" />
        <div className="jm-ha-pg jm-ha-pg-b"><ScoreThumb p={PRODUCTS[1] || sample} /></div>
        <div className="jm-ha-pg jm-ha-pg-a">
          <ScoreThumb p={sample} />
        </div>
        <div className="jm-ha-chip">
          <Printer size={15} />
          <span><b>20부 인쇄</b>성함 · 주문번호가 상단에 찍힙니다</span>
        </div>
      </div>
    );
  }
  if (kind === 'cover') {
    return (
      <div className="jm-ha jm-ha-covers" aria-hidden="true">
        <div className="jm-ha-glow" />
        <span className="cv1"><Cover k="coral" w={150} /></span>
        <span className="cv3"><Cover k="blue" w={150} /></span>
        <span className="cv2"><Cover k="green" w={196} /></span>
      </div>
    );
  }
  /* steps — 미리보기 → 부수 → 인쇄를 실제 화면 조각으로 */
  return (
    <div className="jm-ha jm-ha-steps" aria-hidden="true">
      <div className="jm-ha-glow" />
      <div className="jm-ha-card s1">
        <em>1 · 미리보기</em>
        <div className="jm-ha-mini"><ScoreThumb p={sample} /></div>
        <span>1면을 그대로 보고 고릅니다</span>
      </div>
      <div className="jm-ha-card s2">
        <em>2 · 부수 정하기</em>
        <div className="jm-ha-qty"><i>−</i><b>20<small>부</small></b><i>+</i></div>
        <div className="jm-ha-sum"><span>1,000원 × 20부</span><b>20,000원</b></div>
      </div>
      <div className="jm-ha-card s3">
        <em>3 · 바로 인쇄</em>
        <div className="jm-ha-print"><Printer size={22} /><span>결제하면 그 자리에서 PDF 발급</span></div>
      </div>
    </div>
  );
}

/* 배너 이름표 — 01 · 02 · 03 대신 무엇이 걸려 있는지 보여 줍니다(12/23). 관리자가 새로 적을 칸은 없습니다:
   「」 안의 이름 → 없으면 버튼 문구(통이미지는 대체 텍스트). 윗줄은 태그의 「·」 뒤 */
function heroName(s) {
  if (s.full) return { n: s.full.alt, k: '' };
  const q = /「(.+?)」/.exec(`${s.t1} ${s.t2}`);
  return { n: q ? q[1] : s.cta, k: (s.kicker || '').split('·').pop().trim() };
}

function Hero({ go, onPreview, quick = true }) {
  const [n, setN] = useState(0);
  const [on, setOn] = useState(true);       /* 고객이 누른 멈춤 · 시작 */
  const [hold, setHold] = useState(false);  /* 마우스가 올라가 있거나 탭이 가려진 동안 */
  const play = on && !hold;                 /* 12/23 — 전에는 하나로 써서, 멈춤을 눌러도 마우스가 벗어나면 다시 돌았음 */
  const touch = useRef(null);
  const list = HERO_SLIDES;
  const s = list[n];

  useEffect(() => {
    if (!play || list.length < 2) return undefined;
    if (typeof document !== 'undefined' && document.hidden) return undefined;
    const t = setTimeout(() => setN((v) => (v + 1) % list.length), 6500);
    return () => clearTimeout(t);
  }, [n, play, list.length]);

  useEffect(() => {
    const onVis = () => setHold(document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  const move = (d) => setN((v) => (v + d + list.length) % list.length);

  return (
    <>
      <section className="jm-hero" data-tone={s.tone}
        onPointerEnter={(e) => { if (e.pointerType === 'mouse') setHold(true); }} onPointerLeave={(e) => { if (e.pointerType === 'mouse') setHold(false); }}
        onTouchStart={(e) => { touch.current = [e.touches[0].clientX, e.touches[0].clientY]; }}
        onTouchEnd={(e) => {
          /* 휴대폰에서 옆으로 밀어 넘기기 — 세로로 내리는 동작과 섞이지 않게 가로가 두 배 이상일 때만 */
          if (!touch.current || list.length < 2) return;
          const dx = e.changedTouches[0].clientX - touch.current[0]; const dy = e.changedTouches[0].clientY - touch.current[1];
          touch.current = null; setHold(false);
          if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 2) move(dx < 0 ? 1 : -1);
        }}>
        {s.full ? (
          /* 통이미지 배너 — PC · 휴대폰 이미지를 따로 받습니다(관리자 > 메인 배너 > 통이미지). 배너 전체가 눌립니다 */
          <button className="jm-hero-full" key={s.id} onClick={() => go(...s.go)} aria-label={s.full.alt}>
            <picture>
              <source media="(max-width: 900px)" srcSet={s.full.mo} />
              <img src={s.full.pc} alt={s.full.alt} loading={n === 0 ? 'eager' : 'lazy'} decoding="async" />
            </picture>
          </button>
        ) : (
        <div className="jm-hero-in" key={s.id}>
          <div className="jm-hero-tx">
            <span className="jm-hero-k">{s.kicker}</span>
            <h1>{s.t1}<br />{s.t2}</h1>
            <p>{fillDate(s.sub)}</p>
            <button className="jm-hero-cta" onClick={() => go(...s.go)}>
              {s.cta} <i>→</i>
            </button>
          </div>
          <div className="jm-hero-art">
            {s.img
              ? <img src={s.img} alt="" className="jm-hero-img" />
              : <HeroArt kind={s.art} s={s} />}
          </div>
        </div>
        )}

        {list.length > 1 && (
          <div className="jm-hero-ctl">
            <div className="jm-hero-tabs">
              {list.map((x, i) => { const t = heroName(x); return (
                <button key={x.id} data-on={i === n ? '1' : '0'} onClick={() => setN(i)}
                  aria-current={i === n ? 'true' : undefined} aria-label={`${i + 1}번 배너 ${t.n}`}>
                  <i>{i === n && <em data-play={play ? '1' : '0'} key={`${s.id}-${play}`} />}</i>
                  <b>{t.n}</b>{t.k && <span>{t.k}</span>}
                </button>
              ); })}
            </div>
            <span className="jm-hero-no" aria-hidden="true"><b>{n + 1}</b> / {list.length}</span>
            <div className="jm-hero-arws">
              <button className="jm-arw" onClick={() => move(-1)} aria-label="이전 배너">‹</button>
              <button className="jm-arw" onClick={() => setOn(!on)}
                aria-label={on ? '자동 전환 멈춤' : '자동 전환 시작'}>{on ? '❙❙' : '▶'}</button>
              <button className="jm-arw" onClick={() => move(1)} aria-label="다음 배너">›</button>
            </div>
          </div>
        )}
      </section>

      {/* 바로 찾기 — 길 찾기 도구입니다. 콘텐츠가 아니라 '이정표'라서 한 줄로 얇게 둡니다.
          예전에는 큰 카드 3장이었고, 아래 '이번 절기 준비'와 같은 성탄 이야기를 반복했습니다.
          관리자 > 홈 편성 > '바로 찾기'에서 끌 수 있습니다. */}
      {quick && HOME_LAYOUT.pick && (
      <div className="jm-quick">
        <div className="jm-w jm-quick-in">
          <span className="jm-quick-q">바로 찾기</span>
          <div className="jm-quick-rows">
          <div className="jm-quick-r">
          <span className="jm-quick-l">절기</span>
          <div className="jm-quick-g" role="group" aria-label="예배로 찾기">
            {SEASON_INFO.map((x) => {
              const n = PRODUCTS.filter((p) => p.season === x.k).length;
              if (!n) return null; /* 곡이 없는 절기는 숨깁니다 */
              return (
                <button key={x.k} onClick={() => go('season', x.k)}>
                  <SeasonArt k={x.k} size={16} /> {x.k}<em>{n.toLocaleString()}</em>
                </button>
              );
            })}
          </div>
          </div>
          <div className="jm-quick-r">
          <span className="jm-quick-l">조건</span>
          <div className="jm-quick-g" role="group" aria-label="조건으로 찾기">
            {QUICK_CONDS.filter((c) => c.on).map((c) => {
              const n = quickCount(c);
              if (!n) return null;  /* 곡이 없는 조건은 숨깁니다 — 절기와 같은 규칙 */
              return (
                <button key={c.k + c.v} data-k="cond" onClick={() => go('filter', [c.k, c.v])}>
                  {c.n}<em>{n.toLocaleString()}</em>
                </button>
              );
            })}
            {/* 여기 없는 조건은 이 버튼으로 — 한 줄을 늘리지 않고 전부에 닿게 합니다 */}
            <button data-k="more" onClick={() => go('filter', 'all')}>조건 더 보기 <span aria-hidden="true">+</span></button>
          </div>
          </div>
          </div>
        </div>
      </div>
      )}
    </>
  );
}


/* ── 컬렉션 아트 ── */
/* 컬렉션 배경 — 후광·광선 같은 도상을 쓰지 않고
   오선과 지평선, 여백만으로 분위기를 만듭니다. */
/* 컬렉션 배경 — 세 가지 모두 깊은 색.
   오선과 지평선, 여백만으로 분위기를 만듭니다. */
function CollArt({ tone }) {
  const a = {
    /* 밤하늘 — 별과 오선(청년부 특송 등 연중 컬렉션) */
    night: (
      <>
        <defs>
          <linearGradient id="ctn" x1="0.2" y1="0" x2="0.8" y2="1">
            <stop offset="0" stopColor="#2A47B8" /><stop offset="1" stopColor="#141F5E" />
          </linearGradient>
        </defs>
        <rect width="600" height="340" fill="url(#ctn)" />

        {/* 오선 — 악보 사이트임을 잊지 않게 */}
        {[0, 1, 2, 3, 4].map((n) => (
          <line key={n} x1="0" y1={62 + n * 10} x2="600" y2={62 + n * 10}
            stroke="#fff" strokeWidth="0.5" opacity="0.13" />
        ))}

        {/* 별 */}
        {[[42, 96], [148, 74], [236, 158], [318, 122], [420, 152],
          [462, 62], [534, 100], [592, 52], [88, 200], [268, 214]].map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r={i % 3 === 0 ? 1.6 : 1} fill="#fff"
            opacity={0.35 + (i % 3) * 0.15} />
        ))}

      </>
    ),
    /* 고난주간 — 수난의 붉은 면, 언덕 위 세 십자가 */
    passion: (
      <>
        <defs>
          <linearGradient id="ctq" x1="0.2" y1="0" x2="0.8" y2="1">
            <stop offset="0" stopColor="#8A1F3D" /><stop offset="1" stopColor="#3B0A18" />
          </linearGradient>
        </defs>
        <rect width="600" height="340" fill="url(#ctq)" />
        {[0, 1, 2, 3, 4].map((n) => (
          <line key={n} x1="0" y1={62 + n * 10} x2="600" y2={62 + n * 10} stroke="#fff" strokeWidth="0.5" opacity="0.13" />
        ))}
        <path d="M0 236 C120 222 240 196 330 190 C430 186 520 206 600 222 L600 340 L0 340 Z" fill="#2A0711" opacity="0.8" />
        <g fill="#EDBCC8">
          {/* 좁은 카드에서도 잘리지 않게 가운데 쪽에 둡니다 */}
          <rect x="327" y="96" width="6" height="96" /><rect x="307" y="118" width="46" height="6" />
          <rect x="268" y="132" width="4" height="60" opacity="0.6" /><rect x="256" y="146" width="28" height="4" opacity="0.6" />
          <rect x="388" y="132" width="4" height="62" opacity="0.6" /><rect x="376" y="146" width="28" height="4" opacity="0.6" />
        </g>
      </>
    ),
    /* 부활절 — 하늘색 · 흰색(부활절 전례색). 맑은 하늘, 지평선(오선) 위로 떠오르는 흰 해 */
    dawn: (
      <>
        <defs>
          <linearGradient id="ctd" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#B9DCFF" /><stop offset="0.7" stopColor="#E3F1FF" /><stop offset="1" stopColor="#FFFFFF" />
          </linearGradient>
          <radialGradient id="ctds">
            <stop offset="0" stopColor="#FFFFFF" stopOpacity="0.95" /><stop offset="0.45" stopColor="#FFF4CF" stopOpacity="0.5" /><stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="600" height="340" fill="url(#ctd)" />
        <circle cx="430" cy="236" r="170" fill="url(#ctds)" />
        <g stroke="#FFFFFF" strokeWidth="2" opacity="0.9">
          {[-70, -45, -20, 0, 20, 45, 70].map((d) => (
            <line key={d} x1="430" y1="150" x2="430" y2="116" transform={`rotate(${d} 430 236)`} />
          ))}
        </g>
        <circle cx="430" cy="236" r="62" fill="#FFFFFF" stroke="#F1D58A" strokeWidth="2" />
        <rect x="0" y="236" width="600" height="104" fill="#FFFFFF" opacity="0.94" />
        {[0, 1, 2, 3, 4].map((n) => (
          <line key={n} x1="0" y1={236 + n * 11} x2="600" y2={236 + n * 11}
            stroke="#1F6FB2" strokeWidth={n === 0 ? 1.2 : 0.6} opacity={n === 0 ? 0.5 : 0.2} />
        ))}
      </>
    ),
    /* 대림절 — 보라. 대림환의 초 네 자루(하나씩 밝혀 가는 기다림) */
    advent: (
      <>
        <defs>
          <linearGradient id="cta" x1="0.2" y1="0" x2="0.8" y2="1">
            <stop offset="0" stopColor="#6A44A8" /><stop offset="1" stopColor="#24133F" />
          </linearGradient>
          <radialGradient id="ctag"><stop offset="0" stopColor="#FFE9A8" stopOpacity="0.9" /><stop offset="1" stopColor="#FFE9A8" stopOpacity="0" /></radialGradient>
        </defs>
        <rect width="600" height="340" fill="url(#cta)" />
        {[0, 1, 2, 3, 4].map((n) => (
          <line key={n} x1="0" y1={56 + n * 10} x2="600" y2={56 + n * 10} stroke="#fff" strokeWidth="0.5" opacity="0.14" />
        ))}
        <ellipse cx="330" cy="214" rx="150" ry="22" fill="#1B0F33" opacity="0.7" />
        {[[250, 1], [300, 1], [360, 1], [410, 0]].map(([x, lit], i) => (
          <g key={i}>
            {lit ? <circle cx={x} cy={128 + (i % 2) * 6} r="26" fill="url(#ctag)" /> : null}
            <rect x={x - 9} y={140 + (i % 2) * 6} width="18" height={70 - (i % 2) * 6} rx="2" fill={i === 2 ? '#E8B7C9' : '#C9B2E8'} />
            {lit ? <path d={`M${x} ${118 + (i % 2) * 6} q7 12 0 20 q-7 -8 0 -20z`} fill="#FFE9A8" /> : null}
          </g>
        ))}
      </>
    ),
    /* 성탄절 — 빨강. 별 하나와 오선 */
    christmas: (
      <>
        <defs>
          <linearGradient id="ctx" x1="0.2" y1="0" x2="0.8" y2="1">
            <stop offset="0" stopColor="#D02B3C" /><stop offset="1" stopColor="#6E0D19" />
          </linearGradient>
        </defs>
        <rect width="600" height="340" fill="url(#ctx)" />
        {[0, 1, 2, 3, 4].map((n) => (
          <line key={n} x1="0" y1={196 + n * 10} x2="600" y2={196 + n * 10} stroke="#fff" strokeWidth="0.6" opacity="0.18" />
        ))}
        <g transform="translate(340 112)">
          <path d="M0 -46 L11 -11 L46 0 L11 11 L0 46 L-11 11 L-46 0 L-11 -11 Z" fill="#FFF3D6" />
          <circle r="70" fill="none" stroke="#FFF3D6" strokeWidth="0.8" opacity="0.35" />
        </g>
        {[[120, 70], [220, 150], [470, 60], [520, 150], [70, 160]].map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r="2.4" fill="#FFF3D6" opacity="0.7" />
        ))}
      </>
    ),
    /* 연중 — 초록. 오선 위 새싹 */
    green: (
      <>
        <defs>
          <linearGradient id="ctg" x1="0.2" y1="0" x2="0.8" y2="1">
            <stop offset="0" stopColor="#2F7A55" /><stop offset="1" stopColor="#103424" />
          </linearGradient>
        </defs>
        <rect width="600" height="340" fill="url(#ctg)" />
        {[0, 1, 2, 3, 4].map((n) => (
          <line key={n} x1="0" y1={150 + n * 11} x2="600" y2={150 + n * 11} stroke="#fff" strokeWidth="0.6" opacity="0.16" />
        ))}
        <g fill="#BFE6C9" opacity="0.85">
          <path d="M330 150 C330 120 340 100 360 88 C356 112 348 130 330 150Z" />
          <path d="M330 150 C326 126 312 112 292 106 C298 128 310 142 330 150Z" />
          <rect x="328" y="148" width="4" height="46" />
        </g>
      </>
    ),
    /* 추수감사 — 황금. 밝은 면, 이삭 */
    harvest: (
      <>
        <defs>
          <linearGradient id="cth" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#F2CF8A" /><stop offset="0.7" stopColor="#FBEBCB" /><stop offset="1" stopColor="#FFF9EC" />
          </linearGradient>
        </defs>
        <rect width="600" height="340" fill="url(#cth)" />
        <g stroke="#9A5B12" strokeWidth="2" fill="#C9892E" opacity="0.8">
          {[300, 340, 380].map((x, k) => (
            <g key={x} transform={`rotate(${(k - 1) * 12} ${x} 230)`}>
              <line x1={x} y1="230" x2={x} y2="80" />
              {[0, 1, 2, 3, 4].map((n) => (
                <g key={n}>
                  <ellipse cx={x - 8} cy={96 + n * 18} rx="6" ry="10" transform={`rotate(-30 ${x - 8} ${96 + n * 18})`} />
                  <ellipse cx={x + 8} cy={96 + n * 18} rx="6" ry="10" transform={`rotate(30 ${x + 8} ${96 + n * 18})`} />
                </g>
              ))}
            </g>
          ))}
        </g>
        {[0, 1, 2, 3, 4].map((n) => (
          <line key={n} x1="0" y1={246 + n * 10} x2="600" y2={246 + n * 10} stroke="#9A5B12" strokeWidth="0.6" opacity="0.25" />
        ))}
      </>
    ),
    /* 기본 — 붉은 면. 밝은 배경과 파란 배너 사이에서 온기를 냅니다 */
    plain: (
      <>
        <defs>
          <linearGradient id="ctp" x1="0.15" y1="0" x2="0.85" y2="1">
            <stop offset="0" stopColor="#9E2547" /><stop offset="1" stopColor="#5E1428" />
          </linearGradient>
        </defs>
        <rect width="600" height="340" fill="url(#ctp)" />
        {[0, 1, 2].map((b) => (
          <g key={b}>
            {[0, 1, 2, 3, 4].map((l) => (
              <line key={l} x1="0" y1={94 + b * 82 + l * 9} x2="600" y2={94 + b * 82 + l * 9}
                stroke="#fff" strokeWidth="0.5" opacity="0.18" />
            ))}
          </g>
        ))}
        {[[150, 118], [246, 196], [356, 110], [462, 190]].map(([x, y], i) => (
          <g key={i} opacity="0.55">
            <ellipse cx={x} cy={y} rx="7.5" ry="5.6" fill="#fff" transform={`rotate(-20 ${x} ${y})`} />
            <line x1={x + 6.4} y1={y - 1} x2={x + 6.4} y2={y - 38}
              stroke="#fff" strokeWidth="1.5" />
          </g>
        ))}
        <circle cx="500" cy="176" r="92" fill="none" stroke="#fff" strokeWidth="0.7" opacity="0.16" />
      </>
    ),
  }[tone];
  return <svg viewBox="0 0 600 340" preserveAspectRatio="xMidYMid slice"
    style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, width: '100%', height: '100%' }} aria-hidden="true">{a}</svg>;
}

/* ── 홈: 컬렉션 배너 ── */

/* ── 컬렉션 상세 ── */
/* 지금 볼 수 있는 컬렉션 — 공개 시작 전 · 기간이 끝난 것 · 절기가 지난 것은 뺍니다 */
const collLive = (c) => {
  if (c.pv) return true; if (collState(c, dayKey(nowDate())) !== '공개중') return false;
  const si = SEASON_INFO.find((x) => x.k === c.season); return !(si && si.date && daysUntil(si.date) < 0);
};
const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const CollPages = ({ list, k }) => list.slice(0, k).map((p) => <span key={p.id}><ScoreThumb p={p} /></span>);
const CollCard = ({ c, go }) => (
  <button className="ca-card" data-tone={c.tone} onClick={() => go('collection', c.id)}>
    <span className="ca-card-tx"><b>{c.ko}</b>{c.lead && <i>{c.lead}</i>}<em>{collShort(c)}</em></span>
    <span className="ca-card-pg" aria-hidden="true"><CollPages list={c.ids.map((i) => PRODUCTS.find((p) => p.id === i)).filter(Boolean)} k={3} /></span>
  </button>);
/* 컬렉션 모음(12/24) — 메뉴 「컬렉션」의 첫 화면. 관리자 목록 순서대로, 지금 볼 수 있는 것만. 종류가 둘 이상이고 다섯 개를 넘으면 종류로 거릅니다.
   카드는 몇 개든 모두 같은 크기입니다(12/24 인광님: 「사이즈를 그냥 동일하게 하면 어때?」). 넓은 화면 세 칸 · 태블릿 두 칸 · 휴대폰 한 칸, 왼쪽부터 채우고 남는 칸은 비웁니다.
   하나뿐이면 모음을 건너뛰고 바로 그 컬렉션, 하나도 없으면 메뉴에서도 숨깁니다. 열두 개를 넘으면 「더 보기」(열두 개씩).
   기록(12/24 오후 2시까지): 맨 윗줄을 1~3칸으로 크게 두어 빈칸을 없앴으나, 개수에 따라 크기가 달라져 레이아웃이 매번 달라 보였음 */
function CollectionIndex({ go }) {
  const [k, setK] = useState(''); const [more, setMore] = useState(0);
  const live = COLLECTIONS.filter((c) => !c.pv && collLive(c)); const kinds = Object.keys(COLL_KINDS).filter((x) => live.some((c) => c.kind === x));
  const all = live.filter((c) => !k || c.kind === k); const list = all.slice(0, 12 * (more + 1));
  return (
    <div className="ca ci"><div className="jm-w">
      <div className="jm-crumb jm-crumb-l"><button onClick={() => go('home')}>홈</button> <span>·</span> 컬렉션</div>
      <h1>컬렉션</h1><p className="ci-lead">중앙아트가 고르고 순서와 이유를 붙인 악보 묶음입니다.</p>
      {kinds.length > 1 && live.length > 5 && <div className="ci-tabs">{['', ...kinds].map((x) => <button key={x || 'all'} aria-pressed={k === x} onClick={() => { setK(x); setMore(0); }}>{x ? COLL_KINDS[x].short : '전체'}</button>)}</div>}
      {list.length ? <div className="ca-cards ci-cards">{list.map((c) => <CollCard key={c.id} c={c} go={go} />)}</div> : <p className="ci-none">지금 열려 있는 컬렉션이 없습니다.</p>}
      {all.length > list.length && <button className="ci-more" onClick={() => setMore(more + 1)}>컬렉션 더 보기 <span>{all.length - list.length}개 남음</span></button>}
    </div></div>);
}
/* A 배너형 컬렉션(12/24) — 중앙아트가 순서와 이유를 붙여 건네는 제안. 상품 목록과 다르게 읽히도록 곡마다 「부르는 때 · 고른 이유」를 앞에 둡니다.
   절기 · 사람 · 주제 어느 컬렉션이든 같은 틀을 씁니다(12/24 오후) — 비어 있는 칸은 자리째 빠지고, 이름표가 같은 곡이 이어지면 한 묶음으로 보입니다.
   왼쪽은 제안(곡 순서), 오른쪽은 한 번에 담기. 곡 수가 7곡을 넘으면(data-many) 줄을 낮춰 길어지지 않게 합니다(관리자 최대 12곡).
   전(기록): 밝은 머리 + ABOUT 문단 + 상품 카드 격자. 「전체 담기 4,000원」은 글자뿐이라 담을 수 없었음 */
function CollectionA({ c, items, sDays, go, onOpen, onPreview, onAddMany, onPerson }) {
  const [qty, setQty] = useState(() => choirGet() || 20);
  const [off, setOff] = useState([]); const [done, setDone] = useState(false);
  const box = useRef(null);
  const note = (p) => (c.notes || {})[p.id] || {};
  const n = (p) => Math.max(minQty(p), qty);
  const on = items.filter((p) => !off.includes(p.id)); const sum = on.reduce((t, p) => t + p.price * n(p), 0);
  const flip = (p) => { setDone(false); setOff((o) => (o.includes(p.id) ? o.filter((x) => x !== p.id) : [...o, p.id])); };
  const step = (v) => { setDone(false); setQty(Math.max(1, Math.min(999, v || 1))); };
  const add = () => { if (!on.length) return; onAddMany(on.map((p) => ({ p, qty: n(p) }))); setDone(true); };
  const min = on.filter((p) => minQty(p) > qty);
  /* 다른 컬렉션 — 같은 종류를 앞에 두고 세 개까지. 더 있으면 모음으로 */
  const live = COLLECTIONS.filter((x) => x.id !== c.id && !x.pv && collLive(x));
  const others = [...live.filter((x) => x.kind === c.kind), ...live.filter((x) => x.kind !== c.kind)].slice(0, 3);
  const who = c.person && c.person.name ? c.person : null; const whoN = who ? PRODUCTS.filter((p) => peopleOf(p).some((x) => x.name === who.name)).length : 0;
  return (
    <div className="ca" data-tone={c.tone}>
      <section className="ca-hero">
        <div className="ca-hero-in">
          <div className="ca-hero-tx">
            <div className="jm-crumb jm-crumb-l"><button onClick={() => go('home')}>홈</button> <span>·</span> {live.length + (c.pv ? 0 : 1) > 1 ? <button onClick={() => go('collection', '')}>컬렉션</button> : '컬렉션'}</div>
            <p className="ca-by">{items.length ? collHead(c, items.length) : '악보를 넣으면 여기부터 채워집니다'}{sDays !== null && sDays > 0 ? <b>{c.season}까지 {sDays}일</b> : null}</p>
            <h1 data-len={c.ko.length > 9 ? 'l' : 's'}>{c.ko}</h1>
            {c.lead && <p className="ca-lead">{c.lead}</p>}
            <div className="ca-acts">
              {items[0] && <button className="ca-bt is-main" data-listen onClick={() => onPreview({ ...items[0], _play: true })}><Play size={16} /> 첫 곡부터 듣기</button>}
              {items.length > 0 && <button className="ca-bt" onClick={() => box.current && box.current.scrollIntoView({ behavior: 'smooth', block: 'center' })}>{items.length > 1 ? `${items.length}곡 한 번에 담기` : '장바구니에 담기'}</button>}
            </div>
          </div>
          {/* 수록곡 첫 면을 순서대로 — 뒤 곡일수록 한 칸씩 올라갑니다 */}
          <div className="ca-steps" data-n={Math.min(5, items.length)} aria-hidden="true"><CollPages list={items} k={5} /></div>
        </div>
      </section>

      <div className="jm-w ca-body">
        <div className="ca-main">
          {c.body && <p className="ca-say">{c.body}</p>}
          {who && (who.photo || who.intro || whoN > items.length) && (
            <section className="ca-who" data-photo={who.photo ? '1' : '0'}>
              {who.photo && <img src={who.photo} alt={`${who.name} 사진`} />}
              <div><h2>{who.name}<span>{who.role || '편곡'}</span></h2>
                {who.intro && <p>{who.intro}</p>}
                {whoN > items.length && <button onClick={() => onPerson(who.name)}>{who.name} 악보 전체 {whoN}곡 보기 <ChevronRight size={16} /></button>}</div>
            </section>)}
          <ol className="ca-list" data-flow={c.flow ? '1' : '0'} data-many={items.length > 7 ? '1' : '0'}>
            {items.map((p, i) => (
              <li key={p.id} style={{ '--tint': tintOf(p) }} data-head={i === 0 || note(p).label !== note(items[i - 1]).label ? '1' : '0'} data-none={note(p).label ? '0' : '1'}>
                {note(p).label && (i === 0 || note(p).label !== note(items[i - 1]).label) && <p className="ca-when">{note(p).label}</p>}
                <button className="ca-th" onClick={() => onPreview(p)} aria-label={`${p.title} 악보 미리보기`}><SongThumb p={p} w={118} /></button>
                <div className="ca-tx">
                  <h2><button onClick={() => onOpen(p.id)}>{p.title}</button></h2>
                  <p className="ca-spec">{lineKo(p)}{p.dur ? ` · ${p.dur}` : ''}</p>
                  {(note(p).why || p.desc) && <p className="ca-why">{note(p).why || p.desc}</p>}
                  <div className="ca-row">
                    <button data-listen onClick={() => onPreview({ ...p, _play: true })}><Play size={14} /> 듣기</button>
                    <button onClick={() => onPreview(p)}>악보 보기</button>
                    <span>1부 {won(p.price)}{minQty(p) > 1 ? ` · ${minQty(p)}부부터` : ''}</span>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </div>
        {items.length > 0 && <aside className="ca-side"><div className="ca-box" ref={box}>
          <h3>{items.length > 1 ? '한 번에 담기' : '장바구니에 담기'}</h3>
          <div className="ca-q"><span>성가대 부수</span>
            <div className="jm-qty"><button onClick={() => step(qty - 1)} disabled={qty <= 1} aria-label="한 부 빼기"><Minus size={14} /></button>
              <input inputMode="numeric" aria-label="성가대 부수" value={qty} onChange={(e) => step(Number(e.target.value.replace(/\D/g, '')))} />
              <button onClick={() => step(qty + 1)} aria-label="한 부 더하기"><Plus size={14} /></button></div></div>
          <ul>{items.map((p) => (
            <li key={p.id} data-on={off.includes(p.id) ? '0' : '1'}><label><input type="checkbox" checked={!off.includes(p.id)} onChange={() => flip(p)} /><span>{p.title}{minQty(p) > qty && !off.includes(p.id) ? <em>{minQty(p)}부부터라 {minQty(p)}부</em> : null}</span></label><b>{won(p.price * n(p))}</b></li>))}</ul>
          <p className="ca-sum"><span>{on.length}곡 합계</span><b>{won(sum)}</b></p>
          {done
            ? <button className="ca-add" data-done="1" onClick={() => go('cart')}><Check size={17} /> 담았습니다 · 장바구니 보기</button>
            : <button className="ca-add" disabled={!on.length} onClick={add}>{on.length ? `${on.length}곡 장바구니에 담기` : '담을 곡을 골라 주세요'}</button>}
        </div></aside>}
      </div>

      {others.length > 0 && (
        <section className="ca-more"><div className="jm-w">
          <div className="ca-more-h"><h2>다른 컬렉션</h2>{live.length > 3 && <button onClick={() => go('collection', '')}>컬렉션 전체 {live.length + (c.pv ? 0 : 1)}개 보기 <ChevronRight size={16} /></button>}</div>
          <div className="ca-cards">{others.map((x) => <CollCard key={x.id} c={x} go={go} />)}</div>
        </div></section>)}
    </div>
  );
}

function CollectionPage({ id, go, onOpen, onPreview, onAddMany, onPerson, mag = false, skin = 'a' }) {
  if (IS_PV && !COLLECTIONS.some((x) => x.pv)) return <div style={{ minHeight: '80vh' }} />;
  const live = COLLECTIONS.filter((x) => !x.pv && collLive(x));
  if (!id && skin === 'a' && !mag && live.length !== 1) return <CollectionIndex go={go} />;
  return <CollectionOne id={id || (COLLECTIONS.find(collLive) || {}).id} {...{ go, onOpen, onPreview, onAddMany, onPerson, mag, skin }} />;
}
function CollectionOne({ id, go, onOpen, onPreview, onAddMany, onPerson, mag = false, skin = 'a' }) {
  const c = COLLECTIONS.find((x) => x.id === id) || {};
  if (!c.id || !collLive(c)) return (   /* 공개 전 · 끝난 컬렉션 · 없는 주소 (A-06 예외). 전(기록): 첫 컬렉션이 대신 열렸음 */
    <div className="jm-w jm-page"><div className="jm-ttl"><h2>지금은 볼 수 없는 컬렉션입니다</h2><p>공개 기간이 아니거나 주소가 바뀌었습니다.</p></div>
      <div className="jm-mid"><button className="jm-bt jm-bt-main" onClick={() => go('home')}>홈으로 가기</button></div></div>
  );
  const sInfo = SEASON_INFO.find((x) => x.k === c.season);
  const sDays = sInfo && sInfo.date ? daysUntil(sInfo.date) : null;
  const items = c.ids.map((i) => PRODUCTS.find((p) => p.id === i)).filter(Boolean);
  const total = items.reduce((s2, p) => s2 + p.price, 0);
  if (skin === 'a' && !mag) return <CollectionA key={c.id} c={c} items={items} sDays={sDays} go={go} onOpen={onOpen} onPreview={onPreview} onAddMany={onAddMany} onPerson={onPerson} />;
  if (skin === 'c') return <JcCollection c={c} items={items} total={total} sDays={sDays} go={go} onOpen={onOpen} onPreview={onPreview} />;

  return (
    <>
      {mag ? (
        /* B 매거진형 — 목차형 표지: 큰 제목 + 근거 숫자 + 수록곡 목차(줄마다 듣기) */
        <section className="jx jx-ch" data-tone={c.tone}>
          <div className="jm-w jx-ch-in">
            <div>
              <div className="jm-crumb jm-crumb-l">
                <button onClick={() => go('home')}>홈</button> <span>·</span> 컬렉션 <span>·</span> {c.ko}
              </div>
              <p className="jx-label"><span>COLLECTION</span>{c.en && <span>{c.en}</span>}</p>
              <h1>{c.ko}</h1>
              <p className="jx-ch-lead">{c.lead}</p>
              <dl className="jx-stats">
                <div><dt>수록곡</dt><dd>{items.length}<small>곡</small></dd></div>
                <div><dt>전체 담기</dt><dd>{total.toLocaleString('ko-KR')}<small>원</small></dd></div>
                {sDays !== null && sDays >= 0
                  ? <div><dt>{c.season}까지</dt><dd>{sDays}<small>일</small></dd></div>
                  : <div><dt>{collTag(c)[0]}</dt><dd style={{ fontSize: 26 }}>{collTag(c)[1]}</dd></div>}
              </dl>
              {items[0] && (
                <div className="jx-acts">
                  <button className="jx-bt is-ink" data-listen onClick={() => onPreview({ ...items[0], _play: true })}>
                    <Play size={16} /> 첫 곡부터 듣기</button>
                </div>
              )}
            </div>
            <ol className="jx-toc">
              {items.map((p, i) => (
                <li key={p.id}>
                  <span className="jx-toc-n">{String(i + 1).padStart(2, '0')}</span>
                  <button className="jx-toc-t" onClick={() => onOpen(p.id)}>
                    <b>{p.title}</b><em>{p.voice} · {LEVELS[p.level]} · {won(p.price)}</em>
                  </button>
                  <button className="jx-play" data-listen onClick={() => onPreview({ ...p, _play: true })}
                    aria-label={`${p.title} 들어보기`}><Play size={16} /></button>
                </li>
              ))}
            </ol>
          </div>
        </section>
      ) : (
        /* A — 밝은 면에 짙은 글자(부활절), 어두운 면에 흰 글자. 오른쪽에 수록곡 악보 1면을 겹쳐 둡니다 */
        <div className="jm-collhero" data-tone={c.tone}>
          <CollArt tone={c.tone} />
          <div className="jm-collhero-in">
            <div>
              <div className="jm-crumb jm-crumb-l">
                <button onClick={() => go('home')}>홈</button> <span>·</span> 컬렉션 <span>·</span> {c.ko}
              </div>
              <span className="jm-collhero-en">{c.en}</span>
              <h2>{c.ko}</h2>
              <p>{c.lead}</p>
              <div className="jm-collhero-acts">
                {items[0] && (
                  <button className="jm-collhero-ls" data-listen onClick={() => onPreview({ ...items[0], _play: true })}>
                    <Play size={14} /> 첫 곡부터 듣기</button>
                )}
                <span className="jm-collhero-n"><span><b>{items.length}</b>곡 · {c.season}</span></span>
              </div>
            </div>
            <div className="jm-collhero-pg" aria-hidden="true">
              {items.slice(0, 3).map((p) => <span key={p.id}><ScoreThumb p={p} /></span>)}
            </div>
          </div>
        </div>
      )}

      <div className="jm-w jm-page">
        {c.body && (<div className="jm-st" style={{ borderBottom: '1px solid var(--ln2)' }}>
          <div className="jm-st-h"><span>ABOUT</span><h3>이렇게 골랐습니다</h3></div>
          <div className="jm-st-b"><p>{c.body}</p></div>
        </div>)}

        <div className="jm-sect">
          <div className="jm-sect-l">
            <span className="jm-sect-n">수록</span>
            <div><h3>컬렉션에 담긴 {items.length}곡</h3>
              <p>낱곡으로 필요한 것만 고르셔도 됩니다</p></div>
          </div>
          <div className="jm-coll-sum">
            <span>전체 담기</span>
            <b>{won(total)}</b>
          </div>
        </div>

        <div className="jm-grid" style={{ paddingTop: 0 }}>
          {items.map((p) => (
            <div key={p.id} className="jm-gi" style={{ '--tint': tintOf(p) }}><ProductCard p={p} onOpen={onOpen} onPreview={onPreview} line /></div>
          ))}
        </div>

        <div className="jm-sect">
          <div className="jm-sect-l">
            <span className="jm-sect-n">다른</span>
            <div><h3>다른 컬렉션</h3><p>절기에 맞춰 새로 열립니다</p></div>
          </div>
        </div>
        <div className="jm-colls">
          {COLLECTIONS.filter((x) => x.id !== c.id).map((x) => (
            <button key={x.id} className="jm-coll" data-tone={x.tone}
              onClick={() => go('collection', x.id)}>
              <CollArt tone={x.tone} />
              <span className="jm-coll-tx">
                <em>{x.en}</em><b>{x.ko}</b><i>{collShort(x)}</i>
              </span>
            </button>
          ))}
        </div>
      </div>
    </>
  );
}

function BookRail({ go }) {
  /* 어떤 곡집을 어떤 순서로 보여줄지는 관리자 > 홈 편성 > 곡집으로 찾기에서 고릅니다 */
  const books = HOME_LAYOUT.books.map((name) => ({
    name, cover: BOOK_INFO[name]?.cover,
    n: PRODUCTS.filter((p) => p.book === name).length,
  }));
  return (
    <div className="jm-books">
      {books.slice(0, 4).map((b) => (
        <button key={b.name} className="jm-book-c" style={{ '--tint': tintOf({ book: b.name, cover: b.cover }) }} onClick={() => go('book', b.name)}>
          <span className="jm-book-img"><Cover k={b.cover} w={156} /></span>
          <b>{b.name}</b>
          <em>수록곡 {b.n}곡</em>
        </button>
      ))}
    </div>
  );
}

/* ── 5. 재방문자용 바로가기 ── */
function Welcome({ user, go, count }) {
  return (
    <div className="jm-wel">
      <div>
        <b>{user.name}님, 다시 오셨네요</b>
        <em>{count > 0 ? `구매하신 악보 ${count}곡이 악보함에 있습니다.` : '아직 구매하신 악보가 없습니다.'}</em>
      </div>
      <button onClick={() => go('library')}>내 악보함 →</button>
    </div>
  );
}

/* ── 베스트 (성가대가 많이 부른 곡) ── */
/* 집계 기간·갱신일은 관리자 > 홈 편성 > 베스트 순위에서 설정합니다 */
/* 집계 기간을 오늘 기준으로 계산합니다.
   관리자에서 기간·갱신 주기를 바꾸면 이 값이 따라 바뀝니다. */
function bestMeta() {
  const fmt = (d, withYear) =>
    (withYear ? d.getFullYear() + '년 ' : '') + (d.getMonth() + 1) + '월 ' + d.getDate() + '일';
  const today = nowDate();
  today.setHours(0, 0, 0, 0);
  /* 가장 가까운 지난 주일 */
  const last = new Date(today);
  last.setDate(last.getDate() - last.getDay());
  const next = new Date(last);
  next.setDate(next.getDate() + 7);
  const from = new Date(last);
  from.setMonth(from.getMonth() - 3);
  return {
    from: fmt(from, true), to: fmt(last, false),
    updated: fmt(last, false) + ' 주일', next: fmt(next, false) + ' 주일',
  };
}
const BEST_META = bestMeta();

function Best({ go, onOpen, onPreview }) {
  /* 절기별 순위는 위 '이번 절기 준비'의 '지난 절기 많이 부른 곡'으로 옮겼습니다.
     여기는 최근 3개월 전체 순위 하나만 둡니다 — 탭이 있으면 같은 절기 이야기가 홈에 또 나옵니다. */
  const sb = null;
  const tab = '전체';
  const list = PRODUCTS.filter((p) => p.sales > 0).sort((a, b) => b.sales - a.sales).slice(0, 5);
  /* 판매 부수는 1위가 100부를 넘은 뒤부터 — 오픈 직후 「3부 판매」는 오히려 고르기 어렵게 만듭니다 */
  const showQty = !!list[0] && list[0].sales >= 100;

  return (
    <>
      <div className="jm-sect">
        <div className="jm-sect-l">
          <span className="jm-sect-n">베스트</span>
          <div>
            <h3>성가대가 많이 부른 곡</h3>
            {sb ? (
              <p>
                <b>{sb.label}</b>({sb.range}) 판매 부수 기준
                <span className="jm-best-upd">지난 시즌 확정 순위</span>
              </p>
            ) : (
              <p>
                <b>{BEST_META.from} ~ {BEST_META.to}</b> 판매 부수 기준
                <span className="jm-best-upd">{BEST_META.updated} 집계</span>
              </p>
            )}
          </div>
        </div>
        <button className="jm-sect-more" onClick={() => go('filter', 'best')}>전체 보기 <span>→</span></button>
      </div>

      {list.length === 0 ? (
        <div className="jm-best-none">
          <b>{tab} 악보는 아직 집계된 판매 기록이 없습니다.</b>
          {BEST_META.from} 이후 판매된 곡만 순위에 오릅니다.
        </div>
      ) : (
        <ol className="jm-best">
          {list.map((p, i) => (
            <li key={p.id} data-first={i === 0 ? '1' : '0'} style={i === 0 ? { '--tint': tintOf(p, 0.24) } : undefined}>
              <span className="jm-best-k">
                <span className="jm-best-r" data-top={i < 3 ? '1' : '0'}>{i + 1}</span>
                <span className="jm-best-m" data-k={p.move === 'new' ? 'new' : p.move.startsWith('▲') ? 'up'
                  : p.move.startsWith('▼') ? 'dn' : 'same'}
                  aria-label={p.move === 'new' ? '새로 오름' : p.move === '—' ? '변동 없음' : `지난주 대비 ${p.move}`}>{p.move === 'new' ? 'NEW' : p.move}</span>
              </span>
              <button className="jm-best-th" onClick={() => onPreview(p)}
                aria-label={`${p.title} 미리보기`}>
                {/* 1위만 곡집 표지 + 악보로 크게. 2위부터는 악보 종이만 */}
                {i === 0 ? <SongThumb p={p} w={210} /> : <SongThumb p={p} w={58} mini />}
              </button>
              <button className="jm-best-tx" onClick={() => onOpen(p.id)}>
                <b>{p.title}</b>
                <em>{lineKo(p)}</em>
                <em className="jm-best-bk">{bookName(p)}</em>
              </button>
              <span className="jm-best-f">
                <span className="jm-best-p"><b>{won(p.price)}</b>{showQty && <em>{p.sales.toLocaleString()}부 판매</em>}</span>
                {/* 목록에서 바로 듣기 — 상세로 들어가지 않아도 곡을 비교해 들을 수 있게 */}
                <span className="jm-best-acts">
                  <button className="jm-best-ls" data-listen onClick={() => onPreview({ ...p, _play: true })}
                    aria-label={`${p.title} 들어보기`}><Play size={13} /> 듣기</button>
                  <button className="jm-best-bt" onClick={() => onOpen(p.id)} aria-label={`${p.title} 구매`}>구매</button>
                </span>
              </span>
            </li>
          ))}
        </ol>
      )}
      {sb ? (
        <p className="jm-best-note">
          성가대는 해마다 같은 절기에 비슷한 곡을 고르십니다. 그래서 절기 탭은
          <b> 지난 {tab} 시즌에 실제로 많이 부른 곡</b>을 보여드립니다.{' '}
          <span>순위 옆 숫자는 그 시즌의 판매 부수입니다.</span>
        </p>
      ) : (
        <p className="jm-best-note">
          최근 석 달 동안 판매 부수가 많은 순서입니다.
          순위는 <b>매주 주일</b>에 새로 집계되며, 다음 갱신은 {BEST_META.next}입니다.{' '}
          <span>순위 옆 표시는 지난주 대비 변동입니다.</span>
        </p>
      )}
    </>
  );
}

function Section({ title, sub, index, items, onOpen, onPreview, onMore }) {
  return (
    <>
      <div className="jm-sect">
        <div className="jm-sect-l">
          <span className="jm-sect-n">{index}</span>
          <div>
            <h3>{title}</h3>
            <p>{sub}</p>
          </div>
        </div>
        {onMore && (
          <button className="jm-sect-more" onClick={onMore}>전체 보기 <span>→</span></button>
        )}
      </div>
      <div className="jm-grid" style={{ paddingTop: 0 }}>
        {/* 바탕은 곡집 표지 색을 옅게 — 흰 악보 종이가 또렷이 보입니다(tintOf) */}
        {items.map((p) => (
          <div key={p.id} className="jm-gi" style={{ '--tint': tintOf(p) }}><ProductCard p={p} onOpen={onOpen} onPreview={onPreview} line /></div>
        ))}
      </div>
    </>
  );
}

function Home({ go, onOpen, onPreview, user, ownCount }) {
  return (
    <>
      <Hero go={go} onPreview={onPreview} />
      {/* 12/22 A안 가시성 업그레이드(jm-hx) — 대표님이 좋게 본 B(매거진형)의 구조 요소를 A에 담음:
          큰 제목 · 굵은 줄, 순위 띠 배경, 큰 순위 숫자, 진한 절기 D-day. A의 카탈로그 구조는 그대로 */}
      <div className="jm-w jm-hx" style={{ paddingBottom: 'var(--s8)' }}>
        {user && <Welcome user={user} go={go} count={ownCount} />}

        {HOME_LAYOUT.season && <SeasonNow go={go} onOpen={onOpen} onPreview={onPreview} />}

        {/* 새 곡을 순위보다 위로 — 순위만 이어지지 않게(2026.11) */}
        <Section index="신규" title="새로 올라온 곡" sub="최근에 등록한 악보입니다"
          items={newestSongs().slice(0, 4)}
          onOpen={onOpen} onPreview={onPreview} onMore={() => go('list', '찬양곡')} />

        {/* 팔린 곡이 세 곡이 안 되면(오픈 직후) 순위 칸을 숨깁니다 — 0부 팔린 곡에 순위를 매기지 않음 */}
        {PRODUCTS.filter((p) => p.sales > 0).length >= 3 && (
          <div className="jm-hx-band"><Best go={go} onOpen={onOpen} onPreview={onPreview} /></div>
        )}

        {/* 컬렉션 레일은 홈에서 뺐습니다. 이번 절기의 컬렉션은 위 '이번 절기 준비'에 들어가고,
            그 외 컬렉션은 상단 메뉴 '컬렉션'에서 봅니다. 홈에 같은 절기 이야기가 두 번 나오지 않게. */}

        <div className="jm-sect">
          <div className="jm-sect-l">
            <span className="jm-sect-n">곡집</span>
            <div><h3>곡집으로 찾기</h3><p>익숙한 곡집에서 필요한 곡만 골라보세요</p></div>
          </div>
        </div>
        <BookRail go={go} />
      </div>
    </>
  );
}

/* ══════════ 홈 시안 B · C (A안과 같은 데이터 · 같은 이동) ══════════
   B 서점형 — 종이 바탕 · 먹색 활자 · 가는 줄. 곡집(서가)을 먼저 보여주고 곡은 목록으로.
   C 매거진형 — 이번 절기 이야기를 크게. 컬렉션 · 이 주의 한 곡을 기사처럼.
   기능 · 관리자 편집 자리는 A안과 같습니다(홈 편성 · 컬렉션 · 곡집 관리). 고르면 홈 편성에서 안을 바꿉니다. */
function upcomingSeason() {
  const next = SEASON_INFO.filter((x) => x.date && daysUntil(x.date) >= 0)
    .map((x) => ({ ...x, days: daysUntil(x.date), w: weeksUntil(x.date) }))
    .sort((a, b) => a.days - b.days)[0];
  if (!next || next.days > (BEST_RULE.homeFrom[next.k] || 12) * 7) return null;
  return next;
}
/* 새로 올라온 곡 — 최근 등록 순(시안에서는 번호가 클수록 최근) */
const newestSongs = () => PRODUCTS.filter((p) => p.badges.includes('new')).slice().sort((a, b) => b.id - a.id);
const songsOf = (ids) => ids.map((i) => PRODUCTS.find((p) => p.id === i)).filter(Boolean);
const bookN = (name) => PRODUCTS.filter((p) => p.book === name).length;
const bestN = (n) => PRODUCTS.slice().sort((a, b) => b.sales - a.sales).slice(0, n);

/* ── B안 전용 기준 정보 (시안) ──
   예배 용도: 곡을 예배의 어느 자리에 쓰는지 — 실제로는 관리자 > 악보 등록에 '예배 용도' 칸을 더해 고릅니다.
   교회력: 다가오는 주일의 이름과 추천곡 — 실제로는 관리자 > 홈 편성 > 이번 주일에서 미리 넣어 둡니다. */
const WORSHIP_USES = ['전주', '입례', '기도 · 묵상', '봉헌', '특송'];
const SONG_USE = { 1: '특송', 2: '입례', 3: '입례', 4: '특송', 5: '봉헌', 6: '특송', 7: '봉헌',
  8: '특송', 9: '입례', 10: '입례', 11: '전주', 12: '봉헌', 13: '기도 · 묵상', 14: '전주' };
const CHURCH_CAL = [
  { date: '2026-11-15', name: '추수감사주일', note: '한 해 거둔 것을 하나님께 드리며 감사하는 주일입니다.',
    picks: [['입례', 2], ['봉헌', 7], ['특송', 4]] },
  { date: '2026-11-22', name: '왕국주일', note: '교회력의 마지막 주일, 그리스도의 왕 되심을 기억합니다.',
    picks: [['입례', 9], ['봉헌', 5], ['특송', 1]] },
  { date: '2026-11-29', name: '대림절 첫째 주일', note: '오실 주님을 기다리는 대림절이 시작됩니다.',
    picks: [['입례', 3], ['봉헌', 12], ['특송', 8]] },
  { date: '2026-12-06', name: '대림절 둘째 주일', note: '평화의 왕으로 오실 주님을 기다립니다.',
    picks: [['입례', 10], ['봉헌', 13], ['특송', 6]] },
];
function nextSunday() {
  const d = nowDate(); d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + (7 - d.getDay()) % 7 || 7);   /* 오늘이 주일이면 다음 주일 */
  return d;
}
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/* 성가대 맞춤 찾기 — 편성 · 반주 · 난이도 */
const FIT = {
  voice: [['혼성 4부', (p) => p.voice === 'SATB'], ['3부', (p) => p.voice === 'SAB'],
    ['기악 · 피아노', (p) => ['독주', '피아노'].includes(p.voice)], ['오케스트라', (p) => p.voice === '총보']],
  acc: [['반주 있음', (p) => p.acc !== '무반주' && p.acc !== '독주'], ['무반주', (p) => p.acc === '무반주']],
  level: [['쉬움', (p) => p.level === 1], ['보통', (p) => p.level === 2], ['어려움', (p) => p.level === 3]],
};

function HomeB({ go, onOpen, onPreview }) {
  /* 서점형 B — 지휘자가 실제로 묻는 질문으로 블록을 짭니다.
     이번 주일에 뭘 부르지? → 예배 어느 자리에 쓸 곡? → 우리 성가대가 부를 수 있나? → 어떤 곡인지 첫 소절은? → 믿고 고르는 편곡자는?
     곡집(책)은 맨 끝에서 작게. A안의 '많이 부른 곡 · 새 곡'은 첫 화면 악보 · 목록 안으로 녹였습니다. */
  const books = Object.keys(BOOK_INFO);
  const top = bestN(1)[0];
  const sun = nextSunday();
  const cal = CHURCH_CAL.find((c) => c.date === ymd(sun))
    || CHURCH_CAL.find((c) => c.date > ymd(sun)) || null;
  const calDay = cal ? localDay(cal.date) : sun;
  const [fit, setFit] = useState({ voice: '혼성 4부', acc: null, level: null });
  const fitList = PRODUCTS.filter((p) => Object.entries(fit).every(([k, v]) => !v || FIT[k].find(([n]) => n === v)[1](p)));
  const arrs = Object.values(PRODUCTS.reduce((m, p) => {
    const n = p.arr.replace(/^arr\.\s*/, ''); (m[n] = m[n] || { n, songs: [] }).songs.push(p); return m;
  }, {})).sort((x, y) => y.songs.length - x.songs.length).slice(0, 6);
  const inc = bestN(6);

  const Head = ({ n, t, sub, more }) => (
    <div className="jb-h">
      <span className="jb-h-n">{n}</span>
      <div><h3>{t}</h3>{sub && <p>{sub}</p>}</div>
      {more && <button className="jb-more" onClick={more[1]}>{more[0]} <ChevronRight size={15} /></button>}
    </div>
  );
  const Row = ({ p, lead }) => (
    <li>
      <span className="jb-rn jb-use">{lead}</span>
      <button className="jb-rth" onClick={() => onPreview(p)} aria-label={`${p.title} 악보 미리보기`}><SongThumb p={p} w={34} mini /></button>
      <button className="jb-rt" onClick={() => onOpen(p.id)}><b>{p.title}</b><em>{bookName(p)} · {p.arr}</em></button>
      <span className="jb-rm">{p.voice} · {LEVELS[p.level]}</span>
      <span className="jb-rp">1부 {won(p.price)}</span>
      <button className="jb-listen" data-listen onClick={() => onPreview({ ...p, _play: true })}><Play size={12} /> 듣기</button>
    </li>
  );
  const P = (id) => PRODUCTS.find((x) => x.id === id);

  return (
    <div className="jb">
      <div className="jm-w">
        {/* 0. 머리 — 악보를 부수만큼 사는 곳 */}
        <section className="jb-mast">
          <div className="jb-mast-l">
            <h1>필요한 곡만,<br />필요한 부수만.</h1>
            <p>중앙아트 악보를 한 곡씩 PDF로 받아 그 자리에서 인쇄하세요.
              곡집을 통째로 살 필요 없이, 단원 수만큼만 사면 됩니다.</p>
            <ol className="jb-steps">
              <li><b>1</b><span>악보 1면을 보고 <br />곡을 들어 보세요</span></li>
              <li><b>2</b><span>단원 수만큼 <br />부수를 고르세요</span></li>
              <li><b>3</b><span>PDF를 받아 <br />바로 인쇄하세요</span></li>
            </ol>
          </div>
          <div className="jb-stage">
            <button className="jb-stage-sheet" onClick={() => onOpen(top.id)} aria-label={`${top.title} 상세보기`}>
              <SongThumb p={top} w={330} />
            </button>
            <div className="jb-memo" aria-label="가격 예시">
              <span className="jb-memo-t">{top.title}</span>
              <span className="jb-memo-r"><em>1부</em><b>{won(top.price)}</b></span>
              <span className="jb-memo-r"><em>× 단원</em><b>20부</b></span>
              <span className="jb-memo-sum"><em>합계</em><b>{won(top.price * 20)}</b></span>
              <button className="jb-listen" data-listen onClick={() => onPreview({ ...top, _play: true })}><Play size={12} /> 들어보기</button>
            </div>
          </div>
        </section>

        {/* 1. 다가오는 주일 — 교회력 */}
        <section className="jb-sec jb-season">
          <div className="jb-season-l">
            <span className="jb-sun">{calDay.getMonth() + 1}월 {calDay.getDate()}일 주일</span>
            <span className="jb-dd jb-sunname">{cal ? cal.name : '다가오는 주일'}</span>
            <p>{cal ? cal.note : '연중 주일 예배에 맞춰 골랐습니다.'}</p>
            <span className="jb-sun-hint">예배 순서마다 한 곡씩 골랐습니다</span>
          </div>
          <ol className="jb-rows">
            {(cal ? cal.picks : [['입례', 2], ['봉헌', 7], ['특송', 1]]).map(([u, id]) => P(id) && <Row key={u} p={P(id)} lead={u} />)}
          </ol>
        </section>

        {/* 2. 예배 순서로 찾기 */}
        <section className="jb-sec">
          <Head n="01" t="예배 순서로 찾기" sub="이 곡을 예배의 어느 자리에 부를지로 고르세요" />
          <div className="jb-uses">
            {WORSHIP_USES.map((u) => {
              const list = PRODUCTS.filter((p) => SONG_USE[p.id] === u);
              return (
                <div key={u} className="jb-use-c">
                  <b>{u}</b>
                  <em>{list.length}곡</em>
                  <ul>
                    {list.slice(0, 3).map((p) => (
                      <li key={p.id}><button onClick={() => onOpen(p.id)}>{p.title}</button></li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </section>

        {/* 3. 우리 성가대에 맞는 악보 */}
        <section className="jb-sec">
          <Head n="02" t="우리 성가대에 맞는 악보" sub="편성 · 반주 · 난이도를 누르면 바로 좁혀집니다" />
          <div className="jb-fit">
            <div className="jb-fit-f">
              {Object.entries(FIT).map(([k, opts]) => (
                <div key={k} className="jb-fit-r">
                  <span>{{ voice: '편성', acc: '반주', level: '난이도' }[k]}</span>
                  <div>
                    {opts.map(([n]) => (
                      <button key={n} data-on={fit[k] === n ? '1' : '0'}
                        onClick={() => setFit((f) => ({ ...f, [k]: f[k] === n ? null : n }))}>{n}</button>
                    ))}
                  </div>
                </div>
              ))}
              <p className="jb-fit-n"><b>{fitList.length}</b>곡이 맞습니다</p>
            </div>
            {fitList.length ? (
              <ol className="jb-rows jb-fit-l">
                {fitList.slice(0, 5).map((p, i) => <Row key={p.id} p={p} lead={i + 1} />)}
              </ol>
            ) : (
              <div className="jb-fit-empty">조건에 맞는 곡이 없습니다. 하나씩 풀어 보세요.</div>
            )}
          </div>
        </section>

        {/* 4. 첫 소절로 고르기 — 서점의 '첫 문장'처럼 */}
        <section className="jb-sec">
          <Head n="03" t="첫 소절로 고르기" sub="악보 첫 줄을 보고, 눌러서 들어 보세요" />
          <div className="jb-incs">
            {inc.map((p) => (
              <div key={p.id} className="jb-inc">
                <button className="jb-inc-sh" data-listen onClick={() => onPreview({ ...p, _play: true })} aria-label={`${p.title} 들어보기`}>
                  <span className="jb-inc-pg"><ScorePage p={p} page={1} /></span>
                  <i><Play size={14} /></i>
                </button>
                <button className="jb-inc-t" onClick={() => onOpen(p.id)}>
                  <b>{p.title}</b><em>{p.arr} · {p.voice} · 1부 {won(p.price)}</em>
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* 5. 편곡자 — 서점의 작가 코너 */}
        <section className="jb-sec">
          <Head n="04" t="편곡자" sub="믿고 고르는 이름으로 찾기" />
          <div className="jb-arrs">
            {arrs.map((a) => (
              <div key={a.n} className="jb-arr">
                <span className="jb-arr-i">{a.n.slice(0, 1)}</span>
                <div>
                  <b>{a.n}</b>
                  <em>악보 {a.songs.length}곡</em>
                  <ul>{a.songs.slice(0, 2).map((p) => <li key={p.id}><button onClick={() => onOpen(p.id)}>{p.title}</button></li>)}</ul>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 6. 곡집에서 고르기 — 작게, 마지막 */}
        <section className="jb-sec">
          <Head n="05" t="곡집에서 고르기" sub="익숙한 곡집을 열어 필요한 곡만 악보로 받으세요" />
          <div className="jb-books jb-books-s">
            {books.slice(0, 8).map((bk) => (
              <button key={bk} className="jb-book" onClick={() => go('book', bk)}>
                <span className="jb-book-cv"><Cover k={BOOK_INFO[bk].cover} w={110} /></span>
                <b>{bk}</b>
                <em>악보 {bookN(bk)}곡</em>
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

/* ══ B 매거진형(2026.11 개편) ══
   벤치마킹: NTS Radio(거친 격자 · 번호 목록 · 흐르는 띠), Spotify Wrapped(머리글 → 초대형 숫자 → 근거 한 줄, 표지 색을 바탕에),
   Academy of Scoring Arts(굵은 제목 · 강조색 두 개만 · 크기를 달리한 모듈),
   Henle 파란 표지(한 색이 정체성을 다 가져감), Bandcamp Daily(읽다가 바로 듣기).
   규칙: 웹 글자는 Pretendard만(명조는 악보 그림 안에서만), 바탕은 CI 파랑 · 라임 · 먹색 세 면으로만 나눕니다. */
function HomeC({ go, onOpen, onPreview }) {
  const next = upcomingSeason();
  const lead = (next && COLLECTIONS.find((c) => c.season === next.k && (!c.open || daysUntil(c.open) <= 0)))
    || COLLECTIONS.find((c) => c.id === 'easy26') || COLLECTIONS[0];
  const picks = songsOf(lead.ids).slice(0, 4);
  const fresh = newestSongs();
  const issue = [...picks, ...fresh.filter((p) => !picks.includes(p))].slice(0, 6);
  /* 지난 절기의 컬렉션(2월의 성탄 컬렉션 등)은 홈에서 뺍니다 */
  const seasonOver = (c) => { const si = SEASON_INFO.find((x) => x.k === c.season); return !!(si && si.date && daysUntil(si.date) < 0); };
  const others = COLLECTIONS.filter((c) => c.id !== lead.id && !seasonOver(c));
  const feat = PRODUCTS.find((p) => p.badges.includes('추천') && p.tip) || PRODUCTS.find((p) => p.tip) || PRODUCTS[0];
  const top = PRODUCTS.slice().sort((a, b) => b.sales - a.sales).slice(0, 5);

  const now = nowDate();
  const pad = (n) => String(n).padStart(2, '0');
  const hero = picks[0] || PRODUCTS[0];
  const seasonAll = next ? PRODUCTS.filter((p) => p.season === next.k) : [];
  /* 흐르는 띠 — 이번 절기 곡 먼저, 지난 절기 곡은 빼고 */
  const ticker = [...seasonAll, ...PRODUCTS.filter((p) => !seasonAll.includes(p) && !seasonOver(p))].slice(0, 12).map((p) => p.title);
  const featTone = (COVER_SPEC[feat.cover] || COVER_SPEC.green).ground;

  /* 목록 위에서 마우스를 따라오는 악보 1면 — 넓은 화면 · 마우스일 때만(휴대폰은 줄 안의 작은 썸네일) */
  const [hov, setHov] = useState(null);
  const floatRef = useRef(null);
  /* 흐르는 띠는 화면에 보일 때만 움직입니다 */
  const tickRef = useRef(null);
  useEffect(() => {
    const el = tickRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return undefined;
    const io = new IntersectionObserver(([e]) => { el.dataset.run = e.isIntersecting ? '1' : '0'; });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const onMove = (e) => {
    const el = floatRef.current;
    if (!el) return;
    const r = e.currentTarget.getBoundingClientRect();
    el.style.transform = `translate3d(${e.clientX - r.left + 28}px,${e.clientY - r.top - 120}px,0)`;
  };

  return (
    <div className="jx">
      {/* 1. 표지 — 오선 위에 남은 날짜를 크게 */}
      <section className="jx-hero">
        <div className="jm-w jx-hero-in">
          <p className="jx-label"><span>ISSUE {now.getFullYear()}.{pad(now.getMonth() + 1)}</span><span>{lead.en}</span></p>
          {next ? (
            <h1 className="jx-h1">
              <span className="jx-h1-s">{next.k}까지</span>
              <span className="jx-big"><b>{next.days}</b><small>일</small></span>
            </h1>
          ) : (
            <h1 className="jx-h1"><span className="jx-big is-word"><b>{lead.ko}</b></span></h1>
          )}
          <p className="jx-lead"><b>{lead.ko}</b> — {lead.lead}</p>
          <div className="jx-acts">
            <button className="jx-bt is-lime" onClick={() => go('collection', lead.id)}>
              컬렉션 {picks.length}곡 보기 <ChevronRight size={18} /></button>
            <button className="jx-bt is-line" data-listen onClick={() => onPreview({ ...hero, _play: true })}>
              <Play size={16} /> 첫 곡 듣기</button>
          </div>
          {/* Wrapped식 근거 한 줄 — 큰 숫자 세 개로 '왜 지금인가'를 보여줍니다 */}
          {next && (
            <dl className="jx-stats">
              <div><dt>{next.k} 악보</dt><dd>{seasonAll.length}<small>곡</small></dd></div>
              <div><dt>남은 기간</dt><dd>{next.w}<small>주</small></dd></div>
              <div><dt>중앙아트 추천</dt><dd>{picks.length}<small>곡</small></dd></div>
            </dl>
          )}
        </div>
        <button className="jx-hero-pg" onClick={() => onOpen(hero.id)} aria-label={`${hero.title} 상세보기`}>
          <ScoreThumb p={hero} />
        </button>
        <div className="jx-tick" ref={tickRef} data-run="1" aria-hidden="true">
          <div className="jx-tick-in">
            {[...ticker, ...ticker].map((t, i) => <span key={i}>{t}<i /></span>)}
          </div>
        </div>
      </section>

      {/* 1-2. 이번 절기 칸타타 두 권 — 왼쪽 고난주간(버건디), 오른쪽 부활주일(하늘색) */}
      <section className="jx-cant" aria-label="고난주간 · 부활주일 칸타타">
        {[
          { k: 'lent', en: 'PASSION WEEK', ko: '고난주간 칸타타', name: '갈보리', book: '갈보리 고난주간 칸타타', cover: 'blue',
            d: '종려주일부터 성금요일까지 한 주를 따라갑니다.' },
          { k: 'easter', en: 'EASTER SUNDAY', ko: '부활주일 칸타타', name: '새벽의 노래', book: '새벽의 노래 부활절 칸타타', cover: 'teal',
            d: '부활주일 새벽예배에서 할렐루야까지.' },
        ].map((c) => {
          const songs = PRODUCTS.filter((p) => p.book === c.book);
          return (
            <div key={c.k} className="jx-cant-h" data-k={c.k}>
              <div className="jx-cant-tx">
                <p className="jx-label"><span>{c.en}</span><span>{c.ko}</span></p>
                <h2>「{c.name}」</h2>
                <p className="jx-cant-d">{c.d} 수록곡 {songs.length}곡, 낱곡으로 골라 담으세요.</p>
                <div className="jx-acts">
                  <button className="jx-bt is-cant" onClick={() => go('book', c.book)}>수록곡 보기 <ChevronRight size={16} /></button>
                  {songs[0] && <button className="jx-bt is-cant-line" data-listen onClick={() => onPreview({ ...songs[0], _play: true })}>
                    <Play size={14} /> 듣기</button>}
                </div>
              </div>
              <button className="jx-cant-cv" onClick={() => go('book', c.book)} aria-label={`${c.name} 수록곡 보기`}>
                <Cover k={c.cover} w={170} />
              </button>
            </div>
          );
        })}
      </section>

      {/* 2. 이번 호 악보 — 큰 글자 번호 목록, 줄마다 바로 듣기 */}
      <section className="jx-sec">
        <div className="jm-w">
          <header className="jx-sh">
            <span className="jx-sn">01</span>
            <h2>이번 호 악보</h2>
            <p>{lead.ko} 컬렉션과 이번 달 새로 올라온 곡</p>
          </header>
          <ol className="jx-list" onMouseMove={onMove} onMouseLeave={() => setHov(null)}>
            {issue.map((p, i) => (
              <li key={p.id} className="jx-row" onMouseEnter={() => setHov(i)}>
                <span className="jx-n">{pad(i + 1)}</span>
                <span className="jx-mth"><SongThumb p={p} w={52} mini /></span>
                <button className="jx-t" onClick={() => onOpen(p.id)}>
                  <b>{p.title}</b>
                  <em>{bookName(p)} · {p.voice} · {LEVELS[p.level]}{p.badges.includes('new') ? <i className="jx-new">NEW</i> : null}</em>
                </button>
                <span className="jx-pr">{won(p.price)}</span>
                <button className="jx-play" data-listen onClick={() => onPreview({ ...p, _play: true })}
                  aria-label={`${p.title} 들어보기`}><Play size={18} /></button>
              </li>
            ))}
            {/* 마우스를 올린 곡 한 장만 그립니다(미리 여러 장 만들어 두지 않음 — 메모리 절약) */}
            <div ref={floatRef} className="jx-float" data-on={hov !== null ? '1' : '0'} aria-hidden="true">
              {hov !== null && issue[hov] && <span data-on="1"><ScoreThumb p={issue[hov]} /></span>}
            </div>
          </ol>
        </div>
      </section>

      {/* 3. 이 주의 한 곡 — 먹색 면, 지휘자 노트를 큰 인용으로 */}
      <section className="jx-feat" style={{ '--tone': featTone }}>
        <div className="jx-feat-pg" aria-hidden="true"><ScoreThumb p={feat} bare /></div>
        <div className="jm-w jx-feat-in">
          <div className="jx-feat-tx">
            <p className="jx-label is-lime"><span>02</span><span>이 주의 한 곡</span></p>
            <h2>{feat.title}</h2>
            <blockquote>“{feat.tip}”<cite>지휘자 노트</cite></blockquote>
            <p className="jx-meta">{feat.book} · {feat.arr} · {feat.voice} · {feat.acc} · {feat.dur} · {LEVELS[feat.level]}</p>
            <div className="jx-acts">
              <button className="jx-bt is-lime" data-listen onClick={() => onPreview({ ...feat, _play: true })}>
                <Play size={16} /> 들어보기</button>
              <button className="jx-bt is-line" onClick={() => onOpen(feat.id)}>악보 보기 · {won(feat.price)}</button>
            </div>
          </div>
        </div>
      </section>

      {/* 4. 성가대가 많이 부른 곡 — 라임 면, 초대형 순위 숫자 */}
      <section className="jx-chart">
        <div className="jm-w">
          <header className="jx-sh is-ink">
            <span className="jx-sn">03</span>
            <h2>성가대가 많이 부른 곡</h2>
            <p>{BEST_META.from} ~ {BEST_META.to} 판매 부수 · 매주 주일 갱신</p>
          </header>
          <ol className="jx-top">
            {top.map((p, i) => (
              <li key={p.id}>
                <span className="jx-top-n" data-first={i === 0 ? '1' : '0'}>{i + 1}</span>
                <button className="jx-top-t" onClick={() => onOpen(p.id)}>
                  {i === 0 && <span className="jx-top-o">가장 많이 부른 곡</span>}
                  <b>{p.title}</b><em>{p.voice} · {won(p.price)}</em>
                  <span className="jx-top-s">{p.sales.toLocaleString('ko-KR')}부</span>
                </button>
                <button className="jx-play is-ink" data-listen onClick={() => onPreview({ ...p, _play: true })}
                  aria-label={`${p.title} 들어보기`}><Play size={16} /></button>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* 5. 다른 묶음 — 옆으로 넘기는 큰 색 면 */}
      <section className="jx-sec">
        <div className="jm-w">
          <header className="jx-sh">
            <span className="jx-sn">04</span>
            <h2>다른 묶음</h2>
            <p>절기와 성가대 사정에 맞춰 고른 컬렉션</p>
          </header>
        </div>
        <div className="jx-rail" data-n={others.length}>
          {others.map((c, i) => {
            const soon = c.open && daysUntil(c.open) > 0;
            return (
              <button key={c.id} className="jx-cc" data-tone={c.tone} onClick={() => go('collection', c.id)}>
                <CollArt tone={c.tone} />
                <span className="jx-cc-n">{pad(i + 1)} / {pad(others.length)}</span>
                <span className="jx-cc-tx">
                  <em>{c.en}{soon ? ` · ${localDay(c.open).getMonth() + 1}월 ${localDay(c.open).getDate()}일 공개` : ''}</em>
                  <b>{c.ko}</b>
                  <i>{c.lead}</i>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 6. 곡집으로 찾기 — A안 구성 재사용 */}
      <section className="jx-sec">
        <div className="jm-w">
          <header className="jx-sh">
            <span className="jx-sn">05</span>
            <h2>곡집으로 찾기</h2>
            <p>익숙한 곡집에서 필요한 곡만 골라보세요</p>
          </header>
          <BookRail go={go} />
        </div>
      </section>
    </div>
  );
}


/* ══ C 플레이어형(12/19 초안) — 음악 앱처럼 "듣고 고르는" 홈 ══
   왼쪽 세로 메뉴 · 큰 절기 배너 · 새 악보 가로 카드 · 많이 찾는 곡 목록 · 아래 미리듣기 바.
   표지 대신 곡마다 색이 다른 추상 그림(곡집 색에서 뽑음)을 씁니다 — 실제 표지가 와도 목록에서는 이 그림을 쓸 수 있습니다.
   재생은 기존 미리듣기 창(onPreview)을 그대로 씁니다. 아래 바는 "지금 고른 곡"을 붙잡아 두는 자리입니다. */
const JC_TONES = {
  green: ['#3D5BFF', '#203BA1', '#C7F04A'], coral: ['#FF5E7E', '#8A1F3D', '#FFB86B'],
  navy: ['#6B7BFF', '#15171C', '#B9C1FF'], blue: ['#E0447A', '#4E0F22', '#FFC2D4'],
  teal: ['#5EC8FF', '#1F5E99', '#FFE08A'], warm: ['#FF8A3D', '#7A4318', '#FFD3A8'],
  sage: ['#5FD1A8', '#2F5147', '#E3FF9A'], orch: ['#5E7BFF', '#16297C', '#C7F04A'],
  inst: ['#6FD6C8', '#1E4A50', '#D6FFF6'], piano: ['#FF7EB3', '#8A1F3D', '#FFD1E3'],
};
const jcTone = (p) => JC_TONES[p && p.cover] || JC_TONES.green;

/* 음자리표 모양 — Noto Music(SIL Open Font License 1.1, © The Noto Project Authors)의 글리프 윤곽.
   글꼴 좌표(위가 +)라 그릴 때 위아래를 뒤집습니다 */
const JC_CLEF = {
  treble: { d: 'M314 801Q300 854 291.0 906.0Q282 958 282 1012Q282 1059 288.5 1100.5Q295 1142 307 1177Q320 1217 341.0 1252.5Q362 1288 385.5 1311.0Q409 1334 427 1334Q451 1334 493 1249Q514 1206 524.0 1156.0Q534 1106 534 1049Q534 978 515.0 907.5Q496 837 459.5 775.0Q423 713 372 666L407 498Q422 500 432.0 501.0Q442 502 447 502Q508 502 556.0 467.5Q604 433 632.5 377.0Q661 321 661 254Q661 177 621.5 115.5Q582 54 503 25Q508 8 532 -117Q538 -147 541.0 -164.5Q544 -182 545.0 -195.0Q546 -208 546 -225Q546 -275 521.5 -314.5Q497 -354 455.5 -376.0Q414 -398 363 -398Q311 -398 271.0 -378.5Q231 -359 208.0 -324.5Q185 -290 185 -245Q185 -197 211.5 -165.0Q238 -133 287 -133Q329 -133 355.5 -163.5Q382 -194 382 -236Q382 -272 357.0 -299.0Q332 -326 292 -326H282Q308 -365 364 -365Q433 -365 472.0 -320.0Q511 -275 511 -205Q511 -188 507.0 -159.5Q503 -131 493.0 -91.0Q483 -51 477.5 -25.0Q472 1 470 12Q436 2 390 2Q304 2 222 52Q142 102 96.0 184.0Q50 266 50 361Q50 451 91.0 530.0Q132 609 192.5 675.0Q253 741 314 801ZM341 826Q364 838 390.0 870.5Q416 903 440.0 945.0Q464 987 479.0 1029.5Q494 1072 494 1106Q494 1142 483.0 1163.0Q472 1184 445 1184Q421 1184 398.5 1162.0Q376 1140 358.5 1103.5Q341 1067 331.0 1022.0Q321 977 321 930Q321 898 327.5 872.0Q334 846 341 826ZM495 55Q593 97 593 227Q593 270 571.0 305.5Q549 341 512.0 362.0Q475 383 429 383ZM398 379Q371 373 347.0 353.5Q323 334 308.5 306.5Q294 279 294 248Q294 223 307.0 196.5Q320 170 339 154Q352 142 365 136Q380 129 380 123Q380 120 370 117Q332 126 301.5 151.0Q271 176 253.5 211.5Q236 247 236 287Q236 330 253.5 370.0Q271 410 302.5 442.0Q334 474 374 490L345 641Q229 547 174.5 456.5Q120 366 120 277Q120 212 154.0 156.0Q188 100 247.0 65.5Q306 31 380 31Q400 31 420.5 35.0Q441 39 464 45Z', cx: 355, cy: 468, h: 1732 },
  bass: { d: 'M50 123Q216 231 288 301Q336 348 373.0 408.5Q410 469 431.5 536.0Q453 603 453 669Q453 728 435.0 773.5Q417 819 383.0 845.0Q349 871 302 871Q284 871 264.5 867.0Q245 863 224 855Q181 839 158.0 813.5Q135 788 135 765Q135 756 143.0 752.0Q151 748 158 748Q168 748 183 752Q190 754 196.5 755.0Q203 756 210 756Q248 756 272.0 733.5Q296 711 296 674Q296 638 266.0 612.0Q236 586 195 586Q146 586 111.0 617.0Q76 648 76 697Q76 756 109.0 802.0Q142 848 198.5 874.0Q255 900 324 900Q400 900 460.0 867.0Q520 834 555.5 776.5Q591 719 591 646Q591 551 538 464Q511 419 476.5 379.0Q442 339 389.0 297.5Q336 256 256.0 208.0Q176 160 57 101ZM687.0 809.0Q710 809 726.0 793.0Q742 777 742.0 754.0Q742 731 726.0 715.5Q710 700 687.0 700.0Q664 700 648.0 715.5Q632 731 632.0 754.0Q632 777 648.0 793.0Q664 809 687.0 809.0ZM687.0 589.0Q710 589 726.0 573.0Q742 557 742.0 534.0Q742 511 726.0 495.5Q710 480 687.0 480.0Q664 480 648.0 495.5Q632 511 632.0 534.0Q632 557 648.0 573.0Q664 589 687.0 589.0Z', cx: 396, cy: 500, h: 799 },
};
/* 곡마다 높은음 · 낮은음 (12/21) — 관리자 악보 등록의 「C안 곡 그림 · 음자리표」(p.clef)를 먼저 쓰고,
   정하지 않았으면 편성으로: 남성 합창(TTBB) · 오케스트라 총보는 낮은음, 나머지는 높은음. 서버 clefOf와 같은 규칙.
   기록: 12/19~12/20 = 총보 · 피아노 · 번호가 3의 배수인 곡은 낮은음(번호로 섞음 — 운영자가 정할 수 없었음) */
const jcClef = (p) => (p && p.clef) || (p && (p.voice === 'TTBB' || p.voice === '총보') ? 'bass' : 'treble');

/* 곡 그림 — 곡집 색으로 번지는 색면 위에, 크게 잘린 반투명 음자리표 한 개.
   (12/19 2차 — 입체 · 윤곽 글자가 촌스럽다는 의견으로 바꿈. 기록: 1차 둥근 추상 모양 → 입체 음자리표) */
function JcArt({ p, label, sub, size = 'm', clef }) {
  const [a, b, c] = jcTone(p);
  const uid = useId().replace(/:/g, '');
  const kind = clef || jcClef(p); const g = JC_CLEF[kind];
  const seed = ((p && p.id) || 1) * 37;
  /* 작은 썸네일은 가운데 한 개, 카드 · 배너는 오른쪽으로 크게 잘리게 */
  const big = size !== 's';
  const k = (big ? (kind === 'treble' ? 300 : 200) : 150) / g.h * (size === 'xl' ? 1.15 : 1);
  const X = big ? 132 + (seed % 20) : 100; const Y = big ? 92 + (seed % 16) : 100;
  return (
    <div className={`jc-art is-${size}`} style={{ '--a': a, '--b': b, '--c': c, '--x': `${20 + (seed % 50)}%` }} aria-hidden={!label}>
      <svg className="jc-clef" viewBox="0 0 200 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id={`${uid}g`} x1="0" y1="0" x2=".6" y2="1">
            <stop offset="0" stopColor="#fff" stopOpacity=".55" /><stop offset="1" stopColor="#fff" stopOpacity=".06" />
          </linearGradient>
        </defs>
        <g transform={`translate(${X - g.cx * k} ${Y + g.cy * k}) scale(${k} ${-k})`}>
          <path d={g.d} fill={`url(#${uid}g)`} stroke="#fff" strokeOpacity=".55" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        </g>
      </svg>
      {label && <div className="jc-art-t"><b>{label}</b>{sub && <span>{sub}</span>}</div>}
    </div>
  );
}

/* C안 왼쪽 메뉴(JcSide)는 12/20에 뺐습니다 — 본문이 왼쪽으로 쏠리고, 분류가 6~7개뿐이라 상시 248px를 쓸 만큼 이득이 없어서.
   분류는 다시 위로, 대신 로고 · 분류 · 검색 · 장바구니 · 로그인을 한 줄 헤더로 합쳤습니다. 기록: 12/19 저녁 3차 = 왼쪽 메뉴 */

function HomeD({ go, onOpen, onPreview, user, onMega }) {
  const next = upcomingSeason();
  const lead = (next && COLLECTIONS.find((c) => c.season === next.k && (!c.open || daysUntil(c.open) <= 0)))
    || COLLECTIONS.find((c) => c.id === 'easy26') || COLLECTIONS[0];
  const picks = songsOf(lead.ids);
  const fresh = newestSongs();
  const top = bestN(6);
  const seasonN = next ? PRODUCTS.filter((p) => p.season === next.k).length : 0;
  /* 곡집 — 한 줄(6권)만. 곡이 많은 순 */
  const books = [...new Set(PRODUCTS.map((p) => p.book).filter(Boolean))]
    .map((name) => ({ name, n: bookN(name), cover: (PRODUCTS.find((p) => p.book === name) || {}).cover }))
    .sort((x, y) => y.n - x.n).slice(0, 6);

  const [now, setNow] = useState(() => picks[0] || top[0]);
  /* 최근 들은 곡 (12/22) — 이 기기에서 미리듣기를 누른 곡, 최근 4곡. 브라우저에만 두고 서버로 보내지 않습니다.
     기록: 12/22 전에는 처음부터 새 악보 4곡을 들은 것처럼 채워 두었고 「로그인하면 다른 기기에서도」 문구가 있었음 */
  const [played, setPlayed] = useState(() => {
    try { return (JSON.parse(localStorage.getItem('jc_played') || '[]') || []).map((id) => PRODUCTS.find((x) => x.id === id)).filter(Boolean).slice(0, 4); }
    catch (e) { return []; }
  });
  const savePlayed = (arr) => { try { localStorage.setItem('jc_played', JSON.stringify(arr.map((x) => x.id))); } catch (e) { /* 저장 못 하는 곳 */ } };
  const [likes, setLikes] = useState([]);
  const listen = (p) => {
    setNow(p);
    setPlayed((prev) => { const next = [p, ...prev.filter((x) => x.id !== p.id)].slice(0, 4); savePlayed(next); return next; });
    onPreview({ ...p, _play: true });
  };
  /* 들은 곡이 없으면(처음 온 분) 같은 칸에 「조건으로 찾기」 — 바로 위 「새로 올라온 악보」와 겹치지 않게.
     관리자 > 홈 편성의 조건 버튼(QUICK_CONDS)을 그대로 씁니다. 하나라도 들으면 「최근 들은 곡」으로 바뀝니다 */
  const histMode = played.length ? 'recent' : 'start';
  const conds = QUICK_CONDS.filter((c) => c.on).map((c) => ({ ...c, cnt: quickCount(c) })).filter((c) => c.cnt > 0).slice(0, 5);
  const like = (id) => setLikes((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  const all = [...picks, ...top];
  const step = (d) => { const i = all.findIndex((x) => x.id === now.id); setNow(all[(i + d + all.length) % all.length]); };
  const rail = useRef(null);
  const slide = (d) => rail.current?.scrollBy?.({ left: d * 520, behavior: 'smooth' });
  const hello = (() => { const h = nowDate().getHours(); return h < 11 ? '좋은 아침입니다' : h < 18 ? '안녕하세요' : '편안한 저녁입니다'; })();

  return (
    <div className="jc">
      <div className="jc-shell">
        <main className="jc-main">
          {/* 휴대폰 · 좁은 화면 — 왼쪽 메뉴 대신 가로로 넘기는 분류 */}
          <nav className="jc-chips" aria-label="악보 분류">
            <button onClick={onMega}><LayoutGrid size={15} /> 전체</button>
            {NAV.gnb.filter((it) => navLive(it) && !it.lock).slice(0, NAV_LIMITS.gnb).map((it) => (
              <button key={it.id} onClick={() => navGo(it, go)}>{it.label}</button>
            ))}
          </nav>

          {/* 12/20 — 절기 카드를 빼고 절기는 인사말 줄에만. 절기를 끄면(또는 다가오는 절기가 없으면) 이 줄은 인사말만 남고
             배너는 처음부터 전체 폭이라 빈 자리가 생기지 않습니다(인광님 의견).
             기록: 12/19~12/20 오전 = 배너 오른쪽에 「다가오는 절기」 카드(D-98 · 남은 주 · 절기 악보 · 모두 보기) */}
          <header className="jc-greet">
            <div>
              <p>{user ? `${user.name}님, ${hello}` : hello}</p>
              <h1>{next ? <>{next.k}까지 <b>{next.days}일</b>, 이번 주에 무엇을 연습할까요?</> : '이번 주에 무엇을 연습할까요?'}</h1>
            </div>
            {next && seasonN > 0 && (
              <button className="jc-greet-go" onClick={() => go('season', next.k)}>
                <span className="jc-greet-d">D-{next.days}</span>
                <span><b>{next.k} 악보 {seasonN}곡</b><em>{next.d} · {next.w}주 남음</em></span>
                <ChevronRight size={16} />
              </button>
            )}
          </header>

          {/* ① 배너 — 전체 폭 */}
          <div className="jc-top-row">
            <section className="jc-hero">
              <JcArt p={picks[0]} size="xl" clef="treble" />
              <div className="jc-hero-tx">
                <p className="jc-eyebrow">추천 컬렉션 · {lead.en}</p>
                <h2>{lead.ko}</h2>
                <p className="jc-hero-lead">{lead.lead}</p>
                <div className="jc-hero-acts">
                  <button className="jc-bt is-lime" data-listen onClick={() => listen(picks[0])}><Play size={16} fill="currentColor" />첫 곡 미리듣기</button>
                  <button className="jc-bt is-glass" onClick={() => go('collection', lead.id)}>컬렉션 {picks.length}곡 보기</button>
                </div>
              </div>
              <ol className="jc-hero-list" aria-label="컬렉션 곡">
                {picks.slice(0, 4).map((p, i) => (
                  <li key={p.id}>
                    <span className="jc-hl-no">{i + 1}</span>
                    <button className="jc-hl-t" onClick={() => onOpen(p.id)}><b>{p.title}</b><em>{p.voice} · {p.dur}</em></button>
                    <button className="jc-hl-p" data-listen onClick={() => listen(p)} aria-label={`${p.title} 미리듣기`}><Play size={13} fill="currentColor" /></button>
                  </li>
                ))}
              </ol>
            </section>
          </div>

          {/* ② 새 악보 — 가로로 넘기는 카드 */}
          <section className="jc-sec">
            <header className="jc-sec-h">
              <div><p className="jc-sec-k">NEW</p><h2>새로 올라온 악보</h2></div>
              <div className="jc-arrows">
                <button aria-label="이전" onClick={() => slide(-1)}><ChevronLeft size={18} /></button>
                <button aria-label="다음" onClick={() => slide(1)}><ChevronRight size={18} /></button>
              </div>
            </header>
            <div className="jc-rail" ref={rail}>
              {fresh.map((p) => (
                <article key={p.id} className="jc-tile">
                  <button className="jc-tile-art" onClick={() => onOpen(p.id)} aria-label={`${p.title} 자세히`}>
                    <JcArt p={p} label={p.title} sub={p.arr} />
                  </button>
                  <button className="jc-tile-play" data-listen onClick={() => listen(p)} aria-label={`${p.title} 미리듣기`}><Play size={15} fill="currentColor" /></button>
                  <div className="jc-tile-m"><span>{[p.voice, p.book].filter(Boolean).join(' · ')}</span><b>{won(p.price)}</b></div>
                </article>
              ))}
            </div>
          </section>

          {/* ③ 많이 찾는 곡 + 최근 들은 곡 */}
          <div className="jc-mid-row">
            <section className="jc-card jc-top">
              <header className="jc-sec-h">
                {/* 12/22 — 이름을 기준(판매)에 맞춤. 기록: 「많이 찾는 곡」, 모두 보기 = 찬양곡 목록 */}
                <div><p className="jc-sec-k">TOP 6</p><h2>많이 부른 곡</h2><p className="jc-sec-sub">최근 3개월 · 주문한 교회 수 기준</p></div>
                <button className="jc-more" onClick={() => go('filter', 'best')}>모두 보기 <ChevronRight size={15} /></button>
              </header>
              <ol className="jc-tracks">
                {top.map((p, i) => (
                  <li key={p.id} data-on={now && now.id === p.id ? '1' : '0'}>
                    <span className="jc-tr-no">{i + 1}</span>
                    <button className="jc-tr-main" onClick={() => onOpen(p.id)}>
                      <JcArt p={p} size="s" />
                      <span><b>{p.title}</b><em>{p.arr} · {p.book}</em></span>
                    </button>
                    <span className="jc-tr-v">{p.voice}</span>
                    <span className="jc-tr-d">{p.dur}</span>
                    <span className="jc-tr-p">{won(p.price)}</span>
                    <button className="jc-tr-like" data-on={likes.includes(p.id) ? '1' : '0'} onClick={() => like(p.id)}
                      aria-label={`${p.title} 관심 악보`} aria-pressed={likes.includes(p.id)}><Heart size={16} /></button>
                    <button className="jc-tr-play" data-listen onClick={() => listen(p)} aria-label={`${p.title} 미리듣기`}><Play size={13} fill="currentColor" /></button>
                  </li>
                ))}
              </ol>
            </section>
            <section className="jc-card jc-hist" id="jc-hist">
              <header className="jc-sec-h">
                {histMode === 'recent'
                  ? <div><p className="jc-sec-k">RECENT</p><h2>최근 들은 곡</h2></div>
                  : <div><p className="jc-sec-k">START</p><h2>조건으로 찾기</h2></div>}
                {histMode === 'recent' && (
                  <button className="jc-hist-clr" onClick={() => { setPlayed([]); savePlayed([]); }}>지우기</button>
                )}
              </header>
              {histMode === 'recent' ? (
                <ul>
                  {played.map((p) => (
                    <li key={p.id}>
                      <button onClick={() => listen(p)}><JcArt p={p} size="s" /><span><b>{p.title}</b><em>{p.book || p.voice}</em></span><Play size={13} className="jc-hist-ic" /></button>
                    </li>
                  ))}
                </ul>
              ) : (
                <ul className="jc-conds">
                  {conds.map((c) => (
                    <li key={c.k + c.v}>
                      <button onClick={() => go('filter', [c.k, c.v])}><span><b>{c.n}</b></span><em>{c.cnt}곡</em><ChevronRight size={15} className="jc-hist-ic" /></button>
                    </li>
                  ))}
                </ul>
              )}
              <p className="jc-hist-n">{histMode === 'recent' ? '이 기기에서 들은 곡입니다' : '▶를 누르면 들은 곡이 여기 모입니다'}</p>
            </section>
          </div>

          {/* ④ 곡집 — 한 줄로 */}
          <section className="jc-sec">
            <header className="jc-sec-h">
              <div><p className="jc-sec-k">BOOKS</p><h2>곡집에서 한 곡씩</h2></div>
              <button className="jc-more" onClick={() => go('list', '찬양곡')}>모두 보기 <ChevronRight size={15} /></button>
            </header>
            <div className="jc-books">
              {books.map((b) => (
                <button key={b.name} className="jc-book" onClick={() => go('book', b.name)}>
                  <span className="jc-book-cv"><Cover k={b.cover} w={132} /></span>
                  <b>{b.name}</b><em>{b.n}곡</em>
                </button>
              ))}
            </div>
          </section>
        </main>
      </div>

      {/* 12/20 — 아래 미리듣기 바는 뺐습니다(인광님). 듣기는 곡마다의 ▶ 버튼 → 미리보기 창에서.
         기록: 12/19~12/20 오전 = 화면 아래 가운데 고정 바(지금 고른 곡 · 이전/재생/다음 · 악보 보기) */}
    </div>
  );
}


/* 홈 시안 전환 — 회의에서 A · B · C를 바꿔 보기 위한 시안 전용 버튼입니다(실제 서비스에는 없음) */
/* ══════════ 홈 시안 A+ (12/22 저녁) ══════════
   A안(카탈로그)의 정보는 그대로, 첫 화면을 「배너」에서 「찾는 도구」로 바꾼 안입니다.
   · 지휘자가 실제로 묻는 말 — 언제 · 몇 명이 · 어떤 편성으로 — 을 문장 그대로 고르게 하고, 곡과 총액을 바로 보여 줍니다.
   · 곡 그림은 정해 둔 표지형 썸네일(H-09)만 씁니다. 실제 악보는 미리보기를 눌러야 보입니다.
     흰 종이가 흐려 보이던 문제는 바탕을 곡집 표지 색으로 옅게 깔아 풉니다(tintOf) — 관리자가 더 넣을 것이 없습니다.
   · 절기는 남은 날과 교회력 날짜(계산되는 사실)만.
   (기록 12/22 20:11 전: 곡 그림을 악보 첫 단으로 잘라 썼음 — 시안에서는 가짜 음표였고, 실제로는 PDF 규격이 곡마다 달라 자를 위치를 알 수 없음.
    악보번호 · 편곡자 · 관심 · 집계 기간 · 메인 배너 · 조건 찾기도 함께 빠졌던 것을 되돌림 — 인광님 지적) */
const CHOIR_KEY = 'jm-choir';
const choirGet = () => { try { const n = Number(localStorage.getItem(CHOIR_KEY)); return n >= 1 && n <= 999 ? n : null; } catch (e) { return null; } };
const choirSet = (n) => { try { localStorage.setItem(CHOIR_KEY, String(n)); } catch (e) { /* 저장 못 하는 곳 */ } };
/* 찾기 선택지 — 운영에서 늘어나는 값이라 화면에 박아 두지 않습니다.
   절기: 관리자 > 분류 > 절기(SEASON_INFO) 가운데 합창곡이 한 곡이라도 있는 것. 날짜가 가까운 순, 날짜 없는 것은 뒤.
   편성: 관리자 > 분류 > 편성 가운데 「함께 부르는」 편성만(FIT_VOICE). 피아노 · 기악 · 총보는 「N명이 부를」이 성립하지 않아 조건 링크로 보냅니다. */
const seasonsOf = (p) => [].concat(p.season || []);   /* 서버는 절기를 여러 개 가질 수 있음(text[]) */
const seasonSay = (k) => (k === '일반예배' ? '주일예배' : k);
/* 조사 로/으로 — 편성 이름이 늘어도 문장이 어색하지 않게 */
const josaRo = (w) => { const c = String(w).charCodeAt(String(w).length - 1) - 0xAC00; if (c < 0 || c > 11171) return '로'; const j = c % 28; return j && j !== 8 ? '으로' : '로'; };
const FIT_VOICE = [['SATB', '혼성 4부'], ['SAB', '혼성 3부'], ['SSA', '여성 3부'], ['TTBB', '남성 4부']];
const voiceKo = (v) => (FIT_VOICE.find((x) => x[0] === v) || [v, voiceName(v)])[1];

/* 숫자 칸 — 직접 입력 + 줄이기 · 늘리기. 휴대폰에서는 숫자판이 뜹니다. 비우거나 최소보다 작으면 최소값으로 */
function QtyBox({ value, onChange, min = 1, label = '부수', unit = '' }) {
  const [draft, setDraft] = useState(null);
  const commit = () => {
    if (draft === null) return;
    const n = Math.min(999, Math.max(min, parseInt(draft, 10) || min));
    setDraft(null); if (n !== value) onChange(n);
  };
  return (
    <span className="jq">
      <button type="button" onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min} aria-label={`${label} 줄이기`}><Minus size={14} /></button>
      <input inputMode="numeric" pattern="[0-9]*" aria-label={label} value={draft === null ? value : draft}
        onFocus={(e) => { setDraft(String(value)); const t = e.target; setTimeout(() => t.select(), 0); }}
        onChange={(e) => { const d = e.target.value.replace(/\D/g, '').slice(0, 3); setDraft(d); if (Number(d) >= min) onChange(Number(d)); }}
        onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') e.target.blur(); }} />
      {unit && <i>{unit}</i>}
      <button type="button" onClick={() => onChange(Math.min(999, value + 1))} disabled={value >= 999} aria-label={`${label} 늘리기`}><Plus size={14} /></button>
    </span>
  );
}

/* 썸네일 바탕 — 곡집 표지 색을 흰색에 옅게 섞습니다. 낱곡은 CI 블루. 흰 악보 종이가 바탕에서 또렷이 떠 보입니다 */
function tintOf(p, a = 0.2) {
  const h = thumbAccent(p).replace('#', '');
  const f = h.length === 3 ? h.split('').map((x) => x + x).join('') : h;
  const c = [0, 2, 4].map((k) => Math.round(255 - (255 - parseInt(f.slice(k, k + 2), 16)) * a));
  return `rgb(${c.join(',')})`;
}
/* 홈에서 곡 조건 한 줄 — 「혼성 4부 · 반주 · 보통」. 없는 값은 건너뜀. 바로 찾기 버튼과 같은 말을 씁니다 */
const lineKo = (p) => [voiceKo(p.voice), p.acc, LEVELS[p.level]].filter((x, i, a) => x && a.indexOf(x) === i).join(' · ');
const specKo = (p) => [voiceKo(p.voice), p.acc, LEVELS[p.level]].filter((x, i, a) => x && a.indexOf(x) === i).join(', ');

/* 절기 날짜 — 달력으로 계산되는 사실만 씁니다(재의 수요일 = 부활주일 46일 전, 종려주일 = 7일 전, 대림절 첫 주일 = 성탄절 앞 네 번째 주일).
   기록 12/22 20:18 전: 「여덟 주 전 = 연습 시작」을 그렸으나 근거가 없는 숫자라 뺐습니다(인광님). 연습 기간은 성가대마다 다르고 쇼핑몰이 정할 일이 아닙니다.
   길목 날짜가 없는 절기(감사절 · 새로 더한 절기)는 그 날짜만 나옵니다. */
function seasonDates(next) {
  const end = localDay(next.date);
  const at = (d) => { const x = new Date(end); x.setDate(x.getDate() - d); return x; };
  const marks = next.k === '부활절' ? [[46, '사순절 시작'], [7, '종려주일']]
    : next.k === '성탄절' ? [[(end.getDay() || 7) + 21, '대림절 첫 주일']] : [];
  return { end, marks: marks.filter(([d]) => d <= next.days).map(([d, n]) => ({ n, date: at(d) })) };
}

function HomeP({ go, onOpen, onPreview, user, ownCount }) {
  const next = upcomingSeason();
  const choir = PRODUCTS.filter((p) => FIT_VOICE.some((v) => v[0] === p.voice));
  const cnt = (s, v) => choir.filter((p) => (!s || seasonsOf(p).includes(s)) && (!v || p.voice === v)).length;
  const far = (x) => (x.date && daysUntil(x.date) >= 0 ? daysUntil(x.date) : 9999);
  const seasons = SEASON_INFO.filter((x) => cnt(x.k)).sort((a, b) => far(a) - far(b)).map((x) => x.k);
  const voices = FIT_VOICE.filter((x) => cnt(null, x[0]));
  const [season, setSeason] = useState(next && seasons.includes(next.k) ? next.k : seasons.includes('일반예배') ? '일반예배' : seasons[0]);
  const [voice, setVoice] = useState((voices[0] || ['SATB'])[0]);
  const [n, setN] = useState(() => choirGet() || 20);
  const [focus, setFocus] = useState(null);
  const setCount = (v) => { setN(v); choirSet(v); };
  /* 많이 팔린 순, 같으면 새 곡 먼저 — 판매가 0인 오픈 첫날에는 저절로 「새 곡 순」이 됩니다 */
  const bySales = (a, b) => (b.sales || 0) - (a.sales || 0) || b.id - a.id;
  const hit = choir.filter((p) => seasonsOf(p).includes(season) && p.voice === voice).sort(bySales);
  /* 맞는 곡이 없으면 편성을 지키고 절기를 풉니다 — 부를 수 없는 편성을 권하는 것보다 낫습니다 */
  const pool = hit.length ? hit : choir.filter((p) => p.voice === voice).sort(bySales);
  /* 넷째 줄은 새 곡 자리 — 인기순만 쓰면 곡이 많아질수록 같은 곡만 나오고 새 악보가 첫 화면에 못 오릅니다 */
  const fresh = pool.length > 4 ? pool.slice(3).filter((p) => p.badges.includes('new')).sort((a, b) => b.id - a.id)[0] : null;
  const rows = fresh ? [...pool.slice(0, 3), fresh] : pool.slice(0, 4);
  const cur = rows.find((p) => p.id === focus) || rows[0];
  /* 순위는 석 달 안에 팔린 곡이 다섯 곡 넘을 때만 — 0부 팔린 곡에 순위를 매기지 않습니다 */
  const best = bestN(5).filter((p) => p.sales > 0);
  const news = newestSongs().slice(0, 4);
  const dates = next ? seasonDates(next) : null;
  const coll = next && COLLECTIONS.find((c) => c.season === next.k && (!c.open || daysUntil(c.open) <= 0));
  const md = (d) => `${d.getMonth() + 1}월 ${d.getDate()}일`;
  const copies = (p) => Math.max(n, minQty(p));

  return (
    <>
    <div className="jp">
      <section className="jp-hero">
        <div className="jm-w jp-hero-in">
          <div className="jp-ask">
            <h1>
              <span className="jp-ph"><span className="jp-sel"><select aria-label="언제 부르시나요" value={season} onChange={(e) => { setSeason(e.target.value); setFocus(null); }}>
                {seasons.map((k) => <option key={k} value={k}>{seasonSay(k)} ({cnt(k).toLocaleString()}곡)</option>)}
              </select><b aria-hidden="true">{seasonSay(season)}</b><ChevronDown aria-hidden="true" /></span>에</span>
              <span className="jp-ph"><span className="jp-num"><input aria-label="성가대 인원" inputMode="numeric" value={n || ''}
                style={{ width: `${Math.max(2, String(n || '').length) * 0.64}em` }}
                onFocus={(e) => e.target.select()}
                onChange={(e) => setN(Number(e.target.value.replace(/\D/g, '').slice(0, 3)))}
                onBlur={() => setCount(Math.max(1, n || 1))} /></span>명이</span>
              <span className="jp-ph"><span className="jp-sel"><select aria-label="편성" value={voice} onChange={(e) => { setVoice(e.target.value); setFocus(null); }}>
                {voices.map(([k, t]) => <option key={k} value={k}>{t} ({cnt(season, k) ? `${cnt(season, k).toLocaleString()}곡` : '없음'})</option>)}
              </select><b aria-hidden="true">{voiceKo(voice)}</b><ChevronDown aria-hidden="true" /></span>{josaRo(voiceKo(voice))}</span>
              <span className="jp-ph">부를 곡</span>
            </h1>
            <p>밑줄 친 곳을 우리 성가대에 맞게 바꿔 보세요. 결제하면 바로 PDF를 받고, 산 부수만큼 인쇄합니다.</p>
            {HOME_LAYOUT.pick && (
              <div className="jp-conds" role="group" aria-label="다른 조건으로 찾기">
                {QUICK_CONDS.filter((c) => c.on && !(c.k === 'voice' && FIT_VOICE.some((v) => v[0] === c.v)) && quickCount(c)).slice(0, 5).map((c) => (
                  <button key={c.k + c.v} onClick={() => go('filter', [c.k, c.v])}>{c.n}</button>
                ))}
                <button onClick={() => go('filter', 'all')}>조건 더 보기</button>
              </div>
            )}
          </div>

          <div className="jp-res" aria-live="polite">
            <div className="jp-res-h">
              {hit.length ? <b>{hit.length.toLocaleString()}곡이 있습니다</b>
                : <b>{voiceKo(voice)} {seasonSay(season)} 곡은 아직 없습니다</b>}
              <span>{hit.length ? `${n}부 총액` : `다른 절기의 ${voiceKo(voice)} 곡입니다`}</span>
            </div>
            <div className="jp-res-b">
              {cur && (
                <div className="jp-cur">
                  <button className="jp-cur-th" style={{ background: tintOf(cur, 0.24) }} onClick={() => onPreview(cur)} aria-label={`${cur.title} 실제 악보 미리보기`}>
                    <SongThumb p={cur} w={196} /><span>실제 악보 미리보기</span>
                  </button>
                  <p><b>{cur.code}</b>{cur.arr && <span>{cur.arr}</span>}<span>{specKo(cur)}</span></p>
                </div>
              )}
              <ul>
                {rows.map((p) => (
                  <li key={p.id} data-on={cur && cur.id === p.id ? '1' : '0'} onMouseEnter={() => setFocus(p.id)} onFocus={() => setFocus(p.id)}>
                    <button className="jp-mth" onClick={() => onPreview(p)} aria-label={`${p.title} 실제 악보 미리보기`}><SongThumb p={p} w={46} mini /></button>
                    <button className="jp-row" onClick={() => onOpen(p.id)}>
                      <b>{p.title}</b><em>{p === fresh ? <i>새 곡</i> : null}{bookName(p)}</em><strong>{won(p.price * copies(p))}</strong>
                    </button>
                    <button className="jp-play" onClick={() => onPreview({ ...p, _play: true })} aria-label={`${p.title} 듣기`}><Play size={14} /></button>
                  </li>
                ))}
              </ul>
            </div>
            {hit.length > rows.length && (
              <button className="jp-all" onClick={() => go('filter', ['fit', `${season}|${voice}`])}>{hit.length.toLocaleString()}곡 모두 보기</button>
            )}
          </div>
        </div>
      </section>

      <div className="jm-w">
        {user && <Welcome user={user} go={go} count={ownCount} />}

        {next && (
          <section className="jp-plan" aria-label={`${next.k} 준비`}>
            <header>
              <h2>{next.k}까지 {next.days}일</h2>
              <dl>
                {[...dates.marks, { n: next.k === '부활절' ? '부활주일' : next.k, date: dates.end }].map((m) => (
                  <div key={m.n}><dt>{m.n}</dt><dd>{md(m.date)}({'일월화수목금토'[m.date.getDay()]})</dd></div>
                ))}
              </dl>
              <button className="jp-line-bt" onClick={() => go('season', next.k)}>{next.k} 악보 {PRODUCTS.filter((p) => p.season === next.k).length}곡 보기</button>
            </header>
            {coll && (
              <div className="jp-picks">
                <div className="jp-picks-h">
                  <b>중앙아트가 고른 {next.k} 곡</b><span>{coll.lead}</span>
                  <button className="jp-line-bt" onClick={() => go('collection', coll.id)}>고른 이유와 부를 순서 보기</button>
                </div>
                <ol>
                  {songsOf(coll.ids).slice(0, 4).map((p) => (
                    <li key={p.id}>
                      <button className="jp-mth" onClick={() => onPreview(p)} aria-label={`${p.title} 실제 악보 미리보기`}><SongThumb p={p} w={62} mini /></button>
                      <button className="jp-pick-t" onClick={() => onOpen(p.id)}><b>{p.title}</b><em>{voiceKo(p.voice)}, {LEVELS[p.level]}</em><strong>{won(p.price)}</strong></button>
                      <button className="jp-play" onClick={() => onPreview({ ...p, _play: true })} aria-label={`${p.title} 듣기`}><Play size={14} /></button>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </section>
        )}
      </div>

    </div>

    {/* 메인 배너 — 관리자 > 메인 배너에서 관리하는 그 배너. A안과 같은 부품이고 자리만 절기 아래입니다. 켜진 배너가 없으면 칸도 없습니다 */}
    {HERO_SLIDES.length > 0 && <div className="jp-ban"><Hero go={go} onPreview={onPreview} quick={false} /></div>}

    {news.length > 0 && (
      <section className="jm-w jp-new">
        <div className="jp"><header><h2>새로 올라온 곡</h2><p>최근에 등록한 순서입니다.</p><button className="jp-line-bt" onClick={() => go('list', '찬양곡')}>모두 보기</button></header></div>
        <div className="jp-cards">
          {news.map((p) => (
            <div key={p.id} style={{ '--tint': tintOf(p) }}><ProductCard p={p} onOpen={onOpen} onPreview={onPreview} /></div>
          ))}
        </div>
      </section>
    )}

    <div className="jp">
      {best.length >= 5 && (
      <section className="jp-best">
        <div className="jm-w">
          <header>
            <h2>성가대가 많이 부른 곡</h2>
            <p>{BEST_META.from} ~ {BEST_META.to} 판매 부수 기준, {BEST_META.updated} 집계</p>
            <button className="jp-line-bt" onClick={() => go('filter', 'best')}>순위 더 보기</button>
          </header>
          <ol>
            {best.map((p, i) => (
              <li key={p.id}>
                <span className="jp-rk">{i + 1}</span>
                <button className="jp-mth" onClick={() => onPreview(p)} aria-label={`${p.title} 실제 악보 미리보기`}><SongThumb p={p} w={62} mini /></button>
                <button className="jp-best-t" onClick={() => onOpen(p.id)}><b>{p.title}</b><em>{bookName(p)}{p.arr ? `, ${p.arr}` : ''}</em><em>{specKo(p)}</em></button>
                <span className="jp-mv" data-k={p.move === 'new' ? 'new' : p.move.startsWith('▲') ? 'up' : p.move.startsWith('▼') ? 'dn' : 'same'}
                  aria-label={p.move === 'new' ? '새로 순위에 오름' : `지난주 대비 ${p.move}`}>{p.move === 'new' ? 'NEW' : p.move}</span>
                <strong>{won(p.price)}</strong>
                <button className="jp-play" onClick={() => onPreview({ ...p, _play: true })} aria-label={`${p.title} 듣기`}><Play size={16} /></button>
              </li>
            ))}
          </ol>
          <p className="jp-best-note">순위는 매주 주일에 새로 집계합니다. 다음 갱신은 {BEST_META.next}입니다. 화살표는 지난주와 견준 변동입니다.</p>
        </div>
      </section>
      )}

      <section className="jm-w jp-books">
        <header><h2>곡집에서 한 곡씩</h2><p>곡집을 통째로 사지 않아도 됩니다. 부를 곡만 고르세요.</p></header>
        <ul>
          {HOME_LAYOUT.books.slice(0, 4).map((name) => (
            <li key={name}>
              <button onClick={() => go('book', name)}>
                <span><Cover k={BOOK_INFO[name]?.cover} w={168} /></span>
                <b>{name}</b><em>{bookN(name)}곡</em>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
    </>
  );
}

function HomeSwitch({ v, set }) {
  return (
    <div className="jm-hsw" role="group" aria-label="홈 시안 전환">
      <span>홈 시안</span>
      {/* A+ 맞춤 찾기형은 채택하지 않음(12/23 인광님 「별로야. 배너형이 더 좋아 보여」) — 기록으로 ?home=p 에만 남김 */}
      {/* 서점형(옛 B)은 분위기가 맞지 않아 뺐고, 매거진형(옛 C)을 B로 부릅니다(2026.11). 서점형은 ?home=store 로만 */}
      {[['a', 'A 배너형'], ['b', 'B 매거진형'], ['c', 'C 플레이어형']].map(([k, n]) => (
        <button key={k} data-on={v === k ? '1' : '0'} onClick={() => set(k)}>{n}</button>
      ))}
    </div>
  );
}

function TopBar({ go, user, onLogin, onLogout, cartN, wishN = 0, cat, season, book, view, mega, setMega,
  onSearch, onOpenId, slim = false }) {
  const [shrink, setShrink] = useState(false);
  const [scope, setScope] = useState('통합검색');
  const [scopeOpen, setScopeOpen] = useState(false);
  const [panel, setPanel] = useState(false);
  const [kw, setKw] = useState('');
  const [recent, setRecent] = useState(['부활절 칸타타', '무반주']);

  const live = kw.trim() ? searchAll(kw, scope) : [];   /* 12/20 — 공통 검색(부분일치 · 악보번호) */

  function submit(word) {
    const t = (word || '').trim();
    if (!t) return;
    setRecent((r) => [t, ...r.filter((x) => x !== t)].slice(0, 6));
    setKw(t); setPanel(false); onSearch(t);
  }

  /* 헤더 접기 — 접히는 지점과 펴지는 지점을 떨어뜨려 둡니다.
     한 지점(예전 48px)으로 정하면, 헤더 높이가 바뀌는 순간 화면이 밀려 그 지점을 다시 넘고,
     접힘 · 펼침이 반복되며 검색창이 위아래로 떨렸습니다.
     접힘 → 160px 아래로 내려갔을 때 / 펼침 → 맨 위(16px 이내)로 돌아왔을 때.
     두 지점의 차이(144px)가 헤더 높이 변화(약 106px)보다 커야 되돌이가 생기지 않습니다. */
  useEffect(() => {
    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        if (window.__jmLock) { ticking = false; return; }   /* 모달로 뒤 페이지를 고정한 동안엔 헤더를 그대로 둡니다 */
        const y = window.scrollY;
        setShrink((cur) => (cur ? y > 16 : y > 160));
        ticking = false;
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  /* GNB 메뉴 — 둘째 줄(A · B안)과 한 줄 헤더(C안) 양쪽에서 씁니다 */
  const gnbItems = (
    <>
          {/* GNB — 관리자 > 메뉴 구성. 전체 분류(맨 앞)와 이용안내(맨 뒤)는 고정 자리입니다 */}
          {(() => {
            const live = NAV.gnb.filter((it) => navLive(it));
            const st = { view, cat, season, book };
            const item = (it) => (it.to.type === 'url' ? (
              <a key={it.id} className="jm-gnb-a" href={it.to.url} target="_blank" rel="noopener noreferrer">
                {it.label}{it.badge && <em className="jm-gnb-new">{it.badge}</em>}</a>
            ) : (
              <button key={it.id} data-on={navOn(it, st) ? '1' : '0'} onClick={() => navGo(it, go)}>
                {it.label}{it.badge && <em className="jm-gnb-new">{it.badge}</em>}</button>
            ));
            return (
              <>
                {live.filter((it) => it.lock === 'start').map((it) => (
                  <button key={it.id} className="jm-bg" data-on={mega ? '1' : '0'} onClick={() => setMega(!mega)}
                    aria-label={it.label} aria-expanded={mega}><Menu size={18} /> {it.label}</button>
                ))}
                <span className="jm-hd-div" />
                {live.filter((it) => !it.lock).slice(0, NAV_LIMITS.gnb).map(item)}
                <span className="jm-gnb-sp" />
                {live.filter((it) => it.lock === 'end').map(item)}
              </>
            );
          })()}
    </>
  );
  return (
    <header className="jm-hd" data-shrink={shrink ? '1' : '0'} data-slim={slim ? '1' : '0'}>
      {/* 브랜드 바 — CI 블루. 사이트 최상단에 브랜드 색을 고정합니다 */}
      <div className="jm-svc">
        <div className="jm-svc-in">
          <div className="jm-svc-t">
            {/* 서비스 탭 — 관리자 > 메뉴 구성. 바깥 주소는 새 창으로 엽니다 */}
            {NAV.service.filter((it) => navLive(it)).map((it) => (it.to.type === 'url' ? (
              <a key={it.id} href={it.to.url} target="_blank" rel="noopener noreferrer"
                title={`${it.label} (새 창)`}>{it.label}</a>
            ) : (
              <button key={it.id} data-on="1" onClick={() => navGo(it, go)}>{it.label}</button>
            )))}
          </div>
          <div className="jm-svc-r">
            <button onClick={() => go('orders')}>주문 내역</button>
            <span>·</span>
            <button onClick={() => go('library')}>내 악보함</button>
            <span>|</span>
            <button onClick={() => go('guide')}>고객센터 1661-0504</button>
          </div>
        </div>
      </div>

      {/* 1단 — 로고 · 검색 · 기능 */}
      <div className="jm-hd-in">
        {/* 12/21 — 스크롤해서 머리가 접히면 분류 줄이 숨으므로, 로고 앞에 「분류」 버튼(전체 분류 메뉴)을 보입니다(외부 UX 검토).
           맨 위로 돌아가지 않고 다른 분류로 갈 수 있게. 펼친 머리 · 휴대폰에서는 숨김 */}
        <button className="jm-hd-cat" data-on={mega ? '1' : '0'} onClick={() => setMega(!mega)} aria-expanded={mega} aria-label="전체 분류" tabIndex={shrink ? 0 : -1}>
          <Menu size={17} /><span>분류</span></button>
        <button className="jm-lg" onClick={() => go('home')} aria-label="중앙아트 홈">
          <Logo size={shrink ? 34 : 42} />
          <span className="jm-lg-tx">
            <b>중앙아트</b>
            <em>DIGITAL SHEET MUSIC</em>
          </span>
        </button>

        {/* C안 — 분류를 로고 옆 같은 줄에 (12/20). 기록: 12/19 저녁 3차는 왼쪽 메뉴(SNB) */}
        {slim && <nav className="jm-gnb jm-gnb-in" aria-label="악보 분류">{gnbItems}</nav>}

        {/* 검색 — 누르면 페이지 이동이 아니라 아래에 패널이 펼쳐집니다 */}
        <div className="jm-srchwrap" data-open={panel ? '1' : '0'}>
          <div className="jm-srch-box">
          <div className="jm-srch">
            <div className="jm-srch-sc">
              <button onClick={() => { setScopeOpen(!scopeOpen); setPanel(false); }}
                aria-expanded={scopeOpen} aria-label="검색 범위 선택">
                {scope} <ChevronDown size={13} />
              </button>
              {scopeOpen && (
                <ul className="jm-srch-menu">
                  {SCOPES.map((x) => (
                    <li key={x}>
                      <button data-on={scope === x ? '1' : '0'}
                        onClick={() => { setScope(x); setScopeOpen(false); }}>
                        {x}{scope === x && <Check size={13} />}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <input value={kw} placeholder={SCOPE_HINT[scope]}
              onFocus={() => { setPanel(true); setScopeOpen(false); }}
              onClick={() => { setPanel(true); setScopeOpen(false); }}   /* 12/24 — 커서가 남은 채 닫힌 뒤 다시 누르거나 치면 안 열리던 것 */
              onChange={(e) => { setKw(e.target.value); setPanel(true); }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') submit(kw);
                if (e.key === 'Escape') setPanel(false);
              }}
              aria-label="검색어 입력" />
            {kw && (
              <button className="jm-srch-x" onClick={() => setKw('')} aria-label="지우기">
                <X size={15} />
              </button>
            )}
            <button className="jm-srch-go" onClick={() => submit(kw)} aria-label="검색">
              <Search size={19} />
            </button>
          </div>

          <div className="jm-srch-panel" data-open={panel ? '1' : '0'}
            aria-hidden={!panel}>
            <div className="jm-srch-inner">
                {kw.trim() ? (
                  <div className="jm-sp-auto">
                    <b className="jm-sp-h">‘{kw.trim()}’ 검색 결과</b>
                    {live.length ? live.slice(0, 6).map((p) => (
                      <button key={p.id} className="jm-sp-hit"
                        onClick={() => { setPanel(false); onOpenId(p.id); }}>
                        <span className="jm-sp-cv"><SongThumb p={p} w={26} mini /></span>
                        <span className="jm-sp-tx">
                          <b>{p.title}</b>
                          <em><code className="jm-cd">{p.code}</code>{bookName(p)} · {p.arr} · {p.voice}</em>
                        </span>
                        <span className="jm-sp-pr">{won(p.price)}</span>
                      </button>
                    )) : (
                      <p className="jm-sp-none">
                        일치하는 악보가 없습니다. 곡집 이름 · 편곡자 · 악보번호(JA052001)로도 찾아보세요.
                      </p>
                    )}
                    {live.length > 6 && (
                      <button className="jm-sp-more" onClick={() => submit(kw)}>
                        검색 결과 {live.length}건 모두 보기 →
                      </button>
                    )}
                  </div>
                ) : (
                  <>
                    <div className="jm-sp-sug">
                      <b className="jm-sp-h">추천 검색어</b>
                      <div>
                        {SUGGEST.map((x) => (
                          <button key={x} onClick={() => submit(x)}>{x}</button>
                        ))}
                      </div>
                    </div>

                    <div className="jm-sp-cols">
                      <div className="jm-sp-col">
                        <div className="jm-sp-ch">
                          <b>최근 검색어</b>
                          {recent.length > 0 && (
                            <button onClick={() => setRecent([])}>전체삭제</button>
                          )}
                        </div>
                        {recent.length ? recent.map((x) => (
                          <div className="jm-sp-rec" key={x}>
                            <button onClick={() => submit(x)}>{x}</button>
                            <button onClick={() => setRecent(recent.filter((y) => y !== x))}
                              aria-label={`${x} 삭제`}><X size={13} /></button>
                          </div>
                        )) : <p className="jm-sp-empty">최근 검색어가 없습니다.</p>}
                      </div>

                      <div className="jm-sp-col">
                        <div className="jm-sp-ch"><b>지금 많이 찾는 악보</b></div>
                        {PRODUCTS.slice(0, 3).map((p) => (
                          <button key={p.id} className="jm-sp-hit"
                            onClick={() => { setPanel(false); onOpenId(p.id); }}>
                            <span className="jm-sp-cv"><SongThumb p={p} w={26} mini /></span>
                            <span className="jm-sp-tx">
                              <b>{p.title}</b><em>{bookName(p)}</em>
                            </span>
                          </button>
                        ))}
                      </div>

                      <div className="jm-sp-col">
                        <div className="jm-sp-ch">
                          <b>인기 검색어</b><span>{hotStamp()} 기준</span>
                        </div>
                        <ol className="jm-sp-hot">
                          {HOT.map((h, i) => (
                            <li key={h.n}>
                              <button onClick={() => submit(h.n)}>
                                <i data-top={i < 3 ? '1' : '0'}>{String(i + 1).padStart(2, '0')}</i>
                                <span>{h.n}</span>
                                <em data-d={h.d > 0 ? 'up' : h.d < 0 ? 'dn' : 'same'}>
                                  {h.d > 0 ? `▲${h.d}` : h.d < 0 ? `▼${-h.d}` : '—'}
                                </em>
                              </button>
                            </li>
                          ))}
                        </ol>
                      </div>
                    </div>
                  </>
                )}

              <div className="jm-sp-foot">
                <button onClick={() => { setPanel(false); go('list', '찬양곡'); }}>
                  조건으로 찾기
                </button>
                <button onClick={() => setPanel(false)}>닫기</button>
              </div>
            </div>
          </div>
          </div>
        </div>
        {panel && <div className="jm-srch-veil" onClick={() => setPanel(false)} />}

        <div className="jm-hd-ac">
          <button className="jm-hd-ic" onClick={() => go('cart')}
            aria-label={cartN > 0 ? `장바구니 ${cartN}곡` : '장바구니'}>
            <ShoppingCart size={19} />
            {cartN > 0 && <em>{cartN}</em>}
          </button>
          {user ? (
            <div className="jm-hd-me">
              <button className="jm-hd-ic" onClick={() => go('wish')} aria-label={`관심 악보 ${wishN}곡`} title="관심 악보">
                <Heart size={19} />
                {wishN > 0 && <em>{wishN}</em>}
              </button>
              {/* 내 악보함 — 산 악보를 받는 곳. 하트(관심 악보)와 뜻이 달라 악보 묶음 아이콘을 씁니다 */}
              <button className="jm-hd-ic" onClick={() => go('library')} aria-label="내 악보함" title="내 악보함">
                <FolderOpen size={19} />
              </button>
              <button className="jm-hd-name" onClick={() => go('me')} title="내 정보" aria-label={`${user.name}님 내 정보`}>
                <User size={19} className="jm-mo-ic" /><span>{user.name}님</span></button>
              <button className="jm-hd-out" onClick={onLogout} aria-label="로그아웃">
                <LogOut size={17} className="jm-mo-ic" /><span>로그아웃</span></button>
            </div>
          ) : (
            <button className="jm-hd-login" onClick={onLogin}>로그인</button>
          )}
        </div>
      </div>

      {/* 2단 — 분류 */}
      <div className="jm-hd-r2">
        <nav className="jm-gnb">{gnbItems}</nav>
      </div>

      {mega && (
        <div className="jm-mega">
          <div className="jm-mega-in">
            <div className="jm-mega-h">
              <b>전체 분류</b>
              <button onClick={() => setMega(false)} aria-label="닫기"><X size={26} strokeWidth={1.4} /></button>
            </div>
            <div className="jm-mega-cols">
              {MEGA.map((col) => (
                <div key={col.t}>
                  <h5><button onClick={() => go('list', col.t)}>{col.t}</button></h5>
                  <ul>
                    {col.c.map(([n, subs]) => (
                      <li key={n}>
                        <button onClick={() => go('list', col.t)}>{n}</button>
                        {subs.length > 0 && (
                          <ul>{subs.map((x) => (
                            <li key={x}><button onClick={() => go('list', col.t)}>{x}</button></li>
                          ))}</ul>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}

/* ── 카테고리 헤더 ── */
/* 분류 소개(영문명·설명) — 관리자 > 분류 관리 > 수정 */
const CAT_META = {
  '찬양곡': { en: 'PRAISE', scene: 'staff',
    sub: '인쇄할 부수만큼 구매하시고, 그 자리에서 출력하세요.' },
  '오케스트레이션': { en: 'ORCHESTRATION', scene: 'orch',
    sub: '총보와 파트보를 한 번에. 연주자별로 나눠 보내세요.' },
  '성가곡(일반)': { en: 'CHORAL', scene: 'choir',
    sub: '예배가 아닌 무대에서 부르는 합창곡입니다. 곡집과 낱곡을 함께 두었습니다.' },
  '기악': { en: 'INSTRUMENTAL', scene: 'wave',
    sub: '예배 전주와 특순, 연주회용 악보를 모았습니다.' },
  '피아노': { en: 'PIANO', scene: 'keys',
    sub: '반주자를 위한 예배용 피아노 악보입니다.' },
  /* 절기 — 카테고리를 가로지르는 목록입니다.
     성탄절 악보는 합창·오케스트레이션·피아노에 흩어져 있어
     카테고리 하나로 보내면 절반 이상이 빠집니다. */
  '성탄절': { en: 'CHRISTMAS', scene: 'staff',
    sub: '대림절부터 성탄 칸타타까지, 모든 분류에서 모았습니다.' },
  '부활절': { en: 'EASTER', scene: 'staff',
    sub: '사순절과 종려주일을 포함해 모든 분류에서 모았습니다.' },
  '일반예배': { en: 'ORDINARY TIME', scene: 'staff',
    sub: '연중 주일 예배에 쓰실 곡을 모든 분류에서 모았습니다.' },
  '조건으로 찾기': { en: 'FILTERED', scene: 'staff',
    sub: '선택하신 조건에 맞는 곡을 모든 분류에서 모았습니다. 조건은 아래에서 바꾸실 수 있습니다.' },
};


function CatHero({ cat, count, go }) {
  const m = CAT_META[cat] || { en: 'DIGITAL SHEET', scene: 'staff', sub: '' };
  const dark = m.scene === 'orch' || m.scene === 'choir';
  /* 이 분류(절기)에 실제로 있는 곡집 표지를 그림 대신 보여줍니다 */
  const pool = PRODUCTS.filter((x) => x.cat === cat || x.season === cat);
  const covers = [...new Set(pool.map((x) => x.cover))].slice(0, 3);
  return (
    <div className="jm-cathero" data-dark={dark ? '1' : '0'} data-scene={m.scene}>
      <div className="jm-cathero-lines" aria-hidden="true">
        {[0, 1, 2, 3, 4].map((l) => <i key={l} style={{ top: 38 + l * 9 + '%' }} />)}
      </div>
      {covers.length > 0 && (
        <div className="jm-cathero-covers" aria-hidden="true">
          {covers.map((k, i) => <span key={k} data-i={i}><Cover k={k} w={i === 0 ? 132 : 112} /></span>)}
        </div>
      )}
      <div className="jm-cathero-in">
        <div className="jm-crumb jm-crumb-l">
          <button onClick={() => go('home')}>홈</button> <span>·</span> {cat}
        </div>
        <span className="jm-cathero-en">{m.en}</span>
        <h2>{cat}</h2>
        <p>{m.sub}</p>
        {/* 곡 수는 안내 글자입니다 — 버튼처럼 보이지 않게 알약 모양을 쓰지 않습니다 */}
        <span className="jm-cathero-n"><span>악보 <b>{count}</b>곡</span></span>
      </div>
    </div>
  );
}

/* ── 악보 페이지 렌더링 ── */
/* ── 악보 한 면 그림 ──
   실제 조판처럼 보이도록 음자리표 · 조표 · 박자표는 Noto Music(OFL) 글리프 윤곽을 그대로 씁니다.
   글꼴을 불러오지 않으므로 어떤 기기에서도 같은 모양입니다. 음표는 곡마다 같은 결과가 나오도록 번호로 정해 둡니다. */
const GLYPH = {
  gclef: 'M314 801Q300 854 291.0 906.0Q282 958 282 1012Q282 1059 288.5 1100.5Q295 1142 307 1177Q320 1217 341.0 1252.5Q362 1288 385.5 1311.0Q409 1334 427 1334Q451 1334 493 1249Q514 1206 524.0 1156.0Q534 1106 534 1049Q534 978 515.0 907.5Q496 837 459.5 775.0Q423 713 372 666L407 498Q422 500 432.0 501.0Q442 502 447 502Q508 502 556.0 467.5Q604 433 632.5 377.0Q661 321 661 254Q661 177 621.5 115.5Q582 54 503 25Q508 8 532 -117Q538 -147 541.0 -164.5Q544 -182 545.0 -195.0Q546 -208 546 -225Q546 -275 521.5 -314.5Q497 -354 455.5 -376.0Q414 -398 363 -398Q311 -398 271.0 -378.5Q231 -359 208.0 -324.5Q185 -290 185 -245Q185 -197 211.5 -165.0Q238 -133 287 -133Q329 -133 355.5 -163.5Q382 -194 382 -236Q382 -272 357.0 -299.0Q332 -326 292 -326H282Q308 -365 364 -365Q433 -365 472.0 -320.0Q511 -275 511 -205Q511 -188 507.0 -159.5Q503 -131 493 -91Q483 -51 477.5 -25.0Q472 1 470 12Q436 2 390 2Q304 2 222 52Q142 102 96.0 184.0Q50 266 50 361Q50 451 91 530Q132 609 192.5 675.0Q253 741 314 801ZM341 826Q364 838 390.0 870.5Q416 903 440.0 945.0Q464 987 479.0 1029.5Q494 1072 494 1106Q494 1142 483.0 1163.0Q472 1184 445 1184Q421 1184 398.5 1162.0Q376 1140 358.5 1103.5Q341 1067 331.0 1022.0Q321 977 321 930Q321 898 327.5 872.0Q334 846 341 826ZM398 379Q371 373 347.0 353.5Q323 334 308.5 306.5Q294 279 294 248Q294 223 307.0 196.5Q320 170 339 154Q352 142 365 136Q380 129 380 123Q380 120 370 117Q332 126 301.5 151.0Q271 176 253.5 211.5Q236 247 236 287Q236 330 253.5 370.0Q271 410 302.5 442.0Q334 474 374 490L345 641Q229 547 174.5 456.5Q120 366 120 277Q120 212 154.0 156.0Q188 100 247.0 65.5Q306 31 380 31Q400 31 420.5 35.0Q441 39 464 45ZM495 55Q593 97 593 227Q593 270 571.0 305.5Q549 341 512.0 362.0Q475 383 429 383Z',
  fclef: 'M50 123Q216 231 288 301Q336 348 373.0 408.5Q410 469 431.5 536.0Q453 603 453 669Q453 728 435.0 773.5Q417 819 383.0 845.0Q349 871 302 871Q284 871 264.5 867.0Q245 863 224 855Q181 839 158.0 813.5Q135 788 135 765Q135 756 143.0 752.0Q151 748 158 748Q168 748 183 752Q190 754 196.5 755.0Q203 756 210 756Q248 756 272.0 733.5Q296 711 296 674Q296 638 266.0 612.0Q236 586 195 586Q146 586 111.0 617.0Q76 648 76 697Q76 756 109.0 802.0Q142 848 198.5 874.0Q255 900 324 900Q400 900 460.0 867.0Q520 834 555.5 776.5Q591 719 591 646Q591 551 538 464Q511 419 476.5 379.0Q442 339 389.0 297.5Q336 256 256.0 208.0Q176 160 57 101ZM687 809Q710 809 726.0 793.0Q742 777 742 754Q742 731 726.0 715.5Q710 700 687 700Q664 700 648.0 715.5Q632 731 632 754Q632 777 648.0 793.0Q664 809 687 809ZM687 589Q710 589 726.0 573.0Q742 557 742 534Q742 511 726.0 495.5Q710 480 687 480Q664 480 648.0 495.5Q632 511 632 534Q632 557 648.0 573.0Q664 589 687 589Z',
  common: 'M282 754Q329 754 371.5 734.5Q414 715 441.0 681.5Q468 648 468 606Q468 569 443.0 542.5Q418 516 380 516Q346 516 324.0 535.5Q302 555 302 589Q302 615 317.0 633.0Q332 651 353 661Q364 666 380.0 669.5Q396 673 396 679Q396 695 368.0 709.0Q340 723 308 723Q267 723 238.0 704.0Q209 685 194.5 639.0Q180 593 180 511V433Q180 396 191.5 360.5Q203 325 230.0 302.0Q257 279 301 279Q351 279 392.0 324.0Q433 369 445 445H472Q468 387 442.0 341.5Q416 296 372.0 270.0Q328 244 271 244Q208 244 158.0 280.5Q108 317 79.0 378.0Q50 439 50 514Q50 562 68.5 605.0Q87 648 119.0 681.5Q151 715 193.0 734.5Q235 754 282 754Z',
  sharp: 'M97 46V189L50 177V277L97 290V486H128V298L195 314V509H226V322L275 333V234L226 220V77L275 89V-14L226 -26V-214H195V-34L128 -52V-247H97V-59L50 -71V32ZM195 70V214L128 197V54Z',
  flat: 'M50 615H81V225Q118 262 165 262Q197 262 223.0 240.5Q249 219 249 178Q249 146 230.0 119.0Q211 92 179 65L110 6Q91 -10 76.0 -25.5Q61 -41 50 -55ZM81 12Q107 40 125.0 63.5Q143 87 153 105Q164 124 169.5 140.0Q175 156 175 170Q175 198 162.0 210.5Q149 223 134 223Q118 223 102.5 211.5Q87 200 81 180Z',
};

/* 조표 — 높은음자리표 오선에서의 자리(아래 줄 0, 위 줄 8, 반 칸 단위) */
const KEYSIG = {
  C: [], G: ['#', 8], D: ['#', 8, 5], A: ['#', 8, 5, 9],
  F: ['b', 4], Bb: ['b', 4, 7], Eb: ['b', 4, 7, 3], Ab: ['b', 4, 7, 3, 6], Db: ['b', 4, 7, 3, 6, 2],
};
function keySig(k) {
  const base = (k || 'C').split(' ')[0].replace('→', '').trim();
  const ks = KEYSIG[base] || [];
  return { acc: ks[0], pos: ks.slice(1) };
}
const LYRIC = ['주', '님', '의', '크', '신', '사', '랑', '이', '우', '리', '를', '감', '싸', '시', '네', '할', '렐', '루', '야', '찬', '양', '하', '세', '영', '원', '히', '함', '께', '하', '리'];
/* 성가곡(일반)은 예배곡이 아닙니다 — 가사도 교회 표현이 아닌 것으로 둡니다 */
const LYRIC_GEN = ['산', '을', '오', '르', '며', '바', '람', '이', '불', '어', '오', '네', '들', '에', '피', '는', '꽃', '처', '럼', '우', '리', '는', '노', '래', '하', '며', '먼', '길', '을', '가', '네'];
const lyricOf = (p) => (p && p.cat === '성가곡(일반)' ? LYRIC_GEN : LYRIC);
function rnd(seed) { let x = seed % 2147483647; if (x <= 0) x += 2147483646; return () => (x = (x * 16807) % 2147483647) / 2147483647; }

/* 악보 한 면의 음표 데이터 — 그림(ScorePage)과 소리(미리듣기)가 같은 데이터를 씁니다 */
const SC = { SP: 3.2, GAP: 21, L: 52, R: 392 };
SC.STAFF = SC.SP * 4; SC.SYS_H = SC.GAP * 3 + SC.STAFF;
const VOICES = [
  { n: 'Soprano', ab: 'S', clef: 'g', lo: 3, hi: 9, base: 30 },   // 아래 줄 = E4
  { n: 'Alto', ab: 'A', clef: 'g', lo: 1, hi: 6, base: 30 },
  { n: 'Tenor', ab: 'T', clef: 'g8', lo: 2, hi: 7, base: 23 },    // 한 옥타브 아래 E3
  { n: 'Bass', ab: 'B', clef: 'f', lo: 0, hi: 6, base: 18 },      // 아래 줄 = G2
];
const RHYTHMS = [[1, 1, 1, 1], [2, 1, 1], [1, 1, 2], [2, 2], [0.5, 0.5, 1, 2], [1.5, 0.5, 2], [4]];
function scoreData(p, page) {
  const ks = keySig(p.key);
  const top0 = page === 1 ? 124 : 52;
  const systems = [];
  for (let sy = 0; sy < 6; sy++) {
    const top = top0 + sy * (SC.SYS_H + 26);
    if (top + SC.SYS_H > 536) break;         // 워터마크 칸(546~)을 침범하지 않습니다
    const first = page === 1 && sy === 0;
    const r = rnd((p.id || 1) * 977 + page * 131 + sy * 17);
    const head = 30 + ks.pos.length * 6.5 + (first ? 16 : 0);
    const mStart = SC.L + head;
    const mW = (SC.R - mStart) / 4;
    /* 마디마다 리듬은 4성부가 같습니다 — 성가 합창의 화성 진행 */
    const bars = [0, 1, 2, 3].map(() => RHYTHMS[Math.floor(r() * RHYTHMS.length)]);
    const voices = VOICES.map((v, vi) => {
      const y0 = top + vi * SC.GAP;
      const notes = [];
      bars.forEach((bar, bi) => {
        const unit = (mW - 10) / 4;
        let bx = mStart + bi * mW + 7; let beat = 0;
        let prev = Math.floor(v.lo + r() * (v.hi - v.lo));
        bar.forEach((d, di) => {
          const step = [-2, -1, -1, 0, 1, 1, 2][Math.floor(r() * 7)];
          const pos = Math.max(v.lo, Math.min(v.hi, prev + step)); prev = pos;
          notes.push({ x: bx, pos, d, bi, di, beat: bi * 4 + beat, lyr: vi === 0 || vi === 3 });
          bx += unit * d; beat += d;
        });
      });
      return { v, y0, bottom: y0 + SC.STAFF, notes };
    });
    systems.push({ sy, top, first, mStart, mW, bars, voices });
  }
  return { ks, systems };
}

/* 오선 위치 → 음높이(Hz). 조표의 플랫 · 샤프를 반영합니다 */
const FLAT_ORDER = [6, 2, 5, 1, 4, 0, 3];   // 시 미 라 레 솔 도 파
const SHARP_ORDER = [3, 0, 4, 1, 5, 2, 6];  // 파 도 솔 레 라 미 시
function noteHz(v, pos, ks) {
  const dia = v.base + pos; const letter = ((dia % 7) + 7) % 7; const oct = Math.floor(dia / 7);
  let midi = 12 * (oct + 1) + [0, 2, 4, 5, 7, 9, 11][letter];
  const n = ks.pos.length;
  if (ks.acc === 'b' && FLAT_ORDER.slice(0, n).includes(letter)) midi -= 1;
  if (ks.acc === '#' && SHARP_ORDER.slice(0, n).includes(letter)) midi += 1;
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/* ══ 악보 표지형 썸네일 — 목록 썸네일 (2026.12.19 결정) ══
   인광님 의견: 가짜 음표는 곡마다 같은 무늬라 정보가 없고 실제 악보로 오해할 수 있음.
   → 악보 표지처럼 가운데 이름표에 높은음자리표 · 곡명(크게) · 음표 장식 · 곡집(있을 때만), 뒤의 오선은 연하게 '형식만'.
   - 상세의 큰 그림도 이 그림입니다. 실제 악보(관리자가 올린 공개 면)는 미리보기를 눌렀을 때 비로소 보입니다.
   - 음표는 그리지 않습니다. 오선 묶음 수만 편성을 따릅니다(혼성 4부 4단, SAB 3단, 독주 1단, 반주 있으면 큰보표 2단 더).
   - 종이는 흰 악보지 그대로 — 곡집의 색 표지와 구분되어 '낱곡 PDF'로 읽힙니다.
   - 실제 악보는 미리보기 창(공개 면 PDF 이미지)에서 봅니다.
   개발: 화면 코드에서 바로 그립니다(SVG). 이미지 파일을 만들거나 저장하지 않습니다.
   12/19 전 기록(12/18 결정 '규격 샘플 악보'): 같은 틀에 곡명 · 곡집 · 편곡 · 편성을 위에 작게 쓰고, 오선 위에 모든 곡이 같은 회색 장식 음표 무늬. */
function voiceCount(p) {
  const v = String(p.voice || '');
  if (/피아노/.test(v)) return 0;
  if (/독주/.test(v)) return 1;
  if (/총보/.test(v)) return 4;
  if (['SAB', 'SSA', 'TTB', 'ATB'].includes(v)) return 3;
  if (/2부|^SA$|^TB$/.test(v)) return 2;
  return 4;
}
const hasAcc = (p) => !/무반주/.test(p.acc || '') && /반주|피아노|오케스트라|독주/.test(p.acc || '') || /피아노/.test(p.voice || '');
/* 곡명을 두 줄까지 나눕니다 — 띄어쓰기 기준, 한 줄 9자 안팎 */
function thumbLines(t) {
  const s = String(t || '');
  if (s.length <= 9) return [s];
  const w = s.split(' ');
  let best = [s]; let diff = 1e9;
  for (let i = 1; i < w.length; i++) {
    const a = w.slice(0, i).join(' '); const b = w.slice(i).join(' ');
    const d = Math.abs(a.length - b.length);
    if (d < diff) { diff = d; best = [a, b]; }
  }
  /* 12/22 — 긴 곡명: 두 줄이 종이 폭(한 줄 약 11자)을 넘으면 세 줄까지 나누고, 그래도 넘치면 말줄임. 전체 곡명은 옆 글자에 있습니다 */
  const MAX = 11;
  if (best.some((x) => x.length > MAX)) {
    const out = ['']; w.forEach((x) => { const cur = out[out.length - 1]; if (!cur) out[out.length - 1] = x; else if ((cur + ' ' + x).length <= MAX) out[out.length - 1] = cur + ' ' + x; else out.push(x); });
    const cut = out.slice(0, 3).map((x) => (x.length > MAX ? x.slice(0, MAX - 1) + '…' : x));
    if (out.length > 3 && !cut[2].endsWith('…')) cut[2] = cut[2].slice(0, MAX - 1) + '…';
    return cut;
  }
  return best;
}
/* 표지 색 — 곡집 표지의 짙은 색을 포인트로 씁니다. 낱곡 · 밝은 표지는 표지의 글자색, 없으면 CI 블루 */
function thumbAccent(p) {
  const c = hasBook(p) && COVER_SPEC[p.cover];
  if (!c) return '#203BA1';
  return /^#F|^#E/i.test(c.ground) ? c.ink : c.ground;
}
/* 표지형 썸네일 (12/19). 기본 type = 글자 위주 악보 표지(인광님이 고른 안) — 왼쪽 정렬 곡명(Pretendard) · 편곡자,
   큰 음자리표 워터마크(편성 따라 높은음 / 낮은음), 가운데 연한 오선, 맨 아래 편성 · 중앙아트 로고. 종이 몇 장이 겹친 그림자.
   다른 안 score = 악보집 첫 면처럼 — 가운데 제목 · 오른쪽 편곡자, 첫 단에 파트 이름 · 괄호 · 음자리표 · 박자표 · 온쉼표,
   아래 단은 점점 흐리게. 가짜 선율(음표)은 그리지 않습니다 — 합창이 쉬는 전주 마디처럼 쉼표만.
   비교용 다른 안: sheet.html?thumb=keys|wave|brand
   keys  : 건반 — 위쪽에 곡집 색 검은건반, 아래 베이지 면에 가운데 정렬 곡명 (Music Notebook 레퍼런스)
   wave  : 오선 물결 — 곡집 색 오선이 종이를 가로질러 흐르고 흰 음표 셋 (Sound of Music 페이퍼컷 레퍼런스를 평면으로)
   brand : 중앙아트 표지 계열 — 위쪽 곡집 색 띠에 영문 시리즈명, 아래 큰 산세리프 곡명 (곡집 표지 · 홈페이지 톤) */
const THUMB_STYLE = (() => {
  try { const q = new URLSearchParams(window.location.search).get('thumb'); if (q) return q; } catch (e) { /* 미리보기 창 등 */ }
  return (typeof window !== 'undefined' && window.__thumbStyle) || 'type';
})();
const TH_SERIF = "'Noto Serif KR', 'Nanum Myeongjo', Georgia, serif";
const TH_SANS = "Pretendard, 'Pretendard Variable', -apple-system, sans-serif";
function thumbSeries(p) { const c = hasBook(p) && COVER_SPEC[p.cover]; return c ? c.series : 'SHEET MUSIC'; }
function thumbRule(p) { const c = hasBook(p) && COVER_SPEC[p.cover]; return c && c.rule && c.rule !== '#FFFFFF' ? c.rule : '#C7F04A'; }
function ScoreThumb({ p, bare = false }) {
  const ac = thumbAccent(p);
  if (THUMB_STYLE === 'type') return <ScoreTypeCover p={p} ac={ac} bare={bare} />;
  const lines = thumbLines(p.title);
  const spec = [p.voice, p.acc].filter(Boolean).join(' · ');
  const book = hasBook(p) ? p.book : '낱곡';
  if (THUMB_STYLE === 'wave') {
    const fs = lines.some((x) => x.length > 7) ? 34 : 40; const lh = fs * 1.22;
    const yT = 470 - (lines.length - 1) * lh;
    const curve = (o) => `M -20 ${150 + o} C 110 ${40 + o}, 220 ${330 + o}, 440 ${170 + o}`;
    const notes = [[118, 160], [232, 214], [336, 186]];
    return (
      <svg viewBox="0 0 420 594" className="jm-scorepage jm-scorethumb" aria-hidden="true">
        <rect width="420" height="594" fill="#FBFAF6" />
        <path d={curve(18)} stroke={ac} strokeOpacity="0.10" strokeWidth="78" fill="none" />
        {[0, 9, 18, 27, 36].map((o) => <path key={o} d={curve(o)} stroke={ac} strokeOpacity="0.55" strokeWidth="1.3" fill="none" />)}
        {notes.map(([x, y], i) => (
          <g key={i}>
            <line x1={x + 10} y1={y} x2={x + 10} y2={y - 46} stroke={ac} strokeWidth="2.4" />
            <ellipse cx={x} cy={y} rx="11.5" ry="8.4" transform={`rotate(-22 ${x} ${y})`} fill="#FFFFFF" stroke={ac} strokeWidth="2.4" />
          </g>
        ))}
        <text x="44" y={yT - 52} fontSize="11" fill={ac} letterSpacing="2.6" fontFamily={TH_SANS} fontWeight="600">{thumbSeries(p)}</text>
        {lines.map((x, i) => <text key={i} x="42" y={yT + i * lh} fontSize={fs} fontWeight="700" fill="#1A1A1A" letterSpacing="-1" fontFamily={TH_SERIF}>{x}</text>)}
        <text x="44" y="548" fontSize="12" fill="#6B675F" fontFamily={TH_SANS}>{book}</text>
        <text x="376" y="548" textAnchor="end" fontSize="12" fill="#6B675F" fontFamily={TH_SANS}>{spec}</text>
      </svg>
    );
  }
  if (THUMB_STYLE === 'brand') {
    const fs = lines.some((x) => x.length > 7) ? 38 : 46; const lh = fs * 1.16;
    return (
      <svg viewBox="0 0 420 594" className="jm-scorepage jm-scorethumb" aria-hidden="true">
        <rect width="420" height="594" fill="#FFFFFF" />
        <rect width="420" height="176" fill={ac} />
        <text x="40" y="70" fontSize="11.5" fill={thumbRule(p)} letterSpacing="3" fontFamily={TH_SANS} fontWeight="600">{thumbSeries(p)}</text>
        <rect x="40" y="88" width="34" height="3" fill={thumbRule(p)} />
        <text x="40" y="140" fontSize="15" fill="#FFFFFF" fillOpacity="0.92" fontFamily={TH_SANS} fontWeight="500">{book}</text>
        {lines.map((x, i) => <text key={i} x="38" y={262 + i * lh} fontSize={fs} fontWeight="800" fill="#141414" letterSpacing="-2" fontFamily={TH_SANS}>{x}</text>)}
        {p.arr && <text x="40" y={262 + (lines.length - 1) * lh + 44} fontSize="14" fill="#6B6B6B" fontFamily={TH_SANS}>{p.arr}</text>}
        <line x1="40" y1="520" x2="380" y2="520" stroke="#141414" strokeWidth="1.2" />
        <text x="40" y="548" fontSize="12.5" fill="#141414" fontFamily={TH_SANS} fontWeight="600">{spec}</text>
        <text x="380" y="548" textAnchor="end" fontSize="12" fill={ac} letterSpacing="2" fontFamily={TH_SANS} fontWeight="700">J&amp;A MUSIC</text>
      </svg>
    );
  }
  if (THUMB_STYLE === 'score') return <ScoreFirstPage p={p} ac={ac} lines={lines} spec={spec} />;
  /* keys */
  const fs = lines.some((x) => x.length > 7) ? 30 : 34; const lh = fs * 1.24;
  const ty = 372 - ((lines.length - 1) * lh) / 2;
  const KW = 60; const blacks = [0, 1, 3, 4, 5];
  return (
    <svg viewBox="0 0 420 594" className="jm-scorepage jm-scorethumb" aria-hidden="true">
      <rect width="420" height="594" fill="#FBFAF6" />
      {[1, 2, 3, 4, 5, 6].map((i) => <line key={i} x1={i * KW} y1="0" x2={i * KW} y2="244" stroke={ac} strokeOpacity="0.14" strokeWidth="1.2" />)}
      {blacks.map((i) => <rect key={i} x={(i + 1) * KW - 17} y="-6" width="34" height="156" rx="3" fill={ac} />)}
      <rect y="244" width="420" height="350" fill="#ECE8DF" />
      <text x="210" y="310" textAnchor="middle" fontSize="11" fill="#6B675F" letterSpacing="3" fontFamily={TH_SANS} fontWeight="500">{thumbSeries(p)}</text>
      {lines.map((x, i) => <text key={i} x="210" y={ty + i * lh} textAnchor="middle" dominantBaseline="middle" fontSize={fs} fontWeight="600" fill={ac === '#203BA1' ? '#16245E' : '#1A1A1A'} letterSpacing="-0.6" fontFamily={TH_SERIF}>{x}</text>)}
      <line x1="90" y1={ty + (lines.length - 1) * lh + 40} x2="330" y2={ty + (lines.length - 1) * lh + 40} stroke="#1A1A1A" strokeOpacity="0.45" strokeWidth="0.8" />
      <text x="210" y={ty + (lines.length - 1) * lh + 66} textAnchor="middle" fontSize="12.5" fill="#55524B" fontFamily={TH_SERIF}>{book}  ·  {spec}</text>
    </svg>
  );
}

/* 워터마크 음자리표 — 편성으로 정합니다.
   남성 합창(TTBB · TB · TTB) · 저음 → 낮은음자리표, 여성 · 어린이(SSA · SA) · 독주 · 피아노 → 높은음자리표,
   혼성(SATB · SAB …)은 곡명 글자값으로 번갈아 — 목록이 한 모양으로만 늘어서지 않게 */
function thumbClef(p) {
  const v = String(p.voice || '');
  if (['TTBB', 'TTB', 'TB'].includes(v) || /남성/.test(v)) return 'fclef';
  if (['SSAA', 'SSA', 'SA'].includes(v) || /여성|어린이|피아노|독주/.test(v)) return 'gclef';
  const d = [...String(p.title || '')].reduce((x, ch) => x + ch.charCodeAt(0), 0);
  return d % 2 ? 'fclef' : 'gclef';
}
/* bare: 글자 없이 오선 · 음자리표만 — 큰 제목 옆 배경 종이처럼 곡명이 겹쳐 보이면 안 되는 자리(B안 「이 주의 한 곡」) */
function ScoreTypeCover({ p, ac, bare = false }) {
  const ink = '#1A1A1A';
  const SP = 3.6; const ST = SP * 4; const L = 44; const R = 376;
  const nv = voiceCount(p); const acc = hasAcc(p);
  const staves = [...Array(nv)].map((_, i) => ({ k: 'v' + i, gap: 20 })).concat(acc ? [{ k: 'p0', gap: 20 }, { k: 'p1', gap: 27 }] : []);
  const sysH = staves.reduce((x, st) => x + st.gap, 0) - staves[staves.length - 1].gap + ST;
  const lines = thumbLines(p.title);
  const fs = lines.some((x) => x.length > 7) ? 34 : 40; const lh = fs * 1.2;
  const t0 = 150; const tEnd = t0 + (lines.length - 1) * lh;
  const top0 = Math.max(tEnd + 92, 300); const out = [];
  const n = Math.max(1, Math.floor((520 - top0 + 26) / (sysH + 26)));
  for (let sy = 0; sy < n; sy++) out.push({ sy, top: top0 + sy * (sysH + 26) });
  const clef = thumbClef(p);
  return (
    <svg viewBox="0 0 420 594" className="jm-scorepage jm-scorethumb" aria-hidden="true">
      <rect width="420" height="594" fill="#FFFFFF" />
      {/* 워터마크 — 높은음자리표 또는 낮은음자리표, 아주 옅게 오른쪽에 걸침 */}
      {clef === 'gclef'
        ? <path d={GLYPH.gclef} transform="translate(250 470) scale(0.30 -0.30)" fill={ac} opacity="0.05" />
        : <path d={GLYPH.fclef} transform="translate(112 572) scale(0.42 -0.42)" fill={ac} opacity="0.05" />}
      {/* 오선 — 형식만, 편성대로 묶음 */}
      <g opacity="0.6">
        {out.map(({ sy, top }) => {
          let y = top;
          return (
            <g key={sy}>
              <line x1={L} y1={top} x2={L} y2={top + sysH} stroke="#CFCFCF" strokeWidth="1" />
              {staves.map((st) => {
                const y0 = y; y += st.gap;
                return <g key={st.k}>{[0, 1, 2, 3, 4].map((l) => <line key={l} x1={L} y1={y0 + l * SP} x2={R} y2={y0 + l * SP} stroke="#CFCFCF" strokeWidth="0.7" />)}</g>;
              })}
            </g>
          );
        })}
      </g>
      {!bare && <>
      {/* 글자 — 왼쪽 정렬, 산세리프 */}
      <rect x={L} y="62" width="26" height="2.4" fill={ac} />
      {hasBook(p) && <text x={L} y="94" fontSize="12.5" fill={ac} letterSpacing="0.2" fontFamily={TH_SANS} fontWeight="600">{p.book}</text>}
      {lines.map((x, i) => (
        <text key={i} x={L - 2} y={t0 + i * lh} fontSize={fs} fontWeight="700" fill={ink} letterSpacing="-1.6" fontFamily={TH_SANS}>{x}</text>
      ))}
      {p.arr && <text x={L} y={tEnd + 36} fontSize="13.5" fill="#6B6B6B" fontFamily={TH_SANS}>{p.arr}</text>}
      {/* 맨 아래 — 편성 · 중앙아트 로고 */}
      <text x={L} y="560" fontSize="11" fill="#8A8A8A" letterSpacing="0.4" fontFamily={TH_SANS} fontWeight="500">{[p.voice, p.acc].filter(Boolean).join('  ·  ')}</text>
      <image href={MALL_LOGO_SRC} x={R - 86} y="545" width="20" height="20" />
      <text x={R - 61} y="554.5" fontSize="10.5" fontWeight="700" fill="#1A1A1A" letterSpacing="-0.2" fontFamily={TH_SANS}>중앙아트</text>
      <text x={R - 61} y="564" fontSize="5" fill="#8A8A8A" letterSpacing="0.9" fontFamily={TH_SANS}>DIGITAL SHEET MUSIC</text>
      </>}
    </svg>
  );
}

/* 악보집 첫 면 — ScoreThumb 기본 */
function partNames(p) {
  const v = String(p.voice || '');
  const map = { S: 'Soprano', A: 'Alto', T: 'Tenor', B: 'Bass' };
  if (/^[SATB]{2,4}$/.test(v)) return v.split('').map((c, i, arr) => (c === 'B' && arr.length === 3 && arr.includes('A') ? 'Baritone' : map[c]));
  const n = voiceCount(p);
  if (n === 1) return [v.replace(/독주|솔로/g, '').trim() || 'Solo'];
  return [...Array(n)].map((_, i) => `Part ${i + 1}`);
}
function ScoreFirstPage({ p, ac, lines, spec }) {
  const uid = useId().replace(/:/g, '');
  const ink = '#222222'; const ln = '#8E9097'; const PAPER = '#FFFFFF';
  const SP = 3.3; const ST = SP * 4; const L = 70; const R = 392;
  const names = partNames(p); const acc = hasAcc(p);
  const staves = names.map((nm, i) => ({ k: 'v' + i, nm, gap: 21, clef: /Bass|Baritone|Tenor/.test(nm) && /Bass|Baritone/.test(nm) ? 'fclef' : 'gclef' }))
    .concat(acc ? [{ k: 'p0', nm: 'Piano', gap: 19, clef: 'gclef', pno: true }, { k: 'p1', nm: '', gap: 26, clef: 'fclef', pno: true }] : []);
  const sysH = staves.reduce((x, st) => x + st.gap, 0) - staves[staves.length - 1].gap + ST;
  const one = lines.length === 1;
  const t = one ? lines[0] : lines.join(' ');
  const fs = t.length > 12 ? 19 : 24;
  const sys0 = 150; const sysGap = 30; const out = [];
  for (let y = sys0, i = 0; y < 560; y += sysH + sysGap, i++) out.push({ i, top: y });
  const bars = (first) => (first ? [L + 50, L + 50 + (R - L - 50) / 2, R] : [L + 18, L + 18 + (R - L - 18) / 3, L + 18 + 2 * (R - L - 18) / 3, R]);
  return (
    <svg viewBox="0 0 420 594" className="jm-scorepage jm-scorethumb" aria-hidden="true">
      <defs>
        <linearGradient id={`f${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={PAPER} stopOpacity="0" />
          <stop offset="0.75" stopColor={PAPER} stopOpacity="1" />
        </linearGradient>
        {/* 종이 결 — 아주 옅은 그레인 */}
        <filter id={`n${uid}`} x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="7" stitchTiles="stitch" />
          <feColorMatrix values="0 0 0 0 0.45  0 0 0 0 0.45  0 0 0 0 0.45  0 0 0 0.55 0" />
        </filter>
        {/* 가장자리 — 살짝 누렇게 */}
        <radialGradient id={`v${uid}`} cx="50%" cy="46%" r="72%">
          <stop offset="0.62" stopColor="#E6DCC6" stopOpacity="0" />
          <stop offset="1" stopColor="#D9CCB0" stopOpacity="0.38" />
        </radialGradient>
      </defs>
      <rect width="420" height="594" fill={PAPER} />
      {/* 머리 — 제목 · 곡집 · 편성 · 편곡자 */}
      <text x="210" y="70" textAnchor="middle" fontSize={fs} fontWeight="700" fill={ink} letterSpacing="-0.4" fontFamily={TH_SERIF}>{t}</text>
      {hasBook(p) && <text x="210" y="92" textAnchor="middle" fontSize="10" fill="#6E6A62" letterSpacing="0.6" fontFamily={TH_SERIF}>{p.book}</text>}
      <text x="30" y="126" fontSize="8.5" fill="#6E6A62" fontStyle="italic" fontFamily={TH_SERIF}>{spec}</text>
      {p.arr && <text x={R} y="126" textAnchor="end" fontSize="9.5" fill={ink} fontFamily={TH_SERIF}>{p.arr}</text>}
      {/* 단 */}
      {out.map(({ i, top }) => {
        let y = top; const first = i === 0; const bx = bars(first);
        const vTop = top; const vBot = top + staves.filter((x) => !x.pno).reduce((a, x) => a + x.gap, 0) - (staves.some((x) => x.pno) ? 21 : 0) + (staves.some((x) => x.pno) ? 0 : 0);
        return (
          <g key={i}>
            <line x1={L} y1={top} x2={L} y2={top + sysH} stroke={ln} strokeWidth="0.9" />
            {staves.map((st) => {
              const y0 = y; y += st.gap;
              return (
                <g key={st.k}>
                  {[0, 1, 2, 3, 4].map((l) => <line key={l} x1={L} y1={y0 + l * SP} x2={R} y2={y0 + l * SP} stroke={ln} strokeWidth="0.55" />)}
                  <path d={GLYPH[st.clef]} transform={st.clef === 'gclef' ? `translate(${L + 3} ${y0 + ST - SP}) scale(${ST / 1150} ${-ST / 1150})` : `translate(${L + 3} ${y0 + SP * 0.2}) scale(${ST / 1050} ${-ST / 1050}) translate(0 -900)`} fill={ink} />
                  {first && <text x={L - 6} y={y0 + ST / 2 + 2.6} textAnchor="end" fontSize="7.4" fontStyle="italic" fill={ink} fontFamily={TH_SERIF}>{st.nm}</text>}
                  {first && <g fontSize="9" fontWeight="700" fill={ink} fontFamily={TH_SERIF} textAnchor="middle"><text x={L + 34} y={y0 + SP * 2 - 0.4}>4</text><text x={L + 34} y={y0 + SP * 4 - 0.4}>4</text></g>}
                  {bx.slice(0, -1).map((x0, k) => {
                    const cx = (x0 + bx[k + 1]) / 2;
                    return <rect key={k} x={cx - 3.2} y={y0 + SP} width="6.4" height={SP * 0.62} fill={ink} />;
                  })}
                  {bx.slice(1, -1).map((x) => <line key={x} x1={x} y1={y0} x2={x} y2={y0 + ST} stroke={ln} strokeWidth="0.6" />)}
                </g>
              );
            })}
            {/* 합창 묶음 괄호 · 피아노 괄호 */}
            {(() => { const nv = staves.filter((x) => !x.pno).length; if (nv < 2) return null; const yb = top + (nv - 1) * 21 + ST;
              return <g><rect x={L - 4.5} y={top - 1} width="2.2" height={yb - top + 2} fill={ink} /><path d={`M ${L - 4.5} ${top - 1} q 5 -1 8 -5`} stroke={ink} strokeWidth="1.2" fill="none" /><path d={`M ${L - 4.5} ${yb + 1} q 5 1 8 5`} stroke={ink} strokeWidth="1.2" fill="none" /></g>; })()}
            {acc && (() => { const nv = staves.filter((x) => !x.pno).length; const y1 = top + nv * 21; const y2 = y1 + 19 + ST;
              return <path d={`M ${L - 3} ${y1} C ${L - 9} ${y1 + 4}, ${L - 3} ${(y1 + y2) / 2 - 4}, ${L - 8} ${(y1 + y2) / 2} C ${L - 3} ${(y1 + y2) / 2 + 4}, ${L - 9} ${y2 - 4}, ${L - 3} ${y2}`} stroke={ink} strokeWidth="1.1" fill="none" />; })()}
            <line x1={R} y1={top} x2={R} y2={top + sysH} stroke={ln} strokeWidth="0.9" />
          </g>
        );
      })}
      {/* 아래 단은 흐리게 — 실제 악보는 미리보기에서 */}
      <rect x="0" y={sys0 + sysH + sysGap + sysH * 0.35} width="420" height={594 - (sys0 + sysH + sysGap + sysH * 0.35)} fill={`url(#f${uid})`} />
      <rect width="420" height="594" filter={`url(#n${uid})`} opacity="0.09" />
      <text x="210" y="574" textAnchor="middle" fontSize="7.5" fill="#8A857B" letterSpacing="1.4" fontFamily={TH_SERIF}>© J&amp;A MUSIC · 중앙아트</text>
    </svg>
  );
}

/* ── 낱곡 썸네일 ──
   표지는 곡집에만 씁니다. 낱곡은 '악보 1면'으로 보여 줘서
   책을 사는 게 아니라 악보(PDF)를 받는다는 걸 한눈에 알게 합니다.
   곡집 표지는 왼쪽 아래 작은 딱지로 남겨, 익숙한 곡집으로도 알아보게 합니다.
   2026.12.18: 종이 그림은 '규격 샘플 악보'(ScoreThumb)로 바꿨습니다 — PDF를 쓰지 않고 관리자 입력값으로 그립니다.
   (예전 결정: 악보 PDF 1면을 업로드 때 자동으로 이미지화해서 쓰기 — PDF 규격이 곡마다 달라 바꿈) */
/* 시안 비교용 스위치: book(기본) · stack · crop · cover. 확정되면 book만 남깁니다 */
const THUMB_MODE = (typeof window !== 'undefined' && window.__thumbMode) || 'book';
/* 지금 보는 시안 — 작은 썸네일(검색 패널 · 장바구니 · 악보함 · 주문)이 C에서는 C 곡 그림으로 (12/20).
   12/21 — 모듈 변수(UI_SKIN)를 App이 그릴 때마다 바꾸던 것을 Context로(외부 검토: 렌더 순수성 · 시안 전환 직후 이전 모양이 남을 수 있음) */
const SkinCtx = createContext('a');
function SongThumb({ p, w = 150, mini = false }) {
  const skin = useContext(SkinCtx);
  if (THUMB_MODE === 'cover' && hasBook(p)) return <Cover k={p.cover} w={w} />;
  const h = Math.round((w * 594) / 420);
  if (mini && skin === 'c') {
    /* C — 악보 종이 대신 곡 색 그림(정사각). 높이는 A 썸네일(세로형)보다 낮아 줄이 들쭉날쭉하지 않게 가운데 맞춤 */
    const side = Math.round(w * 1.3);
    return <span aria-hidden="true" className="jm-sth is-mini is-c" style={{ width: side, height: side }}><JcArt p={p} size="s" /></span>;
  }
  if (mini) {
    return (
      <span aria-hidden="true" className="jm-sth is-mini" style={{ width: w, height: h }}>
        <ScoreThumb p={p} />
      </span>
    );
  }
  /* 12/19: 종이 위쪽 가는 색 띠(표지 색)는 뺐습니다 — 낱곡에도 의미 없는 띠가 남았고, 썸네일 안에 이미 색 막대가 있어 겹쳤습니다.
     곡집은 뒤에 겹친 곡집 표지로 알립니다. (12/19 전: 곡집 색을 종이 위쪽 3px 띠로) */
  /* book: 곡집에서 꺼낸 악보 — 곡집 표지가 뒤에, 악보 1면이 앞에 놓입니다(마우스를 올리면 표지가 비스듬히 빠집니다).
     표지로 어느 곡집인지, 앞의 종이로 악보를 받는다는 것을 함께 보여줍니다. 둘 다 이미 있는 이미지라 따로 올릴 것이 없습니다. */
  if (THUMB_MODE === 'book' && hasBook(p)) {
    return (
      <span aria-hidden="true" className="jm-sth is-book" style={{ width: '100%', maxWidth: w }}>
        <span aria-hidden="true" className="jm-sth-cv"><Cover k={p.cover} w={120} /></span>
        <span aria-hidden="true" className="jm-sth-pg"><ScoreThumb p={p} /></span>
      </span>
    );
  }
  /* 낱곡은 곡집 표지가 없습니다 — 악보 첫 면만 쌓아 보여 줍니다.
     칸 크기는 곡집 곡 카드와 같게 맞춥니다(표지 자리만 비는 셈입니다). */
  if (!hasBook(p) && THUMB_MODE !== 'stack') {
    return (
      <span aria-hidden="true" className="jm-sth is-solo" style={{ width: '100%', maxWidth: w }}>
        <span className="jm-sth-in">
          <i className="jm-sth-sh" /><i className="jm-sth-sh" />
          <span className="jm-sth-pg"><ScoreThumb p={p} /></span>
        </span>
      </span>
    );
  }
  if (THUMB_MODE === 'stack') {
    return (
      <span aria-hidden="true" className="jm-sth is-stack" style={{ width: '100%', maxWidth: w }}>
        <i className="jm-sth-sh" /><i className="jm-sth-sh" />
        <span aria-hidden="true" className="jm-sth-pg"><ScoreThumb p={p} /></span>
      </span>
    );
  }
  /* crop: 종이 윗부분(제목 + 첫 두 단)을 크게, 아래는 카드 바탕으로 사라지게 */
  return (
    <span aria-hidden="true" className="jm-sth is-crop" style={{ width: w, height: Math.round(w * 1.06) }}>
      <span aria-hidden="true" className="jm-sth-pg"><ScoreThumb p={p} /></span>
    </span>
  );
}

function ScorePage({ p, page = 1, wm, blur, hl }) {
  const { SP, STAFF, SYS_H, L, R } = SC;
  const LY = lyricOf(p);
  const { ks, systems } = scoreData(p, page);
  const ink = '#1A1A1A';
  const glyph = (d, x, y, size) => (
    <path d={d} transform={`translate(${x} ${y}) scale(${size / 1000} ${-size / 1000})`} fill={ink} />
  );
  let syl = (page - 1) * 40;

  return (
    <svg viewBox="0 0 420 594" className="jm-scorepage"
      style={blur ? { filter: 'blur(3.5px)', opacity: 0.55 } : undefined} aria-hidden={blur}>
      <rect width="420" height="594" fill="#FFFEFB" />
      {page === 1 && (
        <g>
          <text x="210" y="50" textAnchor="middle" fontSize="19" fontWeight="700" fill={ink}
            fontFamily="'Noto Serif KR', 'Nanum Myeongjo', Georgia, serif">{p.title}</text>
          <text x="210" y="66" textAnchor="middle" fontSize="7.5" fill="#6B6B6B" letterSpacing="0.6"
            fontFamily="'Noto Serif KR', Georgia, serif">{p.book}</text>
          <text x={L} y="98" fontSize="7.5" fill={ink} fontStyle="italic" fontWeight="700"
            fontFamily="Georgia, 'Noto Serif KR', serif">Moderato</text>
          <text x={L + 40} y="98" fontSize="7" fill={ink} fontFamily="Georgia, serif">♩ = 72</text>
          <text x={R} y="88" textAnchor="end" fontSize="7" fill={ink} fontFamily="'Noto Serif KR', Georgia, serif">{p.arr}</text>
          <text x={R} y="98" textAnchor="end" fontSize="6.2" fill="#6B6B6B" fontFamily="'Noto Serif KR', Georgia, serif">{p.voice} · {p.acc}</text>
        </g>
      )}

      {systems.map(({ sy, top, first, mStart, mW, voices: vs }) => {
        const startNo = (page - 1) * 16 + sy * 4 + 1;
        return (
          <g key={sy}>
            {hl && hl.page === page && hl.sy === sy && (
              <rect x={mStart + hl.bi * mW} y={top - 7} width={mW} height={SYS_H + 14} rx="3"
                fill="#C7F04A" opacity="0.42" />
            )}
            {/* 단 묶음 괄호와 시작 세로줄 */}
            <rect x={L - 7} y={top - 2} width="2.4" height={SYS_H + 4} fill={ink} />
            <path d={`M${L - 7} ${top - 2} q5 -1 8 -5`} stroke={ink} strokeWidth="1.1" fill="none" />
            <path d={`M${L - 7} ${top + SYS_H + 2} q5 1 8 5`} stroke={ink} strokeWidth="1.1" fill="none" />
            <line x1={L} y1={top} x2={L} y2={top + SYS_H} stroke={ink} strokeWidth="0.7" />
            {sy > 0 || page > 1 ? (
              <text x={L} y={top - 4} fontSize="5.2" fill="#6B6B6B" fontStyle="italic" fontFamily="Georgia, serif">{startNo}</text>
            ) : null}

            {vs.map(({ v, y0, bottom, notes }) => {
              const posY = (pos) => bottom - pos * (SP / 2);
              return (
                <g key={v.ab}>
                  {[0, 1, 2, 3, 4].map((l) => (
                    <line key={l} x1={L} y1={y0 + l * SP} x2={R} y2={y0 + l * SP} stroke={ink} strokeWidth="0.42" />
                  ))}
                  <text x={L - 12} y={y0 + STAFF * 0.68} textAnchor="end" fontSize={first ? 5.6 : 5.4} fill={ink}
                    fontFamily="'Noto Serif KR', Georgia, serif">{first ? v.n : v.ab + '.'}</text>
                  {/* 음자리표 */}
                  {v.clef === 'f'
                    ? glyph(GLYPH.fclef, L + 3, bottom, STAFF)
                    : glyph(GLYPH.gclef, L + 3, bottom, STAFF)}
                  {v.clef === 'g8' && (
                    <text x={L + 7.6} y={bottom + 9.4} fontSize="4.2" fill={ink} fontFamily="Georgia, serif">8</text>
                  )}
                  {/* 조표 — 낮은음자리표는 두 칸(한 옥타브 아래 자리) 내려 적습니다 */}
                  {ks.pos.map((ps, i) => {
                    const pp = v.clef === 'f' ? ps - 2 : ps;
                    return glyph(ks.acc === '#' ? GLYPH.sharp : GLYPH.flat, L + 20 + i * 6.5, posY(pp) + (ks.acc === '#' ? 0 : 0), STAFF * 0.95);
                  })}
                  {first && glyph(GLYPH.common, L + 22 + ks.pos.length * 6.5, bottom, STAFF)}
                  {/* 음표 */}
                  {notes.map((n, i) => {
                    const ny = posY(n.pos);
                    const hollow = n.d >= 2;
                    const up = n.pos < 4;
                    const sx = up ? n.x + 1.95 : n.x - 1.95;
                    const pair = n.d === 0.5 && notes[i + 1] && notes[i + 1].d === 0.5 && notes[i + 1].bi === n.bi && n.di % 2 === 0;
                    const ledger = [];
                    for (let lp = -2; lp >= n.pos; lp -= 2) ledger.push(lp);
                    for (let lp = 10; lp <= n.pos; lp += 2) ledger.push(lp);
                    return (
                      <g key={i}>
                        {ledger.map((lp) => <line key={lp} x1={n.x - 4} x2={n.x + 4} y1={posY(lp)} y2={posY(lp)} stroke={ink} strokeWidth="0.45" />)}
                        <ellipse cx={n.x} cy={ny} rx={n.d === 4 ? 2.6 : 2.15} ry={1.55}
                          fill={hollow ? '#FFFEFB' : ink} stroke={ink} strokeWidth={hollow ? 0.75 : 0}
                          transform={`rotate(-22 ${n.x} ${ny})`} />
                        {n.d === 1.5 && <circle cx={n.x + 4.2} cy={ny - (n.pos % 2 === 0 ? 0.8 : 0)} r="0.6" fill={ink} />}
                        {n.d < 4 && (
                          <line x1={sx} y1={ny + (up ? -0.4 : 0.4)} x2={sx} y2={ny + (up ? -11 : 11)} stroke={ink} strokeWidth="0.55" />
                        )}
                        {pair && (() => {
                          const m = notes[i + 1]; const my = posY(m.pos);
                          const mx = up ? m.x + 1.95 : m.x - 1.95;
                          return <path d={`M${sx} ${ny + (up ? -11 : 11)} L${mx} ${my + (up ? -11 : 11)} l0 ${up ? 1.5 : -1.5} L${sx} ${ny + (up ? -9.5 : 9.5)} Z`} fill={ink} />;
                        })()}
                        {n.d === 0.5 && !pair && !(notes[i - 1] && notes[i - 1].d === 0.5 && notes[i - 1].bi === n.bi && notes[i - 1].di % 2 === 0) && (
                          <path d={`M${sx} ${ny + (up ? -11 : 11)} q3 ${up ? 3 : -3} 2.5 ${up ? 7 : -7}`} stroke={ink} strokeWidth="0.6" fill="none" />
                        )}
                        {n.lyr && (
                          <text x={n.x} y={bottom + 6.4} textAnchor="middle" fontSize="4.3" fill="#333"
                            fontFamily="'Noto Serif KR', 'Nanum Myeongjo', serif">{LY[(syl++) % LY.length]}</text>
                        )}
                      </g>
                    );
                  })}
                </g>
              );
            })}

            {/* 마디줄 — 단 전체를 꿰뚫습니다 */}
            {[1, 2, 3].map((m) => (
              <line key={m} x1={mStart + m * mW} y1={top} x2={mStart + m * mW} y2={top + SYS_H} stroke={ink} strokeWidth="0.5" />
            ))}
            <line x1={R} y1={top} x2={R} y2={top + SYS_H} stroke={ink} strokeWidth="0.6" />
            {sy === 0 && (
              <text x={mStart + mW * 0.5} y={top - 5} fontSize="6" fontStyle="italic" fontWeight="700" fill={ink} fontFamily="Georgia, serif">mp</text>
            )}
          </g>
        );
      })}

      {/* ── 워터마크 ──
          하단 여백에만 두 줄. 오선·가사를 덮지 않습니다.
          1줄 = 어디서 나온 파일인지(역추적), 2줄 = 누가 어디까지 쓸 수 있는지(억제·범위).
          연락처나 회원 ID는 넣지 않습니다. 파일이 새면 그것까지 함께 새기 때문에,
          내부에서는 주문번호로 조회하면 충분합니다.
          색은 먹 계열 회색입니다 — 성가대는 흑백 레이저로 수십 장을 뽑습니다.
          색이 들어가면 컬러 출력에서 잉크를 쓰고, 흑백에서는 어차피 회색으로 나옵니다. */}
      {/* 12/20 — 워터마크를 상단으로(하단에는 악보마다 원래 저작권 표기가 있음). 기록: 전에는 하단 y 546~568 */}
      {wm && (
        <g>
          {/* 12/20 두 줄 → 한 줄(위 여백이 좁은 악보에서 제목을 덮지 않게). 선도 뺌 */}
          <text x="210" y="14" textAnchor="middle" fontSize="5.6" fill="#6B6B6B"
            fontFamily="Pretendard, sans-serif">
            중앙아트 J&amp;A MUSIC · 주문 {wm.no}{wm.seq ? ` · ${wm.seq}회차` : ''} · {wm.buyer}님 {wm.qty}부 인쇄 허용 · 재배포 및 초과 인쇄 금지
          </text>
        </g>
      )}
      {/* 악보 원본에 늘 있는 저작권 표기(1면 하단) — 시안 예시 */}
      {page === 1 && (
        <text x={L} y="572" fontSize="5.4" fill="#8A8A8A" fontFamily="Georgia, 'Noto Serif KR', serif">
          © {p.year || 2026} Joongang Art J&amp;A Music. All rights reserved. 이 악보의 무단 복제 · 배포를 금합니다.
        </text>
      )}
      <text x="210" y="586" textAnchor="middle" fontSize="6.5" fill="#9A9A9A"
        fontFamily="Georgia, serif">— {page} —</text>
    </svg>
  );
}

/* ── 미리듣기 ──
   실제 쇼핑몰처럼 악보를 보면서 곡을 들어봅니다.
   녹음 음원(p.audio, mp3)이 있으면 그것을 재생하고, 시안처럼 없으면 화면의 악보를 그대로 소리로 바꿔 들려줍니다.
   합성음일 때는 지금 나오는 마디를 악보 위에 표시합니다. 공개된 면까지만 들립니다. */
const BPM = 72;
const VOICE_VOL = [0.13, 0.085, 0.085, 0.105];
const fmtT = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
/* ── 미리듣기 재생 ──
   합성한 곡을 먼저 짧은 WAV 파일로 만들고(OfflineAudioContext), 브라우저 기본 오디오(<audio>)로 재생합니다.
   - <audio>는 크롬 · 사파리 · 엣지 · 아이폰(무음 스위치를 켜도)에서 가장 확실하게 소리가 납니다.
     실제 서비스의 녹음 mp3와 같은 길로 재생되므로, 시안에서 들리면 실제로도 들립니다.
   - 브라우저는 '누른 순간'에 시작한 재생만 허용합니다. 듣기 버튼을 누르는 순간 같은 <audio>를
     무음으로 한 번 틀어 열어 두고(unlock), 곡 파일이 준비되면 그 플레이어로 바로 이어 재생합니다. */
const SILENT_WAV = 'data:audio/wav;base64,UklGRvQHAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YdAHAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA==';
let PLAYER = null;
function player() {
  if (!PLAYER) { PLAYER = new Audio(); PLAYER.preload = 'auto'; PLAYER.setAttribute('playsinline', ''); PLAYER.volume = 0.55; }
  return PLAYER;
}
function unlockAudio(e) {
  const listenTap = !e || !e.target || !e.target.closest || !!e.target.closest('[data-listen]');
  if (!listenTap) return;
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (x) {}
  const a = player();
  if (a._unlocked || !a.paused) return;
  a._silent = true; a.src = SILENT_WAV; a._src = null;
  a.play().then(() => { a._unlocked = true; if (a._silent) a.pause(); }).catch(() => {});
}
if (typeof window !== 'undefined' && !window.__jmAudioUnlock) {
  window.__jmAudioUnlock = true;
  ['pointerdown', 'touchend', 'click', 'keydown'].forEach((ev) =>
    window.addEventListener(ev, unlockAudio, { capture: true, passive: true }));
}

/* 곡마다 한 번만 만들어 둡니다 */
const WAV_CACHE = new Map();
function wavEncode(buf) {
  const d = buf.getChannelData(0); const n = d.length; const sr = buf.sampleRate;
  let peak = 0; for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(d[i]));
  const k = peak > 0 ? 0.38 / peak : 1;                      /* 곡마다 소리 크기를 맞춥니다. 시안 합성음이라 작게 — 시연 중 크게 울리지 않도록 */
  const ab = new ArrayBuffer(44 + n * 2); const v = new DataView(ab);
  const str = (o, t) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); str(8, 'WAVE'); str(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  str(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, d[i] * k)) * 32767, true);
  return new Blob([ab], { type: 'audio/wav' });
}
function songWav(p, plan, spb) {
  if (WAV_CACHE.has(p.id)) return WAV_CACHE.get(p.id);
  const job = new Promise((resolve, reject) => {
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!OAC) { reject(new Error('no offline audio')); return; }
    const sr = 16000; const len = Math.ceil(sr * (plan.total * spb + 0.8));
    const ctx = new OAC(1, len, sr);
    const comp = ctx.createDynamicsCompressor(); comp.connect(ctx.destination);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1500; lp.connect(comp);
    plan.events.forEach((e) => {
      const st = e.t * spb + 0.02; const ln = e.d * spb; const vol = VOICE_VOL[e.vi];
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, st);
      g.gain.linearRampToValueAtTime(vol, st + 0.14);          /* 천천히 붙여 ‘삑’ 소리를 없앱니다 */
      g.gain.setValueAtTime(vol * 0.8, st + ln * 0.62);
      g.gain.exponentialRampToValueAtTime(0.0001, st + ln * 1.04);
      const o1 = ctx.createOscillator(); o1.type = 'sine'; o1.frequency.value = e.hz;
      const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = e.hz * 2;
      const g2 = ctx.createGain(); g2.gain.value = 0.11;        /* 배음을 줄여 오르간처럼 */
      o1.connect(g); o2.connect(g2); g2.connect(g); g.connect(lp);
      o1.start(st); o2.start(st); o1.stop(st + ln + 0.08); o2.stop(st + ln + 0.08);
    });
    ctx.oncomplete = (ev) => resolve(ev.renderedBuffer);
    const r = ctx.startRendering();                          /* 옛 사파리는 promise를 돌려주지 않습니다 */
    if (r && r.then) r.then(resolve, reject);
  }).then((buf) => URL.createObjectURL(wavEncode(buf)));
  WAV_CACHE.set(p.id, job);
  job.catch(() => WAV_CACHE.delete(p.id));
  return job;
}

/* 악보 그림과 같은 음표로 재생 계획을 만듭니다 — 마디 강조와 소리가 같은 데이터를 씁니다 */
const PLAN_CACHE = new Map();
function listenPlan(p) {
  if (PLAN_CACHE.has(p.id)) return PLAN_CACHE.get(p.id);
  const events = []; const marks = []; let off = 0;
  openPagesOf(p).forEach((pg) => {
    const d = scoreData(p, pg);
    d.systems.forEach((sys) => {
      sys.voices.forEach((vv, vi) => vv.notes.forEach((n) => {
        events.push({ t: off + n.beat, d: n.d, hz: noteHz(vv.v, n.pos, d.ks), vi });
      }));
      for (let bi = 0; bi < 4; bi++) marks.push({ page: pg, sy: sys.sy, bi });
      off += 16;
    });
  });
  const plan = { events, marks, total: off };
  PLAN_CACHE.set(p.id, plan);
  return plan;
}
/* 상세 화면이 열리면 뒤에서 미리 만들어 둡니다 — 들어보기를 누르면 바로 나오게 */
function prewarmListen(p) {
  if (!p || p.audio) return () => {};
  const t = setTimeout(() => { songWav(p, listenPlan(p), 60 / BPM).catch(() => {}); }, 350);
  return () => clearTimeout(t);
}

function useListen(p) {
  const [on, setOn] = useState(false);
  const [beat, setBeat] = useState(0);
  const [dur, setDur] = useState(0);
  const [blocked, setBlocked] = useState(false);
  const raf = useRef(0);
  const live = useRef(false);
  const spb = 60 / BPM;
  const plan = useMemo(() => listenPlan(p), [p.id]);
  /* 창이 열리면 미리 만들어 둡니다 — 누르는 순간 바로 나오게 */
  useEffect(() => { if (!p.audio) songWav(p, plan, spb).catch(() => {}); }, [p.id]);

  const toBeat = (sec) => (p.audio ? sec : sec / spb);
  const stop = () => {
    live.current = false; cancelAnimationFrame(raf.current);
    const a = PLAYER; if (a && !a._silent) a.pause();
  };
  const tick = () => {
    const a = player();
    if (!live.current) return;
    setBeat(toBeat(a.currentTime));
    if (a.duration && isFinite(a.duration)) setDur(a.duration);
    if (a.ended) { live.current = false; setOn(false); setBeat(0); return; }
    raf.current = requestAnimationFrame(tick);
  };

  const play = (from = 0) => {
    stop();
    setBlocked(false); setOn(true); live.current = true;
    if (!p.audio) setDur(plan.total * spb);
    const startSec = p.audio ? from : from * spb;
    const begin = (src) => {
      if (!live.current) return;
      const a = player();
      a._silent = false;
      if (a._src !== src) { a.src = src; a._src = src; }
      const go = () => {
        try { a.currentTime = startSec; } catch (e) {}
        a.play().then(() => { raf.current = requestAnimationFrame(tick); })
          .catch(() => { live.current = false; setOn(false); setBlocked(true); });
      };
      if (a.readyState >= 1) go(); else { a.addEventListener('loadedmetadata', go, { once: true }); a.load(); }
    };
    if (p.audio) begin(p.audio);
    else songWav(p, plan, spb).then(begin).catch(() => { live.current = false; setOn(false); setBlocked(true); });
  };

  useEffect(() => () => stop(), []);
  const toggle = () => {
    if (on) { stop(); setOn(false); }
    else play(p.audio ? beat : (beat >= plan.total ? 0 : beat));
  };
  const seek = (ratio) => {
    const target = p.audio ? ratio * (dur || 0) : Math.floor(ratio * plan.total);
    setBeat(target);
    if (on && PLAYER && !PLAYER._silent) { try { PLAYER.currentTime = p.audio ? target : target * spb; } catch (e) {} }
  };
  const cur = p.audio ? beat : beat * spb;
  const total = p.audio ? dur : plan.total * spb;
  const hl = !p.audio && (on || beat > 0) ? plan.marks[Math.min(plan.marks.length - 1, Math.floor(beat / 4))] : null;
  return { on, toggle, play, seek, cur, total, hl, blocked, real: !!p.audio };
}

function ListenBar({ L, title }) {
  const pct = L.total ? Math.min(100, (L.cur / L.total) * 100) : 0;
  return (
    <div className="jm-pv-play">
      {!L.real && (
        <em className="jm-pv-synth">
          <Volume2 size={12} />
          <span>시안이라 <b>악보를 읽어 만든 기계음</b>이 납니다 — 실제 서비스에서는 녹음 음원이 나갑니다.
            소리는 작게 맞춰 두었습니다.</span>
        </em>
      )}
      <button className="jm-pv-pb" data-listen onClick={L.toggle} aria-label={L.on ? '일시정지' : `${title} 들어보기`}>
        {L.on ? <Pause size={18} /> : <Play size={18} />}
      </button>
      <div className="jm-pv-pi">
        <div className="jm-pv-pt">
          <b>{L.on ? '듣는 중' : '들어보기'}</b>
          <span>{fmtT(L.cur)} / {fmtT(L.total)}</span>
        </div>
        <div className="jm-pv-track" role="slider" aria-label="재생 위치" tabIndex={0}
          aria-valuemin={0} aria-valuemax={Math.round(L.total)} aria-valuenow={Math.round(L.cur)}
          onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); L.seek((e.clientX - r.left) / r.width); }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight') L.seek(Math.min(1, (L.cur + 5) / (L.total || 1)));
            if (e.key === 'ArrowLeft') L.seek(Math.max(0, (L.cur - 5) / (L.total || 1)));
          }}>
          <i style={{ width: pct + '%' }} />
        </div>
      </div>
      {L.blocked && (
        <em className="jm-pv-pnote" data-warn="1">
          소리를 시작하지 못했습니다. ▶를 한 번 더 눌러 주세요. 그래도 조용하면 이 탭이 음소거되어 있지 않은지,
          주소창 왼쪽 사이트 설정의 ‘소리’가 허용인지 확인해 주세요.
        </em>
      )}
      {L.real && <em className="jm-pv-pnote">녹음 음원 · 다운로드할 수 없습니다</em>}
    </div>
  );
}

/* ── 구매 전 미리보기 ── */
function PreviewModal({ p, onClose, onBuy }) {
  const [pg, setPg] = useState(1);
  const L = useListen(p);
  /* ‘들어보기’로 열었으면 바로 재생합니다 */
  useEffect(() => { if (p._play) L.play(0); }, []);
  /* 재생 중에는 지금 나오는 면을 보여줍니다 */
  useEffect(() => { if (L.on && L.hl && L.hl.page !== pg) setPg(L.hl.page); }, [L.on, L.hl && L.hl.page]);
  useEffect(() => {
    const esc = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);

  return (
    <div className="jm-veil" onClick={onClose}>
      <div className="jm-pv" onClick={(e) => e.stopPropagation()}>
        <div className="jm-pv-h">
          <div>
            <b>{p.title}</b>
            <span>{bookName(p)} · {p.voice} · {p.arr}</span>
          </div>
          <button onClick={onClose} aria-label="닫기"><X size={18} /></button>
        </div>

        <ListenBar L={L} title={p.title} />

        <div className="jm-pv-body">
          <div className="jm-pv-stage">
            <ScorePage p={p} page={pg} blur={!openPagesOf(p).includes(pg)} hl={L.hl} />
            {!openPagesOf(p).includes(pg) && (
              <div className="jm-pv-lock">
                <Lock size={20} />
                <b>{pg}면은 구매 후 보실 수 있습니다</b>
                <span>{openLabel(p)}을 먼저 확인해 보세요. 편곡 스타일과 음역을 가늠하실 수 있습니다.</span>
              </div>
            )}
          </div>

          <div className="jm-pv-side">
            <div className="jm-pv-pages">
              {Array.from({ length: p.pages }).map((_, i) => (
                <button key={i} data-on={pg === i + 1 ? '1' : '0'}
                  data-lock={openPagesOf(p).includes(i + 1) ? '0' : '1'}
                  onClick={() => setPg(i + 1)} aria-label={`${i + 1}면`}>
                  {i + 1}
                </button>
              ))}
            </div>
            <dl className="jm-pv-spec">
              <div><dt>난이도</dt><dd>{LEVELS[p.level]}</dd></div>
              <div><dt>조성</dt><dd>{p.key}</dd></div>
              <div><dt>연주시간</dt><dd>약 {p.dur}</dd></div>
              <div><dt>분량</dt><dd>{p.pages}면</dd></div>
            </dl>
            <p className="jm-pv-tip"><b>지휘자 메모</b>{p.tip}</p>
            {/* 단가(1,000원)를 그냥 '구매하기' 앞에 붙이면 결제금액으로 읽힙니다.
                여기서는 부수를 아직 고르지 않았으므로 '부수 고르기'로 보냅니다 (2026.11). */}
            <button className="jm-bt jm-bt-main" onClick={() => { onClose(); onBuy(p); }}>
              1부 {won(p.price)} · 부수 고르러 가기
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ── 관심 악보 ──
   지휘자는 후보곡을 모아 두었다가 반주자 · 임원과 의논한 뒤 삽니다. 하트는 그 ‘후보 목록’입니다.
   로그인한 회원만 담을 수 있고(서버에 저장 — 기기가 바뀌어도 유지), 담을 때 가격을 함께 기록합니다. */
const WISH_MAX = 200;
const WishCtx = createContext({ has: () => false, toggle: () => {} });

/* ── 공유 ──
   교회에서는 지휘자 · 반주자 · 담당 목회자가 “이 곡 어떠세요?” 하고 링크를 주고받습니다.
   그 링크가 카카오톡에서 곡명 · 편곡자 · 편성과 함께 보여야 눌러 봅니다 (2026.11).
   공유되는 것은 <b>곡 소개와 공개된 미리보기 면까지</b>입니다.
   산 악보 파일(발급 주소)은 10분 만에 닫히는 별개의 주소라 섞이지 않습니다(정책 DL-03). */
function ShareButton({ p }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const here = typeof window !== 'undefined'
    ? `${window.location.origin}${window.location.pathname}#/score/${p.code}` : shareUrlOf(p);
  const desc = `${bookName(p)} · ${p.arr} · ${p.voice} · ${LEVELS[p.level]}`;
  const copy = async () => {
    let ok = false;
    try { await navigator.clipboard.writeText(here); ok = true; } catch (e) {
      try { const t = document.createElement('textarea'); t.value = here; document.body.appendChild(t);
        t.select(); ok = document.execCommand('copy'); t.remove(); } catch (e2) { ok = false; }
    }
    setCopied(ok);
    setTimeout(() => setCopied(false), 2200);
  };
  const native = async () => {
    try { await navigator.share({ title: `${p.title} — 중앙아트 디지털 악보`, text: desc, url: here }); }
    catch (e) { /* 닫았거나 지원하지 않음 */ }
  };
  /* Esc · 바깥 누르기 · 화면 이동이면 닫습니다 (12/19 아이패드 점검 — 로그인 화면으로 넘어가도 떠 있었음) */
  const box = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const esc = (e) => e.key === 'Escape' && setOpen(false);
    const out = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    const nav = () => setOpen(false);
    window.addEventListener('keydown', esc); document.addEventListener('pointerdown', out); window.addEventListener('hashchange', nav);
    return () => { window.removeEventListener('keydown', esc); document.removeEventListener('pointerdown', out); window.removeEventListener('hashchange', nav); };
  }, [open]);
  return (
    <div className="jm-share" ref={box}>
      <button className="jm-share-b" onClick={() => setOpen(!open)} aria-expanded={open} aria-label="이 곡 공유하기">
        <Share2 size={15} /> 공유
      </button>
      {open && (
        <div className="jm-share-pop" role="dialog" aria-label="공유">
          <div className="jm-share-h">
            <b>이 곡 링크 보내기</b>
            <button onClick={() => setOpen(false)} aria-label="닫기"><X size={15} /></button>
          </div>
          {/* 카카오톡에서 이렇게 보입니다 — 실제 서비스는 이 값을 페이지 머리(공유 미리보기 태그)에 넣습니다 */}
          <div className="jm-og">
            <div className="jm-og-img"><ScorePage p={p} page={1} /><i>미리보기</i></div>
            <div className="jm-og-tx">
              <b>{p.title}</b>
              <span>{desc}</span>
              <em>sheet.joongangart.co.kr</em>
            </div>
          </div>
          <p className="jm-share-cap">카카오톡 · 문자로 보내면 위처럼 보입니다.</p>
          <div className="jm-share-a">
            <button className="jm-bt jm-bt-main" onClick={copy}>
              {copied ? <><Check size={14} /> 복사했습니다</> : <><Link2 size={14} /> 링크 복사</>}
            </button>
            {typeof navigator !== 'undefined' && navigator.share && (
              <button className="jm-bt" onClick={native}><Share2 size={14} /> 다른 앱으로</button>
            )}
          </div>
          <p className="jm-share-n">
            받는 분은 <b>곡 소개와 미리보기 면</b>까지만 보십니다. 산 악보 파일은 공유되지 않습니다.
          </p>
        </div>
      )}
    </div>
  );
}

function WishButton({ p, className = 'jm-wish', size = 16 }) {
  const w = useContext(WishCtx);
  const on = w.has(p.id);
  return (
    <button className={className} data-on={on ? '1' : '0'} aria-pressed={on}
      aria-label={on ? `${p.title} 관심 악보에서 빼기` : `${p.title} 관심 악보에 담기`}
      title={on ? '관심 악보에서 빼기' : '관심 악보에 담기'}
      onClick={(e) => { e.stopPropagation(); w.toggle(p); }}>
      <Heart size={size} fill={on ? 'currentColor' : 'none'} />
    </button>
  );
}

function WishPage({ wish, go, onPreview, onAdd, onRemove, owned, user, onLogin }) {
  const [sel, setSel] = useState([]);
  const [qty, setQty] = useState(20);
  const [done, setDone] = useState('');
  const rows = wish.map((w) => ({ w, p: PRODUCTS.find((x) => x.id === w.id) })).filter((r) => r.p);
  const buyable = (r) => !r.p.soldOut;
  const allOn = rows.length > 0 && rows.filter(buyable).every((r) => sel.includes(r.p.id));
  const toggle = (id) => setSel((s0) => (s0.includes(id) ? s0.filter((x) => x !== id) : [...s0, id]));
  const putCart = (list) => {
    list.forEach((r) => onAdd(r.p, qty));
    setDone(`${list.length}곡을 ${qty}부씩 장바구니에 담았습니다.`); setSel([]);
  };
  if (!user) {
    return (
      <div className="jm-w jm-page">
        <div className="jm-ttl"><h2>관심 악보</h2></div>
        <div className="jm-empty">
          <b>로그인하시면 관심 악보를 보실 수 있습니다</b>
          <span>하트를 눌러 모아 둔 후보곡은 계정에 저장됩니다.</span>
          <button className="jm-bt jm-bt-main" onClick={onLogin}>로그인하기</button>
        </div>
      </div>
    );
  }
  return (
    <div className="jm-w jm-page jm-wishp">
      <div className="jm-crumb"><button onClick={() => go('home')}>홈</button> <span>·</span> 관심 악보</div>
      <div className="jm-ttl">
        <h2>관심 악보</h2>
        <p>하트로 모아 둔 후보곡입니다. 들어보고 비교한 뒤 필요한 곡만 장바구니에 담으세요.</p>
      </div>
      {rows.length === 0 ? (
        <div className="jm-blank">
          아직 담은 곡이 없습니다.<br />곡 상세나 목록에서 하트를 누르면 이곳에 모입니다.<br />
          <button onClick={() => go('list', '찬양곡')}>악보 둘러보기</button>
        </div>
      ) : (
        <>
          {done && (
            <div className="jm-wish-done" role="status"><Check size={14} /> {done}
              <button onClick={() => go('cart')}>장바구니 보기</button></div>
          )}
          <div className="jm-wish-bar">
            <button className="c2-keep" data-on={allOn ? '1' : '0'}
              onClick={() => setSel(allOn ? [] : rows.filter(buyable).map((r) => r.p.id))}>
              <span className="c2-kb">{allOn && <Check size={9} />}</span> 전체 선택
            </button>
            <span className="jm-wish-n">{rows.length}곡 · 최대 {WISH_MAX}곡</span>
            <div className="jm-wish-q">
              <span>부수</span>
              <button onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label="부수 줄이기"><Minus size={13} /></button>
              <b>{qty}</b>
              <button onClick={() => setQty((q) => Math.min(999, q + 1))} aria-label="부수 늘리기"><Plus size={13} /></button>
            </div>
            <button className="jm-bt jm-bt-main jm-bt-sm" disabled={!sel.length}
              onClick={() => putCart(rows.filter((r) => sel.includes(r.p.id)))}>
              선택 {sel.length}곡 장바구니에 담기
            </button>
          </div>
          {/* 예배 순서는 시간이 생명입니다 — 고른 곡을 다 부르면 몇 분인지,
              이 부수로 사면 얼마인지를 담기 전에 보여 줍니다 (2026.11) */}
          {sel.length > 0 && (() => {
            const picked = rows.filter((r) => sel.includes(r.p.id)).map((r) => r.p);
            const sec = picked.reduce((a, p) => a + durSec(p.dur), 0);
            const noDur = picked.filter((p) => !durSec(p.dur)).length;
            const amt = picked.reduce((a, p) => a + p.price * Math.max(qty, minQty(p)), 0);
            return (
              <div className="jm-wish-sum" role="status">
                <span><em>고른 곡</em><b>{picked.length}곡</b></span>
                <span><em>다 부르면</em><b>약 {durFmt(sec)}</b>
                  {noDur > 0 && <small>연주시간 없는 {noDur}곡 빼고</small>}</span>
                <span><em>{qty}부씩 사면</em><b>{won(amt)}</b>
                  {picked.some((p) => minQty(p) > qty) && <small>최소 부수가 있는 곡은 그 부수로</small>}</span>
              </div>
            );
          })()}
          <ul className="jm-wish-list">
            {rows.map(({ w, p }) => {
              const changed = w.price !== p.price;
              const mine = owned.includes(p.id);
              return (
                <li key={p.id} data-off={p.soldOut ? '1' : '0'}>
                  <button className="c2-keep jm-wish-ck" data-on={sel.includes(p.id) ? '1' : '0'} disabled={p.soldOut}
                    onClick={() => toggle(p.id)} aria-label={`${p.title} 선택`}>
                    <span className="c2-kb">{sel.includes(p.id) && <Check size={9} />}</span>
                  </button>
                  <button className="jm-wish-cv" onClick={() => go('detail', p.id)} aria-label={`${p.title} 상세보기`}>
                    <SongThumb p={p} w={46} mini />
                  </button>
                  <div className="jm-wish-tx">
                    <button className="jm-booktitle" onClick={() => go('detail', p.id)}>{p.title}</button>
                    <span>{bookName(p)} · {p.arr}</span>
                    <span>{p.voice} · {p.acc} · {LEVELS[p.level]}</span>
                    <span className="jm-wish-st">
                      {p.soldOut && <em data-k="off">판매 중지</em>}
                      {mine && <em data-k="own">구매함</em>}
                      {changed && <em data-k="pr">담을 때 {won(w.price)}</em>}
                    </span>
                  </div>
                  <b className="jm-wish-pr">{won(p.price)}<small>1부</small></b>
                  <div className="jm-wish-a">
                    <button className="jm-bt jm-bt-sm" onClick={() => onPreview(p)}>미리보기</button>
                    <button className="jm-bt jm-bt-sm" data-listen onClick={() => onPreview({ ...p, _play: true })}><Play size={12} /> 듣기</button>
                    {mine
                      ? <button className="jm-bt jm-bt-sm" onClick={() => go('library')}>악보함</button>
                      : <button className="jm-bt jm-bt-sm jm-bt-main" disabled={p.soldOut} onClick={() => putCart([{ p }])}>{qty}부 담기</button>}
                    <button className="jm-wish-x" onClick={() => onRemove(p.id)} aria-label={`${p.title} 관심 악보에서 빼기`}><X size={15} /></button>
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="jm-hint" style={{ marginTop: 16 }}>
            판매가 중지된 곡은 목록에 남지만 담을 수 없습니다. 가격이 바뀐 곡은 담을 때 가격을 함께 보여드립니다.
          </p>
        </>
      )}
    </div>
  );
}

/* line — 홈 전용. 회색 알약(SATB · 반주 · 보통) 대신 한 줄로 읽히게(12/23). 목록 · 곡집 화면은 비교가 목적이라 알약 그대로 */
function ProductCard({ p, onOpen, onPreview, line = false }) {
  return (
    <div className="jm-card">
      {/* 미리보기는 상세보기 버튼 안에 중첩하지 않습니다.
          버튼 안의 버튼은 키보드로 닿을 수 없습니다. */}
      <div className="jm-thumb-wrap">
        <button className={'jm-thumb' + (THUMB_MODE === 'book' ? ' is-book' : '')} onClick={() => onOpen(p.id)} aria-label={`${p.title} 상세보기`}>
          <SongThumb p={p} w={THUMB_MODE === 'crop' ? 160 : THUMB_MODE === 'book' ? 196 : 156} />
        </button>
        {THUMB_MODE === 'stack' && <span className="jm-thumb-meta">PDF · {p.pages}면</span>}
        {/* 지휘자는 열 곡을 후보로 놓고 비교합니다. 곡마다 상세로 들어갔다 나오면
            그 비교가 끊깁니다. 홈과 관심 악보에는 듣기가 있었는데 목록에만 없었습니다 (2026.11). */}
        <span className="jm-thumb-ov">
          <button className="jm-pv-bt" onClick={() => onPreview(p)}>
            <Search size={13} /> 악보
          </button>
          <button className="jm-pv-bt" data-listen onClick={() => onPreview({ ...p, _play: true })}>
            <Play size={13} /> 듣기
          </button>
        </span>
        <WishButton p={p} />
      </div>
      <button className="jm-card-tx" onClick={() => onOpen(p.id)}>
        <span className="jm-nm">{p.title}</span>
        {line && <span className="jm-line">{lineKo(p)}</span>}
        <span className="jm-sub"><code className="jm-cd">{p.code}</code>{bookName(p)}</span>
        {!line && (
          <span className="jm-tags">
            <i>{p.voice}</i><i>{p.acc}</i><i>{LEVELS[p.level]}</i>
          </span>
        )}
        <span className="jm-pr">{won(p.price)}</span>
      </button>
    </div>
  );
}

/* 상세 화면의 절기 표시 — 부활절 곡 가운데 고난주간(사순절 · 종려주일 · 성금요일) 곡은 버건디, 부활 곡은 하늘색 */
function seasonUse(p) {
  if (p.season !== '부활절') return p.season === '일반예배' ? null : { k: p.season, t: p.season };
  if (/부활/.test(p.desc)) return { k: 'easter', t: '부활절' };
  if (/고난|성금요일|성목요일|사순절|종려/.test(p.desc)) return { k: 'lent', t: '고난주간' };
  return { k: 'easter', t: '부활절' };
}
const Badges = ({ list }) => !list.length ? null : (
  <span className="jm-bd">{list.map((b) => <i key={b} data-k={b}>{b}</i>)}</span>
);

/* C안 곡 한 줄 — 상세(같은 곡집 · 편곡자) · 컬렉션 수록곡이 같이 씀 (12/20) */
function JcTrack({ x, i, on = false, onOpen, onPreview }) {
  return (
    <li data-on={on ? '1' : '0'}>
      <span className="jc-tr-no">{i + 1}</span>
      <button className="jc-tr-main" onClick={() => (on ? window.scrollTo?.({ top: 0, behavior: 'smooth' }) : onOpen && onOpen(x.id))}>
        <JcArt p={x} size="s" /><span><b>{x.title}</b><em><code className="jm-cd">{x.code}</code>{x.arr} · {LEVELS[x.level]}</em></span>
      </button>
      <span className="jc-tr-v">{x.voice}</span>
      <span className="jc-tr-p">{won(x.price)}</span>
      <button className="jc-tr-play" data-listen onClick={() => onPreview({ ...x, _play: true })} aria-label={`${x.title} 미리듣기`}><Play size={13} fill="currentColor" /></button>
    </li>
  );
}

/* ── C안 컬렉션 (12/20 6차) ── 홈 배너와 같은 둥근 곡 색 배너(왼쪽 글 · 오른쪽 수록곡 재생 목록) + 고른 이유 카드 + 수록곡 줄 목록 + 다른 컬렉션 그림 카드.
   상세에서 띠를 뺐으므로, 위 배너는 「모아 보는 화면」(분류 · 컬렉션)에만 남습니다 */
function JcCollection({ c, items, total, sDays, go, onOpen, onPreview }) {
  return (
    <div className="jc jc-coll">
      <main className="jc-main">
        <nav className="jc-dt2-crumb" aria-label="위치" style={{ marginBottom: -28 }}>
          <button onClick={() => go('home')}>홈</button><ChevronRight size={13} /><span>컬렉션</span><ChevronRight size={13} /><span>{c.ko}</span>
        </nav>
        <section className="jc-hero jc-coll-hero">
          {items[0] && <JcArt p={items[0]} size="xl" clef="treble" />}
          <div className="jc-hero-tx">
            <p className="jc-eyebrow">COLLECTION{c.en ? ` · ${c.en}` : ''}</p>
            <h1 className="jc-coll-h">{c.ko}</h1>
            <p className="jc-hero-lead">{c.lead}</p>
            <dl className="jc-coll-st">
              <div><dt>수록곡</dt><dd>{items.length}곡</dd></div>
              <div><dt>모두 담으면</dt><dd>{won(total)}</dd></div>
              {sDays !== null && sDays >= 0 ? <div><dt>{c.season}까지</dt><dd>D-{sDays}</dd></div> : <div><dt>{collTag(c)[0]}</dt><dd>{collTag(c)[1]}</dd></div>}
            </dl>
            {items[0] && (
              <div className="jc-hero-acts">
                <button className="jc-bt is-lime" data-listen onClick={() => onPreview({ ...items[0], _play: true })}><Play size={16} fill="currentColor" />첫 곡부터 듣기</button>
              </div>
            )}
          </div>
          {/* 수록곡 목록은 바로 아래 「담긴 N곡」 카드에 있어 배너 안에는 두지 않습니다(홈 배너와 다른 점) */}
        </section>

        <div className="jc-coll-body" style={c.body ? undefined : { gridTemplateColumns: 'minmax(0,1fr)' }}>
          {c.body && (<section className="jc-card">
            <header className="jc-sec-h"><div><p className="jc-sec-k">ABOUT</p><h2>이렇게 골랐습니다</h2></div></header>
            <p className="jc-dt-p jc-coll-why">{c.body}</p>
          </section>)}
          <section className="jc-card">
            <header className="jc-sec-h"><div><p className="jc-sec-k">TRACKS</p><h2>담긴 {items.length}곡</h2></div>
              <span className="jc-coll-sum">낱곡으로 필요한 것만 고르셔도 됩니다</span></header>
            <ol className="jc-tracks jc-dt-tracks">{items.map((x, i) => <JcTrack key={x.id} x={x} i={i} onOpen={onOpen} onPreview={onPreview} />)}</ol>
          </section>
        </div>

        <section className="jc-sec">
          <header className="jc-sec-h"><div><p className="jc-sec-k">MORE</p><h2>다른 컬렉션</h2></div></header>
          <div className="jc-coll-more">
            {COLLECTIONS.filter((x) => x.id !== c.id).map((x) => {
              const first = songsOf(x.ids)[0];
              return (
                <button key={x.id} className="jc-coll-card" onClick={() => go('collection', x.id)}>
                  {first && <JcArt p={first} label={x.ko} sub={`${x.ids.length}곡 · ${x.season}`} />}
                  <span>{x.en}</span>
                </button>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}

/* ── C안 목록 조각 (12/20) ── 곡 그림 카드 · 분류 띠 */
function JcCard({ p, onOpen, onPreview }) {
  return (
    <article className="jc-card2">
      <button className="jc-card2-art" onClick={() => onOpen(p.id)} aria-label={`${p.title} 자세히`}>
        <JcArt p={p} label={p.title} sub={p.arr} />
        {/* 12/21 — 그림 오른쪽 위 「PDF 악보 · N면」: 곡 색 그림만 보면 음원 사이트로 오해할 수 있음(외부 UX 검토) */}
        <span className="jc-card2-pdf">PDF 악보 · {p.pages}면</span>
      </button>
      <span className="jc-card2-ov">
        <button data-listen onClick={() => onPreview({ ...p, _play: true })} aria-label={`${p.title} 듣기`}><Play size={15} fill="currentColor" /></button>
        <button onClick={() => onPreview(p)} aria-label={`${p.title} 악보 미리보기`}><Search size={15} /></button>
      </span>
      <WishButton p={p} className="jc-card2-wish" size={16} />
      <button className="jc-card2-tx" onClick={() => onOpen(p.id)}>
        <span>{[p.voice, p.acc, LEVELS[p.level]].filter(Boolean).join(' · ')}</span>
        <b>{won(p.price)}</b>
      </button>
      <span className="jc-card2-bk"><code className="jm-cd">{p.code}</code>{bookName(p)}</span>
    </article>
  );
}
function JcCatHero({ cat, count, go }) {
  const m = CAT_META[cat] || { en: 'DIGITAL SHEET', sub: '' };
  const pool = PRODUCTS.filter((x) => x.cat === cat || x.season === cat);
  const lead = pool[0] || PRODUCTS[0];
  const [a, b, c] = jcTone(lead);
  return (
    <section className="jc-cat" style={{ '--a': a, '--b': b, '--c': c }}>
      <JcArt p={lead} size="xl" clef={m.scene === 'orch' || m.scene === 'keys' ? 'bass' : 'treble'} />
      <div className="jc-cat-in">
        <nav className="jc-dt-crumb" aria-label="위치"><button onClick={() => go('home')}>홈</button><ChevronRight size={13} /><span>{cat}</span></nav>
        <p className="jc-dt-k">{m.en}</p>
        <h1>{cat}</h1>
        <p className="jc-cat-sub">{m.sub}</p>
        <p className="jc-cat-n">악보 <b>{count}</b>곡</p>
      </div>
    </section>
  );
}

function List({ cat, season, preset, onOpen, onPreview, go, skin = 'a' }) {
  /* 홈 「많이 부른 곡 — 모두 보기」(preset 'best')로 오면 인기순으로 엽니다 (12/22) */
  const [sort, setSort] = useState(() => (preset === 'best' ? '인기' : '신상품'));
  useEffect(() => { if (preset === 'best') setSort('인기'); }, [preset]);
  const [open, setOpen] = useState(false);
  const [view, setView] = useState('grid');   /* C안 — grid 그림 카드 · rows 목록 */
  /* 조건 칩(무반주·SAB·쉬움)으로 들어오면 그 조건이 이미 걸린 채로 엽니다.
     걸린 조건은 아래 칩으로 보여서 바로 풀 수 있습니다. */
  const [f, setF] = useState(() => {
    const e = { season: [], voice: [], acc: [], level: [] };
    if (Array.isArray(preset) && preset[0] === 'fit') { const [ss, vv] = String(preset[1]).split('|'); if (ss) e.season = [ss]; if (vv) e.voice = [vv]; }   /* 홈 A+ 맞춤 찾기 */
    else if (Array.isArray(preset)) e[preset[0]] = [preset[1]];
    return e;
  });
  /* '조건 더 보기'로 들어오면 조건 판을 펴 둡니다 — 고르러 온 분이기 때문입니다 */
  useEffect(() => { if (preset === 'all') setOpen(true); }, [preset]);

  const toggle = (k, v) => setF((prev) => ({
    ...prev,
    [k]: prev[k].includes(v) ? prev[k].filter((x) => x !== v) : [...prev[k], v],
  }));
  const reset = () => setF({ season: [], voice: [], acc: [], level: [] });
  const chips = Object.entries(f).flatMap(([k, vs]) => vs.map((v) => [k, v]));
  const active = chips.length;

  /* 절기로 들어오면 카테고리를 묻지 않고 그 절기 곡을 전부 보여줍니다 */
  const catAll = season ? PRODUCTS.filter((p) => p.season === season)
    : preset ? PRODUCTS
    : PRODUCTS.filter((p) => p.cat === cat);
  /* SNB — 이 분류의 하위 탭(관리자 > 메뉴 구성). 곡이 0곡인 탭은 고객에게 보이지 않습니다 */
  const gItem = !season && !preset ? NAV.gnb.find((g) => g.to.type === 'category' && g.to.key === cat) : null;
  const snb = ((gItem && gItem.snb) || []).filter((it) => navLive(it))
    .map((it) => ({ ...it, n: catAll.filter((p) => navMatch(p, it.to)).length }))
    .filter((it) => it.n > 0).slice(0, NAV_LIMITS.snb);
  const [sub, setSub] = useState(null);
  const subIt = snb.find((it) => it.id === sub);
  const base = subIt ? catAll.filter((p) => navMatch(p, subIt.to)) : catAll;
  /* 정렬 — 12/22 전에는 정렬 버튼이 눌리기만 하고 목록 순서는 그대로였습니다 */
  const SORT_FN = {
    신상품: (a, b) => (b.badges.includes('new') - a.badges.includes('new')) || b.id - a.id,
    낮은가격: (a, b) => a.price - b.price || a.id - b.id,
    쉬운순: (a, b) => a.level - b.level || a.id - b.id,
    인기: (a, b) => (b.sales || 0) - (a.sales || 0),   /* 실서비스: 최근 3개월 · 주문한 교회 수 */
  };
  const list = base.filter((p) =>
    (!f.season.length || seasonsOf(p).some((x) => f.season.includes(x))) &&
    (!f.voice.length || f.voice.includes(p.voice)) &&
    (!f.acc.length || f.acc.includes(p.acc)) &&
    (!f.level.length || f.level.includes(LEVELS[p.level]))
  ).slice().sort(SORT_FN[sort] || SORT_FN['신상품']);
  const presetTitle = preset === 'best' ? '많이 부른 곡' : '조건으로 찾기';

  return (
    <>
      {skin === 'c'
        ? <JcCatHero cat={season || (preset ? presetTitle : cat)} count={preset ? list.length : catAll.length} go={go} />
        : <CatHero cat={season || (preset ? presetTitle : cat)} count={preset ? list.length : catAll.length} go={go} />}
      <div className="jm-w jm-page" style={{ paddingTop: 'var(--s5)' }} data-skin={skin}>
        {snb.length > 0 && (
          <nav className="jm-snb" aria-label={`${cat} 하위 분류`}>
            <button data-on={!subIt ? '1' : '0'} onClick={() => setSub(null)}>전체 <i>{catAll.length}</i></button>
            {snb.map((it) => (
              <button key={it.id} data-on={subIt && subIt.id === it.id ? '1' : '0'} onClick={() => setSub(it.id)}>
                {it.label} <i>{it.n}</i></button>
            ))}
          </nav>
        )}
        <div className="jm-lbar">
          <div className="jm-lbar-l">
            <button className="jm-fbt" data-on={open ? '1' : '0'} onClick={() => setOpen(!open)}>
              <Menu size={13} /> 조건 검색
              {active > 0 && <em>{active}</em>}
              <ChevronDown size={13} className="jm-fbt-c" />
            </button>
            {chips.length > 0 && (
              <div className="jm-chips">
                {chips.map(([k, v]) => (
                  <button key={`${k}-${v}`} onClick={() => toggle(k, v)}>
                    {v} <X size={11} />
                  </button>
                ))}
                <button className="jm-chip-all" onClick={reset}>전체 해제</button>
              </div>
            )}
          </div>
          <div className="jm-lbar-r">
            <span className="jm-lcount"><b>{list.length}</b>곡</span>
            {/* C안 — 그림 카드 / 재생 목록 보기 전환 (12/20) */}
            {skin === 'c' && (
              <span className="jc-view" role="group" aria-label="보기 방식">
                <button data-on={view === 'grid' ? '1' : '0'} onClick={() => setView('grid')} aria-label="그림 카드로 보기"><LayoutGrid size={15} /></button>
                <button data-on={view === 'rows' ? '1' : '0'} onClick={() => setView('rows')} aria-label="목록으로 보기"><Menu size={15} /></button>
              </span>
            )}
            <span className="jm-lsort">
              {['신상품', '낮은가격', '쉬운순', '인기'].map((s, i) => (
                <span key={s} style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                  {i > 0 && <i>|</i>}
                  <button data-on={sort === s ? '1' : '0'} onClick={() => setSort(s)}>{s}</button>
                </span>
              ))}
            </span>
          </div>
        </div>

        {open && (
          <div className="jm-fpanel">
            {Object.entries(FILTERS).map(([k, cfg]) => (
              <div className="jm-frow" key={k}>
                <span className="jm-flab">{cfg.label}</span>
                <div className="jm-fopts">
                  {cfg.opts.map((o) => (
                    <button key={o} data-on={f[k].includes(o) ? '1' : '0'} onClick={() => toggle(k, o)}>
                      {o}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {list.length === 0 ? (
          <div className="jm-empty">
            <b>조건에 맞는 악보가 없습니다</b>
            <span>조건을 하나씩 풀어보시면 비슷한 곡을 찾으실 수 있습니다.</span>
            <button className="jm-bt jm-bt-main" onClick={reset}>조건 전체 해제</button>
          </div>
        ) : (
          <>
            {skin === 'c' && view === 'rows' ? (
              <ol className="jc-tracks jc-list-rows">
                {list.map((p, i) => (
                  <li key={p.id}>
                    <span className="jc-tr-no">{i + 1}</span>
                    <button className="jc-tr-main" onClick={() => onOpen(p.id)}><JcArt p={p} size="s" /><span><b>{p.title}</b><em>{p.arr} · {bookName(p)}</em></span></button>
                    <span className="jc-tr-v">{p.voice}</span>
                    <span className="jc-tr-d">{LEVELS[p.level]}</span>
                    <span className="jc-tr-p">{won(p.price)}</span>
                    <WishButton p={p} className="jc-tr-like" size={16} />
                    <button className="jc-tr-play" data-listen onClick={() => onPreview({ ...p, _play: true })} aria-label={`${p.title} 듣기`}><Play size={13} fill="currentColor" /></button>
                  </li>
                ))}
              </ol>
            ) : (
            <div className={skin === 'c' ? 'jc-grid' : 'jm-grid'}>
              {list.map((p) => (skin === 'c'
                ? <JcCard key={p.id} p={p} onOpen={onOpen} onPreview={onPreview} />
                : <ProductCard key={p.id} p={p} onOpen={onOpen} onPreview={onPreview} />))}
            </div>
            )}
            <div className="jm-pg">
              <button>«</button><button>‹</button><button data-on="1">1</button><button>›</button><button>»</button>
            </div>
          </>
        )}

        <div className="jm-sect">
          <div className="jm-sect-l">
            <span className="jm-sect-n">곡집</span>
            <div><h3>곡집으로 찾기</h3><p>같은 곡집의 다른 곡도 살펴보세요</p></div>
          </div>
        </div>
        <BookRail go={go} />
      </div>
    </>
  );
}

/* ── 곡집 페이지 ── */
/* 곡집 상세 — 기능은 하나, 모습만 세 안(12/23). v = a 배너형 · b 매거진형 · c 플레이어형. 다른 점은 CSS(.bk[data-v])와 줄 그림뿐입니다 */
function BookPage({ book, go, onOpen, onPreview, onAddMany, user, v = 'a' }) {
  const list = PRODUCTS.filter((p) => p.book === book);
  const info = BOOK_INFO[book] || {};
  const [sel, setSel] = useState({});      // { [id]: 부수 }
  const [base, setBase] = useState(() => choirGet() || 20);    // 일괄 적용 부수 — 장바구니에서 정한 성가대 인원이 있으면 그 수
  const [done, setDone] = useState(false);
  /* 대표곡은 관리자가 고릅니다. 지정이 없으면 첫 곡 */
  const p0 = list.find((x) => x.id === info.rep) || list[0];
  if (!p0) return null;

  const ids = Object.keys(sel).map(Number);
  const picked = list.filter((x) => ids.includes(x.id));
  const total = picked.reduce((a, x) => a + x.price * sel[x.id], 0);
  const allOn = ids.length === list.length && list.length > 0;
  const mixed = new Set(Object.values(sel)).size > 1;

  /* 최소 구매 부수(P-03) — 곡마다 다르므로 전체 부수를 바꿔도 그 아래로는 내려가지 않습니다 (12/23. 전: 1부까지 내려가 주문에서 거절될 수 있었음) */
  const fit = (id, q) => Math.max(minQty(list.find((x) => x.id === Number(id))), Math.min(999, q));
  const toggle = (id) => {
    setDone(false);
    setSel((v) => {
      const n = { ...v };
      if (n[id] !== undefined) delete n[id]; else n[id] = fit(id, base);
      return n;
    });
  };
  const toggleAll = () => {
    setDone(false);
    setSel(allOn ? {} : list.reduce((a, x) => ({ ...a, [x.id]: fit(x.id, base) }), {}));
  };
  const setOne = (id, q) => {
    setDone(false);
    setSel((v) => ({ ...v, [id]: fit(id, q) }));
  };
  const applyAll = (q) => {
    setBase(q); setDone(false);
    setSel((v) => Object.keys(v).reduce((a, k) => ({ ...a, [k]: fit(k, q) }), {}));
  };
  const [ta, tb, tc] = jcTone(p0);
  return (
    <div className="bk" data-v={v} style={{ '--tint': tintOf(p0, 0.26), '--a': ta, '--b': tb, '--c': tc }}>
      <div className="jm-bookhero">
        <div className="jm-bookhero-in">
          <div className="jm-bookhero-art"><Cover k={p0.cover} w={210} /></div>
          <div>
            <div className="jm-crumb jm-crumb-l">
              <button onClick={() => go('home')}>홈</button> <span>·</span>
              <button onClick={() => go('list', p0.cat)}>{p0.cat}</button> <span>·</span> {book}
            </div>
            <span className="jm-hero-k">수록곡 {list.length}곡 · 낱곡 판매</span>
            <h2>{book}</h2>
            <p>{info.intro || '필요한 곡만 골라 PDF로 받으세요.'}</p>
            <div className="jm-bookhero-a">
              <button className="jm-bk-bt" onClick={() => onPreview(p0)}>대표곡 미리보기</button>
              {/* 실물 곡집 주소가 없으면 버튼을 숨깁니다 (예: 총보는 실물 판매 없음) */}
              {info.shop && (
                <a className="jm-bk-link" href={info.shop} target="_blank" rel="noreferrer"
                  title="joongangart.co.kr에서 실물 곡집으로 구매">
                  실물 곡집으로 구매 <span>→</span>
                </a>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="jm-w jm-page">
        <div className="jm-sect" style={{ marginTop: 0 }}>
          <div className="jm-sect-l">
            <span className="jm-sect-n">수록곡</span>
            <div><h3>이 곡집에 담긴 {list.length}곡</h3>
              <p>부를 곡을 담고 부수를 정하면 아래에서 한 번에 살 수 있습니다</p></div>
          </div>
        </div>
        <table className="jm-booktbl">
          <thead>
            <tr>
              <th style={{ width: 46 }}>
                <button className="jm-sck" data-on={allOn ? '1' : '0'} onClick={toggleAll}
                  aria-label="전체 선택">{allOn && <Check size={11} />}</button>
              </th>
              <th style={{ width: 40 }}>번호</th><th>곡목</th>
              <th style={{ width: 88 }}>편성</th><th style={{ width: 72 }}>난이도</th>
              <th className="jm-c" style={{ width: 132 }}>인쇄 부수</th>
              <th className="jm-r" style={{ width: 96 }}>금액</th>
              <th className="jm-c" style={{ width: 88 }}>　</th>
            </tr>
          </thead>
          <tbody>
            {list.map((x, i) => {
              const on = sel[x.id] !== undefined;
              return (
                <tr key={x.id} data-on={on ? '1' : '0'}>
                  <td>
                    <button className="jm-sck" data-on={on ? '1' : '0'}
                      onClick={() => toggle(x.id)} aria-label={`${x.title} 선택`}>
                      {on && <Check size={11} />}
                    </button>
                  </td>
                  <td className="jm-bt-no">{String(i + 1).padStart(2, '0')}</td>
                  <td>
                    <div className="bk-t">
                      <button className="bk-th" onClick={() => onPreview(x)} aria-label={`${x.title} 실제 악보 미리보기`}>{v === 'c' ? <JcArt p={x} size="s" /> : <SongThumb p={x} w={52} mini />}</button>
                      <span><button className="jm-booktitle" onClick={() => onOpen(x.id)}>{x.title}</button>
                        <em>{lineKo(x)}</em><i>{[x.arr, x.code, `1부 ${won(x.price)}`, minQty(x) > 1 && `${minQty(x)}부부터`].filter(Boolean).join(' · ')}</i></span>
                    </div>
                  </td>
                  <td>{x.voice} · {x.acc}</td>
                  <td>{LEVELS[x.level]}</td>
                  <td className="jm-c">
                    {on ? (
                      <span className="jm-qty jm-qty-sm">
                        <button onClick={() => setOne(x.id, sel[x.id] - 1)}
                          disabled={sel[x.id] <= minQty(x)} aria-label="줄이기"><Minus size={12} /></button>
                        <input value={sel[x.id]} aria-label={`${x.title} 부수`}
                          onChange={(e) => setOne(x.id, Number(e.target.value.replace(/\D/g, '')) || 1)} />
                        <button onClick={() => setOne(x.id, sel[x.id] + 1)}
                          aria-label="늘리기"><Plus size={12} /></button>
                      </span>
                    ) : (
                      <button className="jm-qty-add" onClick={() => toggle(x.id)}>담기</button>
                    )}
                  </td>
                  <td className="jm-r" style={{ fontWeight: on ? 700 : 400, color: on ? 'var(--pt)' : 'var(--tx3)' }}>
                    {on ? won(x.price * sel[x.id]) : '—'}
                  </td>
                  <td className="jm-c">
                    <div className="jm-bk-acts">
                      <button className="jm-bt jm-bt-sm" onClick={() => onPreview(x)}>미리보기</button>
                      <button className="jm-bt jm-bt-sm jm-bk-listen" data-listen onClick={() => onPreview({ ...x, _play: true })}
                        aria-label={`${x.title} 들어보기`}><Play size={12} /> 듣기</button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {ids.length > 0 && (
          <div className="jm-selbar">
            <div className="jm-selbar-in">
              <div className="jm-sel-l">
                <b>{ids.length}곡 선택</b>
                <span>{picked.map((x) => `${x.title} ${sel[x.id]}부`).join(' · ')}</span>
              </div>

              <div className="jm-sel-q">
                <span>전체 부수</span>
                <span className="jm-qty">
                  <button onClick={() => applyAll(Math.max(1, base - 1))} disabled={base <= 1}
                    aria-label="줄이기"><Minus size={13} /></button>
                  <input value={base} aria-label="전체 부수"
                    onChange={(e) => applyAll(Math.max(1, Number(e.target.value.replace(/\D/g, '')) || 1))} />
                  <button onClick={() => applyAll(base + 1)} aria-label="늘리기"><Plus size={13} /></button>
                </span>
                {mixed && <em className="jm-sel-mix">곡마다 다름</em>}
              </div>

              <div className="jm-sel-p">
                <span>{ids.length}곡 · 총 {picked.reduce((a, x) => a + sel[x.id], 0)}부</span>
                <b>{won(total)}</b>
              </div>

              {done ? (
                <div className="jm-sel-done">
                  <Check size={15} /> 담았습니다
                  <button onClick={() => go('cart')}>장바구니 보기</button>
                </div>
              ) : (
                <div className="jm-sel-a">
                  <button className="jm-bt jm-bt-sm" onClick={() => setSel({})}>선택 해제</button>
                  <button className="jm-bt jm-bt-main jm-bt-sm"
                    onClick={() => { onAddMany(picked.map((x) => ({ p: x, qty: sel[x.id] }))); setDone(true); }}>
                    장바구니에 {ids.length}곡 담기
                  </button>
                </div>
              )}
            </div>
            <p className="jm-sel-note">
              {mixed
                ? '곡마다 부수를 다르게 담습니다. 위 표에서 곡별로 조정하실 수 있습니다.'
                : '“전체 부수”를 바꾸면 선택한 곡 전부에 한꺼번에 적용됩니다. 특정 곡만 다르게 하시려면 표에서 조정하세요.'}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

/* ── 검색 결과 ── */
function SearchPage({ q, setQ, go, onOpen, onPreview }) {
  const [scope, setScope] = useState('통합검색');
  const t = q.trim();
  const hits = !t ? [] : searchAll(t, scope);   /* 12/20 — 공통 검색(부분일치 · 악보번호) */

  return (
    <div className="jm-w jm-page">
      <div className="jm-crumb">
        <button onClick={() => go('home')}>홈</button> <span>·</span> 검색
      </div>
      <div className="jm-srchtabs">
        {SCOPES.map((x) => (
          <button key={x} data-on={scope === x ? '1' : '0'} onClick={() => setScope(x)}>
            {x}
            {t && <em>{PRODUCTS.filter((p) => searchHit(p, t, x)).length}</em>}
          </button>
        ))}
      </div>
      <div className="jm-srchbig">
        <Search size={19} color="#8B9A9C" />
        <input value={q} autoFocus placeholder="곡명 · 곡집 · 편곡자 · 절기 · 악보번호(JA052001)로 찾아보세요"
          onChange={(e) => setQ(e.target.value)} />
        {q && <button onClick={() => setQ('')} aria-label="지우기"><X size={16} /></button>}
      </div>

      {!t ? (
        <div className="jm-srch-sug">
          <span>이런 걸 찾아보세요</span>
          <div>
            {['부활절', '고난주간', '무반주', 'SAB', '중앙성가 52집', '진선미', 'JA052001'].map((k) => (
              <button key={k} onClick={() => setQ(k)}>{k}</button>
            ))}
          </div>
        </div>
      ) : hits.length === 0 ? (
        <div className="jm-empty">
          <b>‘{t}’ 검색 결과가 없습니다</b>
          <span>곡명 일부만 넣어 보시거나, 절기나 편성으로 찾아보세요.</span>
          <button onClick={() => setQ('')}>검색어 지우기</button>
        </div>
      ) : (
        <>
          <p className="jm-srch-n"><b>{hits.length}곡</b>을 찾았습니다</p>
          <div className="jm-grid">
            {hits.map((p) => <ProductCard key={p.id} p={p} onOpen={onOpen} onPreview={onPreview} />)}
          </div>
        </>
      )}
    </div>
  );
}

/* ── 이용 안내 ── */
function Guide({ go }) {
  const qs = [
    { q: '몇 부를 사야 하나요?', a: '악보를 받을 단원 수만큼 구매하시면 됩니다. 20명이면 20부이고, 그 부수만큼 인쇄하실 수 있습니다. 반주자와 지휘자 몫을 더해 두세 부 여유를 두시는 분이 많습니다.' },
    { q: '악보에 찍히는 문구가 뭔가요?', a: '악보 맨 위 여백에 작은 글씨 한 줄로 주문번호와 구매자 성함, 구매 부수가 인쇄됩니다. 정식으로 구매한 악보라는 표시이며, 오선과 가사를 가리지 않습니다.' },
    { q: '단원들에게 파일로 보내도 되나요?', a: 'PDF 파일 자체를 전달하시는 것은 안 됩니다. 구매하신 부수만큼 인쇄해서 종이로 나눠주세요. 단체 대화방에 파일을 올리면 구매하지 않은 분에게도 전달되어 저작권 침해가 됩니다.' },
    { q: '파일을 잃어버렸어요.', a: '내 악보함에서 다시 받으시면 됩니다. 다만 재발급받은 악보도 처음 구입하신 인쇄 부수 안에서 사용해 주세요.' },
    { q: '환불이 되나요?', a: '한 번도 다운로드하지 않으셨다면 결제일로부터 7일 이내에 전액 환불됩니다. 다운로드하신 이후에는 상품이 제공된 것으로 보아 환불이 어렵습니다.' },
    { q: '회원가입을 해야 하나요?', a: '따로 하지 않으셔도 됩니다. 기존 중앙아트 쇼핑몰 계정으로 그대로 이용하실 수 있습니다.' },
    { q: '영수증이 필요합니다.', a: '주문 내역에서 현금영수증과 세금계산서를 신청하실 수 있습니다. 교회 재정부 제출용으로 사용하시면 됩니다.' },
  ];
  return (
    <div className="jm-w jm-page">
      <div className="jm-crumb">
        <button onClick={() => go('home')}>홈</button> <span>·</span> 이용안내
      </div>
      <div className="jm-ttl">
        <h2>이용 안내</h2>
        <p>처음 구매하시는 분들이 가장 많이 묻는 것들입니다.</p>
      </div>
      <div className="jm-steps3">
        {[['01', '곡을 고릅니다', '미리보기로 앞부분을 확인하고 난이도와 음역을 가늠하세요.'],
          ['02', '부수를 정합니다', '인쇄해서 나눠줄 단원 수만큼 선택하세요. 악보에 그 부수가 표기됩니다.'],
          ['03', '바로 받습니다', '결제 즉시 내 악보함에 들어옵니다. 배송을 기다리지 않습니다.']].map(([n, t, s]) => (
          <div key={n}><span>{n}</span><b>{t}</b><p>{s}</p></div>
        ))}
      </div>
      <dl className="jm-faq" style={{ marginTop: 'var(--s7)' }}>
        {qs.map((x) => (<div key={x.q}><dt>{x.q}</dt><dd>{x.a}</dd></div>))}
      </dl>
      <div className="jm-guide-cs">
        <b>더 궁금하신 점이 있으신가요?</b>
        <span>고객센터 1661-0504 · 평일 09:00~18:00</span>
        <button className="jm-guide-cs-a" onClick={() => go('list', '찬양곡')}>악보 보러가기 <i>→</i></button>
      </div>
    </div>
  );
}

function Detail({ p, go, onAdd, onBuy, onPreview, user, onArranger, onToast, owned = false, skin = 'a', onOpen }) {
  const [lyOpen, setLyOpen] = useState(false);
  const [qty, setQty] = useState(() => choirGet() || 20);   /* 홈 A+ · 장바구니에서 정한 성가대 인원이 있으면 그 수로 */
  const [added, setAdded] = useState(false);
  /* 휴대폰에서는 곡 설명이 길어 구매 영역이 한참 위로 올라갑니다.
     구매 영역이 화면 밖으로 나가면 아래에 작은 띠로 따라붙습니다 (2026.11).
     악보를 읽는 미리보기 창에서는 띄우지 않습니다 — 거기서는 악보가 먼저입니다. */
  const buyRef = useRef(null);
  const [bar, setBar] = useState(false);
  /* 구매 상자가 화면 밖으로 나가면 아래 고정 막대를 띄웁니다.
     예전에는 높이 0인 표시 요소를 IntersectionObserver로만 보았는데, 브라우저(웨일 등)에 따라
     높이 0 요소는 '겹치지 않음'으로 판정해 막대가 안 뜨는 일이 있었습니다(2026.11).
     이제 구매 상자 자체의 위치를 스크롤마다 직접 재고, IO는 보조로만 씁니다. */
  useEffect(() => {
    const box = buyRef.current && buyRef.current.parentElement && buyRef.current.parentElement.querySelector('.jm-buy');
    if (!box) return undefined;
    let raf = 0;
    const calc = () => {
      raf = 0;
      const r = box.getBoundingClientRect();
      const vh = window.innerHeight || document.documentElement.clientHeight;
      /* 상자가 화면 위로 지나갔거나, 「바로 구매」 버튼이 아직 화면에 다 들어오지 않았으면 — 띠도 버튼도 없는 순간이 없게(12/25)
         전 기록: 상자 위 끝이 화면 아래에 있을 때만 */
      const go = box.querySelector('.jm-bt-main') || box;
      setBar(r.bottom < 0 || go.getBoundingClientRect().bottom > vh);
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(calc); };
    calc();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    let io = null;
    if (typeof IntersectionObserver !== 'undefined') { io = new IntersectionObserver(onScroll); io.observe(box); }
    return () => { window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll); if (io) io.disconnect(); if (raf) cancelAnimationFrame(raf); };
  }, [p.id]);
  /* 곡을 바꾸면 그 곡의 최소 부수 아래로는 내려가지 않게 맞춥니다 */
  useEffect(() => { if (p) setQty((q) => Math.max(q, minQty(p))); }, [p && p.id]);
  useEffect(() => prewarmListen(p), [p && p.id]);
  if (!p) return null;
  const songs = PRODUCTS.filter((x) => x.book === p.book);
  /* 12/21 — 「편곡자의 다른 악보」에서는 지금 곡과, 위 「같은 곡집의 다른 곡」에 이미 나온 곡을 뺍니다
     (같은 편곡자가 한 곡집을 여러 곡 맡으면 두 표에 같은 곡이 겹쳐 휴대폰에서 길어졌음 — 외부 UX 검토). 남는 곡이 없으면 칸을 숨김 */
  const inBook = p.book && songs.length > 1;
  const arrOthers = PRODUCTS.filter((x) => x.arr === p.arr && x.id !== p.id && !(inBook && x.book === p.book));
  const use = seasonUse(p);
  const inColl = COLLECTIONS.filter((c) => c.ids.includes(p.id));

  /* ── C안 악보 상세 (12/20) ──
     위: 곡 색으로 물든 띠 — 왼쪽 큰 곡 그림, 오른쪽 곡명 · 편곡자 · 한눈에 보는 정보 칩 · 들어보기(라임) · 미리보기.
     아래: 왼쪽은 곡 이야기(음역 · 성경 · 가사 · 언제 · 메모 · 만든 사람 · 같은 곡집 · 같은 편곡자 · 이용 범위)를 카드로,
     오른쪽은 따라 내려오는 구매 카드. 같은 곡집 · 편곡자 곡은 홈과 같은 재생 목록 모양 */
  function renderDetailC() {
    const [ta, tb, tc] = jcTone(p);
    const Track = ({ x, i }) => <JcTrack x={x} i={i} on={x.id === p.id} onOpen={onOpen} onPreview={onPreview} />;
    return (
      <div className="jc-dt jc-dt2" style={{ '--a': ta, '--b': tb, '--c': tc }}>
        {/* 12/20 6차 — 위의 곡 색 띠(배너)를 없애고 A 상세처럼 「왼쪽 그림 · 오른쪽 정보와 구매」 두 칸으로.
           인광님: 분류 화면(목록) 위 배너와 상세 위 배너가 비슷해 보임. 곡 색은 왼쪽 그림에만 남깁니다.
           기록: 12/20 오전 = 화면 폭 전체의 곡 색 띠(그림 · 흰 큰 제목 · 유리 칩) + 아래 카드 본문 + 오른쪽 따라오는 구매 카드 */}
        <div className="jc-dt2-in">
          <nav className="jc-dt2-crumb" aria-label="위치">
            <button onClick={() => go('home')}>홈</button><ChevronRight size={13} />
            <button onClick={() => go('list', p.cat)}>{p.cat}</button><ChevronRight size={13} />
            {hasBook(p) ? <button onClick={() => go('book', p.book)}>{p.book}</button> : <span>낱곡</span>}
          </nav>
          <div className="jc-dt2-top">
            <div className="jc-dt2-l">
              <button className="jc-dt-art" onClick={() => onPreview(p)} aria-label={`${p.title} 악보 미리보기`}>
                <JcArt p={p} size="l" />
                <span className="jc-dt-art-ov"><Search size={15} /> 실제 악보 {openLabel(p)} 미리보기</span>
              </button>
              <div className="jc-dt2-pv">
                <button className="jc-bt is-ink" data-listen onClick={() => onPreview({ ...p, _play: true })}><Play size={15} fill="currentColor" />들어보기</button>
                <button className="jc-bt is-soft" onClick={() => onPreview(p)}><Search size={15} />{openLabel(p)} 미리보기 · 전체 {p.pages}면</button>
              </div>
            </div>
            <div className="jc-dt2-r">
              <p className="jc-dt2-k">{[use && use.t, p.cat, ...(p.badges || [])].filter(Boolean).map((t) => <span key={t}>{t}</span>)}</p>
              <div className="jc-dt2-hrow">
                <h1>{p.title}</h1>
                <div className="jc-dt2-ic"><ShareButton p={p} /></div>   {/* 관심 담기는 구매 카드 안에 이미 있어 위에는 공유만 */}
              </div>
              <p className="jc-dt2-by">
                {hasBook(p) ? <button onClick={() => go('book', p.book)}>{p.book}</button> : <span>낱곡</span>}
                <i>·</i><button onClick={() => onArranger(p.arr)}>{p.arr}</button>
              </p>
              <CodeTag p={p} />
              {/* 12/23 — 구매를 첫 화면으로. 곡 설명 · 음역 · 성경 · 가사는 아래 「곡 정보」 카드로 내림 */}
              <ul className="jc-dt2-chips" style={{ '--n': facts.length }}>{facts.map(([k, v]) => <li key={k}><em>{k}</em><b>{v}</b></li>)}</ul>
              <div className="jc-dt-buy">
                <div className="jc-dt-price"><span>1부</span><b>{won(p.price)}</b></div>
                {X_buy}
                <div ref={buyRef} aria-hidden="true" />
                {X_assure}
              </div>
            </div>
          </div>
        </div>

        <div className="jc-dt-body jc-dt2-body">
          <main className="jc-dt-main">
            <section className="jc-card jc-dt-sec jc-dt-info">
              <header className="jc-sec-h"><div><h2>곡 정보</h2></div></header>
              <div className="jc-dt-info-g"><div>{p.desc && <p className="jc-dt-desc">{p.desc}</p>}{X_bib}{X_ly}{X_prac}</div><div>{X_rng}</div></div>
            </section>
            {/* 12/20 6차 — 곡 설명 · 음역 · 성경 · 가사는 위 오른쪽 칸으로 옮김(A 상세와 같은 자리) */}

            <div className="jc-dt-two">
              <section className="jc-card jc-dt-sec">
                <header className="jc-sec-h"><div><h2>언제 부르나</h2></div></header>
                <p className="jc-dt-p">{use ? <><b className="jm-use" data-k={use.k}>{use.t}</b> </> : null}
                  {use && use.k === 'lent' ? '사순절 · 종려주일 · 성금요일 예배에 맞습니다.'
                    : use && use.k === 'easter' ? '부활주일 예배와 부활절 이후 주일에 맞습니다.'
                    : '연중 주일 예배 어느 순서에나 쓰실 수 있습니다.'}</p>
                {inColl.map((c) => (
                  <button key={c.id} className="jc-dt-coll" onClick={() => go('collection', c.id)}>
                    <JcArt p={songsOf(c.ids)[0]} size="s" /><span><b>{c.ko}</b><em>컬렉션 {c.ids.indexOf(p.id) + 1}번째 곡</em></span><ChevronRight size={15} />
                  </button>
                ))}
              </section>
              {p.tip && <section className="jc-card jc-dt-sec">
                <header className="jc-sec-h"><div><h2>{p.tipBy || '지휘자'}의 메모</h2></div></header>
                <p className="jc-dt-q">{p.tip}</p>
              </section>}
            </div>

            {peopleOf(p).some((x) => x.note) && (
              <section className="jc-card jc-dt-sec">
                <header className="jc-sec-h"><div><h2>만든 사람의 말</h2></div></header>
                <div className="jc-dt-says">
                  {peopleOf(p).filter((x) => x.note).map((x) => (
                    <figure key={x.role + x.name}><i>{x.name.slice(0, 1)}</i><figcaption><b>{x.name}<em>{x.role}</em></b><p>{x.note}</p></figcaption></figure>
                  ))}
                </div>
              </section>
            )}

            {p.book && songs.length > 1 && (
              <section className="jc-card jc-dt-sec">
                <header className="jc-sec-h"><div><h2>같은 곡집의 다른 곡</h2></div>
                  <button className="jc-more" onClick={() => go('book', p.book)}>{p.book} 전체 <ChevronRight size={15} /></button></header>
                <ol className="jc-tracks jc-dt-tracks">{songs.map((x, i) => <Track key={x.id} x={x} i={i} />)}</ol>
              </section>
            )}

            {arrOthers.length > 0 && (
              <section className="jc-card jc-dt-sec">
                <header className="jc-sec-h"><div><h2>{p.arr}의 다른 악보</h2></div>
                  <button className="jc-more" onClick={() => onArranger(p.arr)}>편곡자로 검색 <ChevronRight size={15} /></button></header>
                <ol className="jc-tracks jc-dt-tracks">{arrOthers.map((x, i) => <Track key={x.id} x={x} i={i} />)}</ol>
              </section>
            )}

            <section className="jc-card jc-dt-sec">
              <header className="jc-sec-h"><div><h2>이용 범위</h2></div>
                <button className="jc-more" onClick={() => go('guide')}>이용 안내 <ChevronRight size={15} /></button></header>
              <dl className="jc-dt-faq">
                <div><dt>몇 부를 사야 하나요?</dt><dd>인쇄해서 나눠줄 단원 수만큼 구매하시면 됩니다. 20명이면 20부이고, 그 부수만큼 인쇄하실 수 있습니다.</dd></div>
                <div><dt>단원들에게 파일로 보내도 되나요?</dt><dd>PDF 파일 전달은 안 됩니다. 구매하신 부수만큼 인쇄해서 종이로 나눠주세요.</dd></div>
                <div><dt>워터마크가 지저분하지 않나요?</dt><dd>악보 맨 위 여백에 작은 글씨 한 줄만 들어갑니다. 오선과 가사를 가리지 않습니다.</dd></div>
              </dl>
            </section>
          </main>

        </div>
        {X_buybar}
      </div>
    );
  }

  /* 12/23 — 세 안이 함께 쓰는 값. 비어 있는 값은 칸째 빠집니다(실제 등록에서는 조성 · 연주시간이 없는 곡이 있음) */
  const facts = [['편성', p.voice && voiceKo(p.voice)], ['반주', p.acc], ['난이도', LEVELS[p.level]], ['조성', p.key], ['연주시간', p.dur && `약 ${p.dur}`], ['분량', p.pages && `${p.pages}면`]].filter(([, v]) => v);
  const sameBook = inBook ? songs.filter((x) => x.id !== p.id) : [];
  const whenKo = use && use.k === 'lent' ? '사순절 · 종려주일 · 성금요일 예배에 맞습니다.' : use && use.k === 'easter' ? '부활주일 예배와 부활절 이후 주일에 맞습니다.' : '연중 주일 예배 어느 순서에나 쓰실 수 있습니다.';
  const USAGE = [
    ['몇 부를 사야 하나요?', '인쇄해서 나눠줄 단원 수만큼 구매하시면 됩니다. 20명이면 20부이고, 그 부수만큼 인쇄하실 수 있습니다.'],
    ['단원들에게 파일로 보내도 되나요?', 'PDF 파일 전달은 안 됩니다. 구매하신 부수만큼 인쇄해서 종이로 나눠주세요. 단체 대화방에 올리면 구매하지 않은 분에게도 전달되어 저작권 침해가 됩니다.'],
    ['워터마크가 악보를 가리지 않나요?', '악보 맨 위 여백에 작은 글씨 한 줄만 들어갑니다. 오선과 가사를 가리지 않습니다.'],
  ];

  /* ── A안 악보 상세 (12/24 오후) ──
     왼쪽 악보 · 오른쪽 설명과 구매 · 그 아래 정보(인광님: 「왼쪽에 악보가 있고 오른쪽에 설명 있고 그 아래 정보들 있는 레이아웃이 좀 더 좋은 거 같은데」).
     바탕은 흰색 — 배너처럼 보이지 않게(인광님, 오후 3시). 컬렉션 안내도 색 면 대신 흰 줄로. 편성 · 반주 · 난이도는 이름표를 붙인 큰 칸으로(전: 곡명 밑 한 줄이라 잘 안 보였음).
     기록: 12/24 오후 2시 — 같은 배치에 곡집 색을 가득 채운 머리 · 흰 글자.
     휴대폰도 같은 짜임 — 악보를 작게 왼쪽, 곡명을 오른쪽에 두어 첫 화면에서 무슨 곡인지 바로 보입니다. 구매 칸이 화면을 벗어나면 아래 구매 띠가 따라옵니다.
     기록: 12/24 낮 — 왼쪽은 읽는 차례(머리 → 소개 → 음역 …), 오른쪽은 끝까지 따라다니는 구매 칸.
     기록: 12/23 — 옅은 곡집 색 바탕에 왼쪽 그림 · 오른쪽 흰 구매 판, 아래에 정보 6칸(편성 · 반주 · 난이도가 곡명 밑과 겹침).
     저절로 붙던 「연중 주일 예배 어느 순서에나 쓰실 수 있습니다」는 곡 소개와 어긋날 때가 있어(예: 「감사절에 두루」) A에서 뺐습니다 */
  function renderDetailA() {
    const L = p.title.length;
    /* 12/25 — 곡 정보는 구매 앞에 한 묶음으로(인광님: 「곡 정보 다음에 갑자기 구매 영역이 있고 그 아래 다시 조성, 연주시간 …」).
       윗줄 편성 · 반주 · 난이도(크게) · 아랫줄 조성 · 연주시간 · 분량. 절기와 악보번호는 곡명 위 한 줄에만.
       「반주 · 반주」처럼 이름표와 값이 같아지지 않게 — 반주 악보는 「있음」, 무반주는 「없음」 */
    const TOP = ['편성', '반주', '난이도']; const spec = [facts.filter(([k]) => TOP.includes(k)), facts.filter(([k]) => !TOP.includes(k))].filter((x) => x.length);
    const marks = [...new Set([...(use ? [use.t] : []), ...seasonsOf(p).filter((x) => x !== '일반예배' && !(use && x === p.season)), ...p.badges])];
    const rel = [
      sameBook.length > 0 && ['같은 곡집의 다른 곡', sameBook, () => go('book', p.book)],
      arrOthers.length > 0 && [`${p.arr.replace(/^arr\.\s*/, '')} 편곡의 다른 악보`, arrOthers, () => onArranger(p.arr)],
    ].filter(Boolean);
    const says = peopleOf(p).filter((x) => x.note); const hasRng = (p.range || []).length > 0; const who = peopleOf(p).filter((x) => x.name);
    const tip = p.tip && <blockquote className="da-tip"><p>{p.tip}</p><cite>{p.tipBy || '지휘자'}의 메모</cite></blockquote>;   /* 음역이 있으면 음역 아래, 없으면 준비 칸 맨 위 */
    /* 아래 정보 — 있는 것만 두 칸씩. 홀수로 남는 마지막은 한 줄을 다 씁니다 */
    const info = [
      hasRng && ['파트별 음역대', <>{X_rng}{tip}</>],
      ((p.bible || []).length > 0 || lyricsOf(p) || practiceUrl(p) || (!hasRng && p.tip)) && ['예배와 연습 준비', <div className="da-prep">{!hasRng && tip}{X_bib}{X_ly}{X_prac}</div>],
      says.length > 0 && ['만든 사람의 말', <div className="da-says">{says.map((x) => <figure className="da-say" key={x.role + x.name}><p>{x.note}</p><figcaption><b>{x.name}</b> {x.role}</figcaption></figure>)}</div>],
    ].filter(Boolean);
    return (
      <div className="jd jd-a da">
        <section className="da-top"><div className="jm-w da-g">
          <div className="da-cr"><nav className="jd-crumb" aria-label="위치">
            <button onClick={() => go('home')}>홈</button><ChevronRight size={13} />
            <button onClick={() => go('list', p.cat)}>{p.cat}</button>
          </nav><ShareButton p={p} /></div>
          <button className="da-pg" onClick={() => onPreview(p)} aria-label={`${p.title} 악보 ${openLabel(p)} 보기`}><ScoreThumb p={p} /></button>
          <header className="da-tx">
            <div className="da-bd"><Badges list={marks} /><span className="da-code"><CodeTag p={p} /></span></div>
            <h1 data-len={L <= 8 ? 's' : L <= 14 ? 'm' : 'l'}>{p.title}</h1>
            <p className="da-by">
              {who.map((x) => <button key={x.role + x.name} onClick={() => onArranger(x.name)}><span>{x.role}</span> {x.name}</button>)}
              {hasBook(p) ? <button onClick={() => go('book', p.book)}><span>곡집</span> {p.book}</button> : <span className="da-one">곡집에 묶이지 않은 낱곡</span>}
            </p>
          </header>
          <div className="da-more-tx">
            {p.desc && <p className="da-desc">{p.desc}</p>}
            {spec.length > 0 && <div className="da-spec" style={{ '--n': Math.max(...spec.map((x) => x.length)) }}>{spec.map((row) => (
              <dl key={row[0][0]} data-top={TOP.includes(row[0][0]) ? '1' : '0'}>{row.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{k === '반주' ? ({ 반주: '있음', 무반주: '없음' }[v] || v) : v}</dd></div>)}</dl>))}</div>}
            <div className="da-acts">
              <button className="ca-bt is-main" data-listen onClick={() => onPreview({ ...p, _play: true })}><Play size={16} /> 들어보기</button>
              <button className="ca-bt" onClick={() => onPreview(p)}>악보 {openLabel(p)} 보기</button>
            </div>
          </div>
          {/* 12/25 저녁 — 좁은 화면은 컬렉션 · 예배와 연습 준비까지 다 읽은 뒤 구매 칸(인광님: 「예배와 연습 준비랑 컬렉션도 올리는 게 좋지 않아?」).
              구매 칸이 내려간 만큼 아래 구매 띠가 처음부터 떠 있습니다. 넓은 화면은 구매가 악보 옆 첫 화면에 있고 이 묶음은 그 아래 전체 너비 */}
          <div className="da-info">
            {inColl.length > 0 && <div className="da-colls" data-n={Math.min(2, inColl.length)}>{inColl.slice(0, 2).map((c) => { const nt = (c.notes || {})[p.id] || {}; return (
              <button key={c.id} className="ca-card da-coll" data-tone={c.tone} onClick={() => go('collection', c.id)}>
                <span><i>컬렉션</i><b>{c.ko}</b>{(nt.why || c.lead) && <em>{nt.why || c.lead}</em>}</span><ChevronRight size={22} />
              </button>); })}</div>}
            {info.length > 0 && <div className="da-two">{info.map(([t, body]) => <section key={t}><h2>{t}</h2>{body}</section>)}</div>}
          </div>
          <div className="da-box">{X_buy}<div ref={buyRef} aria-hidden="true" /></div>
        </div></section>

        {/* 12/26 — 다른 곡은 글로만(인광님: 「관련된 다른 곡 정보가 썸네일까지 나오니깐 너무 과한 것 같은데」).
            기록: 12/25까지는 그림 카드를 묶음마다 네 장씩, 큰 제목과 함께 */}
        {rel.length > 0 && <div className="jm-w da-rel" data-n={rel.length}>{rel.map(([t, xs, more]) => (
          <section key={t}><header><h2>{t}</h2><button onClick={more}>전체 보기<ChevronRight size={16} /></button></header>
            <ul>{xs.slice(0, 3).map((x) => <li key={x.id}>
              <button className="da-rel-t" onClick={() => onOpen(x.id)}><b>{x.title}</b><span>{lineKo(x)}</span></button>
              <i>{won(x.price)}</i>
              <button className="da-rel-p" data-listen onClick={() => onPreview({ ...x, _play: true })} aria-label={`${x.title} 들어보기`}><Play size={16} /></button>
            </li>)}</ul></section>))}</div>}
        <section className="jd-a-use"><div className="jm-w">
          <h2>구매 전에 확인하세요</h2>
          {X_assure}
          <dl>{USAGE.map(([q, a]) => <div key={q}><dt>{q}</dt><dd>{a}</dd></div>)}</dl>
          <button className="jm-st-more" onClick={() => go('guide')}>이용 안내 전체 보기 <span>→</span></button>
        </div></section>
        {X_buybar}
      </div>
    );
  }

  /* ── B안 악보 상세 — 매거진형 (12/23) ──
     홈 B의 표지 문법: 파란 전면 · 오선 · 화면만 한 곡명 · 옆으로 흘러넘치는 악보. 구매는 표지 바로 아래 라임 띠 한 줄.
     곡명 크기는 글자 수로 정합니다(짧은 곡명은 크게, 긴 곡명은 세 줄 안에) */
  function renderDetailB() {
    const L = p.title.length; const Row = ({ x, i }) => (
      <li className="jx-row">
        <span className="jx-n">{String(i + 1).padStart(2, '0')}</span>
        <span className="jx-mth"><SongThumb p={x} w={52} mini /></span>
        <button className="jx-t" onClick={() => onOpen(x.id)}><b>{x.title}</b><em>{bookName(x)} · {lineKo(x)}</em></button>
        <span className="jx-pr">{won(x.price)}</span>
        <button className="jx-play" data-listen onClick={() => onPreview({ ...x, _play: true })} aria-label={`${x.title} 들어보기`}><Play size={18} /></button>
      </li>
    );
    let no = 0; const Hd = ({ t, sub: st }) => { no += 1; return <header className="jx-sh"><span className="jx-sn">{String(no).padStart(2, '0')}</span><h2>{t}</h2>{st && <p>{st}</p>}</header>; };
    return (
      <div className="jx jd-b">
        <section className="jx-hero jd-b-hero">
          <div className="jm-w jx-hero-in">
            <nav className="jd-crumb" aria-label="위치">
              <button onClick={() => go('home')}>홈</button><ChevronRight size={13} />
              <button onClick={() => go('list', p.cat)}>{p.cat}</button><ChevronRight size={13} />
              {hasBook(p) ? <button onClick={() => go('book', p.book)}>{p.book}</button> : <span>낱곡</span>}
            </nav>
            <h1 className="jd-b-t" data-len={L <= 6 ? 's' : L <= 11 ? 'm' : L <= 20 ? 'l' : 'x'}>{p.title}</h1>
            <p className="jd-b-by">{lineKo(p)}{p.arr && <button onClick={() => onArranger(p.arr)}>{p.arr}</button>}</p>
            <div className="jx-acts">
              <button className="jx-bt is-lime" data-listen onClick={() => onPreview({ ...p, _play: true })}><Play size={16} /> 들어보기</button>
              <button className="jx-bt is-line" onClick={() => onPreview(p)}>실제 악보 {openLabel(p)} 미리보기</button>
              <ShareButton p={p} />
            </div>
            <CodeTag p={p} />
          </div>
          <button className="jx-hero-pg" onClick={() => onPreview(p)} aria-label={`${p.title} 실제 악보 미리보기`}><ScoreThumb p={p} /></button>
        </section>
        <section className="jd-b-buy" aria-label="구매"><div className="jm-w">{X_buy}<div ref={buyRef} aria-hidden="true" /></div></section>
        <section className="jx-sec"><div className="jm-w">
          <Hd t="한눈에" sub={p.desc} />
          <dl className="jd-b-facts" style={{ '--n': facts.length }}>{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          <div className="jd-b-two"><div>{X_rng}</div><div><p className="jd-lead">{whenKo}</p>
            {inColl.map((c) => <button key={c.id} className="jd-coll" onClick={() => go('collection', c.id)}><b>{c.ko}</b><span>컬렉션 {c.ids.indexOf(p.id) + 1}번째 곡</span><ChevronRight size={16} /></button>)}
            {X_bib}{X_ly}</div></div>
        </div></section>
        {p.tip && (
          <section className="jx-feat jd-b-feat" style={{ '--tone': (COVER_SPEC[p.cover] || COVER_SPEC.green).ground }}>
            <div className="jm-w jx-feat-in"><div className="jx-feat-tx">
              <blockquote>“{p.tip}”<cite>{p.tipBy || '지휘자'} 노트</cite></blockquote>
              {peopleOf(p).filter((x) => x.note).map((x) => <p key={x.role + x.name} className="jd-b-say">{x.note}<b>{x.name} {x.role}</b></p>)}
            </div></div>
          </section>
        )}
        {sameBook.length > 0 && <section className="jx-sec"><div className="jm-w"><Hd t="같은 곡집의 다른 곡" sub={p.book} />
          <ol className="jx-list">{sameBook.slice(0, 5).map((x, i) => <Row key={x.id} x={x} i={i} />)}</ol>
          <button className="jd-b-more" onClick={() => go('book', p.book)}>{p.book} 전체 보기 <ChevronRight size={18} /></button></div></section>}
        {arrOthers.length > 0 && <section className="jx-sec"><div className="jm-w"><Hd t={`${p.arr.replace(/^arr\.\s*/, '')} 편곡의 다른 악보`} />
          <ol className="jx-list">{arrOthers.slice(0, 5).map((x, i) => <Row key={x.id} x={x} i={i} />)}</ol>
          <button className="jd-b-more" onClick={() => onArranger(p.arr)}>편곡자로 검색 <ChevronRight size={18} /></button></div></section>}
        <section className="jx-sec jd-b-use"><div className="jm-w"><Hd t="구매 전에" />
          <dl>{USAGE.map(([q, a]) => <div key={q}><dt>{q}</dt><dd>{a}</dd></div>)}</dl>
          {X_assure}{X_prac}
          <button className="jd-b-more" onClick={() => go('guide')}>이용 안내 전체 보기 <ChevronRight size={18} /></button></div></section>
        {X_buybar}
      </div>
    );
  }

  /* 12/20 — A안 · C안이 같은 조각을 다르게 배치합니다(C안: renderDetailC) */
  const X_rng = (
    <>
          {/* 음역 — 파트마다 가장 낮은 음 ~ 높은 음. 성가대가 ‘우리가 부를 수 있나’를 먼저 봅니다 (P-10) */}
          {(p.range || []).length > 0 && (
            <div className="jm-rng">
              <div className="jm-rng-h">
                <b>파트별 음역대</b>
                <span><i className="jm-rng-c" /> 가온 도(C4) <i className="jm-rng-key" /> 높은 편</span>
              </div>
              {p.range.map(([k, lo, hi]) => {
                const a = midiOf(lo), z = midiOf(hi), span = RNG_HI - RNG_LO;
                const high = isHigh(k, hi);
                return (
                  <div className="jm-rng-r" key={k}>
                    <span className="jm-rng-p">{partName(k)}</span>
                    <span className="jm-rng-bar" aria-hidden="true">
                      <i style={{ left: `${((a - RNG_LO) / span) * 100}%`, width: `${((z - a) / span) * 100}%` }}
                        data-high={high ? '1' : '0'} />
                      <u style={{ left: `${((midiOf('C4') - RNG_LO) / span) * 100}%` }} />
                    </span>
                    <span className="jm-rng-v">{lo} ~ <b data-high={high ? '1' : '0'}>{hi}</b></span>
                  </div>
                );
              })}
            </div>
          )}
    </>
  );
  const X_bib = (
    <>
          {/* 성경 본문 — 관리자가 적어 둔 곡만. 설교 본문에 맞는 곡을 고르실 때 봅니다 (P-08) */}
          {(p.bible || []).length > 0 && (
            <div className="jm-bib">
              <span className="jm-bib-k"><BookOpen size={14} /> 성경 본문</span>
              <span className="jm-bib-v">
                {p.bible.map((b, i) => (
                  <span key={i}><b>{b.ref}</b><em>{BIBLE_REL[b.rel] || ''}</em></span>
                ))}
              </span>
            </div>
          )}
    </>
  );
  const X_ly = (
    <>
          {/* 가사 — 누구나 볼 수 있고, 산 분은 자막 프로그램용 TXT로 받습니다 (2026.11) */}
          {lyricsOf(p) && (
            <button className="jm-ly-open" onClick={() => setLyOpen(true)}>
              <FileText size={14} /> 가사 보기 <em>· 자막용 TXT {owned ? '받기' : '제공'}</em>
            </button>
          )}
          {lyOpen && <LyricsModal p={p} owned={owned} onClose={() => setLyOpen(false)}
            onBuy={() => { setLyOpen(false); onBuy(p, Math.max(20, minQty(p))); }} />}
          <p className="jm-dt-sku">상품 코드 {p.code} · 형식 PDF(구매자 정보 표기){lyricsOf(p) ? ' · 가사 TXT' : ''}</p>

    </>
  );
  const X_buy = (
    <>
          <div className="jm-buy">
            <div className="jm-buy-h">
              <span>몇 부가 필요하신가요?</span>
              <b>단원 수만큼 선택하세요</b>
            </div>
            <div className="jm-buy-qty">
              <span className="jm-qty">
                <button onClick={() => setQty(Math.max(minQty(p), qty - 1))} disabled={qty <= minQty(p)} aria-label="줄이기">
                  <Minus size={13} />
                </button>
                <span>{qty}</span>
                <button onClick={() => setQty(qty + 1)} aria-label="늘리기"><Plus size={13} /></button>
              </span>
              <div className="jm-buy-presets">
                {[10, 20, 30, 40].filter((n) => n >= minQty(p)).map((n) => (
                  <button key={n} data-on={qty === n ? '1' : '0'} onClick={() => setQty(n)}>{n}부</button>
                ))}
              </div>
            </div>
            {minQty(p) > 1 && (
              <p className="jm-buy-min">
                <AlertTriangle size={13} />
                이 곡은 <b>{minQty(p)}부부터</b> 구매하실 수 있습니다.
              </p>
            )}
            <p className="jm-buy-note">
              PDF는 한 개지만, 인쇄 권한이 {qty}부로 기록됩니다.
              악보 상단에 <b>{user ? `${user.name}님 ${qty}부 구매` : `구매자명 ${qty}부 구매`}</b>라고 인쇄됩니다.
            </p>
            <div className="jm-buy-total">
              <span>{won(p.price)} × {qty}부</span>
              <b>{won(p.price * qty)}</b>
            </div>
            {/* 12/22 — 담은 뒤 안내는 알림 하나로(전: 이 자리 상자 + 아래 알림이 함께 떴고 구매 버튼이 사라졌음) */}
            {(
              <div className="jm-acts">
                <button className="jm-bt jm-bt-main" onClick={() => onBuy(p, qty)}>바로 구매</button>
                <button className="jm-bt" onClick={() => { const m = onAdd(p, qty); onToast && onToast({ msg: m, act: '장바구니 보기', to: 'cart' }); }}>장바구니</button>
                <WishButton p={p} className="jm-bt jm-bt-icon jm-wish-dt" size={17} />
              </div>
            )}
          </div>

    </>
  );
  const X_assure = (
    <>
          <ul className="jm-assure">
            <li><Check size={13} /> 결제 즉시 다운로드 — 배송 대기 없음</li>
            <li><Check size={13} /> <span>구입하신 부수만큼 <b>인쇄</b>해 사용하실 수 있습니다</span></li>
            <li><Check size={13} /> 다운로드 전이라면 7일 이내 전액 환불</li>
          </ul>

    </>
  );
  const X_prac = (
    <>
          {/* 파트연습실 — Pepper는 파트 연습음원을 따로 팔지만,
              중앙아트는 파트연습실을 이미 운영합니다. 산 곡에서 바로 넘어가게 합니다 (2026.11) */}
          {practiceUrl(p) && (
            <a className="jm-prac" href={practiceUrl(p)} target="_blank" rel="noopener noreferrer">
              <span className="jm-prac-i"><Headphones size={17} /></span>
              <span className="jm-prac-t">
                <b>파트연습실에서 이 곡 연습하기</b>
                <em>{PRACTICE_PARTS.join(' · ')} — 단원들에게 이 주소를 보내 주세요</em>
              </span>
              <span className="jm-prac-a" aria-hidden="true">↗</span>
            </a>
          )}
    </>
  );
  const X_buybar = (
    <>
      {/* 따라붙는 구매 띠 — 구매 칸이 화면을 벗어나면 모든 너비에서 나옵니다 */}
      <div className="jm-buybar" data-on={bar ? '1' : '0'} aria-hidden={!bar}>
        <div className="jm-buybar-in">
          <div className="jm-buybar-n"><b>{p.title}</b><span>{lineKo(p)}</span></div>
          <div className="jm-buybar-q">
            <button onClick={() => setQty((v) => Math.max(minQty(p), v - 1))}
              disabled={qty <= minQty(p)} aria-label="부수 줄이기">−</button>
            <b>{qty}부</b>
            <button onClick={() => setQty((v) => Math.min(999, v + 1))} aria-label="부수 늘리기">＋</button>
          </div>
          <span className="jm-buybar-t">{won(p.price * qty)}</span>
          {/* 아래 고정 막대에서 담으면 위쪽 안내는 화면 밖이라 안 보입니다 — 알림으로 알립니다 */}
          <button className="jm-bt jm-buybar-cart" onClick={() => { const m = onAdd(p, qty); onToast && onToast({ msg: m, act: '장바구니 보기', to: 'cart' }); }}
            aria-label="장바구니에 담기"><ShoppingCart size={20} /><span>장바구니</span></button>
          <button className="jm-bt jm-bt-main jm-buybar-go" onClick={() => onBuy(p, qty)}><i>{won(p.price * qty)}</i>바로 구매</button>
        </div>
      </div>

    </>
  );
  if (skin === 'c') return renderDetailC();
  return skin === 'b' ? renderDetailB() : renderDetailA();
}

function Cart({ cart, setQty, remove, go, onOrder }) {
  /* 12/22 — 표 → 목록 + 따라오는 합계. 성가대는 모든 곡을 같은 인원수로 사므로 부수를 한 번에 맞춥니다.
     기록: 전에는 표(상품정보 · 인쇄 부수 · 합계 · 선택), 부수는 ±1로만, 합계는 표 아래 */
  const total = cart.reduce((s, i) => s + i.p.price * i.qty, 0);
  const copies = cart.reduce((a, i) => a + i.qty, 0);
  const [all, setAll] = useState(() => choirGet() || (cart[0] && cart[0].qty) || 20);
  const applyAll = () => { choirSet(all); cart.forEach((i) => setQty(i.p.id, Math.max(minQty(i.p), all))); };
  return (
    <div className="jm-w jm-page">
      <div className="jm-crumb"><button onClick={() => go('home')}>홈</button> <span>·</span> 장바구니</div>
      <div className="jm-ttl"><h2>장바구니</h2></div>
      {cart.length === 0 ? (
        <div className="jm-blank">
          장바구니가 비어 있습니다.<br />
          <button onClick={() => go('list')}>디지털 악보 둘러보기</button>
        </div>
      ) : (
        <div className="jo">
          <div>
            {cart.length > 1 && (
              <div className="jo-bulk">
                <div><b>모든 곡을 같은 부수로</b><span className="jo-bulk-d">성가대 인원수를 넣으면 한 번에 맞춰집니다</span></div>
                <div className="jo-bulk-c"><QtyBox value={all} onChange={setAll} label="모든 곡 부수" /><button onClick={applyAll}>적용</button></div>
              </div>
            )}
            <ul className="jo-list">
              {cart.map((i) => (
                <li key={i.p.id}>
                  <button className="jo-th" onClick={() => go('detail', i.p.id)} tabIndex={-1} aria-hidden="true"><SongThumb p={i.p} w={52} mini /></button>
                  <div className="jo-tx">
                    <button onClick={() => go('detail', i.p.id)}>{i.p.title}</button>
                    <span>{voiceKo(i.p.voice)}, {bookName(i.p)}</span>
                    <span>1부 {won(i.p.price)}{minQty(i.p) > 1 ? `, ${minQty(i.p)}부부터` : ''}</span>
                  </div>
                  <QtyBox value={i.qty} min={minQty(i.p)} onChange={(q) => setQty(i.p.id, q)} label={`${i.p.title} 인쇄 부수`} />
                  <strong>{won(i.p.price * i.qty)}</strong>
                  <button className="jo-del" onClick={() => remove(i.p.id)} aria-label={`${i.p.title} 빼기`}><X size={17} /></button>
                </li>
              ))}
            </ul>
          </div>
          <aside className="jo-side">
            <dl><div><dt>곡</dt><dd>{cart.length}곡</dd></div><div><dt>인쇄 부수</dt><dd>{copies}부</dd></div></dl>
            <div className="jo-tot"><span>결제 예정 금액</span><b>{won(total)}</b></div>
            <button className="jm-bt jm-bt-main" onClick={onOrder}>주문하기</button>
            <button className="jo-more" onClick={() => go('list')}>계속 쇼핑하기</button>
            <p className="jo-note">인쇄 부수는 인쇄해서 나눠 줄 수 있는 매수입니다. PDF는 곡마다 한 개를 받습니다.</p>
          </aside>
        </div>
      )}
    </div>
  );
}

function Cafe24Login({ onOk, onCancel, linked }) {
  const [id, setId] = useState(''); const [pw, setPw] = useState('');
  const [doc, setDoc] = useState(null); const [note, setNote] = useState('');
  const [keep, setKeep] = useState(true); const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false); const ref = useRef(null);
  const [step, setStep] = useState('login');
  const [agree, setAgree] = useState({ terms: false, privacy: false, license: false });
  const allAgreed = agree.terms && agree.privacy && agree.license;
  useEffect(() => { ref.current?.focus(); }, []);

  function submit() {
    if (!id.trim() || !pw.trim()) { setErr('아이디와 비밀번호를 입력해 주세요.'); return; }
    if (id.trim() !== TEST_ID || pw !== TEST_PW) {
      setErr('아이디 또는 비밀번호가 일치하지 않습니다.'); return;
    }
    setErr(''); setBusy(true);
    /* 동의는 처음 연결할 때 한 번만 받습니다. 이미 연결된 계정은 바로 돌아갑니다 */
    setTimeout(() => {
      setBusy(false);
      if (linked) onOk({ id: TEST_ID, name: '김도윤' }); else setStep('agree');
    }, 900);
  }
  function fill() { setId(TEST_ID); setPw(TEST_PW); setErr(''); }

  return (
    <div className="c2">
      {/* 기존 쇼핑몰(joongangart.co.kr)의 페이지입니다 */}
      <header className="c2-hd">
        <div className="c2-hd-in">
          <span className="c2-brand">
            <Logo size={26} ci />
            <b>중앙아트 J&amp;A MUSIC</b>
          </span>
          <button className="c2-back" onClick={onCancel}>
            <ChevronLeft size={14} /> 악보 사이트로 돌아가기
          </button>
        </div>
      </header>

      {step === 'agree' ? (
        <div className="c2-body">
          <div className="c2-from">
            처음 이용하시는 서비스입니다. 아래 내용에 동의하시면 연동이 완료됩니다.
          </div>

          <h1 className="c2-h">디지털 악보 서비스 연동</h1>
          <p className="c2-sub">
            중앙아트 쇼핑몰 계정으로 디지털 악보 사이트를 이용하시게 됩니다.
            아래 동의는 <b>처음 한 번만</b> 받습니다.
          </p>

          <div className="c2-give">
            <b>전달되는 정보</b>
            <div><span>이름</span><em>김도윤</em></div>
            <div><span>이메일</span><em>{TEST_ID}</em></div>
            <p>주문 내역, 결제 정보, 배송지는 전달되지 않습니다.</p>
          </div>

          <button className="c2-all" data-on={allAgreed ? '1' : '0'}
            onClick={() => setAgree({ terms: !allAgreed, privacy: !allAgreed, license: !allAgreed })}>
            <i>{allAgreed && <Check size={12} />}</i>
            <b>아래 내용에 모두 동의합니다</b>
          </button>

          <div className="c2-agrees">
            {[
              ['terms', '디지털 악보 서비스 이용약관', '서비스 이용 조건과 절차'],
              ['privacy', '개인정보 수집·이용 동의', '이름·이메일을 악보 발급과 주문 확인에 사용'],
              ['license', '악보 이용 범위 확인', '구입한 부수만큼 인쇄 · 받은 파일을 남에게 넘기지 않기'],
            ].map(([k, t, d]) => (
              <div className="c2-agree" key={k}>
                <button data-on={agree[k] ? '1' : '0'}
                  onClick={() => setAgree({ ...agree, [k]: !agree[k] })}>
                  <i>{agree[k] && <Check size={11} />}</i>
                  <span><b>[필수] {t}</b><em>{d}</em></span>
                </button>
                <button className="c2-view" onClick={() => setDoc(k)}>보기</button>
              </div>
            ))}
          </div>

          <button className="c2-go" disabled={!allAgreed}
            onClick={() => onOk({ id: TEST_ID, name: '김도윤' })}>
            동의하고 시작하기
          </button>
          {!allAgreed && (
            <p className="c2-need">필수 항목에 모두 동의하셔야 이용하실 수 있습니다.</p>
          )}
          <button className="c2-cancel" onClick={onCancel}>동의하지 않고 돌아가기</button>
        </div>
      ) : (
      <div className="c2-body">
        <div className="c2-from">
          디지털 악보 사이트에서 이동하셨습니다. 로그인하시면 자동으로 돌아갑니다.
        </div>

        <h1 className="c2-h">로그인</h1>
        <p className="c2-sub">중앙아트 쇼핑몰 계정을 그대로 사용하시면 됩니다.</p>

        <label className="c2-lb" htmlFor="cid">아이디</label>
        <input id="cid" ref={ref} className="c2-in" value={id} placeholder="아이디 (이메일)"
          onChange={(e) => setId(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && submit()} />
        <label className="c2-lb" htmlFor="cpw">비밀번호</label>
        <input id="cpw" className="c2-in" type="password" value={pw} placeholder="비밀번호"
          onChange={(e) => setPw(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && submit()} />
        {err && <div className="c2-err">{err}</div>}

        <button className="c2-keep" data-on={keep ? '1' : '0'} onClick={() => setKeep(!keep)}>
          <span className="c2-kb">{keep && <Check size={9} />}</span> 로그인 상태 유지
        </button>
        <button className="c2-go" onClick={submit} disabled={busy}>
          {busy ? '확인 중…' : '로그인'}
        </button>

        {/* 계정은 쇼핑몰 것이므로 찾기 · 가입은 쇼핑몰 페이지에서 합니다 */}
        <div className="c2-links">
          <button onClick={() => setNote('아이디 찾기')}>아이디 찾기</button><i />
          <button onClick={() => setNote('비밀번호 찾기')}>비밀번호 찾기</button><i />
          <button onClick={() => setNote('회원가입')}>회원가입</button>
        </div>
        {note && (
          <div className="c2-note" role="status">
            <b>{note}</b>{note === '회원가입' ? '은' : '는'} 중앙아트 쇼핑몰(joongangart.co.kr)에서 진행됩니다.
            {note === '회원가입' ? ' 가입하신 계정으로 이 사이트에 바로 로그인하실 수 있습니다.' : ' 완료 후 이 화면으로 돌아와 로그인해 주세요.'}
            <span>실제 서비스에서는 쇼핑몰의 해당 페이지가 새 창으로 열립니다.</span>
          </div>
        )}

        <div className="c2-scope">
          로그인하시면 <b>이름과 이메일</b>이 디지털 악보 사이트로 전달됩니다.
          쇼핑몰의 주문 내역과 결제 정보는 전달되지 않습니다.
        </div>

        <div className="c2-test">
          <b>시연용 테스트 계정</b>{' '}
          아이디 {TEST_ID} · 비밀번호 {TEST_PW}
          <button onClick={fill}>자동 입력</button>
        </div>

        <button className="c2-cancel" onClick={onCancel}>로그인하지 않고 돌아가기</button>
      </div>
      )}

      {doc && (
        <div className="c2-doc-veil" onClick={() => setDoc(null)}>
          <div className="c2-doc" role="dialog" aria-modal="true" aria-label={CONSENT_DOCS[doc].t}
            onClick={(e) => e.stopPropagation()}>
            <div className="c2-doc-h">
              <div><b>{CONSENT_DOCS[doc].t}</b><span>{CONSENT_DOCS[doc].v}</span></div>
              <button onClick={() => setDoc(null)} aria-label="닫기"><X size={16} /></button>
            </div>
            <ol>{CONSENT_DOCS[doc].body.map((x) => <li key={x}>{x}</li>)}</ol>
            <button className="c2-go" onClick={() => { setAgree((a) => ({ ...a, [doc]: true })); setDoc(null); }}>
              확인하고 동의
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ── 내 정보 · 연동 관리 (C-06) ──
   이름 · 이메일은 쇼핑몰 계정에서 옵니다. 여기서는 바꾸지 않고, 바꾸는 곳을 알려드립니다.
   연동 해제는 동의 철회입니다. 언제든 할 수 있어야 합니다(개인정보보호법). */
function MyInfo({ user, linkedAt, go, onUnlink, onLogin }) {
  const [ask, setAsk] = useState(false); const [ok, setOk] = useState(false);
  const [doc, setDoc] = useState(null); const [note, setNote] = useState(false);
  if (!user) {
    return (
      <div className="jm-w jm-page">
        <div className="jm-ttl"><h2>내 정보</h2></div>
        <div className="jm-empty">
          <b>로그인하시면 내 정보를 보실 수 있습니다</b>
          <span>중앙아트 쇼핑몰 계정으로 로그인해 주세요.</span>
          <button className="jm-bt jm-bt-main" onClick={onLogin}>로그인하기</button>
        </div>
      </div>
    );
  }
  const d = linkedAt || nowDate();
  const day = `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
  return (
    <div className="jm-w jm-page jm-me">
      <div className="jm-crumb"><button onClick={() => go('home')}>홈</button> <span>·</span> 내 정보</div>
      <div className="jm-ttl">
        <h2>내 정보</h2>
        <p>이 사이트는 중앙아트 쇼핑몰 계정으로 이용하고 있습니다.</p>
      </div>

      <div className="jm-me-grid">
        <section className="jm-me-card">
          <h3>계정</h3>
          <dl>
            <dt>이름</dt><dd>{user.name}</dd>
            <dt>이메일</dt><dd>{user.id}</dd>
            <dt>연결된 계정</dt><dd>중앙아트 쇼핑몰 <em>joongangart.co.kr</em></dd>
            <dt>연결한 날</dt><dd>{day}</dd>
          </dl>
          <p className="jm-me-hint">이름과 이메일은 쇼핑몰 회원정보에서 바꾸실 수 있고, 다음 로그인 때 이곳에 반영됩니다.</p>
          <button className="jm-bt jm-bt-sm" onClick={() => setNote(true)}>쇼핑몰 회원정보 수정</button>
          {note && <p className="jm-me-note" role="status">실제 서비스에서는 쇼핑몰의 회원정보 수정 페이지가 새 창으로 열립니다.</p>}
        </section>

        <section className="jm-me-card">
          <h3>동의 내역</h3>
          <table className="jm-me-tb">
            <tbody>
              {['terms', 'privacy', 'license'].map((k) => (
                <tr key={k}>
                  <td><b>{CONSENT_DOCS[k].t}</b><span>{CONSENT_DOCS[k].v} · {day} 동의</span></td>
                  <td><button className="c2-view" onClick={() => setDoc(k)}>보기</button></td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="jm-me-hint">구입하신 악보 파일의 모든 면 상단에 성함과 주문번호가 표기됩니다.</p>
        </section>
      </div>

      <section className="jm-me-card jm-me-out">
        <h3>연동 해제</h3>
        <p>더 이상 이용하지 않으시면 연동을 해제하실 수 있습니다. 해제하면 동의가 철회되고 이 사이트에서 받은 이름 · 이메일을 지웁니다.</p>
        <ul>
          <li>내 악보함과 주문 내역을 볼 수 없게 됩니다. 필요한 악보는 미리 다운로드해 두세요.</li>
          <li>계약 · 결제 기록은 전자상거래법에 따라 5년간 따로 보관한 뒤 지웁니다.</li>
          <li>쇼핑몰 계정은 그대로 남습니다. 쇼핑몰 탈퇴는 쇼핑몰에서 하셔야 합니다.</li>
        </ul>
        {!ask ? (
          <button className="jm-bt jm-bt-sm jm-me-danger" onClick={() => setAsk(true)}>연동 해제</button>
        ) : (
          <div className="jm-me-confirm">
            <button className="c2-keep" data-on={ok ? '1' : '0'} onClick={() => setOk(!ok)}>
              <span className="c2-kb">{ok && <Check size={9} />}</span> 위 내용을 확인했습니다
            </button>
            <div className="jm-me-acts">
              <button className="jm-bt jm-bt-sm" onClick={() => { setAsk(false); setOk(false); }}>취소</button>
              <button className="jm-bt jm-bt-main jm-bt-sm jm-me-danger-go" disabled={!ok} onClick={onUnlink}>연동 해제하기</button>
            </div>
          </div>
        )}
      </section>

      {doc && (
        <div className="c2-doc-veil" onClick={() => setDoc(null)}>
          <div className="c2-doc" role="dialog" aria-modal="true" aria-label={CONSENT_DOCS[doc].t}
            onClick={(e) => e.stopPropagation()}>
            <div className="c2-doc-h">
              <div><b>{CONSENT_DOCS[doc].t}</b><span>{CONSENT_DOCS[doc].v}</span></div>
              <button onClick={() => setDoc(null)} aria-label="닫기"><X size={16} /></button>
            </div>
            <ol>{CONSENT_DOCS[doc].body.map((x) => <li key={x}>{x}</li>)}</ol>
          </div>
        </div>
      )}
    </div>
  );
}

function Order({ items, user, onPay, go }) {
  const [copyOk, setCopyOk] = useState(false);
  const [pay, setPay] = useState('신용·체크카드');
  const [ok, setOk] = useState(false);
  const total = items.reduce((s, i) => s + i.p.price * i.qty, 0);
  return (
    <div className="jm-w jm-page">
      <div className="jm-crumb"><button onClick={() => go('home')}>홈</button> <span>·</span> 주문서 작성</div>
      <div className="jm-ttl"><h2>주문서 작성</h2></div>
      <div className="jm-steps"><span>01 장바구니</span><span>›</span><b>02 주문서 작성</b><span>›</span><span>03 주문 완료</span></div>

      <div className="jo"><div>
      <div className="jm-sec">주문 상품</div>
      <ul className="jo-list is-read">
        {items.map((i) => (
          <li key={i.p.id}>
            <span className="jo-th"><SongThumb p={i.p} w={44} mini /></span>
            <div className="jo-tx"><b>{i.p.title}</b><span>{voiceKo(i.p.voice)}, {bookName(i.p)}</span></div>
            <em>{i.qty}부</em>
            <strong>{won(i.p.price * i.qty)}</strong>
          </li>
        ))}
      </ul>

      <div className="jm-sec">주문자 정보</div>
      <table className="jm-ftb">
        <tbody>
          <tr><th>이름</th><td>{user?.name}</td></tr>
          <tr><th>아이디</th><td>{user?.id}</td></tr>
          <tr><th>이메일</th><td>{user?.id}</td></tr>
        </tbody>
      </table>
      <p className="jm-hint">중앙아트 쇼핑몰 계정에서 가져온 정보입니다. 별도로 입력하실 항목이 없습니다.</p>

      <div className="jm-sec">결제 수단</div>
      <div className="jm-pays">
        {PAYS.map((m) => (
          <button key={m} className="jm-pay" data-on={pay === m ? '1' : '0'} onClick={() => setPay(m)}>
            <span className="jm-rd" /><PayIc k={PAY_KEY[m]} size={24} />{m}
          </button>
        ))}
      </div>
      <p className="jm-hint">다음 단계에서 {pay} 결제창이 열립니다.</p>

      {/* 저작권 고지 — 약관 목록에 묻히지 않도록 독립된 자리에 둡니다 */}
      <div className="jm-copy">
        <div className="jm-copy-b">
          <span className="jm-copy-ic"><Lock size={20} /></span>
          <div className="jm-copy-tx">
            <p>
              본 악보는 <b>㈜중앙아트 제이앤에이뮤직</b>이 복제 및 전송 등을 할 권리를 가지고 있는
              저작물로서, 구입하신 <b>인쇄 부수 범위 안에서만</b> 인쇄하여 사용하실 수 있습니다.
            </p>
            <p>
              <b>PDF 파일 자체를 다른 분께 전달하거나</b> 단체 대화방·메일·클라우드에 올리는 행위,
              무단 복제·전송·2차적 저작물 작성 등의 방법으로 침해할 경우
              <b> 저작권법에 의하여 형사 처벌될 수 있습니다.</b>
            </p>
            <p className="jm-copy-mark">
              다운로드하시는 악보에는 <b>주문번호와 구매자 성함이 표기</b>되어,
              유출 시 출처를 확인할 수 있습니다.
            </p>
          </div>
        </div>
        <button className="jm-copy-ck" data-on={copyOk ? '1' : '0'} onClick={() => setCopyOk(!copyOk)}
          aria-pressed={copyOk}>
          <span>상기 내용을 확인하였습니다. <em>(필수)</em></span>
          <i>{copyOk && <Check size={14} strokeWidth={3} />}</i>
        </button>
      </div>

      <button className="jm-agree" data-on={ok ? '1' : '0'} onClick={() => setOk(!ok)}>
        <span className="jm-ck">{ok && <Check size={10} />}</span>
        <span>
          <b>[필수]</b> 디지털 악보는 다운로드하는 순간 상품이 제공된 것으로 보아 청약철회가 제한됩니다.
          다운로드 전이라면 결제일로부터 7일 이내에 취소하실 수 있습니다.
        </span>
      </button>

      </div>
      <aside className="jo-side">
        <dl><div><dt>곡</dt><dd>{items.length}곡</dd></div><div><dt>인쇄 부수</dt><dd>{items.reduce((a, i) => a + i.qty, 0)}부</dd></div>
          <div><dt>결제 수단</dt><dd>{pay}</dd></div></dl>
        <div className="jo-tot"><span>결제 금액</span><b>{won(total)}</b></div>
        <button className="jm-bt jm-bt-main" disabled={!ok || !copyOk} onClick={() => onPay(pay)}>{won(total)} 결제하기</button>
        {!(ok && copyOk) && (
          <p className="jo-need">
            {!copyOk && !ok ? '저작권 안내 확인과 청약철회 동의가 모두 필요합니다.'
              : !copyOk ? '저작권 안내를 확인해 주세요.'
              : '청약철회 안내에 동의하시면 결제가 진행됩니다.'}
          </p>
        )}
      </aside>
      </div>
    </div>
  );
}

function Done({ order, go }) {
  return (
    <div className="jm-w jm-page">
      <div className="jm-crumb"><button onClick={() => go('home')}>홈</button> <span>·</span> 주문 완료</div>
      <div className="jm-ttl"><h2>주문 완료</h2></div>
      <div className="jm-steps"><span>01 장바구니</span><span>›</span><span>02 주문서 작성</span><span>›</span><b>03 주문 완료</b></div>
      <div className="jm-done">
        <div className="jm-done-i"><Check size={20} /></div>
        <h3>주문이 정상적으로 완료되었습니다</h3>
        <p>주문번호 {order.no} · 내 악보함에서 바로 다운로드하실 수 있습니다.</p>
      </div>
      <table className="jm-otb">
        <thead>
          <tr>
            <th style={{ textAlign: 'left', paddingLeft: 10 }}>상품정보</th>
            <th className="jm-c" style={{ width: 90 }}>수량</th>
            <th className="jm-r" style={{ width: 130 }}>합계</th>
          </tr>
        </thead>
        <tbody>
          {order.items.map((i) => (
            <tr key={i.p.id}>
              <td>
                <div className="jm-mini">
                  <span className="jm-mth"><SongThumb p={i.p} w={46} mini /></span>
                  <span><div className="jm-mnm">{i.p.title}</div><div className="jm-msb">{i.p.book}</div></span>
                </div>
              </td>
              <td className="jm-c">{i.qty}부</td>
              <td className="jm-r" style={{ fontWeight: 700, color: '#222' }}>{won(i.p.price * i.qty)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="jm-sum"><span>결제금액</span><b>{won(order.total)}</b></div>
      <div className="jm-mid">
        <button className="jm-bt" onClick={() => go('list')}>계속 쇼핑하기</button>
        <button className="jm-bt jm-bt-main" onClick={() => go('library')}>내 악보함 가기</button>
      </div>
    </div>
  );
}

function Library({ rows, go, onDown, user, onLogin, dlSeq = {} }) {
  /* 묶어 받기 — 여러 곡을 한 PDF로. 성가대는 보통 한 주에 서너 곡을 함께 연습합니다. */
  const [pick, setPick] = useState([]);
  const key = (r) => r.no + '-' + r.p.id;
  const toggle = (r) => setPick((q) => (q.includes(key(r)) ? q.filter((x) => x !== key(r)) : [...q, key(r)]));
  const picked = rows.filter((r) => pick.includes(key(r)));
  const pickPages = picked.reduce((a, r) => a + r.p.pages, 0);
  return (
    <div className="jm-w jm-page">
      <div className="jm-crumb"><button onClick={() => go('home')}>홈</button> <span>·</span> 내 악보함</div>
      <div className="jm-ttl">
        <h2>내 악보함</h2>
        <p>구입하신 악보와 부수를 확인하실 수 있습니다.</p>
      </div>
      {/* 로그인하지 않은 분께 "없습니다"라고 하면 산 적이 없다는 뜻으로 읽힙니다.
          못 보는 이유가 로그인이라는 점을 먼저 알려드립니다. */}
      {!user ? (
        <div className="jm-empty">
          <b>로그인하시면 악보함이 열립니다</b>
          <span>중앙아트 쇼핑몰 계정으로 로그인해 주세요.</span>
          <button className="jm-bt jm-bt-main" onClick={onLogin}>로그인하기</button>
        </div>
      ) : rows.length === 0 ? (
        <div className="jm-blank">
          구매하신 디지털 악보가 없습니다.<br />
          <button onClick={() => go('list')}>디지털 악보 보러가기</button>
        </div>
      ) : (
        <>
          {/* 12/22 — 표 → 목록. 받은 뒤에만 횟수를 쓰고, 보조 링크는 다운로드 옆 한 줄로.
              기록: 줄마다 「아직 받지 않으셨습니다」가 반복됐고, 묶어 받기 막대는 늘 회색 버튼으로 떠 있었음 */}
          <div className="jl-top">
            <label><input type="checkbox" checked={rows.length > 0 && pick.length === rows.length}
              onChange={(e) => setPick(e.target.checked ? rows.map(key) : [])} /> 전체 선택</label>
            <span>두 곡 이상 고르면 한 파일로 묶어 받을 수 있습니다.</span>
          </div>
          <ul className="jl">
            {rows.map((r) => {
              const got = dlSeq[`${r.no}:${r.p.id}`];
              return (
                <li key={r.no + r.p.id} data-pick={pick.includes(key(r)) ? '1' : '0'}>
                  <input type="checkbox" aria-label={`${r.p.title} 고르기`} checked={pick.includes(key(r))} onChange={() => toggle(r)} />
                  <SongThumb p={r.p} w={52} mini />
                  <div className="jl-tx">
                    <button onClick={() => go('detail', r.p.id)}>{r.p.title}</button>
                    <span>{r.qty}부, {voiceKo(r.p.voice)}, {bookName(r.p)}</span>
                    <span>{r.at ? `${String(r.at).slice(0, 10).replace(/-/g, '. ')} 구입, ` : ''}주문 <span style={{ display: 'inline', whiteSpace: 'nowrap' }}>{r.no}</span></span>
                  </div>
                  <div className="jl-sub">
                    {practiceUrl(r.p) && <a href={practiceUrl(r.p)} target="_blank" rel="noopener noreferrer"><Headphones size={15} /> 파트연습</a>}
                    {lyricsOf(r.p) && (
                      <button onClick={() => (LIVE.on && r.itemId ? fetchFile(`/api/v1/library/items/${r.itemId}/lyrics.txt`) : saveText(`${r.p.title}.txt`, lyricsText([r.p])))}>
                        <FileText size={15} /> 가사 TXT
                      </button>
                    )}
                  </div>
                  <div className="jl-dl">
                    <button className="jm-bt jm-bt-main jm-bt-sm" onClick={() => onDown(r)}><Download size={15} /> 다운로드</button>
                    {got && <em>{got}번 받았습니다</em>}
                  </div>
                </li>
              );
            })}
          </ul>
          {picked.length > 1 && (
            <div className="jl-bar" role="status">
              <div><b>{picked.length}곡을 한 파일로</b><span>모두 {pickPages}면, 고른 순서대로 이어 붙입니다</span></div>
              <button className="jm-bt" onClick={() => onDown({ ...picked[0], merge: picked })}><FolderOpen size={16} /> 묶어서 다운로드</button>
            </div>
          )}
          <p className="jm-hint" style={{ marginTop: 16 }}>
파일을 잃어버리셨거나 다시 인쇄하실 때 이용하세요.
            PDF 파일을 다른 분께 전달하시거나 구입 부수를 넘겨 인쇄하시면 저작권 침해에 해당합니다.
          </p>
        </>
      )}
    </div>
  );
}

function DownModal({ r, onClose, onIssued, onError }) {
  const wm = { no: r.no, buyer: r.buyer, qty: r.qty, seq: r.seq };
  const list = r.merge && r.merge.length > 1 ? r.merge : null;   /* 묶어 받기 */
  /* 인쇄 · 다운로드에 들어갈 면을 한 줄로 폅니다.
     묶음이면 곡마다 그 곡의 부수로 워터마크를 따로 찍습니다 — 곡별로 산 부수가 다르기 때문입니다. */
  const sheets = (list || [r]).flatMap((x) => Array.from({ length: x.p.pages }, (_, i) => ({
    key: x.no + '-' + x.p.id + '-' + (i + 1),
    p: x.p, page: i + 1,
    wm: { no: x.no, buyer: x.buyer, qty: x.qty, seq: x.seq },
  })));
  const totalPages = sheets.length;
  const [making, setMaking] = useState(false);   /* 다운로드 — 서버가 사본을 만드는 동안 */
  const [pwCopied, setPwCopied] = useState(false);   /* 암호 복사 버튼 (12/19) */
  /* 수록 곡 목록 한 장은 보관용입니다. 25부를 인쇄하면 이 장도 25장이 나오므로,
     단원에게 나눠 줄 때는 빼실 수 있게 합니다 (2026.11). */
  const [cover, setCover] = useState(true);
  const printRef = useRef(null);   /* PDF로 옮길 인쇄용 면 */
  /* 칸타타 연주 때 자막을 같은 순서로 — 가사가 있는 곡만 한 TXT로 이어 줍니다 (2026.11) */
  const lyList = (list || []).map((x) => x.p).filter((x) => lyricsOf(x));
  const [withLy, setWithLy] = useState(true);
  const saveLy = () => { if (list && withLy && lyList.length) saveText(`가사_${lyList.length}곡.txt`, lyricsText(lyList)); };
  /* 서버가 있으면 — 서버가 워터마크 · 암호를 건 PDF를 만들어 10분짜리 주소로 줍니다. 발급 기록 · 회차도 서버에 남습니다 */
  const live = LIVE.on && (list || [r]).every((x) => x.itemId);
  const issue = async (kind) => {
    setMaking(true);
    try {
      const d = list
        ? await api('POST', '/api/v1/library/merge', { items: list.map((x) => x.itemId), cover, withLyrics: withLy, kind })
        : await api('POST', `/api/v1/library/items/${r.itemId}/issue`, { kind });
      fetchFile(d.url, kind === 'print');
      if (d.lyricsUrl) setTimeout(() => fetchFile(d.lyricsUrl), 600);
      onIssued?.(d);
    } catch (e) { onError?.(e.message); }
    setMaking(false);
  };
  return (
    <div className="jm-veil" onClick={onClose}>
      <div className="jm-md" onClick={(e) => e.stopPropagation()}>
        <div className="jm-md-h">
          <b>{list ? `${list.length}곡을 한 파일로 — 미리보기` : '다운로드할 악보 미리보기'}</b>
          <button onClick={onClose} aria-label="닫기"><X size={16} /></button>
        </div>
        <div className="jm-md-stage">
          <ScorePage p={r.p} page={1} wm={wm} />
        </div>
        {list && (
          <ol className="jm-md-list">
            {list.map((x, i) => (
              <li key={x.no + x.p.id}><i>{i + 1}</i>
                <b>{x.p.title}</b><em>{bookName(x.p)} · {x.p.pages}면 · {x.qty}부</em></li>
            ))}
          </ol>
        )}
        <ul className="jm-md-f">
          {list ? (
            <>
              <li><b>모두 {totalPages + (cover ? 1 : 0)}장</b> — 악보 {totalPages}면{cover && <>에 맨 앞 <b>수록 곡 목록</b> 한 장</>}입니다.</li>
              <li>고르신 <b>순서대로</b> 한 파일에 이어 붙고, <b>쪽번호는 곡마다 1면부터</b> 다시 시작합니다.</li>
              <li>곡마다 산 부수가 다르면, <b>그 곡의 면에는 그 곡의 부수</b>가 찍힙니다.</li>
            </>
          ) : (
            <>
              <li><b>모두 {r.p.pages}면</b>이고, <b>모든 면 상단</b>에 같은 표기가 인쇄됩니다.</li>
            </>
          )}
          <li>다운로드할 때마다 표기가 <b>새로 찍힌</b> PDF가 만들어집니다.</li>
          <li>구입하신 부수만큼 인쇄해 쓰시고, <b>파일 자체는 전달하지 말아</b> 주세요.</li>
        </ul>
        {list && (
          <label className="jm-md-opt">
            <input type="checkbox" checked={cover} onChange={(e) => setCover(e.target.checked)} />
            <span>
              <b>맨 앞에 수록 곡 목록 한 장 넣기</b>
              <em>단원에게 나눠 주실 때는 꺼 두세요 — 켜 두면 인쇄 부수만큼 이 장도 같이 나옵니다.</em>
            </span>
          </label>
        )}
        {list && lyList.length > 0 && (
          <label className="jm-md-opt">
            <input type="checkbox" checked={withLy} onChange={(e) => setWithLy(e.target.checked)} />
            <span>
              <b>가사 TXT도 함께 받기 · {lyList.length}곡</b>
              <em>고른 순서대로 한 파일에 이어 드립니다. 교회 자막 프로그램에 넣으면 칸타타 자막이 순서대로 만들어집니다.
                {lyList.length < list.length ? ` 가사가 아직 없는 ${list.length - lyList.length}곡은 빠집니다.` : ''}</em>
            </span>
          </label>
        )}
        {/* 파일 암호 — 받은 파일이 밖으로 새도 열리지 않게 합니다 (관리자 기본 설정 > PDF 보호) */}
        {/* 12/19 아이패드 점검 — 암호를 문장 속에서 꺼내 한 줄로 크게, 복사 버튼은 그 옆에. 상자도 다른 칸과 같은 좌우 여백 */}
        <div className="jm-md-pw">
          <b className="jm-md-pw-h"><Lock size={14} /> 이 파일에는 암호가 걸려 있습니다</b>
          <div className="jm-md-pw-row">
            <span className="jm-md-pw-k">여는 암호</span>
            <code>{pdfPwOf(r.no)}</code>
            <button type="button" className="jm-md-copy" onClick={() => {
              const pw = pdfPwOf(r.no);
              (navigator.clipboard?.writeText(pw) || Promise.reject()).then(() => setPwCopied(true), () => setPwCopied(false));
            }}>{pwCopied ? <><Check size={13} /> 복사했습니다</> : <><Copy size={13} /> 암호 복사</>}</button>
          </div>
          <p className="jm-md-pw-n">{pwCopied === 'auto'
            ? <><b>암호를 복사해 두었습니다</b> — 파일이 열리며 암호를 물으면 붙여 넣으세요(길게 누르기 · Ctrl+V · ⌘V).</>
            : <>주문마다 다릅니다. 내 악보함 · 주문 내역 · 주문 메일에서 언제든 다시 볼 수 있습니다. <b>PDF 다운로드</b>를 누르면 암호도 같이 복사됩니다.</>}</p>
        </div>
        {/* 카카오톡 · 앱 안 브라우저는 암호 PDF 저장 · 인쇄가 자주 안 됩니다 — 바깥 브라우저로 안내 (12/19 UX 검토) */}
        {/KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV/i.test(typeof navigator !== 'undefined' ? navigator.userAgent : '') && (
          <p className="jm-md-inapp"><AlertTriangle size={13} /> 카카오톡 · 앱 안에서는 파일 저장과 인쇄가 잘 안 될 수 있습니다. 오른쪽 위 메뉴에서 <b>다른 브라우저로 열기</b>(Chrome · Safari)를 눌러 주세요.</p>
        )}
        {/* 닫기는 오른쪽 위 ×로 — 받는 것은 ‘파일’이라 다운로드를 주 버튼으로 둡니다.
            실제 서비스에서 두 버튼은 다릅니다 —
            다운로드: 서버가 워터마크를 찍은 PDF를 만들어 '파일로' 내려보냅니다(저장됨).
            바로 인쇄: 같은 사본을 만들어 '인쇄 창'으로 바로 보냅니다(저장 안 됨).
            12/20부터 시안도 다운로드는 진짜 PDF 파일(여는 암호 걸림)을 다운로드합니다. 바로 인쇄만 인쇄 창. */}
        <div className="jm-md-acts">
          <button className="jm-bt" disabled={making} onClick={() => { if (live) { issue('print'); return; } saveLy(); window.print(); }}>
            <Printer size={15} /> 바로 인쇄
          </button>
          <button className="jm-bt jm-bt-main" disabled={making} onClick={() => {
            /* 12/21 — PDF 다운로드를 누르면 여는 암호를 클립보드에 같이 복사 — 파일이 열리며 암호를 물을 때 바로 붙여 넣게(외부 UX 검토).
               복사를 막는 브라우저면 조용히 넘어가고 위 「암호 복사」 버튼은 그대로 */
            try { navigator.clipboard?.writeText(pdfPwOf(r.no)).then(() => setPwCopied('auto'), () => {}); } catch (_) {}
            if (live) { issue('pdf'); return; }
            /* 12/20 — 서버 없는 시안도 진짜 PDF 파일(여는 암호 걸림)을 다운로드합니다. 기록: 전에는 인쇄 창(window.print)을 열었음 */
            setMaking(true); saveLy();
            const safe = (t) => String(t).replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, ' ').trim();
            const name = list ? `중앙아트_묶음악보_${list.length}곡_${r.no}.pdf` : `중앙아트_${safe(r.p.title)}_${r.no}.pdf`;
            const coverInfo = list && cover ? { title: `묶음 악보 ${list.length}곡`, sub: `${r.buyer}님 · 주문 ${[...new Set(list.map((x) => x.no))].join(' · ')}`,
              rows: list.map((x) => [x.p.title, `${x.p.pages}면 · ${x.qty}부`]),
              foot: ['쪽번호는 곡마다 1면부터 다시 시작합니다. 곡마다 구입하신 부수가 각 면 상단에 인쇄됩니다.', '구입하신 부수만큼 인쇄해 사용하시고, 파일 자체는 전달하지 말아 주세요.'] } : null;
            saveScorePdf({ root: printRef.current, password: pdfPwOf(r.no), filename: name, cover: coverInfo })
              .then(() => onIssued?.({ offline: true }), (e) => onError?.(e.message))
              .finally(() => setMaking(false));
          }}>
            {making ? <>악보를 만들고 있습니다…</> : <><Download size={15} /> PDF 다운로드</>}
          </button>
        </div>
        <p className="jm-md-demo">
          <b>실제 서비스에서 두 버튼은 다릅니다.</b> <b>PDF 다운로드</b>는 워터마크를 찍은 파일이
          다운로드 폴더에 <b>저장</b>되고, <b>바로 인쇄</b>는 저장하지 않고 인쇄 창만 엽니다.
          발급 기록과 회차는 <b>둘 다 똑같이</b> 남습니다.<br />
          시안에서도 <b>PDF 다운로드</b>를 누르면 여는 암호가 걸린 <b>PDF 파일</b>이 다운로드됩니다 — 파일을 열면 위의 암호를 묻습니다.
          (시안 파일은 악보를 그림으로 담아 글자 선택이 안 되고, 암호도 시연용 방식입니다. 실제 서비스는 서버가 더 강한 암호(AES-256)를 겁니다.)<br />
          <b>바로 인쇄</b>의 인쇄 창에서는 <b>‘머리글 및 바닥글’을 꺼 주세요.</b> 켜져 있으면 악보 위아래에 날짜와 인터넷 주소가 같이 찍힙니다.
        </p>
      </div>

      {/* 인쇄 전용 레이어 — 화면에는 나오지 않고 인쇄할 때만 나타납니다.
          워터마크는 1면이 아니라 모든 면에 찍힙니다. */}
      <div className="jm-print" aria-hidden="true" ref={printRef}>
        {/* 묶음 표지 — 맨 앞 한 장. 관리자 기본 설정 > 묶어 받기에서 끌 수 있습니다 */}
        {list && cover && (
          <div className="jm-print-pg">
            <div className="jm-mcov">
              <span className="jm-mcov-k">JOONGANG ART · DIGITAL SHEET MUSIC</span>
              <h1>묶음 악보 {list.length}곡</h1>
              <p className="jm-mcov-sub">{r.buyer}님 · 주문 {list.map((x) => x.no).filter((v, i, a) => a.indexOf(v) === i).join(' · ')}</p>
              <ol className="jm-mcov-l">
                {list.map((x, i) => (
                  <li key={x.no + x.p.id}>
                    <i>{String(i + 1).padStart(2, '0')}</i>
                    <b>{x.p.title}</b>
                    <em>{bookName(x.p)} · {x.p.voice}</em>
                    {/* 쪽번호는 곡마다 1부터 다시 시작하므로 통합 면 번호 대신 분량을 적습니다 */}
                    <span>{x.p.pages}면 · {x.qty}부</span>
                  </li>
                ))}
              </ol>
              <p className="jm-mcov-f">
                악보는 모두 {totalPages}면이고, <b>쪽번호는 곡마다 1면부터</b> 다시 시작합니다.
                곡마다 구입하신 부수가 각 면 상단에 인쇄됩니다.<br />
                구입하신 부수만큼 인쇄해 사용하시고, 파일 자체는 전달하지 말아 주세요.<br />
                이 목록 장은 보관용입니다 — 단원에게 나눠 주실 때는 빼고 인쇄하셔도 됩니다.
              </p>
            </div>
          </div>
        )}
        {sheets.map((sh) => (
          <div className="jm-print-pg" key={sh.key}>
            <ScorePage p={sh.p} page={sh.page} wm={sh.wm} />
          </div>
        ))}
      </div>
    </div>
  );
}

function Footer({ go }) {
  const [ntab, setNtab] = useState('상품문의');
  /* 약관 · 정책은 이 사이트 문서를 그대로 띄웁니다 — 기존 쇼핑몰 약관이 아닙니다 */
  const [doc, setDoc] = useState(null);
  const board = SHOP_LINK[(NOTICE_TABS.find(([t]) => t === ntab) || [, 'notice'])[1]];
  return (
    <div className="jm-ft">
      <div className="jm-ft-mark">
        <span>JOONGANG ART</span>
        <em>DIGITAL SHEET MUSIC · SINCE 1985</em>
      </div>
      <div className="jm-ft-hex" />
      <div className="jm-ft-in">
        <div className="jm-ft-col">
          <h4>CS CENTER</h4>
          <a className="jm-cs jm-cs-a" href={`tel:${SITE_INFO.tel.replace(/[^0-9]/g, '')}`}>{SITE_INFO.tel}</a>
          <div className="jm-cs-l">FAX</div>
          <div className="jm-cs">{SITE_INFO.fax}</div>
          <div className="jm-hr" />
          <div className="jm-ft-sm">{SITE_INFO.hours}</div>
          {/* 입금 계좌 · 인터넷뱅킹 바로가기는 뺐습니다(12/19 UX 검토) — 디지털 악보몰은 무통장 입금을 받지 않아 오입금이 생길 수 있고,
              목록에 없어진 은행(조흥 · 한미 · 외환)도 있었습니다. 실물 곡집 쇼핑몰(카페24) 푸터에는 그대로 둡니다. 전: BANK 계좌 4개 + 은행 17곳 */}
        </div>

        <div className="jm-ft-col">
          <h4>GUIDE</h4>
          {/* 기존 쇼핑몰 게시판으로 — 디지털 악보는 배송이 없어 ‘배송조회’ 자리는 내 악보함으로 바꿨습니다 */}
          {/* 게시판은 기존 쇼핑몰(새 창), 주문 · 악보함은 이 사이트 — 어디로 가는지 묶음으로 구분합니다 */}
          <div className="jm-gset">
            <span className="jm-gcap">중앙아트 쇼핑몰 <em>↗</em></span>
            <div className="jm-gicons">
              {[
                [<Mic size={16} />, '공지사항', SHOP_LINK.notice],
                [<HelpCircle size={16} />, '문의하기', SHOP_LINK.qna],
                [<Camera size={16} />, '사용후기', SHOP_LINK.review],
              ].map(([ic, nm, href]) => (
                <a key={nm} href={href} target="_blank" rel="noopener noreferrer"><i>{ic}</i><b>{nm}</b></a>
              ))}
            </div>
          </div>
          <div className="jm-gset">
            <span className="jm-gcap">내 악보</span>
            <div className="jm-gicons">
              <button onClick={() => go('orders')}><i><Receipt size={16} /></i><b>주문 내역</b></button>
              <button onClick={() => go('library')}><i><FolderOpen size={16} /></i><b>내 악보함</b></button>
            </div>
          </div>
          <h4 style={{ marginTop: 26 }}>NOTICE</h4>
          <div className="jm-ntabs">
            {NOTICE_TABS.map(([t]) => (
              <button key={t} data-on={ntab === t ? '1' : '0'} onClick={() => setNtab(t)}>{t}</button>
            ))}
            <a href={board} target="_blank" rel="noopener noreferrer" className="jm-nmore">전체 보기 →</a>
          </div>
          <ul className="jm-nlist">
            {NOTICES.map(([t, d]) => (
              <li key={t}>
                <a href={board} target="_blank" rel="noopener noreferrer">· {t}</a>
                <span>{d}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="jm-ft-col">
          <h4>INTRODUCE</h4>
          {/* 약관 · 정책 · 이용안내는 이 사이트 문서입니다(디지털 악보 기준).
              회사 소개만 기존 쇼핑몰 페이지를 그대로 씁니다. */}
          <div className="jm-ilinks">
            <button onClick={() => go('home')}>HOME</button>
            <a href={SHOP_LINK.company} target="_blank" rel="noopener noreferrer">COMPANY <em>↗</em></a>
            <button onClick={() => setDoc('terms')}>AGREEMENT</button>
            <button onClick={() => setDoc('privacy')} data-on="1">PRIVACY</button>
            <button onClick={() => setDoc('license')}>LICENSE</button>
            <button onClick={() => go('guide')}>GUIDE</button>
          </div>
          <p className="jm-ihint">AGREEMENT · PRIVACY · LICENSE는 <b>디지털 악보 전용 문서</b>입니다.</p>
        </div>

        <div className="jm-ft-col">
          <button className="jm-ft-up" aria-label="맨 위로" title="맨 위로" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}><ChevronUp size={20} /></button>
          <h4>COMPANY</h4>
          <div className="jm-co">
            COMPANY : {SITE_INFO.company} <span style={{ whiteSpace: 'nowrap' }}>CEO : {SITE_INFO.ceo}</span><br />
            COMPANY REG.NO : [{SITE_INFO.bizNo}]<br />
            <span style={{ whiteSpace: 'nowrap' }}>NETWORK REG.NO : {SITE_INFO.mailOrderNo}{' '}
            <a href={SHOP_LINK.biz} target="_blank" rel="noopener noreferrer">사업자정보확인</a></span><br />
            WEB MASTER : {SITE_INFO.webmaster} / <a href={`mailto:${SITE_INFO.csEmail}`}><em>{SITE_INFO.csEmail}</em></a><br />
            개인정보 보호책임자 : {SITE_INFO.privacyOfficer}<br />
            ADDRESS : {SITE_INFO.address}<br />
            EMAIL : <a href={`mailto:${SITE_INFO.email}`}><em>{SITE_INFO.email}</em></a>
          </div>
          <div className="jm-hr" />
          {/* 디지털 악보는 배송 · 반품이 없습니다. 그 자리에 환불 기준과 문의처를 둡니다 */}
          <div className="jm-rex">
            <h4>REFUND</h4>
            <div className="jm-co">
              디지털 악보는 배송이 없습니다. 결제 후 바로 다운로드하시면 됩니다.<br />
              다운로드 전이라면 결제일로부터 <b>7일 이내 전액 환불</b>됩니다.
            </div>
            <div className="jm-rbt">
              <button onClick={() => go('guide')}>이용안내</button>
              <a href={SHOP_LINK.qna} target="_blank" rel="noopener noreferrer">Q &amp; A</a>
              <a href={`tel:${SITE_INFO.tel.replace(/[^0-9]/g, '')}`}>고객센터 {SITE_INFO.tel}</a>
            </div>
          </div>
        </div>
      </div>

      {doc && (
        <div className="c2-doc-veil" onClick={() => setDoc(null)}>
          <div className="c2-doc" role="dialog" aria-modal="true" aria-label={CONSENT_DOCS[doc].t}
            onClick={(e) => e.stopPropagation()}>
            <div className="c2-doc-h">
              <div><b>{CONSENT_DOCS[doc].t}</b><span>{CONSENT_DOCS[doc].v}</span></div>
              <button onClick={() => setDoc(null)} aria-label="닫기"><X size={16} /></button>
            </div>
            <ol>{CONSENT_DOCS[doc].body.map((x) => <li key={x}>{x}</li>)}</ol>
          </div>
        </div>
      )}

      <div className="jm-ft-bot">
        <div className="jm-ft-bot-in">
          <div className="jm-pays-lg">
            <span className="jm-paypal">PayPal</span>
            <a className="jm-katalk" href={SHOP_LINK.kakao} target="_blank" rel="noopener noreferrer">💬 카톡상담 ID. 중앙아트</a>
          </div>
          <div className="jm-certs">
            국세청 현금영수증 가맹점 · SSL 결제보안 인증사이트 · 공정거래위원회 인증 표준약관 사용<br />
            (주)중앙아트 제이앤에이뮤직 사전 서면 동의 없이 사이트의 일체의 정보, 콘텐츠 및 UI 등을 무단 사용할 수 없습니다.<br />
            본 사업자는 <span className="jm-kg">KG 이니시스</span> 서비스에 가입된 업체로서, 안전하게 거래를 하실 수 있습니다.{' '}
            <a className="jm-inicis" href={SHOP_LINK.inicis} target="_blank" rel="noopener noreferrer">서비스 가입사실 확인</a><br />
            <span style={{ color: 'var(--red)' }}>※ 본 화면은 디지털 악보 판매 사이트 시안이며, 실제 결제·계정 연동은 동작하지 않습니다.</span>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ── 주소와 화면을 잇습니다 ──
   전에는 어느 화면으로 가도 주소가 sheet.html 그대로였습니다.
   새로고침하면 홈으로 돌아가고, "이 곡 어떠세요?" 하고 주소를 보낼 수도 없었습니다 (2026.11).
   실제 서비스 주소는 /score/JA052001 처럼 되고(상세 기획서), 시안은 #/score/JA052001 로 흉내 냅니다.
   결제 · 주문 완료 같은 흐름 화면은 주소로 바로 들어오면 안 되므로 잇지 않습니다. */
const ROUTABLE = ['home', 'list', 'detail', 'book', 'collection', 'search', 'cart', 'library', 'wish', 'orders', 'guide'];
const enc = encodeURIComponent;
function routeOf(st) {
  const { view, cat, season, preset, openId, book, coll, q } = st;
  if (!ROUTABLE.includes(view)) return null;
  if (view === 'home') return '#/';
  if (view === 'detail') { const p = PRODUCTS.find((x) => x.id === openId); return p ? `#/score/${p.code}` : null; }
  if (view === 'book') return `#/book/${enc(book)}`;
  if (view === 'collection') return coll ? `#/collection/${enc(coll)}` : '#/collection';
  if (view === 'search') return `#/search/${enc(q || '')}`;
  if (view === 'list') {
    if (season) return `#/season/${enc(season)}`;
    if (preset === 'best') return '#/best';
    if (preset === 'all') return '#/filter';
    if (Array.isArray(preset)) return `#/filter/${enc(preset[0])}/${enc(preset[1])}`;
    return `#/cat/${enc(cat)}`;
  }
  return `#/${view}`;
}
function parseRoute(hash) {
  const parts = String(hash || '').replace(/^#\/?/, '').split('/').map((x) => { try { return decodeURIComponent(x); } catch (e) { return x; } });
  const [a, b, c] = parts;
  if (!a) return { v: 'home' };
  if (a === 'score') return { v: 'detail', code: legacyCode(b) };
  if (a === 'cat') return { v: 'list', cat: b };
  if (a === 'season') return { v: 'season', season: b };
  if (a === 'filter') return { v: 'filter', preset: b ? [b, c] : 'all' };
  if (a === 'best') return { v: 'filter', preset: 'best' };
  if (a === 'book') return { v: 'book', book: b };
  if (a === 'collection') return { v: 'collection', coll: b };
  if (a === 'search') return { v: 'search', q: b || '' };
  if (ROUTABLE.includes(a)) return { v: a };
  return null;
}
/* 실제 서비스에서 이 곡의 주소 — 공유 미리보기 · 링크 복사에 씁니다 */
const SHARE_HOST = 'https://sheet.joongangart.co.kr';
const shareUrlOf = (p) => `${SHARE_HOST}/score/${p.code}`;

/* 모달이 열려 있는 동안 뒤 페이지를 고정합니다 (12/19 아이패드 점검).
   iPad · iPhone Safari는 body overflow:hidden만으로는 뒤 페이지가 같이 밀려서, body를 제자리에 position:fixed로 붙이고
   닫을 때 원래 스크롤 위치로 돌려놓습니다. 모달 종류가 많아 화면에 덮개가 있는지로 판단합니다 */
/* 화면을 맨 위부터 — 창이 떠 있는 동안에는 body가 붙어 있어 scrollTo가 듣지 않으므로, 창이 닫힐 때 맨 위로 가라고 적어 둡니다.
   12/23 — 결제창이 닫히며 주문서의 스크롤 위치로 돌아가, 짧은 주문 완료 화면에서 바닥글이 보이던 것(인광님 확인) */
const goTop = () => { window.__jmTop = true; window.scrollTo?.({ top: 0 }); };
const LOCK_SEL = '.jm-veil, .c2, .c2-doc-veil, .jm-pwveil';
function useScrollLock() {
  useEffect(() => {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return undefined;
    let y = 0; let on = false;
    const B = document.body.style;
    const sync = () => {
      const open = !!document.querySelector(LOCK_SEL);
      if (open && !on) {
        y = window.scrollY; on = true; window.__jmLock = true; window.__jmTop = false;
        Object.assign(B, { position: 'fixed', top: `-${y}px`, left: '0', right: '0', width: '100%', overflow: 'hidden' });
      } else if (!open && on) {
        Object.assign(B, { position: '', top: '', left: '', right: '', width: '', overflow: '' });
        window.scrollTo(0, window.__jmTop ? 0 : y); on = false; requestAnimationFrame(() => { window.__jmLock = false; window.dispatchEvent(new Event('scroll')); });   /* 잠긴 동안 멈춘 머리 접힘을 다시 계산 */
      }
    };
    const mo = new MutationObserver(sync);
    mo.observe(document.body, { childList: true, subtree: true });
    sync();
    return () => { mo.disconnect(); if (on) { Object.assign(B, { position: '', top: '', left: '', right: '', width: '', overflow: '' }); window.scrollTo(0, y); window.__jmLock = false; } };
  }, []);
}

export default function JoongangArtDigitalSheet() {
  useScrollLock();
  const [view, setView] = useState('home');
  const [cat, setCat] = useState('찬양곡');
  const [mega, setMega] = useState(false);
  const [openId, setOpenId] = useState(null);
  const [user, setUser] = useState(null);
  const [linked, setLinked] = useState(false);
  const [linkedAt, setLinkedAt] = useState(null);
  const [unlinked, setUnlinked] = useState(false);
  const [cart, setCart] = useState([]);
  const [wish, setWish] = useState([]);       // { id, price, at } — 담을 때 가격을 기록합니다
  const [toast, setToast] = useState(null);
  const [live, setLive] = useState(false);   /* 서버에 연결됐는지 */
  const reloadOrders = async (name) => { try { setOrders(ordersFromApi(await api('GET', '/api/v1/orders'), name || user?.name || '')); } catch (e) { /* 로그인 전 */ } };
  const reloadWish = async () => { try { setWish((await api('GET', '/api/v1/wishlist')).map((w) => ({ id: (PRODUCTS.find((x) => x.code === w.code) || {}).id, price: w.priceAtAdd, at: new Date(w.at).getTime() })).filter((w) => w.id)); } catch (e) { /* 로그인 전 */ } };
  useEffect(() => {
    let off = false;
    (async () => {
      if (!window.__JA_API__) return;   /* 서버(server/)가 이 화면을 내보낼 때만 표시를 넣어 줍니다. 없으면 시안 그대로 */
      let list; try { list = await api('GET', '/api/v1/scores?size=100'); } catch (e) { return; }
      if (off || !Array.isArray(list)) return;
      /* 돈과 판매 여부는 서버 값이 기준 */
      list.forEach((sv) => { const p0 = PRODUCTS.find((x) => x.code === sv.code); if (p0) { p0.price = sv.price; p0.minQty = sv.minCopies > 1 ? sv.minCopies : undefined; } });
      LIVE.on = true; setLive(true); setOrders([]);
      try { const me = await api('GET', '/api/v1/me'); if (me.consentAt) { setUser({ name: me.name, email: me.email }); setLinked(true); await reloadOrders(me.name); await reloadWish(); } } catch (e) { /* 로그인 전 */ }
      setToast({ msg: '개발 서버에 연결했습니다 — 주문 · 발급 · 가사 TXT가 실제로 처리됩니다.' });
    })();
    return () => { off = true; };
  }, []);
  /* 지난 주문 — 주소에 ?owned 를 붙이면 악보함에 이미 산 악보가 들어 있는 상태로 엽니다.
     시연할 때 장바구니부터 거치지 않고 바로 악보함 · 묶어 받기를 보여 드리기 위한 것입니다. */
  const [orders, setOrders] = useState(() => {
    try {
      if (!new URLSearchParams(window.location.search).has('owned')) return [];
      const pick = (id, qty) => ({ p: PRODUCTS.find((x) => x.id === id), qty });
      return [
        { no: '20261108-0000131', buyer: '김도윤', total: 20000, method: '신용카드', card: '신한',
          at: '2026-11-08 10:12', state: '결제완료', dl: 1, items: [pick(1, 20), pick(15, 20)] },
        { no: '20261026-0000117', buyer: '김도윤', total: 25000, method: '실시간 계좌이체',
          at: '2026-10-26 16:40', state: '결제완료', dl: 2, items: [pick(6, 25)] },
      ].map((o) => ({ ...o, items: o.items.filter((i) => i.p) }));
    } catch (e) { return []; }
  });
  const [buying, setBuying] = useState([]);
  const [fromCart, setFromCart] = useState(false);
  const [login, setLogin] = useState(null);
  const [pgOpen, setPgOpen] = useState(false);
  const [failReason, setFailReason] = useState('');
  const [last, setLast] = useState(null);
  const [down, setDown] = useState(null);
  const [preview, setPreview] = useState(null);
  const [book, setBook] = useState('중앙성가 52집');
  /* 홈 시안 A · B · C — 주소 ?home=b 로 바로 열 수 있고, 고른 안은 이 브라우저에 기억합니다 */
  const [homeV, setHomeV] = useState(() => {
    try {
      const q = new URLSearchParams(window.location.search).get('home');
      /* 12/19 — ?home=c 는 새 C(플레이어형)를 엽니다. 기록: 11월~12/18에는 옛 주소 ?home=c 를 B(매거진형)로 열었음 */
      if (q === 'b') return 'b';
      if (q === 'p') return 'p';   /* 12/22 A+ */
      if (q === 'c') return 'c';
      if (q === 'store') return 'store';
      if (q === 'a') return 'a';
      const saved = localStorage.getItem('jm-home');
      return ['b', 'c'].includes(saved) ? saved : 'a';   /* 12/23 — A+(p)는 채택하지 않아, 저장돼 있어도 A로 */
    } catch (e) { return 'a'; }
  });
  const pickHome = (k) => { setHomeV(k); try { localStorage.setItem('jm-home', k); } catch (e) {} window.scrollTo?.({ top: 0 }); };
  const [coll, setColl] = useState('');
  const [, bump] = useState(0);
  const [q, setQ] = useState('');
  /* 관리자에서 컬렉션을 저장하면 열려 있는 고객 화면도 바뀝니다 · 관리자 미리보기 창은 적는 대로 받습니다 */
  useEffect(() => {
    const st = (e) => { if (e.key === 'ja-colls' || e.key === 'ja-home-reco') { syncColls(); bump((n) => n + 1); } };
    const ms = (e) => { if (e.source !== window.parent || !e.data || e.data.type !== 'ja-pv' || !e.data.coll) return; syncColls(e.data.coll); setColl('__pv'); setView('collection'); bump((n) => n + 1); };
    window.addEventListener('storage', st);
    if (IS_PV) { window.addEventListener('message', ms); window.parent.postMessage({ type: 'ja-pv-ready' }, '*'); }
    return () => { window.removeEventListener('storage', st); window.removeEventListener('message', ms); };
  }, []);
  /* 주소 → 화면 — 처음 열 때와 뒤로 가기 · 앞으로 가기 */
  useEffect(() => {
    const apply = (ev) => {
      /* 뒤로 가기 · 앞으로 가기로 왔으면 맨 위부터 — 안 그러면 전 화면의 스크롤 위치에 새 화면이 걸립니다 */
      if (ev) goTop();
      if (!window.location.hash) { if (ev) setView('home'); return; }
      const r = parseRoute(window.location.hash);
      if (!r) return;
      if (r.v === 'detail') {
        const p = PRODUCTS.find((x) => x.code === r.code);
        if (p) { setOpenId(p.id); setView('detail'); } return;
      }
      if (r.v === 'list') { if (r.cat) setCat(r.cat); setSeason(null); setPreset(null); setView('list'); return; }
      if (r.v === 'season') { setSeason(r.season); setPreset(null); setView('list'); return; }
      if (r.v === 'filter') { setPreset(r.preset); setSeason(null); setView('list'); return; }
      if (r.v === 'book') { if (r.book) setBook(r.book); setView('book'); return; }
      if (r.v === 'collection') { setColl(r.coll || ''); setView('collection'); return; }
      if (r.v === 'search') { setQ(r.q); setView('search'); return; }
      setView(r.v);
    };
    apply();
    window.addEventListener('popstate', apply);
    return () => window.removeEventListener('popstate', apply);
  }, []);

  const p = PRODUCTS.find((x) => x.id === openId) || null;
  const rows = orders.flatMap((o) => o.items.map((i) => ({ ...i, no: o.no, buyer: o.buyer, at: o.at })));

  /* 같은 주문도 다운로드할 때마다 회차가 올라갑니다.
     재발급받은 파일 중 어느 것이 샜는지 구분하기 위한 번호입니다. */
  const [dlSeq, setDlSeq] = useState({});
  function openDown(r) {
    const k = `${r.no}:${r.p.id}`;
    const seq = (dlSeq[k] || 0) + 1;
    setDlSeq((prev) => ({ ...prev, [k]: seq }));
    setDown({ ...r, seq });
  }
  /* 목록으로 들어오는 길은 세 가지입니다.
       go('list', '성가곡(일반)')              카테고리
       go('season', '성탄절')          절기 — 모든 카테고리에서
       go('filter', ['acc','무반주'])  조건 — 모든 카테고리에서 */
  const [season, setSeason] = useState(null);
  const [preset, setPreset] = useState(null);
  const go = (v, arg) => {
    if (v === 'book' && arg) setBook(arg);
    if (v === 'detail' && arg) setOpenId(arg);
    if (v === 'collection') setColl(arg || '');
    if (v === 'list') { if (arg) setCat(arg); setSeason(null); setPreset(null); }
    if (v === 'season') { setSeason(arg); setPreset(null); v = 'list'; }
    if (v === 'filter') { setPreset(arg); setSeason(null); v = 'list'; }
    setView(v); setMega(false); goTop();
  };
  /* 화면이 바뀌면 늘 맨 위부터 — go()를 거치지 않는 이동(로그인 → 주문서 → 결제 → 주문 완료)까지 한 곳에서 */
  const view0 = useRef(view);
  useEffect(() => { if (view0.current !== view) { view0.current = view; goTop(); } }, [view]);
  /* 화면 → 주소 — 화면이 바뀌면 주소도 바꿔 둡니다. 같으면 건드리지 않습니다(되돌이 방지).
     처음 그릴 때는 건너뜁니다 — 그때는 아직 주소를 읽기 전의 화면(홈)이라,
     여기서 쓰면 들어온 주소를 홈으로 덮어 버립니다(뒤로 가기가 홈으로 튐). */
  const firstRoute = useRef(true);
  useEffect(() => {
    if (firstRoute.current) { firstRoute.current = false; return; }
    const h = routeOf({ view, cat, season, preset, openId, book, coll, q });
    if (!h) return;
    const cur = (() => { try { return decodeURIComponent(window.location.hash || '#/'); } catch (e) { return window.location.hash; } })();
    let want = h; try { want = decodeURIComponent(h); } catch (e) { /* 그대로 */ }
    if (cur === want) return;
    try { window.history.pushState(null, '', h); } catch (e) { /* 미리보기 등 막힌 곳 */ }
  }, [view, cat, season, preset, openId, book, coll, q]);

  function add(prod, qty) {
    setCart((prev) => {
      const hit = prev.find((i) => i.p.id === prod.id);
      return hit ? prev.map((i) => (i.p.id === prod.id ? { ...i, qty: i.qty + qty } : i))
        : [...prev, { p: prod, qty }];
    });
    /* 알림에 쓸 말 — 이미 담긴 곡이면 합쳐진 부수를, 아니면 장바구니 전체를 알려 줍니다 */
    const had = cart.find((i) => i.p.id === prod.id);
    const sum = cart.reduce((t, i) => t + i.p.price * i.qty, 0) + prod.price * qty;
    return had ? `이미 담긴 곡이라 ${had.qty}부에 더해 ${had.qty + qty}부가 되었습니다.`
      : `담았습니다. 장바구니 ${cart.length + 1}곡, ${won(sum)}`;
  }
  function addMany(rows) {
    setCart((prev) => {
      let next = [...prev];
      rows.forEach(({ p: prod, qty }) => {
        const hit = next.find((i) => i.p.id === prod.id);
        next = hit
          ? next.map((i) => (i.p.id === prod.id ? { ...i, qty: i.qty + qty } : i))
          : [...next, { p: prod, qty }];
      });
      return next;
    });
  }
  function need(after) { if (user) after(); else setLogin(() => after); }
  /* 관심 악보 — 로그인한 회원만. 로그인 전에 누르면 로그인 뒤 그 곡을 담습니다 */
  function toggleWish(prod) {
    need(() => {
      setWish((w) => {
        if (w.some((x) => x.id === prod.id)) {
          setToast({ msg: '관심 악보에서 뺐습니다.' });
          if (live) api('DELETE', `/api/v1/wishlist/${prod.code}`).catch(() => {});
          return w.filter((x) => x.id !== prod.id);
        }
        if (w.length >= WISH_MAX) { setToast({ msg: `관심 악보는 ${WISH_MAX}곡까지 담을 수 있습니다.` }); return w; }
        setToast({ msg: '관심 악보에 담았습니다.', act: '관심 악보 보기', to: 'wish' });
        if (live) api('PUT', `/api/v1/wishlist/${prod.code}`).catch(() => {});
        return [{ id: prod.id, price: prod.price, at: Date.now() }, ...w];
      });
    });
  }
  const wishCtx = { has: (id) => wish.some((x) => x.id === id), toggle: toggleWish };
  useEffect(() => { if (!toast) return undefined; const t = setTimeout(() => setToast(null), toast.ms || 3200); return () => clearTimeout(t); }, [toast]);
  function orderCart() { if (!cart.length) return; setBuying(cart); setFromCart(true); need(() => go('order')); }
  function buyNow(prod, qty) { setBuying([{ p: prod, qty }]); setFromCart(false); need(() => go('order')); }

  /* 주문서에서 '결제하기'를 누르면 PG 결제창이 뜹니다 */
  const [payM, setPayM] = useState('card');
  function pay(name) { setPayM(PAY_KEY[name] || 'card'); setPgOpen(true); }

  /* PG에서 승인이 떨어진 뒤 우리 쪽 주문을 확정합니다 */
  async function onPaid(info) {
    setPgOpen(false);
    if (live) {
      try {
        const o = await api('POST', '/api/v1/orders', { items: buying.map((i) => ({ code: i.p.code, copies: i.qty })), agree: { digitalNoRefundAfterDownload: true }, payMethod: payM }, { 'Idempotency-Key': idemKey() });
        await api('POST', `/api/dev/pay/${o.orderNo}`);   /* 개발용 결제 — 실서비스는 KG이니시스 결제창이 통지합니다 */
        const list = ordersFromApi(await api('GET', '/api/v1/orders'), user.name);
        setOrders(list); setLast({ ...list.find((x) => x.no === o.orderNo), method: info.method, card: info.card, inst: info.inst });
        if (fromCart) setCart([]); setBuying([]); go('done');
      } catch (e) { setFailReason(e.message); go('fail'); }
      return;
    }
    const nd = nowDate(); const p2 = (n) => String(n).padStart(2, '0');
    const ymd = `${nd.getFullYear()}${p2(nd.getMonth() + 1)}${p2(nd.getDate())}`;
    const no = ymd + '-' + String(orders.length + 128).padStart(7, '0');
    const total = buying.reduce((a, i) => a + i.p.price * i.qty, 0);
    const o = {
      no, items: buying, total, buyer: user.name,
      method: info.method, card: info.card, inst: info.inst,
      at: `${nd.getFullYear()}-${p2(nd.getMonth() + 1)}-${p2(nd.getDate())} 14:20`,
      state: '결제완료',
      dl: 0,
    };
    setOrders((prev) => [o, ...prev]);
    setLast(o); if (fromCart) setCart([]);
    setBuying([]); go('done');
  }

  function onPayFail(reason) {
    setPgOpen(false); setFailReason(reason); go('fail');
  }

  /* 환불 — 다운로드 전에만 가능합니다 */
  async function refund(no) {
    if (live) {
      const o = orders.find((x) => x.no === no);
      try { await api('POST', `/api/v1/orders/${no}/refund-requests`, { itemIds: o.items.map((i) => i.itemId), reason: '고객 요청' }, { 'Idempotency-Key': idemKey() }); setToast({ msg: '환불을 요청했습니다 — 확인 뒤 처리해 드립니다.' }); }
      catch (e) { setToast({ msg: e.message }); }
      return;
    }
    setOrders((prev) => prev.map((o) =>
      (o.no === no ? { ...o, state: '환불완료' } : o)));
  }

  return (
    <WishCtx.Provider value={wishCtx}>
    <SkinCtx.Provider value={homeV === 'c' ? 'c' : 'a'}>
    <div className="jm" data-skin={homeV === 'c' ? 'c' : 'a'}>   {/* C안을 고르면 모든 화면이 C 헤더 · C 모양 (12/20) */}
      <style>{CSS}</style>
      {/* 배지는 부수 합계가 아니라 곡 수입니다.
          20부를 담아도 '20'이 아니라 '1'이어야 지휘자가 이해합니다 */}
      <TopBar go={go} user={user} cartN={cart.length} wishN={wish.length}
        cat={cat} season={season} book={book} view={view} mega={mega} setMega={setMega}
        slim={false}   /* 12/20 — C도 A와 같은 헤더 구조(서비스 띠 · 로고+검색 · 분류 줄). 기록: 12/20 오전까지 C는 slim(한 줄 + 아래 검색) */
        onSearch={(t) => { setQ(t); go('search'); }}
        onOpenId={(id) => { setOpenId(id); go('detail'); }}
        onLogin={() => setLogin(() => () => { if (view === 'home') go('library'); })}
        onLogout={() => { if (live) { api('POST', '/api/v1/auth/logout').catch(() => {}); setOrders([]); setWish([]); } setUser(null); go('home'); }} />

      {view === 'home' && homeV === 'a' && <Home go={go} onPreview={setPreview} user={user} ownCount={rows.length}
        onOpen={(id) => { setOpenId(id); go('detail'); }} />}
      {view === 'home' && homeV === 'p' && <HomeP go={go} onPreview={setPreview} user={user} ownCount={rows.length}
        onOpen={(id) => { setOpenId(id); go('detail'); }} />}
      {view === 'home' && homeV === 'store' && <HomeB go={go} onPreview={setPreview}
        onOpen={(id) => { setOpenId(id); go('detail'); }} />}
      {view === 'home' && homeV === 'b' && <HomeC go={go} onPreview={setPreview}
        onOpen={(id) => { setOpenId(id); go('detail'); }} />}
      {view === 'home' && homeV === 'c' && <HomeD go={go} onPreview={setPreview} user={user} onMega={() => setMega(true)}
        onOpen={(id) => { setOpenId(id); go('detail'); }} />}
      {view === 'home' && <HomeSwitch v={homeV} set={pickHome} />}
      {view === 'list' && <List key={`${cat}|${season}|${preset}`}
        cat={cat} season={season} preset={preset} onPreview={setPreview} go={go} skin={homeV === 'c' ? 'c' : 'a'}
        onOpen={(id) => { setOpenId(id); go('detail'); }} />}
      {view === 'book' && <BookPage book={book} go={go} onPreview={setPreview}
        onAddMany={addMany} user={user} v={['b', 'c'].includes(homeV) ? homeV : 'a'}
        onOpen={(id) => { setOpenId(id); go('detail'); }} />}
      {view === 'collection' && <CollectionPage id={coll} go={go} onPreview={setPreview} onAddMany={addMany} onPerson={(n) => { setQ(n); go('search'); }} mag={homeV === 'b'} skin={homeV === 'c' ? 'c' : 'a'}
        onOpen={(id) => { setOpenId(id); go('detail'); }} />}
      {view === 'search' && <SearchPage q={q} setQ={setQ} go={go} onPreview={setPreview}
        onOpen={(id) => { setOpenId(id); go('detail'); }} />}
      {view === 'guide' && <Guide go={go} />}
      {view === 'detail' && (
        <Detail p={p} go={go} onAdd={add} onBuy={buyNow} onPreview={setPreview} user={user} onToast={setToast}
          skin={['b', 'c'].includes(homeV) ? homeV : 'a'} onOpen={(id) => { setOpenId(id); go('detail'); }}
          owned={!!user && rows.some((r) => r.p.id === p.id)}
          onArranger={(name) => { setQ(name.replace('arr. ', '')); go('search'); }} />
      )}
      {view === 'cart' && (
        <Cart cart={cart} go={go} onOrder={orderCart}
          setQty={(id, q) => setCart((prev) => prev.map((i) => (i.p.id === id ? { ...i, qty: q } : i)))}
          remove={(id) => { const at = cart.findIndex((i) => i.p.id === id); const it = cart[at];
            setCart((prev) => prev.filter((i) => i.p.id !== id));
            /* 되돌리기(B-03 요소 3) — 뺀 자리에 그대로 */
            setToast({ msg: `‘${it.p.title}’ 곡을 뺐습니다.`, act: '되돌리기', fn: () => setCart((prev) => (prev.some((i) => i.p.id === id) ? prev : [...prev.slice(0, at), it, ...prev.slice(at)])), ms: 5000 }); }} />
      )}
      {view === 'order' && <Order items={buying} user={user} onPay={pay} go={go} />}
      {view === 'done' && last && <Done order={last} go={go} />}
      {view === 'fail' && <PayFail reason={failReason} go={go}
        onRetry={() => { go('order'); setPgOpen(true); }} />}
      {view === 'orders' && <OrdersPage orders={orders} go={go} onRefund={refund}
        user={user} onLogin={() => need(() => go('orders'))} />}
      {view === 'library' && <Library rows={rows} go={go} onDown={openDown} dlSeq={dlSeq}
        user={user} onLogin={() => need(() => go('library'))} />}
      {view === 'wish' && <WishPage wish={wish} go={go} onPreview={setPreview} onAdd={add} user={user}
        owned={rows.map((r) => r.p.id)} onLogin={() => need(() => go('wish'))}
        onRemove={(id) => setWish((w) => w.filter((x) => x.id !== id))} />}
      {toast && (
        <div className="jm-toast" role="status">
          {toast.msg}
          {toast.act && <button className="jm-toast-a" onClick={() => { if (toast.fn) toast.fn(); else go(toast.to); setToast(null); }}>{toast.act}</button>}
          <button onClick={() => setToast(null)} aria-label="닫기"><X size={14} /></button>
        </div>
      )}
      {view === 'me' && <MyInfo user={user} linkedAt={linkedAt} go={go}
        onLogin={() => need(() => go('me'))}
        onUnlink={() => { setLinked(false); setLinkedAt(null); setUser(null); setWish([]); setUnlinked(true); go('home'); }} />}
      {unlinked && (
        <div className="jm-toast" role="status">
          연동을 해제했습니다. 다시 이용하시려면 쇼핑몰 계정으로 로그인해 주세요.
          <button onClick={() => setUnlinked(false)} aria-label="닫기"><X size={14} /></button>
        </div>
      )}

      <Footer go={go} />

      {login && (
        <Cafe24Login linked={linked} onCancel={() => setLogin(null)}
          onOk={async (u) => {
            if (live) {
              /* 실서비스는 카페24 화면으로 갔다가 돌아옵니다. 개발 서버는 가짜 카페24가 바로 돌려보냅니다 */
              try {
                await fetch('/api/v1/auth/cafe24/start', { credentials: 'same-origin' });
                let me = await api('GET', '/api/v1/me');
                if (!me.consentAt) { await api('POST', '/api/v1/auth/consent', { terms: true, privacy: true, usage: true }); me = await api('GET', '/api/v1/me'); }
                u = { ...u, name: me.name, email: me.email };
                await reloadOrders(me.name); await reloadWish();
              } catch (e) { setToast({ msg: e.message }); setLogin(null); return; }
            }
            setUser(u); setUnlinked(false);
            if (!linked) { setLinked(true); setLinkedAt(nowDate()); }
            const after = login; setLogin(null); after?.();
          }} />
      )}
      {pgOpen && (
        <PayWindow order={buying} method={payM} onDone={onPaid} onFail={onPayFail}
          onClose={() => { setPgOpen(false); setToast({ msg: '결제하지 않았습니다. 주문서는 그대로 있습니다.' }); }} />   /* 12/22 — 전: 닫으면 결제 실패 화면으로 */
      )}
      {preview && (
        <PreviewModal p={preview} onClose={() => setPreview(null)}
          onBuy={(prod) => { setOpenId(prod.id); go('detail'); }} />
      )}
      {down && <DownModal r={down} onClose={() => setDown(null)} onIssued={(d) => { setToast({ msg: `파일을 만들었습니다 — 여는 암호는 ${pdfPwOf(down.no)}입니다.` }); if (!d?.offline) reloadOrders(); }} onError={(m) => setToast({ msg: m })} />}
    </div>
    </SkinCtx.Provider>
    </WishCtx.Provider>
  );
}
