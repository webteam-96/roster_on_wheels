"use client";

/**
 * Club admin view of the club's donation campaigns, in the AG design.
 * FORK of components/donations/DonationCampaigns.tsx (still used by district admin): same API calls, form fields,
 * validation, tier parsing, upload, delete confirm and messages. Logic changes must be made in BOTH files.
 */

import { confirmDialog } from "@/lib/confirm";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { RiAddLine, RiDeleteBinLine, RiEditLine, RiFileTextLine } from "@remixicon/react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import ErrorAlert from "@/components/ErrorAlert";
import { AgBento, AgCard, AgPage, AgPill, AgProgress, AgSectionHead, type AgTone } from "@/components/ag/AgUi";
import { AgDonut } from "@/components/ag/AgCharts";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { Button, ButtonLink } from "@/components/base/buttons/button";
import { Input, InputBase, TextField } from "@/components/base/input/input";
import { Label } from "@/components/base/input/label";
import { Switch } from "@/components/base/switch/switch";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { campaignStatus } from "@/components/donations/DonationCampaigns";
import { useFormat } from "@/hooks/useFormat";
import {
  deleteDonationCampaign, donationImageUrl, getDonationCampaigns, saveDonationCampaign, uploadDonationImage,
} from "@/services/api";
import type { DonationCampaign, DonationScope, SaveDonationCampaign } from "@/types/donations";

const EMPTY: SaveDonationCampaign = {
  title: "", description: null, imageUrl: null, goalAmount: 0, tiers: [], allowCustom: true, minAmount: 1,
  startDate: null, endDate: null, isActive: true,
};

// BoardUI field recipe for the controls BoardUI has no component for (multi-line text, native file picker).
const fieldClass = "block w-full rounded-2lg bg-background-primary-default px-3 py-2 text-body-regular text-text-primary ring-1 ring-inset ring-border-button-default outline-none focus:ring-2 focus:ring-border-focus-ring";
const fileClass = "block w-full rounded-2lg bg-background-primary-default p-1.5 text-body-regular text-text-primary ring-1 ring-inset ring-border-button-default file:mr-3 file:rounded-lg file:border-0 file:bg-background-tertiary-default file:px-2 file:py-1 file:text-body-medium file:text-text-primary";

const statusTone: Record<string, AgTone> = { Open: "good", "Starts later": "info", Ended: "neutral", Closed: "warn" };

/** BoardUI number field that keeps the native min / step check (BoardUI Input does not pass them to the <input>). */
function MoneyField({ label, min, value, onChange }: { label: string; min: number; value: number; onChange: (v: number) => void }) {
  return (
    <TextField type="number" value={String(value)} onChange={(v) => onChange(Number(v))} className="flex flex-col gap-1.5">
      <Label>{label}</Label>
      <InputBase inputMode="decimal" min={min} step="0.01" />
    </TextField>
  );
}

type Data = { currency: string; campaigns: DonationCampaign[] };
// Last loaded list per club, so coming back shows it at once and refreshes quietly.
const cache = new Map<string, Data>();

export default function ClubDonationCampaigns({ scope, scopeId, basePath }: { scope: DonationScope; scopeId: number; basePath: string }) {
  const fmt = useFormat();
  const key = `${scope}:${scopeId}`;
  const [data, setData] = useState<Data | null>(() => cache.get(key) ?? null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ id?: number; form: SaveDonationCampaign; tiersText: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(() => {
    setData(cache.get(key) ?? null);
    getDonationCampaigns(scope, scopeId)
      .then((d) => { cache.set(key, d); setData(d); })
      .catch((err) => setError(err?.response?.data?.message || "Could not load the campaigns."));
  }, [scope, scopeId, key]);
  useEffect(load, [load]);

  const open = (c?: DonationCampaign) => {
    setFormError(null);
    setEditing(c
      ? {
          id: c.id, tiersText: c.tiers.join(", "),
          form: {
            title: c.title, description: c.description, imageUrl: c.imageUrl, goalAmount: c.goalAmount, tiers: c.tiers,
            allowCustom: c.allowCustom, minAmount: c.minAmount, startDate: c.startDate, endDate: c.endDate, isActive: c.isActive,
          },
        }
      : { form: { ...EMPTY }, tiersText: "25, 50, 100" });
  };
  const set = (patch: Partial<SaveDonationCampaign>) => setEditing((e) => (e ? { ...e, form: { ...e.form, ...patch } } : e));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const tiers = editing.tiersText.split(",").map((t) => Number(t.trim())).filter((n) => Number.isFinite(n) && n > 0);
    setBusy(true);
    setFormError(null);
    try {
      await saveDonationCampaign(scope, scopeId, { ...editing.form, tiers }, editing.id);
      setEditing(null);
      load();
    } catch (err: unknown) {
      setFormError((err as { response?: { data?: { message?: string } } })?.response?.data?.message || "Could not save the campaign.");
    } finally {
      setBusy(false);
    }
  };

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setFormError(null);
    try {
      set({ imageUrl: await uploadDonationImage(scope, scopeId, file) });
    } catch (err: unknown) {
      setFormError((err as { response?: { data?: { message?: string } } })?.response?.data?.message || "Could not upload the image.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (c: DonationCampaign) => {
    if (!(await confirmDialog({ message: `Delete "${c.title}"? Donations already received stay in the records.`, destructive: true }))) return;
    try {
      await deleteDonationCampaign(scope, scopeId, c.id);
      load();
    } catch (err: unknown) {
      setError((err as { response?: { data?: { message?: string } } })?.response?.data?.message || "Could not delete the campaign.");
    }
  };

  const list = data?.campaigns ?? [];
  // Totals only over campaigns in the club's currency, so amounts are never mixed.
  const same = list.filter((c) => c.currency === data?.currency);
  const raised = same.reduce((s, c) => s + c.progress.raised, 0);
  const goal = same.reduce((s, c) => s + (c.goalAmount > 0 ? c.goalAmount : 0), 0);
  const donors = list.reduce((s, c) => s + c.progress.donors, 0);
  const openCount = list.filter((c) => c.isOpen).length;
  const money = (v: number) => (data ? fmt.money(v, data.currency) : "-");
  const ranked = same.filter((c) => c.progress.raised > 0).sort((a, b) => b.progress.raised - a.progress.raised);

  const actions = (
    <div className="flex flex-wrap gap-2">
      <ButtonLink variant="secondary" leadingIcon={RiFileTextLine} href={`${basePath}/receipt-letter`}>Receipt letter</ButtonLink>
      <Button leadingIcon={RiAddLine} onClick={() => open()}>New campaign</Button>
    </div>
  );

  return (
    <AgPage>
      <AgHero
        chips={<>
          <HeroChip>Fundraising</HeroChip>
          {data && <HeroChip>{data.currency}</HeroChip>}
          {data && <HeroChip dot={openCount ? "#4ADE80" : "#F7A81B"}>{openCount ? `${openCount} open now` : "None open now"}</HeroChip>}
        </>}
        title="Donations"
        lead="Fundraising campaigns with a goal and dates. Each has a public giving page and a QR code. Donors get a receipt letter by email."
        action={actions}
      >
        <HeroTile label="Raised" value={money(raised)} sub={goal > 0 ? `of ${money(goal)} goal` : "No goal set"} />
        <HeroTile label="Donors" value={data ? fmt.number(donors) : "-"} sub="Across all campaigns" />
        <HeroTile label="Campaigns" value={data ? fmt.number(list.length) : "-"} sub={data ? `${openCount} taking donations` : undefined} />
      </AgHero>

      {!data ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12" aria-busy="true" aria-label="Loading">
          <Skeleton className="h-[320px] rounded-2lg lg:col-span-8" />
          <Skeleton className="h-[320px] rounded-2lg lg:col-span-4" />
        </div>
      ) : list.length === 0 ? (
        <AgBento>
          <AgCard className="flex flex-col gap-5 lg:col-span-8">
            <AgSectionHead title="Start the club's first campaign" hint="No campaigns yet. A campaign gets its own giving page and QR code as soon as it is saved." />
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-2lg bg-background-secondary-default p-4">
                <div className="text-body-semibold text-text-primary">What this page will show</div>
                <p className="m-0 mt-1 text-body-regular text-text-secondary">
                  Every campaign with its dates, the amount raised against its goal and the number of donors, plus how the
                  club&apos;s total splits across campaigns.
                </p>
              </div>
              <div className="rounded-2lg bg-background-secondary-default p-4">
                <div className="text-body-semibold text-text-primary">Before the first gift</div>
                <p className="m-0 mt-1 text-body-regular text-text-secondary">
                  Check the receipt letter donors get by email, and set a goal so progress can be tracked.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap justify-end gap-2 border-t border-separator-border pt-4">{actions}</div>
          </AgCard>
          <AgCard className="lg:col-span-4">
            <AgSectionHead title="A campaign holds" />
            <dl className="m-0 flex flex-col gap-3">
              {[
                ["Goal and dates", "Donations are taken between the dates while it is on."],
                ["Suggested amounts", "Buttons on the giving page, such as 25, 50, 100."],
                ["Own amount", "Optional, with a smallest amount."],
                ["Image and story", "Shown on the public giving page."],
              ].map(([k, v]) => (
                <div key={k} className="border-b border-separator-border pb-3 last:border-0 last:pb-0">
                  <dt className="text-body-semibold text-text-primary">{k}</dt>
                  <dd className="m-0 mt-0.5 text-body-regular text-text-secondary">{v}</dd>
                </div>
              ))}
            </dl>
          </AgCard>
        </AgBento>
      ) : (
        <AgBento>
          <AgCard className="lg:col-span-8" padded={false}>
            <div className="px-6 pt-6"><AgSectionHead title="Campaigns" hint={`${list.length} campaign${list.length === 1 ? "" : "s"}`} /></div>
            <ul className="m-0 list-none p-0">
              {list.map((c) => {
                const status = campaignStatus(c);
                return (
                  <li key={c.id} className="grid gap-3 border-t border-separator-border px-6 py-4 sm:grid-cols-[minmax(0,1fr)_220px_auto] sm:items-center">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link href={`${basePath}/${c.id}`} className="truncate text-body-semibold text-text-primary underline-offset-2 hover:underline">{c.title}</Link>
                        <AgPill tone={statusTone[status] ?? "neutral"}>{status}</AgPill>
                      </div>
                      <p className="m-0 mt-1 text-body-regular text-text-secondary">
                        {[c.startDate && fmt.date(c.startDate), c.endDate && fmt.date(c.endDate)].filter(Boolean).join(" to ") || "No end date"}
                        {" · "}{fmt.number(c.progress.donors)} donor{c.progress.donors === 1 ? "" : "s"}
                      </p>
                    </div>
                    <div className="flex min-w-0 flex-col gap-1.5">
                      <div className="flex items-baseline justify-between gap-2 tabular-nums">
                        <span className="text-body-semibold text-text-primary">{fmt.money(c.progress.raised, c.currency)}</span>
                        {c.goalAmount > 0 && <span className="text-caption-1-medium text-text-secondary">of {fmt.money(c.goalAmount, c.currency)}</span>}
                      </div>
                      {c.goalAmount > 0
                        ? <AgProgress value={c.progress.percent} label={`${c.title}: ${Math.round(c.progress.percent)}% of goal`} />
                        : <span className="text-caption-1-medium text-text-secondary">No goal set</span>}
                    </div>
                    <div className="flex justify-end gap-1">
                      <Button variant="ghost" size="small" iconOnly leadingIcon={RiEditLine} aria-label={`Edit ${c.title}`} onClick={() => open(c)} />
                      <Button variant="ghost" size="small" iconOnly leadingIcon={RiDeleteBinLine} aria-label={`Delete ${c.title}`} onClick={() => remove(c)} />
                    </div>
                  </li>
                );
              })}
            </ul>
          </AgCard>
          <AgCard className="lg:col-span-4">
            <AgSectionHead title="Raised by campaign" hint={goal > 0 ? `${money(raised)} of ${money(goal)} across all goals` : "Share of the club's total"} />
            {goal > 0 && <div className="mb-5"><AgProgress tone="navy" value={(raised / goal) * 100} label="Raised against all goals" /></div>}
            {ranked.length > 0
              ? <AgDonut items={ranked.map((c) => ({ id: c.id, name: c.title, value: c.progress.raised, display: fmt.money(c.progress.raised, c.currency) }))} metric="Raised" total={money(raised)} />
              : <p className="m-0 text-body-regular text-text-secondary">No donations received yet. The split shows once the first gift arrives.</p>}
          </AgCard>
        </AgBento>
      )}

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader><DialogTitle>{editing?.id ? "Edit campaign" : "New campaign"}</DialogTitle></DialogHeader>
          {editing && (
            <form className="flex flex-col gap-5" onSubmit={save}>
              <div className="grid gap-4 sm:grid-cols-2">
                <Input className="sm:col-span-2" label="Title" isRequired maxLength={200} value={editing.form.title} onChange={(v) => set({ title: v })} />
                <div className="flex flex-col gap-1.5 sm:col-span-2">
                  <Label htmlFor="dc-desc">Description</Label>
                  <textarea id="dc-desc" className={fieldClass} rows={4} maxLength={5000} value={editing.form.description ?? ""} onChange={(e) => set({ description: e.target.value || null })} />
                </div>
                <MoneyField label={`Goal (${data?.currency ?? ""})`} min={0} value={editing.form.goalAmount} onChange={(v) => set({ goalAmount: v })} />
                <Input label="Suggested amounts" hint="Separate with commas" placeholder="25, 50, 100" value={editing.tiersText} onChange={(v) => setEditing({ ...editing, tiersText: v })} />
                <Input label="Start date" type="date" value={editing.form.startDate ?? ""} onChange={(v) => set({ startDate: v || null })} />
                <Input label="End date" type="date" value={editing.form.endDate ?? ""} onChange={(v) => set({ endDate: v || null })} />
                <div className="flex flex-col gap-1.5 sm:col-span-2">
                  <Label htmlFor="dc-image">Image</Label>
                  <div className="flex items-center gap-3">
                    {editing.form.imageUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={donationImageUrl(editing.form.imageUrl)!} alt="" className="h-16 w-24 shrink-0 rounded-lg border border-separator-border object-cover" />
                    )}
                    <input id="dc-image" type="file" className={fileClass} accept="image/png,image/jpeg,image/webp" onChange={(e) => upload(e.target.files?.[0])} />
                    {editing.form.imageUrl && <Button variant="secondary" size="small" onClick={() => set({ imageUrl: null })}>Remove</Button>}
                  </div>
                </div>
              </div>
              <div className="grid gap-4 rounded-2lg bg-background-secondary-default p-4 sm:grid-cols-2 sm:items-start">
                <Switch isSelected={editing.form.allowCustom} onChange={(v) => set({ allowCustom: v })}>Donors may type their own amount</Switch>
                {editing.form.allowCustom
                  ? <MoneyField label={`Smallest amount (${data?.currency ?? ""})`} min={0.01} value={editing.form.minAmount} onChange={(v) => set({ minAmount: v })} />
                  : <span />}
                <Switch isSelected={editing.form.isActive} onChange={(v) => set({ isActive: v })}>Taking donations (between the dates)</Switch>
              </div>
              {formError && <p className="m-0 text-body-medium text-text-error-primary" role="alert">{formError}</p>}
              <DialogFooter className="gap-2">
                <Button variant="secondary" onClick={() => setEditing(null)}>Cancel</Button>
                <Button type="submit" disabled={busy}>{busy ? "Saving" : "Save"}</Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <ErrorAlert open={!!error} title="Could not do that" description={error || ""} onOk={() => setError(null)} />
    </AgPage>
  );
}
