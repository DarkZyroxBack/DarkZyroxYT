import Link from "next/link";
import { serverDb } from "@/lib/server";
import { configured } from "@/lib/env";

export default async function Market() {
  const { data, error } = configured
    ? await (await serverDb()).from("resources").select("*").eq("published", true).order("created_at", { ascending: false })
    : { data: [], error: null };
  return (
    <>
      <h1 className="title">Resource market</h1>
      {error && <p className="card">Couldn&apos;t load resources. Refresh to try again.</p>}
      {data?.length === 0 && <p className="card">No resources published yet.</p>}
      <div className="grid-cards">
        {data?.map((r) => (
          <Link key={r.id} href={`/market/${r.id}`} className="card block hover:border-cyan-400">
            {r.thumbnail_url && <img src={r.thumbnail_url} alt="" className="mb-3 aspect-video w-full rounded object-cover" />}
            <p className="text-xs uppercase text-violet-300">{r.kind}</p>
            <h2 className="font-bold">{r.title}</h2>
            <p className="font-bold text-amber-300">{r.price ? `${r.price} coins` : "Free"}</p>
          </Link>
        ))}
      </div>
    </>
  );
}
