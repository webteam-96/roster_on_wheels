"use client";

/**
 * Club Admin Dashboard › Grants (flagged module "grants"). A club whose district runs grants on ROW applies to the
 * district's open cycle and follows its applications; a club whose district is not on ROW (light mode) records
 * only a grant amount and a report date on its own projects.
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "@/lib/curtainRouter";
import { RiAddLine, RiSaveLine } from "@remixicon/react";
import { Button, ButtonLink } from "@/components/base/buttons/button";
import { Input, InputBase, TextField } from "@/components/base/input/input";
import { Select, SelectItem } from "@/components/base/select/select";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { SpinnerGlyph } from "@/components/base/spinner/spinner";
import { AgCard, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { FieldInput } from "../volunteers/boardFields";
import ErrorAlert from "@/components/ErrorAlert";
import { StatusBadge } from "@/components/grants/GrantParts";
import { useAuth } from "@/contexts/AuthContext";
import { useFormat } from "@/hooks/useFormat";
import { createGrantApplication, getClubGrants, getGrantLightProjects, getRotaryYears, saveGrantLight } from "@/services/api";
import { dayInput } from "@/lib/grants";
import type { GrantClubOverview, GrantCycle, GrantLightProject } from "@/types/grants";
import type { RotaryYear } from "@/types/rotaryYear";


const message = (err: any, fallback: string) => err?.response?.data?.message || fallback;

export default function ClubGrantsPage() {
  const { selectedClubId: clubId } = useAuth();
  const [data, setData] = useState<GrantClubOverview | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!clubId) return;
    setData(null);
    getClubGrants(clubId).then(setData).catch((err) => setError(message(err, "Could not load grants.")));
  }, [clubId]);

  if (!clubId) return <p className="m-0 text-body-regular text-text-secondary">Choose a club first.</p>;

  return (
    <div className="flex flex-col gap-6">
      {data && !data.lightMode && (
        <AgHero
          chips={<><HeroChip dot="#4ADE80">District grants on ROW</HeroChip>{data.requireQualification && <HeroChip>Qualification required</HeroChip>}</>}
          title="Grants"
          lead="Apply for your district's grants and follow each application to the final report."
        >
          <HeroTile label="Open cycles" value={data.cycles.filter((c) => c.status === "open").length} sub="Taking applications now" />
          <HeroTile label="Applications" value={data.applications.length} sub="All years" />
          <HeroTile label="Qualified years" value={data.qualifications.filter((q) => q.qualified).length} sub={`${data.qualifications.length} recorded by the district`} />
        </AgHero>
      )}

      {!data ? (
        <div className="flex flex-col gap-4" aria-busy="true">
          <Skeleton className="h-28 w-full rounded-2lg" />
          <Skeleton className="h-56 w-full rounded-2lg" />
        </div>
      ) : data.lightMode ? (
        <LightMode clubId={clubId} onError={setError} />
      ) : (
        <>
          <Qualification data={data} />
          <OpenCycles clubId={clubId} cycles={data.cycles.filter((c) => c.status === "open")} onError={setError} />
          <Applications data={data} />
        </>
      )}

      <ErrorAlert open={!!error} title="Could not do that" description={error || ""} onOk={() => setError(null)} />
    </div>
  );
}

function OpenCycles({ clubId, cycles, onError }: { clubId: number; cycles: GrantCycle[]; onError: (m: string) => void }) {
  const fmt = useFormat();
  const router = useRouter();
  const [starting, setStarting] = useState<number | null>(null);
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);

  const start = async (cycle: GrantCycle) => {
    setBusy(true);
    try {
      const { id } = await createGrantApplication(clubId, {
        cycleId: cycle.id, title: title.trim(), description: null, location: null, startDate: null, endDate: null,
        beneficiaries: null, amountRequested: 0, rulesAccepted: false, lines: [], members: [],
      });
      router.push(`/club-admin-dashboard/grants/${id}`);
    } catch (err) {
      onError(message(err, "Could not start the application."));
      setBusy(false);
    }
  };

  if (cycles.length === 0) {
    return <AgCard className="text-body-regular text-text-secondary">Your district has no grant cycle open for applications right now.</AgCard>;
  }
  return (
    <section className="flex flex-col gap-3">
      <h3 className="m-0 text-headline-semibold text-text-primary">Open for applications</h3>
      {cycles.map((c) => (
        <AgCard key={c.id} as="div" className="flex flex-col gap-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="m-0 text-body-semibold text-text-primary">District grants {c.yearLabel}</p>
                <p className="m-0 text-body-regular text-text-secondary">
                  {c.closesOn ? `Applications close on ${fmt.date(c.closesOn)}. ` : ""}
                  {c.maxRequest != null ? `Up to ${fmt.money(c.maxRequest)} per application. ` : ""}
                  {c.minQualifiedMembers > 0 ? `At least ${c.minQualifiedMembers} qualified members. ` : ""}
                  {c.reportDueOn ? `Final report due ${fmt.date(c.reportDueOn)}.` : ""}
                </p>
              </div>
              {starting !== c.id && (
                <Button leadingIcon={RiAddLine} onClick={() => { setStarting(c.id); setTitle(""); }}>
                  Start an application
                </Button>
              )}
            </div>
            {c.rules && <p className="m-0 whitespace-pre-line text-body-regular text-text-primary">{c.rules}</p>}
            {starting === c.id && (
              <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); start(c); }}>
                <Input className="min-w-[16rem] flex-1" label="Project title" maxLength={200} isRequired autoFocus value={title} onChange={setTitle} />
                <Button type="submit" disabled={busy || !title.trim()}>
                  {busy && <SpinnerGlyph size="xs" className="me-1.5 text-current" />}Create draft
                </Button>
                <Button type="button" variant="secondary" onClick={() => setStarting(null)}>Cancel</Button>
              </form>
            )}
        </AgCard>
      ))}
    </section>
  );
}

function Applications({ data }: { data: GrantClubOverview }) {
  const fmt = useFormat();
  return (
    <section className="flex flex-col gap-3">
      <h3 className="m-0 text-headline-semibold text-text-primary">Your applications</h3>
      {data.applications.length === 0 ? (
        <AgCard className="text-body-regular text-text-secondary">The club has no grant applications yet.</AgCard>
      ) : (
        <AgTable label="Your applications">
          <thead>
            <tr>
              <th className={agTh}>Project</th>
              <th className={agTh}>Year</th>
              <th className={agTh}>Status</th>
              <th className={`${agTh} text-end`}>Requested</th>
              <th className={`${agTh} text-end`}>Approved</th>
              <th className={`${agTh} text-end`}>Paid</th>
              <th className={agTh}>Updated</th>
            </tr>
          </thead>
          <tbody>
            {data.applications.map((a) => (
              <tr key={a.id}>
                <td className={agTd}><Link href={`/club-admin-dashboard/grants/${a.id}`} className="rounded-sm text-body-semibold text-accent-500 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-border-focus-ring">{a.title}</Link></td>
                <td className={agTd}>{a.yearLabel}</td>
                <td className={agTd}><StatusBadge status={a.status} /></td>
                <td className={`${agTd} text-end tabular-nums`}>{fmt.money(a.amountRequested)}</td>
                <td className={`${agTd} text-end tabular-nums`}>{a.amountApproved != null ? fmt.money(a.amountApproved) : ""}</td>
                <td className={`${agTd} text-end tabular-nums`}>{a.paid ? fmt.money(a.paid) : ""}</td>
                <td className={agTd}>{fmt.date(a.updatedAt)}</td>
              </tr>
            ))}
          </tbody>
        </AgTable>
      )}
    </section>
  );
}

/** Light mode: grant amount and report date on each of the club's projects of the chosen year. */
function LightMode({ clubId, onError }: { clubId: number; onError: (m: string) => void }) {
  const [years, setYears] = useState<RotaryYear[]>([]);
  const [yearId, setYearId] = useState<number | null>(null);
  const [projects, setProjects] = useState<GrantLightProject[] | null>(null);
  const [edits, setEdits] = useState<Record<number, { amount: string; date: string }>>({});
  const [savingId, setSavingId] = useState<number | null>(null);
  const [savedId, setSavedId] = useState<number | null>(null);

  useEffect(() => {
    getRotaryYears()
      .then((ys) => {
        const sorted = [...ys].sort((a, b) => b.startDate.localeCompare(a.startDate));
        setYears(sorted);
        setYearId(sorted.find((y) => y.isCurrent)?.id ?? sorted[0]?.id ?? null);
      })
      .catch(() => onError("Could not load the Rotary years."));
  }, [onError]);

  useEffect(() => {
    if (!yearId) return;
    setProjects(null);
    getGrantLightProjects(clubId, yearId)
      .then((ps) => {
        setProjects(ps);
        setEdits(Object.fromEntries(ps.map((p) => [p.projectId, { amount: p.grantAmount?.toString() ?? "", date: dayInput(p.reportDate) }])));
      })
      .catch((err) => { setProjects([]); onError(message(err, "Could not load the projects.")); });
  }, [clubId, yearId, onError]);

  const fmt = useFormat();
  const yearLabel = years.find((y) => y.id === yearId)?.yearLabel ?? "";
  const withGrant = (projects ?? []).filter((p) => Number(edits[p.projectId]?.amount) > 0);
  const granted = withGrant.reduce((n, p) => n + Number(edits[p.projectId].amount), 0);
  const reported = (projects ?? []).filter((p) => edits[p.projectId]?.date).length;

  const save = async (p: GrantLightProject) => {
    const e = edits[p.projectId];
    setSavingId(p.projectId);
    setSavedId(null);
    try {
      await saveGrantLight(clubId, yearId!, p.projectId, { grantAmount: e.amount === "" ? null : Number(e.amount), reportDate: e.date || null });
      setSavedId(p.projectId);
    } catch (err) {
      onError(message(err, "Could not save."));
    } finally {
      setSavingId(null);
    }
  };

  return (
    <section className="flex flex-col gap-6">
      <AgHero
        chips={<>{yearLabel && <HeroChip dot="#4ADE80">RY {yearLabel}</HeroChip>}<HeroChip>Grants recorded per project</HeroChip></>}
        title="Grants"
        lead="Your district does not run its grants on ROW. Record each district grant on the project it funds."
        action={
          <Select aria-label="Rotary year" className="w-40" selectedKey={yearId} onSelectionChange={(k) => { if (k != null) setYearId(Number(k)); }}>
            {years.map((y) => <SelectItem key={y.id} id={y.id}>{y.yearLabel}</SelectItem>)}
          </Select>
        }
      >
        <HeroTile label="Projects this year" value={projects ? projects.length : "-"} sub="Any project can carry a grant" />
        <HeroTile label="Projects with a grant" value={projects ? withGrant.length : "-"} sub={projects?.length ? `${Math.round((withGrant.length / projects.length) * 100)}% of projects` : "None yet"} />
        <HeroTile label="Grant amount" value={projects ? fmt.money(granted) : "-"} sub="Total entered below" />
        <HeroTile label="Reports dated" value={projects ? reported : "-"} sub="Projects with a report date" />
      </AgHero>
      {projects === null ? (
        <Skeleton className="h-56 w-full rounded-2lg" />
      ) : projects.length === 0 ? (
        <AgCard>
          <AgSectionHead title="No projects in this year" hint="Grants are recorded on the project they fund. Add the club's service projects for this year first, then enter each grant amount and its report date here." />
          <ButtonLink href="/club-admin-dashboard/service-projects-and-public-image" variant="secondary">Open Service Projects</ButtonLink>
        </AgCard>
      ) : (
        <AgTable label="Grant amount and report date per project">
              <thead>
                <tr>
                  <th className={agTh}>Project</th>
                  <th className={agTh}>Grant amount</th>
                  <th className={agTh}>Report date</th>
                  <th className={agTh} aria-label="Save" />
                </tr>
              </thead>
              <tbody>
                {projects.map((p) => {
                  const e = edits[p.projectId] ?? { amount: "", date: "" };
                  const set = (patch: Partial<typeof e>) => setEdits((all) => ({ ...all, [p.projectId]: { ...e, ...patch } }));
                  return (
                    <tr key={p.projectId}>
                      <td className={agTd}>{p.title}{p.projectDate ? <span className="block text-caption-1-medium text-text-secondary">{dayInput(p.projectDate)}</span> : null}</td>
                      <td className={agTd}>
                        <TextField aria-label={`Grant amount for ${p.title}`} type="number" className="w-36" value={e.amount} onChange={(v) => set({ amount: v })}>
                          <InputBase min={0} step="0.01" />
                        </TextField>
                      </td>
                      <td className={agTd}>
                        <FieldInput aria-label={`Report date for ${p.title}`} type="date" className="w-48" value={e.date} onChange={(v) => set({ date: v })} />
                      </td>
                      <td className={`${agTd} text-end`}>
                        <Button size="small" variant="secondary" leadingIcon={savingId === p.projectId ? undefined : RiSaveLine} disabled={savingId === p.projectId} onClick={() => save(p)}>
                          {savingId === p.projectId && <SpinnerGlyph size="xs" className="me-1 text-current" />}
                          {savedId === p.projectId ? "Saved" : "Save"}
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
        </AgTable>
      )}
    </section>
  );
}

/** The club's grant qualification per Rotary year, recorded by the district. Submitting needs a current one. */
function Qualification({ data }: { data: GrantClubOverview }) {
  const fmt = useFormat();
  const years = data.cycles.filter((c) => c.status === "open").map((c) => c.yearId);
  const missing = years.filter((y) => !data.qualifications.some((q) => q.yearId === y));
  if (data.qualifications.length === 0 && missing.length === 0) return null;
  return (
    <AgCard className="flex flex-col gap-2">
        <h3 className="m-0 text-headline-semibold text-text-primary">Grant qualification</h3>
        {missing.length > 0 && (
          <p className="m-0 text-body-regular text-status-orange-text" role="status">
            The club is not qualified for {data.cycles.filter((c) => missing.includes(c.yearId)).map((c) => c.yearLabel).join(", ")} yet.{" "}
            {data.requireQualification
              ? "Applications cannot be submitted until the district records the signed MOU and the officer training."
              : "You can still submit, but the district expects the signed MOU and the officer training."}
          </p>
        )}
        <ul className="m-0 list-none p-0 text-body-regular text-text-primary">
          {data.qualifications.map((q) => (
            <li key={q.yearId} className="border-t border-separator-border py-2 first:border-t-0">
              <span className="text-body-semibold">{q.yearLabel}: {q.qualified ? "Qualified" : "Not qualified"}</span>
              <span className="block text-caption-1-medium text-text-secondary">
                {[
                  q.mouSignedOn && `MOU signed ${fmt.date(q.mouSignedOn)}`,
                  q.trainingOn && `training ${fmt.date(q.trainingOn)}`,
                  q.expiresOn && `expires ${fmt.date(q.expiresOn)}`,
                  q.members.length > 0 && `${q.members.length} trained members: ${q.members.map((m) => m.memberName).filter(Boolean).join(", ")}`,
                ].filter(Boolean).join(", ")}
              </span>
              {q.problem && <span className="block text-caption-1-medium text-status-orange-text">{q.problem}</span>}
            </li>
          ))}
        </ul>
    </AgCard>
  );
}
