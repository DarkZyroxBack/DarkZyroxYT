import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { configured, SUPABASE_KEY, SUPABASE_URL } from "./lib/env";

const PRIVATE = ["/wallet", "/earn", "/library", "/admin"];

export async function middleware(req: NextRequest) {
  let res = NextResponse.next({ request: req });
  let signedIn = false;
  if (configured) {
    const supabase = createServerClient(SUPABASE_URL, SUPABASE_KEY, {
      cookies: {
        getAll: () => req.cookies.getAll(),
        setAll: (list) => {
          list.forEach((c) => req.cookies.set(c.name, c.value));
          res = NextResponse.next({ request: req });
          list.forEach((c) => res.cookies.set(c.name, c.value, c.options));
        },
      },
    });
    signedIn = !!(await supabase.auth.getUser()).data.user;
  }
  const { pathname, search } = req.nextUrl;
  if (!signedIn && PRIVATE.some((p) => pathname === p || pathname.startsWith(p + "/"))) {
    const url = new URL("/login", req.url);
    url.searchParams.set("next", pathname + search);
    return NextResponse.redirect(url);
  }
  return res;
}

export const config = { matcher: ["/((?!_next/static|_next/image|.*\\.(?:png|svg|ico|jpg)$).*)"] };
