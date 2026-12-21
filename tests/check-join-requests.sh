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
\i tests/join_requests.sql
\i supabase/migrations/20261221000100_separate_join_reviews.sql
\i tests/join_requests.sql
select tablename, md5(string_agg(concat_ws('|',policyname,permissive,roles::text,cmd,coalesce(qual,''),coalesce(with_check,'')),';' order by policyname collate "C")) as fingerprint from pg_policies where schemaname='public' group by tablename order by 1;
SQL
