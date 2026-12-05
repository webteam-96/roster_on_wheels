// Super admin menu for the AG shell (owner 3 Dec: super admin gets the AG design too). The Settings page keeps the
// full list of settings; this menu holds the places a super admin goes to most.
import {
  RiBuilding2Line, RiDashboardLine, RiFileChartLine, RiFileList3Line, RiGroupLine, RiHistoryLine, RiLayoutGridLine,
  RiMapPin2Line, RiSearchLine, RiSettings3Line, RiToggleLine, RiUserSearchLine, RiVipCrownLine,
} from "@remixicon/react";
import type { NavItem } from "@/components/dashboard/DashboardShell";
import type { IconComponent } from "@/components/ag/AgShell";

export const SUPER_ADMIN_NAV: NavItem[] = [
  { to: "/settings/global-search", label: "Global Search", group: "Find" },
  { to: "/settings/global-member-search", label: "Member Search", group: "Find" },
  // One menu item; the two lists are tabs in the top-left corner of their hero (owner 6 Dec), see DISTRICTS_CLUBS_TABS.
  { section: "Districts & Clubs", ownTabs: true, to: "/districts", label: "Districts", group: "Organisation" },
  { section: "Districts & Clubs", ownTabs: true, to: "/clubs", label: "Clubs", group: "Organisation" },
  // One menu item; the four pages are tabs in their hero's corner (owner 6 Dec), see MODULES_FEATURES_TABS.
  { section: "Modules & Features", ownTabs: true, to: "/admin/modules", label: "Modules", group: "Modules" },
  { section: "Modules & Features", ownTabs: true, to: "/admin/club-modules", label: "Club Modules", group: "Modules" },
  { section: "Modules & Features", ownTabs: true, to: "/admin/district-modules", label: "District Modules", group: "Modules" },
  { section: "Modules & Features", ownTabs: true, to: "/settings/features", label: "Features", group: "Modules" },
  { to: "/settings/subscriptions", label: "Subscriptions", group: "Platform" },
  { to: "/settings/reports", label: "Reports", group: "Platform" },
  { to: "/admin/login-logs", label: "Login Logs", group: "Platform" },
  { to: "/settings/audit-log", label: "Audit Log", group: "Platform" },
  { to: "/settings", label: "All Settings", group: "Platform" },
];

export const SUPER_ADMIN_ICONS: Record<string, IconComponent> = {
  "/settings/global-search": RiSearchLine,
  "/settings/global-member-search": RiUserSearchLine,
  "/districts": RiMapPin2Line,
  "/clubs": RiBuilding2Line,
  "Districts & Clubs": RiMapPin2Line,
  "/admin/modules": RiLayoutGridLine,
  "/admin/club-modules": RiGroupLine,
  "/admin/district-modules": RiDashboardLine,
  "/settings/features": RiToggleLine,
  "Modules & Features": RiLayoutGridLine,
  "/settings/subscriptions": RiVipCrownLine,
  "/settings/reports": RiFileChartLine,
  "/admin/login-logs": RiHistoryLine,
  "/settings/audit-log": RiFileList3Line,
  "/settings": RiSettings3Line,
};

/** The Districts & Clubs tabs, drawn in the pages' hero (HeroTabs). */
export const DISTRICTS_CLUBS_TABS = [
  { href: "/districts", label: "Districts" },
  { href: "/clubs", label: "Clubs" },
];

/** The Modules & Features tabs, drawn in the pages' hero (HeroTabs). */
export const MODULES_FEATURES_TABS = [
  { href: "/admin/modules", label: "Modules" },
  { href: "/admin/club-modules", label: "Club Modules" },
  { href: "/admin/district-modules", label: "District Modules" },
  { href: "/settings/features", label: "Features" },
];
