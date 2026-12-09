"use client";

import { useSelectedLayoutSegments } from "next/navigation";
import AppHeader from "@/components/AppHeader";
import FeatureGate from "@/components/FeatureGate";
import RoleGate from "@/components/RoleGate";

/**
 * Chooses the chrome for the current route. Public-website routes (the (site)
 * route group) render bare — the (site) layout provides their own header,
 * footer and full-bleed padding. Every other route keeps the admin chrome
 * (AppHeader + padded main) exactly as before.
 */
const SITE_PREFIXES = [
  "/about-us",
  "/contact-us",
  "/tutorial",
  "/projects",
  "/our-leaders",
  "/regional-leaders",
  "/district-governors",
  "/committee",
  "/websites",
  "/international-national",
  "/events",
  "/past-events",
  "/download",
  "/prospective-member",
];

function isSiteRoute(pathname: string): boolean {
  return pathname === "/" || SITE_PREFIXES.some((p) => pathname === p || pathname.startsWith(p + "/"));
}

// Full-bleed public routes that render their own chrome (e.g. PayPageShell). They must NOT get the
// admin padded <main>, otherwise the branded header/footer leave white gutters at the screen edges.
const BARE_PREFIXES = ["/pay/", "/invite/", "/e/", "/register/", "/badge"]; // /invite/[token]: a guest RSVP; /e/, /register/: public event pages (lib/events)
function isBareRoute(pathname: string): boolean {
  return BARE_PREFIXES.some((p) => pathname.startsWith(p));
}

// Dashboards, V2 pages and greetings render their own shell, which has the page's <main>; these older district V2 lists do not.
const NO_SHELL_V2 = /^\/districts\/\d+\/(ag|citation|clubs|district-committee)\/v2(\/|$)/;
// Pages that draw their own ClubAdminShell / DistrictAdminShell; wrapping them again gives two sidebars.
const OWN_SHELL = /^\/(club-admin|ag|district-admin)-dashboard(\/|$)|\/v[23](\/|$)|^\/(clubs|districts)\/\d+\/greetings(\/|$)|^\/clubs\/\d+\/website-data\/(extras|languages)(\/|$)|^\/members\/edit-v2(\/|$)/;

export default function RootShell({ children }: { children: React.ReactNode }) {
  // From the route tree, not usePathname: under the "/admin" base path, the routes in app/admin get a different
  // pathname on the server and in the browser (the prefix is removed twice), which breaks hydration.
  const pathname = "/" + useSelectedLayoutSegments().filter((s) => !s.startsWith("(")).join("/");
  if (isSiteRoute(pathname) || isBareRoute(pathname)) return <>{children}</>;
  // Super admin gets the plain top bar and the Settings hub, like RIZones (owner 8 Dec; was the AG side menu since 3 Dec).
  return (
    <>
      <AppHeader />
      {OWN_SHELL.test(pathname) && !NO_SHELL_V2.test(pathname) ? (
        // A second <main> around the shell's own nested two landmarks.
        <div className="px-8 py-4"><FeatureGate><RoleGate>{children}</RoleGate></FeatureGate></div>
      ) : (
        <main className="px-8 py-4"><FeatureGate><RoleGate>{children}</RoleGate></FeatureGate></main>
      )}
      {/* The floating bottom-left role switcher was REMOVED (user 2026-09-29): the dashboards already
          carry the switcher in their sidebar, so a second list of every role on the SuperAdmin portal
          pages was just confusing. The header "Back to <dashboard>" button is the way back. */}
    </>
  );
}
