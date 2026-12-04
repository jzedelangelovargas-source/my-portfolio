# Media uploads

The portfolio uses Supabase Auth, Postgres, and Storage. Gallery entries and
files are public; only the configured admin user can upload or delete them.
The Supabase URL and anon/publishable key are public client values protected by
row-level security. Never put a Supabase `service_role` key in the site or
GitHub variables.

The **Manage media** button is shown only while the configured admin is signed
in. To open the sign-in panel, use
`https://jzedel-portfolio.vercel.app/?media-admin=1`; the GitHub Pages backup
uses
`https://jzedelangelovargas-source.github.io/my-portfolio/?media-admin=1`.
The query parameter only opens the sign-in panel; it is not a password or
security control. Supabase Auth and row-level security protect admin actions.
Signing out closes the manager.

The Supabase Free plan currently includes 1 GB of file storage and a 50 MB
maximum file size. Free projects may pause after one week of inactivity. Check
the current plan details at https://supabase.com/pricing.

## Create and configure a Supabase project

1. Create a project at https://supabase.com/dashboard. Choose the Free plan and
   a database region close to your visitors. Do not add a paid plan or compute
   add-on.
2. In **Project Settings → API**, copy the project URL and the `anon` /
   publishable key. Never copy the `service_role` key.
3. In **Authentication → Users**, add the administrator account with your
   email. Do not enable public sign-ups. Copy the user's UUID from the user
   record. Accept the Supabase invitation before signing in. The media manager
   includes a **Forgot password / set password** flow for creating or resetting
   the Supabase password; it does not use the email account's password.
4. Open **SQL Editor**, paste `supabase/setup.sql`, replace every
   `REPLACE_WITH_ADMIN_USER_ID` with the administrator UUID, and run it. This
   creates the public media table, public `portfolio-media` bucket, and
   row-level security policies that limit writes/deletes to that admin.
5. Add these **Actions variables** in the GitHub repository under
   **Settings → Secrets and variables → Actions → Variables**:

   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `VITE_SUPABASE_ADMIN_UID`

   Set the last value to the same administrator UUID. These are public client
   values; RLS policies are the security boundary. Do not add the `service_role`
   key.
6. Add the deployed GitHub Pages hostname (for example,
   `jzedelangelovargas-source.github.io`) to **Authentication → URL
   Configuration → Site URL / Redirect URLs** if prompted. For local
   development, copy `.env.example` to `.env.local` and fill in the same three
   values.

The GitHub Pages workflow reads these variables during its Vite build. Without
them, the portfolio still works and the manager will remain unconfigured.
