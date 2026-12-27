"use client";
import Link from "next/link";
import { useState } from "react";
import { db } from "@/lib/supabase";
import { safeNext } from "@/lib/next-path";

export type Mode = "login" | "register" | "forgot" | "reset";
const TITLES: Record<Mode, string> = { login: "Sign in", register: "Create account", forgot: "Forgot password", reset: "New password" };

export default function AuthForm({ mode, next, linkError }: { mode: Mode; next?: string; linkError?: boolean }) {
  const [msg, setMsg] = useState(linkError ? "That link has expired or was opened in another browser. Try again." : "");
  const [busy, setBusy] = useState(false);
  const dest = safeNext(next);
  const callback = (to: string) => `${location.origin}/auth/callback?next=${encodeURIComponent(to)}`;

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true); setMsg("");
    const f = new FormData(e.currentTarget);
    const email = String(f.get("email") ?? ""), password = String(f.get("password") ?? "");
    const auth = db().auth;
    if (mode === "login") {
      const { error } = await auth.signInWithPassword({ email, password });
      if (!error) return location.assign(dest);
      setMsg(error.message);
    } else if (mode === "register") {
      const { data, error } = await auth.signUp({ email, password, options: { emailRedirectTo: callback(dest) } });
      if (!error && data.session) return location.assign(dest);
      setMsg(error ? error.message : "Check your email and click the confirmation link.");
    } else if (mode === "forgot") {
      const { error } = await auth.resetPasswordForEmail(email, { redirectTo: callback("/reset-password") });
      setMsg(error ? error.message : "If that account exists, a reset link is on its way.");
    } else {
      const { error } = await auth.updateUser({ password });
      if (!error) return location.assign("/wallet");
      setMsg(error.message);
    }
    setBusy(false);
  }

  async function google() {
    const { error } = await db().auth.signInWithOAuth({ provider: "google", options: { redirectTo: callback(dest) } });
    if (error) setMsg(error.message);
  }

  return (
    <div className="card mx-auto max-w-sm">
      <h1 className="title">{TITLES[mode]}</h1>
      <form onSubmit={submit} className="space-y-3">
        {mode !== "reset" && <input className="input" name="email" type="email" placeholder="Email" autoComplete="email" required />}
        {mode !== "forgot" && <input className="input" name="password" type="password" placeholder="Password (8+ characters)" minLength={mode === "login" ? undefined : 8} autoComplete={mode === "login" ? "current-password" : "new-password"} required />}
        <button className="btn w-full" disabled={busy}>{busy ? "Please wait..." : TITLES[mode]}</button>
      </form>
      {(mode === "login" || mode === "register") && <button onClick={google} className="btn-ghost mt-3 w-full">Continue with Google</button>}
      {msg && <p role="status" className="mt-3 text-sm text-amber-300">{msg}</p>}
      <div className="mt-4 flex justify-between text-sm text-cyan-300">
        {mode === "login" ? <><Link href="/register">Create account</Link><Link href="/forgot-password">Forgot password?</Link></> : <Link href="/login">Back to sign in</Link>}
      </div>
    </div>
  );
}
