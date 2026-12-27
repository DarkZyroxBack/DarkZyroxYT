"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { db, refreshWallet } from "@/lib/supabase";

type File = { id: string; name: string; storage_path: string };

export default function Access({ id, price, owned, signedIn }: { id: string; price: number; owned: boolean; signedIn: boolean }) {
  const [has, setHas] = useState(owned);
  const [files, setFiles] = useState<File[]>([]);
  const [url, setUrl] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const s = db();
    const [f, l] = await Promise.all([
      s.from("resource_files").select("*").eq("resource_id", id).order("name"),
      s.from("resource_links").select("url").eq("resource_id", id).maybeSingle(),
    ]);
    setFiles(f.data ?? []); setUrl(l.data?.url ?? "");
  }, [id]);
  useEffect(() => { if (has) load(); }, [has, load]);

  async function buy() {
    if (price && !confirm(`Spend ${price} coins?`)) return;
    setBusy(true);
    const { error } = await db().rpc("buy_resource", { rid: id });
    setBusy(false);
    if (error) return setMsg(error.message);
    setHas(true); refreshWallet();
  }

  async function download(f: File) {
    const { data, error } = await db().storage.from("resources").createSignedUrl(f.storage_path, 60, { download: f.name.split("/").pop() });
    if (error) return setMsg(error.message);
    location.assign(data.signedUrl);
  }

  if (!signedIn) return <Link className="btn" href={`/login?next=/market/${id}`}>Sign in to get this</Link>;
  return (
    <div className="space-y-2">
      {!has ? <button className="btn" onClick={buy} disabled={busy}>{price ? "Buy" : "Get for free"}</button> : (
        <>
          {url && <a className="btn" href={url} target="_blank" rel="noreferrer">Open link</a>}
          {files.map((f) => <button key={f.id} className="btn-ghost w-full !justify-between gap-3" onClick={() => download(f)}><span className="break-all text-left">{f.name}</span><span>Download</span></button>)}
        </>
      )}
      {msg && <p role="status" className="text-amber-300">{msg}</p>}
    </div>
  );
}
