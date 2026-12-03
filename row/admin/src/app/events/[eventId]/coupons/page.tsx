"use client";

// M08 coupons: discount codes for the event's form. They take effect once online payment opens (Stripe, later).

import { FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { AgCard, AgPill, AgSectionHead, AgTable, agTd, agTh, type AgTone } from "@/components/ag/AgUi";
import { EventHero } from "@/components/events/EventHero";
import { cx } from "@/utils/cx";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Switch } from "@/components/ui/switch";
import ErrorAlert from "@/components/ErrorAlert";
import { useEvent } from "@/components/events/EventContext";
import DataState from "@/components/events/EventsStates";
import { useEventsData } from "@/components/events/useEventsData";
import { useFormat } from "@/hooks/useFormat";
import { confirmDialog } from "@/lib/confirm";
import { EventsApiError, eventsErrorMessage } from "@/lib/events/http";
import { createCoupon, deleteCoupon, listCoupons, setCouponActive, updateCoupon, type Coupon, type SaveCoupon } from "@/lib/events/forms";

const STATUS: Record<string, string> = { active: "Active", scheduled: "Scheduled", expired: "Expired", exhausted: "Used up", inactive: "Off" };
const TONE: Record<string, AgTone> = { active: "good", scheduled: "info", expired: "neutral", exhausted: "warn", inactive: "neutral" };
/** The date input shows only the day: send the stored time back when the day did not change. */
const keepTime = (day: string, stored?: string | null) => (!day ? undefined : stored?.slice(0, 10) === day ? stored : day);
const empty = { code: "", discountType: "percentage", discountValue: "", description: "", validFrom: "", validUntil: "", usageLimit: "" };

export default function CouponsPage() {
  const { event } = useEvent();
  const fmt = useFormat();
  const coupons = useEventsData(() => listCoupons(event.id), [event.id]);
  const [form, setForm] = useState(empty);
  // The coupon being edited: PUT replaces every term, so the ones this form does not show go back unchanged.
  const [editing, setEditing] = useState<Coupon | null>(null);
  const editId = editing?.id ?? null;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const fields = error instanceof EventsApiError ? error.fields ?? {} : {};

  async function run(work: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await work();
      coupons.reload();
      return true;
    } catch (e) {
      setError(e);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const cur = coupons.data?.find((x) => x.id === editId) ?? editing;
    const body: SaveCoupon = {
      code: form.code.trim(),
      discountType: form.discountType,
      discountValue: Number(form.discountValue),
      description: form.description.trim() || undefined,
      validFrom: keepTime(form.validFrom, editing?.validFrom),
      validUntil: keepTime(form.validUntil, editing?.validUntil),
      usageLimit: form.usageLimit ? Number(form.usageLimit) : undefined,
      // latest copy, so an on/off switched while the form was open is kept
      ...(cur && { minDiscountAmount: cur.minDiscountAmount ?? null, maxDiscountAmount: cur.maxDiscountAmount ?? null, isActive: cur.isActive }),
    };
    if (await run(() => (editId ? updateCoupon(event.id, editId, body) : createCoupon(event.id, body)))) {
      setForm(empty);
      setEditing(null);
    }
  }

  function edit(c: Coupon) {
    setEditing(c);
    setForm({
      code: c.code, discountType: c.discountType, discountValue: String(c.discountValue), description: c.description ?? "",
      validFrom: c.validFrom?.slice(0, 10) ?? "", validUntil: c.validUntil?.slice(0, 10) ?? "", usageLimit: c.usageLimit ? String(c.usageLimit) : "",
    });
  }

  async function remove(c: Coupon) {
    if (await confirmDialog({ title: "Delete coupon", message: `Delete ${c.code}?`, confirmLabel: "Delete", destructive: true })) run(() => deleteCoupon(event.id, c.id));
  }

  const rows = coupons.data ?? [];
  const err = (k: string) => fields[k]?.[0];
  const input = (k: keyof typeof empty, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <Label className="block space-y-1.5">
      <span>{label}</span>
      <Input value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} {...props} />
      {err(k) && <span className="block text-xs text-destructive">{err(k)}</span>}
    </Label>
  );

  return (
    <div className="space-y-6">
      <EventHero
        section="Coupons"
        lead="Coupons lower the fee of a paid event. They apply once online payment opens."
        tiles={coupons.data ? [
          { label: "Coupons", value: fmt.number(rows.length) },
          { label: "Switched on", value: fmt.number(rows.filter((c) => c.isActive).length) },
          { label: "Active now", value: fmt.number(rows.filter((c) => c.status === "active").length) },
          { label: "Times used", value: fmt.number(rows.reduce((x, c) => x + c.timesUsed, 0)) },
        ] : undefined}
      />
      <DataState loading={coupons.loading} error={coupons.error} onRetry={coupons.reload} empty={rows.length === 0} emptyText="No coupons yet.">
        <AgCard>
          <AgSectionHead title="All coupons" hint="Switch a coupon off to stop it without deleting it." />
            <AgTable label="Coupons">
              <thead>
                <tr>
                  <th scope="col" className={agTh}>Code</th><th scope="col" className={agTh}>Discount</th><th scope="col" className={agTh}>Valid</th>
                  <th scope="col" className={cx(agTh, "text-end!")}>Used</th><th scope="col" className={agTh}>Status</th><th scope="col" className={agTh}><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.id}>
                    <td className={agTd}><span className="text-body-semibold">{c.code}</span><div className="text-caption-1-medium text-text-secondary">{c.description}</div></td>
                    <td className={cx(agTd, "tabular-nums")}>{c.discountType === "percentage" ? `${fmt.number(c.discountValue)}%` : c.discountType === "fixed" ? fmt.number(c.discountValue) : "Formula"}</td>
                    <td className={agTd}>{[c.validFrom ? fmt.date(c.validFrom) : null, c.validUntil ? fmt.date(c.validUntil) : null].filter(Boolean).join(" to ") || "Always"}</td>
                    <td className={cx(agTd, "text-end tabular-nums")}>{fmt.number(c.timesUsed)}{c.usageLimit ? ` of ${fmt.number(c.usageLimit)}` : ""}</td>
                    <td className={agTd}>
                      <label className="flex items-center gap-3">
                        <Switch checked={c.isActive} disabled={busy} aria-label={`${c.code} on`} onCheckedChange={(v) => run(() => setCouponActive(event.id, c.id, v))} />
                        <AgPill tone={TONE[c.status] ?? "neutral"}>{STATUS[c.status] ?? c.status}</AgPill>
                      </label>
                    </td>
                    <td className={cx(agTd, "text-end")}>
                      <div className="flex justify-end gap-2">
                        {c.discountType !== "formula" && <Button size="sm" variant="outline" onClick={() => edit(c)}>Edit</Button>}
                        <Button size="sm" variant="outline" disabled={busy} onClick={() => remove(c)}>Delete</Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </AgTable>
        </AgCard>
      </DataState>

      <AgCard>
          <AgSectionHead title={editId ? "Edit coupon" : "New coupon"} hint="Percent or amount off, an optional date window and a use limit." />
          <form onSubmit={submit} className="grid gap-4 sm:grid-cols-3">
            {input("code", "Code", { required: true, maxLength: 40 })}
            <Label className="block space-y-1.5">
              <span>Discount type</span>
              <NativeSelect value={form.discountType} onChange={(e) => setForm({ ...form, discountType: e.target.value })}>
                <option value="percentage">Percent off</option>
                <option value="fixed">Amount off</option>
              </NativeSelect>
            </Label>
            {input("discountValue", "Discount", { required: true, type: "number", min: 0, step: "0.01" })}
            {input("validFrom", "Valid from", { type: "date" })}
            {input("validUntil", "Valid until", { type: "date" })}
            {input("usageLimit", "Most uses (empty for no limit)", { type: "number", min: 1 })}
            <div className="sm:col-span-2">{input("description", "Note", { maxLength: 255 })}</div>
            <div className="flex items-end justify-end gap-2">
              {editId && <Button type="button" variant="ghost" onClick={() => { setEditing(null); setForm(empty); }}>Cancel</Button>}
              <Button type="submit" disabled={busy || !form.code.trim() || !form.discountValue}>{editId ? "Save" : "Add coupon"}</Button>
            </div>
          </form>
      </AgCard>
      <ErrorAlert open={error != null && Object.keys(fields).length === 0} title="Could not do that" description={eventsErrorMessage(error)} onOk={() => setError(null)} />
    </div>
  );
}
