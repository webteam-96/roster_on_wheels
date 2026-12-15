// Tabs drawn in the hero of the super admin list pages (HeroTabs).
/** The Clubs tabs (owner 8 Dec: one Clubs item in Settings, its four pages as tabs), drawn in the pages' hero (HeroTabs). */
export const CLUBS_TABS = [
  { href: "/clubs", label: "Clubs" },
  { href: "/settings/club-leadership", label: "Club Leadership" },
  { href: "/settings/club-websites", label: "Club Websites" },
  { href: "/settings/themes", label: "Club themes" },
  { href: "/settings/club-admin-limit", label: "Club admin limit" },
  { href: "/settings/project-sync", label: "Project Sync" },
  { href: "/settings/club-subscription", label: "Club subscription" },
  { href: "/settings/club-email-credits", label: "Email credits" },
];

/** The Modules & Features tabs, drawn in the pages' hero (HeroTabs). */
export const MODULES_FEATURES_TABS = [
  { href: "/admin/modules", label: "Modules" },
  { href: "/settings/features", label: "Features" },
  { href: "/settings/menus", label: "Menus" },
  { href: "/settings/editions", label: "Editions" },
  { href: "/settings/module-master", label: "Module Master" },
];

/** The Payments & Dues tabs, drawn in the pages' hero (HeroTabs); /settings/payments-and-dues forwards to the first. */
export const PAYMENTS_DUES_TABS = [
  { href: "/settings/event-masters", label: "Shirt & Food" },
  { href: "/settings/membership-dues", label: "Club Dues" },
  { href: "/settings/club-dues", label: "District Dues" },
  { href: "/settings/payment-issues", label: "Payments to check" },
];

/** The Rotary.org sync tabs, drawn in the pages' hero (HeroTabs). */
export const ROTARY_ORG_TABS = [
  { href: "/settings/rotary-org", label: "Overview" },
  { href: "/settings/rotary-org/clubs", label: "Club Sync" },
  { href: "/settings/rotary-org/members", label: "Member Sync" },
  { href: "/settings/rotary-org/duplicates", label: "Duplicates" },
];

// Mobile app pages share one header with tabs (owner 8 Dec).
export const APP_TABS = [
  { href: "/settings/app-maintenance", label: "Maintenance" },
  { href: "/settings/mobile-login-check", label: "Sign-in Check" },
  { href: "/settings/push-logs", label: "Push notifications" },
  { href: "/settings/mobile-version", label: "App version" },
  { href: "/settings/login-announcement", label: "Login announcement" },
  { href: "/settings/attendance-qr", label: "QR attendance" },
];

/** The Districts tabs (owner 8 Dec: one Districts item in Settings, its four pages as tabs). */
export const DISTRICTS_TABS = [
  { href: "/districts", label: "Districts" },
  { href: "/settings/district-governor", label: "District Governor" },
  { href: "/settings/district-websites", label: "District Websites" },
  { href: "/settings/district-themes", label: "District themes" },
  { href: "/settings/district-performance-report", label: "Performance Report" },
  { href: "/settings/district-subscription", label: "District subscription" },
  { href: "/settings/district-email-credits", label: "Email credits" },
];

/** System (owner 8 Dec: one Settings item): logs, help centre, currency, Super Admin roles, translations. */
export const SYSTEM_TABS = [
  { href: "/settings/audit-log", label: "Audit Log" },
  { href: "/settings/background-jobs", label: "Background Jobs" },
  { href: "/admin/login-logs", label: "Login Logs" },
  { href: "/settings/help-centre", label: "Help centre" },
  { href: "/settings/currency", label: "Currency" },
  { href: "/settings/super-admin-role-config", label: "Super Admin roles" },
  { href: "/settings/translations", label: "Translations" },
];

/** Setup (owner 8 Dec: one Settings item): zones, year-wise rights, Rotary years, RI codes, project categories. */
export const SETUP_TABS = [
  { href: "/admin", label: "Zones" },
  { href: "/settings/year-wise-admin-rights", label: "Year-wise admin rights" },
  { href: "/settings/rotary-years", label: "Rotary years" },
  { href: "/settings/ri-codes", label: "RI codes" },
  { href: "/settings/project-categorization", label: "Project categories" },
  { href: "/settings/designations", label: "Designations" },
  { href: "/settings/funding", label: "Funding" },
  { href: "/settings/tenants", label: "Tenants" },
];

/** Reports (owner 8 Dec: one Settings item): Excel reports and the daily statistics report. */
export const REPORTS_TABS = [
  { href: "/settings/reports", label: "Reports" },
  { href: "/settings/daily-stats-report", label: "Daily statistics" },
];
