#!/usr/bin/env bash
# Runs the real migration on a throwaway PostgreSQL with minimal Supabase stubs.
# Usage: bash tests/database.sh   (needs PostgreSQL installed, run as a normal user or root)
set -euo pipefail
cd "$(dirname "$0")/.."
BIN=$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | tail -1 || true)
[ -n "$BIN" ] && export PATH="$BIN:$PATH"
T=$(mktemp -d)
cp supabase/migrations/001_init.sql "$T/m.sql"
cat > "$T/stub.sql" <<'SQL'
create role anon; create role authenticated;
create schema auth; create schema storage;
create table auth.users(id uuid primary key default gen_random_uuid(), email text,
  email_confirmed_at timestamptz, raw_user_meta_data jsonb default '{}');
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
create table storage.buckets(id text primary key, name text, public boolean);
create table storage.objects(bucket_id text, name text);
alter table storage.objects enable row level security;
grant usage on schema public, auth, storage to anon, authenticated;
grant all on storage.objects to authenticated;
-- Supabase grants everything by default; the migration has to take it back.
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;
SQL
AS=""; if [ "$(id -u)" = 0 ]; then chown -R postgres "$T"; AS="su postgres -c"; fi
run() { if [ -n "$AS" ]; then $AS "PATH=$PATH $*"; else bash -c "$*"; fi; }
run "initdb -D $T/db >/dev/null"
run "pg_ctl -D $T/db -o '-k $T -p 5499 -c listen_addresses=' -l $T/log -w start >/dev/null"
trap 'run "pg_ctl -D $T/db stop >/dev/null"; rm -rf "$T"' EXIT
export PSQL="psql -h $T -p 5499 -U postgres -v ON_ERROR_STOP=1 -q -At"
run "$PSQL -f $T/stub.sql && $PSQL -f $T/m.sql"
python3 tests/database.py "$T"
