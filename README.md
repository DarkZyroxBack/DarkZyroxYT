# DarkZyroxYT

Next.js 15, TypeScript, Tailwind CSS and Supabase. Needs Node.js 20 or newer.

## Setup

1. **Logo:** save your logo as `public/logo.png` (square works best).
2. **Database:** Supabase dashboard > SQL Editor. Paste all of `supabase/migrations/001_init.sql` and click Run. Run it once.
3. **Keys:** copy `.env.example` to `.env.local` and fill in:
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`: Project Settings > API Keys, the publishable or anon key. Never use the secret or service_role key.
   - `YOUTUBE_API_KEY`: in Google Cloud Console enable "YouTube Data API v3", create an API key and restrict it to that API.
4. **Auth URLs:** Authentication > URL Configuration. Set Site URL to your live address. Add redirect URLs `http://localhost:3000/**` and `https://YOUR-SITE.vercel.app/**`.
5. **Email:** keep "Confirm email" ON. Owner access depends on the address being verified.
   Set up custom SMTP (Authentication > Emails). Supabase's built-in sender is only for testing: it is heavily limited and does not deliver to the public.
6. **Google login:** in Google Cloud Console create an OAuth client (Web application) with redirect URI
   `https://dshvgsrmgolydfdidhdm.supabase.co/auth/v1/callback`. Paste the client ID and secret into Authentication > Providers > Google.
7. **Run:** `npm install`, then `npm run dev`, and open http://localhost:3000
8. **Owner:** sign in as darkzyrox5@gmail.com (Google is easiest). The Admin link appears.

## GitHub and Vercel

Push this folder to a GitHub repository (`.env.local` is ignored). In Vercel, import it, add the three variables from `.env.example`, and deploy. Redeploy after changing a variable or the logo.

## Check after setup

- Register a second account, confirm the email, claim the daily reward and check Wallet.
- Try "Forgot password".
- Stay in the AFK area for over a minute.
- As owner: create a code, redeem it with the second account, upload a paid file, buy and download it.
- With the second account, `/admin` must show "not found".

## How rewards are protected

Browsers cannot write to wallets. Every change goes through a database function that checks the user, the time (database clock) and previous claims in one transaction.

Limits you should know:
- **AFK:** one session per account, but a script could keep it running, and extra accounts can be made.
- **Discord:** confirms the button was clicked and 3 seconds passed, not that the person joined. Paid once per account.
- **Linkvertise:** the site cannot prove the ads were completed. Claims wait for your approval unless you turn auto pay on. Anyone who learns the secret return address can skip the ads. Check that Linkvertise's terms allow rewarding visitors.
- **Downloads:** buyers get a link valid for 60 seconds, but can share the file once downloaded.
- Uploads are limited by your Supabase plan's file size limit. Folder upload works best from a desktop browser.

## Tests

`npm run test:db` runs the real migration on a temporary local PostgreSQL (with stand-ins for Supabase's auth and storage) and runs 57 security and wallet checks.
