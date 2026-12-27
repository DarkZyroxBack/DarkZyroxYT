"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { db, refreshWallet } from "@/lib/supabase";

export default function Return() {
  const [msg, setMsg] = useState("Checking your reward...");
  const sent = useRef(false);
  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    const token = new URLSearchParams(location.search).get("k") ?? "";
    db().rpc("link_complete", { tok: token }).then(({ data, error }) => {
      setMsg(error ? error.message : data === "approved" ? "Coins added to your wallet." : "Sent for review. Coins arrive once it's approved.");
      refreshWallet();
    });
  }, []);
  return <div className="card mx-auto max-w-md text-center"><p>{msg}</p><Link className="btn mt-4" href="/earn">Back to Earn</Link></div>;
}
