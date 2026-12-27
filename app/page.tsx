import Link from "next/link";
import VideoSection from "@/components/VideoSection";
import { videos } from "@/lib/youtube";
import { CHANNEL_URL } from "@/lib/env";

export const revalidate = 900;

export default async function Home() {
  const latest = await videos("UULF", 3);
  return (
    <>
      <section className="py-10 text-center">
        <img src={process.env.NEXT_PUBLIC_LOGO} alt="" className="mx-auto h-28 w-28 rounded-lg object-contain" />
        <h1 className="mt-5 text-4xl font-black uppercase text-cyan-300 [text-shadow:4px_4px_0_#3b0764] sm:text-6xl">DarkZyroxYT</h1>
        <p className="mx-auto mt-4 max-w-xl text-slate-300">Watch the latest uploads, collect coins and unlock resources.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link className="btn" href="/earn">Start earning</Link>
          <Link className="btn-alt" href="/market">Browse market</Link>
          <a className="btn-ghost" href={`${CHANNEL_URL}?sub_confirmation=1`} target="_blank" rel="noreferrer">Subscribe on YouTube</a>
        </div>
      </section>
      <div className="grid-cards mb-10">
        {[["Earn coins", "Daily login, AFK area, Discord, links and redeem codes."],
          ["Your wallet", "A live balance with a full history of every coin."],
          ["Market", "Spend coins on files, packs and links, or grab free ones."]].map(([t, d]) => (
          <div key={t} className="card"><h2 className="font-bold text-violet-300">{t}</h2><p className="mt-1 text-sm">{d}</p></div>
        ))}
      </div>
      <VideoSection title="Latest videos" list={latest} />
    </>
  );
}
