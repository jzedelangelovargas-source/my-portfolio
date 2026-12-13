# Media uploads

The portfolio uses Supabase Auth, Postgres, and Storage. Gallery entries and
files are public; only the configured admin user can upload, edit, replace, or
delete them. Every activity belongs to Prelim, Midterm, Pre-Final, or Final.
The Supabase URL and anon/publishable key are public client values protected by
row-level security. Never put a Supabase `service_role` key in the site or
GitHub variables.

The **Admin mode** toggle is rendered only after Supabase confirms that the
signed-in user's ID matches `VITE_SUPABASE_ADMIN_UID`. It starts off after each
page load; turning it off hides the manager. Visitors do not see the toggle.
To open the owner sign-in panel, use
`https://jzedel-portfolio.vercel.app/?media-admin=1`; the GitHub Pages backup
uses
`https://jzedelangelovargas-source.github.io/my-portfolio/?media-admin=1`.
The query parameter only opens the sign-in panel; it does not enable admin
mode. Supabase Auth and row-level security protect admin actions. Signing out
closes the manager.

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
   email. Disable public sign-ups. Copy the user's UUID from the user record.
   Accept the Supabase invitation before signing in. The media manager
   includes a **Forgot password / set password** flow for creating or resetting
   the Supabase password; it does not use the email account's password.
4. Open **SQL Editor**, paste `supabase/setup.sql`, replace every
   `REPLACE_WITH_ADMIN_USER_ID` with the administrator UUID, and run it. This
   creates or updates the public media table, adds period assignment (existing
   media is assigned to Final), configures the public `portfolio-media` bucket,
   and applies row-level security policies that limit changes to that admin.
   Re-run this setup after deploying the academic-period feature so existing
   Supabase projects receive the new period column and edit policy.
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
   configuration → Site URL / Redirect URLs** if prompted. For local
   development, copy `.env.example` to `.env.local` and fill in the same three
   public configuration values. GitHub Actions variables are not automatically
   available to a local Vite server; restart the dev server after configuring
   `.env.local`.

The GitHub Pages workflow reads these variables during its Vite build. If the
manager reports that Supabase is not configured, the current build was made
without `VITE_SUPABASE_URL` and/or `VITE_SUPABASE_ANON_KEY`. Define them in the
hosting environment and rebuild/redeploy. The owner toggle additionally needs
`VITE_SUPABASE_ADMIN_UID` to match the owner's Supabase Auth user ID.

After signing in as the configured owner, turn on **Admin mode** and choose an
academic period when uploading a file.
Use **Edit** to change its title, description, category, or period, or select a
replacement file; changing the period moves it to that period's gallery after
the record is saved. Images appear directly in each period's responsive
gallery, videos have playable previews, and PDFs have an embedded preview with
open and download links.
