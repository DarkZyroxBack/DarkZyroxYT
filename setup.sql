-- DarkZyroxYT: complete Supabase setup + upgrade script.
-- Run the whole file once in Supabase Dashboard > SQL Editor.
-- Includes Auth profiles, coins, website-only interactions, resources, and leaderboard.

create extension if not exists pgcrypto;

-- ---------------- Profiles / user accounts ----------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null default 'Player',
  avatar text not null default '🎮',
  coins integer not null default 0 check (coins >= 0),
  role text not null default 'user',
  last_daily date,
  last_share date,
  discord_claimed boolean not null default false
);
alter table public.profiles add column if not exists avatar text not null default '🎮';
alter table public.profiles add column if not exists last_share date;
alter table public.profiles add column if not exists discord_claimed boolean not null default false;

create table if not exists public.coin_awards (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  action text not null,
  reference text not null,
  amount integer not null check(amount>0),
  created_at timestamptz not null default now(),
  unique(user_id,action,reference)
);
alter table public.coin_awards enable row level security;
drop policy if exists coin_awards_select_own on public.coin_awards;
create policy coin_awards_select_own on public.coin_awards for select to authenticated using(user_id=auth.uid());
grant select on public.coin_awards to authenticated;

create or replace function public.is_owner()
returns boolean language sql stable security definer set search_path=public,auth as $$
  select exists(select 1 from auth.users u where u.id=auth.uid()
    and lower(u.email)='darkzyrox5@gmail.com' and u.email_confirmed_at is not null);
$$;
create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path=public as $$
  select public.is_owner() or exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='admin');
$$;

create or replace function public.new_user_profile()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  insert into public.profiles(id,name,avatar)
  values(new.id, left(coalesce(nullif(new.raw_user_meta_data->>'full_name',''),nullif(split_part(coalesce(new.email,''),'@',1),''),'Player'),24),'🎮')
  on conflict(id) do nothing;
  if new.email_confirmed_at is not null then
    insert into public.coin_awards(user_id,action,reference,amount)
    values(new.id,'email_verified','account',500) on conflict do nothing;
    if found then update public.profiles set coins=coins+500 where id=new.id; end if;
  end if;
  return new;
end $$;
drop trigger if exists on_signup on auth.users;
drop trigger if exists on_auth_user_created_profile on auth.users;
create trigger on_auth_user_created_profile after insert on auth.users
for each row execute function public.new_user_profile();

create or replace function public.award_email_verification_bonus()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if old.email_confirmed_at is null and new.email_confirmed_at is not null then
    insert into public.coin_awards(user_id,action,reference,amount)
    values(new.id,'email_verified','account',500) on conflict do nothing;
    if found then update public.profiles set coins=coins+500 where id=new.id; end if;
  end if;
  return new;
end $$;
drop trigger if exists on_email_confirmed_coin_bonus on auth.users;
create trigger on_email_confirmed_coin_bonus after update of email_confirmed_at on auth.users
for each row execute function public.award_email_verification_bonus();

-- Backfill old accounts and award the email-verification bonus only once.
insert into public.profiles(id,name)
select u.id,left(coalesce(nullif(u.raw_user_meta_data->>'full_name',''),nullif(split_part(coalesce(u.email,''),'@',1),''),'Player'),24)
from auth.users u on conflict(id) do nothing;
with newly_awarded as (
  insert into public.coin_awards(user_id,action,reference,amount)
  select u.id,'email_verified','account',500 from auth.users u where u.email_confirmed_at is not null
  on conflict(user_id,action,reference) do nothing returning user_id
)
update public.profiles p set coins=p.coins+500 from newly_awarded a where p.id=a.user_id;

alter table public.profiles enable row level security;
drop policy if exists own on public.profiles;
drop policy if exists profile_select_own on public.profiles;
create policy profile_select_own on public.profiles for select to authenticated using(id=auth.uid());
drop policy if exists profile_update_own on public.profiles;
create policy profile_update_own on public.profiles for update to authenticated using(id=auth.uid()) with check(id=auth.uid());
revoke all on public.profiles from anon;
revoke update on public.profiles from authenticated;
grant select on public.profiles to authenticated;
grant update(name,avatar) on public.profiles to authenticated;

-- ---------------- Existing resources / redeem codes ----------------
create table if not exists public.items (
  id bigint generated always as identity primary key,
  name text not null,
  kind text not null check(kind in ('folder','file','link')),
  parent bigint references public.items(id) on delete cascade,
  cost integer not null default 0 check(cost>=0)
);
create table if not exists public.secrets(item_id bigint primary key references public.items(id) on delete cascade,url text);
create table if not exists public.purchases(user_id uuid references auth.users(id) on delete cascade,item_id bigint references public.items(id) on delete cascade,primary key(user_id,item_id));
create table if not exists public.codes(code text primary key,coins integer not null check(coins>0));
create table if not exists public.claims(user_id uuid references auth.users(id) on delete cascade,code text references public.codes(code) on delete cascade,primary key(user_id,code));

alter table public.items enable row level security;
alter table public.secrets enable row level security;
alter table public.purchases enable row level security;
alter table public.codes enable row level security;
alter table public.claims enable row level security;
drop policy if exists see on public.items;
drop policy if exists items_public_read on public.items;
create policy items_public_read on public.items for select using(true);
drop policy if exists del on public.items;
drop policy if exists items_staff_delete on public.items;
create policy items_staff_delete on public.items for delete to authenticated using(public.is_staff());
drop policy if exists purchases_select_own on public.purchases;
create policy purchases_select_own on public.purchases for select to authenticated using(user_id=auth.uid());
drop policy if exists claims_select_own on public.claims;
create policy claims_select_own on public.claims for select to authenticated using(user_id=auth.uid());
grant select on public.items to anon,authenticated;
grant delete on public.items to authenticated;
grant select on public.purchases,public.claims to authenticated;

create or replace function public.add_item(n text,k text,p bigint,c integer,u text)
returns boolean language plpgsql security definer set search_path=public as $$
declare new_id bigint;
begin
  if not public.is_staff() then raise exception 'Admins only'; end if;
  if k not in ('folder','file','link') then raise exception 'Invalid item type'; end if;
  if k<>'folder' and coalesce(u,'') !~ '^https://' then raise exception 'Add an https link or upload a file'; end if;
  insert into public.items(name,kind,parent,cost) values(left(n,120),k,p,greatest(c,0)) returning id into new_id;
  insert into public.secrets(item_id,url) values(new_id,case when k='folder' then 'folder' else u end);
  return true;
end $$;

create or replace function public.open_item(i bigint)
returns text language plpgsql security definer set search_path=public as $$
declare price integer; target_url text;
begin
  if auth.uid() is null then raise exception 'Log in first'; end if;
  if not public.is_staff() then
    if exists(
      with recursive up as (
        select x.* from public.items x where x.id=(select parent from public.items where id=i)
        union all select x.* from public.items x join up on x.id=up.parent
      ) select 1 from up where cost>0 and not exists(
        select 1 from public.purchases pu where pu.user_id=auth.uid() and pu.item_id=up.id
      )
    ) then raise exception 'Unlock the folder first'; end if;
    select cost into price from public.items where id=i;
    if price is null then raise exception 'Item not found'; end if;
    if price>0 then
      insert into public.purchases(user_id,item_id) values(auth.uid(),i) on conflict do nothing;
      if found then
        update public.profiles set coins=coins-price where id=auth.uid() and coins>=price;
        if not found then raise exception 'Not enough coins'; end if;
      end if;
    end if;
  end if;
  select url into target_url from public.secrets where item_id=i;
  return target_url;
end $$;

-- ---------------- Safe website-only rewards ----------------
create or replace function public.award_once(p_action text,p_reference text,p_amount integer)
returns integer language plpgsql security definer set search_path=public as $$
declare award_id bigint;
begin
  if auth.uid() is null then raise exception 'Log in first'; end if;
  insert into public.coin_awards(user_id,action,reference,amount)
  values(auth.uid(),p_action,p_reference,p_amount)
  on conflict(user_id,action,reference) do nothing returning id into award_id;
  if award_id is null then raise exception 'You already earned this reward'; end if;
  update public.profiles set coins=coins+p_amount where id=auth.uid();
  return p_amount;
end $$;

-- Earlier site versions defined these same RPCs with boolean return types.
-- Drop them first so this upgrade can safely replace them with integer coin amounts.
drop function if exists public.daily();
drop function if exists public.claim_share();
drop function if exists public.claim_discord();

create or replace function public.daily()
returns integer language plpgsql security definer set search_path=public as $$
begin
  update public.profiles set last_daily=current_date where id=auth.uid();
  return public.award_once('daily_login',current_date::text,10);
end $$;
create or replace function public.claim_share()
returns integer language plpgsql security definer set search_path=public as $$
begin
  update public.profiles set last_share=current_date where id=auth.uid();
  return public.award_once('website_share',current_date::text,50);
end $$;
create or replace function public.claim_discord()
returns integer language plpgsql security definer set search_path=public as $$
begin
  update public.profiles set discord_claimed=true where id=auth.uid();
  return public.award_once('discord_visit','account',100);
end $$;
create or replace function public.claim_profile_bonus()
returns integer language plpgsql security definer set search_path=public as $$
declare profile_name text;
begin
  select name into profile_name from public.profiles where id=auth.uid();
  if profile_name is null or length(trim(profile_name))<2 then raise exception 'Set a username first'; end if;
  return public.award_once('profile_complete','account',25);
end $$;
create or replace function public.redeem(c text)
returns boolean language plpgsql security definer set search_path=public as $$
declare n integer;
begin
  if auth.uid() is null then raise exception 'Log in first'; end if;
  select coins into n from public.codes where code=upper(trim(c));
  if n is null then raise exception 'Wrong code'; end if;
  insert into public.claims(user_id,code) values(auth.uid(),upper(trim(c)));
  update public.profiles set coins=coins+n where id=auth.uid();
  return true;
exception when unique_violation then raise exception 'Code already used';
end $$;
create or replace function public.add_code(c text,n integer)
returns boolean language plpgsql security definer set search_path=public as $$
begin
  if not public.is_owner() then raise exception 'Owner only'; end if;
  insert into public.codes(code,coins) values(upper(trim(c)),n);
  return true;
end $$;
create or replace function public.set_admin(e text,make boolean)
returns boolean language plpgsql security definer set search_path=public,auth as $$
begin
  if not public.is_owner() then raise exception 'Owner only'; end if;
  update public.profiles set role=case when make then 'admin' else 'user' end
  where id=(select id from auth.users where lower(email)=lower(trim(e)));
  if not found then raise exception 'That email has not registered yet'; end if;
  return true;
end $$;

-- Website comments are stored here only; they are never posted to YouTube.
create table if not exists public.site_comments (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  media_id text not null,
  media_type text not null check(media_type in ('videos','shorts')),
  content text not null check(length(content) between 2 and 1000),
  created_at timestamptz not null default now()
);
create table if not exists public.site_likes (
  user_id uuid not null references auth.users(id) on delete cascade,
  media_id text not null,
  media_type text not null check(media_type in ('videos','shorts')),
  created_at timestamptz not null default now(),
  primary key(user_id,media_id,media_type)
);
alter table public.site_comments enable row level security;
alter table public.site_likes enable row level security;

create or replace function public.add_site_comment(p_media_id text,p_media_type text,p_content text)
returns integer language plpgsql security definer set search_path=public as $$
declare comment_id bigint;
begin
  if auth.uid() is null then raise exception 'Log in to comment'; end if;
  if p_media_type not in ('videos','shorts') or coalesce(p_media_id,'') !~ '^[A-Za-z0-9_-]{6,20}$' then raise exception 'Invalid post'; end if;
  if length(trim(p_content))<2 or length(trim(p_content))>1000 then raise exception 'Comment must be 2–1,000 characters'; end if;
  if exists(select 1 from public.site_comments where user_id=auth.uid() and created_at>now()-interval '30 seconds') then
    raise exception 'Please wait 30 seconds between comments';
  end if;
  insert into public.site_comments(user_id,media_id,media_type,content)
  values(auth.uid(),p_media_id,p_media_type,trim(p_content)) returning id into comment_id;
  insert into public.coin_awards(user_id,action,reference,amount)
  values(auth.uid(),'site_comment',comment_id::text,10);
  update public.profiles set coins=coins+10 where id=auth.uid();
  return 10;
end $$;

create or replace function public.like_site_media(p_media_id text,p_media_type text)
returns integer language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is null then raise exception 'Log in to like'; end if;
  if p_media_type not in ('videos','shorts') or coalesce(p_media_id,'') !~ '^[A-Za-z0-9_-]{6,20}$' then raise exception 'Invalid post'; end if;
  insert into public.site_likes(user_id,media_id,media_type) values(auth.uid(),p_media_id,p_media_type);
  insert into public.coin_awards(user_id,action,reference,amount)
  values(auth.uid(),'site_like',p_media_type||':'||p_media_id,20);
  update public.profiles set coins=coins+20 where id=auth.uid();
  return 20;
exception when unique_violation then raise exception 'You already liked this post';
end $$;

create or replace function public.site_media_stats(p_media_id text,p_media_type text)
returns table(likes_count bigint,comments_count bigint,viewer_liked boolean)
language sql stable security definer set search_path=public as $$
  select
    (select count(*) from public.site_likes l where l.media_id=p_media_id and l.media_type=p_media_type),
    (select count(*) from public.site_comments c where c.media_id=p_media_id and c.media_type=p_media_type),
    exists(select 1 from public.site_likes l where l.media_id=p_media_id and l.media_type=p_media_type and l.user_id=auth.uid());
$$;
create or replace function public.list_site_comments(p_media_id text,p_media_type text)
returns table(username text,avatar text,content text,created_at timestamptz)
language sql stable security definer set search_path=public as $$
  select coalesce(p.name,'Player'),coalesce(p.avatar,'🎮'),c.content,c.created_at
  from public.site_comments c join public.profiles p on p.id=c.user_id
  where c.media_id=p_media_id and c.media_type=p_media_type
  order by c.created_at desc limit 30;
$$;

create or replace function public.coin_leaderboard()
returns table(username text,avatar text,coins integer)
language sql stable security definer set search_path=public as $$
  select coalesce(p.name,'Player')::text,coalesce(p.avatar,'🎮')::text,p.coins::integer
  from public.profiles p order by p.coins desc,p.name asc limit 10;
$$;

-- ---------------- Storage for admin resources ----------------
insert into storage.buckets(id,name,public) values('files','files',true) on conflict(id) do nothing;
drop policy if exists staff_upload on storage.objects;
create policy staff_upload on storage.objects for insert to authenticated with check(bucket_id='files' and public.is_staff());

-- ---------------- Permissions ----------------
revoke all on function public.is_owner() from public,anon;
revoke all on function public.is_staff() from public,anon;
revoke all on function public.add_item(text,text,bigint,integer,text) from public,anon;
revoke all on function public.open_item(bigint) from public,anon;
revoke all on function public.award_once(text,text,integer) from public,anon,authenticated;
revoke all on function public.daily() from public,anon;
revoke all on function public.claim_share() from public,anon;
revoke all on function public.claim_discord() from public,anon;
revoke all on function public.claim_profile_bonus() from public,anon;
revoke all on function public.redeem(text) from public,anon;
revoke all on function public.add_code(text,integer) from public,anon;
revoke all on function public.set_admin(text,boolean) from public,anon;
revoke all on function public.add_site_comment(text,text,text) from public,anon;
revoke all on function public.like_site_media(text,text) from public,anon;
revoke all on function public.site_media_stats(text,text) from public;
revoke all on function public.list_site_comments(text,text) from public;
revoke all on function public.coin_leaderboard() from public;

grant execute on function public.is_owner(),public.is_staff() to authenticated;
grant execute on function public.add_item(text,text,bigint,integer,text),public.open_item(bigint) to authenticated;
grant execute on function public.daily(),public.claim_share(),public.claim_discord(),public.claim_profile_bonus(),public.redeem(text),public.add_code(text,integer),public.set_admin(text,boolean) to authenticated;
grant execute on function public.add_site_comment(text,text,text),public.like_site_media(text,text) to authenticated;
grant execute on function public.site_media_stats(text,text),public.list_site_comments(text,text) to anon,authenticated;
grant execute on function public.coin_leaderboard() to anon,authenticated;

revoke all on public.secrets,public.codes,public.site_comments,public.site_likes from anon,authenticated;
grant select on public.items to anon,authenticated;
