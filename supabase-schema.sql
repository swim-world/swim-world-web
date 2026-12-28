-- ═══════════════════════════════════════════════════════════════════
--  어푸어푸 풀장 (Swim World Web) — Supabase 스키마 v1
--  사용법: Supabase Dashboard → SQL Editor → New query →
--          이 파일 전체를 붙여넣고 [Run] 한 번 누르면 끝!
--
--  · 오픈월드 실시간 이동/말풍선 채팅/접속자 수는
--    "Realtime Broadcast + Presence" 채널(apool-world)로 흐르기 때문에
--    테이블/트리거 없이도 바로 동작합니다. (rooms 테이블은 방 목록 기록용)
--  · 로그인은 Supabase "익명 로그인(Anonymous sign-ins)"을 사용해요.
--    Dashboard → Authentication → Sign In / Providers → Anonymous sign-ins 켜기!
--  · 모든 테이블에 RLS(행 수준 보안)가 켜져 있어요.
--      - 공개 글(리뷰·아이템·Q&A): 누구나 읽기 / 쓰기·수정·삭제는 본인만
--      - 개인 기록(swim_logs)·프로필: 본인만 조회·수정
-- ═══════════════════════════════════════════════════════════════════

create extension if not exists pgcrypto;

-- ───────────────────────────────────────────────
-- 0. rooms — 오픈월드 방 목록 (지금은 'lobby' 1개만 사용)
-- ───────────────────────────────────────────────
create table if not exists public.rooms (
  id text primary key,
  title text not null,
  description text not null default '',
  created_at timestamptz not null default now()
);

insert into public.rooms (id, title, description)
values ('lobby', '어푸어푸 풀장 로비', '24시간 열려 있는 도트 수영장 오픈월드')
on conflict (id) do nothing;

-- ───────────────────────────────────────────────
-- 1. profiles — 익명 사용자 캐릭터 꾸미기 정보
-- ───────────────────────────────────────────────
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  nickname text not null default '어푸어푸' check (char_length(nickname) between 1 and 16),
  skin text not null default '#FCE0C4',
  cap text not null default '#E2635C',
  suit text not null default '#45A9D3',
  suit_type text not null default 'onepiece' check (suit_type in ('onepiece', 'twopiece', 'rashguard')),
  goggles text not null default '#5BB8E8',
  tube text not null default 'duck' check (tube in ('none', 'duck', 'yellowduck', 'donut', 'flamingo')),
  avatar jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- v3 캐릭터 생성기: 기존 DB에도 avatar jsonb 컬럼을 안전하게 추가 (재실행 가능)
-- avatar = { v:3, capOn, hairStyle, hairColor, suitType, hasCharacter, gogglesOn, tube, tubeOn }
alter table public.profiles add column if not exists avatar jsonb;

-- ───────────────────────────────────────────────
-- 2. swim_logs — 개인 수영 기록 (본인만 조회)
-- ───────────────────────────────────────────────
create table if not exists public.swim_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  date date not null,
  pool_name text not null check (char_length(pool_name) between 1 and 80),
  distance_m integer not null default 0 check (distance_m between 0 and 100000),
  duration_min integer not null default 0 check (duration_min between 0 and 1440),
  stroke text not null default '자유형' check (stroke in ('자유형', '배영', '평영', '접영', '혼영')),
  memo text not null default '' check (char_length(memo) <= 200),
  created_at timestamptz not null default now()
);

create index if not exists swim_logs_user_date_idx on public.swim_logs (user_id, date desc);

-- ───────────────────────────────────────────────
-- 3. pool_reviews — 수영장 리뷰 (공개)
-- ───────────────────────────────────────────────
create table if not exists public.pool_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  pool_slug text not null check (char_length(pool_slug) between 1 and 48),
  pool_name text not null check (char_length(pool_name) between 1 and 80),
  city text not null default '' check (char_length(city) <= 60),
  nickname text not null default '수영러' check (char_length(nickname) <= 16),
  rating smallint not null check (rating between 1 and 5),
  water text not null default '' check (water in ('', '깨끗해요', '보통이에요', '아쉬워요')),
  crowd text not null default '' check (crowd in ('', '한적해요', '적당해요', '붐벼요')),
  temp text not null default '' check (temp in ('', '따뜻해요', '적당해요', '차가워요')),
  text text not null default '' check (char_length(text) <= 400),
  created_at timestamptz not null default now()
);

create index if not exists pool_reviews_pool_idx on public.pool_reviews (pool_slug, created_at desc);
create index if not exists pool_reviews_created_idx on public.pool_reviews (created_at desc);

-- ───────────────────────────────────────────────
-- 4. item_reviews — 수영 아이템 추천/후기 (공개)
-- ───────────────────────────────────────────────
create table if not exists public.item_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  category text not null check (category in ('수영복', '수모', '수경', '오리발/장비', '케어')),
  brand text not null default '' check (char_length(brand) <= 40),
  product text not null check (char_length(product) between 1 and 80),
  price_range text not null default '' check (price_range in ('', '1만원 미만', '1~3만원', '3~5만원', '5~10만원', '10만원 이상')),
  rating smallint not null check (rating between 1 and 5),
  pros text not null default '' check (char_length(pros) <= 400),
  cons text not null default '' check (char_length(cons) <= 300),
  nickname text not null default '수영러' check (char_length(nickname) <= 16),
  created_at timestamptz not null default now()
);

create index if not exists item_reviews_cat_idx on public.item_reviews (category, created_at desc);

-- ───────────────────────────────────────────────
-- 5. qna_posts / qna_replies / qna_votes — 수영 고민 Q&A
-- ───────────────────────────────────────────────
create table if not exists public.qna_posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  category text not null check (category in ('호흡', '자세', '초급반', '장비', '매너')),
  title text not null check (char_length(title) between 1 and 80),
  body text not null default '' check (char_length(body) <= 800),
  nickname text not null default '수영러' check (char_length(nickname) <= 16),
  created_at timestamptz not null default now()
);

create index if not exists qna_posts_cat_idx on public.qna_posts (category, created_at desc);

create table if not exists public.qna_replies (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.qna_posts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  nickname text not null default '수영러' check (char_length(nickname) <= 16),
  body text not null check (char_length(body) between 1 and 800),
  created_at timestamptz not null default now()
);

create index if not exists qna_replies_post_idx on public.qna_replies (post_id, created_at asc);

-- 공감(empathy) / 도움됐어요(helpful) 투표 — 한 사람이 같은 종류를 두 번 못 누르게 PK
create table if not exists public.qna_votes (
  post_id uuid not null references public.qna_posts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('empathy', 'helpful')),
  created_at timestamptz not null default now(),
  primary key (post_id, user_id, kind)
);

-- ───────────────────────────────────────────────
-- 6. swim_tips / swim_tip_votes — 💡 수영 팁 (공개)
-- ───────────────────────────────────────────────
create table if not exists public.swim_tips (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  category text not null check (category in ('영법·자세', '호흡', '장비관리', '자유수영 매너', '다이어트·체력', '대회·기록')),
  title text not null check (char_length(title) between 1 and 80),
  body text not null default '' check (char_length(body) <= 1000),
  nickname text not null default '수영러' check (char_length(nickname) <= 16),
  created_at timestamptz not null default now()
);

create index if not exists swim_tips_cat_idx on public.swim_tips (category, created_at desc);
create index if not exists swim_tips_created_idx on public.swim_tips (created_at desc);

-- 좋아요(like) / 북마크(bookmark) 토글 — 한 사람이 같은 종류를 두 번 못 누르게 PK
create table if not exists public.swim_tip_votes (
  tip_id uuid not null references public.swim_tips (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('like', 'bookmark')),
  created_at timestamptz not null default now(),
  primary key (tip_id, user_id, kind)
);

-- ───────────────────────────────────────────────
-- 7. market_posts — 🛍️ 수영 중고 판매 (공개)
-- ───────────────────────────────────────────────
create table if not exists public.market_posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  category text not null check (category in ('수영복', '수모', '수경', '오리발·장비', '가방·기타')),
  item_condition text not null default '거의 새것' check (item_condition in ('새상품', '거의 새것', '사용감 있음')),
  status text not null default '판매중' check (status in ('판매중', '예약중', '거래완료')),
  price integer not null default 0 check (price between 0 and 100000000),
  trade_method text not null default '직거래' check (trade_method in ('직거래', '택배', '둘 다')),
  region text not null default '' check (char_length(region) <= 40),
  contact text not null default '' check (char_length(contact) <= 120),
  description text not null default '' check (char_length(description) <= 600),
  nickname text not null default '수영러' check (char_length(nickname) <= 16),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists market_posts_created_idx on public.market_posts (created_at desc);
create index if not exists market_posts_cat_idx on public.market_posts (category, created_at desc);
create index if not exists market_posts_status_idx on public.market_posts (status, created_at desc);

-- ───────────────────────────────────────────────
-- updated_at 자동 갱신
-- ───────────────────────────────────────────────
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_touch on public.profiles;
create trigger profiles_touch
before update on public.profiles
for each row execute function public.touch_updated_at();

drop trigger if exists market_posts_touch on public.market_posts;
create trigger market_posts_touch
before update on public.market_posts
for each row execute function public.touch_updated_at();

-- ───────────────────────────────────────────────
-- RLS 켜기
-- ───────────────────────────────────────────────
alter table public.rooms        enable row level security;
alter table public.profiles     enable row level security;
alter table public.swim_logs    enable row level security;
alter table public.pool_reviews enable row level security;
alter table public.item_reviews enable row level security;
alter table public.qna_posts    enable row level security;
alter table public.qna_replies  enable row level security;
alter table public.qna_votes    enable row level security;
alter table public.swim_tips    enable row level security;
alter table public.swim_tip_votes enable row level security;
alter table public.market_posts enable row level security;

-- ── rooms: 누구나 읽기 (쓰기는 Dashboard/서비스 롤만)
drop policy if exists "rooms_read_all" on public.rooms;
create policy "rooms_read_all"
  on public.rooms for select
  using (true);

-- ── profiles: 모두 읽기 / 본인 행만 insert·update·delete
drop policy if exists "profiles_read_all" on public.profiles;
create policy "profiles_read_all"
  on public.profiles for select
  using (true);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
  on public.profiles for insert
  to authenticated
  with check (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

drop policy if exists "profiles_delete_own" on public.profiles;
create policy "profiles_delete_own"
  on public.profiles for delete
  to authenticated
  using (auth.uid() = id);

-- ── swim_logs: 본인 것만 전부 가능
drop policy if exists "swim_logs_select_own" on public.swim_logs;
create policy "swim_logs_select_own"
  on public.swim_logs for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "swim_logs_insert_own" on public.swim_logs;
create policy "swim_logs_insert_own"
  on public.swim_logs for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "swim_logs_update_own" on public.swim_logs;
create policy "swim_logs_update_own"
  on public.swim_logs for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "swim_logs_delete_own" on public.swim_logs;
create policy "swim_logs_delete_own"
  on public.swim_logs for delete
  to authenticated
  using (auth.uid() = user_id);

-- ── pool_reviews: 읽기 공개 / 쓰기·수정·삭제는 본인만
drop policy if exists "pool_reviews_read_all" on public.pool_reviews;
create policy "pool_reviews_read_all"
  on public.pool_reviews for select
  using (true);

drop policy if exists "pool_reviews_insert_own" on public.pool_reviews;
create policy "pool_reviews_insert_own"
  on public.pool_reviews for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "pool_reviews_update_own" on public.pool_reviews;
create policy "pool_reviews_update_own"
  on public.pool_reviews for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "pool_reviews_delete_own" on public.pool_reviews;
create policy "pool_reviews_delete_own"
  on public.pool_reviews for delete
  to authenticated
  using (auth.uid() = user_id);

-- ── item_reviews: 읽기 공개 / 쓰기·수정·삭제는 본인만
drop policy if exists "item_reviews_read_all" on public.item_reviews;
create policy "item_reviews_read_all"
  on public.item_reviews for select
  using (true);

drop policy if exists "item_reviews_insert_own" on public.item_reviews;
create policy "item_reviews_insert_own"
  on public.item_reviews for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "item_reviews_update_own" on public.item_reviews;
create policy "item_reviews_update_own"
  on public.item_reviews for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "item_reviews_delete_own" on public.item_reviews;
create policy "item_reviews_delete_own"
  on public.item_reviews for delete
  to authenticated
  using (auth.uid() = user_id);

-- ── qna_posts: 읽기 공개 / 쓰기·수정·삭제는 본인만
drop policy if exists "qna_posts_read_all" on public.qna_posts;
create policy "qna_posts_read_all"
  on public.qna_posts for select
  using (true);

drop policy if exists "qna_posts_insert_own" on public.qna_posts;
create policy "qna_posts_insert_own"
  on public.qna_posts for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "qna_posts_update_own" on public.qna_posts;
create policy "qna_posts_update_own"
  on public.qna_posts for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "qna_posts_delete_own" on public.qna_posts;
create policy "qna_posts_delete_own"
  on public.qna_posts for delete
  to authenticated
  using (auth.uid() = user_id);

-- ── qna_replies: 읽기 공개 / 쓰기·수정은 본인만 / 삭제는 본인 또는 질문 작성자
drop policy if exists "qna_replies_read_all" on public.qna_replies;
create policy "qna_replies_read_all"
  on public.qna_replies for select
  using (true);

drop policy if exists "qna_replies_insert_own" on public.qna_replies;
create policy "qna_replies_insert_own"
  on public.qna_replies for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "qna_replies_update_own" on public.qna_replies;
create policy "qna_replies_update_own"
  on public.qna_replies for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "qna_replies_delete_own_or_post_owner" on public.qna_replies;
create policy "qna_replies_delete_own_or_post_owner"
  on public.qna_replies for delete
  to authenticated
  using (
    auth.uid() = user_id
    or exists (
      select 1 from public.qna_posts p
      where p.id = qna_replies.post_id and p.user_id = auth.uid()
    )
  );

-- ── qna_votes: 읽기 공개 / 본인 표만 insert·delete (수정 불필요)
drop policy if exists "qna_votes_read_all" on public.qna_votes;
create policy "qna_votes_read_all"
  on public.qna_votes for select
  using (true);

drop policy if exists "qna_votes_insert_own" on public.qna_votes;
create policy "qna_votes_insert_own"
  on public.qna_votes for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "qna_votes_delete_own" on public.qna_votes;
create policy "qna_votes_delete_own"
  on public.qna_votes for delete
  to authenticated
  using (auth.uid() = user_id);

-- ── swim_tips: 읽기 공개 / 쓰기·수정·삭제는 본인만
drop policy if exists "swim_tips_read_all" on public.swim_tips;
create policy "swim_tips_read_all"
  on public.swim_tips for select
  using (true);

drop policy if exists "swim_tips_insert_own" on public.swim_tips;
create policy "swim_tips_insert_own"
  on public.swim_tips for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "swim_tips_update_own" on public.swim_tips;
create policy "swim_tips_update_own"
  on public.swim_tips for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "swim_tips_delete_own" on public.swim_tips;
create policy "swim_tips_delete_own"
  on public.swim_tips for delete
  to authenticated
  using (auth.uid() = user_id);

-- ── swim_tip_votes: 읽기 공개 / 본인 표만 insert·delete (수정 불필요)
drop policy if exists "swim_tip_votes_read_all" on public.swim_tip_votes;
create policy "swim_tip_votes_read_all"
  on public.swim_tip_votes for select
  using (true);

drop policy if exists "swim_tip_votes_insert_own" on public.swim_tip_votes;
create policy "swim_tip_votes_insert_own"
  on public.swim_tip_votes for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "swim_tip_votes_delete_own" on public.swim_tip_votes;
create policy "swim_tip_votes_delete_own"
  on public.swim_tip_votes for delete
  to authenticated
  using (auth.uid() = user_id);

-- ── market_posts: 읽기 공개 / 쓰기·수정(상태 변경)·삭제는 본인만
drop policy if exists "market_posts_read_all" on public.market_posts;
create policy "market_posts_read_all"
  on public.market_posts for select
  using (true);

drop policy if exists "market_posts_insert_own" on public.market_posts;
create policy "market_posts_insert_own"
  on public.market_posts for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "market_posts_update_own" on public.market_posts;
create policy "market_posts_update_own"
  on public.market_posts for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "market_posts_delete_own" on public.market_posts;
create policy "market_posts_delete_own"
  on public.market_posts for delete
  to authenticated
  using (auth.uid() = user_id);

-- ───────────────────────────────────────────────
-- 확인용 (선택): 만든 테이블 목록
-- ───────────────────────────────────────────────
-- select table_name, row_security_active(table_name)
-- from information_schema.tables
-- where table_schema = 'public'
--   and table_name in ('rooms','profiles','swim_logs','pool_reviews','item_reviews','qna_posts','qna_replies','qna_votes','swim_tips','swim_tip_votes','market_posts');
