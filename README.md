# DarkZyroxYT website setup

## 1. Put the site online (GitHub)
1. Extract the zip.
2. Create a public repository, then Add file > Upload files, select all files and commit.
3. Settings > Pages > Deploy from a branch > main > / (root) > Save.
4. Your site: https://USERNAME.github.io/REPO/

## 2. Show your videos (2 minutes)
1. Open youtube.com/account_advanced while signed in to your channel.
2. Copy the Channel ID (starts with UC).
3. On GitHub open config.js > pencil icon > paste it into YOUTUBE_CHANNEL_ID > Commit.
New uploads then appear automatically in Videos, Shorts and Lives.

Optional, for a thumbnail grid and title search: in console.cloud.google.com enable "YouTube Data API v3",
create an API key, restrict it to your site (USERNAME.github.io/*) and to that API, and paste it into YOUTUBE_API_KEY.
The grid holds your latest 200 uploads. Videos of 3 minutes or less count as Shorts.

## 3. Login, coins and resources (Supabase)
1. Create a free project at supabase.com.
2. In SQL Editor, paste all of setup.sql and click Run (once only).
3. Put the Project URL and anon/publishable key into config.js. Never use the service_role/secret key.
4. Authentication > URL Configuration: set Site URL and Redirect URL to your site link.

## 4. Google and Discord login
Enable both under Authentication > Providers. Copy the callback URL shown there.
- Google: Google Cloud Console > Credentials > OAuth client ID (Web). Add the callback URL, then paste Client ID and Secret into Supabase.
- Discord: discord.com/developers/applications > New Application > OAuth2. Add the callback URL, then paste Client ID and Secret into Supabase.

## 5. Owner account
Register on the site with darkzyrox5@gmail.com using a new, strong password and confirm the email (or use Google).
To make someone admin, they register first, then use the Admins button.


## Profile system update
After updating the website files, run `profile.sql` once in Supabase SQL Editor.
Signed-in users can then choose a username and profile emoji using **Edit profile**.
Their profile icon, username, and coin balance appear in the account bar. The SQL
permissions intentionally allow users to edit only `name` and `avatar`, not their
coin balance or account role.


## Latest update: login, Shorts and coin leaderboard
1. Run `leaderboard.sql` once in Supabase SQL Editor to enable the public top-10 coin leaderboard.
2. Open `config.js` and set `SUPABASE_URL` and `SUPABASE_ANON_KEY` from Supabase Project Settings > API. Use only the anon/publishable key, never a service-role/secret key.
3. In Supabase Authentication > URL Configuration, add your exact GitHub Pages URL to the allowed Redirect URLs. Set the Site URL too.
4. Upload all updated website files to the GitHub repository (replace the old files).

If the site says "Supabase is not connected", the URL/key in `config.js` are still blank or incorrect. Login/Register cannot work until your own Supabase project details are entered. Google/Discord buttons also require those providers to be enabled in Supabase.
