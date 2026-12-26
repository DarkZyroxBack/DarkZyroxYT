# DarkZyroxYT Creator Hub

This repository package is prepared for a **GitHub upload experiment only**. Uploading it to GitHub does not publish or deploy the website.

## Important files

- `.gitignore` excludes local environment files, dependencies, build output, and Vercel metadata.
- `.env.example` is a safe template. It contains placeholders, not private credentials.
- `.env.local` is intentionally **not included**. Keep your real `.env.local` on your own computer and never upload it.
- `supabase/schema.sql` contains the database schema.
- `START-DarkZyroxYT.bat` starts the local app on Windows after the environment file is configured.

## Upload to GitHub (no deployment)

1. Open https://github.com/new and create a repository named `DarkZyroxYT`. Choose **Private** for this experiment.
2. Extract this ZIP on your Windows computer.
3. In File Explorer, turn on **View → Show → Hidden items** so `.gitignore` and `.env.example` are visible.
4. Open the extracted folder, select all its contents, and upload them to the new GitHub repository using **Add file → Upload files**.
5. Confirm `.gitignore` and `.env.example` are included. Confirm `.env.local` is **not** included.
6. Enter a commit message such as `Initial DarkZyroxYT project upload` and click **Commit changes**.

That is all. Do not connect Vercel or deploy anything for this experiment.

## Run locally later

Keep your existing `.env.local` file private in your local project folder. If setting up on another computer, copy `.env.example` to `.env.local` and fill the values locally. Never place service/secret keys in `NEXT_PUBLIC_` variables.

## Project notes

The project includes email/password and Google authentication, wallet/reward routes, AFK, Discord visit reward, Linkvertise request approval, redeem codes, resources, YouTube content pages, and admin pages. Actual operation depends on the Supabase database schema and local environment configuration.
