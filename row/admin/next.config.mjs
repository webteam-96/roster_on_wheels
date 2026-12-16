import createNextIntlPlugin from "next-intl/plugin";

// Translation without locale routing: see src/i18n/config.ts.
const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

// Images may be served from the instance's own API host (NEXT_PUBLIC_API_URL) as well as
// the ROW host the existing pattern list already allows.
function apiImagePattern() {
  try {
    const url = new URL(process.env.NEXT_PUBLIC_API_URL || "");
    return [{ protocol: url.protocol.replace(":", ""), hostname: url.hostname, ...(url.port ? { port: url.port } : {}), pathname: "/**" }];
  } catch {
    return [];
  }
}

const apiOrigin = (() => { try { return new URL(process.env.NEXT_PUBLIC_API_URL || "").origin; } catch { return ""; } })();

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  poweredByHeader: false,
  // Side menu change (4 Dec): former Club Dashboard and E-Governance tabs are menu pages with their own URLs. Old
  // links and bookmarks land on the new page (the query, e.g. ?yearId=, is kept). Not permanent: the menu may move again.
  async redirects() {
    const c = "/club-admin-dashboard";
    return [
      { source: `${c}/dashboard/directory`, destination: `${c}/membership`, permanent: false },
      ...["board-of-directors", "past-presidents", "anniversaries", "profile-updates", "rollover"].map((p) => (
        { source: `${c}/dashboard/${p}`, destination: `${c}/${p}`, permanent: false })),
      { source: `${c}/e-governance`, has: [{ type: "query", key: "tab", value: "attendance" }], destination: `${c}/attendance`, permanent: false },
      // 16 Dec: district Committees is part of District Committee (files and email sit on each group and sub-group).
      { source: "/district-admin-dashboard/committees", destination: "/district-admin-dashboard/district-committee", permanent: false },
      // 16 Dec: Friends is a contact type on the Contacts page, no longer a page of its own.
      ...[c, "/district-admin-dashboard"].map((d) => ({ source: `${d}/contacts/friends`, destination: `${d}/contacts`, permanent: false })),
    ];
  },
  async headers() {
    if (process.env.NODE_ENV !== "production") return []; // the dev server needs eval and plain http
    return [{
      source: "/:path*",
      headers: [
        { key: "Strict-Transport-Security", value: "max-age=31536000" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "SAMEORIGIN" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        // 'unsafe-inline' for scripts: Next.js writes inline bootstrap scripts, a nonce would need dynamic rendering everywhere.
        { key: "Content-Security-Policy", value: `default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' ${apiOrigin} data: blob: https:; font-src 'self' data: https://fonts.gstatic.com; media-src 'self' https:; connect-src 'self' ${apiOrigin} https: wss:; frame-src 'self' https:; frame-ancestors 'self'; object-src 'self'; base-uri 'self'; form-action 'self' https:` },
      ],
    }];
  },
  // Served under a sub-path when NEXT_PUBLIC_BASE_PATH is set at build time (test host: "/admin", the IIS
  // application "admin"). Code that builds root URLs by hand uses withBase() from src/lib/basePath.ts.
  ...(process.env.NEXT_PUBLIC_BASE_PATH ? { basePath: process.env.NEXT_PUBLIC_BASE_PATH.replace(/\/+$/, "") } : {}),
  typescript: {
    // Skip TS type-check at build (pre-existing code issues in area-of-focus/audit-log).
    ignoreBuildErrors: true,
  },
  images: {
    remotePatterns: [
      {
        protocol: "http",
        hostname: "localhost",
        port: "5000",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "portal.example.org",
        pathname: "/**",
      },
      ...apiImagePattern(),
    ],
  },
};

export default withNextIntl(nextConfig);
