"use client";
import { useEffect, useState } from "react";
import { db, refreshWallet } from "@/lib/supabase";
import { Props, report, useRows } from "./shared";

export function Overview({ say }: Props) {
  const [stats, setStats] = useState<Record<string, number>>({});
  useEffect(() => { db().rpc("admin_stats").then(({ data, error }) => error ? say(error.message) : setStats(data)); }, [say]);
  return <div className="grid-cards">{Object.entries(stats).map(([k, v]) => <div key={k} className="card"><p className="text-slate-400">{k}</p><p className="text-3xl font-black text-cyan-300">{v}</p></div>)}</div>;
}

const Pager = ({ page, set, count }: { page: number; set: (n: number) => void; count: number }) => (
  <div className="mt-3 flex gap-2">
    <button className="btn-ghost" disabled={!page} onClick={() => set(page - 1)}>Newer</button>
    <button className="btn-ghost" disabled={count < 50} onClick={() => set(page + 1)}>Older</button>
  </div>
);

export function Users({ say }: Props) {
  const [page, setPage] = useState(0);
  const [rows, load] = useRows("profiles", "created_at", say, page);

  async function adjust(uid: string) {
    const amount = Number(prompt("Coins to add (use a minus sign to remove):"));
    if (!Number.isInteger(amount) || !amount) return;
    const reason = prompt("Reason (the user sees this):") ?? "";
    const { error } = await db().rpc("admin_adjust", { uid, amt: amount, reason });
    if (report(say, error)) { load(); refreshWallet(); }
  }
  async function ban(uid: string, value: boolean) {
    const { error } = await db().rpc("admin_set_banned", { uid, value });
    if (report(say, error)) load();
  }

  return (
    <div className="card table-wrap">
      <table>
        <thead><tr><th>User</th><th>Coins</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>{rows.map((u) => (
          <tr key={u.id}>
            <td>{u.username}<div className="text-xs text-slate-500">{u.email}</div></td><td>{u.coins}</td>
            <td>{u.banned ? "Suspended" : "Active"}</td>
            <td className="space-x-2 whitespace-nowrap">
              <button className="btn-ghost" onClick={() => adjust(u.id)}>Coins</button>
              <button className="btn-ghost" onClick={() => ban(u.id, !u.banned)}>{u.banned ? "Restore" : "Suspend"}</button>
            </td>
          </tr>
        ))}</tbody>
      </table>
      <Pager page={page} set={setPage} count={rows.length} />
    </div>
  );
}

export function Requests({ say }: Props) {
  const [rows, load] = useRows("reward_requests", "id", say);
  const [users] = useRows("profiles", "created_at", say);
  const email = (id: string) => users.find((u) => u.id === id)?.email ?? id.slice(0, 8);
  async function review(req: number, approve: boolean) {
    const { error } = await db().rpc("admin_review", { req, approve });
    report(say, error, approve ? "Approved and paid" : "Rejected");
    load();
  }
  return (
    <div className="card table-wrap">
      {!rows.length && <p>No requests yet.</p>}
      <table><tbody>{rows.map((r) => (
        <tr key={r.id}>
          <td>{email(r.user_id)}</td><td>{r.title}</td><td>{r.reward}</td>
          <td>{new Date(r.created_at).toLocaleString()}</td>
          <td className="space-x-2 whitespace-nowrap">
            {r.status === "pending" ? <>
              <button className="btn-ghost" onClick={() => review(r.id, true)}>Approve</button>
              <button className="btn-ghost" onClick={() => review(r.id, false)}>Reject</button>
            </> : <span className="capitalize">{r.status}</span>}
          </td>
        </tr>
      ))}</tbody></table>
    </div>
  );
}

export function Transactions({ say }: Props) {
  const [page, setPage] = useState(0);
  const [rows] = useRows("transactions", "id", say, page);
  return (
    <div className="card table-wrap">
      <table>
        <thead><tr><th>Time</th><th>User ID</th><th>Type</th><th>Details</th><th>Coins</th></tr></thead>
        <tbody>{rows.map((t) => <tr key={t.id}><td>{new Date(t.created_at).toLocaleString()}</td><td title={t.user_id}>{t.user_id.slice(0, 8)}</td><td>{t.kind}</td><td>{t.description}</td><td>{t.amount}</td></tr>)}</tbody>
      </table>
      <Pager page={page} set={setPage} count={rows.length} />
    </div>
  );
}
