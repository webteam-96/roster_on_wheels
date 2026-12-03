"use client";

/** Parts of Club Admin Dashboard › Accounts (gap agent 2026-11-19). */

import { confirmDialog } from "@/lib/confirm";
import { AgCard, AgSectionHead } from "@/components/ag/AgUi";
import { Select, SelectItem } from "@/components/base/select/select";
import { SegmentedControl, SegmentedControlItem } from "@/components/base/segmented-control/segmented-control";
import { FieldInput } from "@/app/club-admin-dashboard/volunteers/boardFields";
import { useEffect, useState } from "react";
import { RiAddLine, RiArrowGoBackLine, RiDownloadLine, RiFileTextLine, RiSave3Line } from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { SpinnerGlyph } from "@/components/base/spinner/spinner";
import { Card, CardContent } from "./agCard";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TableSkeleton } from "@/components/dashboard/DashboardSkeleton";
import { useFormat, useToday } from "@/hooks/useFormat";
import { ACCOUNT_TYPES, draftTotals, parseAmount, rotaryYearRange, type DraftLine } from "@/lib/clubAccounts";
import {
  createJournalEntry, createQuickEntry, downloadAccountsReport, getBalanceSheet, getBudgetReport, getJournal,
  downloadVoucher, getProfitAndLoss, getRotaryYears, reverseJournalEntry, saveBudget, saveClubAccount,
  type AccountsReport, type ClubVendor, type BalanceSheet, type BudgetReport, type ClubAccount, type ClubAccountType, type JournalEntry,
  type LedgerReportLine, type ProfitAndLoss,
} from "@/services/api";
import type { RotaryYear } from "@/types/rotaryYear";
import { AgedBalances } from "./AccountsParts2";

const TH = "whitespace-nowrap px-4 py-2.5 text-body-medium font-normal";
const HEAD = "bg-background-secondary-default text-text-tertiary";

export const errorText = (err: unknown, fallback: string): string =>
  (err as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;

const day = (iso: string) => iso.slice(0, 10);

export function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

const SOURCE_LABEL: Record<string, string> = { membership_dues_payment: "Dues payment" };

type Callbacks = { onError: (m: string) => void };

// ===== Entries table =====

/** A money-out entry: it credits a bank or cash account and is not itself a reversal. */
const isMoneyOut = (e: JournalEntry, assetIds: Set<number>) => !e.reversesEntryId && e.lines.some((l) => l.credit > 0 && assetIds.has(l.accountId));

export function EntryTable({ entries, onReverse, voucher }: {
  entries: JournalEntry[]; onReverse?: (e: JournalEntry) => void;
  voucher?: { clubId: number; assetIds: Set<number>; onError: (m: string) => void };
}) {
  const fmt = useFormat();
  const [printing, setPrinting] = useState<number | null>(null);
  const printVoucher = async (e: JournalEntry) => {
    if (!voucher) return;
    setPrinting(e.id);
    try {
      saveBlob(await downloadVoucher(voucher.clubId, e.id), `voucher-PV-${e.id}.pdf`);
    } catch {
      voucher.onError("The voucher could not be built.");
    } finally {
      setPrinting(null);
    }
  };
  const actions = !!onReverse || !!voucher;
  return (
    <Card>
      <CardContent className="overflow-x-auto p-0">
        <table className="w-full min-w-[760px] text-sm">
          <thead className={HEAD}>
            <tr className="border-b text-left">
              <th className={TH}>Date</th>
              <th className={TH}>Description</th>
              <th className={TH}>Accounts</th>
              <th className={`${TH} text-right`}>Amount</th>
              <th className={TH}>Status</th>
              {actions && <th className={TH}><span className="sr-only">Actions</span></th>}
            </tr>
          </thead>
          <tbody>
            {entries.map((e) => (
              <tr key={e.id} className="border-b align-top last:border-0">
                <td className="whitespace-nowrap p-3">{fmt.date(day(e.entryDate))}</td>
                <td className="p-3">
                  <p className="font-medium">{e.memo}</p>
                  <p className="text-xs text-text-secondary">
                    Entry {e.id}{e.sourceType ? `, ${SOURCE_LABEL[e.sourceType] ?? e.sourceType}` : ""}{e.vendorName ? `, paid to ${e.vendorName}` : ""}
                    {e.reference ? `, ref. ${e.reference}` : ""}{e.createdByName ? `, by ${e.createdByName}` : ""}
                  </p>
                </td>
                <td className="p-3">
                  {e.lines.map((l, i) => (
                    <p key={i} className="tabular-nums">
                      {l.debit ? "Dr" : "Cr"} {l.code} {l.name} {fmt.money(l.debit || l.credit)}
                    </p>
                  ))}
                </td>
                <td className="p-3 text-right tabular-nums">{fmt.money(e.total)}</td>
                <td className="p-3 text-xs">
                  {e.reversesEntryId ? `Reverses entry ${e.reversesEntryId}` : e.reversedByEntryId ? `Reversed by entry ${e.reversedByEntryId}` : "Posted"}
                </td>
                {actions && (
                  <td className="p-3"><div className="flex flex-col items-end gap-1.5">
                    {voucher && isMoneyOut(e, voucher.assetIds) && (
                      <Button size="small" variant="secondary" leadingIcon={printing === e.id ? undefined : RiFileTextLine} disabled={printing === e.id} onClick={() => printVoucher(e)}>
                        {printing === e.id && <SpinnerGlyph size="xs" className="me-1.5 text-current" />}Voucher
                      </Button>
                    )}
                    {onReverse && !e.reversesEntryId && !e.reversedByEntryId && (
                      <Button size="small" variant="secondary" leadingIcon={RiArrowGoBackLine} onClick={() => onReverse(e)}>Reverse</Button>
                    )}
                  </div></td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}

// ===== Treasurer's quick entry =====

export function QuickEntry({ clubId, accounts, vendors, onSaved, onError }: { clubId: number; accounts: ClubAccount[]; vendors: ClubVendor[]; onSaved: () => void } & Callbacks) {
  const today = useToday();
  const [kind, setKind] = useState<"in" | "out">("in");
  const banks = accounts.filter((a) => a.isActive && a.type === "asset" && (a.isBank || a.systemKey === "cash"));
  const categories = accounts.filter((a) => a.isActive && a.type === (kind === "in" ? "income" : "expense"));
  const [bankId, setBankId] = useState<number | "">(banks[0]?.id ?? "");
  const [categoryId, setCategoryId] = useState<number | "">("");
  const [amount, setAmount] = useState("");
  const [memo, setMemo] = useState("");
  const [date, setDate] = useState(today);
  const [vendorId, setVendorId] = useState<number | "">("");
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const value = parseAmount(amount);

  const submit = async () => {
    if (!value || !bankId || !categoryId) return;
    setBusy(true);
    try {
      await createQuickEntry(clubId, {
        kind, entryDate: date, categoryAccountId: categoryId, bankAccountId: bankId, amount: value, memo: memo.trim(),
        vendorId: kind === "out" && vendorId ? vendorId : null, reference: reference.trim() || null,
      });
      setAmount(""); setMemo(""); setCategoryId(""); setVendorId(""); setReference(""); setSaved(true);
      onSaved();
    } catch (err) {
      onError(errorText(err, "Could not record the entry."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AgCard>
      <AgSectionHead title="Record money in or out" hint="One entry posts to the account and the bank you pick."
        action={
          <SegmentedControl aria-label="Direction" selectedKeys={[kind]}
            onSelectionChange={(keys) => { const k = [...keys][0]; if (k === "in" || k === "out") { setKind(k); setCategoryId(""); setSaved(false); } }}>
            <SegmentedControlItem id="in">Money in</SegmentedControlItem>
            <SegmentedControlItem id="out">Money out</SegmentedControlItem>
          </SegmentedControl>
        } />
      <form className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-12" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <FieldInput label="Date" type="date" isRequired className="lg:col-span-3" value={date} onChange={(v) => setDate(v)} />
        <Select label={kind === "in" ? "Income account" : "Expense account"} placeholder="Choose" className="w-full lg:col-span-5"
          selectedKey={categoryId === "" ? null : String(categoryId)} onSelectionChange={(k) => setCategoryId(k == null ? "" : Number(k))}>
          {categories.map((a) => <SelectItem key={a.id} id={String(a.id)}>{`${a.code} ${a.name}`}</SelectItem>)}
        </Select>
        <Select label={kind === "in" ? "Paid into" : "Paid from"} className="w-full lg:col-span-4"
          selectedKey={bankId === "" ? null : String(bankId)} onSelectionChange={(k) => setBankId(k == null ? "" : Number(k))}>
          {banks.map((a) => <SelectItem key={a.id} id={String(a.id)}>{a.name}</SelectItem>)}
        </Select>
        <div className="space-y-1.5 lg:col-span-3">
          <Label htmlFor="q-amount">Amount</Label>
          <Input id="q-amount" inputMode="decimal" required className="h-10" value={amount} aria-invalid={amount !== "" && !value}
            onChange={(e) => { setAmount(e.target.value); setSaved(false); }} />
        </div>
        {kind === "out" && (
          <Select label="Paid to" className="w-full lg:col-span-5"
            selectedKey={vendorId === "" ? "none" : String(vendorId)} onSelectionChange={(k) => setVendorId(k == null || k === "none" ? "" : Number(k))}>
            {[<SelectItem key="none" id="none">No payee</SelectItem>,
              ...vendors.filter((v) => v.isActive).map((v) => <SelectItem key={v.id} id={String(v.id)}>{v.name}</SelectItem>)]}
          </Select>
        )}
        <div className={`space-y-1.5 ${kind === "out" ? "lg:col-span-4" : "lg:col-span-3"}`}>
          <Label htmlFor="q-ref">Cheque or reference</Label>
          <Input id="q-ref" maxLength={40} className="h-10" value={reference} onChange={(e) => setReference(e.target.value)} />
        </div>
        <div className={`space-y-1.5 sm:col-span-2 ${kind === "out" ? "lg:col-span-12" : "lg:col-span-6"}`}>
          <Label htmlFor="q-memo">Description</Label>
          <Input id="q-memo" required maxLength={255} className="h-10" value={memo} onChange={(e) => setMemo(e.target.value)} />
        </div>
        <div className="flex flex-wrap items-center justify-end gap-3 sm:col-span-2 lg:col-span-12">
          {amount !== "" && !value && <p className="m-0 me-auto text-body-medium text-text-error-primary">Type an amount such as 1250.50.</p>}
          {saved && <p className="m-0 me-auto text-body-medium text-text-secondary" role="status">Recorded.</p>}
          <Button type="submit" className="max-sm:w-full" leadingIcon={busy ? undefined : RiSave3Line} disabled={busy || !value || !bankId || !categoryId || !memo.trim()}>
            {busy && <SpinnerGlyph size="xs" className="me-1.5 text-current" />}Record
          </Button>
        </div>
      </form>
    </AgCard>
  );
}

// ===== Journal =====

export function JournalTab({ clubId, accounts, onChanged, onError }: { clubId: number; accounts: ClubAccount[]; onChanged: () => void } & Callbacks) {
  const today = useToday();
  const year = rotaryYearRange(today);
  const [from, setFrom] = useState(year.from);
  const [to, setTo] = useState(year.to);
  const [accountId, setAccountId] = useState<number | "">("");
  const [entries, setEntries] = useState<JournalEntry[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [reversing, setReversing] = useState<number | null>(null);

  const load = () => {
    setEntries(null);
    getJournal(clubId, { from, to, accountId: accountId || undefined })
      .then(setEntries)
      .catch((err) => { setEntries([]); onError(errorText(err, "Could not load the journal.")); });
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(load, [clubId, from, to, accountId]);

  const reverse = async (e: JournalEntry) => {
    if (!(await confirmDialog({ message: `Reverse entry ${e.id} (${e.memo})? A mirror entry dated today cancels it.` }))) return;
    setReversing(e.id);
    try {
      await reverseJournalEntry(clubId, e.id, { entryDate: today });
      load();
      onChanged();
    } catch (err) {
      onError(errorText(err, "Could not reverse the entry."));
    } finally {
      setReversing(null);
    }
  };

  return (
    <div className="space-y-4">
      <AgCard>
        <div className="flex flex-wrap items-end gap-3">
          <FieldInput label="From" type="date" className="w-full sm:w-44" value={from} onChange={(v) => setFrom(v)} />
          <FieldInput label="To" type="date" className="w-full sm:w-44" value={to} onChange={(v) => setTo(v)} />
          <Select label="Account" className="w-full sm:w-64" selectedKey={accountId === "" ? "all" : String(accountId)}
            onSelectionChange={(k) => setAccountId(k == null || k === "all" ? "" : Number(k))}>
            {[<SelectItem key="all" id="all">All accounts</SelectItem>,
              ...accounts.map((a) => <SelectItem key={a.id} id={String(a.id)}>{`${a.code} ${a.name}`}</SelectItem>)]}
          </Select>
          <div className="flex flex-wrap gap-2 sm:ms-auto">
            <ExportButtons clubId={clubId} report="journal" params={{ from, to }} onError={onError} />
            {!adding && <Button leadingIcon={RiAddLine} onClick={() => setAdding(true)}>New entry</Button>}
          </div>
        </div>
      </AgCard>
      {adding && (
        <EntryForm clubId={clubId} accounts={accounts} onError={onError} onDone={(saved) => { setAdding(false); if (saved) { load(); onChanged(); } }} />
      )}
      {reversing && <p className="text-sm text-text-secondary" role="status">Reversing entry {reversing}.</p>}
      {entries === null ? (
        <TableSkeleton rows={5} />
      ) : entries.length === 0 ? (
        <div className="rounded-2lg border border-separator-border px-6 py-10 text-center">
          <p className="m-0 text-headline-semibold text-text-primary">No entries in this period</p>
          <p className="m-0 mx-auto mt-1 max-w-[52ch] text-body-regular text-text-secondary">Entries you record above, and journal entries, list here with their accounts and amounts. Try a wider date range.</p>
        </div>
      ) : (
        <EntryTable entries={entries} onReverse={reverse}
          voucher={{ clubId, assetIds: new Set(accounts.filter((a) => a.type === "asset").map((a) => a.id)), onError }} />
      )}
    </div>
  );
}

function EntryForm({ clubId, accounts, onDone, onError }: { clubId: number; accounts: ClubAccount[]; onDone: (saved: boolean) => void } & Callbacks) {
  const fmt = useFormat();
  const today = useToday();
  const [date, setDate] = useState(today);
  const [memo, setMemo] = useState("");
  const [lines, setLines] = useState<DraftLine[]>([
    { accountId: null, debit: "", credit: "" }, { accountId: null, debit: "", credit: "" },
  ]);
  const [busy, setBusy] = useState(false);
  const totals = draftTotals(lines);
  const active = accounts.filter((a) => a.isActive);
  const set = (i: number, patch: Partial<DraftLine>) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));

  const submit = async () => {
    setBusy(true);
    try {
      await createJournalEntry(clubId, {
        entryDate: date, memo: memo.trim(),
        lines: lines.filter((l) => l.accountId && (l.debit.trim() || l.credit.trim())).map((l) => ({
          accountId: l.accountId!, debit: parseAmount(l.debit) ?? 0, credit: parseAmount(l.credit) ?? 0, description: null,
        })),
      });
      onDone(true);
    } catch (err) {
      onError(errorText(err, "Could not post the entry."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardContent className="space-y-4 p-6">
        <AgSectionHead title="New journal entry" hint="Debits and credits must balance before you can post." />
        <div className="grid gap-3 md:grid-cols-4">
          <FieldInput label="Date" type="date" value={date} onChange={(v) => setDate(v)} />
          <div className="space-y-1.5 md:col-span-3">
            <Label htmlFor="e-memo">Description</Label>
            <Input id="e-memo" maxLength={255} value={memo} onChange={(e) => setMemo(e.target.value)} />
          </div>
        </div>
        <table className="w-full text-sm">
          <thead><tr className="text-left text-text-secondary"><th className="pb-1 font-medium">Account</th><th className="w-36 pb-1 font-medium">Debit</th><th className="w-36 pb-1 font-medium">Credit</th></tr></thead>
          <tbody>
            {lines.map((l, i) => (
              <tr key={i}>
                <td className="py-1 pr-2">
                  <Select aria-label={`Account, line ${i + 1}`} placeholder="Choose" className="w-full" selectedKey={l.accountId == null ? null : String(l.accountId)}
                    onSelectionChange={(k) => set(i, { accountId: k == null ? null : Number(k) })}>
                    {active.map((a) => <SelectItem key={a.id} id={String(a.id)}>{`${a.code} ${a.name}`}</SelectItem>)}
                  </Select>
                </td>
                <td className="py-1 pr-2"><Input aria-label={`Debit, line ${i + 1}`} inputMode="decimal" value={l.debit} onChange={(e) => set(i, { debit: e.target.value })} /></td>
                <td className="py-1"><Input aria-label={`Credit, line ${i + 1}`} inputMode="decimal" value={l.credit} onChange={(e) => set(i, { credit: e.target.value })} /></td>
              </tr>
            ))}
            <tr className="font-medium">
              <td className="pt-2">
                <Button type="button" variant="secondary" size="small" leadingIcon={RiAddLine} onClick={() => setLines((ls) => [...ls, { accountId: null, debit: "", credit: "" }])}>
                  Add line
                </Button>
              </td>
              <td className="pt-2 tabular-nums">{fmt.money(totals.debit)}</td>
              <td className="pt-2 tabular-nums">{fmt.money(totals.credit)}</td>
            </tr>
          </tbody>
        </table>
        {totals.problem && <p className="text-sm text-text-secondary">{totals.problem}</p>}
        <div className="flex justify-end gap-2 border-t border-separator-border pt-4">
          <Button variant="secondary" onClick={() => onDone(false)}>Cancel</Button>
          <Button disabled={busy || !totals.balanced || !memo.trim()} onClick={submit} leadingIcon={busy ? undefined : RiSave3Line}>
            {busy && <SpinnerGlyph size="xs" className="me-1.5 text-current" />}Post entry
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

// ===== Chart of accounts =====

const BLANK = { code: "", name: "", type: "expense" as ClubAccountType, isBank: false, bankName: "", accountLast4: "", isActive: true };

export function ChartTab({ clubId, accounts, onChanged, onError }: { clubId: number; accounts: ClubAccount[]; onChanged: () => void } & Callbacks) {
  const fmt = useFormat();
  const [editing, setEditing] = useState<number | "new" | null>(null);
  const [form, setForm] = useState(BLANK);
  const [busy, setBusy] = useState(false);

  const open = (a: ClubAccount | null) => {
    setEditing(a ? a.id : "new");
    setForm(a ? { code: a.code, name: a.name, type: a.type, isBank: a.isBank, bankName: a.bankName ?? "", accountLast4: a.accountLast4 ?? "", isActive: a.isActive } : BLANK);
  };

  const submit = async () => {
    setBusy(true);
    try {
      await saveClubAccount(clubId, editing === "new" ? null : editing, {
        ...form, code: form.code.trim(), name: form.name.trim(),
        bankName: form.isBank ? form.bankName.trim() || null : null, accountLast4: form.isBank ? form.accountLast4.trim() || null : null,
      });
      setEditing(null);
      onChanged();
    } catch (err) {
      onError(errorText(err, "Could not save the account."));
    } finally {
      setBusy(false);
    }
  };

  const current = editing && editing !== "new" ? accounts.find((a) => a.id === editing) : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="m-0 max-w-[70ch] text-body-regular text-text-secondary">Every club starts with this chart. Add accounts, rename them, or switch off ones you do not use. An account with entries keeps its type.</p>
        {editing === null && <Button leadingIcon={RiAddLine} onClick={() => open(null)}>Add account</Button>}
      </div>
      {editing !== null && (
        <Card>
          <CardContent className="p-5">
            <form className="grid gap-3 md:grid-cols-6" onSubmit={(e) => { e.preventDefault(); submit(); }}>
              <div className="space-y-1.5">
                <Label htmlFor="a-code">Code</Label>
                <Input id="a-code" required maxLength={10} value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
              </div>
              <div className="space-y-1.5 md:col-span-3">
                <Label htmlFor="a-name">Name</Label>
                <Input id="a-name" required maxLength={120} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </div>
              <Select label="Type" className="w-full md:col-span-2" selectedKey={form.type} isDisabled={!!current?.used}
                onSelectionChange={(k) => { if (k == null) return; const type = String(k) as ClubAccountType; setForm({ ...form, type, isBank: type === "asset" && form.isBank }); }}>
                {ACCOUNT_TYPES.map((t) => <SelectItem key={t.value} id={t.value}>{t.label}</SelectItem>)}
              </Select>
              {form.type === "asset" && (
                <label className="flex items-center gap-2 text-sm md:col-span-2">
                  <input type="checkbox" checked={form.isBank} onChange={(e) => setForm({ ...form, isBank: e.target.checked })} /> This is a bank account
                </label>
              )}
              {form.isBank && (
                <>
                  <div className="space-y-1.5 md:col-span-2">
                    <Label htmlFor="a-bank">Bank</Label>
                    <Input id="a-bank" maxLength={120} value={form.bankName} onChange={(e) => setForm({ ...form, bankName: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="a-last4">Last 4 digits</Label>
                    <Input id="a-last4" inputMode="numeric" maxLength={4} value={form.accountLast4} onChange={(e) => setForm({ ...form, accountLast4: e.target.value })} />
                  </div>
                </>
              )}
              <label className="flex items-center gap-2 text-sm md:col-span-6">
                <input type="checkbox" checked={form.isActive} disabled={!!current?.systemKey} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} /> In use
              </label>
              <div className="flex justify-end gap-2 border-t border-separator-border pt-4 md:col-span-6">
                <Button type="button" variant="secondary" onClick={() => setEditing(null)}>Cancel</Button>
                <Button type="submit" disabled={busy} leadingIcon={busy ? undefined : RiSave3Line}>{busy && <SpinnerGlyph size="xs" className="me-1.5 text-current" />}Save</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}
      <Card>
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full min-w-[640px] text-sm">
            <thead className={HEAD}>
              <tr className="border-b text-left"><th className={TH}>Code</th><th className={TH}>Account</th><th className={TH}>Type</th><th className={`${TH} text-right`}>Balance</th><th className={TH}><span className="sr-only">Actions</span></th></tr>
            </thead>
            <tbody>
              {accounts.map((a) => (
                <tr key={a.id} className={`border-b last:border-0 ${a.isActive ? "" : "text-text-secondary"}`}>
                  <td className="p-3 tabular-nums">{a.code}</td>
                  <td className="p-3">
                    {a.name}
                    {a.isBank && <span className="text-xs text-text-secondary"> {[a.bankName, a.accountLast4 && `ending ${a.accountLast4}`].filter(Boolean).join(", ")}</span>}
                    {!a.isActive && <span className="text-xs"> (not in use)</span>}
                  </td>
                  <td className="p-3">{ACCOUNT_TYPES.find((t) => t.value === a.type)?.label}</td>
                  <td className="p-3 text-right tabular-nums">{fmt.money(a.balance)}</td>
                  <td className="p-3 text-right"><Button size="small" variant="secondary" onClick={() => open(a)}>Edit</Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}

// ===== Reports =====

export function ExportButtons({ clubId, report, params, onError }: { clubId: number; report: AccountsReport; params: Record<string, string | number> } & Callbacks) {
  const [busy, setBusy] = useState<string | null>(null);
  const go = async (format: "csv" | "xlsx" | "pdf") => {
    setBusy(format);
    try {
      saveBlob(await downloadAccountsReport(clubId, report, format, params), `${report}.${format}`);
    } catch {
      onError("The download could not be built.");
    } finally {
      setBusy(null);
    }
  };
  return (
    <div className="flex flex-wrap gap-1.5">
      {(["csv", "xlsx", "pdf"] as const).map((f) => (
        <Button key={f} variant="secondary" size="small" leadingIcon={busy === f ? undefined : RiDownloadLine} disabled={!!busy} onClick={() => go(f)}>
          {busy === f && <SpinnerGlyph size="xs" className="me-1.5 text-current" />}{f === "xlsx" ? "Excel" : f.toUpperCase()}
        </Button>
      ))}
    </div>
  );
}

function Section({ title, lines, total, totalLabel }: { title: string; lines: LedgerReportLine[]; total: number; totalLabel: string }) {
  const fmt = useFormat();
  return (
    <>
      <tr className="border-b"><td colSpan={2} className="px-3 pb-1 pt-4 font-semibold">{title}</td></tr>
      {lines.length === 0 && <tr><td colSpan={2} className="px-3 py-2 text-text-secondary">Nothing in this period.</td></tr>}
      {lines.map((l) => (
        <tr key={l.accountId} className="border-b"><td className="px-3 py-2">{l.code} {l.name}</td><td className="px-3 py-2 text-right tabular-nums">{fmt.money(l.amount)}</td></tr>
      ))}
      <tr className="border-b font-medium"><td className="px-3 py-2">{totalLabel}</td><td className="px-3 py-2 text-right tabular-nums">{fmt.money(total)}</td></tr>
    </>
  );
}

export function ReportsTab({ clubId, accounts, onError }: { clubId: number; accounts: ClubAccount[] } & Callbacks) {
  const today = useToday();
  const [report, setReport] = useState<"profit-loss" | "balance-sheet" | "budget" | "aged">("profit-loss");
  return (
    <div className="space-y-4">
      <div className="max-w-full overflow-x-auto">
        <SegmentedControl aria-label="Report" selectedKeys={[report]}
          onSelectionChange={(keys) => { const k = [...keys][0]; if (k) setReport(k as typeof report); }}>
          {([["profit-loss", "Profit and loss"], ["balance-sheet", "Balance sheet"], ["budget", "Budget against actual"], ["aged", "Dues owed by age"]] as const).map(([k, label]) => (
            <SegmentedControlItem key={k} id={k}>{label}</SegmentedControlItem>
          ))}
        </SegmentedControl>
      </div>
      {report === "profit-loss" && <ProfitLossReport clubId={clubId} today={today} onError={onError} />}
      {report === "balance-sheet" && <BalanceSheetReport clubId={clubId} today={today} onError={onError} />}
      {report === "budget" && <BudgetVsActual clubId={clubId} accounts={accounts} onError={onError} />}
      {report === "aged" && <AgedBalances clubId={clubId} today={today} onError={onError} />}
    </div>
  );
}

function ProfitLossReport({ clubId, today, onError }: { clubId: number; today: string } & Callbacks) {
  const fmt = useFormat();
  const year = rotaryYearRange(today);
  const [from, setFrom] = useState(year.from);
  const [to, setTo] = useState(year.to);
  const [data, setData] = useState<ProfitAndLoss | null>(null);
  useEffect(() => {
    if (!from || !to) return;
    setData(null);
    getProfitAndLoss(clubId, from, to).then(setData).catch((err) => onError(errorText(err, "Could not build the report.")));
  }, [clubId, from, to, onError]);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <FieldInput label="From" type="date" value={from} onChange={(v) => setFrom(v)} />
        <FieldInput label="To" type="date" value={to} onChange={(v) => setTo(v)} />
        <div className="sm:ms-auto"><ExportButtons clubId={clubId} report="profit-loss" params={{ from, to }} onError={onError} /></div>
      </div>
      {!data ? <TableSkeleton rows={6} /> : (
        <Card><CardContent className="overflow-x-auto p-0">
          <table className="w-full text-sm"><tbody>
            <Section title="Income" lines={data.income} total={data.totalIncome} totalLabel="Total income" />
            <Section title="Expenses" lines={data.expenses} total={data.totalExpenses} totalLabel="Total expenses" />
            <tr className="font-semibold"><td className="px-3 py-3">{data.net < 0 ? "Deficit" : "Surplus"}</td><td className="px-3 py-3 text-right tabular-nums">{fmt.money(data.net)}</td></tr>
          </tbody></table>
        </CardContent></Card>
      )}
    </div>
  );
}

function BalanceSheetReport({ clubId, today, onError }: { clubId: number; today: string } & Callbacks) {
  const fmt = useFormat();
  const [asOf, setAsOf] = useState(today);
  const [data, setData] = useState<BalanceSheet | null>(null);
  useEffect(() => {
    if (!asOf) return;
    setData(null);
    getBalanceSheet(clubId, asOf).then(setData).catch((err) => onError(errorText(err, "Could not build the report.")));
  }, [clubId, asOf, onError]);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <FieldInput label="As of" type="date" value={asOf} onChange={(v) => setAsOf(v)} />
        <div className="sm:ms-auto"><ExportButtons clubId={clubId} report="balance-sheet" params={{ asOf }} onError={onError} /></div>
      </div>
      {!data ? <TableSkeleton rows={6} /> : (
        <Card><CardContent className="overflow-x-auto p-0">
          <table className="w-full text-sm"><tbody>
            <Section title="Assets" lines={data.assets} total={data.totalAssets} totalLabel="Total assets" />
            <Section title="Liabilities" lines={data.liabilities} total={data.totalLiabilities} totalLabel="Total liabilities" />
            <Section title="Club funds" lines={[...data.equity, { accountId: -1, code: "", name: "Surplus to date", amount: data.currentEarnings }]}
              total={data.totalEquity} totalLabel="Total club funds" />
            <tr className="font-semibold">
              <td className="px-3 py-3">Liabilities and club funds</td>
              <td className="px-3 py-3 text-right tabular-nums">{fmt.money(data.totalLiabilities + data.totalEquity)}</td>
            </tr>
          </tbody></table>
          {!data.balanced && <p className="p-3 text-sm text-status-rose-text">The books do not balance. Tell ROW support.</p>}
        </CardContent></Card>
      )}
    </div>
  );
}

function BudgetVsActual({ clubId, accounts, onError }: { clubId: number; accounts: ClubAccount[] } & Callbacks) {
  const fmt = useFormat();
  const [years, setYears] = useState<RotaryYear[]>([]);
  const [yearId, setYearId] = useState<number | null>(null);
  const [data, setData] = useState<BudgetReport | null>(null);
  const [edits, setEdits] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    getRotaryYears()
      .then((ys) => {
        const sorted = [...ys].sort((a, b) => b.startDate.localeCompare(a.startDate));
        setYears(sorted);
        setYearId(sorted.find((y) => y.isCurrent)?.id ?? sorted[0]?.id ?? null);
      })
      .catch(() => onError("Could not load the Rotary years."));
  }, [onError]);

  const load = () => {
    if (!yearId) return;
    setData(null);
    getBudgetReport(clubId, yearId)
      .then((r) => { setData(r); setEdits({}); })
      .catch((err) => onError(errorText(err, "Could not build the report.")));
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(load, [clubId, yearId]);

  const budgetable = accounts.filter((a) => a.isActive && (a.type === "income" || a.type === "expense"));
  const lineFor = (id: number) => data?.report.lines.find((l) => l.accountId === id);
  const invalid = Object.values(edits).some((v) => v.trim() !== "" && parseAmount(v) === null);

  const save = async () => {
    if (!yearId) return;
    setBusy(true);
    try {
      await saveBudget(clubId, yearId, Object.entries(edits).map(([id, v]) => ({ accountId: Number(id), amount: parseAmount(v) ?? 0 })));
      setSaved(true);
      load();
    } catch (err) {
      onError(errorText(err, "Could not save the budget."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <Select label="Rotary year" className="w-full sm:w-44" selectedKey={yearId == null ? null : String(yearId)}
          onSelectionChange={(k) => { if (k == null) return; setYearId(Number(k)); setSaved(false); }}>
          {years.map((y) => <SelectItem key={y.id} id={String(y.id)}>{y.yearLabel}</SelectItem>)}
        </Select>
        <div className="flex flex-wrap gap-2 sm:ms-auto">
          {yearId && <ExportButtons clubId={clubId} report="budget" params={{ yearId }} onError={onError} />}
          <Button leadingIcon={busy ? undefined : RiSave3Line} disabled={busy || invalid || Object.keys(edits).length === 0} onClick={save}>
            {busy && <SpinnerGlyph size="xs" className="me-1.5 text-current" />}Save budget
          </Button>
        </div>
      </div>
      {saved && <p className="text-sm text-text-secondary" role="status">Budget saved.</p>}
      {!data ? <TableSkeleton rows={8} /> : (
        <Card><CardContent className="overflow-x-auto p-0">
          <table className="w-full min-w-[720px] text-sm">
            <thead className={HEAD}>
              <tr className="border-b text-left">
                <th className={TH}>Account</th><th className={`${TH} w-40`}>Budget</th><th className={`${TH} text-right`}>Actual</th>
                <th className={`${TH} text-right`}>Variance</th><th className={`${TH} text-right`}>Used</th>
              </tr>
            </thead>
            <tbody>
              {(["income", "expense"] as const).map((type) => (
                <BudgetRows key={type} title={type === "income" ? "Income" : "Expenses"}
                  accounts={budgetable.filter((a) => a.type === type)} lineFor={lineFor} edits={edits}
                  onEdit={(id, v) => { setEdits((e) => ({ ...e, [id]: v })); setSaved(false); }} money={fmt.money} />
              ))}
              <tr className="font-medium">
                <td className="p-3">Planned surplus / actual surplus</td>
                <td className="p-3 tabular-nums">{fmt.money(data.report.budgetIncome - data.report.budgetExpenses)}</td>
                <td className="p-3 text-right tabular-nums">{fmt.money(data.report.actualIncome - data.report.actualExpenses)}</td>
                <td colSpan={2} />
              </tr>
            </tbody>
          </table>
          <p className="p-3 text-xs text-text-secondary">Variance is positive when it helps the club: more income than planned, or less spent.</p>
        </CardContent></Card>
      )}
    </div>
  );
}

function BudgetRows({ title, accounts, lineFor, edits, onEdit, money }: {
  title: string; accounts: ClubAccount[]; lineFor: (id: number) => { budget: number; actual: number; variance: number; percentUsed: number | null } | undefined;
  edits: Record<number, string>; onEdit: (id: number, v: string) => void; money: (n: number) => string;
}) {
  return (
    <>
      <tr className="border-b"><td colSpan={5} className="px-3 pb-1 pt-4 font-semibold">{title}</td></tr>
      {accounts.map((a) => {
        const l = lineFor(a.id);
        const value = edits[a.id] ?? (l?.budget ? String(l.budget) : "");
        return (
          <tr key={a.id} className="border-b">
            <td className="p-3">{a.code} {a.name}</td>
            <td className="p-2"><Input aria-label={`Budget for ${a.name}`} inputMode="decimal" value={value} onChange={(e) => onEdit(a.id, e.target.value)} /></td>
            <td className="p-3 text-right tabular-nums">{money(l?.actual ?? 0)}</td>
            <td className={`p-3 text-right tabular-nums ${(l?.variance ?? 0) < 0 ? "text-status-rose-text" : ""}`}>{l ? money(l.variance) : ""}</td>
            <td className="p-3 text-right tabular-nums">{l?.percentUsed != null ? `${l.percentUsed}%` : ""}</td>
          </tr>
        );
      })}
    </>
  );
}
