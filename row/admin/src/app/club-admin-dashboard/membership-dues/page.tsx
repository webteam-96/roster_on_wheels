"use client";

/**
 * Club Admin Dashboard › Club Dues tab
 * --------------------------------------------------------------------------
 * Layout (per user request 2026-06-22):
 *   1. SectionHeader (module name) — top-left
 *      Year dropdown — top-right; lists only years that HAVE dues data
 *      (data-only year filter, per [[feedback-year-dropdown-data-only]])
 *   2. 4 KPI cards — Total Amount / Collected / Pending / Collection Rate
 *      for the selected year
 *   3. Table — one row per dues record for that year (Sr.No., Year, Title,
 *      Paid, Unpaid, Members, Edit, View | Copy URL, Report, Report Link,
 *      GoogleSheet)
 *
 * Year change writes to ?yearId= via router.replace; the global cache
 * (ClubAdminDashboardCacheContext) is wired to useSearchParams("yearId"),
 * so changing the URL triggers a refetch of membershipDues and the KPI
 * row updates automatically. duesSetups (full multi-year list) is fetched
 * once and filtered client-side.
 *
 * No bulk email / search / filter pills here — those belong on
 * the dedicated /clubs/[id]/membership-dues/v2/[duesId]/members page.
 */

import { useEffect, useMemo, useState } from "react";
import { stackOnMobile } from "@/app/club-admin-dashboard/stackTable";
import { useRouter, useSearchParams } from "next/navigation";
import { RiAddLine, RiExternalLinkLine, RiFileCopyLine, RiFileExcel2Line, RiGroupLine, RiLinksLine, RiPencilLine } from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { Chip } from "@/components/base/badges/chip";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { Spinner } from "@/components/base/spinner/spinner";
import { AG, AgCard, AgPill, AgProgress, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { AgDonut } from "@/components/ag/AgCharts";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { useAuth } from "@/contexts/AuthContext";
import { clubYearRights, canEditYear, yearIdForLabel, heldYearLabels } from "@/lib/adminYears";
import ViewOnlyBadge from "@/components/ViewOnlyBadge";
import { useClubAdminCache } from "@/contexts/ClubAdminDashboardCacheContext";
import { getMembershipDuesList, exportMembershipDuesReport, getRotaryYears, duesPayPath } from "@/services/api";
import { fileTimestamp } from "@/lib/dateUtils";
import { appFormat } from "@/lib/appFormat";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import { ListPageSkeleton } from "@/components/row/AppKit";
import { withBase, BASE_PATH } from "@/lib/basePath";

// Icon-only row action that can swap its icon for a spinner while busy.
const rowIconBtn = "size-8 p-0";

interface DuesSetup {
  id: number;
  rotaryYear?: string;
  purpose?: string;
  memberCount: number;
  paidCount: number;
  unpaidCount: number;
  isActive: boolean;
  weblinkUrl?: string;
  googleSheetId?: string;
  createdDate: string;
  currency?: string; // "INR" | "USD" — display sign only
}

interface RotaryYearOption {
  id: number;
  label: string;
}

export default function ClubAdminMembershipDuesPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { isSuperAdmin, isAdmin, user } = useAuth();
  const { overview, membershipDues, status, yearId: cacheYearId } = useClubAdminCache();

  const [duesSetups, setDuesSetups] = useState<DuesSetup[]>([]);
  const [allYears, setAllYears] = useState<RotaryYearOption[]>([]);
  const [loadingExtras, setLoadingExtras] = useState(true);
  // Per-row loader state — replaces the icon with a spinner while the row's
  // action is in flight (Members, Edit navigations + Report download).
  const [membersNavigatingId, setMembersNavigatingId] = useState<number | null>(null);
  const [reportDownloadingId, setReportDownloadingId] = useState<number | null>(null);
  const [editNavigatingId, setEditNavigatingId] = useState<number | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const clubId = membershipDues?.club.clubId ?? overview?.club.clubId ?? null;

  // A dues setup stores its Rotary year as a LABEL ("2026-27"), so resolve it
  // against the year list the same way the server does. Per ROW, because the
  // table can list setups from several years at once.
  const duesRights = useMemo(
    () => clubYearRights(user?.scopedRoles, clubId ?? 0), [user?.scopedRoles, clubId]);
  const isClubAdmin = isSuperAdmin || isAdmin;
  const canEditSetup = (rotaryYear?: string) =>
    isClubAdmin && canEditYear(duesRights, yearIdForLabel(rotaryYear, allYears.map((y) => ({ id: y.id, yearLabel: y.label }))), isSuperAdmin);
  const editableYears = heldYearLabels(duesRights, allYears);
  const selectedYearLabel = membershipDues?.club.yearLabel ?? overview?.club.yearLabel ?? null;

  // Fetch the dues setups + the rotary-year master list in parallel. Both are
  // small lookup queries and only need to run once per club load — they don't
  // depend on yearId.
  useEffect(() => {
    if (!clubId) return;
    let cancelled = false;
    setLoadingExtras(true);
    Promise.all([
      getMembershipDuesList({ clubId }).catch(() => [] as DuesSetup[]),
      getRotaryYears().catch(() => []),
    ])
      .then(([list, years]) => {
        if (cancelled) return;
        if (Array.isArray(list)) setDuesSetups(list as DuesSetup[]);
        if (Array.isArray(years)) {
          setAllYears(years.map((y: any) => ({ id: y.id, label: y.yearLabel })));
        }
      })
      .catch(() => setErrorMessage("Failed to load Club Dues"))
      .finally(() => { if (!cancelled) setLoadingExtras(false); });
    return () => { cancelled = true; };
  }, [clubId]);

  // Year dropdown options = only rotary years that actually have a dues
  // record for this club. Sorted DESC so most-recent year shows on top.
  // Matches the data-only year-filter rule [[feedback-year-dropdown-data-only]].
  const yearOptions = useMemo(() => {
    if (duesSetups.length === 0 || allYears.length === 0) return [] as RotaryYearOption[];
    const labelsWithData = new Set(
      duesSetups.map((d) => d.rotaryYear).filter((v): v is string => !!v),
    );
    return allYears
      .filter((y) => labelsWithData.has(y.label))
      .sort((a, b) => b.label.localeCompare(a.label));
  }, [duesSetups, allYears]);

  // Dues for the currently-selected year — what the table renders.
  const currentYearDues = useMemo(() => {
    if (!selectedYearLabel) return [] as DuesSetup[];
    return duesSetups.filter((d) => d.rotaryYear === selectedYearLabel);
  }, [duesSetups, selectedYearLabel]);

  // yearId backing the dropdown <select>. Computed BEFORE any early-return so
  // hook count stays stable across renders (Rules of Hooks). Falls back to the
  // label→id lookup when the cache hasn't reported a yearId yet.
  const selectedYearId = useMemo(() => {
    if (cacheYearId) return cacheYearId;
    const match = allYears.find((y) => y.label === selectedYearLabel);
    return match?.id ?? 0;
  }, [cacheYearId, allYears, selectedYearLabel]);

  const handleYearChange = (newYearId: number) => {
    // Write to ?yearId= so the global ClubAdminDashboardCacheContext picks
    // up the change and refetches membershipDues — KPIs and yearLabel both
    // update without our page having to manage that state itself.
    const sp = new URLSearchParams(searchParams.toString());
    sp.set("yearId", String(newYearId));
    router.replace(`/club-admin-dashboard/membership-dues?${sp.toString()}`);
  };

  const handleCopyUrl = (item: DuesSetup) => {
    const url = `${window.location.origin}${BASE_PATH}${duesPayPath(item)}`;
    navigator.clipboard.writeText(url);
    setSuccessMessage("URL copied to clipboard.");
  };

  const handleDownloadReport = async (item: DuesSetup) => {
    if (reportDownloadingId !== null) return;
    setReportDownloadingId(item.id);
    try {
      const blob = await exportMembershipDuesReport(item.id);
      const url = window.URL.createObjectURL(new Blob([blob]));
      const a = document.createElement("a");
      a.href = url;
      a.download = `membership-dues-${item.id}_${fileTimestamp()}.xlsx`;
      a.click();
      window.URL.revokeObjectURL(url);
    } catch {
      setErrorMessage("Failed to download report.");
    } finally {
      setReportDownloadingId(null);
    }
  };

  if (status === "loading" && !membershipDues && !overview) {
    return (
      <div className="flex items-center justify-center py-20">
        <ListPageSkeleton />
      </div>
    );
  }

  if (!clubId) {
    return (
      <div className="rounded-2lg bg-status-rose-background p-4 text-body-regular text-status-rose-text">
        Unable to resolve club id.
      </div>
    );
  }

  // KPI numbers from the cache (already scoped to the selected yearId).
  // members.length + all counts EXCLUDE honoraries — backend filters them out
  // and reports HonoraryCount separately (shown as a small chip in the "Total
  // Amount" subtitle so admins see the roster size without confusion).
  const totalMembers = membershipDues?.members.length ?? 0;
  const honoraryCount = membershipDues?.honoraryCount ?? 0;
  const paidCount = membershipDues?.paidCount ?? 0;
  const partialCount = membershipDues?.partialCount ?? 0;
  const unpaidCount = membershipDues?.unpaidCount ?? 0;

  // Read totalDue/totalCollected straight from the API response
  // (ClubAdminDashboardService.GetPaymentsAsync) instead of recomputing
  // client-side — the mobile app reads these exact same fields from the same
  // endpoint, so this guarantees web and mobile can never diverge.
  const totalDue = Number(membershipDues?.totalDue ?? 0);
  const totalCollected = Number(membershipDues?.totalCollected ?? 0);
  const pendingAmount = Math.max(0, totalDue - totalCollected);

  // Pending = members who've paid NOTHING toward their fees. Members who've
  // paid something (fully or partially) already count toward Collected below
  // — counting partials in both places would double-count them across the
  // two tiles.
  const pendingCount = unpaidCount;
  // Collected = base amount × fully-paid members, so the subtitle count must
  // match: only paidCount, not partials (partial payments contribute to
  // neither this dollar figure nor this member count).
  const collectedByCount = paidCount;
  // The hero figures come from ONE record: the newest active dues of the year over the whole roster
  // (ClubAdminDashboardService.GetPaymentsAsync). Its row in the table shows those same counts so they agree.
  const summaryRecord = currentYearDues.filter((d) => d.isActive).reduce<DuesSetup | undefined>((a, d) => (!a || d.id > a.id ? d : a), undefined);
  // Show the dues' own currency, not the instance currency.
  const duesCurrency = (summaryRecord?.currency ?? currentYearDues[0]?.currency ?? "INR").toUpperCase();
  const fmtMoney = (n: number | null | undefined) => appFormat().money(Math.round(n ?? 0), duesCurrency);
  const collectionPct = totalDue > 0 ? Math.round((totalCollected / totalDue) * 100) : 0;

  const backTo = selectedYearId
    ? `/club-admin-dashboard/membership-dues?yearId=${selectedYearId}`
    : `/club-admin-dashboard/membership-dues`;
  const plural = (n: number) => `${n} member${n === 1 ? "" : "s"}`;
  const hasFigures = totalDue > 0 || totalCollected > 0;
  const otherYears = yearOptions.filter((y) => y.label !== selectedYearLabel);

  return (
    <div className="flex flex-col gap-5">
      {duesSetups.length > 0 && !duesSetups.some((d) => canEditSetup(d.rotaryYear)) && (
        <ViewOnlyBadge editableYears={editableYears} />
      )}

      <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => setSuccessMessage(null)} />
      <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />

      {/* Lead card. The year comes from the global year picker in the shell (?yearId=), so no local year dropdown. */}
      <AgHero
        chips={<>
          <HeroChip dot="#5EEAD4">RY {selectedYearLabel ?? "–"}</HeroChip>
          <HeroChip>{currentYearDues.length} dues record{currentYearDues.length === 1 ? "" : "s"}</HeroChip>
          <HeroChip>{duesCurrency}</HeroChip>
          {honoraryCount > 0 && <HeroChip>{honoraryCount} honorary excluded</HeroChip>}
        </>}
        title="Club Dues"
        lead={<>Membership fees billed to members for RY {selectedYearLabel ?? "this year"}, what has come in and what is still owed.</>}
        action={isSuperAdmin ? (
          <Button size="small" variant="secondary" leadingIcon={RiAddLine} onClick={() => router.push("/settings/membership-dues/create")}>
            Create Dues Setup
          </Button>
        ) : undefined}
      >
        <HeroTile
          label="Total Amount"
          value={fmtMoney(totalDue)}
          sub={`from ${plural(totalMembers)}` + (honoraryCount > 0 ? ` (excludes ${honoraryCount} honorary)` : "")}
        />
        <HeroTile label="Collected" value={fmtMoney(totalCollected)} sub={`from ${plural(collectedByCount)}`} />
        <HeroTile label="Pending" value={fmtMoney(pendingAmount)} sub={`from ${plural(pendingCount)}`} />
        <HeroTile
          label="Collection Rate"
          value={`${collectionPct}%`}
          sub={
            <span className="flex flex-col gap-2">
              <span>{collectedByCount} of {totalMembers} members fully paid</span>
              <AgProgress dark value={collectionPct} label="Collection rate" />
            </span>
          }
        />
      </AgHero>

      {hasFigures ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <AgCard className="lg:col-span-5">
            <AgSectionHead title="Collected vs Pending" hint={`Amount billed for RY ${selectedYearLabel ?? ""}`} />
            <AgDonut
              metric="Billed"
              total={fmtMoney(totalDue)}
              items={[
                { id: "collected", name: "Collected", value: totalCollected, display: fmtMoney(totalCollected) },
                { id: "pending", name: "Pending", value: pendingAmount, display: fmtMoney(pendingAmount) },
              ]}
            />
          </AgCard>
          <AgCard className="lg:col-span-7">
            <AgSectionHead title="Members by payment status" hint="Honorary members are not billed" />
            <StatusSplit
              total={totalMembers}
              items={[
                { id: "paid", name: "Fully paid", value: paidCount, color: AG.blue },
                { id: "partial", name: "Part paid", value: partialCount, color: AG.gold },
                { id: "unpaid", name: "Not paid", value: unpaidCount, color: AG.lineStrong },
              ]}
            />
          </AgCard>
        </div>
      ) : !loadingExtras && currentYearDues.length === 0 && (
        <AgCard className="grid gap-5 md:grid-cols-[1fr_auto] md:items-center">
          <div className="min-w-0">
            <h2 className="m-0 text-headline-semibold text-text-primary">No Club Dues for RY {selectedYearLabel ?? "this year"} yet</h2>
            <p className="m-0 mt-1 max-w-[640px] text-body-regular text-text-secondary">
              Once a dues record is set up for this year, members get a pay page, and this page shows the amount billed,
              what has been collected, who is still pending and a downloadable report for each record.
            </p>
            {otherYears.length > 0 && (
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <span className="text-body-medium text-text-secondary">Years with dues:</span>
                {otherYears.map((y) => (
                  <Button key={y.id} size="small" variant="secondary" onClick={() => handleYearChange(y.id)}>RY {y.label}</Button>
                ))}
              </div>
            )}
          </div>
          {isSuperAdmin && (
            <Button leadingIcon={RiAddLine} onClick={() => router.push("/settings/membership-dues/create")}>Create Dues Setup</Button>
          )}
        </AgCard>
      )}

      <AgCard>
        <AgSectionHead
          title="Dues records"
          hint={`RY ${selectedYearLabel ?? ""} · pay page, report and Google Sheet for each record`}
          action={<Chip variant="subtle" color="gray">Records <span className="ms-1 tabular-nums">{currentYearDues.length}</span></Chip>}
        />
        <div className={stackOnMobile}><AgTable label="Club Dues">
          <thead>
            <tr>
              <th className={`${agTh} w-12`}>#</th>
              <th className={`${agTh} min-w-[200px]`}>Title</th>
              <th className={`${agTh} text-end!`}>Paid</th>
              <th className={`${agTh} text-end!`}>Unpaid</th>
              <th className={agTh}>Pay page</th>
              <th className={agTh}>Report</th>
              <th className={agTh}>Google Sheet</th>
              <th className={`${agTh} text-end!`}>Manage</th>
            </tr>
          </thead>
          <tbody>
            {loadingExtras && currentYearDues.length === 0 ? (
              <tr>
                <td colSpan={8} className={agTd}>
                  <div className="space-y-2" aria-busy="true" aria-label="Loading">
                    {[0, 1, 2].map((i) => <Skeleton key={i} className="h-8 rounded-lg" />)}
                  </div>
                </td>
              </tr>
            ) : currentYearDues.length === 0 ? (
              <tr>
                <td colSpan={8} className={`${agTd} py-10 text-center text-text-secondary`}>
                  No Club Dues configured for {selectedYearLabel ?? "the current year"} yet.
                </td>
              </tr>
            ) : currentYearDues.map((item, index) => {
              const editable = canEditSetup(item.rotaryYear);
              // The record the hero summarises uses the hero's counts (whole roster); other records keep their own.
              const counts = item.id === summaryRecord?.id && membershipDues
                ? { paid: paidCount, unpaid: unpaidCount, partial: partialCount }
                : { paid: item.paidCount, unpaid: item.unpaidCount, partial: 0 };
              return (
                <tr key={item.id}>
                  <td className={`${agTd} tabular-nums text-text-secondary`}>{index + 1}</td>
                  <td className={agTd}>
                    <p className="m-0 text-body-medium text-text-primary">{item.purpose ?? ""}</p>
                    <p className="m-0 text-caption-1-medium text-text-secondary">RY {item.rotaryYear ?? ""}</p>
                  </td>
                  <td className={`${agTd} text-end`}><AgPill tone="good">{counts.paid}</AgPill></td>
                  <td className={`${agTd} text-end`}>
                    <AgPill tone={counts.unpaid > 0 ? "bad" : "neutral"}>{counts.unpaid}</AgPill>
                    {counts.partial > 0 && <p className="m-0 mt-1 text-caption-1-medium text-text-secondary">+{counts.partial} part paid</p>}
                  </td>
                  <td className={agTd}>
                    <div className="flex items-center gap-1">
                      <Button variant="ghost" size="small" iconOnly leadingIcon={RiExternalLinkLine} title="View pay page" aria-label="View pay page"
                        onClick={() => window.open(withBase(duesPayPath(item)), "_blank")} />
                      <Button variant="ghost" size="small" iconOnly leadingIcon={RiFileCopyLine} title="Copy pay page URL" aria-label="Copy pay page URL"
                        onClick={() => handleCopyUrl(item)} />
                    </div>
                  </td>
                  <td className={agTd}>
                    <div className="flex items-center gap-1">
                      <Button variant="ghost" size="small" className={rowIconBtn} title="Download CSV report" aria-label="Download CSV report"
                        disabled={reportDownloadingId === item.id} onClick={() => handleDownloadReport(item)}>
                        {reportDownloadingId === item.id ? <Spinner size="sm" aria-hidden /> : <RiFileExcel2Line className="size-[18px]" aria-hidden />}
                      </Button>
                      <Button variant="ghost" size="small" iconOnly leadingIcon={RiLinksLine} title="Copy report link" aria-label="Copy report link"
                        onClick={() => {
                          const url = `${window.location.origin}${BASE_PATH}/report/dues/${item.id}`;
                          navigator.clipboard.writeText(url);
                          setSuccessMessage("Report link copied.");
                        }} />
                    </div>
                  </td>
                  <td className={agTd}>
                    {item.googleSheetId ? (
                      <div className="flex items-center gap-1">
                        <Button variant="ghost" size="small" iconOnly leadingIcon={RiExternalLinkLine} title="Open Google Sheet" aria-label="Open Google Sheet"
                          onClick={() => window.open(`https://docs.google.com/spreadsheets/d/${item.googleSheetId}`, "_blank")} />
                        <Button variant="ghost" size="small" iconOnly leadingIcon={RiFileCopyLine} title="Copy Google Sheet URL" aria-label="Copy Google Sheet URL"
                          onClick={() => {
                            navigator.clipboard.writeText(`https://docs.google.com/spreadsheets/d/${item.googleSheetId}`);
                            setSuccessMessage("Google Sheet URL copied.");
                          }} />
                      </div>
                    ) : (
                      <span className="text-text-tertiary">Not linked</span>
                    )}
                  </td>
                  <td className={`${agTd} text-end`}>
                    {!editable ? (
                      // Not this member's year. Every figure is already on the row, so there is nothing further to open.
                      <span className="text-text-tertiary">View only</span>
                    ) : (
                      <div className="flex items-center justify-end gap-1">
                        <Button variant="secondary" size="small" title="Open members list" aria-label="Open members list"
                          leadingIcon={membersNavigatingId === item.id ? undefined : RiGroupLine}
                          disabled={membersNavigatingId === item.id}
                          onClick={() => {
                            if (membersNavigatingId !== null) return;
                            setMembersNavigatingId(item.id);
                            // Preserve ?yearId= in returnTo so the dashboard cache sees the same yearId on return.
                            router.push(`/clubs/${clubId}/membership-dues/v2/${item.id}/members?returnTo=${encodeURIComponent(backTo)}`);
                          }}>
                          {membersNavigatingId === item.id ? <Spinner size="sm" aria-hidden /> : "Members"}
                        </Button>
                        <Button variant="ghost" size="small" className={rowIconBtn} title="Edit dues setup" aria-label="Edit dues setup"
                          disabled={editNavigatingId === item.id}
                          onClick={() => {
                            if (editNavigatingId !== null) return;
                            setEditNavigatingId(item.id);
                            router.push(`/clubs/${clubId}/membership-dues/v2/edit/${item.id}?returnTo=${encodeURIComponent(backTo)}`);
                          }}>
                          {editNavigatingId === item.id ? <Spinner size="sm" aria-hidden /> : <RiPencilLine className="size-[18px]" aria-hidden />}
                        </Button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </AgTable></div>
      </AgCard>
    </div>
  );
}

/** Members split by payment status on one bar, coloured by meaning (paid blue, part paid marigold, not paid grey). */
function StatusSplit({ total, items }: { total: number; items: { id: string; name: string; value: number; color: string }[] }) {
  const sum = items.reduce((a, i) => a + i.value, 0);
  const pct = (v: number) => (sum > 0 ? Math.round((v / sum) * 100) : 0);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-baseline gap-2">
        <span className="text-display-4-medium tabular-nums text-text-primary">{total}</span>
        <span className="text-body-medium text-text-secondary">members billed</span>
      </div>
      <div role="img" aria-label={items.map((i) => `${i.name} ${i.value} (${pct(i.value)}%)`).join(", ")}
        className="flex h-4 w-full gap-0.5 overflow-hidden rounded-full bg-background-tertiary-default">
        {items.map((i) => i.value > 0 && <span key={i.id} className="h-full" style={{ width: `${pct(i.value)}%`, background: i.color }} />)}
      </div>
      <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-3">
        {items.map((i) => (
          <li key={i.id} className="rounded-2lg bg-background-secondary-default p-4">
            <span className="flex items-center gap-2 text-body-medium text-text-secondary">
              <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ background: i.color }} />{i.name}
            </span>
            <span className="mt-1 flex items-baseline gap-2">
              <span className="text-title-1-medium tabular-nums text-text-primary">{i.value}</span>
              <span className="text-body-2-medium tabular-nums text-text-secondary">{pct(i.value)}%</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
