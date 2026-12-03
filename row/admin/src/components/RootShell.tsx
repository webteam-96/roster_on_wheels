"use client";

import { useSelectedLayoutSegments } from "next/navigation";
import AppHeader from "@/components/AppHeader";
import FeatureGate from "@/components/FeatureGate";
import RoleGate from "@/components/RoleGate";
import AgShell from "@/components/ag/AgShell";
import LanguagePicker from "@/components/LanguagePicker";
import { SUPER_ADMIN_ICONS, SUPER_ADMIN_NAV } from "@/components/superadmin/superAdminNav";
import { useAuth } from "@/contexts/AuthContext";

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

// Pages that never get admin chrome (AppHeader hides itself on these too).
const AUTH_PREFIXES = ["/login", "/forgot-password", "/exec-signin", "/reset-password", "/terms-and-conditions",
  "/refunds-and-cancellations", "/privacy-policy", "/cookies", "/data-processing-agreement", "/report/", "/public/",
  // Public website pages (own header and footer) that also live under /admin.
  "/admin/about-us", "/admin/contact-us"];
function isAuthPage(pathname: string): boolean {
  return AUTH_PREFIXES.some((p) => pathname.startsWith(p));
}

// Dashboards, V2 pages and greetings render their own shell, which has the page's <main>; these older district V2 lists do not.
const NO_SHELL_V2 = /^\/districts\/\d+\/(ag|citation|clubs|district-committee)\/v2(\/|$)/;
// Pages that draw their own ClubAdminShell / DistrictAdminShell; wrapping them again gives two sidebars.
const OWN_SHELL = /^\/(club-admin|ag|district-admin)-dashboard(\/|$)|\/v[23](\/|$)|^\/(clubs|districts)\/\d+\/greetings(\/|$)|^\/clubs\/\d+\/website-data\/(extras|languages)(\/|$)|^\/members\/edit-v2(\/|$)/;

export default function RootShell({ children }: { children: React.ReactNode }) {
  // From the route tree, not usePathname: under the "/admin" base path, the routes in app/admin get a different
  // pathname on the server and in the browser (the prefix is removed twice), which breaks hydration.
  const pathname = "/" + useSelectedLayoutSegments().filter((s) => !s.startsWith("(")).join("/");
  const { isSuperAdmin, isAuthenticated } = useAuth();
  if (isSiteRoute(pathname) || isBareRoute(pathname)) return <>{children}</>;
  const ownShell = OWN_SHELL.test(pathname) && !NO_SHELL_V2.test(pathname);
  // Super admin pages get the AG shell (owner 3 Dec), like every dashboard. Routes with their own shell (dashboards,
  // /v2 pages) keep it; the public/auth pages AppHeader hides stay bare.
  if (isAuthenticated && isSuperAdmin && !ownShell && !isAuthPage(pathname)) {
    return (
      <AgShell
        kind="super-admin"
        roleLabel="Super Admin"
        nav={SUPER_ADMIN_NAV}
        pageTitle=""
        icons={SUPER_ADMIN_ICONS}
        topbarEnd={<LanguagePicker signedIn />}
      >
        <FeatureGate><RoleGate>{children}</RoleGate></FeatureGate>
      </AgShell>
    );
  }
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
