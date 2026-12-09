"use client";


import HeroTabs from "@/components/ag/HeroTabs";
import { SETUP_TABS } from "@/components/superadmin/superAdminNav";
import { AgCard, AgSectionHead } from "@/components/ag/AgUi";
import { SaEmpty, SaHeader } from "@/app/settings/_ag/SaParts";
import { Button as BButton } from "@/components/base/buttons/button";
import { Select, SelectItem } from "@/components/base/select/select";
import { Chip } from "@/components/base/badges/chip";
import { SkeletonText } from "@/components/base/skeleton/skeleton";
import { fmtInt } from "@/components/dashboard/formatters";
import { RiBuilding2Line, RiSave3Line } from "@remixicon/react";
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  applyTenantEdition, getDistricts, getEditions, getTenant, setTenant,
  type Edition, type TenantDetail, type TenantSubscription,
} from "@/services/api";
import type { DistrictListItem } from "@/types/district";
import { useAuth } from "@/contexts/AuthContext";
import { Input } from "@/app/settings/_ag/agUiCompat";
import { Label } from "@/app/settings/_ag/agUiCompat";
import { Checkbox } from "@/app/settings/_ag/agUiCompat";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import { Loader2 } from "@/components/icons";
import ProtectedRoute from "@/components/ProtectedRoute";
import { useFeatureLoadedOn } from "@/components/FeatureGate";
import TenantPlanningCard from "@/components/planning/TenantPlanningCard";

// Super Admin > Tenants (ROW Wave 1, build spec items 1 and 5): a district's subscription, its planning state,
// and applying its editions (switches district and club modules on or off; no module data is deleted).
const EMPTY: TenantSubscription = {
  editionCode: "district", memberBand: null, termStart: null, termEnd: null, state: "live", region: null,
  bridgeStart: null, bridgeEnd: null, setupFeeWaived: false, platformFeePct: null, platformFeeFixed: null, feeWaiverUntil: null,
};
// API dates come back as ISO date-times; the date input wants yyyy-mm-dd. Empty must stay null (the API rejects "").
const day = (v: string | null) => (v ? v.slice(0, 10) : null);

export default function TenantsPage() {
  const { isSuperAdmin } = useAuth();
  const [districts, setDistricts] = useState<DistrictListItem[]>([]);
  const [editions, setEditions] = useState<Edition[]>([]);
  const [districtId, setDistrictId] = useState<number | null>(null);
  const [detail, setDetail] = useState<TenantDetail | null>(null);
  const [form, setForm] = useState<TenantSubscription>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [confirmApply, setConfirmApply] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const planningOn = useFeatureLoadedOn("planning_mode");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!isSuperAdmin) return;
    // shortcut: loads the first 500 districts, add search when ROW passes that.
    Promise.all([getDistricts(1, 500), getEditions()])
      .then(([d, e]) => {
        setDistricts(d.items);
        setEditions(e);
        if (d.items[0]) setDistrictId(d.items[0].id);
      })
      .catch(() => setErrorMessage("Could not load districts."))
      .finally(() => setLoading(false));
  }, [isSuperAdmin]);

  useEffect(() => {
    if (districtId == null) return;
    setDetail(null);
    setConfirmApply(false);
    getTenant(districtId)
      .then((t) => {
        setDetail(t);
        setForm(t.subscription ? { ...t.subscription, termStart: day(t.subscription.termStart), termEnd: day(t.subscription.termEnd),
          bridgeStart: day(t.subscription.bridgeStart), bridgeEnd: day(t.subscription.bridgeEnd), feeWaiverUntil: day(t.subscription.feeWaiverUntil) } : EMPTY);
      })
      .catch(() => setErrorMessage("Could not load this district's subscription."));
  }, [districtId, reloadKey]);

  const set = <K extends keyof TenantSubscription>(k: K, v: TenantSubscription[K]) => setForm((f) => ({ ...f, [k]: v }));
  const orNull = (v: string) => (v === "" ? null : v);

  async function save() {
    if (districtId == null) return;
    setBusy(true);
    try {
      const r = await setTenant(districtId, { ...form, region: form.region || null });
      setDetail(await getTenant(districtId));
      setSuccessMessage(`Subscription saved. ${r.clubsProvisioned} new club(s) provisioned.`);
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || "Could not save the subscription.");
    } finally {
      setBusy(false);
    }
  }

  async function apply() {
    if (districtId == null) return;
    setBusy(true);
    setConfirmApply(false);
    try {
      const r = await applyTenantEdition(districtId);
      setSuccessMessage(`Edition applied. District: ${r.districtOn} on, ${r.districtOff} off. Clubs: ${r.clubOn} on, ${r.clubOff} off.`);
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || "Could not apply the edition.");
    } finally {
      setBusy(false);
    }
  }

  if (!isSuperAdmin) {
    return (
      <ProtectedRoute>
        <div className="flex flex-col items-center justify-center py-20">
          <h3 className="m-0 text-headline-medium text-text-primary">Access Denied</h3>
          <p className="text-text-secondary mt-2">Only SuperAdmin can access settings.</p>
        </div>
      </ProtectedRoute>
    );
  }

  const dateField = (k: "termStart" | "termEnd" | "bridgeStart" | "bridgeEnd" | "feeWaiverUntil", label: string) => (
    <div className="space-y-1">
      <Label htmlFor={k}>{label}</Label>
      <Input id={k} type="date" value={form[k] ?? ""} onChange={(e) => set(k, orNull(e.target.value))} />
    </div>
  );

  return (
    <ProtectedRoute>
      <div className="flex w-full flex-col gap-6">
        <SaHeader tabs={<HeroTabs tabs={SETUP_TABS} label="Setup" />} swapKey="tenants" title="Tenants" lead={<>District subscriptions, planning state and editions. Before a district goes live, share the{" "}
          <Link href="/data-processing-agreement" target="_blank" className="text-text-primary underline underline-offset-2">data processing agreement</Link>{" "}
          with it (a draft that still needs legal review).</>}
          actions={!loading && districts.length > 0 && (
            <div className="w-56">
              <Select aria-label="District" selectedKey={districtId == null ? null : String(districtId)} onSelectionChange={(k) => { if (k != null) setDistrictId(Number(k)); }}>
                {districts.map((d) => <SelectItem key={d.id} id={String(d.id)} textValue={`District ${d.districtNumber}`}>District {d.districtNumber}</SelectItem>)}
              </Select>
            </div>
          )} />

        {loading || (districtId != null && !detail) ? (
          <div className="grid gap-6 lg:grid-cols-3" aria-busy="true">
            <AgCard className="lg:col-span-2"><SkeletonText lines={12} /></AgCard>
            <AgCard><SkeletonText lines={8} /></AgCard>
          </div>
        ) : !detail ? (
          <AgCard><SaEmpty icon={RiBuilding2Line} title="No districts yet" text="Tenants are districts. Add a district first, then set its subscription here." /></AgCard>
        ) : (
          <>
            <div className="grid gap-6 lg:grid-cols-3">
              <AgCard className="lg:col-span-2" ariaLabel="Subscription">
                <AgSectionHead title="Subscription" hint={detail.subscription ? "Edition, term and fees of this district." : "No subscription yet. Saving creates one and provisions every club."}
                  action={detail.subscription ? <Chip variant="caption" color={form.state === "planning" ? "orange" : "lime"}>{form.state === "planning" ? "Planning" : "Live"}</Chip> : <Chip variant="caption" color="gray">Not subscribed</Chip>} />
                <div className="flex flex-col gap-6">
                  <div role="group" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <p className="col-span-full m-0 text-body-medium text-text-tertiary">Plan</p>
                    <Select label="Edition" selectedKey={form.editionCode} onSelectionChange={(k) => { if (k != null) set("editionCode", String(k)); }}>
                      {editions.map((e) => <SelectItem key={e.code} id={e.code}>{e.name}</SelectItem>)}
                    </Select>
                    <Select label="State" selectedKey={form.state} onSelectionChange={(k) => { if (k != null) set("state", String(k) as TenantSubscription["state"]); }}>
                      <SelectItem id="live">Live</SelectItem>
                      <SelectItem id="planning" textValue="Planning (current year read-only)">Planning (current year read-only)</SelectItem>
                    </Select>
                    <Select label="Region" selectedKey={form.region ?? "__none"} onSelectionChange={(k) => set("region", (k == null || k === "__none" ? null : String(k)) as TenantSubscription["region"])}>
                      {[<SelectItem key="__none" id="__none">Not set</SelectItem>, ...["US", "EU", "APAC", "IN"].map((r) => <SelectItem key={r} id={r}>{r}</SelectItem>)]}
                    </Select>
                    <div className="space-y-1">
                      <Label htmlFor="band">Member band</Label>
                      <Input id="band" maxLength={20} value={form.memberBand ?? ""} onChange={(e) => set("memberBand", orNull(e.target.value))} placeholder="1-1500" />
                    </div>
                  </div>
                  <div role="group" className="grid gap-4 border-t border-separator-border pt-5 sm:grid-cols-2 lg:grid-cols-4">
                    <p className="col-span-full m-0 text-body-medium text-text-tertiary">Term</p>
                    {dateField("termStart", "Term start")}
                    {dateField("termEnd", "Term end")}
                    {dateField("bridgeStart", "Bridge start")}
                    {dateField("bridgeEnd", "Bridge end")}
                  </div>
                  <div role="group" className="grid gap-4 border-t border-separator-border pt-5 sm:grid-cols-2 lg:grid-cols-4">
                    <p className="col-span-full m-0 text-body-medium text-text-tertiary">Fees and data</p>
                    <div className="space-y-1">
                      <Label htmlFor="pct">Platform fee (%)</Label>
                      <Input id="pct" type="number" min={0} max={100} step="0.01" value={form.platformFeePct ?? ""}
                        onChange={(e) => set("platformFeePct", e.target.value === "" ? null : Number(e.target.value))} />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="fixed">Platform fee (fixed)</Label>
                      <Input id="fixed" type="number" min={0} step="0.01" value={form.platformFeeFixed ?? ""}
                        onChange={(e) => set("platformFeeFixed", e.target.value === "" ? null : Number(e.target.value))} />
                    </div>
                    {dateField("feeWaiverUntil", "Fee waiver until")}
                    <div className="space-y-1">
                      <Label htmlFor="anon">Anonymise after (months)</Label>
                      <Input id="anon" type="number" min={0} max={240} step={1} value={form.anonymiseAfterMonths ?? ""}
                        onChange={(e) => set("anonymiseAfterMonths", e.target.value === "" ? null : Number(e.target.value))}
                        placeholder="Off" aria-describedby="anon-help" />
                    </div>
                    <p id="anon-help" className="m-0 text-caption-regular text-text-secondary sm:col-span-2 lg:col-span-4">
                      Anonymise removes personal details of terminated members; attendance and payment totals stay. Empty or 0 keeps members.
                    </p>
                    <label className="flex items-center gap-2 text-body-regular text-text-primary sm:col-span-2">
                      <Checkbox checked={form.setupFeeWaived} onCheckedChange={(v) => set("setupFeeWaived", v === true)} />
                      Setup fee waived
                    </label>
                    <div className="space-y-1 sm:col-span-2">
                      <label className="flex flex-wrap items-center gap-2 text-body-regular text-text-primary">
                        <Checkbox checked={form.autoRenew !== false} onCheckedChange={(v) => set("autoRenew", v === true)} />
                        Renews automatically at term end
                      </label>
                      {detail.subscription && (detail.subscription.renewalNoticeFor || (detail.subscription.dunningStage ?? 0) > 0) && (
                        <p className="m-0 text-caption-regular text-text-secondary">
                          {detail.subscription.renewalNoticeFor && <>60-day notice sent for the term ending {day(detail.subscription.renewalNoticeFor)}. </>}
                          {(detail.subscription.dunningStage ?? 0) > 0 && <>Overdue reminders sent: {detail.subscription.dunningStage} of 3.</>}
                        </p>
                      )}
                    </div>
                  </div>

                  {confirmApply && (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2lg border border-separator-border bg-background-secondary-default p-4 text-body-regular" role="alert">
                      <span>Switch modules for this district and its {detail.clubs.length} clubs to their editions? Module data is kept.</span>
                      <div className="flex gap-2">
                        <BButton size="small" variant="secondary" onClick={() => setConfirmApply(false)}>Cancel</BButton>
                        <BButton size="small" onClick={apply}>Apply</BButton>
                      </div>
                    </div>
                  )}
                  <div className="flex flex-wrap justify-end gap-2 border-t border-separator-border pt-5">
                    {detail.subscription && !confirmApply && (
                      <BButton variant="secondary" onClick={() => setConfirmApply(true)} disabled={busy}>Apply edition</BButton>
                    )}
                    <BButton onClick={save} disabled={busy} leadingIcon={busy ? undefined : RiSave3Line}>
                      {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Save subscription
                    </BButton>
                  </div>
                </div>
              </AgCard>

              <AgCard ariaLabel="Clubs">
                <AgSectionHead title="Clubs" hint={`${fmtInt(detail.clubs.length)} clubs in this district and their edition.`} />
                {detail.clubs.length === 0 ? (
                  <SaEmpty icon={RiBuilding2Line} title="No clubs yet" text="Clubs are provisioned when the subscription is saved." className="py-8" />
                ) : (
                  <>
                    <div className="mb-4 flex flex-wrap gap-2">
                      {Object.entries(detail.clubs.reduce<Record<string, number>>((m, c) => { m[c.editionCode] = (m[c.editionCode] ?? 0) + 1; return m; }, {})).map(([code, n]) => (
                        <Chip key={code} variant="caption" color="blue">{editions.find((e) => e.code === code)?.name ?? code} {fmtInt(n)}</Chip>
                      ))}
                    </div>
                    <ul className="m-0 max-h-[560px] list-none divide-y divide-separator-border overflow-y-auto p-0">
                      {detail.clubs.map((c) => (
                        <li key={c.clubId} className="flex items-center justify-between gap-3 py-2.5">
                          <span className="min-w-0 truncate text-body-medium text-text-primary">{c.clubName}</span>
                          <span className="shrink-0 text-caption-regular text-text-secondary">{editions.find((e) => e.code === c.editionCode)?.name ?? c.editionCode}</span>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </AgCard>
            </div>

            {planningOn && detail.subscription && districtId != null && (
              <TenantPlanningCard districtId={districtId} subscription={detail.subscription}
                onChanged={() => setReloadKey((k) => k + 1)} onDone={setSuccessMessage} onError={setErrorMessage} />
            )}
          </>
        )}

        <SuccessAlert open={!!successMessage} title="Done" description={successMessage || ""} onOk={() => setSuccessMessage(null)} />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />
      </div>
    </ProtectedRoute>
  );
}
