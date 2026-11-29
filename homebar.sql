-- Home Bar🍸: Supabase SQL Editor에서 한 번 실행하세요.
create table if not exists public.homebar (
  user_id    uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  data       jsonb not null,
  updated_at timestamptz not null default now()
);
drop trigger if exists trg_homebar_touch on public.homebar;
create trigger trg_homebar_touch before insert or update on public.homebar for each row execute function public.touch_updated_at();
alter table public.homebar enable row level security;
drop policy if exists "own homebar" on public.homebar;
create policy "own homebar" on public.homebar for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.homebar to authenticated;
do $$ begin begin alter publication supabase_realtime add table public.homebar; exception when duplicate_object then null; end; end $$;
