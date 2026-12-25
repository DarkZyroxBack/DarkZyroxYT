-- Run once in Supabase SQL Editor after your existing setup.sql.
-- Safely exposes only public leaderboard fields (never emails or IDs).
create or replace function public.coin_leaderboard()
returns table(username text, avatar text, coins int)
language sql
security definer
set search_path = public
as $$
  select coalesce(p.name, 'Player')::text,
         coalesce(p.avatar, '🎮')::text,
         coalesce(p.coins, 0)::int
  from public.profiles p
  order by p.coins desc, p.name asc
  limit 10;
$$;

grant execute on function public.coin_leaderboard() to anon, authenticated;
