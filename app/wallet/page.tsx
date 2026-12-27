import Link from "next/link";
import { currentUser, serverDb } from "@/lib/server";

export default async function Wallet() {
  const user = (await currentUser())!;
  const s = await serverDb();
  const [{ data: p }, { data: tx, error }, { data: req }] = await Promise.all([
    s.from("profiles").select("coins").eq("id", user.id).single(),
    s.from("transactions").select("*").eq("user_id", user.id).order("id", { ascending: false }).limit(100),
    s.from("reward_requests").select("*").eq("user_id", user.id).order("id", { ascending: false }).limit(20),
  ]);
  return (
    <div className="space-y-6">
      <div className="card text-center">
        <p className="text-slate-400">Balance</p>
        <p className="text-5xl font-black text-amber-300">{p?.coins ?? 0}</p>
        <Link href="/earn" className="btn mt-4">Earn more</Link>
      </div>
      {!!req?.length && (
        <div className="card table-wrap">
          <h2 className="title !text-lg">Link reward requests</h2>
          <table><tbody>{req.map((r) => <tr key={r.id}><td>{r.title}</td><td>{r.reward} coins</td><td className="capitalize">{r.status}</td></tr>)}</tbody></table>
        </div>
      )}
      <div className="card table-wrap">
        <h2 className="title !text-lg">Transaction history</h2>
        {error && <p>Couldn&apos;t load history. Refresh to try again.</p>}
        {tx?.length === 0 && <p>No transactions yet.</p>}
        <table><tbody>{tx?.map((t) => (
          <tr key={t.id}>
            <td>{t.description}<div className="text-xs text-slate-500">{new Date(t.created_at).toLocaleString("en-GB", { timeZone: "Asia/Dhaka" })}</div></td>
            <td className={t.amount > 0 ? "text-emerald-400" : "text-rose-400"}>{t.amount > 0 ? "+" : ""}{t.amount}</td>
            <td>{t.balance_after}</td>
          </tr>
        ))}</tbody></table>
      </div>
    </div>
  );
}
