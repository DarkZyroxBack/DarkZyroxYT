-- DarkZyroxYT schema. Run once in the Supabase SQL Editor.
begin;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  username text,
  coins bigint not null default 0 check (coins >= 0),
  banned boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.transactions (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  amount bigint not null check (amount <> 0),
  balance_after bigint not null,
  kind text not null,
  description text not null,
  created_at timestamptz not null default now()
);
create index on public.transactions (user_id, id desc);

create table public.settings (
  id boolean primary key default true check (id),
  daily_amount int not null default 50 check (daily_amount >= 0),
  afk_per_minute int not null default 10 check (afk_per_minute >= 0),
  discord_url text not null default 'https://discord.com/invite/VBh4HWQB39' check (discord_url like 'https://%'),
  discord_amount int not null default 200 check (discord_amount >= 0)
);
insert into public.settings default values;

create table public.reward_state (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  daily_at timestamptz,
  discord_started_at timestamptz,
  discord_claimed_at timestamptz,
  afk_session uuid,
  afk_seen timestamptz,
  afk_seconds numeric not null default 0
);

create table public.link_offers (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  url text not null check (url like 'https://%'),
  reward int not null check (reward > 0),
  cooldown_hours int not null default 24 check (cooldown_hours >= 1),
  min_seconds int not null default 15 check (min_seconds >= 0),
  auto_approve boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
-- Return tokens are kept apart so that only the owner can read them.
create table public.link_secrets (
  offer_id uuid primary key references public.link_offers(id) on delete cascade,
  token text not null unique default replace(gen_random_uuid()::text, '-', '')
);
create table public.link_starts (
  user_id uuid references public.profiles(id) on delete cascade,
  offer_id uuid references public.link_offers(id) on delete cascade,
  started_at timestamptz not null default now(),
  primary key (user_id, offer_id)
);
create table public.reward_requests (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  offer_id uuid references public.link_offers(id) on delete set null,
  title text not null,
  reward int not null,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);

create table public.redeem_codes (
  code text primary key check (code = upper(code) and length(code) between 4 and 40),
  reward int not null check (reward > 0),
  max_uses int not null default 1 check (max_uses > 0),
  uses int not null default 0,
  expires_at timestamptz,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table public.redemptions (
  code text references public.redeem_codes(code) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (code, user_id)
);
create table public.redeem_attempts (
  user_id uuid not null references public.profiles(id) on delete cascade,
  at timestamptz not null default now()
);

create table public.resources (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null default '',
  kind text not null check (kind in ('file','zip','folder','link')),
  price int not null default 0 check (price >= 0),
  thumbnail_url text,
  published boolean not null default false,
  created_at timestamptz not null default now()
);
create table public.resource_links (
  resource_id uuid primary key references public.resources(id) on delete cascade,
  url text not null check (url like 'https://%')
);
create table public.resource_files (
  id uuid primary key default gen_random_uuid(),
  resource_id uuid not null references public.resources(id) on delete cascade,
  name text not null,
  storage_path text not null unique
);
create table public.purchases (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  resource_id uuid references public.resources(id) on delete set null,
  title text not null,
  price int not null,
  created_at timestamptz not null default now(),
  unique (user_id, resource_id)
);

-- ---------- identity ----------
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, username)
  values (new.id, new.email,
    left(coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)), 40))
  on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();
insert into public.profiles (id, email, username)
  select id, email, split_part(email, '@', 1) from auth.users on conflict do nothing;

-- Owner = the verified account with this email.
create function public.is_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from auth.users
    where id = auth.uid() and lower(email) = 'darkzyrox5@gmail.com'
      and email_confirmed_at is not null)
$$;

create function public.handle_new_offer() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.link_secrets (offer_id) values (new.id);
  return new;
end $$;
create trigger on_offer_created after insert on public.link_offers
  for each row execute function public.handle_new_offer();

-- ---------- internal helpers (not callable from the website) ----------
-- Locks the caller's wallet row, so one user's requests run one at a time.
create function public._me() returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare p public.profiles;
begin
  if not exists (select 1 from auth.users where id = auth.uid() and email_confirmed_at is not null) then
    raise exception 'Please sign in with a verified account';
  end if;
  select * into p from public.profiles where id = auth.uid() for update;
  if p.id is null then raise exception 'Wallet not found'; end if;
  if p.banned then raise exception 'This account is suspended'; end if;
  insert into public.reward_state (user_id) values (p.id) on conflict do nothing;
  return p;
end $$;

create function public._credit(uid uuid, amt bigint, k text, descr text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare bal bigint;
begin
  if amt = 0 then
    select coins into bal from public.profiles where id = uid;
    return bal;
  end if;
  update public.profiles set coins = coins + amt where id = uid and coins + amt >= 0
    returning coins into bal;
  if bal is null then raise exception 'Not enough coins'; end if;
  insert into public.transactions (user_id, amount, balance_after, kind, description)
    values (uid, amt, bal, k, descr);
  return bal;
end $$;

-- ---------- rewards ----------
create function public.claim_daily() returns bigint
language plpgsql security definer set search_path = '' as $$
declare p public.profiles := public._me(); last timestamptz; amt int;
begin
  select daily_at into last from public.reward_state where user_id = p.id;
  if last > clock_timestamp() - interval '24 hours' then
    raise exception 'Daily reward already claimed';
  end if;
  select daily_amount into amt from public.settings;
  update public.reward_state set daily_at = clock_timestamp() where user_id = p.id;
  perform public._credit(p.id, amt, 'daily', 'Daily login reward');
  return amt;
end $$;

create function public.discord_start() returns void
language plpgsql security definer set search_path = '' as $$
declare p public.profiles := public._me();
begin
  update public.reward_state set discord_started_at = clock_timestamp() where user_id = p.id;
end $$;

create function public.discord_claim() returns bigint
language plpgsql security definer set search_path = '' as $$
declare p public.profiles := public._me(); s public.reward_state; amt int;
begin
  select * into s from public.reward_state where user_id = p.id;
  if s.discord_claimed_at is not null then raise exception 'Discord reward already claimed'; end if;
  if s.discord_started_at is null then raise exception 'Open the Discord invite first'; end if;
  if s.discord_started_at > clock_timestamp() - interval '3 seconds' then
    raise exception 'Stay on the website for 3 seconds';
  end if;
  select discord_amount into amt from public.settings;
  update public.reward_state set discord_claimed_at = clock_timestamp() where user_id = p.id;
  perform public._credit(p.id, amt, 'discord', 'Discord visit reward');
  return amt;
end $$;

-- Only one AFK session per account: starting a new one ends the old one.
create function public.afk_start() returns uuid
language plpgsql security definer set search_path = '' as $$
declare p public.profiles := public._me(); sid uuid := gen_random_uuid();
begin
  update public.reward_state set afk_session = sid, afk_seen = clock_timestamp(), afk_seconds = 0
    where user_id = p.id;
  return sid;
end $$;

-- Time is measured by the database clock. A gap over 90s resets the partial minute.
create function public.afk_beat(sid uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.profiles := public._me(); s public.reward_state; gap numeric;
  acc numeric; mins int; rate int; t timestamptz := clock_timestamp();
begin
  select * into s from public.reward_state where user_id = p.id;
  if s.afk_session is distinct from sid then return jsonb_build_object('active', false); end if;
  gap := extract(epoch from t - s.afk_seen);
  if gap > 90 then acc := 0; else acc := s.afk_seconds + gap; end if;
  mins := floor(acc / 60);
  acc := acc - mins * 60;
  update public.reward_state set afk_seen = t, afk_seconds = acc where user_id = p.id;
  select afk_per_minute into rate from public.settings;
  if mins > 0 then
    perform public._credit(p.id, mins * rate, 'afk', 'AFK area: ' || mins || ' minute(s)');
  end if;
  return jsonb_build_object('active', true, 'awarded', mins * rate, 'seconds', floor(acc));
end $$;

create function public.link_start(oid uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare p public.profiles := public._me(); o public.link_offers;
begin
  select * into o from public.link_offers where id = oid and active;
  if o.id is null then raise exception 'Offer not available'; end if;
  insert into public.link_starts (user_id, offer_id, started_at) values (p.id, oid, clock_timestamp())
    on conflict (user_id, offer_id) do update set started_at = excluded.started_at;
  return o.url;
end $$;

create function public.link_complete(tok text) returns text
language plpgsql security definer set search_path = '' as $$
declare p public.profiles := public._me(); o public.link_offers; st timestamptz;
begin
  select lo.* into o from public.link_offers lo
    join public.link_secrets ls on ls.offer_id = lo.id where ls.token = tok and lo.active;
  if o.id is null then raise exception 'Invalid reward link'; end if;
  select started_at into st from public.link_starts where user_id = p.id and offer_id = o.id;
  if st is null then raise exception 'Start this offer from the Earn page first'; end if;
  if st > clock_timestamp() - make_interval(secs => o.min_seconds) then
    raise exception 'Completed too quickly. Open the link again from the Earn page';
  end if;
  if exists (select 1 from public.reward_requests where user_id = p.id and offer_id = o.id
      and (status = 'pending' or (status = 'approved'
        and created_at > clock_timestamp() - make_interval(hours => o.cooldown_hours)))) then
    raise exception 'Already claimed. Try again after the cooldown';
  end if;
  delete from public.link_starts where user_id = p.id and offer_id = o.id;
  insert into public.reward_requests (user_id, offer_id, title, reward, status)
    values (p.id, o.id, o.title, o.reward, case when o.auto_approve then 'approved' else 'pending' end);
  if o.auto_approve then
    perform public._credit(p.id, o.reward, 'linkvertise', o.title);
    return 'approved';
  end if;
  return 'pending';
end $$;

-- Returns a result instead of raising, so failed attempts are still counted.
create function public.redeem(input text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.profiles := public._me(); c public.redeem_codes; tries int;
begin
  select count(*) into tries from public.redeem_attempts
    where user_id = p.id and at > clock_timestamp() - interval '10 minutes';
  if tries >= 10 then
    return jsonb_build_object('ok', false, 'message', 'Too many wrong codes. Wait 10 minutes');
  end if;
  select * into c from public.redeem_codes where code = upper(trim(input)) for update;
  if c.code is null or not c.active or c.expires_at < clock_timestamp() or c.uses >= c.max_uses then
    insert into public.redeem_attempts (user_id) values (p.id);
    return jsonb_build_object('ok', false, 'message', 'Invalid, expired or fully used code');
  end if;
  if exists (select 1 from public.redemptions where code = c.code and user_id = p.id) then
    return jsonb_build_object('ok', false, 'message', 'You already used this code');
  end if;
  insert into public.redemptions (code, user_id) values (c.code, p.id);
  update public.redeem_codes set uses = uses + 1 where code = c.code;
  perform public._credit(p.id, c.reward, 'redeem', 'Redeem code ' || c.code);
  return jsonb_build_object('ok', true, 'message', '+' || c.reward || ' coins');
end $$;

create function public.buy_resource(rid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.profiles := public._me(); r public.resources;
begin
  if exists (select 1 from public.purchases where user_id = p.id and resource_id = rid) then return; end if;
  select * into r from public.resources where id = rid and published for share;
  if r.id is null then raise exception 'Resource not available'; end if;
  perform public._credit(p.id, -r.price, 'purchase', 'Bought ' || r.title);
  insert into public.purchases (user_id, resource_id, title, price) values (p.id, rid, r.title, r.price);
end $$;

-- ---------- owner actions ----------
create function public.admin_adjust(uid uuid, amt bigint, reason text) returns bigint
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_owner() then raise exception 'Owner only'; end if;
  return public._credit(uid, amt, 'admin', coalesce(nullif(trim(reason), ''), 'Owner adjustment'));
end $$;

create function public.admin_set_banned(uid uuid, value boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_owner() then raise exception 'Owner only'; end if;
  if uid = auth.uid() then raise exception 'You cannot suspend yourself'; end if;
  update public.profiles set banned = value where id = uid;
end $$;

create function public.admin_review(req bigint, approve boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.reward_requests;
begin
  if not public.is_owner() then raise exception 'Owner only'; end if;
  update public.reward_requests
    set status = case when approve then 'approved' else 'rejected' end, reviewed_at = now()
    where id = req and status = 'pending' returning * into r;
  if r.id is null then raise exception 'Request already reviewed'; end if;
  if approve then perform public._credit(r.user_id, r.reward, 'linkvertise', r.title); end if;
end $$;

create function public.admin_stats() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_owner() then raise exception 'Owner only'; end if;
  return jsonb_build_object(
    'Users', (select count(*) from public.profiles),
    'Coins in wallets', (select coalesce(sum(coins), 0) from public.profiles),
    'Coins earned', (select coalesce(sum(amount), 0) from public.transactions where amount > 0),
    'Coins spent', (select coalesce(-sum(amount), 0) from public.transactions where kind = 'purchase'),
    'Purchases', (select count(*) from public.purchases),
    'Resources', (select count(*) from public.resources),
    'Pending requests', (select count(*) from public.reward_requests where status = 'pending'));
end $$;

-- ---------- permissions ----------
do $$ declare t text; begin
  foreach t in array array['profiles','transactions','settings','reward_state','link_offers','link_secrets',
    'link_starts','reward_requests','redeem_codes','redemptions','redeem_attempts','resources',
    'resource_links','resource_files','purchases'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end $$;
grant select on public.settings, public.resources, public.purchases to anon; -- RLS hides all purchases from anon
grant update on public.settings to authenticated;
grant insert, update, delete on public.link_offers, public.redeem_codes, public.resources,
  public.resource_links, public.resource_files to authenticated;

create policy own_read on public.profiles for select using (id = auth.uid() or public.is_owner());
create policy own_read on public.transactions for select using (user_id = auth.uid() or public.is_owner());
create policy own_read on public.reward_state for select using (user_id = auth.uid());
create policy own_read on public.reward_requests for select using (user_id = auth.uid() or public.is_owner());
create policy own_read on public.purchases for select using (user_id = auth.uid() or public.is_owner());
create policy public_read on public.settings for select using (true);
create policy owner_write on public.settings for update using (public.is_owner()) with check (public.is_owner());
create policy owner_all on public.link_offers for all using (public.is_owner()) with check (public.is_owner());
create policy owner_read on public.link_secrets for select using (public.is_owner());
create policy owner_all on public.redeem_codes for all using (public.is_owner()) with check (public.is_owner());
create policy owner_all on public.resources for all using (public.is_owner()) with check (public.is_owner());
create policy published_read on public.resources for select using (
  published or exists (select 1 from public.purchases p where p.resource_id = resources.id and p.user_id = auth.uid()));
-- Offer URLs are only handed out by link_start(), so users see a limited view.
create view public.offers_public as
  select id, title, reward, cooldown_hours, auto_approve from public.link_offers where active;
revoke all on public.offers_public from anon, authenticated;
grant select on public.offers_public to anon, authenticated;

create function public.has_access(rid text) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_owner() or exists (select 1 from public.purchases
    where user_id = auth.uid() and resource_id::text = rid)
$$;
create policy buyer_read on public.resource_links for select using (public.has_access(resource_id::text));
create policy buyer_read on public.resource_files for select using (public.has_access(resource_id::text));
create policy owner_all on public.resource_links for all using (public.is_owner()) with check (public.is_owner());
create policy owner_all on public.resource_files for all using (public.is_owner()) with check (public.is_owner());

-- Functions: nothing is callable unless granted here.
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.is_owner(), public.has_access(text) to anon, authenticated;
grant execute on function public.claim_daily(), public.discord_start(), public.discord_claim(),
  public.afk_start(), public.afk_beat(uuid), public.link_start(uuid), public.link_complete(text),
  public.redeem(text), public.buy_resource(uuid), public.admin_adjust(uuid,bigint,text),
  public.admin_set_banned(uuid,boolean), public.admin_review(bigint,boolean), public.admin_stats()
  to authenticated;

-- ---------- private file storage ----------
insert into storage.buckets (id, name, public) values ('resources', 'resources', false)
  on conflict (id) do nothing;
create policy resources_read on storage.objects for select to authenticated
  using (bucket_id = 'resources' and public.has_access(split_part(name, '/', 1)));
create policy resources_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'resources' and public.is_owner());
create policy resources_delete on storage.objects for delete to authenticated
  using (bucket_id = 'resources' and public.is_owner());

-- Live balance updates.
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.profiles;
  end if;
end $$;

commit;
