# ADRIX ESPORTS
Responsive Free Fire tournament portal for GitHub + Vercel + Supabase.

## Included
- Premium dark navy / electric-blue responsive UI.
- Signup: email, username, password, confirm password.
- Login: email or username + password.
- Forgot password email reset link (Supabase Auth).
- Free and paid tournament listings.
- Tournament application form: Squad Name; paid entries also require UPI transaction reference.
- Applications start pending; admin can approve/reject.
- Admin can publish tournaments.
- Leaderboard display.

## Deploy
1. Create a Supabase project.
2. In Supabase SQL Editor, run `supabase/schema.sql`.
3. Open `public/config.js`; add Supabase Project URL, anon/public key, and official UPI ID.
4. Register your account on the website.
5. In Supabase SQL Editor, run `update public.profiles set role='admin' where email='YOUR_ADMIN_EMAIL';` using your registered email.
6. Push the project contents to your GitHub repository. Keep `public` and `supabase` folders at repository root.
7. In Vercel, import the repository. Framework preset: Other. Output Directory: `public`.
8. In Supabase Authentication URL Configuration, set Site URL to your Vercel domain and add it to Redirect URLs.

## Important
- Never use the Supabase `service_role` key in frontend code. Only use the anon/public key.
- Supabase password recovery sends an email reset link; email delivery depends on your Supabase Auth email configuration.
- Paid entries are manual UPI submissions. Verify each transfer in your UPI app before approving.
- Configure entry fee, prize, refund and cancellation terms before accepting paid entries.
- Test using separate player and admin accounts before launch.
- The frontend and schema are a starter implementation. Review security policies and test all flows before public launch.
