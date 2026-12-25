# DarkZyroxYT — complete website package

This ZIP contains the full static website, email/password authentication, editable profiles, player coin balance, public Top 10 leaderboard, website-only Likes and comments, reward ledger, and admin resources.

## Coin rewards in this version

| Website action | Coins | Limit / verification |
|---|---:|---|
| Confirm the registration email | +500 | Automatic, one time per account after Supabase confirms the email. Existing already-confirmed accounts get the one-time bonus when this SQL upgrade is first run. |
| Complete/save your profile | +25 | One time per account. |
| Daily login reward | +10 | Once per calendar day. |
| Like a post on the DarkZyroxYT website | +20 | Once per account per video/Short card. This is a website-only Like; it does not Like the YouTube video. |
| Comment in the DarkZyroxYT website discussion | +10 | Each accepted website comment; 30-second cooldown. It is not posted to YouTube. |
| Share the DarkZyroxYT website link | +50 | Once per calendar day after the browser share action or copying the website link. |
| Visit the Discord invite | +100 | One time. This is a visit bonus, not proof of Discord membership. |

The website still displays and plays your YouTube videos and Shorts. It does **not** award coins for YouTube views, YouTube Likes, YouTube comments, YouTube subscriptions, or sharing a YouTube video. This protects your channel from incentivized-engagement problems: YouTube says engagement is illegitimate when the main purpose is financial gain and prohibits content or services that incentivize views, Likes, comments, or other metrics. See YouTube's [Fake engagement policy](https://support.google.com/youtube/answer/3399767?hl=en).

The Like and discussion tools inside each player are for the **DarkZyroxYT website only**. Their reactions and comments are saved in your Supabase website database and are never sent to YouTube.

## Important: connect your own Supabase project

The ZIP cannot include your private Supabase project URL or API keys. Login/Register will show a setup message until you add your own Supabase Project URL and public anon/publishable key to `config.js` and run the SQL setup below. **Never put a Supabase service-role/secret key in `config.js`, GitHub, a screenshot, or chat.**

### 1. Create Supabase and run the database setup

1. Create a project at [Supabase](https://supabase.com/).
2. Open **SQL Editor → New query**.
3. Open `setup.sql` from this ZIP, copy the entire file into SQL Editor, and click **Run** once. The script creates or upgrades the profile, coin, website discussion, resources, and leaderboard tables and permissions.
4. Open **Project Settings → API** and copy the **Project URL** and **publishable/anon key**.
5. Open `config.js`. Paste the Project URL into `SUPABASE_URL` and the public key into `SUPABASE_ANON_KEY`.
6. Open **Authentication → URL Configuration**. Set **Site URL** to your exact GitHub Pages URL and add that URL to **Redirect URLs**. Example: `https://YOUR-GITHUB-NAME.github.io/YOUR-REPOSITORY/`.

Email/password Register, Login, Logout, Edit Profile, and Forgot Password are handled by Supabase Auth. When email confirmation is enabled, new users must open the confirmation email. The database automatically awards +500 coins after confirmation. The one-time +25 profile bonus is granted the first time a user saves their profile.

### 2. Show your channel videos, Shorts, and Lives

1. The existing `YOUTUBE_CHANNEL_ID` is set to the channel ID supplied in the previous website files. If you change channels, replace it with the new Channel ID (starts with `UC`).
2. For automatic video titles and thumbnails, enable **YouTube Data API v3** in [Google Cloud Console](https://console.cloud.google.com/), create an API key, restrict it to YouTube Data API v3, and paste it into `YOUTUBE_API_KEY` in `config.js`.
3. The API key is optional; the site has a public playlist fallback. Videos up to 180 seconds are grouped into Shorts by duration. Check the tabs if a particular upload appears in the wrong category.

### 3. Optional Google and Discord sign-in

The Login/Register dialog includes Google and Discord OAuth buttons as optional sign-in methods. Enable the providers in **Supabase → Authentication → Providers**, configure each provider's OAuth credentials, and add the Supabase callback URL shown in the provider setup. Email/password login works independently and does not require these providers.

### 4. Upload the complete website to GitHub Pages

1. Extract the ZIP.
2. Upload all files inside it to the root of your GitHub repository, replacing the previous `index.html`, `app.js`, `style.css`, `config.js`, and `setup.sql`.
3. In GitHub, open **Settings → Pages** and publish from your main branch and root folder.
4. Open the published website, register with your email, confirm it if prompted, then log in. The +500 email-verification bonus is awarded once automatically.

### 5. Owner account

The existing owner check uses the confirmed email `darkzyrox5@gmail.com`. Register and confirm that account to access owner controls. The owner can promote an already-registered account to admin by entering that user's email.

## Security notes

- The browser cannot edit a user's coin balance or role. It can update only the user's own username and profile icon.
- Coin awards are written through database functions and tracked in a ledger with one-time keys to prevent duplicate claims.
- The leaderboard shows only username, profile icon, and coin total. It does not expose account email.
- Website comments and Likes are stored separately from YouTube; the site never forwards them to YouTube.
- GitHub Pages is a static host. You must create/configure your own Supabase project and add the public settings in `config.js`; those external accounts cannot be created automatically inside a ZIP.
