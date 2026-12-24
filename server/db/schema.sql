-- 중앙아트 디지털 악보몰 — 데이터 구조 (PostgreSQL 14+)
-- 문서 「서버 · API 명세」 4장과 짝입니다. 금액은 원 단위 정수, 시각은 timestamptz.
-- 복사해 두는 칸: order_item(곡명 · 단가), royalty_line(이름 · 요율), issue(파일 버전) — 나중에 원본이 바뀌어도 끝난 거래는 그때 값 그대로.

create table member (
  id            serial primary key,
  cafe24_id     text not null unique,          -- 카페24 회원 고유 식별자 (M-02)
  name          text not null,
  email         text not null,
  phone         text,
  consent_at    timestamptz,                    -- 최초 연동 동의 (M-03). null이면 동의 전
  share_to_payee boolean not null default false, -- 구매자 정보 권리자 제공 선택 동의 (S-10)
  created_at    timestamptz not null default now()
);
create table consent_log (
  id serial primary key, member_id int not null references member(id),
  kind text not null, agreed boolean not null, at timestamptz not null default now(), ip text
);

create table book (
  code text primary key, name text not null, practice_folder text, visible boolean not null default true
);
create table score (
  code         text primary key,                -- 상품코드 JA052001 — 한 번 정하면 바꾸지 않음(12/21). 낱곡을 곡집에 넣어도 JA000… 그대로, book_code만 채움
  book_code    text references book(code),
  title        text not null,
  arr          text,                            -- 화면 표기용 크레딧 (예: arr. 진선미)
  cat          text, voice text, acc text, season text[],
  level        smallint check (level between 1 and 3),   -- 난이도 1 쉬움 · 2 보통 · 3 어려움 (12/22 — 화면에만 있고 저장할 칸이 없었음)
  price        int  not null check (price >= 0),
  min_copies   int  not null default 1 check (min_copies between 1 and 999),   -- P-03
  clef         text check (clef in ('treble','bass')),   -- C안 곡 그림의 음자리표. null = 자동(남성 합창 TTBB · 오케스트라 총보는 낮은음, 나머지 높은음) (12/21)
  status       text not null default 'draft' check (status in ('draft','on_sale','stopped')),
  file_version int  not null default 0,
  pages        int,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()   -- 마지막 저장 — 할 일 T-06(7일 넘게 저장만 된 작성 중 악보)
);
create table score_file (                        -- 교체 이력 영구 보관 (P-05~07)
  score_code text not null references score(code), version int not null,
  storage_key text not null, pages int, checks jsonb, reason text, notify boolean, by_admin int, at timestamptz not null default now(),
  primary key (score_code, version)
);
create table score_lyrics (                      -- P-12. text: 빈 줄 = 슬라이드
  score_code text primary key references score(code), text text not null, slides int not null, updated_by int, at timestamptz not null default now()
);

create table payee (                             -- 권리자 (S-12). 주민등록번호는 두지 않습니다
  id serial primary key,
  name text not null, name_key text not null unique,   -- 띄어쓰기 뺀 이름
  email text, birth_enc text,                    -- 생년월일 6자리, AES-256-GCM. API로 내려주지 않음
  status text not null default 'active' check (status in ('active','stopped')),
  memo text not null default '', source text not null default 'manual' check (source in ('seed','score','manual','import')),
  created_at timestamptz not null default now()
);
create table score_right (
  score_code text not null references score(code), payee_id int not null references payee(id),
  role text not null, rate numeric(5,2) not null check (rate >= 0 and rate <= 100), note text,
  primary key (score_code, payee_id, role)
);
create table payee_log (
  id serial primary key, payee_id int, name text not null, what text not null, by_admin int, at timestamptz not null default now()
);

create table cart_item (
  member_id int not null references member(id), score_code text not null references score(code),
  copies int not null check (copies between 1 and 999), at timestamptz not null default now(),
  primary key (member_id, score_code)
);

create sequence order_seq;
create table orders (
  order_no   text primary key,                   -- 20261108-0000131
  member_id  int not null references member(id),
  status     text not null default 'pending' check (status in ('pending','checking','paid','failed','partially_refunded','refunded')),   -- checking = 결제 확인 중(승인 결과를 못 받아 PG에 조회 중, C-03)
  checking_at timestamptz,                       -- 결제 확인 중이 된 때 — 할 일 T-02(30분 넘음)
  amount     int not null check (amount >= 0),
  pay_method text, pg_tid text unique,
  agree_digital_at timestamptz not null,         -- 다운로드 후 환불 제한 동의 (F-02)
  created_at timestamptz not null default now(), paid_at timestamptz, refunded_at timestamptz
);
create table order_item (
  id serial primary key, order_no text not null references orders(order_no),
  score_code text not null references score(code),
  title_at_order text not null, arr_at_order text, unit_price int not null, copies int not null, amount int not null,
  status text not null default 'active' check (status in ('active','refunded')), refunded_at timestamptz
);
create table payment_event (                     -- PG 통지 원문. 같은 거래번호는 한 번만 (C-02)
  id serial primary key, order_no text not null, pg_tid text not null, kind text not null,
  raw jsonb, result text not null, at timestamptz not null default now(),
  unique (pg_tid, kind)
);
create table idempotency (
  key text not null, scope text not null, response jsonb not null, at timestamptz not null default now(),
  primary key (scope, key)
);
create table refund (
  id serial primary key, order_no text not null references orders(order_no), item_ids int[] not null,
  amount int not null, kind text not null check (kind in ('normal','defect')), reason text,
  pg_cancel_tid text, status text not null, by_admin int, at timestamptz not null default now()
);

create table issue (                             -- 발급 기록 (DL-04). 묶어 받기도 곡마다 한 줄 (S-07)
  id serial primary key, order_item_id int not null references order_item(id),
  file_version int not null, kind text not null check (kind in ('pdf','print','merge')),
  round int not null, storage_key text not null, at timestamptz not null default now()
);
create table download_log (
  id serial primary key, issue_id int references issue(id), member_id int, what text not null default 'pdf',
  at timestamptz not null default now(), ip text, ua text
);

create table royalty_month (
  month text primary key, status text not null default 'draft' check (status in ('draft','confirmed')),
  total_copies int, total_pay int, confirmed_by int, confirmed_at timestamptz
);
create table royalty_line (                      -- 확정 때 이름 · 요율을 복사 (지난달 명세가 바뀌지 않게)
  month text not null references royalty_month(month), payee_id int not null, payee_name text not null,
  score_code text not null, title text not null, role text not null, rate numeric(5,2) not null,
  copies int not null, sales int not null, pay int not null
);
create table statement_send (                    -- S-11
  id serial primary key, month text not null, payee_id int not null, to_email text not null, files text[] not null,
  status text not null check (status in ('queued','sent','failed')), error text, by_admin int, at timestamptz not null default now()
);

create table admin_user (
  id serial primary key, email text not null unique, name text not null, pw_hash text not null,
  role text not null check (role in ('owner','manager','viewer')),
  fail_count int not null default 0, locked_until timestamptz
);
create table admin_login_log (
  id serial primary key, email text not null, ok boolean not null, ip text, ua text, at timestamptz not null default now()
);
create table audit_log (
  id serial primary key, admin_id int, target text not null, action text not null, before jsonb, after jsonb, at timestamptz not null default now()
);

create index on order_item (order_no);
create index on orders (member_id, created_at desc);
create index on issue (order_item_id);
create index on score (status, cat);

-- ── 2차 추가 (12/8): 관심 악보 · 환불 요청 · 화면 관리 · 설정 · 미리보기 · 올리기 · 작업 ──
alter table score add column open_pages int[] not null default '{1}';     -- 미리보기로 공개하는 면
alter table statement_send add column provider_msg_id text;                -- 메일 서비스의 반송 통지와 맞출 번호

create table wishlist (                          -- 관심 악보 (W-01~07). 담을 때 가격을 적어 둡니다
  member_id int not null references member(id), score_code text not null references score(code),
  price_at_add int not null, at timestamptz not null default now(),
  primary key (member_id, score_code)
);
create table refund_request (                    -- 고객의 환불 요청. 처리는 관리자 환불(refund)로
  id serial primary key, order_no text not null references orders(order_no), member_id int not null,
  item_ids int[] not null, reason text not null, status text not null default 'requested' check (status in ('requested','done','rejected')),
  at timestamptz not null default now()
);
create table site_doc (                          -- 화면 관리: home · menu · banners(컬렉션은 12/24부터 collection 표). 작성 중인 판과 게시한 판 (H-04 · N-01)
  key text primary key, draft jsonb not null, published jsonb, version int not null default 0, published_at timestamptz, published_by int
);
create table site_doc_version (                  -- 되돌리기용 지난 판
  key text not null, version int not null, doc jsonb not null, at timestamptz not null default now(), by_admin int,
  primary key (key, version)
);
create table settings (key text primary key, value jsonb not null);
create table upload (                            -- 임시로 올린 파일. 악보에 연결하면 used
  id text primary key, storage_key text not null, file_name text, size int, by_admin int, used boolean not null default false, at timestamptz not null default now()
);
create table job (                               -- 오래 걸리는 작업(묶어 받기)
  id text primary key, member_id int not null, status text not null check (status in ('running','done','failed')), result jsonb, at timestamptz not null default now()
);
create table pii_view_log (                      -- 개인정보 펼침 기록 (M-08)
  id serial primary key, admin_id int not null, member_id int not null, reason text not null, at timestamptz not null default now()
);

-- ── 할 일 · 소식 (12/19, 상세 기획서 D-00 · D-07 「할 일 규칙」) ──
create table download_ack (                      -- 다운로드 이력 「확인함」 (D-12). 확인한 뒤 판정이 더 높아지면 풀림
  order_item_id int primary key references order_item(id), flag text not null check (flag in ('watch','high')),
  admin_id int not null, at timestamptz not null default now()
);
create table issue_fail (                        -- 발급 실패(워터마크 · 암호 만들기 실패) — 할 일 T-07. 같은 곡이 다시 발급되면 resolved
  id serial primary key, order_item_id int not null, score_code text not null, error text not null,
  at timestamptz not null default now(), resolved_at timestamptz
);
create table admin_news (                        -- 소식 (N-01 정산 지급 · N-02 조회 급증 · N-03 기간 끝난 배너 · 추천 검색어). 30일 보관
  id serial primary key, kind text not null, title text not null, body text, go text, at timestamptz not null default now()
);
create table admin_news_read (
  admin_id int not null, news_id int not null references admin_news(id), at timestamptz not null default now(),
  primary key (admin_id, news_id)
);

-- ── 외부 검토 반영 (12/19) — 세션 강제 종료 · 구매자 스냅샷 · 환불 중 잠금 · 발급 회차 중복 막기 · 인덱스 ──
create table session (                           -- 쿠키에는 무작위 sid만. 로그아웃 · 연동 해제 · 권한 변경이 바로 효력 (전: 서명 쿠키만, 만료 전 끊을 수 없음)
  sid text primary key, kind text not null check (kind in ('member','admin')), subject_id int not null,
  expires_at timestamptz not null, revoked_at timestamptz, at timestamptz not null default now()
);
create index on session (kind, subject_id);
alter table orders add column buyer_name text;   -- 주문 때 구매자 이름 · 이메일 — 연동 해제 뒤에도 5년 보존 주문의 구매자를 알 수 있게
alter table orders add column buyer_email text;
alter table order_item drop constraint order_item_status_check;
alter table order_item add constraint order_item_status_check check (status in ('active','refunding','refunded'));   -- refunding = PG 취소 중(다운로드 막힘)
alter table issue add constraint issue_round_uniq unique (order_item_id, round);
create index on download_log (issue_id);
create index on orders (paid_at);
create index on order_item (refunded_at);
create index on pii_view_log (admin_id, at);

-- ── 12/19 결정 — PDF 여는 암호를 주문마다 무작위 6자리로 (전: 주문번호 뒤 6자리, 순번이라 추측 가능) · 법인 권리자 ──
alter table orders add column pdf_pw text;       -- 주문 때 만듦. 고객 악보함 · 주문 내역 · 다운로드 창 · 메일, 관리자 주문 상세(manager 이상)에서 봄
alter table payee add column kind text not null default 'person' check (kind in ('person','company'));   -- company = 법인 · 단체: 명세서를 암호 없이 보냄

-- 12/19 저작권료 이월 상계 (S-13) — 한 달 합계가 0원 이하인 권리자는 그 달 지급 0원, 모자란 금액(carry_out < 0)을 다음 수익 달에서 뺍니다.
--   확정할 때 권리자마다 한 줄: 계산액(gross) · 받은 이월(carry_in, 0 이하) · 이월 시작 달 · 지급액(net_pay ≥ 0) · 넘긴 이월(carry_out ≤ 0)
create table royalty_payee (
  month text not null references royalty_month(month), payee_id int not null,
  gross int not null, carry_in int not null default 0 check (carry_in <= 0), carry_from text,
  net_pay int not null check (net_pay >= 0), carry_out int not null default 0 check (carry_out <= 0),
  primary key (month, payee_id)
);
create index royalty_payee_payee on royalty_payee(payee_id, month desc);

-- 12/19 관리자 담당자 초대 (A-06) — 가입 화면은 없습니다. 전체 권한(owner)이 설정 › 담당자에서 이름 · 이메일 · 권한을 넣고 초대하면,
--   받은 사람이 메일의 1회용 링크(72시간)에서 비밀번호를 정해 들어옵니다. 비밀번호 재설정도 같은 링크 방식(kind = reset)
alter table admin_user alter column pw_hash drop not null;
alter table admin_user add column status text not null default 'active' check (status in ('invited','active','disabled'));
alter table admin_user add column invited_by int, add column created_at timestamptz not null default now(), add column last_login_at timestamptz;
create table admin_invite (
  id serial primary key, admin_id int not null references admin_user(id), kind text not null default 'invite' check (kind in ('invite','reset')),
  token_hash text not null unique, expires_at timestamptz not null, used_at timestamptz, revoked_at timestamptz,
  created_by int, created_at timestamptz not null default now()
);
create index admin_invite_admin on admin_invite(admin_id);

-- ── 12/23 정산 마감 · 명세서 · 발송 대기열 · 지급 표시 (S-14 ~ S-18) ──
-- ① 마감 표시 — 판매와 환불마다 '어느 달 정산에 들어갔는지'를 적습니다. 날짜만으로 세면 확정한 뒤 늦게 들어온 기록이 어느 달에도 안 잡힙니다.
--    비어 있으면 아직 정산 전. 확정한 달보다 앞선 날짜인데 비어 있는 것은 다음에 확정하는 달에 '지난달분'으로 들어갑니다
alter table order_item add column settled_month text references royalty_month(month);
alter table order_item add column refund_settled_month text references royalty_month(month);
create index order_item_unsettled on order_item(order_no) where settled_month is null;
create index order_item_settled on order_item(settled_month);
create index order_item_refund_settled on order_item(refund_settled_month) where refunded_at is not null;
-- ② 권리자가 없어도 되는 곡(회사 소유 · 공유 저작물). 이 표시도 권리자도 없는 곡이 팔리면 그 달을 확정할 수 없습니다
alter table score add column no_royalty boolean not null default false;
-- ③ 합친 권리자 — 지난 기록(royalty_* · statement)은 그때 이름 그대로 두고, 앞으로만 합친 분에게 갑니다
alter table payee add column merged_into int references payee(id);
-- ④ 금액 조정 — 확정한 달은 고치지 않으므로(S-06) 잘못된 금액은 다음 달에 더하거나 뺍니다. 사유가 명세서에 그대로 찍힙니다
create table royalty_adjust (
  id serial primary key, month text not null, payee_id int not null references payee(id),
  amount int not null check (amount <> 0), reason text not null, kind text not null default 'manual' check (kind in ('manual','merge')),
  settled_month text references royalty_month(month), by_admin int, at timestamptz not null default now()
);
create index royalty_adjust_open on royalty_adjust(payee_id) where settled_month is null;
alter table royalty_payee add column payee_name text;
alter table royalty_payee add column adjust int not null default 0;          -- 계산액(gross)에 들어 있는 조정 합계
alter table royalty_payee add column paid_on date, add column paid_by int, add column paid_at timestamptz;   -- 은행에서 이체한 날. 계좌번호는 두지 않습니다
alter table royalty_payee add constraint royalty_payee_who foreign key (payee_id) references payee(id);
create index royalty_line_payee on royalty_line(payee_id, month);
create index royalty_line_month on royalty_line(month);
-- ⑤ 명세서 — 확정하면 사람마다 한 장씩 발행합니다. doc이 원본(그때 이름 · 곡 · 요율 · 금액), PDF는 doc으로 한 번 만들어 저장소에 둡니다.
--    저장한 PDF에는 암호가 없고(비공개 저장소), 내보낼 때마다 그때의 생년월일로 잠급니다. 다시 발행하면 앞 장은 replaced로 남습니다
create table statement (
  id serial primary key, no text not null unique, month text not null references royalty_month(month), payee_id int not null references payee(id),
  version int not null default 1, status text not null default 'issued' check (status in ('issued','replaced')),
  payee_name text not null, net_pay int not null, doc jsonb not null, storage_key text, sha256 text, reason text,
  issued_by int, issued_at timestamptz not null default now(),
  unique (month, payee_id, version)
);
create unique index statement_live on statement(month, payee_id) where status = 'issued';
-- ⑥ 메일 대기열 — 넣는 것과 보내는 것을 나눕니다. 서버가 도중에 꺼져도 남은 메일이 이어서 나가고, 잠깐 막힌 메일은 스스로 다시 보냅니다
alter table statement_send drop constraint statement_send_status_check;
alter table statement_send add constraint statement_send_status_check check (status in ('queued','sending','sent','failed'));
alter table statement_send add column statement_id int references statement(id);
alter table statement_send add column attempt int not null default 0, add column next_try_at timestamptz not null default now(),
  add column updated_at timestamptz not null default now(), add column sent_at timestamptz, add column bounced_at timestamptz;
create unique index statement_send_one on statement_send(month, payee_id) where status in ('queued','sending');   -- 같은 분께 두 통이 동시에 나가지 않게
create index statement_send_wait on statement_send(next_try_at) where status in ('queued','sending');
create index statement_send_month on statement_send(month, payee_id, id desc);
create unique index statement_send_msg on statement_send(provider_msg_id) where provider_msg_id is not null;

-- ── 12/23 분류 · 곡집 · 곡 상세 — 관리자 화면에 입력칸은 있는데 저장할 칸이 없던 것을 모두 채웠습니다 ──
create table category (                          -- D-11 분류 관리. parent_id가 있으면 하위 분류
  id serial primary key, parent_id int references category(id), name text not null, en text, intro text,
  sort int not null default 0, visible boolean not null default true
);
create unique index category_name on category(coalesce(parent_id, 0), name);
alter table book add column category_id int references category(id),
  add column cover jsonb not null default '{}'::jsonb,        -- { tpl: 'green' } 표지 틀 또는 { image: 저장소 열쇠 }
  add column intro text, add column shop_url text, add column lead_code text references score(code),
  add column status text not null default 'draft' check (status in ('draft','on_sale','stopped')),
  add column sort int not null default 0, add column created_at timestamptz not null default now(), add column updated_at timestamptz not null default now();
alter table score add column book_sort int;       -- 곡집 안 수록 순서. 비어 있으면 상품코드 순
alter table score add column intro text,          -- 곡 소개
  add column memo_by text, add column memo text,  -- 연습 메모와 쓴 사람(지휘자 · 편곡자 …)
  add column song_key text, add column duration_sec int check (duration_sec > 0),
  add column bible jsonb not null default '[]'::jsonb,        -- [{ ref, rel: quote|passage|paraphrase|theme }]
  add column ranges jsonb, add column ranges_ok boolean not null default false,   -- 읽어 낸 음역. 관리자가 확인(ranges_ok)해야 고객에게 보입니다
  add column badges text[] not null default '{}', add column practice_url text, add column audio_key text;
create index score_book on score(book_code, book_sort, code);
create index on wishlist(score_code);
create index on score_right(payee_id);
create index on order_item(score_code);
create index on refund_request(order_no) where status = 'requested';

-- ── 12/24 컬렉션 (A-06 · D-10) — 절기 · 사람 · 주제를 한 표에. 화면 틀은 하나이고 kind는 묻는 칸과 기본값만 바꿉니다 ──
create table collection (
  id           text primary key,
  kind         text not null check (kind in ('season','person','theme')),
  ko           text not null check (length(ko) between 1 and 20),
  head         text,                            -- 제목 윗줄. 비면 화면이 만듦(「중앙아트가 고른 부활절 4곡」)
  en           text,                            -- 매거진형(B)에서만 쓰는 영문명
  season       text,                            -- kind=season일 때만. 분류 관리의 절기 이름
  person_name  text, person_role text check (person_role in ('편곡','작곡','작사')), person_intro text,
  photo_key    text,                            -- 사람 사진(저장소 열쇠). 본인이 허락한 사진만
  tone         text not null default 'plain', lead text, body text,
  flow         boolean not null default false,  -- 부르는 순서가 있는 묶음(곡을 선으로 이음)
  hold         boolean not null default false,  -- 임시 저장. 고객에게 안 보임
  open_on      date not null, close_on date,    -- 상태(예약 · 공개중 · 끝남)는 적지 않고 기간과 오늘로 셈
  sort         int  not null default 0,         -- 고객 화면 모음의 순서
  version      int  not null default 1,         -- 둘이 같이 고칠 때 덮어쓰지 않게
  created_at   timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (close_on is null or close_on >= open_on)
);
create table collection_score (
  collection_id text not null references collection(id) on delete cascade, score_code text not null references score(code) on delete cascade,
  sort int not null, label text check (length(label) <= 20), why text check (length(why) <= 120),   -- 곡 앞 제목(부르는 때 · 묶음 · 이럴 때) · 이 곡을 고른 이유
  primary key (collection_id, score_code)
);
create index collection_score_code on collection_score(score_code);   -- 악보 상세에서 「이 곡이 든 컬렉션」
