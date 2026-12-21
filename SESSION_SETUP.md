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
