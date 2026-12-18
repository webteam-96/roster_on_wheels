"use client";

/**
 * DistrictMembershipTabBar — the "Directory / District Committee / Assistant
 * Governors / Clubs" tab strip that appears on every one
 * of those pages so users can jump between modules without going back to
 * /district-admin-dashboard/membership first.
 *
 * Active tab is derived from the current URL pathname. Clicking a tab
 * navigates to the target module page and preserves ?yearId= from the
 * current URL (so year filter is inherited across module hops).
 *
 * Added 2026-07-10 per user request "tab bar should be constant" — was
 * previously only on the membership page.
 */

import { useSearchParams, usePathname } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import { PillTab, PillTabList } from "@/components/base/tabs/pill-tab";

type TabKey = "directory" | "districtCommittee" | "assistantGovernors" | "clubs";

const TAB_LABELS: Record<TabKey, string> = {
  directory: "Directory",
  districtCommittee: "District Committee",
  assistantGovernors: "Assistant Governors",
  clubs: "Clubs",
};

// Map each tab key to its landing path AND, in reverse, each landing path
// (or prefix) to its owning tab so the active-highlight can auto-derive.
const TAB_PATHS: Record<TabKey, string> = {
  directory: "/district-admin-dashboard/membership",
  districtCommittee: "/district-admin-dashboard/district-committee",
  assistantGovernors: "/district-admin-dashboard/ag",
  clubs: "/district-admin-dashboard/clubs",
};

function activeTabFromPath(pathname: string): TabKey {
  // Order matters — check most-specific paths first. Membership landing is
  // "/…/membership" so any URL that starts with it belongs to Directory.
  if (pathname.startsWith("/district-admin-dashboard/district-committee")) return "districtCommittee";
  if (pathname.startsWith("/district-admin-dashboard/ag")) return "assistantGovernors";
  if (pathname.startsWith("/district-admin-dashboard/clubs")) return "clubs";
  return "directory";
}

export default function DistrictMembershipTabBar() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const yearId = searchParams.get("yearId");
  const active = activeTabFromPath(pathname);

  const go = (key: TabKey) => {
    if (key === active) return;
    const params = new URLSearchParams();
    if (yearId) params.set("yearId", yearId);
    // When jumping to a non-directory tab, wire returnTo back to the
    // membership landing with the current tab preserved so Back on the
    // module page returns to the correct highlighted tab.
    if (key !== "directory") {
      const rt = new URLSearchParams();
      rt.set("tab", key);
      if (yearId) rt.set("yearId", yearId);
      params.set("returnTo", `/district-admin-dashboard/membership?${rt.toString()}`);
    }
    const qs = params.toString();
    router.push(qs ? `${TAB_PATHS[key]}?${qs}` : TAB_PATHS[key]);
  };

  // Owner 7 Dec: the shell's section tabs are the only tab bar (this one duplicated them on every Members & Clubs page).
  if (pathname) return null;

  return (
    <div className="overflow-x-auto">
      <PillTabList aria-label="Membership sections" className="rounded-2lg bg-background-secondary-default p-1">
        {(Object.keys(TAB_LABELS) as TabKey[]).map((k) => (
          <PillTab key={k} variant="gray" isSelected={active === k} onSelect={() => go(k)}>
            {TAB_LABELS[k]}
          </PillTab>
        ))}
      </PillTabList>
    </div>
  );
}
