-- Run this once in Supabase SQL Editor after the original setup.sql.
alter table public.profiles
  add column if not exists avatar text not null default '🎮';

-- Users may edit only their own username and profile icon.
drop policy if exists profile_update_own on public.profiles;
create policy profile_update_own on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

revoke update on public.profiles from anon, authenticated;
grant update (name, avatar) on public.profiles to authenticated;
