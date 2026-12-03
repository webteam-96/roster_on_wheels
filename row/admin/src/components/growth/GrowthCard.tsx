"use client";

// Club membership growth for the Rotary year (spec B.4 #34): target, members joined and left, net growth, and the
// prospect pipeline by stage. Shown on the club dashboard while the contacts_growth feature is on.

import { useCallback, useEffect, useState } from "react";
import { getClubGrowth, setClubGrowthTarget, type ClubGrowth } from "@/services/api";
import { useFeatureOn } from "@/components/FeatureGate";
import { CONTACTS_FEATURE, errorText, label } from "@/lib/contacts";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { Button, ButtonLink } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { Chip } from "@/components/base/badges/chip";
import { AgCard, AgProgress, AgSectionHead } from "@/components/ag/AgUi";

export function Figure({ title, value }: { title: string; value: string | number }) {
  return (
    <div className="rounded-lg border border-slate-200 px-3 py-2">
      <p className="text-xs text-slate-500">{title}</p>
      <p className="text-lg font-semibold tabular-nums text-slate-800">{value}</p>
    </div>
  );
}

export function StageChips({ stages }: { stages: { stage: string; count: number }[] }) {
  return (
    <div className="flex flex-wrap gap-2">
      {stages.map((s) => (
        <span key={s.stage} className="rounded-md border border-slate-200 px-2 py-1 text-xs">
          <span className="text-slate-500">{label(s.stage)}</span> <span className="font-semibold tabular-nums text-slate-800">{s.count}</span>
        </span>
      ))}
    </div>
  );
}

export function ProgressBar({ percent }: { percent: number }) {
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full bg-azure" style={{ width: `${Math.max(0, Math.min(100, percent))}%` }} />
    </div>
  );
}

const signed = (n: number) => (n > 0 ? `+${n}` : String(n));

// Last answer per club and year, so going back to the dashboard shows the card at once (owner 3 Dec: no reloading look).
const growthCache = new Map<string, ClubGrowth | null>();

export default function GrowthCard({ clubId, yearId, canManage }: { clubId: number; yearId?: number | null; canManage: boolean }) {
  const on = useFeatureOn(CONTACTS_FEATURE);
  const cacheKey = `${clubId}:${yearId ?? ""}`;
  const [growth, setGrowth] = useState<ClubGrowth | null | undefined>(() => growthCache.get(cacheKey)); // undefined = loading, null = unavailable
  const [target, setTarget] = useState<string | null>(null); // the edit box, open when not null
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    const key = `${clubId}:${yearId ?? ""}`;
    getClubGrowth(clubId, yearId)
      .then((g) => { growthCache.set(key, g); setGrowth(g); })
      .catch(() => { growthCache.set(key, null); setGrowth(null); });
  }, [clubId, yearId]);
  useEffect(() => { if (on && clubId) load(); }, [on, clubId, load]);

  if (!on || growth === null) return null;
  if (growth === undefined) {
    return <Skeleton className="h-[220px] rounded-2lg" />;
  }

  const save = async () => {
    const n = Number(target);
    if (!Number.isInteger(n) || n < 0 || n > 1000) { setError("Enter a whole number from 0 to 1000."); return; }
    try { await setClubGrowthTarget(clubId, growth.yearId, n); setTarget(null); setError(null); load(); }
    catch (e) { setError(errorText(e, "Could not save the target.")); }
  };
  const prospects = growth.prospectsByStage.reduce((n, s) => n + s.count, 0);

  // Club admin overview card, AG design (3 Dec): net growth against the target on the left, the prospect pipeline right.
  return (
    <AgCard>
      <AgSectionHead
        title="Membership growth"
        hint={`RY ${growth.yearLabel}: members who joined minus members who left, against the club target`}
        action={
          <div className="flex flex-wrap gap-2">
            <ButtonLink href="/club-admin-dashboard/contacts" variant="secondary" size="small">Contacts and invites</ButtonLink>
            <ButtonLink href={`/clubs/${clubId}/rotary-network/potential-members/v2`} variant="secondary" size="small">Prospects</ButtonLink>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[3fr_2fr]">
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="text-display-4-medium tabular-nums text-text-primary">{signed(growth.netGrowth)}</span>
            <span className="text-body-medium text-text-secondary">
              net growth{growth.target !== null ? ` of a ${growth.target} member target` : ", no target set"}
            </span>
          </div>
          {growth.progressPercent !== null && (
            <div className="flex flex-col gap-1.5">
              <AgProgress value={growth.progressPercent} label="Net growth against the target" />
              <span className="text-caption-1-medium tabular-nums text-text-secondary">{growth.progressPercent}% of the target</span>
            </div>
          )}
          <dl className="m-0 grid grid-cols-3 overflow-hidden rounded-2lg border border-separator-border">
            {[["Target", growth.target ?? "Not set"], ["Joined", growth.joined], ["Left", growth.terminated]].map(([t, v], i) => (
              <div key={t} className={`min-w-0 px-4 py-3 ${i > 0 ? "border-s border-separator-border" : ""}`}>
                <dt className="text-caption-1-medium text-text-secondary">{t}</dt>
                <dd className="m-0 mt-0.5 truncate text-headline-semibold tabular-nums text-text-primary">{v}</dd>
              </div>
            ))}
          </dl>

          {canManage && (target === null ? (
            <div>
              <Button variant="ghost" size="small" onClick={() => setTarget(String(growth.target ?? ""))}>
                {growth.target === null ? "Set the growth target" : "Change the target"}
              </Button>
            </div>
          ) : (
            <div className="flex flex-wrap items-end gap-2">
              <Input label="Net new members this year" type="number" value={target} onChange={setTarget} className="w-56"
                isInvalid={!!error} hint={error ?? "A whole number from 0 to 1000"} />
              <Button size="small" onClick={save}>Save</Button>
              <Button size="small" variant="ghost" onClick={() => { setTarget(null); setError(null); }}>Cancel</Button>
            </div>
          ))}
        </div>

        <div className="min-w-0 lg:border-s lg:border-separator-border lg:ps-6">
          <div className="mb-3 flex items-baseline justify-between gap-3">
            <h3 className="m-0 text-body-semibold text-text-primary">Prospects by stage</h3>
            <Chip variant="subtle" color="gray">Total <span className="ms-1 tabular-nums">{prospects}</span></Chip>
          </div>
          {growth.prospectsByStage.length === 0 || prospects === 0 ? (
            <p className="m-0 text-body-regular text-text-secondary">No prospects yet. Add them from Contacts and invites or Prospects.</p>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-3 p-0">
              {growth.prospectsByStage.map((st) => (
                <li key={st.stage} className="flex flex-col gap-1.5">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="truncate text-body-medium text-text-primary">{label(st.stage)}</span>
                    <span className="text-body-semibold tabular-nums text-text-primary">{st.count}</span>
                  </div>
                  <AgProgress value={(st.count / prospects) * 100} tone="navy" label={`${label(st.stage)}: ${st.count} of ${prospects} prospects`} />
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </AgCard>
  );
}
