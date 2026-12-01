"use client";

import { useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LayoutGrid, Settings, Calendar, Globe, Palette, Target, Layers, GitBranch, Wallet, CreditCard, QrCode, Shirt, LinkIcon, BadgeDollarSign, Coins, Crown, History, Megaphone, Search, UserCog2, MonitorSmartphone, UserCircle2, FileBarChart, ClipboardList, ShieldCheck, Bell, Smartphone, Wrench, Mail, MessageCircle, RefreshCw, X, type LucideIcon } from "@/components/icons";
import { useRouter } from "next/navigation";
import ProtectedRoute from "@/components/ProtectedRoute";
import { useFeature } from "@/contexts/BrandContext";
import { useIsPathOff } from "@/components/FeatureGate";
import RotaryLoader from "@/components/RotaryLoader";

interface SettingsCard {
  title: string;
  description: string;
  icon: LucideIcon;
  href: string;
  disabled?: boolean;
}

// Order is tier-based so daily-use modules sit at the top: search/look-up first,
// then admin diagnostics, then weekly tasks, then setup/admin one-shots, then
// rarely-touched master data. Adjust order here when a new card is added or when
// usage patterns change.
const settingsCards: SettingsCard[] = [
  // ─── Tier 1: Daily-use (search + diagnostics + ops) ──────────────────────────
  {
    title: "Zone List",
    description: "Browse all zones → districts → clubs and open any club dashboard (SuperAdmin landing moved to Global Search)",
    icon: Layers,
    // Was "/" — the public website took over "/" when the (site) route group landed,
    // and this page moved to /admin, so "/" opened the public site instead of the zones.
    href: "/admin",
  },
  {
    title: "Global Search",
    description: "Search zones, districts or clubs and jump straight to the dashboard: empty on load, results appear as you type",
    icon: Search,
    href: "/settings/global-search",
  },
  {
    title: "Global Member Search",
    description: "Search members across all zones, districts and clubs",
    icon: Search,
    href: "/settings/global-member-search",
  },
  {
    title: "App Sign-in Check",
    description: "Enter an email to see if the member can sign in to the app and which clubs they would see",
    icon: Smartphone,
    href: "/settings/mobile-login-check",
  },
  {
    title: "App Maintenance",
    description: "Toggle mobile app routes / tabs under maintenance: global kill switch + per-route message + back-by date",
    icon: Wrench,
    href: "/settings/app-maintenance",
  },
  {
    title: "Daily Statistics Report",
    description: "Preview / download / send the daily stats email (sync & non-sync clubs, members, projects, photos): auto-sent daily at 6 AM",
    icon: FileBarChart,
    href: "/settings/daily-stats-report",
  },
  {
    title: "Performance Report",
    description: "District Governor (per district) progress report: view, download the Excel, send a test email",
    icon: FileBarChart,
    href: "/settings/district-performance-report",
  },
  {
    title: "Audit Log",
    description: "System-wide action history & audit trail",
    icon: History,
    href: "/settings/audit-log",
  },
  {
    title: "Email Log",
    description: "Every email sent via Brevo: sign-in codes, credentials, mass emails, citations. Click any row for the full HTML body.",
    icon: Mail,
    href: "/settings/email-log",
  },
  {
    title: "Push Notification Logs",
    description: "Recent push notification activity and recipient status (last 5 days)",
    icon: Bell,
    href: "/settings/push-logs",
  },
  {
    title: "Reports",
    description: "Export Excel reports for zones, districts, clubs, members, settings & more",
    icon: FileBarChart,
    href: "/settings/reports",
  },

  // ─── Tier 2: Weekly / operational ─────────────────────────────────────────────
  {
    title: "Login Announcement",
    description: "Show popup message to users after login",
    icon: Megaphone,
    href: "/settings/login-announcement",
  },
  {
    title: "Year-wise Admin Rights",
    description: "Switch the year rule on per district or club, and edit the View only wording",
    icon: ShieldCheck,
    href: "/settings/year-wise-admin-rights",
  },
  {
    title: "QR Attendance",
    description: "Mobile QR attendance: switch it on for test clubs first, then for all clubs",
    icon: QrCode,
    href: "/settings/attendance-qr",
  },
  {
    title: "Cross-district Access",
    description: "Give a member time-limited access to another district for PETS, RLI or zone work, revoke it, see what expires soon",
    icon: ShieldCheck,
    href: "/settings/cross-district-access",
  },
  {
    title: "Club Leadership",
    description: "Add/Edit club Presidents & Secretaries across districts",
    icon: UserCog2,
    href: "/settings/club-leadership",
  },
  {
    title: "District Governor",
    description: "Manage district governors by year",
    icon: Crown,
    href: "/settings/district-governor",
  },
  {
    title: "Rotary.org",
    description: "Manually sync clubs and members between ROW and Rotary.org",
    icon: Globe,
    href: "/settings/rotary-org",
  },
  {
    title: "Project Sync",
    description: "Rotary.org project sync log per club: who clicked Sync, whether it was published, and every reset",
    icon: RefreshCw,
    href: "/settings/project-sync",
  },

  // ─── Tier 3: Admin / Setup (less frequent) ────────────────────────────────────
  {
    title: "Super Admin Role Config",
    description: "Promote or remove SuperAdmin access: OTP-gated by the approver on record",
    icon: ShieldCheck,
    href: "/settings/super-admin-role-config",
  },
  {
    title: "Goal Setting | Data Import",
    description: "Foundation (district + club) and District Membership imports for goal setting",
    icon: Target,
    href: "/settings/goal-imports",
  },
  {
    title: "Mobile App Version",
    description: "Manage mobile app versions for force/optional update on Android + iOS",
    icon: Smartphone,
    href: "/settings/mobile-version",
  },
  {
    title: "International President",
    description: "Manage RI President info per Rotary year (photo, name, designation, description)",
    icon: UserCircle2,
    href: "/settings/international-president",
  },
  {
    title: "Club Websites",
    description: "Manage club website subscriptions, templates & renewals",
    icon: MonitorSmartphone,
    href: "/settings/club-websites",
  },
  {
    title: "District Websites",
    description: "Manage district website subdomains (non-subscription)",
    icon: MonitorSmartphone,
    href: "/settings/district-websites",
  },
  {
    title: "Wallet",
    description: "Email credits (Offline, Online) and club-website pricing & pay-link reminders",
    icon: Wallet,
    href: "/settings/wallet",
  },
  {
    title: "Razorpay Route Accounts",
    description: "Manage Razorpay Route linked accounts used for club-website payments",
    icon: CreditCard,
    href: "/settings/razorpay-route-accounts",
  },

  // ─── Tier 4: Master data (rarely edited) ─────────────────────────────────────
  {
    title: "Module Master",
    description: "Manage modules, categories & assignments",
    icon: LayoutGrid,
    href: "/settings/module-master",
  },
  {
    title: "Tenants",
    description: "District subscriptions, planning state, apply editions",
    icon: Layers,
    href: "/settings/tenants",
  },
  {
    title: "Subscriptions",
    description: "Yearly prices, activate an offline payment",
    icon: Layers,
    href: "/settings/subscriptions",
  },
  {
    title: "Editions",
    description: "Modules each edition switches on",
    icon: LayoutGrid,
    href: "/settings/editions",
  },
  {
    title: "Translations",
    description: "Override interface strings per language",
    icon: Globe,
    href: "/settings/translations",
  },
  {
    title: "Features",
    description: "Switch flagged modules on or off for the whole platform",
    icon: ShieldCheck,
    href: "/settings/features",
  },
  {
    title: "Designations",
    description: "Manage board of directors designations",
    icon: Settings,
    href: "/settings/designations",
  },
  {
    title: "RI codes",
    description: "RI member types and join / termination reasons for the Rotary.org sync",
    icon: RefreshCw,
    href: "/settings/ri-codes",
  },
  {
    title: "Club admin limit",
    description: "Most Club Admins one club may have, and the clubs already over it",
    icon: UserCog2,
    href: "/settings/club-admin-limit",
  },
  {
    title: "Booth sign-ups",
    description: "Governors-elect who signed up at the booth: mark paid to set the district up",
    icon: ClipboardList,
    href: "/settings/booth-signups",
  },
  {
    title: "Help centre",
    description: "Write and publish the public help articles shown on the website, in the app and behind the Help link",
    icon: Megaphone,
    href: "/settings/help-centre",
  },
  {
    title: "Rotary Years",
    description: "View rotary year records",
    icon: Calendar,
    href: "/settings/rotary-years",
  },
  // Hidden from Settings menu — page + API still work via direct URL `/settings/website-data-modules`.
  // Uncomment to restore the card.
  // {
  //   title: "Website Data Modules",
  //   description: "Manage website sub-module master list",
  //   icon: Globe,
  //   href: "/settings/website-data-modules",
  // },
  {
    title: "Themes",
    description: "Manage website themes and images",
    icon: Palette,
    href: "/settings/themes",
  },
  {
    title: "Project Categorization",
    description: "Areas of focus for service projects",
    icon: Target,
    href: "/settings/project-categorization",
  },
  {
    title: "Funding",
    description: "Manage project funding sources",
    icon: Wallet,
    href: "/settings/funding",
  },
  {
    title: "Payments & Dues",
    description: "Payment gateway, event payments and Club Dues",
    icon: CreditCard,
    href: "/settings/payments-and-dues",
  },
  {
    title: "Email Credits",
    description: "Manage credits for clubs and districts",
    icon: Coins,
    href: "/settings/email-credits",
  },
  {
    // Hidden by isPathOff while the events_qr platform switch is off (FeatureGate adminPaths).
    title: "Events and QR",
    description: "Registered and ticketed events for every district and club with the Events and QR module",
    icon: Calendar,
    href: "/events/manage",
  },
  {
    title: "Currency",
    description: "Set each district's default currency for project-add forms; a district without one uses the instance currency",
    icon: BadgeDollarSign,
    href: "/settings/currency",
  },
];

// Hidden cards (page still exists, just not listed).
// Never on ROW: Razorpay Route is an India-only payout provider.
const HIDDEN_HREFS = new Set<string>(["/settings/razorpay-route-accounts"]);

export default function SettingsPage() {
  const { isSuperAdmin } = useAuth();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [navigatingHref, setNavigatingHref] = useState<string | null>(null);
  const walletOn = useFeature("modules.wallet");
  const isPathOff = useIsPathOff();
  // Modules switched off for this instance are hidden as well.
  const hidden = new Set<string>([
    ...HIDDEN_HREFS,
    // Email Credits (offline grants) also lives inside Wallet; list it on its own only while Wallet is off.
    ...(walletOn ? ["/settings/email-credits"] : ["/settings/wallet"]),
    ...settingsCards.map((c) => c.href).filter(isPathOff),
  ]);

  // Pinned quick-access modules — always shown as small cards in one row above the listing (in this
  // exact order), and removed from the main (searchable) listing below.
  const PINNED_HREFS = [
    "/settings/global-search",
    "/settings/global-member-search",
    "/settings/rotary-org",
    "/settings/email-log",
    "/settings/payments-and-dues",
  ];
  const pinnedCards = PINNED_HREFS
    .map((href) => settingsCards.find((c) => c.href === href && !hidden.has(c.href)))
    .filter((c): c is SettingsCard => !!c);
  const pinnedSet = new Set(PINNED_HREFS);

  const q = query.trim().toLowerCase();
  const filtered = settingsCards
    .filter((c) => !hidden.has(c.href))
    .filter((c) => !pinnedSet.has(c.href))
    .filter((c) => !q || c.title.toLowerCase().includes(q) || c.description.toLowerCase().includes(q))
    .sort((a, b) => a.title.localeCompare(b.title));

  if (!isSuperAdmin) {
    return (
      <ProtectedRoute>
        <div className="flex flex-col items-center justify-center py-20">
          <h3 className="text-lg font-semibold">Access Denied</h3>
          <p className="text-muted-foreground mt-2">Only SuperAdmin can access settings.</p>
        </div>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-primary">Settings</h2>
            <p className="text-muted-foreground text-base">System configuration and master data</p>
          </div>
        </div>

        {/* Pinned quick-access modules — one row of small cards, always visible. */}
        {pinnedCards.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {pinnedCards.map((card) => (
              <button
                key={card.href}
                type="button"
                onClick={() => { setNavigatingHref(card.href); router.push(card.href); }}
                disabled={navigatingHref === card.href}
                className={`flex min-w-[9rem] flex-1 flex-col items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-card p-2.5 text-center shadow-sm transition hover:border-primary/40 hover:shadow-md ${navigatingHref === card.href ? "opacity-70 pointer-events-none" : ""}`}
              >
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-primary">
                  {navigatingHref === card.href ? <RotaryLoader size="sm" /> : <card.icon className="h-4 w-4" />}
                </div>
                <span className="text-xs font-medium text-primary leading-tight">{card.title}</span>
              </button>
            ))}
          </div>
        )}

        <div className="relative max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            autoFocus
            className="pl-9 pr-8"
            placeholder="Search settings by name…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query && (
            <Button variant="ghost" size="icon" className="absolute right-1 top-1/2 -translate-y-1/2 h-6 w-6" onClick={() => setQuery("")} type="button">
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>

        {filtered.length === 0 && (
          <div className="flex flex-col items-center justify-center py-16 text-center rounded-2xl border border-slate-200 bg-card">
            <Search className="h-10 w-10 text-slate-400 mb-3" />
            <h3 className="text-base font-semibold text-slate-800">No settings match “{query}”</h3>
            <p className="text-slate-500 text-sm mt-1">Try a different word.</p>
          </div>
        )}

        {filtered.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-start">
          {(() => {
            const perCol = Math.ceil(filtered.length / 3);
            const columns = [0, 1, 2].map((n) => ({
              items: filtered.slice(n * perCol, (n + 1) * perCol),
              offset: n * perCol,
            }));
            return columns.map((col, colIdx) => (
              <div key={colIdx} className="overflow-x-auto rounded-2xl border border-slate-200 bg-card shadow-sm">
                <table className="w-full min-w-[640px] md:min-w-full text-sm">
                  <thead className="bg-[#EDF4FB] text-[13px] text-[#64748B]">
                    <tr>
                      <th className="px-4 py-3 text-left w-12">#</th>
                      <th className="px-4 py-3 text-left w-16"><span className="sr-only">Icon</span></th>
                      <th className="px-4 py-3 text-left">Title</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {col.items.map((card, i) => (
                      <tr
                        key={card.title}
                        className={`${card.disabled ? "opacity-60 cursor-not-allowed" : "cursor-pointer hover:bg-slate-50/70"} ${navigatingHref === card.href ? "opacity-70 pointer-events-none" : ""}`}
                        onClick={() => { if (!card.disabled) { setNavigatingHref(card.href); router.push(card.href); } }}
                      >
                        <td className="px-4 py-3 text-slate-500 tabular-nums align-middle">{col.offset + i + 1}</td>
                        <td className="px-4 py-3 align-middle">
                          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 text-primary">
                            {navigatingHref === card.href ? <RotaryLoader size="sm" /> : <card.icon className="h-5 w-5" />}
                          </div>
                        </td>
                        <td className="px-4 py-3 align-middle">
                          <div className="font-medium text-primary">{card.title}</div>
                          <div className="text-xs text-muted-foreground mt-0.5">{card.description}</div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ));
          })()}
        </div>
        )}
      </div>
    </ProtectedRoute>
  );
}
