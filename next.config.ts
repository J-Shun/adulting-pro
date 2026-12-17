import type { NextConfig } from "next";

// Sent with every response, pages and API alike (checked in
// e2e/security-headers.spec.ts).
//
// The CSP is deliberately short. A nonce-based script policy would make
// every page render per request, and the handbooks must stay static
// (ensureStatic); React escapes text and the app renders no user HTML.
// What it does: no framing (clickjacking on "delete account"), no plugins,
// and no <base> tag rewriting where relative URLs point.
//
// HSTS leaves out includeSubDomains: other subdomains of the same domain
// may serve something else, and must not be forced onto HTTPS by this app.
const securityHeaders = [
  {
    key: "Content-Security-Policy",
    value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'",
  },
  // For browsers that predate frame-ancestors.
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Links to official sites (handbook sources) send only our origin.
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), browsing-topics=()",
  },
  // Browsers ignore it over plain http, so local runs are unaffected.
  { key: "Strict-Transport-Security", value: "max-age=63072000" },
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  // No "X-Powered-By: Next.js": it tells visitors nothing they need.
  poweredByHeader: false,
  headers: async () => [{ source: "/:path*", headers: securityHeaders }],
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
      // Handbooks: import.meta.glob("…/*.md", { query: "?raw" }) gives the
      // text of each file. Vite (the tests) handles "?raw" by itself.
      "*.md": {
        condition: { query: "?raw" },
        type: "raw",
      },
    },
  },
};

export default nextConfig;
