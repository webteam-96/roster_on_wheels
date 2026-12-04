"use client";

/**
 * communication/sections.tsx
 * --------------------------------------------------------------------------
 * Enhanced Communication-tab sections. Each of the four sections
 * (Upcoming Events, Announcements, Shared Documents, Newsletters) is a
 * self-contained component that:
 *   - fetches its own paged list from the v1 API (status filter + search),
 *   - defaults the status filter to "Published",
 *   - opens a modal on row click showing every field on the record,
 *   - links "+ Add" and "Edit" to the corresponding v2 page with
 *     ?returnTo=/club-admin-dashboard/communication so the form returns here,
 *   - offers Delete for Admin / SuperAdmin.
 *
 * The outer card shell is intentionally preserved from the previous
 * hand-crafted design — user was explicit: "carts are proper, dont change
 * the design". Everything new is inside the shell.
 */

import { useCallback, useEffect, useState, useMemo } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useClubAdminCache } from "@/contexts/ClubAdminDashboardCacheContext";
import { ExternalLink, AlertTriangle } from "@/components/icons";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { AgCard } from "@/components/ag/AgUi";
import { Chip, type ChipColor } from "@/components/base/badges/chip";
import { ButtonLink } from "@/components/base/buttons/button";
import { SearchField } from "@/components/base/search-field/search-field";
import { Select, SelectItem } from "@/components/base/select/select";
import { Spinner } from "@/components/base/spinner/spinner";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { RiAddLine } from "@remixicon/react";
import { RowMenu, ItemRow, EmptyList } from "./commsUi";
import AlertModal from "@/components/AlertModal";
import { useAuth } from "@/contexts/AuthContext";
import { clubYearRights, canEditYear, canEditYearless, isCurrentYearSelected, yearIdForDate, heldYearLabels } from "@/lib/adminYears";
import { useRotaryYears } from "@/hooks/useRotaryYears";
import ViewOnlyBadge from "@/components/ViewOnlyBadge";
import {
  getUpcomingEvents, getUpcomingEvent, deleteUpcomingEvent,
  getAnnouncements, deleteAnnouncement,
  getDocuments, deleteDocument,
  getNewsletters, deleteNewsletter,
  getPhotoUrl,
} from "@/services/api";
import type { UpcomingEventListItem, UpcomingEventDetail } from "@/types/upcomingEvent";
import SendStatusBadges from "@/components/SendStatusBadges";
import type { AnnouncementListItem } from "@/types/announcement";
import type { DocumentListItem } from "@/types/document";
import type { NewsletterListItem } from "@/types/newsletter";

import { appLocale } from "@/lib/appFormat";
// Return to the SAME communication tab the user launched the add/edit from
// (e.g. edit an announcement → come back to the Announcements tab, not the default).
const returnQs = (tab: string) => `?returnTo=${encodeURIComponent(`/club-admin-dashboard/communication?tab=${tab}&status=all`)}`;

const STATUS_OPTIONS = [
  { value: "all", label: "All" },
  { value: "Published", label: "Published" },
  { value: "Unpublished", label: "Unpublished" },
  { value: "Expired", label: "Expired" },
];

const PAGE_SIZE_PREVIEW = 8;
// Last loaded page per section + filter, so a tab revisit shows its list at once and refreshes quietly.
const listCache = new Map<string, { items: unknown[]; total: number }>();
// SQL fetch size — trimmed from 50 so the initial-load payload matches what
// the card actually needs to render. The full-page V2 listing is a click away
// for anyone who wants more than the preview count.
const PAGE_SIZE_FETCH = 15;

// ── helpers ──────────────────────────────────────────────────────────────

function fmtDateTime(s: string | null | undefined): string {
  if (!s) return "–";
  const d = new Date(s);
  if (isNaN(d.getTime())) return s;
  return d.toLocaleString(appLocale(), {
    day: "2-digit", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  });
}

function fmtDate(s: string | null | undefined): string {
  if (!s) return "–";
  const d = new Date(s);
  if (isNaN(d.getTime())) return s;
  return d.toLocaleDateString(appLocale(), { day: "2-digit", month: "short", year: "numeric" });
}

function statusChipColor(status: string): ChipColor {
  switch ((status || "").toLowerCase()) {
    case "published":   return "lime";
    case "unpublished": return "orange";
    case "expired":     return "rose";
    default:            return "neutral";
  }
}

function StatusChip({ status }: { status: string }) {
  return <Chip variant="bold" color={statusChipColor(status)}>{status || "–"}</Chip>;
}

// ── Shared section shell ─────────────────────────────────────────────────

interface SectionShellProps {
  title: string;
  /** One plain line under the title. */
  hint?: string;
  count: number;
  status: string;
  onStatusChange: (s: string) => void;
  search: string;
  onSearchChange: (s: string) => void;
  addHref: string;
  /** False hides Add and shows why — the year on screen is not this member's. */
  canAdd?: boolean;
  /** Years this member CAN edit, for the "view only" note. */
  editableYears?: string[];
  /**
   * Set on sections whose data is NOT filed by Rotary year (upcoming events,
   * announcements, documents). Only a CURRENT-year admin can ever change those,
   * so naming the member's own years would be untrue — pass the current year's
   * label instead and the badge says so.
   */
  currentYearOnly?: string;
  loading: boolean;
  children: React.ReactNode;
}

function SectionShell({
  title, hint, count,
  status, onStatusChange, search, onSearchChange,
  addHref, canAdd = true, editableYears = [], currentYearOnly, loading, children,
}: SectionShellProps) {
  return (
    <AgCard padded={false} className="flex flex-col overflow-hidden">
      <div className="flex flex-col gap-4 border-b border-separator-border px-6 pb-4 pt-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="m-0 truncate text-headline-semibold text-text-primary">{title}</h2>
              <Chip variant="bold" color="neutral" className="tabular-nums">{count}</Chip>
              {loading && <Spinner size="xs" />}
            </div>
            {hint && <p className="m-0 mt-1 text-body-regular text-text-secondary">{hint}</p>}
          </div>
          {canAdd && <ButtonLink href={addHref} size="small" leadingIcon={RiAddLine}>Add</ButtonLink>}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <SearchField
            aria-label={`Search ${title}`}
            size="small"
            placeholder={`Search ${title.toLowerCase()}`}
            value={search}
            onChange={onSearchChange}
            className="min-w-0 basis-full sm:max-w-xs sm:flex-1 sm:basis-auto"
          />
          <Select
            aria-label="Filter by status"
            size="sm"
            className="w-40"
            selectedKey={status}
            onSelectionChange={(k) => { if (k != null) onStatusChange(String(k)); }}
          >
            {STATUS_OPTIONS.map((o) => <SelectItem key={o.value} id={o.value}>{o.label}</SelectItem>)}
          </Select>
        </div>
      </div>
      {!canAdd && (currentYearOnly !== undefined
        ? <ViewOnlyBadge currentYearOnly={currentYearOnly} className="mx-6 mt-4" />
        : <ViewOnlyBadge editableYears={editableYears} className="mx-6 mt-4" />)}
      {children}
    </AgCard>
  );
}

// ── Row actions (View / Edit / Delete) ───────────────────────────────────

interface RowActionsProps {
  onView: () => void;
  editHref: string;
  onDelete: () => void;
  /** Editing is per Rotary year; View never is. */
  canEdit: boolean;
  canDelete: boolean;
}

function RowActions({ onView, editHref, onDelete, canEdit, canDelete }: RowActionsProps) {
  return (
    <RowMenu items={[
      { label: "View", onSelect: onView },
      canEdit && { label: "Edit", href: editHref },
      canDelete && { label: "Delete", onSelect: onDelete, danger: true },
    ]} />
  );
}

// ── Detail modal ─────────────────────────────────────────────────────────

interface DetailField {
  label: string;
  value: React.ReactNode;
  full?: boolean; // if true, spans full width
}

function DetailModal({
  open, onClose, title, imagePath, status, fields,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  imagePath?: string | null;
  status?: string;
  fields: DetailField[];
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          {/* pr-8 reserves space for the shadcn Dialog's absolute-positioned
              close X (right-4 top-4) so long titles + the status chip can't
              overlap it. */}
          <DialogTitle className="flex items-start gap-3 flex-wrap pr-8">
            <span className="min-w-0 flex-1 wrap-break-word">{title || "–"}</span>
            {status && (
              <span className="shrink-0">
                <StatusChip status={status} />
              </span>
            )}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          {imagePath && (
            <div className="w-full aspect-4/3 rounded-2lg overflow-hidden border border-separator-border bg-background-secondary-default">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={getPhotoUrl(imagePath) || ""}
                alt={title}
                className="h-full w-full object-contain"
              />
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3">
            {fields.map((f, i) => (
              <div
                key={i}
                className={`min-w-0 ${f.full ? "sm:col-span-2" : ""}`}
              >
                <p className="m-0 text-caption-1-medium text-text-secondary">{f.label}</p>
                <div className="mt-0.5 text-body-medium text-text-primary wrap-break-word">{f.value ?? "–"}</div>
              </div>
            ))}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ── Debounce hook ────────────────────────────────────────────────────────

/** A list request that failed is not an empty list: say so and offer a retry. */
function LoadErrorList({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-1 flex-col items-center justify-center gap-3 px-5 py-10 text-center">
      <p className="m-0 text-body-medium text-text-primary">This list could not be loaded.</p>
      <button type="button" onClick={onRetry} className="rounded-md border border-separator-border px-3 py-1.5 text-body-medium text-text-primary hover:bg-background-tertiary-default">Try again</button>
    </div>
  );
}

/** "all" when the page was reached back from an add/edit form (returnQs), else "Published". */
const initialStatus = (): string =>
  typeof window !== "undefined" && new URLSearchParams(window.location.search).get("status") === "all" ? "all" : "Published";

function useDebounced<T>(value: T, ms = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

// ═══════════════════════════════════════════════════════════════════════════
// 1. Upcoming Events
// ═══════════════════════════════════════════════════════════════════════════

export function UpcomingEventsSection({ clubId }: { clubId: number }) {
  const { isSuperAdmin, isAdmin, user } = useAuth();
  // Upcoming events carry NO Rotary year — they are the club's current state. Changing them
  // follows the same rule the server applies to year-less data: CURRENT-year rights.
  const { years, currentYearId } = useRotaryYears();
  const yearRights = useMemo(() => clubYearRights(user?.scopedRoles, clubId), [user?.scopedRoles, clubId]);
  const isClubAdmin = isSuperAdmin || isAdmin;
  // ⚠️ AND the picker: this data has no Rotary year, so the year-less rule alone
  // kept Add and Edit on screen while a past year was selected, which reads as
  // the year rule having failed. The list is not year-filtered either — nothing
  // else on the screen changes, only the buttons.
  // ⚠️ Both hooks called unconditionally. Folding them into the || below would
  // skip useClubAdminCache whenever the URL carries a year, and React counts
  // hooks per render — that is a "rendered more hooks than last time" crash.
  const yearParams = useSearchParams();
  const yearCache = useClubAdminCache();
  const selectedYearId = Number(yearParams?.get("yearId") ?? "") || yearCache.yearId || 0;
  const canManage = isClubAdmin
    && canEditYearless(yearRights, currentYearId, isSuperAdmin)
    && isCurrentYearSelected(selectedYearId, currentYearId, yearRights);
  // Names the CURRENT year in the badge — the member's own years are not the
  // point here, since only a current-year admin can ever change this data.
  const currentYearLabel = years.find((y) => y.isCurrent)?.yearLabel ?? "";
  const canDelete = canManage;
  const editableYears = heldYearLabels(yearRights, years.map((y) => ({ id: y.id, label: y.yearLabel })));

  const [status, setStatus] = useState<string>(() => initialStatus());
  const [search, setSearch] = useState("");
  const debSearch = useDebounced(search);

  const cached = listCache.get(`ev:${clubId}:${status}:${debSearch}`);
  const [items, setItems] = useState<UpcomingEventListItem[]>(() => (cached?.items as UpcomingEventListItem[] | undefined) ?? []);
  const [total, setTotal] = useState(() => cached?.total ?? 0);
  const [loading, setLoading] = useState(() => !cached);

  const [viewItem, setViewItem] = useState<UpcomingEventListItem | null>(null);
  const [viewDetail, setViewDetail] = useState<UpcomingEventDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<UpcomingEventListItem | null>(null);
  const [banner, setBanner] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const [loadError, setLoadError] = useState(false);
  const fetchList = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const res = await getUpcomingEvents(clubId, 1, PAGE_SIZE_FETCH, status === "all" ? undefined : status, debSearch || undefined);
      setItems(res.items || []);
      setTotal(res.totalCount ?? (res.items?.length ?? 0));
      listCache.set(`ev:${clubId}:${status}:${debSearch}`, { items: res.items || [], total: res.totalCount ?? (res.items?.length ?? 0) });
    } catch {
      setItems([]);
      setTotal(0);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [clubId, status, debSearch]);

  useEffect(() => { fetchList(); }, [fetchList]);

  const openView = useCallback(async (row: UpcomingEventListItem) => {
    setViewItem(row);
    setViewDetail(null);
    setDetailLoading(true);
    try {
      const d = await getUpcomingEvent(clubId, row.id);
      setViewDetail(d);
    } catch {
      setViewDetail(null);
    } finally {
      setDetailLoading(false);
    }
  }, [clubId]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteUpcomingEvent(clubId, deleteTarget.id);
      setDeleteTarget(null);
      fetchList();
    } catch {
      setBanner({ tone: "error", text: "Failed to delete event." });
      setDeleteTarget(null);
    }
  };

  return (
    <>
      <SectionShell
        title="Upcoming Events"
        hint="Dated events members see in the app calendar."
        count={total}
        status={status}
        onStatusChange={setStatus}
        search={search}
        onSearchChange={setSearch}
        addHref={`/clubs/${clubId}/upcoming-events/v2/add${returnQs("events")}`}
        canAdd={canManage}
        editableYears={editableYears}
        currentYearOnly={currentYearLabel}
        loading={loading}
      >
        {banner && (
          <div role="alert" className={`mx-6 mt-4 rounded-lg px-2.5 py-1.5 text-body-medium ${
            banner.tone === "success"
              ? "bg-status-lime-background text-status-lime-text"
              : "bg-status-rose-background text-status-rose-text"
          }`}>
            {banner.text}
          </div>
        )}
        {loadError && !loading ? (
          <LoadErrorList onRetry={fetchList} />
        ) : items.length === 0 && loading ? (
          <div className="flex flex-col gap-3 px-6 py-4" aria-busy="true" aria-label="Loading">
            {[0, 1, 2].map((n) => <Skeleton key={n} className="h-14 rounded-lg" />)}
          </div>
        ) : items.length === 0 ? (
          <EmptyList
            title={status === "Published" && !search ? "No upcoming events yet" : "Nothing matches this filter"}
            body={status === "Published" && !search ? "Events you add here appear in the member app calendar and can notify members when published." : "Try another status or clear the search."}
            addHref={canManage && status === "Published" && !search ? `/clubs/${clubId}/upcoming-events/v2/add${returnQs("events")}` : undefined}
            addLabel="Add Event"
          />
        ) : (
          <ul className="m-0 flex-1 list-none divide-y divide-separator-border p-0">
            {items.slice(0, PAGE_SIZE_PREVIEW).map((e) => (
              <ItemRow
                key={e.id}
                date={e.eventDate}
                title={e.title}
                onOpen={() => openView(e)}
                meta={<><StatusChip status={e.status} />{e.eventVenue && <span className="truncate">{e.eventVenue}</span>}<SendStatusBadges item={e} /></>}
                actions={<RowActions
                  onView={() => openView(e)}
                  editHref={`/clubs/${clubId}/upcoming-events/v2/${e.id}/edit${returnQs("events")}`}
                  onDelete={() => setDeleteTarget(e)}
                  canEdit={canManage}
                  canDelete={canDelete}
                />}
              />
            ))}
            {total > PAGE_SIZE_PREVIEW && (
              <li className="px-6 py-3">
                <Link
                  href={`/clubs/${clubId}/upcoming-events/v2${returnQs("events")}`}
                  className="text-body-medium text-accent-500 hover:underline"
                >
                  View all {total} events
                </Link>
              </li>
            )}
          </ul>
        )}
      </SectionShell>

      <DetailModal
        open={!!viewItem}
        onClose={() => { setViewItem(null); setViewDetail(null); }}
        title={viewItem?.title || ""}
        imagePath={viewItem?.imagePath}
        status={viewItem?.status}
        fields={detailLoading || !viewDetail ? [
          { label: "Description", value: viewItem?.description ?? "–", full: true },
          { label: "Event Date", value: fmtDateTime(viewItem?.eventDate) },
          { label: "Publish Date", value: fmtDateTime(viewItem?.publishDate) },
          { label: "Expiry Date", value: fmtDateTime(viewItem?.expiryDate) },
          { label: "Venue", value: viewItem?.eventVenue || "–" },
          { label: "Registration Link", value: viewItem?.registrationLink
              ? <a href={viewItem.registrationLink} target="_blank" rel="noreferrer" className="text-accent-500 underline inline-flex items-center gap-1">Open <ExternalLink size={11}/></a>
              : "–" },
          { label: "Repeat Notification", value: viewItem?.isRepeatNotification ? "Yes" : "No" },
          ...(detailLoading ? [{ label: "Loading full details…", value: <Spinner size="sm" />, full: true }] : []),
        ] : [
          { label: "Description", value: viewDetail.description ?? "–", full: true },
          { label: "Event Date", value: fmtDateTime(viewDetail.eventDate) },
          { label: "Publish Date", value: fmtDateTime(viewDetail.publishDate) },
          { label: "Expiry Date", value: fmtDateTime(viewDetail.expiryDate) },
          { label: "Venue", value: viewDetail.eventVenue || "–" },
          { label: "Registration Link", value: viewDetail.registrationLink
              ? <a href={viewDetail.registrationLink} target="_blank" rel="noreferrer" className="text-accent-500 underline inline-flex items-center gap-1">Open <ExternalLink size={11}/></a>
              : "–" },
          { label: "Repeat Notification", value: viewDetail.isRepeatNotification ? "Yes" : "No" },
          { label: "Reminders", full: true, value: viewDetail.reminders.length === 0
              ? "None"
              : <ul className="m-0 mt-0.5 list-none space-y-1 p-0">{viewDetail.reminders.map((r) => <li key={r.id} className="text-caption-1-medium">• {fmtDateTime(r.reminderDateTime)}</li>)}</ul>
          },
        ]}
      />

      <AlertModal
        open={!!deleteTarget}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        icon={AlertTriangle}
        iconClassName="text-destructive"
        title="Delete Event"
        description={<>Delete <span className="font-semibold text-foreground">{deleteTarget?.title}</span>? This cannot be undone.</>}
        confirmLabel="Delete"
        confirmClassName="bg-destructive text-destructive-foreground hover:bg-destructive/90"
        onConfirm={handleDelete}
        cancelLabel="Cancel"
        onCancel={() => setDeleteTarget(null)}
      />
    </>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// 2. Announcements
// ═══════════════════════════════════════════════════════════════════════════

export function AnnouncementsSection({ clubId }: { clubId: number }) {
  const { isSuperAdmin, isAdmin, user } = useAuth();
  // Announcements carry NO Rotary year — they are the club's current state. Changing them
  // follows the same rule the server applies to year-less data: CURRENT-year rights.
  const { years, currentYearId } = useRotaryYears();
  const yearRights = useMemo(() => clubYearRights(user?.scopedRoles, clubId), [user?.scopedRoles, clubId]);
  const isClubAdmin = isSuperAdmin || isAdmin;
  // ⚠️ AND the picker: this data has no Rotary year, so the year-less rule alone
  // kept Add and Edit on screen while a past year was selected, which reads as
  // the year rule having failed. The list is not year-filtered either — nothing
  // else on the screen changes, only the buttons.
  // ⚠️ Both hooks called unconditionally. Folding them into the || below would
  // skip useClubAdminCache whenever the URL carries a year, and React counts
  // hooks per render — that is a "rendered more hooks than last time" crash.
  const yearParams = useSearchParams();
  const yearCache = useClubAdminCache();
  const selectedYearId = Number(yearParams?.get("yearId") ?? "") || yearCache.yearId || 0;
  const canManage = isClubAdmin
    && canEditYearless(yearRights, currentYearId, isSuperAdmin)
    && isCurrentYearSelected(selectedYearId, currentYearId, yearRights);
  // Names the CURRENT year in the badge — the member's own years are not the
  // point here, since only a current-year admin can ever change this data.
  const currentYearLabel = years.find((y) => y.isCurrent)?.yearLabel ?? "";
  const canDelete = canManage;
  const editableYears = heldYearLabels(yearRights, years.map((y) => ({ id: y.id, label: y.yearLabel })));

  const [status, setStatus] = useState<string>(() => initialStatus());
  const [search, setSearch] = useState("");
  const debSearch = useDebounced(search);

  const cached = listCache.get(`an:${clubId}:${status}:${debSearch}`);
  const [items, setItems] = useState<AnnouncementListItem[]>(() => (cached?.items as AnnouncementListItem[] | undefined) ?? []);
  const [total, setTotal] = useState(() => cached?.total ?? 0);
  const [loading, setLoading] = useState(() => !cached);

  const [viewItem, setViewItem] = useState<AnnouncementListItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AnnouncementListItem | null>(null);
  const [banner, setBanner] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const [loadError, setLoadError] = useState(false);
  const fetchList = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const res = await getAnnouncements(clubId, 1, PAGE_SIZE_FETCH, status === "all" ? undefined : status, debSearch || undefined);
      setItems(res.items || []);
      setTotal(res.totalCount ?? (res.items?.length ?? 0));
      listCache.set(`an:${clubId}:${status}:${debSearch}`, { items: res.items || [], total: res.totalCount ?? (res.items?.length ?? 0) });
    } catch {
      setItems([]);
      setTotal(0);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [clubId, status, debSearch]);

  useEffect(() => { fetchList(); }, [fetchList]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteAnnouncement(clubId, deleteTarget.id);
      setDeleteTarget(null);
      fetchList();
    } catch {
      setBanner({ tone: "error", text: "Failed to delete." });
      setDeleteTarget(null);
    }
  };

  return (
    <>
      <SectionShell
        title="Announcements"
        hint="Notices for members, newest first."
        count={total}
        status={status}
        onStatusChange={setStatus}
        search={search}
        onSearchChange={setSearch}
        addHref={`/clubs/${clubId}/announcements/v2/add${returnQs("announcements")}`}
        canAdd={canManage}
        editableYears={editableYears}
        currentYearOnly={currentYearLabel}
        loading={loading}
      >
        {banner && (
          <div role="alert" className={`mx-6 mt-4 rounded-lg px-2.5 py-1.5 text-body-medium ${
            banner.tone === "success"
              ? "bg-status-lime-background text-status-lime-text"
              : "bg-status-rose-background text-status-rose-text"
          }`}>
            {banner.text}
          </div>
        )}
        {loadError && !loading ? (
          <LoadErrorList onRetry={fetchList} />
        ) : items.length === 0 && loading ? (
          <div className="flex flex-col gap-3 px-6 py-4" aria-busy="true" aria-label="Loading">
            {[0, 1, 2].map((n) => <Skeleton key={n} className="h-14 rounded-lg" />)}
          </div>
        ) : items.length === 0 ? (
          <EmptyList
            title={status === "Published" && !search ? "No announcements yet" : "Nothing matches this filter"}
            body={status === "Published" && !search ? "Announcements reach members in the app and can show on the club banner. Publish one to start." : "Try another status or clear the search."}
            addHref={canManage && status === "Published" && !search ? `/clubs/${clubId}/announcements/v2/add${returnQs("announcements")}` : undefined}
            addLabel="Add Announcement"
          />
        ) : (
          <ul className="m-0 flex-1 list-none divide-y divide-separator-border p-0">
            {items.slice(0, PAGE_SIZE_PREVIEW).map((a) => (
              <ItemRow
                key={a.id}
                date={a.publishDateTime}
                thumb={a.imagePath ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={getPhotoUrl(a.imagePath) || ""} alt="" className="size-12 shrink-0 rounded-lg border border-separator-border object-cover" />
                ) : undefined}
                title={a.title}
                onOpen={() => setViewItem(a)}
                meta={<><StatusChip status={a.status} /><SendStatusBadges item={a} /></>}
                actions={<RowActions
                  onView={() => setViewItem(a)}
                  editHref={`/clubs/${clubId}/announcements/v2/${a.id}/edit${returnQs("announcements")}`}
                  onDelete={() => setDeleteTarget(a)}
                  canEdit={canManage}
                  canDelete={canDelete}
                />}
              />
            ))}
            {total > PAGE_SIZE_PREVIEW && (
              <li className="px-6 py-3">
                <Link
                  href={`/clubs/${clubId}/announcements/v2${returnQs("announcements")}`}
                  className="text-body-medium text-accent-500 hover:underline"
                >
                  View all {total} announcements
                </Link>
              </li>
            )}
          </ul>
        )}
      </SectionShell>

      <DetailModal
        open={!!viewItem}
        onClose={() => setViewItem(null)}
        title={viewItem?.title || ""}
        imagePath={viewItem?.imagePath}
        status={viewItem?.status}
        fields={[
          { label: "Description", value: viewItem?.description ?? "–", full: true },
          { label: "Publish Date", value: fmtDateTime(viewItem?.publishDateTime) },
          { label: "Expiry Date", value: fmtDateTime(viewItem?.expiryDateTime) },
          { label: "Display on Banner", value: viewItem?.isDisplayOnBanner ? "Yes" : "No" },
          { label: "Repeat Notification", value: viewItem?.isRepeatNotification ? "Yes" : "No" },
          { label: "Reminder Count", value: viewItem?.reminderCount ?? 0 },
        ]}
      />

      <AlertModal
        open={!!deleteTarget}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        icon={AlertTriangle}
        iconClassName="text-destructive"
        title="Delete Announcement"
        description={<>Delete <span className="font-semibold text-foreground">{deleteTarget?.title}</span>? This cannot be undone.</>}
        confirmLabel="Delete"
        confirmClassName="bg-destructive text-destructive-foreground hover:bg-destructive/90"
        onConfirm={handleDelete}
        cancelLabel="Cancel"
        onCancel={() => setDeleteTarget(null)}
      />
    </>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// 3. Shared Documents
// ═══════════════════════════════════════════════════════════════════════════

export function DocumentsSection({ clubId }: { clubId: number }) {
  const { isSuperAdmin, isAdmin, user } = useAuth();
  // Shared documents carry NO Rotary year — they are the club's current state. Changing them
  // follows the same rule the server applies to year-less data: CURRENT-year rights.
  const { years, currentYearId } = useRotaryYears();
  const yearRights = useMemo(() => clubYearRights(user?.scopedRoles, clubId), [user?.scopedRoles, clubId]);
  const isClubAdmin = isSuperAdmin || isAdmin;
  // ⚠️ AND the picker: this data has no Rotary year, so the year-less rule alone
  // kept Add and Edit on screen while a past year was selected, which reads as
  // the year rule having failed. The list is not year-filtered either — nothing
  // else on the screen changes, only the buttons.
  // ⚠️ Both hooks called unconditionally. Folding them into the || below would
  // skip useClubAdminCache whenever the URL carries a year, and React counts
  // hooks per render — that is a "rendered more hooks than last time" crash.
  const yearParams = useSearchParams();
  const yearCache = useClubAdminCache();
  const selectedYearId = Number(yearParams?.get("yearId") ?? "") || yearCache.yearId || 0;
  const canManage = isClubAdmin
    && canEditYearless(yearRights, currentYearId, isSuperAdmin)
    && isCurrentYearSelected(selectedYearId, currentYearId, yearRights);
  // Names the CURRENT year in the badge — the member's own years are not the
  // point here, since only a current-year admin can ever change this data.
  const currentYearLabel = years.find((y) => y.isCurrent)?.yearLabel ?? "";
  const canDelete = canManage;
  const editableYears = heldYearLabels(yearRights, years.map((y) => ({ id: y.id, label: y.yearLabel })));

  const [status, setStatus] = useState<string>(() => initialStatus());
  const [search, setSearch] = useState("");
  const debSearch = useDebounced(search);

  const cached = listCache.get(`dc:${clubId}:${status}:${debSearch}`);
  const [items, setItems] = useState<DocumentListItem[]>(() => (cached?.items as DocumentListItem[] | undefined) ?? []);
  const [total, setTotal] = useState(() => cached?.total ?? 0);
  const [loading, setLoading] = useState(() => !cached);

  const [viewItem, setViewItem] = useState<DocumentListItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DocumentListItem | null>(null);
  const [banner, setBanner] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const [loadError, setLoadError] = useState(false);
  const fetchList = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const res = await getDocuments(clubId, 1, PAGE_SIZE_FETCH, status === "all" ? undefined : status, debSearch || undefined);
      setItems(res.items || []);
      setTotal(res.totalCount ?? (res.items?.length ?? 0));
      listCache.set(`dc:${clubId}:${status}:${debSearch}`, { items: res.items || [], total: res.totalCount ?? (res.items?.length ?? 0) });
    } catch {
      setItems([]);
      setTotal(0);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [clubId, status, debSearch]);

  useEffect(() => { fetchList(); }, [fetchList]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteDocument(clubId, deleteTarget.id);
      setDeleteTarget(null);
      fetchList();
    } catch {
      setBanner({ tone: "error", text: "Failed to delete." });
      setDeleteTarget(null);
    }
  };

  return (
    <>
      <SectionShell
        title="Documents"
        hint="Files shared with members."
        count={total}
        status={status}
        onStatusChange={setStatus}
        search={search}
        onSearchChange={setSearch}
        addHref={`/clubs/${clubId}/documents/v2/add${returnQs("documents")}`}
        canAdd={canManage}
        editableYears={editableYears}
        currentYearOnly={currentYearLabel}
        loading={loading}
      >
        {banner && (
          <div role="alert" className={`mx-6 mt-4 rounded-lg px-2.5 py-1.5 text-body-medium ${
            banner.tone === "success"
              ? "bg-status-lime-background text-status-lime-text"
              : "bg-status-rose-background text-status-rose-text"
          }`}>
            {banner.text}
          </div>
        )}
        {loadError && !loading ? (
          <LoadErrorList onRetry={fetchList} />
        ) : items.length === 0 && loading ? (
          <div className="flex flex-col gap-3 px-6 py-4" aria-busy="true" aria-label="Loading">
            {[0, 1, 2].map((n) => <Skeleton key={n} className="h-14 rounded-lg" />)}
          </div>
        ) : items.length === 0 ? (
          <EmptyList
            title={status === "Published" && !search ? "No documents shared yet" : "Nothing matches this filter"}
            body={status === "Published" && !search ? "Shared documents (bylaws, minutes, forms) are listed for members in the app. Upload the first one to start." : "Try another status or clear the search."}
            addHref={canManage && status === "Published" && !search ? `/clubs/${clubId}/documents/v2/add${returnQs("documents")}` : undefined}
            addLabel="Add Document"
          />
        ) : (
          <ul className="m-0 flex-1 list-none divide-y divide-separator-border p-0">
            {items.slice(0, PAGE_SIZE_PREVIEW).map((d) => (
              <ItemRow
                key={d.id}
                date={d.publishDateTime}
                title={d.title}
                onOpen={() => setViewItem(d)}
                meta={<><StatusChip status={d.status} />{d.accessType && <span>{d.accessType.replace(/_/g, " ")}</span>}</>}
                actions={<RowActions
                  onView={() => setViewItem(d)}
                  editHref={`/clubs/${clubId}/documents/v2/${d.id}/edit${returnQs("documents")}`}
                  onDelete={() => setDeleteTarget(d)}
                  canEdit={canManage}
                  canDelete={canDelete}
                />}
              />
            ))}
            {total > PAGE_SIZE_PREVIEW && (
              <li className="px-6 py-3">
                <Link
                  href={`/clubs/${clubId}/documents/v2${returnQs("documents")}`}
                  className="text-body-medium text-accent-500 hover:underline"
                >
                  View all {total} documents
                </Link>
              </li>
            )}
          </ul>
        )}
      </SectionShell>

      <DetailModal
        open={!!viewItem}
        onClose={() => setViewItem(null)}
        title={viewItem?.title || ""}
        status={viewItem?.status}
        fields={[
          { label: "Original File Name", value: viewItem?.originalFileName || "–", full: true },
          { label: "Access Type", value: viewItem?.accessType?.replace(/_/g, " ") || "–" },
          { label: "Publish Date", value: fmtDateTime(viewItem?.publishDateTime) },
          { label: "Expiry Date", value: fmtDateTime(viewItem?.expiryDateTime) },
          { label: "File", full: true, value: viewItem?.filePath
              ? <a href={getPhotoUrl(viewItem.filePath) || "#"} target="_blank" rel="noreferrer" className="text-accent-500 underline inline-flex items-center gap-1">Open file <ExternalLink size={11}/></a>
              : "–" },
        ]}
      />

      <AlertModal
        open={!!deleteTarget}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        icon={AlertTriangle}
        iconClassName="text-destructive"
        title="Delete Document"
        description={<>Delete <span className="font-semibold text-foreground">{deleteTarget?.title}</span>? This cannot be undone.</>}
        confirmLabel="Delete"
        confirmClassName="bg-destructive text-destructive-foreground hover:bg-destructive/90"
        onConfirm={handleDelete}
        cancelLabel="Cancel"
        onCancel={() => setDeleteTarget(null)}
      />
    </>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// 4. Newsletters
// ═══════════════════════════════════════════════════════════════════════════

export function NewslettersSection({ clubId }: { clubId: number }) {
  const { isSuperAdmin, isAdmin, user } = useAuth();
  const { years } = useRotaryYears();
  const yearRights = useMemo(() => clubYearRights(user?.scopedRoles, clubId), [user?.scopedRoles, clubId]);
  const isClubAdmin = isSuperAdmin || isAdmin;
  const editableYears = heldYearLabels(yearRights, years.map((y) => ({ id: y.id, label: y.yearLabel })));
  // Newsletters API is year-scoped (uses per-year tables). Prefer the URL
  // ?yearId=; fall back to the cache context which has the resolved current
  // year — that way we don't send yearId=0 which triggers a slow all-tables
  // scan on the backend.
  const searchParams = useSearchParams();
  const cache = useClubAdminCache();
  const urlYearStr = searchParams?.get("yearId") ?? "";
  const urlYearId = urlYearStr ? parseInt(urlYearStr, 10) || 0 : 0;
  const yearId = urlYearId || cache.yearId || 0;

  // The list is filtered to the year on screen, so that is the year the page's
  // Add button and banner answer to — NOT the current year. Using the current
  // year here said "view only" while showing rows the member could edit.
  const canManage = isClubAdmin && canEditYear(yearRights, yearId || undefined, isSuperAdmin);
  const canDelete = canManage;
  // Kept per-row as well: a newsletter's year comes from its PUBLISH DATE, which
  // can fall outside the year it is listed under if the date was edited.
  const canEditRow = (publishDateTime: string | null | undefined) =>
    isClubAdmin && canEditYear(yearRights, yearIdForDate(publishDateTime, years), isSuperAdmin);

  const [status, setStatus] = useState<string>(() => initialStatus());
  const [search, setSearch] = useState("");
  const debSearch = useDebounced(search);

  const cached = listCache.get(`nl:${clubId}:${status}:${debSearch}`);
  const [items, setItems] = useState<NewsletterListItem[]>(() => (cached?.items as NewsletterListItem[] | undefined) ?? []);
  const [total, setTotal] = useState(() => cached?.total ?? 0);
  const [loading, setLoading] = useState(() => !cached);

  const [viewItem, setViewItem] = useState<NewsletterListItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<NewsletterListItem | null>(null);
  const [banner, setBanner] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const [loadError, setLoadError] = useState(false);
  const fetchList = useCallback(async () => {
    // Skip until yearId is resolved — sending 0 makes the backend do a slow
    // fallback scan across every year table.
    if (!yearId) return;
    setLoading(true);
    setLoadError(false);
    try {
      const res = await getNewsletters(clubId, yearId, 1, PAGE_SIZE_FETCH, status === "all" ? undefined : status, debSearch || undefined);
      setItems(res.items || []);
      setTotal(res.totalCount ?? (res.items?.length ?? 0));
      listCache.set(`nl:${clubId}:${status}:${debSearch}`, { items: res.items || [], total: res.totalCount ?? (res.items?.length ?? 0) });
    } catch {
      setItems([]);
      setTotal(0);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [clubId, yearId, status, debSearch]);

  useEffect(() => { fetchList(); }, [fetchList]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteNewsletter(clubId, deleteTarget.id);
      setDeleteTarget(null);
      fetchList();
    } catch {
      setBanner({ tone: "error", text: "Failed to delete." });
      setDeleteTarget(null);
    }
  };

  return (
    <>
      <SectionShell
        title="Newsletters"
        hint="Published issues, newest first."
        count={total}
        status={status}
        onStatusChange={setStatus}
        search={search}
        onSearchChange={setSearch}
        addHref={`/clubs/${clubId}/newsletters/v2/add${returnQs("newsletters")}`}
        canAdd={canManage}
        editableYears={editableYears}
        loading={loading}
      >
        {banner && (
          <div role="alert" className={`mx-6 mt-4 rounded-lg px-2.5 py-1.5 text-body-medium ${
            banner.tone === "success"
              ? "bg-status-lime-background text-status-lime-text"
              : "bg-status-rose-background text-status-rose-text"
          }`}>
            {banner.text}
          </div>
        )}
        {loadError && !loading ? (
          <LoadErrorList onRetry={fetchList} />
        ) : items.length === 0 && loading ? (
          <div className="flex flex-col gap-3 px-6 py-4" aria-busy="true" aria-label="Loading">
            {[0, 1, 2].map((n) => <Skeleton key={n} className="h-14 rounded-lg" />)}
          </div>
        ) : items.length === 0 ? (
          <EmptyList
            title={status === "Published" && !search ? "No newsletters yet" : "Nothing matches this filter"}
            body={status === "Published" && !search ? "Newsletters you publish are sent to members and kept here as the club archive." : "Try another status or clear the search."}
            addHref={canManage && status === "Published" && !search ? `/clubs/${clubId}/newsletters/v2/add${returnQs("newsletters")}` : undefined}
            addLabel="Add Newsletter"
          />
        ) : (
          <ul className="m-0 flex-1 list-none divide-y divide-separator-border p-0">
            {items.slice(0, PAGE_SIZE_PREVIEW).map((n) => (
              <ItemRow
                key={n.id}
                date={n.publishDateTime}
                title={n.title}
                onOpen={() => setViewItem(n)}
                meta={<><StatusChip status={n.status} />{n.attachmentType && <span>{n.attachmentType}</span>}<SendStatusBadges item={n} /></>}
                actions={<RowActions
                  onView={() => setViewItem(n)}
                  editHref={`/clubs/${clubId}/newsletters/v2/${n.id}/edit${returnQs("newsletters")}`}
                  onDelete={() => setDeleteTarget(n)}
                  canEdit={canEditRow(n.publishDateTime)}
                  canDelete={canEditRow(n.publishDateTime)}
                />}
              />
            ))}
            {total > PAGE_SIZE_PREVIEW && (
              <li className="px-6 py-3">
                <Link
                  href={`/clubs/${clubId}/newsletters/v2${returnQs("newsletters")}`}
                  className="text-body-medium text-accent-500 hover:underline"
                >
                  View all {total} newsletters
                </Link>
              </li>
            )}
          </ul>
        )}
      </SectionShell>

      <DetailModal
        open={!!viewItem}
        onClose={() => setViewItem(null)}
        title={viewItem?.title || ""}
        status={viewItem?.status}
        fields={[
          { label: "Attachment Type", value: viewItem?.attachmentType || "–" },
          { label: "Publish Date", value: fmtDateTime(viewItem?.publishDateTime) },
          { label: "Expiry Date", value: fmtDateTime(viewItem?.expiryDateTime) },
          {
            label: viewItem?.attachmentType === "file" ? "File" : "Link URL",
            full: true,
            value: viewItem?.attachmentType === "file"
              ? (viewItem.filePath
                  ? <a href={getPhotoUrl(viewItem.filePath) || "#"} target="_blank" rel="noreferrer" className="text-accent-500 underline inline-flex items-center gap-1">Open file <ExternalLink size={11}/></a>
                  : "–")
              : (viewItem?.linkUrl
                  ? <a href={viewItem.linkUrl} target="_blank" rel="noreferrer" className="text-accent-500 underline inline-flex items-center gap-1">{viewItem.linkUrl} <ExternalLink size={11}/></a>
                  : "–"),
          },
        ]}
      />

      <AlertModal
        open={!!deleteTarget}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        icon={AlertTriangle}
        iconClassName="text-destructive"
        title="Delete Newsletter"
        description={<>Delete <span className="font-semibold text-foreground">{deleteTarget?.title}</span>? This cannot be undone.</>}
        confirmLabel="Delete"
        confirmClassName="bg-destructive text-destructive-foreground hover:bg-destructive/90"
        onConfirm={handleDelete}
        cancelLabel="Cancel"
        onCancel={() => setDeleteTarget(null)}
      />
    </>
  );
}
