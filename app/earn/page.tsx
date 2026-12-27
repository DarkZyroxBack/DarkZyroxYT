"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { db, refreshWallet } from "@/lib/supabase";

type Settings = { daily_amount: number; afk_per_minute: number; discord_url: string; discord_amount: number };
type State = { daily_at: string | null; discord_claimed_at: string | null } | null;
type Offer = { id: string; title: string; reward: number; cooldown_hours: number; auto_approve: boolean };

export default function Earn() {
  const [cfg, setCfg] = useState<Settings | null>(null);
  const [state, setState] = useState<State>(null);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [msg, setMsg] = useState("");
  const [now, setNow] = useState(Date.now());
  const [wait, setWait] = useState(0);
  const [afk, setAfk] = useState<string | null>(null);
  const [afkInfo, setAfkInfo] = useState({ earned: 0, seconds: 0, at: 0 });
  const busy = useRef(false);

  const load = useCallback(async () => {
    const s = db();
    const [a, b, c] = await Promise.all([
      s.from("settings").select("*").single(),
      s.from("reward_state").select("daily_at, discord_claimed_at").maybeSingle(),
      s.from("offers_public").select("*"),
    ]);
    if (a.error) return setMsg("Couldn't load rewards: " + a.error.message);
    setCfg(a.data); setState(b.data); setOffers(c.data ?? []);
  }, []);
  useEffect(() => { load(); const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, [load]);

  const done = () => { load(); refreshWallet(); };

  async function daily() {
    const { data, error } = await db().rpc("claim_daily");
    setMsg(error ? error.message : `+${data} coins`);
    done();
  }

  async function discord() {
    if (!cfg) return;
    window.open(cfg.discord_url, "_blank", "noopener");
    const { error } = await db().rpc("discord_start");
    if (error) return setMsg(error.message);
    for (let i = 4; i > 0; i--) { setWait(i); await new Promise((r) => setTimeout(r, 1000)); }
    setWait(0);
    const res = await db().rpc("discord_claim");
    setMsg(res.error ? res.error.message : `+${res.data} coins`);
    done();
  }

  async function startAfk() {
    const { data, error } = await db().rpc("afk_start");
    if (error) return setMsg(error.message);
    setAfkInfo({ earned: 0, seconds: 0, at: Date.now() });
    setAfk(data);
  }

  useEffect(() => {
    if (!afk) return;
    const beat = async () => {
      if (busy.current) return;
      busy.current = true;
      const { data, error } = await db().rpc("afk_beat", { sid: afk });
      busy.current = false;
      if (error) return setMsg(error.message);
      if (!data.active) { setAfk(null); return setMsg("AFK stopped: it was started in another tab or device."); }
      setAfkInfo((i) => ({ earned: i.earned + data.awarded, seconds: data.seconds, at: Date.now() }));
      if (data.awarded) refreshWallet();
    };
    const t = setInterval(beat, 15000);
    document.addEventListener("visibilitychange", beat);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", beat); };
  }, [afk]);

  async function offer(id: string) {
    const { data, error } = await db().rpc("link_start", { oid: id });
    if (error) return setMsg(error.message);
    location.assign(data);
  }

  async function redeem(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const { data, error } = await db().rpc("redeem", { input: String(new FormData(form).get("code")) });
    setMsg(error ? error.message : data.message);
    if (data?.ok) { form.reset(); done(); }
  }

  if (!cfg) return <p>{msg || "Loading rewards..."}</p>;
  const left = state?.daily_at ? new Date(state.daily_at).getTime() + 86400000 - now : 0;
  const hms = new Date(Math.max(left, 0)).toISOString().slice(11, 19);
  const afkSec = Math.min(59, Math.floor(afkInfo.seconds + (now - afkInfo.at) / 1000));

  return (
    <>
      <h1 className="title">Earn coins</h1>
      {msg && <p role="status" className="card mb-4 text-amber-300">{msg}</p>}
      <div className="grid-cards">
        <div className="card space-y-3">
          <h2 className="font-bold text-cyan-300">Daily login</h2>
          <p>{cfg.daily_amount} coins every 24 hours.</p>
          <button className="btn" onClick={daily} disabled={left > 0}>{left > 0 ? `Next in ${hms}` : "Claim"}</button>
        </div>
        <div className="card space-y-3">
          <h2 className="font-bold text-cyan-300">AFK area</h2>
          <p>{cfg.afk_per_minute} coins per completed minute. Keep this page open.</p>
          {afk ? (
            <>
              <p className="text-sm">This session: <b className="text-amber-300">{afkInfo.earned}</b> coins. Current minute: {afkSec}s</p>
              <button className="btn-alt" onClick={() => setAfk(null)}>Stop</button>
            </>
          ) : <button className="btn" onClick={startAfk}>Enter AFK area</button>}
        </div>
        <div className="card space-y-3">
          <h2 className="font-bold text-cyan-300">Discord visit</h2>
          <p>{cfg.discord_amount} coins, once. Open the invite, then keep this tab open for 3 seconds.</p>
          <button className="btn-alt" onClick={discord} disabled={!!state?.discord_claimed_at || wait > 0}>
            {state?.discord_claimed_at ? "Claimed" : wait ? `Checking... ${wait}` : "Visit Discord"}
          </button>
        </div>
        {offers.map((o) => (
          <div key={o.id} className="card space-y-3">
            <h2 className="font-bold text-cyan-300">{o.title}</h2>
            <p>{o.reward} coins, every {o.cooldown_hours}h.{!o.auto_approve && " Paid after the owner reviews it."}</p>
            <button className="btn" onClick={() => offer(o.id)}>Open link</button>
          </div>
        ))}
        <form className="card space-y-3" onSubmit={redeem}>
          <h2 className="font-bold text-cyan-300">Redeem code</h2>
          <input className="input uppercase" name="code" placeholder="CODE" maxLength={40} required />
          <button className="btn">Redeem</button>
        </form>
      </div>
    </>
  );
}
