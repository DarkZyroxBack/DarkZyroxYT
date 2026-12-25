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
