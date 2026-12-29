set -eu
D=$(mktemp -d /private/tmp/hub-policy.XXXXXX)
chmod 700 "$D"
initdb -D "$D/db" -A trust -U postgres --no-locale -E UTF8 >/dev/null
pg_ctl -D "$D/db" -l "$D/log" -o "-k $D -h '' -c wal_level=logical" -w start
trap 'pg_ctl -D "$D/db" -m fast -w stop' EXIT
sed '/^-- 9\. REAL-TIME/,$d' supabase/schema.sql > "$D/schema.sql"
psql -h "$D" -d postgres -U postgres -Xq -v ON_ERROR_STOP=1 -v schema="$D/schema.sql" <<'SQL'
SET client_min_messages=warning;
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE SCHEMA auth;
GRANT USAGE ON SCHEMA auth TO authenticated,anon;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql AS $$ SELECT jsonb_build_object('email',current_setting('test.email',true)) $$;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql AS $$ SELECT current_setting('role') $$;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon,authenticated;
\i :schema
create schema storage;
grant usage on schema storage to authenticated,anon;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(bucket_id text,name text);
alter table storage.objects enable row level security;
grant select on storage.objects to anon,authenticated;
create function storage.foldername(text) returns text[] language sql as $$ select string_to_array($1,'/') $$;
\i supabase/migrations/20261228000100_stakeholder_hub_features.sql
\i supabase/migrations/20261229043125_connect_hub.sql
\i supabase/migrations/20261229052531_restrict_ticket_visibility.sql
\i tests/hub.sql
SQL
