"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import { readBorrowedClub, useAuth } from "@/contexts/AuthContext";
import RotaryLoader from "@/components/RotaryLoader";
import { getClub } from "@/services/api";
import type { DistrictScopeDto, RoleScopeDto } from "@/types/scope";

// Pages for one role only. A typed or bookmarked URL from another role goes to the role home before the page loads,
// instead of opening a page whose API calls all answer 403 (crawl as Club Admin, District Admin and AG, 2026-10-26).
// The API refuses those calls anyway; this is the page-level twin of DashboardGuard.
//
// Owner's rule (10 Dec): AG and plain-member logins do not reach club admin or district admin screens. A club admin
// sees only the own club; a district admin the own district(s) and the clubs in them; a Super Admin everything.
//   Super Admin only: /settings (but see below), /goal-overviews, /zones, /events/manage and /events/approvals, the /clubs and /districts lists with their
//     new and edit forms, and the Super Admin pages under /admin. "/admin" itself is every role's home.
//   "/settings/membership-dues" stays open: club admins create their dues plans there (payments on hold).
const SUPER_ADMIN_ONLY = /^\/(settings(?!\/membership-dues(\/|$))|goal-overviews|zones|events\/(manage|approvals)|admin\/(login-logs|modules|club-modules|district-modules|module-categories))(\/|$)|^\/(clubs|districts)(\/(new|edit)(\/.*)?)?$/;
const DISTRICT_PAGE = /^\/districts\/(\d+)(\/|$)/;
const CLUB_PAGE = /^\/clubs\/(\d+)(\/|$)/;
// Add and edit member forms: the admins' pages (a member's own profile is /account).
const MEMBER_PAGE = /^\/members(\/|$)/;
// Adding a member is a Super Admin action (the API refuses everyone else on Save), so the form does not open either.
const MEMBER_ADD_PAGE = /^\/members\/new(-v2)?(\/|$)/;
const ADMIN_ROLES = ["Admin", "Club Admin", "District Admin"];

export interface GateUser {
  isSuperAdmin: boolean;
  roles: string[];
  scopedRoles?: RoleScopeDto[];
  districtClubAccess?: DistrictScopeDto[];
  /** Club id to its district id, for the clubs whose district is known (0: looked up, no answer). */
  clubDistricts?: Record<number, number>;
}

const adminRows = (user: GateUser) => (user.scopedRoles ?? []).filter((r) => ADMIN_ROLES.includes(r.roleName));
const hasClubRow = (user: GateUser, clubId: number) => adminRows(user).some((r) => r.scope === "club" && r.clubId === clubId);
/** Districts this login administers. */
function adminDistricts(user: GateUser): Set<number> {
  const ids = new Set<number>();
  for (const r of adminRows(user)) if (r.scope === "district" && r.districtId) ids.add(r.districtId);
  for (const d of user.districtClubAccess ?? []) ids.add(d.id);
  return ids;
}

/**
 * The club whose district must be looked up before mayOpen can answer: a District Admin opening a club that is not
 * the own club, when the club's district is not known yet. Null when no lookup is needed.
 */
export function clubDistrictNeeded(path: string, user: GateUser): number | null {
  const club = CLUB_PAGE.exec(path);
  if (!club || user.isSuperAdmin || (user.scopedRoles ?? []).length === 0) return null;
  const clubId = Number(club[1]);
  if (hasClubRow(user, clubId) || adminDistricts(user).size === 0) return null;
  return user.clubDistricts?.[clubId] === undefined ? clubId : null;
}

export function mayOpen(path: string, user: GateUser): boolean {
  if (user.isSuperAdmin) return true;
  if (SUPER_ADMIN_ONLY.test(path) || MEMBER_ADD_PAGE.test(path)) return false;
  // An older session without scopes: let an Admin through, the API still checks (as DashboardGuard does).
  const noScopes = (user.scopedRoles ?? []).length === 0;
  const district = DISTRICT_PAGE.exec(path);
  if (district) {
    if (noScopes) return user.roles.includes("Admin");
    return adminRows(user).some((r) => r.scope === "district" && r.districtId === Number(district[1]));
  }
  const club = CLUB_PAGE.exec(path);
  if (club) {
    if (noScopes) return user.roles.includes("Admin");
    const clubId = Number(club[1]);
    if (hasClubRow(user, clubId)) return true;
    // A District Admin: only a club of an own district. Unknown district (see clubDistrictNeeded) is a no.
    const clubDistrict = user.clubDistricts?.[clubId];
    return !!clubDistrict && adminDistricts(user).has(clubDistrict);
  }
  if (MEMBER_PAGE.test(path)) return noScopes ? user.roles.includes("Admin") : adminRows(user).length > 0;
  return true;
}

export default function RoleGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isAuthenticated, isSuperAdmin, loading } = useAuth();
  const guarded = SUPER_ADMIN_ONLY.test(pathname) || DISTRICT_PAGE.test(pathname) || CLUB_PAGE.test(pathname) || MEMBER_PAGE.test(pathname);
  // Districts of clubs asked from the API (GET /api/clubs/{id}): the login payload lists only the user's own clubs.
  const [looked, setLooked] = useState<Record<number, number>>({});
  const gateUser = useMemo<GateUser>(() => {
    const clubDistricts: Record<number, number> = { ...looked };
    for (const c of user?.accessibleClubs ?? []) if (c.districtId) clubDistricts[c.id] = c.districtId;
    // The club a District Admin opened from the club switcher (da_active_club carries its district).
    const borrowed = readBorrowedClub();
    if (borrowed?.districtId) clubDistricts[borrowed.id] = borrowed.districtId;
    return { isSuperAdmin, roles: user?.roles ?? [], scopedRoles: user?.scopedRoles, districtClubAccess: user?.districtClubAccess, clubDistricts };
    // pathname: the borrowed club is in localStorage, so read it again on every page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, isSuperAdmin, looked, pathname]);
  const lookup = guarded && !loading && isAuthenticated ? clubDistrictNeeded(pathname, gateUser) : null;
  useEffect(() => {
    if (lookup === null) return;
    let stale = false;
    getClub(lookup)
      .then((c) => c.fkDistrictId || 0, () => 0)
      .then((districtId) => { if (!stale) setLooked((m) => ({ ...m, [lookup]: districtId })); });
    return () => { stale = true; };
  }, [lookup]);
  const allowed = !guarded || (!loading && (!isAuthenticated || (lookup === null && mayOpen(pathname, gateUser))));

  // "/admin" is the role home; "/" is the public site, which sends a signed-in user to the login page.
  useEffect(() => {
    if (guarded && !loading && lookup === null && !allowed) router.replace("/admin");
  }, [guarded, loading, lookup, allowed, router]);

  if (!allowed) {
    return (
      <div className="flex items-center justify-center h-[60vh]">
        <RotaryLoader />
      </div>
    );
  }
  return <>{children}</>;
}
