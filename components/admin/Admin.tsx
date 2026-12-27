"use client";
import { useState } from "react";
import { Overview, Users, Requests, Transactions } from "./People";
import { Rewards, Links, Codes } from "./Rewards";
import Resources from "./Resources";

const TABS = { Overview, Users, Requests, Transactions, Rewards, Links, Codes, Resources };

export default function Admin() {
  const [tab, setTab] = useState<keyof typeof TABS>("Overview");
  const [msg, setMsg] = useState("");
  const Tab = TABS[tab];
  return (
    <>
      <h1 className="title">Owner dashboard</h1>
      <div className="mb-4 flex flex-wrap gap-2">
        {(Object.keys(TABS) as (keyof typeof TABS)[]).map((t) => (
          <button key={t} className={t === tab ? "btn" : "btn-ghost"} onClick={() => { setTab(t); setMsg(""); }}>{t}</button>
        ))}
      </div>
      {msg && <p role="status" className="card mb-4 text-amber-300">{msg}</p>}
      <Tab say={setMsg} />
    </>
  );
}
