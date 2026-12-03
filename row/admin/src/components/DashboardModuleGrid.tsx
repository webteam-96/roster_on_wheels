"use client";

// Club module launcher (super admin club home). AG design, 3 Dec: one layout instead of the six switchable themes
// (those used hover lift, shadows and gradients, which the owner's rules ban). Each category is a hairline card with
// its modules as rows; larger categories take the full width. Click, coming-soon and loading behaviour unchanged.
import { DashboardCategoryGroup } from "@/types/module";
import { RiArrowRightSLine } from "@remixicon/react";
import { AgCard, AgSectionHead } from "@/components/ag/AgUi";
import { Chip } from "@/components/base/badges/chip";
import ModuleIcon from "@/components/ModuleIcon";
import RotaryLoader from "@/components/RotaryLoader";
import { cx } from "@/utils/cx";

/** Kept for callers that typed the old theme setting; only one layout remains. */
export type DashboardTheme = "card-grid" | "bento" | "sidebar" | "compact" | "gradient" | "metro";

interface DashboardModuleGridProps {
  moduleGroups: DashboardCategoryGroup[];
  navigatingModule: string | null;
  onModuleClick: (moduleKey: string, routeUrl: string | null) => void;
  comingSoonModules?: string[];
  /** moduleKey → ISO date string. When present, the Coming Soon badge shows the formatted date. */
  comingSoonDates?: Record<string, string | null>;
}

const formatComingSoonDate = (iso: string | null | undefined) => {
  if (!iso) return "";
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    return d.toLocaleString(undefined, { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  } catch { return ""; }
};

export default function DashboardModuleGrid({
  moduleGroups,
  navigatingModule,
  onModuleClick,
  comingSoonModules = [],
  comingSoonDates = {},
}: DashboardModuleGridProps) {
  const isComingSoon = (moduleKey: string) => comingSoonModules.includes(moduleKey);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {moduleGroups.map((group) => {
        const wide = group.modules.length > 4;
        return (
          <AgCard key={group.categoryId} className={wide ? "lg:col-span-12" : "lg:col-span-6"}>
            <AgSectionHead
              title={group.categoryName}
              hint={`${group.modules.length} module${group.modules.length === 1 ? "" : "s"}`}
            />
            <ul className={cx("m-0 grid list-none gap-2 p-0 sm:grid-cols-2", wide && "lg:grid-cols-3")}>
              {group.modules.map((mod) => {
                const soon = isComingSoon(mod.moduleKey);
                const busy = navigatingModule === mod.moduleKey;
                const dateText = soon ? formatComingSoonDate(comingSoonDates[mod.moduleKey]) : "";
                return (
                  <li key={mod.moduleId} className="min-w-0">
                    <button
                      type="button"
                      onClick={() => { if (!soon) onModuleClick(mod.moduleKey, mod.routeUrl); }}
                      disabled={busy}
                      aria-disabled={soon || undefined}
                      title={soon ? (dateText ? `Coming Soon: ${dateText}` : "Coming Soon") : mod.description ?? undefined}
                      className={cx(
                        "flex w-full min-w-0 items-center gap-3 rounded-xl border border-separator-border bg-background-primary-default px-3 py-2.5 text-start outline-none transition-colors",
                        "focus-visible:ring-2 focus-visible:ring-border-focus-ring",
                        soon ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:bg-background-secondary-default",
                        busy && "opacity-60",
                      )}
                    >
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-background-tertiary-default text-accent-700">
                        {busy ? <RotaryLoader size="sm" /> : <ModuleIcon name={mod.iconClass} iconPath={mod.iconPath} className="size-[18px]" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-body-medium text-text-primary">{mod.moduleName}</span>
                        {soon && (
                          <span className="mt-0.5 block truncate text-caption-1-medium text-text-tertiary">
                            {dateText ? `Opens ${dateText}` : "Coming soon"}
                          </span>
                        )}
                      </span>
                      {soon ? (
                        <Chip variant="subtle" color="orange">Soon</Chip>
                      ) : (
                        <RiArrowRightSLine aria-hidden className="size-5 shrink-0 text-text-tertiary" />
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </AgCard>
        );
      })}
    </div>
  );
}
