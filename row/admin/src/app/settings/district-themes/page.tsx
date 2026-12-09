"use client";

// Super Admin · District themes: the same page as Club themes (Clubs > Club themes), for the district website.
// The 7 district themes are built into row/district-website, not rows in theme_master, so they cannot be added,
// edited or deleted here. Each district picks its theme in District Websites (or My District Website > Website Theme).

import { useState } from "react";
import { RiImageLine, RiSearchLine } from "@remixicon/react";
import { DEFAULT_DISTRICT_THEME, DISTRICT_THEMES } from "@/lib/districtThemes";
import { fmtInt } from "@/components/dashboard/formatters";
import { AgCard, AgSectionHead } from "@/components/ag/AgUi";
import { SaEmpty, SaHeader } from "@/app/settings/_ag/SaParts";
import HeroTabs from "@/components/ag/HeroTabs";
import { DISTRICTS_TABS } from "@/components/superadmin/superAdminNav";
import { SearchField } from "@/components/base/search-field/search-field";
import ProtectedRoute from "@/components/ProtectedRoute";

export default function DistrictThemesPage() {
  const [searchQuery, setSearchQuery] = useState("");
  const q = searchQuery.trim().toLowerCase();
  const themes = DISTRICT_THEMES.filter((t) => !q || t.name.toLowerCase().includes(q) || t.description.toLowerCase().includes(q));

  return (
    <ProtectedRoute requireSuperAdmin>
      <div className="flex w-full flex-col gap-6">
        <SaHeader tabs={<HeroTabs tabs={DISTRICTS_TABS} label="Districts" />} swapKey="district-themes" title="District themes"
          lead="District website themes each district can pick. They are built into the district website." />

        <AgCard ariaLabel="Themes">
          <AgSectionHead title="All themes" hint={`${fmtInt(DISTRICT_THEMES.length)} themes, ${fmtInt(DISTRICT_THEMES.length)} without a preview image.`}
            action={<SearchField aria-label="Search themes" placeholder="Search themes" value={searchQuery} onChange={setSearchQuery} className="w-full sm:w-[260px]" />} />
          {themes.length === 0 ? (
            <SaEmpty icon={RiSearchLine} title="No results" text={<>Nothing matches &quot;{searchQuery}&quot;.</>} />
          ) : (
            <ul className="m-0 grid list-none gap-4 p-0 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {themes.map((t) => (
                <li key={t.key} className="flex min-w-0 flex-col overflow-hidden rounded-2lg border border-separator-border">
                  <div className="flex aspect-[16/10] items-center justify-center bg-background-secondary-default">
                    <span className="flex flex-col items-center gap-1 text-caption-regular text-text-tertiary">
                      <RiImageLine className="size-6 text-foreground-icon-tertiary" aria-hidden />No preview image
                    </span>
                  </div>
                  <div className="flex flex-1 items-start gap-2 p-4">
                    <div className="min-w-0 flex-1">
                      <p className="m-0 text-body-medium text-text-primary">
                        <span className="me-1.5 tabular-nums text-text-tertiary">{DISTRICT_THEMES.indexOf(t) + 1}.</span>{t.name}
                        {t.key === DEFAULT_DISTRICT_THEME && <span className="text-text-secondary"> (default)</span>}
                      </p>
                      <p className="m-0 mt-1 line-clamp-2 text-caption-regular text-text-secondary" title={t.description}>{t.description}</p>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </AgCard>
      </div>
    </ProtectedRoute>
  );
}
