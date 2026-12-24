# Verified portal setup

## Hosted session lookup

The Supabase Edge Function portal-session serves GET /functions/v1/portal-session. It shares verification code with Express. The gateway checks JWTs, then Supabase Auth verifies the caller. The function only reads profiles, club_memberships and clubs under the caller's RLS policies. It uses no privileged key. It does not host other Express routes such as resource downloads.

For the verified preview, set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in ignored .env.edge.local to the project URL and public publishable key. Run `npm run build -- --mode edge` then `node_modules/.bin/vite preview --host 127.0.0.1 --port 3102 --strictPort`. Open http://127.0.0.1:3102/#cuny-login. This uses real Supabase data. Use controlled accounts and avoid test writes. Browser origins are limited to this local port and the organization Pages site.

Confirm an approved member sees only active clubs. Test a two-club officer with different permissions, an unapproved account, reload and sign-out. Check that stale assignments no longer grant access. Expect 401 for invalid credentials, 403 for no approved access and 503 for an unavailable directory. Never save a real token or code in test logs.

The normal build keeps the pilot. A separate rollout can opt into the edge build after end-to-end checks. Revert to the normal build to restore pilot behavior. Redeploy portal-session whenever its shared verification code changes. Keep gateway JWT verification enabled.

## Same-origin Express alternative

1. Configure Supabase email OTP for six digits with the token in both confirmation and magic-link templates. Use a staging project and controlled CUNY test accounts.
2. In ignored .env.local set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to the project URL and public key. Never expose a secret or service role key.
3. Maintain approved accounts in Supabase. Match the confirmed CUNY email exactly, ignoring case. Each non-admin needs one active club_memberships row per active club. Duplicate active rows deny that club. A matching profiles row may supply officer assignments or platform administration. An active roster member without a profile can sign in. Guest profiles cannot sign in.
4. Run npm run dev:verified and open http://127.0.0.1:3000. Verify sign-in, reload, club boundaries, account revocation and sign-out. The API validates the bearer token through Supabase Auth on each request. Missing or invalid tokens produce 401. Unapproved accounts produce 403.
5. For a hosted verified build set VITE_VERIFIED_PORTAL=true when running npm run build. Provide the same project URL and public key to Express at runtime. Set NODE_ENV=production and serve via HTTPS.

Express verifies the access token on each protected request and reads profiles, club_memberships and clubs with that same token under RLS. Platform admins use the admin portal. Officers get the leadership workspace only for assigned active clubs. The member hub retains all active clubs. Social Media Leads keep editor capabilities in Express. Presidency grants club-lead capabilities. Other roster roles default to viewer in Express. Changing an assignment takes effect on the next protected request. Refresh the dashboard to reload the session.

The static Pages pilot and local sample business data remain separate. Direct database operations still obey Supabase policies independently. When revoking an officer, remove stale leader assignments from profiles as well as updating membership. The frontend directory must include the same club IDs as Supabase.
 Run npm test and npm run lint. Test real email delivery and multiple accounts before production use.

## Join request rollout

1. Run `bash tests/check-join-requests.sh` from the repository root with PostgreSQL tools installed. This creates an isolated local database and uses synthetic accounts. Run `npm test` and `npm run lint` as well.
2. Deploy the client with separate insert and decision operations. Verify the deployed revision and have reviewers refresh their tabs. Pause reviews during the switch. Older clients use upsert, while the new client depends on the database for roster creation.
3. After deployment, apply `supabase/migrations/20261221000100_separate_join_reviews.sql` as one transaction in the target Supabase project. Pushing this branch does not run SQL. Do not apply the previous insert-only proposal.
4. Verify with controlled accounts that pending submissions work, reviewers cannot change applicant details or review their own requests, other clubs remain inaccessible, and one approval creates a roster entry. Verify the reviewer and time, then resume reviews.

Signed-out applications use a typed, unverified email. Check ownership before approving membership. Authenticated submissions must match the session email, including when submitted by an officer or administrator. Officers decide pending requests in assigned clubs and platform admins can review across clubs. The trigger executes with the caller's privileges. Existing roster entries visible to that reviewer are preserved. Check for duplicate roster entries when reviewers have limited roster visibility.

## MSA session verification record

The local preview returned HTTP 200 for health and 401 for a signed-out session. Supabase recorded a successful sign-in during the first attempt. The portal did not establish access. The Express record used an older email domain and the server lacked an account link.

The temporary preview was corrected. With simulated identities the matching account returned 200 and a mismatched email returned 403. Automated checks cover the roster address, MSA editor assignment, mismatched email and safe migration of the original seed. All 57 tests passed, along with TypeScript and the pilot build.

**Pending manual retest** — Use a fresh code on the verified portal. Confirm the session endpoint returns 200, check MSA access and absence of global admin controls, reload, sign out and confirm the session is gone. Do not record codes, tokens or personal identifiers in test reports.

The verified portal no longer uses HUB_AUTH_LINKS. Never expose personal mappings or service keys in frontend builds.
