import type { NavItem } from "@/components/dashboard/DashboardShell";

// Side menu (owner's change document, 4 Dec): 12 menu items, each expanding to its pages in this order. Every page
// keeps its own URL; pages that moved (former Dashboard and E-Governance tabs) redirect from the old URL in
// next.config.mjs. moduleKey: hidden while module_master flags the module Coming Soon (non-SuperAdmin); platform
// switches (FeatureGate) and `feature` flags hide pages in AgShell. A section with every page hidden is hidden; with
// one page left it is a direct link (components/ag/navSections.ts).
const B = "/club-admin-dashboard";
export const CLUB_ADMIN_NAV: NavItem[] = [
  { section: "Dashboard", to: `${B}/dashboard/overview`, label: "Overview" },
  // Age distribution and login activity of the active members.
  { section: "Dashboard", to: `${B}/member-insights`, label: "Member Insights", moduleKey: "directory" },

  // One member list: Dashboard > Directory joined Membership (its old URL redirects here).
  { section: "Members", to: `${B}/membership`, label: "Membership", moduleKey: "directory" },
  { section: "Members", to: `${B}/member-lists`, label: "Member Lists", moduleKey: "directory" },
  // Hidden while the contacts_growth feature is off.
  { section: "Members", to: `${B}/contacts`, label: "Contacts" },
  { section: "Members", to: `${B}/profile-updates`, label: "Profile Updates" },
  { section: "Members", to: `${B}/ri-data`, label: "RI Data", moduleKey: "directory" },

  { section: "Leadership", to: `${B}/board-of-directors`, label: "Board of Directors" },
  { section: "Leadership", to: `${B}/committees`, label: "Committees" },
  { section: "Leadership", to: `${B}/past-presidents`, label: "Past Presidents" },

  // Attendance was the E-Governance Attendance tab (?tab=attendance redirects here).
  { section: "Meetings & Events", to: `${B}/attendance`, label: "Attendance" },
  { section: "Meetings & Events", to: `${B}/speakers`, label: "Speakers & Duties" },
  { section: "Meetings & Events", to: `${B}/speaker-bureau`, label: "Speaker Bureau" },
  // Kaizen Events hub inside the club layout (also at /events/manage); shown per lib/events/menu.ts.
  { section: "Meetings & Events", to: `${B}/events`, label: "Events" },

  { section: "Service Projects", to: `${B}/service-projects-and-public-image`, label: "Service Projects & Public Image", moduleKey: "community_service" },
  { section: "Service Projects", to: `${B}/volunteers`, label: "Volunteers" },
  { section: "Service Projects", to: `${B}/service-hours`, label: "Service Hours" },
  { section: "Service Projects", to: `${B}/youth-programs`, label: "Youth Programs" },

  { section: "Foundation & Giving", to: `${B}/foundation`, label: "The Rotary Foundation", moduleKey: "trf_contribution" },
  { section: "Foundation & Giving", to: `${B}/foundation-designations`, label: "Foundation Designations", moduleKey: "directory" },
  { section: "Foundation & Giving", to: `${B}/donations`, label: "Donations" },
  { section: "Foundation & Giving", to: `${B}/grants`, label: "Grants" },

  { section: "Goals", to: `${B}/goal-setting`, label: "Goal Setting", moduleKey: "goal_setting" },
  { section: "Goals", to: `${B}/targets`, label: "Targets" },
  { section: "Goals", to: `${B}/rcc-goals`, label: "RCC & District Goals", moduleKey: "goal_setting" },
  { section: "Goals", to: `${B}/rcc`, label: "RCC Goals", moduleKey: "goal_setting" },
  { section: "Goals", to: `${B}/district-set-goals`, label: "District Set Goals", moduleKey: "goal_setting" },

  { section: "District Reporting", to: `${B}/e-governance`, label: "E-Governance", moduleKey: "reports" },
  { section: "District Reporting", to: `${B}/custom-reports`, label: "Report Builder" },

  { section: "Communication", to: `${B}/communication`, label: "Communication", moduleKey: "announcements" },
  { section: "Communication", to: `${B}/surveys`, label: "Surveys" },

  { section: "Engagement", to: `${B}/engagement`, label: "Engagement" },
  { section: "Engagement", to: `${B}/anniversaries`, label: "Anniversaries" },
  { section: "Engagement", to: `${B}/participation-points`, label: "Participation Points" },
  { section: "Engagement", to: `${B}/member-map`, label: "Member Map" },
  { section: "Engagement", to: `${B}/business-directory`, label: "Business Directory" },
  { section: "Engagement", to: `${B}/chat-moderation`, label: "Chat Moderation" },

  // Club Dues: Club Admin sees own club only, SuperAdmin creates from /settings.
  { section: "Money", to: `${B}/membership-dues`, label: "Club Dues", moduleKey: "membership_dues" },
  // Club accounts: chart, journal, P&L, balance sheet, budget.
  { section: "Money", to: `${B}/accounts`, label: "Accounts" },
  // Connect the club's own Stripe / PayPal account (instances without split payments).
  { section: "Money", to: `${B}/payment-accounts`, label: "Payments", feature: "payments.connect" },
  // Not in the change document's list; kept (no page is removed). District Dues: office bearers only, the layout
  // filters it for everyone else (officerOnly) and the API re-checks. Wallet: self-service credit top-up.
  { section: "Money", to: `${B}/club-dues`, label: "District Dues", officerOnly: true },
  { section: "Money", to: `${B}/wallet`, label: "Wallet", feature: "modules.wallet" },

  { section: "Website & Settings", to: `${B}/my-club-website`, label: "My Club Website", moduleKey: "website_data" },
  { section: "Website & Settings", to: `${B}/comms-settings`, label: "Email Settings", moduleKey: "announcements" },
  // KIS/ROW/SUB/01: always visible, and always open (the way out of a locked club).
  { section: "Website & Settings", to: `${B}/subscription`, label: "Subscription" },
  // Former members and GDPR erasure (ROW: privacy.enabled).
  { section: "Website & Settings", to: `${B}/privacy`, label: "Privacy", feature: "privacy.enabled" },
  { section: "Website & Settings", to: `${B}/rollover`, label: "Year-end Rollover" },
];

// Page titles per route. Top-level keys are the canonical paths; old paths kept
// here too for the transition period (they 308-redirect via stub pages but the
// LayoutClient may briefly see the old URL during navigation).
export const CLUB_ADMIN_PAGE_TITLES: Record<string, string> = {
  "/club-admin-dashboard":                                            "Club Dashboard",
  "/club-admin-dashboard/subscription":                               "Subscription",
  "/club-admin-dashboard/dashboard":                                   "Club Dashboard",
  "/club-admin-dashboard/dashboard/overview":                          "Club Dashboard",
    "/club-admin-dashboard/board-of-directors":                          "Board of Directors",
  "/club-admin-dashboard/past-presidents":                             "Past Presidents",
  "/club-admin-dashboard/rollover":                                    "Year-end Rollover",
  "/club-admin-dashboard/dashboard/rotary-network":                    "Club Dashboard - Rotary Network",
  "/club-admin-dashboard/anniversaries":                               "Anniversaries",
  "/club-admin-dashboard/attendance":                                  "Attendance",
  "/club-admin-dashboard/events":                                      "Events",
  "/club-admin-dashboard/profile-updates":                             "Profile Updates",
  "/club-admin-dashboard/foundation":                                  "The Rotary Foundation",
  "/club-admin-dashboard/membership":                                  "Membership",
  "/club-admin-dashboard/member-lists":                                "Member Lists",
  "/club-admin-dashboard/foundation-designations":                     "Foundation Designations",
  "/club-admin-dashboard/ri-data":                                     "RI Data",
  "/club-admin-dashboard/engagement":                                  "Engagement",
  "/club-admin-dashboard/contacts":                                    "Contacts",
  "/club-admin-dashboard/contacts/friends":                            "Friends of the club",
  "/club-admin-dashboard/service-projects-and-public-image":           "Service Projects & Public Image",
  "/club-admin-dashboard/e-governance":                                "E-Governance & Reporting",
  "/club-admin-dashboard/rcc-goals":                                   "RCC & District Goals",
  "/club-admin-dashboard/goal-setting":                                "Goal Setting",
  "/club-admin-dashboard/grants":                                      "Grants",
  "/club-admin-dashboard/accounts":                                    "Accounts",
  "/club-admin-dashboard/custom-reports":                              "Report Builder",
  "/club-admin-dashboard/volunteers":                                  "Volunteers",
  "/club-admin-dashboard/surveys": "Surveys and Polls",
  "/club-admin-dashboard/service-hours":                               "Service Hours",
  "/club-admin-dashboard/participation-points":                        "Participation Points",
  "/club-admin-dashboard/member-insights":                             "Member Insights",
  "/club-admin-dashboard/speakers":                                    "Speakers and Meeting Duties",
  "/club-admin-dashboard/donations": "Donations",
  "/club-admin-dashboard/speaker-bureau":                              "Speaker Bureau",
  "/club-admin-dashboard/youth-programs":                                    "Youth Programs",
  "/club-admin-dashboard/member-map": "Member Map",
  "/club-admin-dashboard/business-directory": "Business Directory",
  "/club-admin-dashboard/targets":                                     "Targets",
  "/club-admin-dashboard/communication":                               "Communication",
  "/club-admin-dashboard/committees":                                  "Committees",
  "/club-admin-dashboard/comms-settings":                              "Email Settings",
  "/club-admin-dashboard/chat-moderation":                             "Chat Moderation",
  "/club-admin-dashboard/my-club-website":                             "My Club Website",
  "/club-admin-dashboard/membership-dues":                             "Club Dues",
  "/club-admin-dashboard/club-dues":                                   "District Dues",
  "/club-admin-dashboard/payment-links":                               "Payment Links",
  "/club-admin-dashboard/privacy":                                     "Privacy",
  // Legacy paths retained so a briefly-stale pathname still resolves a title.
  "/club-admin-dashboard/overview":                                    "Club Dashboard",
  "/club-admin-dashboard/avenue":                                      "Service Projects & Public Image",
  "/club-admin-dashboard/egovernance":                                 "E-Governance & Reporting",
  "/club-admin-dashboard/website":                                     "My Club Website",
  "/club-admin-dashboard/payments":                                    "Club Dues",
  "/club-admin-dashboard/wallet":                                      "Wallet & Credits",
  "/club-admin-dashboard/payment-accounts":                            "Payment Accounts",
  "/club-admin-dashboard/website-purchase": "Club Website",
  "/club-admin-dashboard/rcc": "RCC Goals",
  "/club-admin-dashboard/district-set-goals": "District Set Goals",
};
