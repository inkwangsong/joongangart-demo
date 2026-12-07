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
  code         text primary key,                -- 상품코드 JA52001
  book_code    text references book(code),
  title        text not null,
  arr          text,                            -- 화면 표기용 크레딧 (예: arr. 진선미)
  cat          text, voice text, acc text, season text[],
  price        int  not null check (price >= 0),
  min_copies   int  not null default 1 check (min_copies between 1 and 999),   -- P-03
  status       text not null default 'draft' check (status in ('draft','on_sale','stopped')),
  file_version int  not null default 0,
  pages        int,
  created_at   timestamptz not null default now()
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
  status     text not null default 'pending' check (status in ('pending','paid','failed','partially_refunded','refunded')),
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
