import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { SUPABASE_KEY, SUPABASE_URL } from "./env";

export async function serverDb() {
  const store = await cookies();
  return createServerClient(SUPABASE_URL, SUPABASE_KEY || "not-configured", {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try { list.forEach((c) => store.set(c.name, c.value, c.options)); } catch { /* read-only in server components */ }
      },
    },
  });
}

export async function currentUser() {
  if (!SUPABASE_KEY) return null;
  const { data } = await (await serverDb()).auth.getUser();
  return data.user;
}
