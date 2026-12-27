import Link from "next/link";
import { currentUser, serverDb } from "@/lib/server";

export default async function Library() {
  const user = (await currentUser())!;
  const { data } = await (await serverDb()).from("purchases").select("*").eq("user_id", user.id).order("id", { ascending: false });
  return (
    <div className="card table-wrap">
      <h1 className="title">Purchase history</h1>
      {!data?.length && <p>Nothing yet. <Link className="text-cyan-300 underline" href="/market">Browse the market</Link></p>}
      <table><tbody>{data?.map((p) => (
        <tr key={p.id}>
          <td>{p.title}</td><td>{p.price ? `${p.price} coins` : "Free"}</td>
          <td>{new Date(p.created_at).toLocaleDateString("en-GB", { timeZone: "Asia/Dhaka" })}</td>
          <td>{p.resource_id ? <Link className="btn-ghost" href={`/market/${p.resource_id}`}>Download</Link> : "Removed"}</td>
        </tr>
      ))}</tbody></table>
    </div>
  );
}
