"use client";

// M08 coupons: discount codes for the event's form. They take effect once online payment opens (Stripe, later).

import { FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
    <>
      <p className="text-sm text-muted-foreground">Coupons lower the fee of a paid event. They apply once online payment opens.</p>
      <DataState loading={coupons.loading} error={coupons.error} onRetry={coupons.reload} empty={rows.length === 0} emptyText="No coupons yet.">
        <Card>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="bg-muted text-[13px]">
                <tr className="border-b text-left text-muted-foreground">
                  <th className="p-3 font-medium">Code</th><th className="p-3 font-medium">Discount</th><th className="p-3 font-medium">Valid</th>
                  <th className="p-3 text-right font-medium">Used</th><th className="p-3 font-medium">Status</th><th className="p-3" />
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.id} className="border-b last:border-0">
                    <td className="p-3 font-medium">{c.code}<div className="text-xs font-normal text-muted-foreground">{c.description}</div></td>
                    <td className="p-3">{c.discountType === "percentage" ? `${fmt.number(c.discountValue)}%` : c.discountType === "fixed" ? fmt.number(c.discountValue) : "Formula"}</td>
                    <td className="p-3">{[c.validFrom ? fmt.date(c.validFrom) : null, c.validUntil ? fmt.date(c.validUntil) : null].filter(Boolean).join(" to ") || "Always"}</td>
                    <td className="p-3 text-right tabular-nums">{fmt.number(c.timesUsed)}{c.usageLimit ? ` of ${fmt.number(c.usageLimit)}` : ""}</td>
                    <td className="p-3">
                      <label className="flex items-center gap-2">
                        <Switch checked={c.isActive} disabled={busy} aria-label={`${c.code} on`} onCheckedChange={(v) => run(() => setCouponActive(event.id, c.id, v))} />
                        {STATUS[c.status] ?? c.status}
                      </label>
                    </td>
                    <td className="p-3 text-right">
                      <div className="flex justify-end gap-2">
                        {c.discountType !== "formula" && <Button size="sm" variant="outline" onClick={() => edit(c)}>Edit</Button>}
                        <Button size="sm" variant="outline" disabled={busy} onClick={() => remove(c)}>Delete</Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </DataState>

      <Card>
        <CardContent className="p-5">
          <form onSubmit={submit} className="grid gap-4 sm:grid-cols-3">
            <h3 className="font-semibold sm:col-span-3">{editId ? "Edit coupon" : "New coupon"}</h3>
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
        </CardContent>
      </Card>
      <ErrorAlert open={error != null && Object.keys(fields).length === 0} title="Could not do that" description={eventsErrorMessage(error)} onOk={() => setError(null)} />
    </>
  );
}
