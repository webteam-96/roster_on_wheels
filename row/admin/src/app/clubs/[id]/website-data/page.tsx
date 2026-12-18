"use client";

import { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import { Club } from "@/types/club";
import { WebsiteDataModule } from "@/types/websiteDataModule";
import { getClub, getWebsiteDataModules, getClubHasWebsite } from "@/services/api";
import { AlertCircle, Globe } from "@/components/icons";
import RotaryLoader from "@/components/RotaryLoader";
import ModuleIcon from "@/components/ModuleIcon";
import ProtectedRoute from "@/components/ProtectedRoute";
import { useAuth } from "@/contexts/AuthContext";
import { useBrand } from "@/contexts/BrandContext";
import { ListPageSkeleton } from "@/components/row/AppKit";
import type { ReactNode } from "react";
import { RiArrowRightSLine } from "@remixicon/react";
import { AG, AgCard, AgSectionHead } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { SaBack, SaEmpty } from "@/components/sa/SaModuleKit";

export default function ClubWebsiteDataPage() {
  const params = useParams();
  const clubId = Number(params.id);
  const router = useRouter();
  const { isSuperAdmin } = useAuth();
  const support = useBrand().support;
  const [club, setClub] = useState<Club | null>(null);
  const [modules, setModules] = useState<WebsiteDataModule[]>([]);
  const [hasWebsite, setHasWebsite] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [navigatingKey, setNavigatingKey] = useState<string | null>(null);

  useEffect(() => {
    async function fetchData() {
      try {
        const [clubData, modulesData, hasWebsiteResult] = await Promise.all([
          getClub(clubId),
          getWebsiteDataModules(),
          getClubHasWebsite(clubId),
        ]);
        setClub(clubData);
        setModules(modulesData);
        setHasWebsite(hasWebsiteResult);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load data");
      } finally {
        setLoading(false);
      }
    }
    fetchData();
  }, [clubId]);

  const open = (key: string) => {
    setNavigatingKey(key);
    router.push(`/clubs/${clubId}/website-data/${key}`);
  };

  // One section of the club website: a full-width row button; disabled until the club website exists.
  const tile = (key: string, name: string, icon: ReactNode, disabled: boolean) => (
    <li key={key}>
      <button
        type="button"
        disabled={disabled || navigatingKey === key}
        title={disabled ? "Club website not created yet" : undefined}
        onClick={() => open(key)}
        className="flex w-full items-center gap-3 rounded-2lg border border-border-button-default bg-background-primary-default px-4 py-3.5 text-start outline-none hover:bg-background-primary-hover focus-visible:ring-2 focus-visible:ring-border-focus-ring disabled:cursor-not-allowed disabled:opacity-50"
      >
        <span className="flex size-5 shrink-0 items-center justify-center text-foreground-icon-secondary">{navigatingKey === key ? <RotaryLoader size="sm" /> : icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-body-semibold text-text-primary">{name}</span>
          <span className="block truncate text-caption-1-medium text-text-tertiary">{disabled ? "Needs a club website" : "Open and edit"}</span>
        </span>
        <RiArrowRightSLine className="size-5 shrink-0 text-foreground-icon-tertiary" aria-hidden />
      </button>
    </li>
  );

  return (
    <ProtectedRoute>
      <div className="flex flex-col gap-5">
        <SaBack href={`/clubs/${clubId}/dashboard`} />
        <AgHero
          chips={<><HeroChip>{club?.clubName || "Club"}</HeroChip><HeroChip dot={hasWebsite ? "#4ADE80" : AG.gold}>{loading ? "Checking website" : hasWebsite ? "Website created" : "No website yet"}</HeroChip></>}
          title="Website Data"
          lead="Everything shown on the club website: banners, menus, pages, contact details, theme and logos. Pick a section to edit it."
        >
          <HeroTile label="Sections" value={loading ? "-" : modules.length + 1} sub="Including WordPress" />
          <HeroTile label="Club website" value={loading ? "-" : hasWebsite ? "Created" : "Not created"} sub={hasWebsite ? "Sections are editable" : "Sections stay inactive"} />
        </AgHero>

        {loading && <ListPageSkeleton />}

        {error && <SaEmpty icon={AlertCircle} title="Website data did not load" body={error} />}

        {!loading && !error && !hasWebsite && modules.length > 0 && (
          <AgCard className="flex items-start gap-3 bg-status-orange-background! border-transparent!">
            <AlertCircle className="mt-0.5 size-5 shrink-0 text-status-orange-text" aria-hidden />
            <div className="text-status-orange-text">
              <p className="m-0 text-body-semibold">Club website not created yet</p>
              {isSuperAdmin ? (
                <p className="m-0 mt-1 text-body-regular">These sections are inactive until you create a club website from Settings, Club Websites.</p>
              ) : (
                <div className="mt-1 flex flex-col gap-1 text-body-regular">
                  <p className="m-0">These sections are inactive until a club website is created for your club.</p>
                  {support.email && <p className="m-0">For assistance, email <a href={`mailto:${support.email}`} className="underline">{support.email}</a>{support.hours && ` (${support.hours})`}.</p>}
                </div>
              )}
            </div>
          </AgCard>
        )}

        {!loading && !error && (
          <AgCard>
            <AgSectionHead title="Website sections" hint={modules.length === 0 ? "No website data sections have been configured yet." : `${modules.length} sections on the club website, plus the WordPress connector`} />
            <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 sm:grid-cols-2 xl:grid-cols-3">
              {modules.map((mod) => tile(mod.moduleKey, mod.moduleName, <ModuleIcon name={mod.iconClass} className="size-5" />, !hasWebsite))}
              {/* WordPress connector: works without a ROW club website, so it is never disabled. */}
              {tile("wordpress", "WordPress connector", <Globe className="size-5" />, false)}
            </ul>
          </AgCard>
        )}
      </div>
    </ProtectedRoute>
  );
}
