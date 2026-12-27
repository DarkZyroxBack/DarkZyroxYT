import { useCallback, useEffect, useState } from "react";
import { db } from "@/lib/supabase";

export type Props = { say: (m: string) => void };

export function useRows(table: string, order: string, say: Props["say"], page = 0) {
  const [rows, setRows] = useState<any[]>([]);
  const load = useCallback(async () => {
    const { data, error } = await db().from(table).select("*").order(order, { ascending: false }).range(page * 50, page * 50 + 49);
    if (error) say(error.message); else setRows(data);
  }, [table, order, page, say]);
  useEffect(() => { load(); }, [load]);
  return [rows, load] as const;
}

export function report(say: Props["say"], error: { message: string } | null, ok = "Saved") {
  say(error ? error.message : ok);
  return !error;
}

export const formValues = (e: React.FormEvent<HTMLFormElement>) => {
  e.preventDefault();
  return Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
};
