"use client";

// M18 Gate: live check-in, categories, scan limits, scanner booths and their sign-ins, gate settings, scan log,
// gate reports and exports.

import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Tab, TabList, TabPanel, Tabs } from "@/components/base/tabs/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { NativeSelect } from "@/components/ui/native-select";
import { confirmDialog } from "@/lib/confirm";
import { useFormat } from "@/hooks/useFormat";
import { EventHero } from "@/components/events/EventHero";
import { AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { cx } from "@/utils/cx";
import {
  EventsData, EventsError, Field, Figures, Pager, Panel, SimpleTable, useEventId, useEventsAction, useEventsData,
} from "@/components/events/EventsData";
import { toEventsError, type EventsApiError } from "@/lib/events/http";
import {
  BOOTH_TYPES, SCAN_STATUSES, SCAN_STATUS_LABELS, boothUsername, createBooth, deleteBooth, deleteCategory, exportGateReport, exportScanLog,
  getBooths, getCategories, getGateLive, getGateSettings, getGateStats, getGateSummary, getLimits, getScanLog,
  resetBoothPassword, saveCategory, saveGateSettings, saveLimits, updateBooth,
  type Booth, type BoothCredentials, type Category, type GateLive, type GateScanFeedRow, type LimitCell, type LimitMatrix,
  type ScanLogFilters,
} from "@/lib/events/gate";

const statusText = (s: string) => SCAN_STATUS_LABELS[s] ?? s;

export default function EventGatePage() {
  const eventId = useEventId();
  // ?tab= opens a section (links from the event setup checklist).
  const asked = useSearchParams()?.get("tab") ?? "";
  const tab = ["live", "categories", "limits", "booths", "log", "reports", "settings"].includes(asked) ? asked : "live";
  return (
    <div className="space-y-6">
      <EventHero section="Gate" lead="Check-in at the gate: who may enter where, how often, and who has come in." />
      <Tabs defaultSelectedKey={tab}>
        <TabList aria-label="Gate sections" className="overflow-x-auto">
          <Tab id="live">Live</Tab>
          <Tab id="categories">Categories</Tab>
          <Tab id="limits">Scan limits</Tab>
          <Tab id="booths">Scanners</Tab>
          <Tab id="log">Scan log</Tab>
          <Tab id="reports">Reports</Tab>
          <Tab id="settings">Settings</Tab>
        </TabList>
        <TabPanel id="live"><LiveTab eventId={eventId} /></TabPanel>
        <TabPanel id="categories"><CategoriesTab eventId={eventId} /></TabPanel>
        <TabPanel id="limits"><LimitsTab eventId={eventId} /></TabPanel>
        <TabPanel id="booths"><BoothsTab eventId={eventId} /></TabPanel>
        <TabPanel id="log"><ScanLogTab eventId={eventId} /></TabPanel>
        <TabPanel id="reports"><ReportsTab eventId={eventId} /></TabPanel>
        <TabPanel id="settings"><SettingsTab eventId={eventId} /></TabPanel>
      </Tabs>
    </div>
  );
}

/** Reads /live every 5 s while the tab is visible; new scans are added on top. */
function LiveTab({ eventId }: { eventId: string }) {
  const fmt = useFormat();
  const [live, setLive] = useState<GateLive | null>(null);
  const [feed, setFeed] = useState<GateScanFeedRow[]>([]);
  const [error, setError] = useState<EventsApiError | null>(null);
  const cursor = useRef<string | null>(null);
  useEffect(() => {
    let stopped = false;
    let ctl: AbortController | null = null;
    const tick = async () => {
      if (document.hidden) return;
      ctl = new AbortController();
      try {
        const d = await getGateLive(eventId, cursor.current, ctl.signal);
        if (stopped) return;
        cursor.current = d.cursor ?? cursor.current;
        setLive(d);
        setFeed((old) => {
          const known = new Set(old.map((r) => r.scanId));
          return [...d.feed.filter((r) => !known.has(r.scanId)), ...old].slice(0, 100);
        });
        setError(null);
      } catch (e) {
        if (!stopped) setError(toEventsError(e));
      }
    };
    void tick();
    const id = setInterval(tick, 5000);
    return () => { stopped = true; clearInterval(id); ctl?.abort(); };
  }, [eventId]);
  if (!live) return error ? <EventsError error={error} /> : <EventsData state={{ data: undefined, error: null, loading: true, reload: () => {} }} skeleton="tiles">{() => null}</EventsData>;
  const r = live.realtime;
  return (
    <div className="space-y-4">
      {error && <EventsError error={error} />}
      {!live.badgesEnabled && <p className="rounded-2lg border border-separator-border bg-background-secondary-default p-3 text-body-regular">Badges are off for this event, so nobody can be scanned yet. Turn them on in Settings.</p>}
      <Figures items={[
        { label: "Checked in", value: `${r.checkedIn} of ${r.registrants}` }, { label: "Check-in rate", value: `${r.ratePercent}%` },
        { label: "Scans today", value: r.scansToday }, { label: "Last 5 minutes", value: r.last5Minutes },
      ]} />
      <p className="text-body-regular text-text-secondary">
        {r.busiestBoothToday ? `Busiest scanner today: ${r.busiestBoothToday.name} (${r.busiestBoothToday.scans}). ` : ""}Updated {fmt.dateTime(r.asOf)}.
      </p>
      <Panel title="Latest scans">
        {feed.length === 0 ? <p className="text-body-regular text-text-secondary">No scans yet.</p> : (
          <SimpleTable rows={feed} rowKey={(x) => x.scanId} columns={[
            { header: "Time", cell: (x) => fmt.dateTime(x.at) },
            { header: "Scanner", cell: (x) => x.boothName },
            { header: "Person", cell: (x) => x.name ?? x.code ?? "Unknown" },
            { header: "Result", cell: (x) => <span className={x.status === "success" ? "" : "text-destructive"}>{statusText(x.status)}</span> },
          ]} />
        )}
      </Panel>
    </div>
  );
}

function CategoriesTab({ eventId }: { eventId: string }) {
  const state = useEventsData(`gcats:${eventId}`, (s) => getCategories(eventId, s));
  const [edit, setEdit] = useState<{ id: string | null; name: string; color: string; description: string } | null>(null);
  const { busy, run } = useEventsAction();
  const save = async () => {
    if (!edit?.name.trim()) return;
    if (await run(() => saveCategory(eventId, edit.id, { name: edit.name.trim(), color: edit.color || null, description: edit.description.trim() || null }), "Category saved")) {
      setEdit(null);
      state.reload();
    }
  };
  return (
    <div className="space-y-4">
      <Panel title={edit?.id ? "Edit category" : "Categories"} description="Delegate, speaker, volunteer and so on. Badges and scan limits follow the category."
        actions={!edit && <Button size="sm" onClick={() => setEdit({ id: null, name: "", color: "#1f4e8c", description: "" })}>Add category</Button>}>
        {edit && (
          <div className="flex flex-wrap items-end gap-3">
            <Field label="Name" htmlFor="catName"><Input id="catName" maxLength={80} value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
            <Field label="Colour" htmlFor="catColor"><Input id="catColor" type="color" className="w-16" value={edit.color} onChange={(e) => setEdit({ ...edit, color: e.target.value })} /></Field>
            <Field label="Description" htmlFor="catDesc"><Input id="catDesc" maxLength={250} value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></Field>
            <Button disabled={busy || !edit.name.trim()} onClick={save}>Save</Button>
            <Button variant="outline" onClick={() => setEdit(null)}>Cancel</Button>
          </div>
        )}
      </Panel>
      <EventsData state={state} isEmpty={(d) => d.length === 0} emptyText="No categories yet.">
        {(d) => (
          <SimpleTable rows={[...d].sort((a, b) => a.displayOrder - b.displayOrder)} rowKey={(c) => c.id} columns={[
            { header: "Category", cell: (c) => <span className="flex items-center gap-2"><span aria-hidden className="inline-block h-3 w-3 rounded-sm border" style={{ background: c.color ?? "transparent" }} />{c.name}</span> },
            { header: "Description", cell: (c) => c.description ?? "" },
            { header: "People", cell: (c) => c.attendeeCount },
            { header: "", cell: (c) => (
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => setEdit({ id: c.id, name: c.name, color: c.color ?? "#1f4e8c", description: c.description ?? "" })}>Edit</Button>
                <Button size="sm" variant="outline" disabled={busy} onClick={async () => {
                  if (!(await confirmDialog({ title: "Delete category", message: `Delete "${c.name}"?`, destructive: true, confirmLabel: "Delete" }))) return;
                  if (await run(() => deleteCategory(eventId, c.id), "Category deleted")) state.reload();
                }}>Delete</Button>
              </div>
            ) },
          ]} />
        )}
      </EventsData>
    </div>
  );
}

function LimitsTab({ eventId }: { eventId: string }) {
  const state = useEventsData(`limits:${eventId}`, (s) => getLimits(eventId, s));
  return (
    <EventsData state={state} skeleton="table" isEmpty={(m) => m.categories.length === 0} emptyText="Add categories first, then set how often each may be scanned.">
      {(m) => <LimitsForm key={JSON.stringify(m)} eventId={eventId} matrix={m} onSaved={state.reload} />}
    </EventsData>
  );
}

function LimitsForm({ eventId, matrix, onSaved }: { eventId: string; matrix: LimitMatrix; onSaved: () => void }) {
  const key = (c: string, t: string) => `${c}|${t}`;
  const [cells, setCells] = useState<Record<string, string>>(() =>
    Object.fromEntries(matrix.categoryType.map((x) => [key(x.categoryId, x.boothType), x.limit == null ? "" : String(x.limit)])));
  const { busy, run } = useEventsAction();
  const payload: LimitCell[] = matrix.categories.flatMap((c) => matrix.boothTypes.map((t) => {
    const v = cells[key(c.id, t)] ?? "";
    return { level: "category_type" as const, categoryId: c.id, boothType: t, limit: v === "" ? null : Math.max(0, Number(v)) };
  }));
  return (
    <Panel title="Scan limits" description="How many times a person of each category may be scanned at each kind of scanner. Empty means no limit; 0 means not allowed.">
      <AgTable label="Scan limits per category and scanner kind">
          <thead><tr><th scope="col" className={agTh}>Category</th>{matrix.boothTypes.map((t) => <th key={t} scope="col" className={cx(agTh, "capitalize")}>{t}</th>)}</tr></thead>
          <tbody>
            {matrix.categories.map((c) => (
              <tr key={c.id}>
                <th scope="row" className={cx(agTd, "text-start text-body-semibold")}>{c.name}</th>
                {matrix.boothTypes.map((t) => (
                  <td key={t} className={cx(agTd, "py-2")}>
                    <Input aria-label={`${c.name} at ${t}`} type="number" min={0} className="w-20" value={cells[key(c.id, t)] ?? ""}
                      onChange={(e) => setCells({ ...cells, [key(c.id, t)]: e.target.value })} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
      </AgTable>
      {matrix.boothTypes.length === 0 && <p className="text-body-regular text-text-secondary">Add a scanner first: limits are set per kind of scanner.</p>}
      <Button disabled={busy || matrix.boothTypes.length === 0} onClick={async () => { if (await run(() => saveLimits(eventId, payload), "Limits saved")) onSaved(); }}>Save limits</Button>
    </Panel>
  );
}

function BoothsTab({ eventId }: { eventId: string }) {
  const fmt = useFormat();
  const booths = useEventsData(`booths:${eventId}`, (s) => getBooths(eventId, s));
  const cats = useEventsData(`gcats:${eventId}`, (s) => getCategories(eventId, s));
  const [edit, setEdit] = useState<(Partial<Booth> & { password?: string }) | null>(null);
  const [shown, setShown] = useState<BoothCredentials | null>(null);
  const { busy, run } = useEventsAction();
  const save = async () => {
    if (!edit?.name?.trim()) return;
    const body = { name: edit.name.trim(), type: edit.type ?? "entry", isActive: edit.isActive ?? true, allowedCategoryIds: edit.allowedCategoryIds ?? [], username: edit.username?.trim() || boothUsername(edit.name), password: edit.password || undefined };
    if (edit.id) {
      if (await run(() => updateBooth(eventId, edit.id as string, body), "Scanner saved")) { setEdit(null); booths.reload(); }
    } else {
      const r = await run(() => createBooth(eventId, body), "Scanner added");
      if (r) { setShown(r.credentials); setEdit(null); booths.reload(); }
    }
  };
  return (
    <div className="space-y-4">
      {shown && (
        <div role="status" className="space-y-1 rounded-2lg border border-accent-500 bg-background-tertiary-default p-4">
          <p className="font-medium">Scanner sign-in. Copy it now: the password is not shown again.</p>
          <p className="text-sm">Event code: <code>{shown.eventSlug}</code> · Username: <code>{shown.username}</code> · Password: <code>{shown.password}</code></p>
          <Button size="sm" variant="outline" onClick={() => setShown(null)}>Done</Button>
        </div>
      )}
      <Panel title={edit ? (edit.id ? "Edit scanner" : "New scanner") : "Scanners"} description="Each gate, food counter or kit desk is a scanner with its own sign-in for the scanner app."
        actions={!edit && <Button size="sm" onClick={() => setEdit({ type: "entry", isActive: true, allowedCategoryIds: [] })}>Add scanner</Button>}>
        {edit && (
          <div className="space-y-3">
            <div className="grid gap-3 md:grid-cols-4">
              <Field label="Name" htmlFor="bName"><Input id="bName" maxLength={80} value={edit.name ?? ""} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
              <Field label="Kind" htmlFor="bType">
                <NativeSelect id="bType" value={edit.type ?? "entry"} onChange={(e) => setEdit({ ...edit, type: e.target.value })}>
                  {BOOTH_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                </NativeSelect>
              </Field>
              <Field label="Username" htmlFor="bUser" hint="Left empty, one is made for you."><Input id="bUser" maxLength={60} autoComplete="off" value={edit.username ?? ""} onChange={(e) => setEdit({ ...edit, username: e.target.value })} /></Field>
              <Field label={edit.id ? "New password" : "Password"} htmlFor="bPass" hint="Left empty, one is made for you."><Input id="bPass" type="password" autoComplete="new-password" value={edit.password ?? ""} onChange={(e) => setEdit({ ...edit, password: e.target.value })} /></Field>
            </div>
            <fieldset>
              <legend className="text-sm font-medium">Categories allowed here (none ticked: all)</legend>
              <div className="mt-1 flex flex-wrap gap-3">
                {(cats.data ?? []).map((c) => (
                  <label key={c.id} className="flex items-center gap-1 text-sm">
                    <input type="checkbox" checked={(edit.allowedCategoryIds ?? []).includes(c.id)}
                      onChange={(e) => setEdit({ ...edit, allowedCategoryIds: e.target.checked ? [...(edit.allowedCategoryIds ?? []), c.id] : (edit.allowedCategoryIds ?? []).filter((x) => x !== c.id) })} />
                    {c.name}
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="flex items-center gap-2">
              <Switch id="bActive" checked={edit.isActive ?? true} onCheckedChange={(v) => setEdit({ ...edit, isActive: v })} />
              <label htmlFor="bActive" className="text-sm">Scanner can sign in</label>
            </div>
            <div className="flex gap-2"><Button disabled={busy || !edit.name?.trim()} onClick={save}>Save</Button><Button variant="outline" onClick={() => setEdit(null)}>Cancel</Button></div>
          </div>
        )}
      </Panel>
      <EventsData state={booths} isEmpty={(d) => d.length === 0} emptyText="No scanners yet.">
        {(d) => (
          <SimpleTable rows={d} rowKey={(b) => b.id} columns={[
            { header: "Scanner", cell: (b) => <><strong>{b.name}</strong><span className="block text-xs capitalize text-text-secondary">{b.type}{b.isActive ? "" : " · off"}</span></> },
            { header: "Username", cell: (b) => <code>{b.username}</code> },
            { header: "Categories", cell: (b) => (b.allowedCategoryIds.length === 0 ? "All" : b.allowedCategoryIds.map((id) => cats.data?.find((c: Category) => c.id === id)?.name ?? "?").join(", ")) },
            { header: "Last sign-in", cell: (b) => (b.lastLoginAt ? fmt.dateTime(b.lastLoginAt) : "Never") },
            { header: "", cell: (b) => (
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => setEdit({ ...b, password: "" })}>Edit</Button>
                <Button size="sm" variant="outline" disabled={busy} onClick={async () => {
                  if (!(await confirmDialog({ title: "New password", message: `Make a new password for ${b.name}? The scanner app signs out.`, confirmLabel: "Make new password" }))) return;
                  const c = await run(() => resetBoothPassword(eventId, b.id));
                  if (c) setShown(c);
                }}>New password</Button>
                <Button size="sm" variant="outline" disabled={busy} onClick={async () => {
                  if (!(await confirmDialog({ title: "Delete scanner", message: `Delete ${b.name}? Its scans stay in the log.`, destructive: true, confirmLabel: "Delete" }))) return;
                  if (await run(() => deleteBooth(eventId, b.id), "Scanner deleted")) booths.reload();
                }}>Delete</Button>
              </div>
            ) },
          ]} />
        )}
      </EventsData>
    </div>
  );
}

function ScanLogTab({ eventId }: { eventId: string }) {
  const fmt = useFormat();
  const [f, setF] = useState<ScanLogFilters>({ page: 1 });
  const booths = useEventsData(`booths:${eventId}`, (s) => getBooths(eventId, s));
  const state = useEventsData(`scans:${eventId}:${JSON.stringify(f)}`, (s) => getScanLog(eventId, f, s));
  const { busy, run } = useEventsAction();
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Scanner" htmlFor="slBooth">
          <NativeSelect id="slBooth" value={f.boothId ?? ""} onChange={(e) => setF({ ...f, boothId: e.target.value || undefined, page: 1 })}>
            <option value="">All scanners</option>
            {(booths.data ?? []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </NativeSelect>
        </Field>
        <Field label="Result" htmlFor="slStatus">
          <NativeSelect id="slStatus" value={f.status ?? ""} onChange={(e) => setF({ ...f, status: e.target.value || undefined, page: 1 })}>
            <option value="">Any result</option>
            {SCAN_STATUSES.map((s) => <option key={s} value={s}>{statusText(s)}</option>)}
          </NativeSelect>
        </Field>
        <Field label="From" htmlFor="slFrom"><Input id="slFrom" type="date" value={f.from ?? ""} onChange={(e) => setF({ ...f, from: e.target.value || undefined, page: 1 })} /></Field>
        <Field label="To" htmlFor="slTo"><Input id="slTo" type="date" value={f.to ?? ""} onChange={(e) => setF({ ...f, to: e.target.value || undefined, page: 1 })} /></Field>
        <Button variant="outline" disabled={busy} onClick={() => run(() => exportScanLog(eventId, f))}>Export</Button>
      </div>
      <EventsData state={state} isEmpty={(d) => d.items.length === 0} emptyText="No scans match.">
        {(d) => (
          <div className="space-y-2">
            <SimpleTable rows={d.items} rowKey={(r) => r.id} columns={[
              { header: "Time", cell: (r) => fmt.dateTime(r.scannedAt) },
              { header: "Scanner", cell: (r) => r.boothName ?? "" },
              { header: "Person", cell: (r) => <>{r.name ?? "Unknown"}<span className="block text-caption-1-medium text-text-secondary">{r.code}</span></> },
              { header: "Result", cell: (r) => <>{statusText(r.status)}{r.scanNumber != null && ` (scan ${r.scanNumber})`}{r.reason && <span className="block text-caption-1-medium text-text-secondary">{r.reason}</span>}</> },
            ]} />
            <Pager page={d.page} pageSize={d.pageSize} total={d.total} onPage={(p) => setF({ ...f, page: p })} />
          </div>
        )}
      </EventsData>
    </div>
  );
}

function ReportsTab({ eventId }: { eventId: string }) {
  const [q, setQ] = useState<{ categoryId?: string; checkedIn?: "yes" | "no"; q?: string; page: number }>({ page: 1 });
  const cats = useEventsData(`gcats:${eventId}`, (s) => getCategories(eventId, s));
  const state = useEventsData(`gsum:${eventId}:${JSON.stringify(q)}`, (s) => getGateSummary(eventId, q, s));
  const { busy, run } = useEventsAction();
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Category" htmlFor="grCat">
          <NativeSelect id="grCat" value={q.categoryId ?? ""} onChange={(e) => setQ({ ...q, categoryId: e.target.value || undefined, page: 1 })}>
            <option value="">All categories</option>
            {(cats.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </NativeSelect>
        </Field>
        <Field label="Checked in" htmlFor="grIn">
          <NativeSelect id="grIn" value={q.checkedIn ?? ""} onChange={(e) => setQ({ ...q, checkedIn: (e.target.value || undefined) as "yes" | "no" | undefined, page: 1 })}>
            <option value="">Everyone</option><option value="yes">Checked in</option><option value="no">Not yet</option>
          </NativeSelect>
        </Field>
        <Field label="Search" htmlFor="grQ"><Input id="grQ" placeholder="Name or code" defaultValue={q.q} onKeyDown={(e) => { if (e.key === "Enter") setQ({ ...q, q: e.currentTarget.value || undefined, page: 1 }); }} /></Field>
        <Button variant="outline" disabled={busy} onClick={() => run(() => exportGateReport(eventId, "summary", "xlsx", q.categoryId))}>Export scan summary</Button>
        <Button variant="outline" disabled={busy} onClick={() => run(() => exportGateReport(eventId, "attendees", "xlsx", q.categoryId))}>Export attendees</Button>
      </div>
      <EventsData state={state}>
        {(r) => (
          <div className="space-y-3">
            <Figures items={[
              { label: "Registrants", value: r.totals.registrants }, { label: "Checked in", value: r.totals.checkedIn },
              { label: "Check-in rate", value: `${r.totals.checkInRatePercent}%` }, { label: "Total scans", value: r.totals.totalScans },
            ]} />
            {r.rows.items.length === 0 ? <p className="m-0 rounded-2lg border border-dashed border-border-button-default bg-background-secondary-default px-6 py-8 text-center text-body-regular text-text-secondary">No badges match.</p> : (
              <SimpleTable rows={r.rows.items} rowKey={(x) => x.badgeId} columns={[
                { header: "Person", cell: (x) => <>{x.name ?? "Unknown"}<span className="block text-caption-1-medium text-text-secondary">{x.code}</span></> },
                { header: "Categories", cell: (x) => x.categories.map((c) => c.name).join(", ") },
                { header: "Scans", cell: (x) => x.totalScans },
                ...r.booths.map((b) => ({ header: b.name, cell: (x: (typeof r.rows.items)[number]) => x.perBooth.find((p) => p.boothId === b.boothId)?.count ?? 0 })),
              ]} />
            )}
            <Pager page={r.rows.page} pageSize={r.rows.pageSize} total={r.rows.total} onPage={(p) => setQ({ ...q, page: p })} />
          </div>
        )}
      </EventsData>
    </div>
  );
}

function SettingsTab({ eventId }: { eventId: string }) {
  const state = useEventsData(`gset:${eventId}`, (s) => getGateSettings(eventId, s));
  const stats = useEventsData(`gstats:${eventId}`, (s) => getGateStats(eventId, s));
  const [code, setCode] = useState<string | null>(null);
  const { busy, run } = useEventsAction();
  return (
    <EventsData state={state} skeleton="form">
      {(g) => (
        <div className="space-y-4">
          <Panel title="Gate settings">
            <div className="flex items-center gap-3">
              <Switch id="badgesOn" checked={g.badgesEnabled} disabled={busy}
                onCheckedChange={async (v) => { if (await run(() => saveGateSettings(eventId, { badgesEnabled: v }), v ? "Badges on" : "Badges off")) state.reload(); }} />
              <label htmlFor="badgesOn" className="text-sm">Badges and QR scanning for this event ({g.badgeCount} {g.badgeCount === 1 ? "badge" : "badges"})</label>
            </div>
            <Field label="Scanner login code" htmlFor="loginCode" hint="Volunteers type this code in the scanner app to reach this event's scanners.">
              <div className="flex gap-2">
                <Input id="loginCode" maxLength={20} className="max-w-xs" value={code ?? g.loginCode ?? ""} onChange={(e) => setCode(e.target.value)} />
                <Button disabled={busy || code === null} onClick={async () => { if (await run(() => saveGateSettings(eventId, { loginCode: code ?? "" }), "Login code saved")) { setCode(null); state.reload(); } }}>Save</Button>
              </div>
            </Field>
          </Panel>
          <EventsData state={stats} skeleton="tiles">
            {(s) => (
              <Panel title="Scanner totals">
                <Figures items={[{ label: "Active badges", value: s.activeBadges }, { label: "Checked in", value: s.checkedIn }, { label: "Scans today", value: s.todayScans }, { label: "All scans", value: s.totalScans }]} />
                {s.booths.length > 0 && <SimpleTable rows={s.booths} rowKey={(b) => b.boothId} columns={[
                  { header: "Scanner", cell: (b) => b.name }, { header: "Today", cell: (b) => b.today }, { header: "All", cell: (b) => b.total },
                ]} />}
              </Panel>
            )}
          </EventsData>
        </div>
      )}
    </EventsData>
  );
}
