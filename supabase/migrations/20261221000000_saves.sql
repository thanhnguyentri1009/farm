-- Bản lưu game: mỗi tài khoản một dòng, data chứa toàn bộ state đã persist
-- ({ "farm-save-v4": {...}, "farm-buildings-v1": {...} }), xem src/game/cloudSave.ts
create table if not exists public.saves (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  username   text unique not null check (username ~ '^[a-z0-9_]{3,20}$'),
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- Row Level Security: mỗi người chỉ đọc/ghi được bản lưu của chính mình
alter table public.saves enable row level security;

drop policy if exists "read own save" on public.saves;
drop policy if exists "insert own save" on public.saves;
drop policy if exists "update own save" on public.saves;

create policy "read own save" on public.saves
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "insert own save" on public.saves
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "update own save" on public.saves
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- chỉ người đã đăng nhập mới chạm được vào bảng; khách (anon) không có quyền gì
revoke all on public.saves from anon;
grant select, insert, update on public.saves to authenticated;
