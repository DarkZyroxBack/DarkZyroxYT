import { notFound } from "next/navigation";
import { serverDb, currentUser } from "@/lib/server";
import { configured } from "@/lib/env";
import Access from "@/components/Access";

export default async function Resource({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!configured) notFound();
  const s = await serverDb();
  const { data: r } = await s.from("resources").select("*").eq("id", id).maybeSingle();
  if (!r) notFound();
  const user = await currentUser();
  const { data: bought } = user
    ? await s.from("purchases").select("id").eq("user_id", user.id).eq("resource_id", id).maybeSingle()
    : { data: null };
  return (
    <div className="card mx-auto max-w-2xl space-y-4">
      {r.thumbnail_url && <img src={r.thumbnail_url} alt="" className="w-full rounded" />}
      <h1 className="title">{r.title}</h1>
      <p className="whitespace-pre-wrap">{r.description}</p>
      <p className="font-bold text-amber-300">{r.price ? `${r.price} coins` : "Free"}</p>
      <Access id={r.id} price={r.price} owned={!!bought} signedIn={!!user} />
    </div>
  );
}
