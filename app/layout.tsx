import type { Metadata } from "next";
import Nav from "@/components/Nav";
import { configured } from "@/lib/env";
import "./globals.css";

export const metadata: Metadata = {
  title: "DarkZyroxYT",
  description: "Videos, resources and coin rewards from DarkZyroxYT",
  icons: { icon: process.env.NEXT_PUBLIC_LOGO },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Nav />
        {!configured && (
          <p className="bg-amber-500/20 p-2 text-center text-sm text-amber-200">
            Setup needed: add NEXT_PUBLIC_SUPABASE_ANON_KEY (see README). Accounts and rewards are off until then.
          </p>
        )}
        <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
        <footer className="py-8 text-center text-sm text-slate-500">DarkZyroxYT. Not affiliated with Mojang or Microsoft.</footer>
      </body>
    </html>
  );
}
