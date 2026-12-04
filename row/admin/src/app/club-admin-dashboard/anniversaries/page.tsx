"use client";

/**
 * Club Dashboard › Anniversaries: years of service, joining anniversaries and milestones (every fifth year plus the
 * district's engagement milestone years), birthdays and wedding anniversaries for a month. Printable and exportable
 * as CSV (the API builds the CSV). Data: GET api/clubs/{clubId}/anniversaries.
 */

import { useEffect, useMemo, useState } from "react";
import { stackOnMobile } from "@/app/club-admin-dashboard/stackTable";
import { RiDownloadLine, RiPrinterLine } from "@remixicon/react";
import { fmtDate, fmtInt } from "@/components/dashboard/formatters";
import { apiMessage } from "@/components/membership/FoundationDesignationsCard";
import { Button } from "@/components/base/buttons/button";
import { Select, SelectItem } from "@/components/base/select/select";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { AgCard, AgError, AgPill, AgProgress, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { Chip, type ChipColor } from "@/components/base/badges/chip";
import { cx } from "@/utils/cx";
import { useSelectedClub } from "@/contexts/AuthContext";
import { downloadAnniversaryCsv, getAnniversaryReport, type AnniversaryReport, type AnniversaryRow } from "@/services/api";

type View = "month" | "all";

const monthName = (m: number) => new Date(2000, m - 1, 1).toLocaleString(undefined, { month: "long" });

type Occasion = { key: string; day: number; name: string; kind: string; color: ChipColor; milestone: boolean };

// Every occasion in the month as one dated entry, earliest day first (a member can have several).
function occasionsOf(rows: AnniversaryRow[]): Occasion[] {
  const out: Occasion[] = [];
  for (const r of rows) {
    if (r.joinAnniversaryDay) out.push({ key: `j${r.memberId}`, day: r.joinAnniversaryDay, name: r.memberName, kind: `${r.anniversaryYears} years in Rotary`, color: "blue", milestone: r.milestone });
    if (r.birthdayDay) out.push({ key: `b${r.memberId}`, day: r.birthdayDay, name: r.memberName, kind: "Birthday", color: "neutral", milestone: false });
    if (r.weddingAnniversaryDay) out.push({ key: `w${r.memberId}`, day: r.weddingAnniversaryDay, name: r.memberName, kind: "Wedding anniversary", color: "lime", milestone: false });
  }
  return out.sort((a, b) => a.day - b.day || a.name.localeCompare(b.name));
}

const SERVICE_BANDS = [
  { label: "Under 5 years", min: 0, max: 4 },
  { label: "5 to 9 years", min: 5, max: 9 },
  { label: "10 to 19 years", min: 10, max: 19 },
  { label: "20 years or more", min: 20, max: Infinity },
];

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export default function ClubAnniversariesPage() {
  const club = useSelectedClub();
  const [period, setPeriod] = useState<{ year: number; month: number } | null>(null);
  const [report, setReport] = useState<AnniversaryReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<View>("month");
  const [busy, setBusy] = useState(false);
  const clubId = club?.id ?? 0;

  useEffect(() => {
    if (!(clubId > 0)) return;
    let live = true;
    setReport(null);
    setError(null);
    getAnniversaryReport(clubId, period?.year, period?.month)
      .then((r) => {
        if (!live) return;
        setReport(r);
        if (!period) setPeriod({ year: r.year, month: r.month });
      })
      .catch((err) => live && setError(apiMessage(err, "Could not load the anniversaries report.")));
    return () => {
      live = false;
    };
    // period starts null: the API picks this month in the club's time zone
  }, [clubId, period]);

  const rows = useMemo<AnniversaryRow[]>(() => {
    if (!report) return [];
    if (view === "all") return report.members;
    return report.members.filter((r) => r.joinAnniversaryDay || r.birthdayDay || r.weddingAnniversaryDay);
  }, [report, view]);

  if (!club) return <p className="text-body-regular text-text-secondary">No club selected.</p>;

  const years = report ? Array.from({ length: 6 }, (_, i) => Number(report.today.slice(0, 4)) + 1 - i) : [];

  const exportCsv = async () => {
    if (!report) return;
    setBusy(true);
    setError(null);
    try {
      const url = URL.createObjectURL(await downloadAnniversaryCsv(clubId, report.year, report.month));
      const link = document.createElement("a");
      link.href = url;
      link.download = `anniversaries-${report.year}-${String(report.month).padStart(2, "0")}.csv`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(apiMessage(err, "Could not export the report."));
    } finally {
      setBusy(false);
    }
  };

  // A clean printable page of the rows on screen, without the dashboard around it.
  const print = () => {
    if (!report) return;
    const w = window.open("", "_blank", "width=900,height=700");
    if (!w) {
      setError("Allow pop-ups for this site to print the report.");
      return;
    }
    const title = `${report.clubName}: anniversaries, ${monthName(report.month)} ${report.year}`;
    const body = rows.map((r) => `<tr><td>${esc(r.memberName)}</td><td>${esc(fmtDate(r.joinedDate))}</td><td>${r.yearsOfService ?? ""}</td>`
      + `<td>${r.joinAnniversaryDay ? `${r.joinAnniversaryDay} (${r.anniversaryYears} yrs)` : ""}</td><td>${r.milestone ? "Milestone" : ""}</td>`
      + `<td>${r.birthdayDay ?? ""}</td><td>${r.weddingAnniversaryDay ?? ""}</td></tr>`).join("");
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>
      body{font-family:Georgia,serif;margin:24px;color:rgb(31 41 55)}h1{font-size:18px}table{border-collapse:collapse;width:100%;font-size:12px}
      th,td{border:1px solid rgb(209 213 219);padding:4px 6px;text-align:left}th{background:rgb(243 244 246)}</style></head><body>
      <h1>${esc(title)}</h1><table><thead><tr><th>Member</th><th>Joined</th><th>Years of service</th><th>Joining anniversary</th>
      <th>Milestone</th><th>Birthday</th><th>Wedding anniversary</th></tr></thead><tbody>${body}</tbody></table></body></html>`);
    w.document.close();
    w.focus();
    w.print();
  };

  const occasions = report ? occasionsOf(report.members) : [];
  const withService = report ? report.members.filter((r) => r.yearsOfService != null) : [];
  const bands = SERVICE_BANDS.map((b) => ({
    ...b,
    count: withService.filter((r) => r.yearsOfService! >= b.min && r.yearsOfService! <= b.max).length,
  }));
  const monthShort = report ? new Date(2000, report.month - 1, 1).toLocaleString(undefined, { month: "short" }) : "";

  return (
    <div className="flex flex-col gap-5">
      {!report ? (
        !error && (
          <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading">
            <Skeleton className="h-[260px] rounded-2lg" />
            <Skeleton className="h-[320px] rounded-2lg" />
          </div>
        )
      ) : (
        <AgHero
          chips={<>
            <HeroChip dot="#5EEAD4">{monthName(report.month)} {report.year}</HeroChip>
            <HeroChip>{fmtInt(report.counts.members)} active members incl. honorary</HeroChip>
          </>}
          title="Anniversaries"
          lead={<>Years of service, joining anniversaries, birthdays and wedding anniversaries at {report.clubName}.</>}
        >
          <HeroTile label="Milestones" value={fmtInt(report.counts.milestones)} sub="5, 10, 15... years" />
          <HeroTile label="Joining Anniversaries" value={fmtInt(report.counts.joiningAnniversaries)} sub={`In ${monthName(report.month)}`} />
          <HeroTile label="Birthdays" value={fmtInt(report.counts.birthdays)} sub={`In ${monthName(report.month)}`} />
          <HeroTile label="Wedding Anniversaries" value={fmtInt(report.counts.weddingAnniversaries)} sub={`In ${monthName(report.month)}`} />
        </AgHero>
      )}

      {/* One toolbar: period and view on the left, print and export on the right. */}
      <div className="flex flex-wrap items-end gap-3">
        <Select label="Month" className="w-40" selectedKey={period?.month ?? null} isDisabled={!period}
          onSelectionChange={(k) => period && k != null && setPeriod({ ...period, month: Number(k) })}>
          {Array.from({ length: 12 }, (_, i) => <SelectItem key={i + 1} id={i + 1}>{monthName(i + 1)}</SelectItem>)}
        </Select>
        <Select label="Year" className="w-32" selectedKey={period?.year ?? null} isDisabled={!period}
          onSelectionChange={(k) => period && k != null && setPeriod({ ...period, year: Number(k) })}>
          {years.map((y) => <SelectItem key={y} id={y}>{String(y)}</SelectItem>)}
        </Select>
        <Select label="Table shows" className="w-60" selectedKey={view} onSelectionChange={(k) => k != null && setView(k as View)}>
          <SelectItem id="month">Occasions this month</SelectItem>
          <SelectItem id="all">All members (years of service)</SelectItem>
        </Select>
        <div className="flex gap-2 sm:ms-auto">
          <Button variant="secondary" leadingIcon={RiPrinterLine} disabled={!report || busy} onClick={print}>Print</Button>
          <Button variant="secondary" leadingIcon={RiDownloadLine} disabled={!report || busy} onClick={exportCsv}>Export CSV</Button>
        </div>
      </div>

      {error && <AgError message={error} />}

      {report && (
        <>
          <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-3">
            <AgCard className="xl:col-span-2">
              <AgSectionHead title={`${monthName(report.month)} at a glance`} hint={`${fmtInt(occasions.length)} occasion${occasions.length === 1 ? "" : "s"}, by date`} />
              {occasions.length === 0 ? (
                <p className="m-0 py-8 text-center text-body-regular text-text-secondary">
                  No joining anniversaries, birthdays or wedding anniversaries in {monthName(report.month)}.
                </p>
              ) : (
                <ul className="m-0 max-h-[420px] list-none overflow-y-auto p-0">
                  {occasions.map((o) => (
                    <li key={o.key} className="flex items-center gap-3 border-t border-separator-border py-3 first:border-t-0 first:pt-0">
                      <span className="inline-flex w-12 shrink-0 flex-col items-center rounded-2lg bg-background-secondary-default py-1">
                        <span className="text-body-semibold leading-none tabular-nums text-text-primary">{o.day}</span>
                        <span className="mt-0.5 text-caption-1-medium text-text-secondary">{monthShort}</span>
                      </span>
                      <p className="m-0 min-w-0 flex-1 truncate text-body-medium text-text-primary">{o.name}</p>
                      <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                        {o.milestone && <AgPill tone="warn">Milestone</AgPill>}
                        <Chip variant="caption" color={o.color}>{o.kind}</Chip>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </AgCard>

            <AgCard>
              <AgSectionHead title="Years of service" hint={`${fmtInt(withService.length)} members with a joining date`} />
              {withService.length === 0 ? (
                <p className="m-0 py-8 text-center text-body-regular text-text-secondary">No joining dates recorded yet.</p>
              ) : (
                <ul className="m-0 flex list-none flex-col gap-4 p-0">
                  {bands.map((b) => (
                    <li key={b.label} className="flex flex-col gap-1.5">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="text-body-medium text-text-primary">{b.label}</span>
                        <span className="text-body-semibold tabular-nums text-text-primary">{fmtInt(b.count)}</span>
                      </div>
                      <AgProgress value={(b.count / withService.length) * 100} label={`${b.label}: ${b.count} of ${withService.length} members`} />
                    </li>
                  ))}
                </ul>
              )}
            </AgCard>
          </div>

          <AgCard>
            <AgSectionHead
              title={view === "month" ? "Occasions this month" : "All members"}
              hint={view === "month" ? "Members with an occasion in the month, as printed and exported" : "Every active member with years of service"}
            />
            <div className={stackOnMobile}><AgTable label="Anniversaries">
              <thead>
                <tr>
                  <th scope="col" className={agTh}>Member</th>
                  <th scope="col" className={agTh}>Joined</th>
                  <th scope="col" className={cx(agTh, "text-end")}>Years of service</th>
                  <th scope="col" className={agTh}>Joining anniversary</th>
                  <th scope="col" className={agTh}>Birthday</th>
                  <th scope="col" className={agTh}>Wedding anniversary</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.memberId}>
                    <td className={cx(agTd, "whitespace-nowrap text-body-semibold")}>{r.memberName}</td>
                    <td className={cx(agTd, "whitespace-nowrap text-text-secondary")}>{fmtDate(r.joinedDate)}</td>
                    <td className={cx(agTd, "text-end tabular-nums")}>{r.yearsOfService ?? "–"}</td>
                    <td className={cx(agTd, "whitespace-nowrap")}>
                      {r.joinAnniversaryDay ? (
                        <span className="inline-flex items-center gap-2">
                          {r.joinAnniversaryDay} {monthName(report.month)}: {r.anniversaryYears} years
                          {r.milestone && <AgPill tone="warn">Milestone</AgPill>}
                        </span>
                      ) : "–"}
                    </td>
                    <td className={cx(agTd, "whitespace-nowrap text-text-secondary")}>{r.birthdayDay ? `${r.birthdayDay} ${monthName(report.month)}` : "–"}</td>
                    <td className={cx(agTd, "whitespace-nowrap text-text-secondary")}>{r.weddingAnniversaryDay ? `${r.weddingAnniversaryDay} ${monthName(report.month)}` : "–"}</td>
                  </tr>
                ))}
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={6} className={cx(agTd, "py-8 text-center text-text-secondary")}>
                      {view === "month"
                        ? `No joining anniversaries, birthdays or wedding anniversaries in ${monthName(report.month)}.`
                        : "The club has no active members."}
                    </td>
                  </tr>
                )}
              </tbody>
            </AgTable></div>
          </AgCard>
        </>
      )}
    </div>
  );
}
