"use client";

// District admin view of the donation campaigns (owner 3 Dec: AG design on every admin page). A UI fork of
// components/donations/DonationCampaigns (also used by club admin): same API calls, form, tier parsing, upload,
// delete confirm and messages; only the page frame and list differ. Keep the logic in step with that file.
/**
 * Donation campaigns of one club or district (api/Controllers/DonationsController.cs): the list with progress, and
 * the create / edit dialog. Used by the club and the district admin dashboards.
 */

import { confirmDialog } from "@/lib/confirm";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Edit, FileText, Loader2, Plus, Trash2 } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import ErrorAlert from "@/components/ErrorAlert";
import { useFormat } from "@/hooks/useFormat";
import {
  deleteDonationCampaign, donationImageUrl, getDonationCampaigns, saveDonationCampaign, uploadDonationImage,
} from "@/services/api";
import type { DonationCampaign, DonationScope, SaveDonationCampaign } from "@/types/donations";
import { campaignStatus } from "@/components/donations/DonationCampaigns";
import { AgCard, AgPill, AgProgress, AgSectionHead, AgTable, agTd, agTh, type AgTone } from "@/components/ag/AgUi";
import { AgShareBar } from "@/components/ag/AgCharts";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { Skeleton } from "@/components/base/skeleton/skeleton";

const EMPTY: SaveDonationCampaign = {
  title: "", description: null, imageUrl: null, goalAmount: 0, tiers: [], allowCustom: true, minAmount: 1,
  startDate: null, endDate: null, isActive: true,
};

const STATUS_TONE: Record<string, AgTone> = { Open: "good", "Starts later": "info", Ended: "neutral", Closed: "neutral" };

export default function DistrictDonationCampaigns({ scope, scopeId, basePath }: { scope: DonationScope; scopeId: number; basePath: string }) {
  const fmt = useFormat();
  const [data, setData] = useState<{ currency: string; campaigns: DonationCampaign[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ id?: number; form: SaveDonationCampaign; tiersText: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(() => {
    setData(null);
    getDonationCampaigns(scope, scopeId)
      .then(setData)
      .catch((err) => setError(err?.response?.data?.message || "Could not load the campaigns."));
  }, [scope, scopeId]);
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
    } catch (err: any) {
      setFormError(err?.response?.data?.message || "Could not save the campaign.");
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
    } catch (err: any) {
      setFormError(err?.response?.data?.message || "Could not upload the image.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (c: DonationCampaign) => {
    if (!(await confirmDialog({ message: `Delete "${c.title}"? Donations already received stay in the records.`, destructive: true }))) return;
    try {
      await deleteDonationCampaign(scope, scopeId, c.id);
      load();
    } catch (err: any) {
      setError(err?.response?.data?.message || "Could not delete the campaign.");
    }
  };

  const campaigns = data?.campaigns ?? [];
  // shortcut: totals add only campaigns in the scope currency (data.currency); mixed currencies are not summed.
  const same = campaigns.filter((c) => c.currency === data?.currency);
  const raised = same.reduce((t, c) => t + c.progress.raised, 0);
  const donors = campaigns.reduce((t, c) => t + c.progress.donors, 0);
  const openCount = campaigns.filter((c) => c.isOpen).length;
  const ranked = [...same].filter((c) => c.progress.raised > 0).sort((x, y) => y.progress.raised - x.progress.raised);
  const dates = (c: DonationCampaign) => [c.startDate && fmt.date(c.startDate), c.endDate && fmt.date(c.endDate)].filter(Boolean).join(" to ") || "No end date";

  return (
    <div className="flex flex-col gap-5">
      <AgHero
        chips={<><HeroChip dot={openCount ? "#4ADE80" : undefined}>{openCount} open</HeroChip><HeroChip>Giving page and QR</HeroChip></>}
        title="Donations"
        lead="Fundraising campaigns with a goal and dates. Donors get a receipt letter by email."
        action={
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" className="gap-1.5 bg-transparent text-white hover:bg-white/10 hover:text-white">
              <Link href={`${basePath}/receipt-letter`}><FileText className="h-4 w-4" /> Receipt letter</Link>
            </Button>
            <Button className="gap-1.5 bg-white text-primary hover:bg-white/90" onClick={() => open()}><Plus className="h-4 w-4" /> New campaign</Button>
          </div>
        }
      >
        <HeroTile label="Campaigns" value={data ? campaigns.length : "\u2026"} sub={`${openCount} taking donations`} />
        <HeroTile label="Raised" value={data ? fmt.money(raised, data.currency) : "\u2026"} sub="across all campaigns" />
        <HeroTile label="Donors" value={data ? fmt.number(donors) : "\u2026"} sub="gifts received" />
      </AgHero>

      {!data ? (
        <AgCard ariaLabel="Loading campaigns"><div className="flex flex-col gap-3" aria-busy="true">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-10 w-full rounded-lg" />)}</div></AgCard>
      ) : campaigns.length === 0 ? (
        <AgCard>
          <AgSectionHead title="No campaigns yet" hint="A campaign gets a public giving page and a QR code. Raised money and donors show here once gifts arrive." />
          <div className="grid gap-4 sm:grid-cols-3">
            {[
              ["Set a goal", "Title, goal amount, suggested amounts and dates."],
              ["Share the page", "Each campaign has a public giving page and QR code."],
              ["Thank donors", "The receipt letter goes out by email after each gift."],
            ].map(([h, d], i) => (
              <div key={h} className="rounded-2lg bg-background-secondary-default p-4">
                <span className="text-caption-1-medium tabular-nums text-text-tertiary">Step {i + 1}</span>
                <p className="m-0 mt-1 text-body-medium text-text-primary">{h}</p>
                <p className="m-0 mt-1 text-caption-1-medium text-text-secondary">{d}</p>
              </div>
            ))}
          </div>
          <div className="mt-5 flex justify-end"><Button className="gap-1.5" onClick={() => open()}><Plus className="h-4 w-4" /> New campaign</Button></div>
        </AgCard>
      ) : (
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
          <AgCard className={ranked.length > 1 ? "lg:col-span-8" : "lg:col-span-12"}>
            <AgSectionHead title="Campaigns" hint="Open a campaign for its donations, giving page and QR code." />
            <AgTable label="Donation campaigns">
              <thead>
                <tr>
                  <th scope="col" className={agTh}>Campaign</th>
                  <th scope="col" className={agTh}>Raised</th>
                  <th scope="col" className={`${agTh} text-end!`}>Donors</th>
                  <th scope="col" className={agTh}>Status</th>
                  <th scope="col" className={agTh}><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {campaigns.map((c) => (
                  <tr key={c.id}>
                    <td className={`${agTd} min-w-[200px]`}>
                      <Link href={`${basePath}/${c.id}`} className="text-body-medium text-accent-600 hover:underline">{c.title}</Link>
                      <span className="mt-0.5 block whitespace-nowrap text-caption-1-medium text-text-secondary">{dates(c)}</span>
                    </td>
                    <td className={`${agTd} min-w-[200px]`}>
                      <span className="block whitespace-nowrap tabular-nums">
                        {fmt.money(c.progress.raised, c.currency)}{c.goalAmount > 0 ? <span className="text-text-secondary"> of {fmt.money(c.goalAmount, c.currency)}</span> : ""}
                      </span>
                      {c.goalAmount > 0 && <div className="mt-1.5"><AgProgress value={c.progress.percent} label={`${c.title}: ${Math.round(c.progress.percent)}% of goal`} /></div>}
                    </td>
                    <td className={`${agTd} text-end tabular-nums`}>{fmt.number(c.progress.donors)}</td>
                    <td className={agTd}><AgPill tone={STATUS_TONE[campaignStatus(c)] ?? "neutral"}>{campaignStatus(c)}</AgPill></td>
                    <td className={`${agTd} whitespace-nowrap text-end`}>
                      <Button variant="ghost" size="sm" aria-label={`Edit ${c.title}`} onClick={() => open(c)}><Edit className="h-4 w-4" /></Button>
                      <Button variant="ghost" size="sm" aria-label={`Delete ${c.title}`} onClick={() => remove(c)}><Trash2 className="h-4 w-4" /></Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </AgTable>
          </AgCard>
          {ranked.length > 1 && (
            <AgCard className="lg:col-span-4">
              <AgSectionHead title="Where the money went" hint="Share of the total raised, by campaign." />
              <AgShareBar
                items={ranked.map((c) => ({ id: c.id, name: c.title, value: c.progress.raised, display: fmt.money(c.progress.raised, c.currency) }))}
                metric="Raised"
                total={fmt.money(raised, data.currency)}
              />
            </AgCard>
          )}
        </div>
      )}

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader><DialogTitle>{editing?.id ? "Edit campaign" : "New campaign"}</DialogTitle></DialogHeader>
          {editing && (
            <form className="space-y-4" onSubmit={save}>
              <div className="space-y-1.5">
                <Label htmlFor="dc-title">Title</Label>
                <Input id="dc-title" required maxLength={200} value={editing.form.title} onChange={(e) => set({ title: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="dc-desc">Description</Label>
                <Textarea id="dc-desc" rows={4} maxLength={5000} value={editing.form.description ?? ""} onChange={(e) => set({ description: e.target.value || null })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="dc-image">Image</Label>
                {editing.form.imageUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={donationImageUrl(editing.form.imageUrl)!} alt="" className="h-28 w-auto rounded-sm border object-cover" />
                )}
                <div className="flex items-center gap-2">
                  <Input id="dc-image" type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => upload(e.target.files?.[0])} />
                  {editing.form.imageUrl && <Button type="button" variant="outline" size="sm" onClick={() => set({ imageUrl: null })}>Remove</Button>}
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="dc-goal">Goal ({data?.currency})</Label>
                  <Input id="dc-goal" type="number" min={0} step="0.01" value={editing.form.goalAmount} onChange={(e) => set({ goalAmount: Number(e.target.value) })} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="dc-tiers">Suggested amounts</Label>
                  <Input id="dc-tiers" placeholder="25, 50, 100" value={editing.tiersText}
                    onChange={(e) => setEditing({ ...editing, tiersText: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="dc-start">Start date</Label>
                  <Input id="dc-start" type="date" value={editing.form.startDate ?? ""} onChange={(e) => set({ startDate: e.target.value || null })} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="dc-end">End date</Label>
                  <Input id="dc-end" type="date" value={editing.form.endDate ?? ""} onChange={(e) => set({ endDate: e.target.value || null })} />
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox checked={editing.form.allowCustom} onCheckedChange={(v) => set({ allowCustom: v === true })} />
                Donors may type their own amount
              </label>
              {editing.form.allowCustom && (
                <div className="space-y-1.5 sm:w-1/2">
                  <Label htmlFor="dc-min">Smallest amount ({data?.currency})</Label>
                  <Input id="dc-min" type="number" min={0.01} step="0.01" value={editing.form.minAmount} onChange={(e) => set({ minAmount: Number(e.target.value) })} />
                </div>
              )}
              <label className="flex items-center gap-2 text-sm">
                <Checkbox checked={editing.form.isActive} onCheckedChange={(v) => set({ isActive: v === true })} />
                Taking donations (between the dates)
              </label>
              {formError && <p className="text-sm text-destructive" role="alert">{formError}</p>}
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
                <Button type="submit" disabled={busy} className="gap-1.5">{busy && <Loader2 className="h-4 w-4 animate-spin" />} Save</Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <ErrorAlert open={!!error} title="Could not do that" description={error || ""} onOk={() => setError(null)} />
    </div>
  );
}
