import { existsSync } from "node:fs";
import type { NextConfig } from "next";

const config: NextConfig = {
  // Put your logo at public/logo.png; until then the built-in mark is used.
  env: { NEXT_PUBLIC_LOGO: existsSync("public/logo.png") ? "/logo.png" : "/logo.svg" },
  async headers() {
    return [{ source: "/(.*)", headers: [
      { key: "X-Frame-Options", value: "DENY" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    ] }];
  },
};
export default config;
