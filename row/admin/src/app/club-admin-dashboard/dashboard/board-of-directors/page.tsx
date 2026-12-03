"use client";

import { confirmDialog } from "@/lib/confirm";
import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { RiAddLine, RiDeleteBinLine, RiEditLine, RiExternalLinkLine } from "@remixicon/react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useAuth } from "@/contexts/AuthContext";
import { clubYearRights, canEditYear, heldYearLabels } from "@/lib/adminYears";
import { useRotaryYears } from "@/hooks/useRotaryYears";
import ViewOnlyBadge from "@/components/ViewOnlyBadge";
import { getClubAdminDashboardBod, deleteBoardDirector, getPhotoUrl } from "@/services/api";
import { useAgData } from "@/components/ag/useAgData";
import type {
  ClubAdminDashboardBodResponse,
  ClubAdminDashboardBodRow,
} from "@/types/clubAdminDashboard";
import { fmtInt } from "@/components/dashboard/formatters";
import OfficerProgressionPanel from "@/components/OfficerProgressionPanel";
import { Chip, type ChipColor } from "@/components/base/badges/chip";
import { Button, ButtonLink } from "@/components/base/buttons/button";
import { IconButton } from "@/components/base/buttons/icon-button";
import { SearchField } from "@/components/base/search-field/search-field";
import { Spinner } from "@/components/base/spinner/spinner";
import { AgCard, AgError, AgPageSkeleton, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { cx } from "@/utils/cx";

function designationChipColor(name: string): ChipColor {
  const n = (name || "").toLowerCase();
  if (n.includes("president")) return "blue";
  if (n.includes("secretary")) return "lime";
  if (n.includes("treasurer")) return "orange";
  if (n.includes("sergeant")) return "rose";
  if (n.includes("foundation")) return "neutral";
  if (n.includes("community") || n.includes("club service")) return "cyan";
  if (n.includes("public image")) return "yellow";
  if (n.includes("membership")) return "neutral";
  if (n.includes("youth") || n.includes("new generation")) return "purple";
  return "neutral";
}

// Display grouping only: the API's designation sort order stays the order inside each group.
const ROLE_GROUPS: { title: string; test: (n: string) => boolean }[] = [
  { title: "Office bearers", test: (n) => /president|secretary|treasurer|sergeant|vice/.test(n) },
  { title: "Avenue directors and chairs", test: () => true },
];

function initials(name: string): string {
  return name.split(" ").filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase() ?? "").join("");
}

function PersonAvatar({ row, size }: { row: ClubAdminDashboardBodRow; size: string }) {
  return (
    <Avatar className={cx(size, "shrink-0 border border-separator-border")}>
      {row.photoPath && <AvatarImage src={getPhotoUrl(row.photoPath)} alt={row.name} className="object-cover" />}
      <AvatarFallback className="bg-background-tertiary-default text-body-semibold text-text-secondary">{initials(row.name) || "–"}</AvatarFallback>
    </Avatar>
  );
}

function exportToCsv(rows: ClubAdminDashboardBodRow[], yearLabel: string) {
  const header = ["Sr", "Name", "Designation", "Mobile", "Email"];
  const lines = rows.map((r) => [
    r.sr,
    `"${r.name.replace(/"/g, '""')}"`,
    `"${r.designation.replace(/"/g, '""')}"`,
    r.mobile ?? "",
    r.email ?? "",
  ].join(","));
  const csv = [header.join(","), ...lines].join("\n");
  const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8;" }) /* BOM: Excel reads UTF-8 */;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `board-of-directors-${yearLabel || "all"}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export default function DashboardBodPage() {
  const { selectedClubId, user, isSuperAdmin, isAdmin } = useAuth();
  const searchParams = useSearchParams();
  // Year now comes from the global topbar selector via URL ?yearId=. No local
  // dropdown on this page — point #4 of the 2026-06-12 cleanup.
  const urlYearStr = searchParams.get("yearId");
  const yearId = urlYearStr ? parseInt(urlYearStr, 10) || null : null;

  // Cached per club and year (owner 3 Dec: tabs must not reload): a revisit shows the last board at once.
  const bod = useAgData<ClubAdminDashboardBodResponse>(
    `club-bod:${selectedClubId}:${yearId}`,
    () => getClubAdminDashboardBod(yearId, selectedClubId),
  );
  const data = bod.data ?? null;
  const loading = bod.loading;
  const [actionError, setError] = useState<string | null>(null); // a failed delete, shown like a load error
  const error = actionError ?? (bod.error ? (((e: unknown) => (e as { response?: { data?: { message?: string } } } | null)?.response?.data?.message)(bod.error) || "Failed to load Board of Directors.") : null);
  const [search, setSearch] = useState("");
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const handleDeleteDirector = async (row: ClubAdminDashboardBodRow) => {
    if (!data) return;
    const name = row.name || "this board member";
    if (!(await confirmDialog({ message: `Delete ${name}? This action cannot be undone.`, destructive: true }))) return;
    try {
      setDeletingId(row.id);
      await deleteBoardDirector(data.club.clubId, row.id);
      bod.reload();
    } catch (e) {
      const err = e as { response?: { data?: { message?: string } } };
      setError(err?.response?.data?.message || "Failed to delete board member.");
    } finally {
      setDeletingId(null);
    }
  };

  const filtered = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    if (!q) return data.directors;
    return data.directors.filter((r) =>
      r.name.toLowerCase().includes(q) ||
      r.designation.toLowerCase().includes(q) ||
      (r.email ?? "").toLowerCase().includes(q)
    );
  }, [data, search]);

  // ⚠️ useRotaryYears() is a hook, so it must be called on EVERY render — it
  // cannot live below the early returns further down, or React sees a different
  // number of hooks once the data arrives. clubId is read defensively for the
  // same reason: this runs before `data` exists.
  const { years, currentYearId } = useRotaryYears();
  const boardClubId = data?.club?.clubId ?? 0;
  const viewingYearId = yearId ?? currentYearId;
  const boardYearRights = clubYearRights(user?.scopedRoles, boardClubId);
  const isBoardAdmin = isSuperAdmin || isAdmin;
  const canManage = isBoardAdmin && canEditYear(boardYearRights, viewingYearId, isSuperAdmin);
  const editableYears = heldYearLabels(boardYearRights, years.map((y) => ({ id: y.id, label: y.yearLabel })));
  const viewingYearLabel = years.find((y) => y.id === viewingYearId)?.yearLabel;

  if (loading) return <AgPageSkeleton />;
  if (error) return <AgError message={error} />;
  if (!data) return null;

  const clubId = data.club.clubId;

  // The existing module page handles add/edit/delete — we link out there and
  // pass returnTo so a future enhancement can send users back here on save.
  const returnTo = encodeURIComponent("/club-admin-dashboard/dashboard/board-of-directors");
  const addUrl = `/clubs/${clubId}/board-of-directors/v2/add?returnTo=${returnTo}`;

  const directors = [...data.directors].sort(
    (a, b) => (a.designationSortOrder ?? 9999) - (b.designationSortOrder ?? 9999) || a.sr - b.sr,
  );
  const groups = ROLE_GROUPS.map((g, gi) => ({
    title: g.title,
    rows: directors.filter((r) => {
      const n = (r.designation || "").toLowerCase();
      return ROLE_GROUPS.findIndex((x) => x.test(n)) === gi;
    }),
  })).filter((g) => g.rows.length > 0);
  const nonMembers = data.directors.filter((r) => !r.isMember).length;
  const roles = new Set(data.directors.map((r) => r.designation).filter(Boolean)).size;
  const yearLabel = data.selectedYearLabel || viewingYearLabel || "";

  return (
    <div className="flex flex-col gap-5">
      {isBoardAdmin && !canManage && (
        <ViewOnlyBadge yearLabel={viewingYearLabel} editableYears={editableYears} className="mb-1" />
      )}

      {/* Cards "Executive Roles", "Service Chairs", "Growth & Outreach" removed per user request (2026-06-12);
          the lead card shows the board count plus figures counted from the roster itself. */}
      <AgHero
        chips={<>
          {yearLabel && <HeroChip dot="#5EEAD4">RY {yearLabel}</HeroChip>}
          {data.club.districtNumber && <HeroChip>District {data.club.districtNumber}</HeroChip>}
        </>}
        title="Board of Directors"
        lead={<>The executive board of {data.club.clubName}{yearLabel ? ` for RY ${yearLabel}` : ""}.</>}
      >
        <HeroTile label="Board Members" value={fmtInt(data.boardMembers)} sub={yearLabel ? `RY ${yearLabel}` : "Selected year"} />
        <HeroTile label="Roles Filled" value={fmtInt(roles)} sub="Distinct designations" />
        <HeroTile label="Non-Members" value={fmtInt(nonMembers)} sub="On the board, not on the club roll" />
      </AgHero>

      {data.directors.length === 0 ? (
        <AgCard className="grid gap-6 lg:grid-cols-[1fr_auto] lg:items-center">
          <div className="max-w-[640px]">
            <h2 className="m-0 text-headline-semibold text-text-primary">No board entered for RY {yearLabel || "this year"} yet</h2>
            <p className="m-0 mt-2 text-body-regular text-text-secondary">
              Once the board is entered, this page shows each officer by role with their photo and contact details, and
              the roster can be exported as CSV. Add the officers one by one, or carry the committees forward from last
              year with the Year-end Rollover.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <ButtonLink href="/club-admin-dashboard/dashboard/rollover" variant="secondary">Year-end Rollover</ButtonLink>
            {canManage && <ButtonLink href={addUrl} leadingIcon={RiAddLine}>Add board member</ButtonLink>}
          </div>
        </AgCard>
      ) : (
        <>
          <AgCard>
            <AgSectionHead title="Board line-up" hint={`${fmtInt(data.directors.length)} position${data.directors.length === 1 ? "" : "s"} by role`} />
            <div className="flex flex-col gap-6">
              {groups.map((g) => (
                <section key={g.title}>
                  <h3 className="m-0 mb-3 text-body-semibold text-text-secondary">{g.title}</h3>
                  <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 sm:grid-cols-2 xl:grid-cols-4">
                    {g.rows.map((r) => (
                      <li key={r.id} className="flex min-w-0 items-center gap-3 rounded-2lg border border-separator-border p-4">
                        <PersonAvatar row={r} size="size-12" />
                        <div className="min-w-0">
                          <p className="m-0 truncate text-body-semibold text-text-primary" title={r.name}>{r.name}</p>
                          <p className="m-0 mt-0.5 truncate text-body-2-medium text-text-secondary" title={r.designation}>{r.designation || "–"}</p>
                          {!r.isMember && <Chip variant="caption" color="neutral" className="mt-1.5">Non-Member</Chip>}
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </AgCard>

          <AgCard>
            <AgSectionHead
              title="Roster"
              hint={`${data.club.clubName} · contact details`}
              action={
                <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                  {/* Local year dropdown removed — use the global topbar year selector. */}
                  <SearchField aria-label="Search board" placeholder="Search name, role or email" value={search} onChange={setSearch} className="w-full sm:w-64" />
                  <Button variant="secondary" leadingIcon={RiExternalLinkLine} onClick={() => exportToCsv(filtered, data.selectedYearLabel)}>
                    Export CSV
                  </Button>
                  {canManage && <ButtonLink href={addUrl} leadingIcon={RiAddLine}>Add</ButtonLink>}
                </div>
              }
            />

            <AgTable label="Board of Directors">
              <thead>
                <tr>
                  <th scope="col" className={cx(agTh, "w-10 text-end")}>Sr</th>
                  <th scope="col" className={agTh}>Name</th>
                  <th scope="col" className={agTh}>Designation</th>
                  <th scope="col" className={agTh}>Mobile Number</th>
                  <th scope="col" className={agTh}>Email</th>
                  {canManage && <th scope="col" className={cx(agTh, "w-20 text-end")}>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {filtered.map((r, i) => (
                  <tr key={r.id}>
                    <td className={cx(agTd, "text-end tabular-nums text-text-secondary")}>{r.sr ?? i + 1}</td>
                    <td className={agTd}>
                      <span className="flex min-w-[200px] items-center gap-3">
                        <PersonAvatar row={r} size="size-8" />
                        <span className="text-body-semibold">{r.name}</span>
                        {!r.isMember && <Chip variant="caption" color="neutral">Non-Member</Chip>}
                      </span>
                    </td>
                    <td className={agTd}>
                      <Chip variant="caption" color={designationChipColor(r.designation)}>{r.designation || "–"}</Chip>
                    </td>
                    <td className={cx(agTd, "whitespace-nowrap tabular-nums text-text-secondary")}>{r.mobile ?? "–"}</td>
                    <td className={cx(agTd, "whitespace-nowrap text-text-secondary")}>{r.email ?? "–"}</td>
                    {canManage && (
                      <td className={agTd}>
                        <div className="flex items-center justify-end gap-1">
                          <ButtonLink
                            href={`/clubs/${clubId}/board-of-directors/v2/${r.id}/edit?returnTo=${returnTo}`}
                            variant="ghost"
                            size="small"
                            iconOnly
                            leadingIcon={RiEditLine}
                            aria-label="Edit"
                            title="Edit"
                          />
                          {deletingId === r.id
                            ? <Spinner size="sm" aria-label="Deleting board member" />
                            : <IconButton icon={RiDeleteBinLine} size="small" onClick={() => handleDeleteDirector(r)} aria-label="Delete board member" title="Delete board member" />}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={canManage ? 6 : 5} className={cx(agTd, "py-8 text-center text-text-secondary")}>
                      No board positions match.
                    </td>
                  </tr>
                )}
              </tbody>
            </AgTable>

            <p className="m-0 mt-3 text-body-2-medium text-text-secondary">
              {filtered.length} board position{filtered.length === 1 ? "" : "s"} · {data.selectedYearLabel}
            </p>
          </AgCard>
        </>
      )}

      {/* Officer progression (gap agent): naming the nominee needs current-year rights; the API checks every step. */}
      <OfficerProgressionPanel scope="club" scopeId={clubId}
        canManage={isBoardAdmin && canEditYear(boardYearRights, currentYearId, isSuperAdmin)} />
    </div>
  );
}
