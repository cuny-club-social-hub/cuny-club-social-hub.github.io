# Verified portal setup

The static pilot uses demo screens. The verified portal requires Express on the same origin. GitHub Pages alone cannot serve the protected API.

1. Configure Supabase email OTP for six digits with the token in both confirmation and magic-link templates. Use a staging project and controlled CUNY test accounts.
2. In ignored .env.local set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to the project URL and public key. Never expose a secret or service role key.
3. Set HUB_AUTH_LINKS on the server only. Example with placeholders

       HUB_AUTH_LINKS='{"supabase-auth-uid":"approved-app-user-id"}'

   Match a confirmed Supabase UID to a separately provisioned active Express user with the same CUNY address. Verify their club assignments and permissions first. Never map to a sample administrator. Restart the server after changing the mapping.
4. Run npm run dev:verified and open http://127.0.0.1:3000. Verify sign-in, reload, club boundaries, account revocation and sign-out. The API validates the bearer token through Supabase Auth on each request. Missing or invalid tokens produce 401. Unapproved accounts produce 403.
5. For a hosted verified build set VITE_VERIFIED_PORTAL=true when running npm run build. Provide the same project URL and public key plus the private mapping to Express at runtime. Set NODE_ENV=production and serve via HTTPS.

The mapping governs Express. Database requests use Supabase RLS independently. Compare both sets of roles before rollout. Run npm test and npm run lint. Test real email delivery and multiple accounts before production use.

## Join request rollout

1. Run `bash tests/check-join-requests.sh` from the repository root with PostgreSQL tools installed. This creates an isolated local database and uses synthetic accounts. Run `npm test` and `npm run lint` as well.
2. Deploy the client with separate insert and decision operations. Verify the deployed revision and have reviewers refresh their tabs. Pause reviews during the switch. Older clients use upsert, while the new client depends on the database for roster creation.
3. After deployment, apply `supabase/migrations/20261221000100_separate_join_reviews.sql` as one transaction in the target Supabase project. Pushing this branch does not run SQL. Do not apply the previous insert-only proposal.
4. Verify with controlled accounts that pending submissions work, reviewers cannot change applicant details or review their own requests, other clubs remain inaccessible, and one approval creates a roster entry. Verify the reviewer and time, then resume reviews.

Signed-out applications use a typed, unverified email. Check ownership before approving membership. Authenticated submissions must match the session email, including when submitted by an officer or administrator. Officers decide pending requests in assigned clubs and platform admins can review across clubs. The trigger executes with the caller's privileges. Existing roster entries visible to that reviewer are preserved. Check for duplicate roster entries when reviewers have limited roster visibility.
