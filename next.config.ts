import type { NextConfig } from "next";

/*
 * GitHub Pages: the deploy workflow sets PAGES_BASE_PATH (e.g. "/presale-prototype")
 * and builds a static export into out/. Locally, nothing changes: `npm run dev`
 * serves at the root as before.
 */
const basePath = process.env.PAGES_BASE_PATH || "";
const pages = !!process.env.PAGES_BASE_PATH;

const nextConfig: NextConfig = {
  reactStrictMode: true,
  ...(pages
    ? {
        output: "export" as const,
        basePath,
        // /admin/ → admin/index.html, which GitHub Pages serves without a server.
        trailingSlash: true,
        images: { unoptimized: true },
      }
    : {}),
  // Plain <img>/CSS urls don't get basePath automatically; code reads this.
  env: { NEXT_PUBLIC_BASE_PATH: basePath },

  // Next's dev overlay badge sits in the bottom-left corner and is the first
  // thing several pilot viewers' eyes went to. It is not part of the interface
  // under test, so it stays off even in development.
  devIndicators: false,

  experimental: {
    // Turns off Next's upgrade nudge (the "Security Insight" popup in the dev
    // overlay and the terminal reminder) so it doesn't cover the prototype
    // during sessions.
    agentUpgrade: false,
  },
};

export default nextConfig;
