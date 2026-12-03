"use client";

/**
 * Club Admin Dashboard › Volunteers (flagged module "volunteers"): the club's sign-up sheets for events and service
 * projects. Members sign up in the app; anyone else through a sheet's public link.
 */

import { startTransition, useEffect, useState } from "react";
import AgTabSwap from "@/components/ag/AgTabSwap";
import Link from "next/link";
import { RiAddLine } from "@remixicon/react";
import { ButtonLink } from "@/components/base/buttons/button";
import { SegmentedControl, SegmentedControlItem } from "@/components/base/segmented-control/segmented-control";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { AgCard, AgPage, AgProgress, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { Chip } from "@/components/base/badges/chip";
import ErrorAlert from "@/components/ErrorAlert";
import { useAuth } from "@/contexts/AuthContext";
import { useFormat } from "@/hooks/useFormat";
import { getVolunteerSheets } from "@/services/api";
import type { VolunteerSheetListItem } from "@/types/volunteers";

export default function VolunteerSheetsPage() {
  const { selectedClubId: clubId } = useAuth();
  const fmt = useFormat();
  const [sheets, setSheets] = useState<VolunteerSheetListItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [archived, setArchived] = useState(false);

  useEffect(() => {
    if (!clubId) return;
    setSheets(null);
    getVolunteerSheets(clubId)
      .then(setSheets)
      .catch((err) => setError(err?.response?.data?.message || "Could not load the sign-up sheets."));
  }, [clubId]);

  if (!clubId) return <p className="m-0 text-body-regular text-text-secondary">Choose a club first.</p>;
  const shown = sheets?.filter((s) => !!s.archivedAt === archived) ?? null;
  const archivedCount = sheets?.filter((s) => s.archivedAt).length ?? 0;
  const current = sheets?.filter((s) => !s.archivedAt) ?? [];
  const filled = current.reduce((n, s) => n + s.filled, 0);
  const capacity = current.reduce((n, s) => n + s.capacity, 0);
  const hours = (sheets ?? []).reduce((n, s) => n + s.hours, 0);
  const open = current.filter((s) => s.status === "open").length;

  return (
    <AgPage>
      <AgHero
        chips={<><HeroChip dot="#4ADE80">Sign-up sheets</HeroChip><HeroChip>Members sign up in the app</HeroChip></>}
        title="Volunteers"
        lead="Sign-up sheets for your events and service projects. Members sign up in the app, anyone else through the sheet's public link. Hours you record afterwards are added to the project's man-hours."
        action={<ButtonLink href="/club-admin-dashboard/volunteers/new" leadingIcon={RiAddLine}>New sign-up sheet</ButtonLink>}
      >
        <HeroTile label="Current sheets" value={sheets ? current.length : "-"} sub={`${open} open for sign-up`} />
        <HeroTile label="Places taken" value={sheets ? `${filled} of ${capacity}` : "-"} sub={capacity ? `${Math.round((filled / capacity) * 100)}% filled` : "No places offered yet"} />
        <HeroTile label="Volunteer hours" value={sheets ? fmt.number(hours) : "-"} sub="Recorded on all sheets" />
        <HeroTile label="Archived" value={sheets ? archivedCount : "-"} sub="Past sheets you can copy" />
      </AgHero>

      {sheets && (archivedCount > 0 || archived) && (
        <SegmentedControl
          aria-label="Which sheets"
          className="self-start"
          selectedKeys={[archived ? "archived" : "current"]}
          onSelectionChange={(keys) => { const k = [...keys][0]; if (k != null) startTransition(() => setArchived(k === "archived")); }}
        >
          <SegmentedControlItem id="current">Current</SegmentedControlItem>
          <SegmentedControlItem id="archived">Archived ({archivedCount})</SegmentedControlItem>
        </SegmentedControl>
      )}

      <AgTabSwap id={archived ? "archived" : "current"}>
      {!shown ? (
        <div aria-busy="true"><Skeleton className="h-56 w-full rounded-2lg" /></div>
      ) : shown.length === 0 ? (
        <AgCard>
          <AgSectionHead title={archived ? "No archived sheets" : sheets?.length ? "Every sheet is archived" : "No sign-up sheets yet"}
            hint={archived ? "Sheets you archive land here, ready to copy for next time."
              : sheets?.length ? "Start a new one or copy an archived sheet."
                : "A sheet lists the slots for an event or service project, such as setup, registration desk or driving. Members claim a slot in the app, guests through the public link, and the hours you record count toward the project."} />
          {!archived && <ButtonLink href="/club-admin-dashboard/volunteers/new" leadingIcon={RiAddLine}>New sign-up sheet</ButtonLink>}
        </AgCard>
      ) : (
        <AgTable label="Sign-up sheets">
          <thead>
            <tr>
              <th className={agTh}>Sheet</th>
              <th className={agTh}>For</th>
              <th className={agTh}>First slot</th>
              <th className={`${agTh} text-end`}>Places taken</th>
              <th className={`${agTh} w-40`}><span className="sr-only">Fill</span></th>
              <th className={`${agTh} text-end`}>Hours</th>
              <th className={agTh}>Status</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((s) => (
              <tr key={s.id}>
                <td className={agTd}>
                  <Link href={`/club-admin-dashboard/volunteers/${s.id}`} className="rounded-sm text-body-semibold text-accent-500 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-border-focus-ring">{s.title}</Link>
                </td>
                <td className={agTd}>{[s.eventTitle, s.projectId ? "Service project" : null].filter(Boolean).join(", ")}</td>
                <td className={agTd}>{s.firstStart ? fmt.dateTime(s.firstStart) : ""}</td>
                <td className={`${agTd} whitespace-nowrap text-end tabular-nums`}>{s.filled} of {s.capacity}</td>
                <td className={agTd}><AgProgress value={s.capacity ? (s.filled / s.capacity) * 100 : 0} label={`${s.title}: ${s.filled} of ${s.capacity} places`} /></td>
                <td className={`${agTd} text-end tabular-nums`}>{fmt.number(s.hours)}</td>
                <td className={agTd}>
                  <Chip variant="caption" color={s.archivedAt ? "neutral" : s.status === "open" ? "lime" : "gray"}>
                    {s.archivedAt ? "Archived" : s.status === "open" ? (s.isPublic ? "Open, public link on" : "Open, members only") : "Closed"}
                  </Chip>
                </td>
              </tr>
            ))}
          </tbody>
        </AgTable>
      )}
      </AgTabSwap>

      <ErrorAlert open={!!error} title="Could not do that" description={error || ""} onOk={() => setError(null)} />
    </AgPage>
  );
}
