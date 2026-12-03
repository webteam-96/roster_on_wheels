"use client";

/**
 * District Admin › Foundation designations in the AG design: a fork of components/membership/FoundationDesignationsReport
 * for the district scope (same API call, same level choice). The shared report stays as it is for club admin.
 */

import { useEffect, useMemo, useState } from "react";
import { fmtDate } from "@/components/dashboard/formatters";
import { DESIGNATION_OPTIONS } from "@/lib/foundationDesignations";
import { getDesignationReport, type DesignationReportRow } from "@/services/api";
import { apiMessage } from "@/components/membership/FoundationDesignationsCard";
import { AgCard, AgError, AgPage, AgProgress, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { FieldSelect } from "@/app/club-admin-dashboard/volunteers/boardFields";
import { Avatar } from "@/components/base/avatar/avatar";
import { Chip } from "@/components/base/badges/chip";
import { Skeleton } from "@/components/base/skeleton/skeleton";

const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");

export default function DistrictFoundationDesignations({ districtId }: { districtId: number }) {
  const [choice, setChoice] = useState(DESIGNATION_OPTIONS[0].value);
  const [rows, setRows] = useState<DesignationReportRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const opt = DESIGNATION_OPTIONS.find((o) => o.value === choice) ?? DESIGNATION_OPTIONS[0];

  useEffect(() => {
    if (!(districtId > 0)) return;
    let live = true;
    setRows(null);
    setError(null);
    getDesignationReport("districts", districtId, opt.type, opt.level ?? 0)
      .then((r) => live && setRows(r))
      .catch((err) => live && setError(apiMessage(err, "Could not load the report.")));
    return () => { live = false; };
  }, [districtId, opt.type, opt.level]);

  const byClub = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of rows ?? []) m.set(r.clubName, (m.get(r.clubName) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [rows]);
  const latest = useMemo(() => (rows ?? []).map((r) => r.awardedDate).filter(Boolean).sort().pop() ?? null, [rows]);
  const top = byClub[0];

  return (
    <AgPage>
      <AgHero
        chips={<><HeroChip>District</HeroChip><HeroChip>The Rotary Foundation</HeroChip></>}
        title="Foundation Designations"
        lead={`Members of this district at ${opt.label} or higher, with the date each one reached it.`}
      >
        <HeroTile label="Members" value={rows ? rows.length : "-"} sub={`At ${opt.label} or higher`} />
        <HeroTile label="Clubs" value={rows ? byClub.length : "-"} sub="With at least one member" />
        <HeroTile label="Leading club" value={top ? top[1] : "-"} sub={top ? top[0] : "No members yet"} />
        <HeroTile label="Latest reached" value={latest ? fmtDate(latest) : "-"} sub="Most recent designation" />
      </AgHero>

      {error && <AgError message={error} />}

      <div className="grid gap-6 lg:grid-cols-3">
        <AgCard className="lg:col-span-2">
          <AgSectionHead
            title="Members"
            hint="Choosing a level lists members at that level or higher."
            action={
              <FieldSelect aria-label="Members with at least" className="w-64" value={choice} onChange={setChoice}
                options={DESIGNATION_OPTIONS.map((o) => ({ value: o.value, label: o.label }))} />
            }
          />
          {rows === null ? (
            !error && <div className="flex flex-col gap-2">{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-11 rounded-lg" />)}</div>
          ) : rows.length === 0 ? (
            <div className="rounded-2lg border border-dashed border-border-button-default px-6 py-10 text-center">
              <p className="m-0 text-headline-medium text-text-primary">No members at {opt.label} yet</p>
              <p className="m-0 mx-auto mt-1 max-w-md text-body-regular text-text-secondary">
                Club admins record designations on each member&apos;s profile or on their club&apos;s Foundation designations page.
                Try a lower level above.
              </p>
            </div>
          ) : (
            <AgTable label="Members with this designation">
              <thead>
                <tr><th className={agTh}>Member</th><th className={agTh}>Club</th><th className={agTh}>Highest designation</th><th className={`${agTh} text-end`}>Reached</th></tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.memberId}>
                    <td className={agTd}>
                      <span className="flex items-center gap-3">
                        <Avatar size="sm" color="blue" initials={initials(r.memberName)} />
                        <span className="text-body-medium">{r.memberName}</span>
                      </span>
                    </td>
                    <td className={`${agTd} text-text-secondary`}>{r.clubName}</td>
                    <td className={agTd}><Chip variant="subtle" color="blue">{r.label}</Chip></td>
                    <td className={`${agTd} whitespace-nowrap text-end tabular-nums text-text-secondary`}>{fmtDate(r.awardedDate)}</td>
                  </tr>
                ))}
              </tbody>
            </AgTable>
          )}
        </AgCard>

        <AgCard>
          <AgSectionHead title="By club" hint="Share of these members in each club" />
          {rows === null ? (
            <div className="flex flex-col gap-3">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-8 rounded-lg" />)}</div>
          ) : byClub.length === 0 ? (
            <p className="m-0 text-body-regular text-text-secondary">Clubs show here once their members reach this level.</p>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-4 p-0">
              {byClub.map(([club, n]) => (
                <li key={club}>
                  <div className="mb-1.5 flex items-baseline justify-between gap-3">
                    <span className="min-w-0 truncate text-body-medium text-text-primary">{club}</span>
                    <span className="text-body-medium tabular-nums text-text-primary">{n}</span>
                  </div>
                  <AgProgress value={(n / rows.length) * 100} label={`${club}: ${n} of ${rows.length}`} />
                </li>
              ))}
            </ul>
          )}
        </AgCard>
      </div>
    </AgPage>
  );
}
