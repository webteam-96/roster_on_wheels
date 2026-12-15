import type { NavItem } from "@/components/dashboard/DashboardShell";

// Side menu (owner's change document, 4 Dec): 11 menu items, each expanding to its pages in this order. Every page
// keeps its own URL. moduleKey: hidden while module_master flags the module Coming Soon (non-SuperAdmin); platform
// switches (FeatureGate) and `feature` flags hide pages in AgShell. A section with every page hidden is hidden; with
// one page left it is a direct link under the section's name (components/ag/navSections.ts).
const B = "/district-admin-dashboard";
export const DISTRICT_ADMIN_NAV: NavItem[] = [
  // Owner 10 Dec: every entry can be shown or hidden by a Super Admin (Settings > Menus, lib/menuSwitches.ts).
  // `defaultOff` = taken off the menu on 9 Dec (owner, RIZones shape): hidden until a Super Admin turns it on.
  // Pages open by URL either way.
  { section: "Overview", to: `${B}/overview`, label: "Overview" },

  // Tab names and order as on RIZones (owner 7 Dec): Directory, District Committee, Assistant Governors, Clubs.
  { section: "Members & Clubs", to: `${B}/membership`, label: "Directory", moduleKey: "directory" },
  { section: "Members & Clubs", to: `${B}/district-committee`, label: "District Committee" },
  { section: "Members & Clubs", to: `${B}/ag`, label: "Assistant Governors" },
  { section: "Members & Clubs", to: `${B}/clubs`, label: "Clubs" },
  { section: "Members & Clubs", to: `${B}/committees`, label: "Committees", defaultOff: true },
  { section: "Members & Clubs", to: `${B}/contacts`, label: "Contacts", defaultOff: true },

  { section: "Goals & Awards", to: `${B}/goal-setting`, label: "Goal Setting", moduleKey: "goal_setting", defaultOff: true },
  { section: "Goals & Awards", to: `${B}/targets`, label: "Targets", defaultOff: true },
  { section: "Goals & Awards", to: `${B}/rcc-goals`, label: "RCC & District Goals", moduleKey: "goal_setting", defaultOff: true },
  { section: "Goals & Awards", to: `${B}/rcc`, label: "RCC Goals", moduleKey: "goal_setting" },
  { section: "Goals & Awards", to: `${B}/goal-setting-rotary`, label: "Rotary.org Goals", defaultOff: true },
  { section: "Goals & Awards", to: `${B}/district-set-goals`, label: "District Set Goals", moduleKey: "goal_setting", defaultOff: true },
  { section: "Goals & Awards", to: `${B}/escalation`, label: "Escalation Alerts", defaultOff: true },
  { section: "Goals & Awards", to: `${B}/meeting-compliance`, label: "Meeting Compliance", defaultOff: true },

  { section: "Club Reporting", to: `${B}/egovernance`, label: "E-Governance", moduleKey: "reports" },
  // Report Builder also opens from a button on E-Governance > Reports.
  { section: "Club Reporting", to: `${B}/custom-reports`, label: "Report Builder", defaultOff: true },

  { section: "Projects & Events", to: `${B}/foundation`, label: "Projects / Events", moduleKey: "trf_contribution" },
  // Kaizen Events hub inside the district layout (also at /events/manage); shown per lib/events/menu.ts.
  { section: "Projects & Events", to: `${B}/events`, label: "Events" },
  { section: "Projects & Events", to: `${B}/youth-programs`, label: "Youth Programs", defaultOff: true },
  { section: "Projects & Events", to: `${B}/service-hours`, label: "Service Hours", defaultOff: true },

  { section: "Foundation & Giving", to: `${B}/foundation-designations`, label: "Foundation Designations", moduleKey: "directory" },
  { section: "Foundation & Giving", to: `${B}/donations`, label: "Donations" },
  { section: "Foundation & Giving", to: `${B}/grants`, label: "Grants" },

  { section: "Communication", to: `${B}/communication`, label: "Communication", moduleKey: "announcements" },
  // Web links, sub groups, mass email.
  { section: "Communication", to: `${B}/quick-links`, label: "Quick Links" },
  { section: "Communication", to: `${B}/surveys`, label: "Surveys", defaultOff: true },

  { section: "Engagement & Network", to: `${B}/engagement`, label: "Engagement", defaultOff: true },
  { section: "Engagement & Network", to: `${B}/member-map`, label: "Member Map", defaultOff: true },
  { section: "Engagement & Network", to: `${B}/business-directory`, label: "Business Directory", defaultOff: true },
  { section: "Engagement & Network", to: `${B}/job-board`, label: "Job Board", defaultOff: true },
  { section: "Engagement & Network", to: `${B}/speaker-bureau`, label: "Speaker Bureau", defaultOff: true },
  { section: "Engagement & Network", to: `${B}/chat-moderation`, label: "Chat Moderation", defaultOff: true },

  // District admins edit their campaign's branding + email copy; amounts, dates, clubs and splits stay SuperAdmin-only.
  { section: "Dues & Payments", to: `${B}/club-dues`, label: "District Dues" },
  // Connect the district's own Stripe / PayPal account (instances without split payments).
  { section: "Dues & Payments", to: `${B}/payment-accounts`, label: "Payments", feature: "payments.connect" },
  // Self-service credit top-up.
  { section: "Dues & Payments", to: `${B}/wallet`, label: "Wallet", feature: "modules.wallet" },

  { section: "District Website", to: `${B}/my-district-website`, label: "My District Website" },

  { section: "Settings", to: `${B}/comms-settings`, label: "Email Settings", moduleKey: "announcements" },
  // KIS/ROW/SUB/01: always visible, and always open (the way out of a locked district).
  { section: "Settings", to: `${B}/subscription`, label: "Subscription" },
  { section: "Settings", to: `${B}/privacy`, label: "Privacy Requests", feature: "privacy.enabled" },
  // Committees and team into the next Rotary year, with undo.
  { section: "Settings", to: `${B}/rollover`, label: "Year-end Rollover" },
];

export const DISTRICT_ADMIN_PAGE_TITLES: Record<string, string> = {
  "/district-admin-dashboard":               "District Dashboard",
  "/district-admin-dashboard/subscription":  "Subscription",
  "/district-admin-dashboard/overview":      "District Dashboard",
  "/district-admin-dashboard/membership":    "Membership",
  "/district-admin-dashboard/foundation-designations": "Foundation Designations",
  "/district-admin-dashboard/engagement":    "Engagement",
  // Restored 10 Dec (Super Admin > Menus can show them again).
  "/district-admin-dashboard/job-board":          "Job Board",
  "/district-admin-dashboard/youth-programs":     "Youth Programs",
  "/district-admin-dashboard/member-map":         "Member Map",
  "/district-admin-dashboard/business-directory": "Business Directory",
  "/district-admin-dashboard/service-hours":      "Service Hours",
  "/district-admin-dashboard/contacts":      "Contacts",
  "/district-admin-dashboard/rotary-network": "Rotary Network",
  "/district-admin-dashboard/foundation":    "Projects / Events",
  "/district-admin-dashboard/communication": "Communication",
  "/district-admin-dashboard/committees":    "Committees",
  "/district-admin-dashboard/comms-settings": "Email Settings",
  "/district-admin-dashboard/chat-moderation": "Chat Moderation",
  "/district-admin-dashboard/egovernance":   "E-Governance & Reporting",
  "/district-admin-dashboard/rcc-goals": "RCC & District Goals",
  "/district-admin-dashboard/goal-setting":  "Goal Setting",
  "/district-admin-dashboard/goal-setting/clubs": "Club Goals",
  "/district-admin-dashboard/grants":        "Grants",
  "/district-admin-dashboard/surveys": "Surveys and Polls",
  "/district-admin-dashboard/donations": "Donations",
  "/district-admin-dashboard/events": "Events",
  "/district-admin-dashboard/speaker-bureau": "Speaker Bureau",
  "/district-admin-dashboard/custom-reports": "Report Builder",
  "/district-admin-dashboard/targets":       "Targets",
  "/district-admin-dashboard/rollover":      "Year-end Rollover",
  "/district-admin-dashboard/escalation":    "Escalation Alerts",
  "/district-admin-dashboard/meeting-compliance": "Meeting Compliance",
  "/district-admin-dashboard/my-district-website": "My District Website",
  "/district-admin-dashboard/quick-links":   "Quick Links",
  "/district-admin-dashboard/quick-links/web-links":  "Web Links",
  "/district-admin-dashboard/quick-links/sub-groups": "Sub Groups",
  "/district-admin-dashboard/quick-links/mass-email": "Mass Email",
  "/district-admin-dashboard/club-dues":     "District Dues",
  "/district-admin-dashboard/wallet":        "Wallet & Credits",
  "/district-admin-dashboard/payment-accounts": "Payment Accounts",
  "/district-admin-dashboard/privacy":       "Privacy Requests",
  "/district-admin-dashboard/rcc": "RCC Goals",
  "/district-admin-dashboard/district-set-goals": "District Set Goals",
  "/district-admin-dashboard/goal-setting-rotary": "Rotary.org Goals",
  "/district-admin-dashboard/rcc/clubs": "RCC Goals · All Clubs",
  "/district-admin-dashboard/rcc/clubs/goals": "RCC Club Goals",
  "/district-admin-dashboard/ag": "Assistant Governors",
  "/district-admin-dashboard/clubs": "Clubs",
  "/district-admin-dashboard/district-committee": "District Committee",
  "/district-admin-dashboard/district-committee/committee": "District Committee",
  "/district-admin-dashboard/district-committee/groups": "Committee Groups",
  "/district-admin-dashboard/district-committee/groups/add": "Add Group",
  "/district-admin-dashboard/email-log": "Email Log",
  "/district-admin-dashboard/contacts/friends": "Friends of Rotary",
  "/district-admin-dashboard/donations/receipt-letter": "Receipt Letter",
  "/district-admin-dashboard/my-district-website/about": "About Us",
  "/district-admin-dashboard/my-district-website/advertisements": "Advertisements",
  "/district-admin-dashboard/my-district-website/banners": "Banners",
  "/district-admin-dashboard/my-district-website/contact-details": "Contact Details",
  "/district-admin-dashboard/my-district-website/extras": "Website Extras",
  "/district-admin-dashboard/my-district-website/languages": "Languages",
  "/district-admin-dashboard/my-district-website/menu-list": "Menu List",
  "/district-admin-dashboard/my-district-website/pages": "Pages",
  "/district-admin-dashboard/my-district-website/social-media-links": "Social Media Links",
  "/district-admin-dashboard/my-district-website/theme": "Website Theme",
  "/district-admin-dashboard/quick-links/mass-email/compose": "Compose Mass Email",
  "/district-admin-dashboard/quick-links/sub-groups/add": "Add Sub Group",
  "/district-admin-dashboard/quick-links/web-links/add": "Add Web Link",
};

// Exact route first; a dynamic sub-page ([id], edit) takes its nearest mapped parent's title.
export function districtPageTitle(pathname: string): string {
  for (let p = pathname; p.startsWith("/district-admin-dashboard"); p = p.slice(0, p.lastIndexOf("/"))) {
    const t = DISTRICT_ADMIN_PAGE_TITLES[p];
    if (t) return t;
  }
  return "District Dashboard";
}
