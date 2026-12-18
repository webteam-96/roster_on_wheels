"use client";

/**
 * Quick Links — District Admin dashboard landing.
 * -------------------------------------------------------------------------
 * Navy hero with the three modules' figures, then a bento hub:
 *   - web-links   (curated URL / PDF / rich-page shortcuts)
 *   - sub-groups  (year-scoped member groupings)
 *   - mass-email  (draft + send mass emails to district recipients)
 * Figures come from the same list APIs the sub-pages call (tree, sub groups for
 * the year on screen, first page of mass emails). A failed call only blanks its
 * own card.
 *
 * Each sub-page link carries `returnTo=/district-admin-dashboard/quick-links`
 * forward so Save/Cancel/Back on any sub-page lands back here.
 */

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import { RiArrowRightLine } from "@remixicon/react";
import { useAuth } from "@/contexts/AuthContext";
import { useRotaryYears } from "@/hooks/useRotaryYears";
import { getDistrictMassEmailList, getDistrictSubGroups, getDistrictWeblinkTree } from "@/services/api";
import type { WeblinkTree } from "@/types/weblink";
import type { SubGroup } from "@/types/subGroup";
import { AgCard, AgPage, AgPill, AgProgress, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { Button } from "@/components/base/buttons/button";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { appLocale } from "@/lib/appFormat";
import { cx } from "@/utils/cx";

type ModuleKey = "web-links" | "sub-groups" | "mass-email";
type EmailRow = { id: number; subject: string; status: string; totalRecipients: number; sentCount: number; createdDate: string };
type Data = { tree: WeblinkTree[] | null; groups: SubGroup[] | null; emails: EmailRow[] | null; emailTotal: number; sentTotal: number | null };

function flatten(nodes: WeblinkTree[]): WeblinkTree[] {
  return nodes.flatMap((n) => [n, ...flatten(n.children || [])]);
}

function Empty({ title, body }: { title: string; body: string }) {
  return (
    <div className="rounded-2lg border border-dashed border-border-primary p-6">
      <p className="m-0 text-body-semibold text-text-primary">{title}</p>
      <p className="m-0 mt-1 text-body-regular text-text-secondary">{body}</p>
    </div>
  );
}

export default function QuickLinksPage() {
  const { selectedDistrictId } = useAuth();
  const districtId = selectedDistrictId ?? 0;
  const router = useRouter();
  const searchParams = useSearchParams();
  const currentYearId = searchParams.get("yearId");
  const { years } = useRotaryYears();
  const yearLabel = years.find((y) => String(y.id) === currentYearId)?.yearLabel ?? years.find((y) => y.isCurrent)?.yearLabel ?? "";

  // Forward returnTo + yearId to the sub-pages so their Back button returns
  // HERE and their yearId stays in sync with the top bar.
  const forwardParams = new URLSearchParams();
  forwardParams.set("returnTo", "/district-admin-dashboard/quick-links");
  if (currentYearId) forwardParams.set("yearId", currentYearId);
  const suffix = `?${forwardParams.toString()}`;
  const open = (key: ModuleKey) => router.push(`/district-admin-dashboard/quick-links/${key}${suffix}`);

  const [data, setData] = useState<Data | null>(null);

  useEffect(() => {
    if (!districtId) return;
    let live = true;
    Promise.allSettled([
      getDistrictWeblinkTree(districtId),
      currentYearId ? getDistrictSubGroups(districtId, Number(currentYearId)) : Promise.resolve(null),
      getDistrictMassEmailList(districtId, { page: 1, pageSize: 5 }),
      getDistrictMassEmailList(districtId, { page: 1, pageSize: 1, status: "Sent" }),
    ]).then(([t, g, e, s]) => {
      if (!live) return;
      setData({
        tree: t.status === "fulfilled" ? t.value : null,
        groups: g.status === "fulfilled" ? g.value : null,
        emails: e.status === "fulfilled" ? e.value.items : null,
        emailTotal: e.status === "fulfilled" ? e.value.totalCount : 0,
        sentTotal: s.status === "fulfilled" ? s.value.totalCount : null,
      });
    });
    return () => { live = false; };
  }, [districtId, currentYearId]);

  if (!districtId) return null;

  const loading = !data;
  const all = data?.tree ? flatten(data.tree) : [];
  const top = data?.tree ?? [];
  const activeLinks = all.filter((w) => w.isActive).length;
  const groups = [...(data?.groups ?? [])].sort((a, b) => b.memberCount - a.memberCount);
  const groupMembers = groups.reduce((s, g) => s + g.memberCount, 0);
  const maxMembers = groups[0]?.memberCount || 1;
  const fmt = (n: number) => n.toLocaleString(appLocale());
  const dots = "...";

  return (
    <AgPage>
      <AgHero
        chips={<>
          <HeroChip dot="#4ADE80">Quick Links</HeroChip>
          {yearLabel && <HeroChip>RY {yearLabel}</HeroChip>}
        </>}
        title="Quick Links"
        lead="Web links members open from the app, member sub groups for targeted messages, and mass email to the district."
      >
        <HeroTile label="Web links" value={loading ? dots : data.tree ? fmt(all.length) : "-"} sub={loading || !data.tree ? undefined : `${fmt(activeLinks)} shown in the app`} />
        <HeroTile label="Sub groups" value={loading ? dots : data.groups ? fmt(groups.length) : "-"} sub={loading ? undefined : data.groups ? `${fmt(groupMembers)} members in RY ${yearLabel}` : "Pick a Rotary year"} />
        <HeroTile label="Mass emails" value={loading ? dots : data.emails ? fmt(data.emailTotal) : "-"} sub={loading || data.sentTotal == null ? undefined : `${fmt(data.sentTotal)} sent`} />
      </AgHero>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
        <AgCard className="min-w-0 lg:col-span-7">
          <AgSectionHead title="Web Links" hint="Curated URLs, PDFs and pages members open from the app."
            action={<Button variant="secondary" trailingIcon={RiArrowRightLine} onClick={() => open("web-links")}>Open</Button>} />
          {loading ? <Skeleton className="h-[200px] rounded-2lg" /> : top.length === 0 ? (
            <Empty title="No web links yet" body="Open Web Links and add the first module members will see in the app." />
          ) : (
            <ul className="m-0 list-none divide-y divide-separator-border p-0">
              {top.slice(0, 6).map((w) => {
                const kids = flatten(w.children || []).length;
                return (
                  <li key={w.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <p className="m-0 truncate text-body-semibold text-text-primary" title={w.title}>{w.title}</p>
                      <p className="m-0 mt-0.5 text-caption-1-regular text-text-secondary">
                        {kids > 0 ? `Folder, ${kids} link${kids === 1 ? "" : "s"} inside` : w.linkType || "None"}
                      </p>
                    </div>
                    <AgPill tone={w.isActive ? "good" : "neutral"}>{w.isActive ? "Shown" : "Off"}</AgPill>
                  </li>
                );
              })}
              {top.length > 6 && <li className="pt-3 text-caption-1-regular text-text-secondary">{top.length - 6} more at the top level</li>}
            </ul>
          )}
        </AgCard>

        <AgCard className="min-w-0 lg:col-span-5">
          <AgSectionHead title="Sub Groups" hint={yearLabel ? `Members grouped for RY ${yearLabel}.` : "Members grouped by Rotary year."}
            action={<Button variant="secondary" trailingIcon={RiArrowRightLine} onClick={() => open("sub-groups")}>Open</Button>} />
          {loading ? <Skeleton className="h-[200px] rounded-2lg" /> : !currentYearId ? (
            <Empty title="Pick a Rotary year" body="Choose a year in the top bar to see its sub groups." />
          ) : groups.length === 0 ? (
            <Empty title="No sub groups this year" body="Open Sub Groups to group members for targeted messages." />
          ) : (
            <ul className="m-0 flex list-none flex-col gap-3 p-0">
              {groups.slice(0, 6).map((g) => (
                <li key={g.id} className="min-w-0">
                  <div className="mb-1 flex items-baseline justify-between gap-3">
                    <span className="truncate text-body-medium text-text-primary" title={g.groupName}>{g.groupName}</span>
                    <span className="shrink-0 text-caption-1-medium tabular-nums text-text-secondary">{fmt(g.memberCount)}</span>
                  </div>
                  <AgProgress label={`${g.groupName}: ${g.memberCount} members`} value={(g.memberCount / maxMembers) * 100} />
                </li>
              ))}
              {groups.length > 6 && <li className="text-caption-1-regular text-text-secondary">{groups.length - 6} more groups</li>}
            </ul>
          )}
        </AgCard>

        <AgCard className="min-w-0 lg:col-span-12">
          <AgSectionHead title="Mass Email" hint="The latest emails to district members, clubs or sub groups."
            action={<Button variant="secondary" trailingIcon={RiArrowRightLine} onClick={() => open("mass-email")}>Open</Button>} />
          {loading ? <Skeleton className="h-[160px] rounded-2lg" /> : !data.emails || data.emails.length === 0 ? (
            <Empty title={data.emails ? "No mass emails yet" : "Mass emails could not be loaded"} body={data.emails ? "Open Mass Email to write one to all district members, chosen clubs or a sub group." : "Open Mass Email to try again."} />
          ) : (
            <AgTable label="Latest mass emails">
              <thead><tr>
                <th className={agTh}>Subject</th><th className={agTh}>Status</th>
                <th className={cx(agTh, "text-end")}>Recipients</th><th className={cx(agTh, "text-end")}>Sent</th><th className={agTh}>Created</th>
              </tr></thead>
              <tbody>
                {data.emails.map((m) => (
                  <tr key={m.id}>
                    <td className={cx(agTd, "max-w-[360px]")}><span className="block truncate text-body-semibold" title={m.subject}>{m.subject}</span></td>
                    <td className={agTd}><AgPill tone={m.status === "Sent" ? "good" : m.status === "Failed" ? "bad" : m.status === "Sending" ? "info" : "neutral"}>{m.status}</AgPill></td>
                    <td className={cx(agTd, "text-end tabular-nums")}>{fmt(m.totalRecipients)}</td>
                    <td className={cx(agTd, "text-end tabular-nums")}>{m.status === "Draft" ? "-" : fmt(m.sentCount)}</td>
                    <td className={cx(agTd, "whitespace-nowrap tabular-nums text-text-secondary")}>{new Date(m.createdDate).toLocaleDateString(appLocale())}</td>
                  </tr>
                ))}
              </tbody>
            </AgTable>
          )}
        </AgCard>
      </div>
    </AgPage>
  );
}
