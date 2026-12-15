import {
  RiCalendarEventLine, RiCheckboxCircleLine,
  RiDeleteBin6Line,
  RiFolderLine,
  RiMoneyDollarCircleLine,
  RiOrganizationChart,
} from "@remixicon/react";
import type { NavItem } from "@/components/dashboard/DashboardShell";
import type { IconComponent } from "@/components/ag/AgShell";
import { platformMoneyAllowed } from "@/lib/events/money";

// The Events sidebar menu (app/events/layout.tsx). Inside one org (a district or club) it adds that org's sections.

function orgIdOf(pathname: string): string | null {
  return /^\/events\/org\/([^/]+)/.exec(pathname)?.[1] ?? null;
}

export function eventsMenu(pathname: string, isSuperAdmin: boolean): NavItem[] {
  const all: NavItem = { to: "/events/manage", label: "All districts and clubs" };
  const orgId = orgIdOf(pathname);
  const approvals: NavItem[] = isSuperAdmin ? [{ to: "/events/approvals", label: "Approvals" }] : [];
  if (!orgId) return [all, ...approvals];
  const base = `/events/org/${orgId}`;
  const group = "This district or club";
  return [
    all,
    ...approvals,
    { to: base, label: "Events", group },
    { to: `${base}/groups`, label: "Event groups", group },
    // Events lists deleted events only on a platform route the bridge opens to ROW SuperAdmins alone.
    ...(isSuperAdmin ? [{ to: `${base}/recycle-bin`, label: "Recycle bin", group }] : []),
    ...(platformMoneyAllowed(isSuperAdmin) ? [{ to: `${base}/fees`, label: "Fee rules", group }] : []),
  ];
}

export function eventsMenuIcons(pathname: string): Record<string, IconComponent> {
  const base = `/events/org/${orgIdOf(pathname) ?? ""}`;
  return {
    "/events/manage": RiOrganizationChart,
    "/events/approvals": RiCheckboxCircleLine,
    [base]: RiCalendarEventLine,
    [`${base}/groups`]: RiFolderLine,
    [`${base}/recycle-bin`]: RiDeleteBin6Line,
    [`${base}/fees`]: RiMoneyDollarCircleLine,
  };
}
