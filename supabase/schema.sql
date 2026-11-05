-- 물섬(MULSEOM) Supabase 스키마 초안 (아직 어디에도 적용하지 않음)
-- 사용법: 개발용 프로젝트(mulseom-dev) → SQL Editor 에서 먼저 실행 → 검증 후 운영용(mulseom-prod)에 동일하게 실행
-- 원칙: 모든 테이블 RLS 활성화, 본인 데이터만 읽기/쓰기

-- 1) 프로필: Supabase Auth 사용자 1명당 1행
create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  nickname    text not null check (char_length(nickname) between 2 and 16),
  character   jsonb not null default '{}'::jsonb,   -- 헤어·피부·의상 등 CuteCharacter 설정
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- 2) 게임 진행 데이터: 도감·친밀도·보물·아지트 배치 (기존 localStorage 프로필 구조를 그대로 담는 JSON)
create table if not exists public.player_saves (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  save_data   jsonb not null default '{}'::jsonb,
  version     int  not null default 1,
  updated_at  timestamptz not null default now()
);

-- 3) 도감 발견 기록 (통계·랭킹 등에 쓰려면 행 단위로 따로 보관)
create table if not exists public.dex_entries (
  user_id       uuid not null references auth.users (id) on delete cascade,
  species_id    text not null,
  discovered_at timestamptz not null default now(),
  affinity      int  not null default 0,
  primary key (user_id, species_id)
);

-- 4) (선택) 채팅 기록 보관 — 실시간 채팅 자체는 Realtime Broadcast로 처리하고, 신고 대응용으로만 저장
create table if not exists public.chat_messages (
  id         bigint generated always as identity primary key,
  room_id    text not null,
  user_id    uuid not null references auth.users (id) on delete cascade,
  body       text not null check (char_length(body) between 1 and 120),
  created_at timestamptz not null default now()
);

alter table public.profiles      enable row level security;
alter table public.player_saves  enable row level security;
alter table public.dex_entries   enable row level security;
alter table public.chat_messages enable row level security;

-- 프로필: 닉네임·외형은 다른 이용자도 볼 수 있음(캐릭터 렌더용), 수정은 본인만
create policy "profiles_read_all"   on public.profiles for select using (true);
create policy "profiles_insert_own" on public.profiles for insert with check (auth.uid() = id);
create policy "profiles_update_own" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);

-- 저장 데이터·도감: 본인만
create policy "saves_own" on public.player_saves for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "dex_own"   on public.dex_entries  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 채팅 기록: 로그인 사용자는 읽기, 작성은 본인 명의로만
create policy "chat_read_authed" on public.chat_messages for select using (auth.role() = 'authenticated');
create policy "chat_insert_own"  on public.chat_messages for insert with check (auth.uid() = user_id);
