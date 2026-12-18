"use client";

/**
 * Club Admin Dashboard › Payment Links tab
 * --------------------------------------------------------------------------
 * Mirror of the membership-dues dashboard look & feel, but scoped to
 * Event Payment Links only (moved out of the membership-dues page so each
 * area has its own home).
 *
 * - KPI tiles: Total Links / Active Links / Paid / Unpaid (aggregated counts)
 * - Table styled to match the v2 event-payment-links listing
 * - NO Add button (Club Admin restriction — edit-only)
 * - NO Delete button
 * - Manage in full editor → /clubs/[id]/event-payment-links/v2/edit?editId=…
 * - View Members         → /clubs/[id]/event-payment-links/v2/[linkId]/members
 *
 * Data: existing getEventPaymentLinks API ({ clubId }). No new backend surface.
 * The clubId is resolved via ClubAdminDashboardCache (same source as MD page).
 */

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "@/lib/curtainRouter";
import { RiExternalLinkLine, RiFileChartLine, RiFileCopyLine, RiGroupLine, RiPencilLine } from "@remixicon/react";
import { useClubAdminCache } from "@/contexts/ClubAdminDashboardCacheContext";
import { getEventPaymentLinks } from "@/services/api";
import { Button } from "@/components/base/buttons/button";
import { SearchField } from "@/components/base/search-field/search-field";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { AgCard, AgPill, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { AgDonut } from "@/components/ag/AgCharts";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { fmtInt } from "@/components/dashboard/formatters";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import { useAuth } from "@/contexts/AuthContext";
import { clubYearRights, canEditYearless, heldYearLabels } from "@/lib/adminYears";
import { useRotaryYears } from "@/hooks/useRotaryYears";
import ViewOnlyBadge from "@/components/ViewOnlyBadge";

import { appLocale } from "@/lib/appFormat";
import { ListPageSkeleton } from "@/components/row/AppKit";
import { withBase, BASE_PATH } from "@/lib/basePath";
interface EventPaymentLinkRow {
  id: number;
  formType: number;
  title?: string;
  registrationCount: number;
  paidCount: number;
  unpaidCount: number;
  isActive: boolean;
  createdDate: string;
  googleSheetId?: string;
}

export default function ClubAdminPaymentLinksPage() {
  const router = useRouter();
  const { membershipDues, status, refresh } = useClubAdminCache();
  const clubId = membershipDues?.club.clubId ?? null;

  // A payment link carries NO Rotary year — it is live and taking money now — so
  // editing one needs CURRENT-year rights, the same rule the server applies.
  const { user, isSuperAdmin, isAdmin } = useAuth();
  const { years, currentYearId } = useRotaryYears();
  const linkRights = useMemo(() => clubYearRights(user?.scopedRoles, clubId ?? 0), [user?.scopedRoles, clubId]);
  const canManage = (isSuperAdmin || isAdmin) && canEditYearless(linkRights, currentYearId, isSuperAdmin);
  const editableYears = heldYearLabels(linkRights, years.map((y) => ({ id: y.id, label: y.yearLabel })));

  const [items, setItems] = useState<EventPaymentLinkRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const returnTo = encodeURIComponent("/club-admin-dashboard/payment-links");

  useEffect(() => {
    if (!clubId) return;
    let cancelled = false;
    setLoading(true);
    getEventPaymentLinks({ clubId })
      .then((res) => {
        if (cancelled) return;
        setItems(Array.isArray(res) ? (res as EventPaymentLinkRow[]) : []);
      })
      .catch(() => {
        if (cancelled) return;
        setErrorMessage("Failed to load payment links.");
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [clubId]);

  const filtered = useMemo<EventPaymentLinkRow[]>(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter((i) => (i.title || "").toLowerCase().includes(q));
  }, [items, search]);

  // KPI aggregates
  const totalLinks   = items.length;
  const activeLinks  = items.filter((i) => i.isActive).length;
  const totalPaid    = items.reduce((sum, i) => sum + (i.paidCount || 0), 0);
  const totalUnpaid  = items.reduce((sum, i) => sum + (i.unpaidCount || 0), 0);

  const copyToClipboard = (text: string, label: string) => {
    try {
      navigator.clipboard.writeText(text);
      setSuccessMessage(`${label} copied to clipboard.`);
    } catch {
      setErrorMessage("Failed to copy.");
    }
  };

  // ── Loading / fallback states ─────────────────────────────────────────
  if (status === "loading" && !membershipDues) {
    return (
      <div className="flex items-center justify-center py-20">
        <ListPageSkeleton />
      </div>
    );
  }
  if (!clubId) {
    return (
      <div className="rounded-2lg bg-status-rose-background p-4 text-body-regular text-status-rose-text">
        Failed to resolve club context.
      </div>
    );
  }

  const ranked = [...items].sort((x, y) => (y.paidCount + y.unpaidCount) - (x.paidCount + x.unpaidCount)).slice(0, 6);
  const topCount = Math.max(1, ...ranked.map((i) => i.paidCount + i.unpaidCount));

  return (
    <div className="flex flex-col gap-5">
      <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => setSuccessMessage(null)} />
      <ErrorAlert  open={!!errorMessage}   title="Error"   description={errorMessage   || ""} onOk={() => setErrorMessage(null)} />

      <AgHero
        chips={<>
          {membershipDues?.club.yearLabel && <HeroChip dot="#5EEAD4">RY {membershipDues.club.yearLabel}</HeroChip>}
          <HeroChip>{fmtInt(activeLinks)} active of {fmtInt(totalLinks)}</HeroChip>
        </>}
        title="Payment Links"
        lead="Online event registrations, payment links and tracking."
        action={
          <Button variant="secondary" size="small" trailingIcon={RiExternalLinkLine}
            onClick={() => router.push(`/clubs/${clubId}/event-payment-links/v2?returnTo=${returnTo}`)}>
            Manage in full editor
          </Button>
        }
      >
        <HeroTile label="Total Links" value={loading ? "–" : fmtInt(totalLinks)} sub="All payment links configured" />
        <HeroTile label="Active Links" value={loading ? "–" : fmtInt(activeLinks)} sub="Currently enabled" />
        <HeroTile label="Paid" value={loading ? "–" : fmtInt(totalPaid)} sub="Across all links" />
        <HeroTile label="Unpaid" value={loading ? "–" : fmtInt(totalUnpaid)} sub="Pending registrations" />
      </AgHero>

      {!loading && items.length === 0 ? (
        <AgCard className="grid gap-5 md:grid-cols-[1fr_auto] md:items-center">
          <div className="min-w-0">
            <h2 className="m-0 text-headline-semibold text-text-primary">No payment links configured yet</h2>
            <p className="m-0 mt-1 max-w-[640px] text-body-regular text-text-secondary">
              Payment links take event registrations and fees online. Once a link exists, this page shows paid and unpaid
              registrations, the busiest links, and each link&apos;s report, Google Sheet and member list.
            </p>
          </div>
          <Button onClick={() => router.push(`/clubs/${clubId}/event-payment-links/v2?returnTo=${returnTo}`)} trailingIcon={RiExternalLinkLine}>
            Open the full editor
          </Button>
        </AgCard>
      ) : !loading && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <AgCard className="lg:col-span-5">
            <AgSectionHead title="Registrations" hint="Paid vs unpaid, all links" />
            <AgDonut
              metric="Registrations"
              total={fmtInt(totalPaid + totalUnpaid)}
              items={[
                { id: "paid", name: "Paid", value: totalPaid, display: fmtInt(totalPaid) },
                { id: "unpaid", name: "Unpaid", value: totalUnpaid, display: fmtInt(totalUnpaid) },
              ]}
            />
          </AgCard>
          <AgCard className="lg:col-span-7">
            <AgSectionHead title="Busiest links" hint="Registrations per link, highest first" />
            <ul className="m-0 flex list-none flex-col gap-3.5 p-0">
              {ranked.map((i) => {
                const n = i.paidCount + i.unpaidCount;
                return (
                  <li key={i.id} className="flex flex-col gap-1.5">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="truncate text-body-medium text-text-primary" title={i.title}>{i.title || "Untitled"}</span>
                      <span className="shrink-0 text-body-semibold tabular-nums text-text-primary">
                        {fmtInt(i.paidCount)}<span className="text-body-medium text-text-secondary"> paid of {fmtInt(n)}</span>
                      </span>
                    </div>
                    <div className="flex h-2 w-full overflow-hidden rounded-full bg-background-tertiary-default" aria-hidden>
                      <span className="h-full bg-accent-500" style={{ width: `${(i.paidCount / topCount) * 100}%` }} />
                      <span className="h-full bg-marigold" style={{ width: `${(i.unpaidCount / topCount) * 100}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          </AgCard>
        </div>
      )}

      {(loading || items.length > 0) && <AgCard>
        <AgSectionHead
          title="Online Event & Payment Links"
          hint={loading ? "Loading…" : `Showing ${filtered.length} of ${items.length} link${items.length === 1 ? "" : "s"}`}
          action={<SearchField aria-label="Search title" placeholder="Search title…" value={search} onChange={setSearch} className="w-full sm:w-64" />}
        />

        {loading ? (
          <div className="space-y-2" aria-busy="true" aria-label="Loading payment links…">
            {[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-10 rounded-lg" />)}
          </div>
        ) : (
          <AgTable label="Online Event & Payment Links">
            <thead>
              <tr>
                <th className={`${agTh} min-w-[220px]`}>Title</th>
                <th className={`${agTh} text-end!`}>Paid</th>
                <th className={`${agTh} text-end!`}>Unpaid</th>
                <th className={agTh}>Status</th>
                <th className={agTh}>Created</th>
                <th className={agTh}>Report</th>
                <th className={agTh}>Google Sheet</th>
                <th className={`${agTh} text-end!`}>Manage</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className={`${agTd} py-10 text-center text-text-secondary`}>
                    {search ? "No links match your search." : "No payment links configured yet."}
                  </td>
                </tr>
              ) : filtered.map((item) => {
                const reportUrl = typeof window !== "undefined"
                  ? `${window.location.origin}${BASE_PATH}/report/${item.id}`
                  : `/report/${item.id}`;
                const sheetUrl = item.googleSheetId
                  ? `https://docs.google.com/spreadsheets/d/${item.googleSheetId}`
                  : null;
                return (
                  <tr key={item.id}>
                    <td className={agTd}>
                      <p className="m-0 max-w-[320px] truncate text-body-medium text-text-primary" title={item.title}>{item.title || "Untitled"}</p>
                      <p className="m-0 text-caption-1-medium text-text-secondary">{item.formType === 1 ? "Standard" : "Dynamic"} form</p>
                    </td>
                    <td className={`${agTd} text-end tabular-nums`}>{fmtInt(item.paidCount)}</td>
                    <td className={`${agTd} text-end tabular-nums`}>{fmtInt(item.unpaidCount)}</td>
                    <td className={agTd}>
                      <AgPill tone={item.isActive ? "good" : "neutral"}>{item.isActive ? "Active" : "Inactive"}</AgPill>
                    </td>
                    <td className={`${agTd} whitespace-nowrap text-text-secondary`}>
                      {new Date(item.createdDate).toLocaleDateString(appLocale(), { day: "2-digit", month: "short", year: "numeric" })}
                    </td>
                    <td className={agTd}>
                      <div className="flex items-center gap-1">
                        <Button variant="ghost" size="small" iconOnly leadingIcon={RiFileChartLine} title="Open report" aria-label="Open report"
                          onClick={() => window.open(withBase(`/report/${item.id}`), "_blank")} />
                        <Button variant="ghost" size="small" iconOnly leadingIcon={RiFileCopyLine} title="Copy report link" aria-label="Copy report link"
                          onClick={() => copyToClipboard(reportUrl, "Report link")} />
                      </div>
                    </td>
                    <td className={agTd}>
                      {sheetUrl ? (
                        <div className="flex items-center gap-1">
                          <Button variant="ghost" size="small" iconOnly leadingIcon={RiExternalLinkLine} title="Open Google Sheet" aria-label="Open Google Sheet"
                            onClick={() => window.open(sheetUrl, "_blank")} />
                          <Button variant="ghost" size="small" iconOnly leadingIcon={RiFileCopyLine} title="Copy Google Sheet URL" aria-label="Copy Google Sheet URL"
                            onClick={() => copyToClipboard(sheetUrl, "Google Sheet URL")} />
                        </div>
                      ) : (
                        <span className="text-text-tertiary">Not linked</span>
                      )}
                    </td>
                    <td className={`${agTd} text-end`}>
                      <div className="flex items-center justify-end gap-1">
                        <Button variant="secondary" size="small" leadingIcon={RiGroupLine} aria-label="View members"
                          onClick={() => router.push(`/clubs/${clubId}/event-payment-links/v2/${item.id}/members?returnTo=${returnTo}`)}>
                          Members
                        </Button>
                        {canManage && (
                          <Button variant="ghost" size="small" iconOnly leadingIcon={RiPencilLine} aria-label="Edit payment link" title="Manage in full editor"
                            onClick={() => router.push(`/clubs/${clubId}/event-payment-links/v2/edit?editId=${item.id}&returnTo=${returnTo}`)} />
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </AgTable>
        )}
      </AgCard>}

      {status === "partial" && (
        <AgCard className="flex flex-wrap items-center justify-between gap-3" ariaLabel="Partial data">
          <span className="flex items-center gap-2"><AgPill tone="warn">Partial</AgPill><span className="text-body-medium text-text-primary">Some dashboard data failed to load.</span></span>
          <Button variant="secondary" size="small" onClick={() => refresh()}>Retry</Button>
        </AgCard>
      )}
    </div>
  );
}
