"use client";

// Settings > Club admin limit (owner decision 2026-11-19): the most active Club Admins one club may have (default 3),
// and the clubs that already hold more. Those clubs are left as they are for the owner to decide; they only cannot
// add another admin until they are under the limit. SuperAdmins and district roles are not counted.

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import ProtectedRoute from "@/components/ProtectedRoute";
import HeroTabs from "@/components/ag/HeroTabs";
import { CLUBS_TABS } from "@/components/superadmin/superAdminNav";
import { AgHero, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { AgCard, AgPage, AgPill, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { Button as BButton } from "@/components/base/buttons/button";
import { SkeletonText } from "@/components/base/skeleton/skeleton";
import { Input } from "@/app/settings/_ag/agUiCompat";
import { fmtInt } from "@/components/dashboard/formatters";
import { cx } from "@/utils/cx";
import ErrorAlert from "@/components/ErrorAlert";
import {
  getClubAdminLimit, setClubAdminLimit, getClubAdminLimitReport,
  type ClubAdminLimitSetting, type ClubOverAdminLimit,
} from "@/services/api";

type ApiError = { response?: { data?: { message?: string } } };
const messageOf = (e: unknown, fallback: string) => (e as ApiError)?.response?.data?.message || fallback;

export default function ClubAdminLimitPage() {
  const { isSuperAdmin } = useAuth();
  const [setting, setSetting] = useState<ClubAdminLimitSetting | null>(null);
  const [draft, setDraft] = useState("");
  const [clubs, setClubs] = useState<ClubOverAdminLimit[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setClubs(null);
    getClubAdminLimit()
      .then((s) => { setSetting(s); setDraft(String(s.max)); })
      .catch((e) => setError(messageOf(e, "Could not load the limit.")));
    getClubAdminLimitReport()
      .then((r) => setClubs(r.clubs))
      .catch((e) => { setError(messageOf(e, "Could not load the report.")); setClubs([]); });
  }, []);
  useEffect(() => { if (isSuperAdmin) load(); }, [isSuperAdmin, load]);

  const save = async () => {
    const max = Number(draft);
    if (!Number.isInteger(max) || max < 1 || max > 50) { setError("Enter a whole number from 1 to 50."); return; }
    setBusy(true);
    setSaved(false);
    try { await setClubAdminLimit(max); setSaved(true); load(); }
    catch (e) { setError(messageOf(e, "Could not save the limit.")); }
    finally { setBusy(false); }
  };

  if (!isSuperAdmin) {
    return <ProtectedRoute><p className="py-20 text-center">Only Super Admin can manage the club admin limit.</p></ProtectedRoute>;
  }
  const max = setting?.max ?? 0;
  const extra = clubs && setting ? clubs.reduce((n, c) => n + Math.max(0, c.adminCount - max), 0) : null;
  return (
    <ProtectedRoute>
      <AgPage>
        <AgHero
          tabs={<HeroTabs tabs={CLUBS_TABS} label="Clubs" />}
          swapKey="club-admin-limit"
          title="Club admin limit"
          lead="The most active Club Admins one club may have. Super Admins and district roles are not counted."
        >
          <HeroTile label="Limit per club" value={setting ? fmtInt(setting.max) : "–"} sub={setting ? (setting.isDefault ? "The default" : `Default is ${setting.defaultMax}`) : undefined} />
          <HeroTile label="Clubs over the limit" value={clubs ? fmtInt(clubs.length) : "–"} sub="Cannot add another admin" />
          <HeroTile label="Admins above the limit" value={extra === null ? "–" : fmtInt(extra)} sub="Across those clubs" />
        </AgHero>

        <AgCard ariaLabel="Clubs over the limit">
          {/* One line (owner 8 Dec): the list's heading on the left, the limit on the right. */}
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="m-0 me-auto text-title-3-semibold text-text-primary">Clubs over the limit</h2>
            <label htmlFor="club-admin-max" className="text-body-medium text-text-secondary">Limit per club</label>
            {setting === null ? <SkeletonText lines={1} className="w-40" /> : (<>
              <Input id="club-admin-max" type="number" min={1} max={50} className="w-20"
                value={draft} onChange={(e) => { setDraft(e.target.value); setSaved(false); }} />
              <span className="text-body-regular text-text-secondary">
                {saved ? "Saved." : setting.isDefault ? `Default (${setting.defaultMax}).` : `Default is ${setting.defaultMax}.`}
              </span>
              <BButton size="small" disabled={busy || draft === String(setting.max)} onClick={save}>Save limit</BButton>
            </>)}
          </div>
          <div className="mb-4" />
          {clubs === null ? <SkeletonText lines={4} /> : clubs.length === 0 ? (
            <p className="m-0 text-body-regular text-text-secondary">No club has more Club Admins than the limit.</p>
          ) : (
            <AgTable label="Clubs over the limit">
              <thead>
                <tr>
                  <th scope="col" className={agTh}>Club</th>
                  <th scope="col" className={agTh}>District</th>
                  <th scope="col" className={cx(agTh, "text-end")}>Admins</th>
                  <th scope="col" className={agTh}>Names</th>
                </tr>
              </thead>
              <tbody>
                {clubs.map((c) => (
                  <tr key={c.clubId}>
                    <th scope="row" className={cx(agTd, "text-start text-body-semibold")}>{c.clubName}</th>
                    <td className={agTd}>{c.districtNumber ?? ""}</td>
                    <td className={cx(agTd, "whitespace-nowrap text-end tabular-nums")}>
                      {fmtInt(c.adminCount)} {setting && c.adminCount > max && <AgPill tone="warn">{fmtInt(c.adminCount - max)} over</AgPill>}
                    </td>
                    <td className={agTd}>{c.admins.map((a) => a.name).join(", ")}</td>
                  </tr>
                ))}
              </tbody>
            </AgTable>
          )}
        </AgCard>
        <ErrorAlert open={!!error} title="Error" description={error || ""} onOk={() => setError(null)} />
      </AgPage>
    </ProtectedRoute>
  );
}
