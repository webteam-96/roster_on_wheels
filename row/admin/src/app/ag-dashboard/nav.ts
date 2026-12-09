import {
  LayoutDashboard,
  FileText,
  Target,
} from "@/components/icons";
import type { NavItem } from "@/components/dashboard/DashboardShell";

// moduleKey values map to module_master.ModuleKey rows. When a module is set
// to Coming Soon, the matching sidebar entry is hidden (non-SuperAdmin) and
// visiting its URL directly shows a ComingSoonStub.
// "My Clubs", "E-Governance" and "Reports" have no module key: AG-only aggregated views, always visible.
// Top tabs, no sidebar (owner 8 Dec). District View is part of My Clubs now (/ag-dashboard/district redirects there).
// Owner 9 Dec: Membership, E-Governance and Service Projects & Public Image are sections of My Clubs now (their old
// addresses redirect there), so the menu is My Clubs, Reports, Targets.
export const AG_NAV: NavItem[] = [
  { to: "/ag-dashboard/clubs",       label: "My Clubs",     icon: LayoutDashboard },
  // Hidden on request: "Foundation & TRF" (/ag-dashboard/trf), "Goals" (/ag-dashboard/excellence) and
  // "Youth Services" (/ag-dashboard/youth). Pages and endpoints are left intact.
  { to: "/ag-dashboard/reports",     label: "Reports",      icon: FileText },
  // Targets the district set for each club against what the club has done so far. Hidden while target_dashboard is off.
  { to: "/ag-dashboard/targets",     label: "Targets",      icon: Target },
];

export const AG_PAGE_TITLES: Record<string, string> = {
  "/ag-dashboard":            "My Clubs",
  "/ag-dashboard/clubs":      "My Clubs",
  "/ag-dashboard/membership": "Membership",
  "/ag-dashboard/trf":        "TRF & Foundation",
  "/ag-dashboard/excellence": "Club Excellence",
  "/ag-dashboard/youth":      "Youth Services",
  "/ag-dashboard/projects":   "Service Projects & Public Image",
  "/ag-dashboard/egovernance": "E-Governance",
  "/ag-dashboard/targets":    "Targets",
  "/ag-dashboard/reports":    "Reports",
};
