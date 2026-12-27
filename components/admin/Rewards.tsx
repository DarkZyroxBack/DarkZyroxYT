"use client";
import { useEffect, useState } from "react";
import { db } from "@/lib/supabase";
import { formValues, Props, report, useRows } from "./shared";

export function Rewards({ say }: Props) {
  const [cfg, setCfg] = useState<Record<string, string | number> | null>(null);
  useEffect(() => { db().from("settings").select("*").single().then(({ data }) => setCfg(data)); }, []);
  async function save(e: React.FormEvent<HTMLFormElement>) {
    const v = formValues(e);
    const { error } = await db().from("settings").update({
      daily_amount: Number(v.daily_amount), afk_per_minute: Number(v.afk_per_minute),
      discord_url: v.discord_url, discord_amount: Number(v.discord_amount),
    }).eq("id", true);
    report(say, error);
  }
  if (!cfg) return <p>Loading...</p>;
  return (
    <form className="card max-w-md space-y-3" onSubmit={save}>
      {[["daily_amount", "Daily reward"], ["afk_per_minute", "AFK coins per minute"], ["discord_url", "Discord invite link"], ["discord_amount", "Discord reward"]].map(([k, label]) => (
        <label key={k} className="block text-sm">{label}
          <input className="input mt-1" name={k} defaultValue={cfg[k]} type={k === "discord_url" ? "url" : "number"} min={0} required />
        </label>
      ))}
      <button className="btn">Save</button>
    </form>
  );
}

export function Links({ say }: Props) {
  const [rows, load] = useRows("link_offers", "created_at", say);
  const [secrets, loadSecrets] = useRows("link_secrets", "offer_id", say);
  const refresh = () => { load(); loadSecrets(); };

  async function create(e: React.FormEvent<HTMLFormElement>) {
    const form = e.currentTarget, v = formValues(e);
    const { error } = await db().from("link_offers").insert({
      title: v.title, url: v.url, reward: Number(v.reward), cooldown_hours: Number(v.cooldown),
      min_seconds: Number(v.min), auto_approve: v.auto === "on",
    });
    if (report(say, error, "Added. Now set its return address in Linkvertise.")) { form.reset(); refresh(); }
  }
  async function change(id: string, patch: object) {
    const { error } = await db().from("link_offers").update(patch).eq("id", id);
    if (report(say, error)) refresh();
  }
  async function remove(id: string) {
    if (!confirm("Delete this offer?")) return;
    const { error } = await db().from("link_offers").delete().eq("id", id);
    if (report(say, error, "Deleted")) refresh();
  }

  return (
    <div className="space-y-4">
      <form className="card grid gap-3 sm:grid-cols-2" onSubmit={create}>
        <input className="input" name="title" placeholder="Title" required />
        <input className="input" name="url" type="url" placeholder="Your Linkvertise link (https://)" required />
        <label className="text-sm">Reward<input className="input" name="reward" type="number" min={1} defaultValue={50} required /></label>
        <label className="text-sm">Cooldown (hours)<input className="input" name="cooldown" type="number" min={1} defaultValue={24} required /></label>
        <label className="text-sm">Minimum seconds to complete<input className="input" name="min" type="number" min={0} defaultValue={15} required /></label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="auto" /> Pay automatically (easier to cheat)</label>
        <button className="btn sm:col-span-2">Add offer</button>
      </form>
      {rows.map((o) => {
        const token = secrets.find((s) => s.offer_id === o.id)?.token;
        return (
          <div key={o.id} className="card space-y-2">
            <p className="font-bold">{o.title}: {o.reward} coins {!o.active && "(off)"}</p>
            <p className="break-all text-sm">{o.url}</p>
            <p className="text-sm">Set this as the Linkvertise destination, and keep it secret:</p>
            <code className="block break-all rounded bg-black/40 p-2 text-xs text-cyan-200">{location.origin}/earn/return?k={token}</code>
            <div className="flex flex-wrap gap-2">
              <button className="btn-ghost" onClick={() => { const n = Number(prompt("New reward:", o.reward)); if (Number.isInteger(n) && n > 0) change(o.id, { reward: n }); }}>Edit reward</button>
              <button className="btn-ghost" onClick={() => { const u = prompt("New Linkvertise link:", o.url); if (u) change(o.id, { url: u }); }}>Edit link</button>
              <button className="btn-ghost" onClick={() => change(o.id, { auto_approve: !o.auto_approve })}>Auto pay: {o.auto_approve ? "on" : "off"}</button>
              <button className="btn-ghost" onClick={() => change(o.id, { active: !o.active })}>{o.active ? "Turn off" : "Turn on"}</button>
              <button className="btn-ghost" onClick={() => remove(o.id)}>Delete</button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function Codes({ say }: Props) {
  const [rows, load] = useRows("redeem_codes", "created_at", say);
  const [editing, setEditing] = useState<any>(null);

  async function save(e: React.FormEvent<HTMLFormElement>) {
    const form = e.currentTarget, v = formValues(e);
    const row = { reward: Number(v.reward), max_uses: Number(v.max), active: v.active === "on",
      expires_at: v.expires ? new Date(v.expires).toISOString() : null };
    const table = db().from("redeem_codes");
    const { error } = editing
      ? await table.update(row).eq("code", editing.code)
      : await table.insert({ ...row, code: v.code.trim().toUpperCase() });
    if (report(say, error)) { form.reset(); setEditing(null); load(); }
  }
  async function remove(code: string) {
    if (!confirm(`Delete ${code}?`)) return;
    const { error } = await db().from("redeem_codes").delete().eq("code", code);
    if (report(say, error, "Deleted")) load();
  }
  const local = (iso?: string | null) => iso ? new Date(new Date(iso).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : "";

  return (
    <div className="space-y-4">
      <form key={editing?.code ?? "new"} className="card grid gap-3 sm:grid-cols-2" onSubmit={save}>
        <label className="text-sm">Code<input className="input uppercase" name="code" minLength={4} maxLength={40} defaultValue={editing?.code} disabled={!!editing} required /></label>
        <label className="text-sm">Reward<input className="input" name="reward" type="number" min={1} defaultValue={editing?.reward ?? 100} required /></label>
        <label className="text-sm">Total uses<input className="input" name="max" type="number" min={1} defaultValue={editing?.max_uses ?? 1} required /></label>
        <label className="text-sm">Expires (optional)<input className="input" name="expires" type="datetime-local" defaultValue={local(editing?.expires_at)} /></label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={editing?.active ?? true} /> Active</label>
        <div className="flex gap-2">
          <button className="btn">{editing ? "Save changes" : "Create code"}</button>
          {editing && <button type="button" className="btn-ghost" onClick={() => setEditing(null)}>Cancel</button>}
        </div>
      </form>
      <div className="card table-wrap">
        <table><tbody>{rows.map((c) => (
          <tr key={c.code}>
            <td className="font-mono">{c.code}</td><td>{c.reward} coins</td><td>{c.uses}/{c.max_uses} used</td><td>{c.active ? "Active" : "Off"}</td>
            <td className="space-x-2 whitespace-nowrap">
              <button className="btn-ghost" onClick={() => setEditing(c)}>Edit</button>
              <button className="btn-ghost" onClick={() => remove(c.code)}>Delete</button>
            </td>
          </tr>
        ))}</tbody></table>
      </div>
    </div>
  );
}
