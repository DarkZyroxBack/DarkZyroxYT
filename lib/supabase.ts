import { createBrowserClient } from "@supabase/ssr";
import { SUPABASE_KEY, SUPABASE_URL } from "./env";

export const db = () => createBrowserClient(SUPABASE_URL, SUPABASE_KEY || "not-configured");
export const refreshWallet = () => window.dispatchEvent(new Event("wallet"));
