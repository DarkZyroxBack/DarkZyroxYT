"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { db } from "@/lib/supabase";
import { configured } from "@/lib/env";

export default function Nav() {
  const [uid, setUid] = useState<string | null>(null);
  const [coins, setCoins] = useState<number | null>(null);
  const [owner, setOwner] = useState(false);
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const path = usePathname();

  const load = useCallback(async () => {
    if (!configured) return;
    const s = db();
    const { data: { user } } = await s.auth.getUser();
    setUid(user?.id ?? null);
    if (!user) { setCoins(null); setOwner(false); return; }
    const [p, o] = await Promise.all([s.from("profiles").select("coins").eq("id", user.id).single(), s.rpc("is_owner")]);
    setCoins(p.data?.coins ?? null);
    setOwner(o.data === true);
  }, []);

  useEffect(() => { setOpen(false); load(); }, [path, load]);
  useEffect(() => {
    window.addEventListener("wallet", load);
    return () => window.removeEventListener("wallet", load);
  }, [load]);
  useEffect(() => {
    if (!uid) return;
    const s = db();
    const ch = s.channel("wallet-" + uid)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "profiles", filter: `id=eq.${uid}` },
        (e) => setCoins((e.new as { coins: number }).coins))
      .subscribe();
    return () => { s.removeChannel(ch); };
  }, [uid]);

  async function signOut() {
    await db().auth.signOut();
    setUid(null); setCoins(null); setOwner(false);
    router.push("/"); router.refresh();
  }

  const links = [["/videos", "Videos"], ["/market", "Market"], ["/earn", "Earn"], ["/wallet", "Wallet"], ["/library", "Purchases"],
    ...(owner ? [["/admin", "Admin"]] : [])];

  return (
    <header className="sticky top-0 z-10 border-b-2 border-indigo-500/30 bg-[#070b1d]/95">
      <nav className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3">
        <Link href="/" className="flex items-center gap-2 font-black">
          <img src={process.env.NEXT_PUBLIC_LOGO} alt="DarkZyroxYT logo" className="h-9 w-9 rounded object-contain" />
          <span className="text-cyan-300">DarkZyrox<span className="text-violet-400">YT</span></span>
        </Link>
        <button className="btn-ghost ml-auto md:hidden" onClick={() => setOpen(!open)} aria-expanded={open}>Menu</button>
        <div className={`${open ? "flex" : "hidden"} w-full flex-col gap-3 md:ml-auto md:flex md:w-auto md:flex-row md:items-center`}>
          {links.map(([href, label]) => (
            <Link key={href} href={href} className={path.startsWith(href) ? "text-cyan-300" : "hover:text-cyan-200"}>{label}</Link>
          ))}
          {coins !== null && <span className="rounded border border-amber-400/50 px-2 py-1 text-sm font-bold text-amber-300">{coins.toLocaleString("en-US")} coins</span>}
          {uid ? <button className="btn-ghost" onClick={signOut}>Sign out</button> : <Link className="btn" href="/login">Sign in</Link>}
        </div>
      </nav>
    </header>
  );
}
