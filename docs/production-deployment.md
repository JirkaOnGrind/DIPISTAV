# Production deployment

The customer site is a static Vercel deployment. Supabase provides authentication,
database storage and the server-side API. The Mapy key exists only inside the
Supabase Edge Function environment.

## One-time Supabase deployment

Run these commands from the project directory:

```powershell
npm install
npm run supabase:login
npm run supabase:link
npx supabase config diff
npx supabase config push
npm run supabase:db:push
```

`supabase:db:push` creates the secured `entries` and `admin_users` tables, indexes,
and RLS policies. Customers submit orders without accounts. Keep public
registration disabled before applying the migrations.

The `[auth]` settings disable public signup and anonymous sign-ins. Create accounts
in Supabase Dashboard → Authentication → Users (Add user / Invite user). For a
new administrator, copy the user UUID from the dashboard, verify the identity,
and grant access in the SQL Editor:

```sql
insert into public.admin_users (user_id, email)
select id, email from auth.users
where id = '<verified-auth-user-uuid>'::uuid
  and nullif(email, '') is not null
  and not coalesce(is_anonymous, false)
on conflict (user_id) do update set email = excluded.email;
```

Migration `202612150001_explicit_admin_access.sql` keeps existing grants. Review
the current rows of `public.admin_users` because older migrations granted access
automatically. Email changes sync only for approved administrators. Removing an
Auth user also removes their administrator record. RLS and the mail APIs check
this shared table.

The secret-upload command safely copies `MAPY_API_KEY` from the ignored `.env.local`
file into an ignored function-only file. Upload the secret and deploy the public form API:

```powershell
npm run supabase:secrets
npm run supabase:functions:deploy
```

Supabase automatically provides `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` to
deployed Edge Functions. Do not add either secret to frontend variables.

## Vercel configuration

Add these three variables in Vercel Project Settings > Environment Variables:

```env
VITE_SUPABASE_URL=https://vhroaqyystfajeeqpnlu.supabase.co
VITE_SUPABASE_ANON_KEY=your_sb_publishable_key
VITE_ENABLE_MOCKS=false
```

Apply them to Production and Preview, then redeploy. Never add `sb_secret_...` or
`MAPY_API_KEY` to Vercel variables beginning with `VITE_`.

## Verification

1. Open `/administrace` and sign in with an approved administrator account.
2. Submit one pickup order. It should appear with shipping cost 0 CZK.
3. Submit one delivery order. The dashboard should show Mapy distance and the
   round-trip formula.
4. Enter a cart total over 100,000 CZK and confirm delivery is free while the
   calculated route price remains visible in the dashboard.
5. Enter a Moravian postcode in the pergola inquiry and confirm submission is blocked.
6. Submit a non-Moravian pergola inquiry and advance it through New, In Progress and Done.

## Future updates

For a schema or Edge Function update:

```powershell
npm run supabase:deploy
```

Frontend changes deploy through the existing Lovable/Vercel Git workflow. Do not
rewrite published Git history.
