import { RiCheckboxCircleLine, RiOrganizationChart } from "@remixicon/react";
import type { NavItem } from "@/components/dashboard/DashboardShell";
import type { IconComponent } from "@/components/ag/AgShell";

// The side menu of the platform's Events pages (app/events/layout.tsx), Super Admins only. A district's or club's
// events open inside its own dashboard instead.
export const PLATFORM_EVENTS_MENU: NavItem[] = [
  { to: "/events/manage", label: "All districts and clubs" },
  { to: "/events/approvals", label: "Approvals" },
];

export const PLATFORM_EVENTS_ICONS: Record<string, IconComponent> = {
  "/events/manage": RiOrganizationChart,
  "/events/approvals": RiCheckboxCircleLine,
};
