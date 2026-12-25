-- Supabase > SQL Editor e puro file ta paste kore Run din (ekbar)
create table profiles(id uuid primary key references auth.users on delete cascade, name text, avatar text not null default '🎮', coins int not null default 0 check (coins>=0), role text not null default 'user', last_daily date, discord_claimed boolean not null default false);
create table items(id bigint generated always as identity primary key, name text not null, kind text not null check (kind in ('folder','file','link')), parent bigint references items on delete cascade, cost int not null default 0 check (cost>=0));
create table secrets(item_id bigint primary key references items on delete cascade, url text);
create table purchases(user_id uuid references auth.users on delete cascade, item_id bigint references items on delete cascade, primary key(user_id,item_id));
create table codes(code text primary key, coins int not null check (coins>0));
create table claims(user_id uuid references auth.users on delete cascade, code text, primary key(user_id,code));

create function is_owner() returns boolean language sql security definer set search_path=public as
$$ select exists(select 1 from auth.users where id=auth.uid() and lower(email)='darkzyrox5@gmail.com' and email_confirmed_at is not null) $$;
create function is_staff() returns boolean language sql security definer set search_path=public as
$$ select is_owner() or exists(select 1 from profiles where id=auth.uid() and role='admin') $$;

create function new_user() returns trigger language plpgsql security definer set search_path=public as
$$ begin insert into profiles(id,name) values(new.id, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email,'@',1), 'Player')); return new; end $$;
create trigger on_signup after insert on auth.users for each row execute function new_user();

alter table profiles enable row level security;
alter table items enable row level security;
alter table secrets enable row level security;
alter table purchases enable row level security;
alter table codes enable row level security;
alter table claims enable row level security;
create policy own on profiles for select using (id=auth.uid());
create policy see on items for select using (true);
create policy del on items for delete using (is_staff());

create function add_item(n text,k text,p bigint,c int,u text) returns boolean language plpgsql security definer set search_path=public as
$$ declare new_id bigint; begin
 if not is_staff() then raise exception 'Admins only'; end if;
 if k<>'folder' and coalesce(u,'') !~ '^https://' then raise exception 'Add an https link or a file'; end if;
 insert into items(name,kind,parent,cost) values(n,k,p,c) returning id into new_id;
 insert into secrets values(new_id, case when k='folder' then 'folder' else u end);
 return true; end $$;

create function open_item(i bigint) returns text language plpgsql security definer set search_path=public as
$$ declare price int; begin
 if not coalesce(is_staff(),false) then
  if exists(with recursive up as (select * from items where id=(select parent from items where id=i) union all select x.* from items x join up on x.id=up.parent)
    select 1 from up where cost>0 and not exists(select 1 from purchases where user_id=auth.uid() and item_id=up.id))
  then raise exception 'Unlock the folder first'; end if;
  select cost into price from items where id=i;
  if price>0 then
   if auth.uid() is null then raise exception 'Log in to use coins'; end if;
   insert into purchases values(auth.uid(),i) on conflict do nothing;
   if found then
    update profiles set coins=coins-price where id=auth.uid() and coins>=price;
    if not found then raise exception 'Not enough coins'; end if;
   end if;
  end if;
 end if;
 return (select url from secrets where item_id=i); end $$;

create function daily() returns boolean language plpgsql security definer set search_path=public as
$$ begin update profiles set coins=coins+20, last_daily=current_date where id=auth.uid() and last_daily is distinct from current_date;
 if not found then raise exception 'Already claimed today'; end if; return true; end $$;
create function claim_discord() returns boolean language plpgsql security definer set search_path=public as
$$ begin update profiles set coins=coins+50, discord_claimed=true where id=auth.uid() and not discord_claimed;
 if not found then raise exception 'Discord bonus already claimed'; end if; return true; end $$;
create function redeem(c text) returns boolean language plpgsql security definer set search_path=public as
$$ declare n int; begin
 if auth.uid() is null then raise exception 'Log in first'; end if;
 select coins into n from codes where code=c;
 if n is null then raise exception 'Wrong code'; end if;
 insert into claims values(auth.uid(),c);
 update profiles set coins=coins+n where id=auth.uid(); return true;
 exception when unique_violation then raise exception 'Code already used'; end $$;
create function add_code(c text,n int) returns boolean language plpgsql security definer set search_path=public as
$$ begin if not is_owner() then raise exception 'Owner only'; end if; insert into codes values(c,n); return true; end $$;
create function set_admin(e text,make boolean) returns boolean language plpgsql security definer set search_path=public as
$$ begin if not is_owner() then raise exception 'Owner only'; end if;
 update profiles set role=case when make then 'admin' else 'user' end where id=(select id from auth.users where lower(email)=lower(e));
 if not found then raise exception 'This email has not registered yet'; end if; return true; end $$;

insert into storage.buckets(id,name,public) values('files','files',true);
create policy staff_upload on storage.objects for insert to authenticated with check (bucket_id='files' and public.is_staff());

alter table profiles add column if not exists last_share date;
create or replace function daily() returns boolean language plpgsql security definer set search_path=public as
$$ begin update profiles set coins=coins+10, last_daily=current_date where id=auth.uid() and last_daily is distinct from current_date;
 if not found then raise exception 'Already claimed today'; end if; return true; end $$;
create or replace function claim_discord() returns boolean language plpgsql security definer set search_path=public as
$$ begin update profiles set coins=coins+100, discord_claimed=true where id=auth.uid() and not discord_claimed;
 if not found then raise exception 'Discord bonus already claimed'; end if; return true; end $$;
create or replace function claim_share() returns boolean language plpgsql security definer set search_path=public as
$$ begin update profiles set coins=coins+50, last_share=current_date where id=auth.uid() and last_share is distinct from current_date;
 if not found then raise exception 'Share bonus already claimed today'; end if; return true; end $$;

-- Profile editing: users can update only their own username and icon.
create policy profile_update_own on profiles for update to authenticated
  using (id=auth.uid()) with check (id=auth.uid());
revoke update on profiles from anon, authenticated;
grant update (name, avatar) on profiles to authenticated;
