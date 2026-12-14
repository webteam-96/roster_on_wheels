"use client";

// M23 CCT (contact and referral exchange): settings, sessions, and the present screen shown on the hall display.

import { useEffect, useState } from "react";
import { Tab, TabList, TabPanel, Tabs } from "@/components/base/tabs/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { confirmDialog } from "@/lib/confirm";
import { useFormat } from "@/hooks/useFormat";
import { EventHero } from "@/components/events/EventHero";
import {
  EventsData, Field, Figures, Panel, SimpleTable, useEventId, useEventsAction, useEventsData,
} from "@/components/events/EventsData";
import {
  CCT_GROUPS_MAX, CCT_LABEL_MAX, deleteCctNotes, deleteCctSession, exportCct, getCctDashboard, getCctSessions, getCctSettings,
  getCctUsage, saveCctSettings, startCctSession, type CctDashboard, type CctSettings,
} from "@/lib/events/cct";

export default function EventCctPage() {
  const eventId = useEventId();
  return (
    <div className="space-y-6">
      <EventHero section="CCT" lead="Members pass contacts and referrals to each other during the event." />
      <Tabs defaultSelectedKey="present">
        <TabList aria-label="Cct sections" className="overflow-x-auto">
          <Tab id="present">Present screen</Tab>
          <Tab id="sessions">Sessions</Tab>
          <Tab id="settings">Settings</Tab>
        </TabList>
        <TabPanel id="present"><PresentTab eventId={eventId} /></TabPanel>
        <TabPanel id="sessions"><SessionsTab eventId={eventId} /></TabPanel>
        <TabPanel id="settings"><SettingsTab eventId={eventId} /></TabPanel>
      </Tabs>
    </div>
  );
}

/** The live figures for the hall screen; reads again every 10 s, and can go full screen. */
function PresentTab({ eventId }: { eventId: string }) {
  const [tick, setTick] = useState(0);
  const state = useEventsData(`cctdash:${eventId}:${tick}`, (s) => getCctDashboard(eventId, undefined, s));
  const { busy, run } = useEventsAction();
  useEffect(() => {
    const id = setInterval(() => { if (!document.hidden) setTick((t) => t + 1); }, 10000);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => document.getElementById("cct-present")?.requestFullscreen?.()}>Full screen</Button>
        <Button variant="outline" disabled={busy} onClick={() => run(() => exportCct(eventId, undefined, "xlsx"))}>Export current session</Button>
      </div>
      <EventsData state={state} skeleton="tiles">{(d) => <Present d={d} />}</EventsData>
    </div>
  );
}

function Present({ d }: { d: CctDashboard }) {
  const fmt = useFormat();
  return (
    <div id="cct-present" className="space-y-4 bg-background p-4">
      <div>
        <h3 className="text-3xl font-bold text-primary">{d.eventName}</h3>
        <p className="text-text-secondary">{d.session.name} · updated {fmt.dateTime(d.generatedAt)}</p>
      </div>
      <Figures items={[
        { label: "Referrals passed", value: d.totals.references }, { label: "In the last hour", value: d.totals.lastHour },
        { label: "Members taking part", value: `${d.totals.participation}%` }, { label: "Givers", value: d.totals.referrers },
      ]} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Top givers">
          {d.topReferrers.length === 0 ? <p className="text-body-regular text-text-secondary">None yet.</p> : (
            <ol className="space-y-1">{d.topReferrers.slice(0, 10).map((p, i) => <li key={`${p.name}${i}`} className="flex justify-between"><span>{i + 1}. {p.name}{p.company && <span className="text-text-secondary">, {p.company}</span>}</span><strong className="tabular-nums">{p.count}</strong></li>)}</ol>
          )}
        </Panel>
        <Panel title="By group">
          {d.groups.length === 0 ? <p className="text-body-regular text-text-secondary">No groups set.</p> : (
            <SimpleTable rows={d.groups} rowKey={(g) => g.group} columns={[
              { header: "Group", cell: (g) => g.group }, { header: "Given", cell: (g) => g.given }, { header: "Received", cell: (g) => g.received }, { header: "Last hour", cell: (g) => g.lastHour },
            ]} />
          )}
        </Panel>
      </div>
      {d.recent.length > 0 && (
        <Panel title="Just passed">
          <ul className="space-y-1 text-sm">{d.recent.slice(0, 8).map((r) => <li key={r.id} className={r.withdrawn ? "line-through opacity-60" : ""}>{r.fromName} to {r.toName}: {r.referredName}{r.referredCompany ? `, ${r.referredCompany}` : ""}</li>)}</ul>
        </Panel>
      )}
    </div>
  );
}

function SessionsTab({ eventId }: { eventId: string }) {
  const fmt = useFormat();
  const state = useEventsData(`cctsess:${eventId}`, (s) => getCctSessions(eventId, s));
  const [name, setName] = useState("");
  // Starting and deleting need the session passkey (kept only on this page, never stored).
  const [passkey, setPasskey] = useState("");
  const { busy, run } = useEventsAction();
  return (
    <div className="space-y-4">
      <Panel title="Session passkey" description="Starting or deleting a session, and deleting referrals, need the passkey set for CCT on the Events server.">
        <Field label="Passkey" htmlFor="cctPasskey"><Input id="cctPasskey" type="password" autoComplete="off" maxLength={200} value={passkey} onChange={(e) => setPasskey(e.target.value)} /></Field>
      </Panel>
      <Panel title="Start a session" description="Each meeting day or round is a session; starting one ends the current one.">
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Name" htmlFor="sessName"><Input id="sessName" maxLength={80} placeholder="e.g. Day 2 morning" value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <Button disabled={busy || !passkey} onClick={async () => {
            if (!(await confirmDialog({ title: "Start session", message: "Start a new session? The current one ends now.", confirmLabel: "Start" }))) return;
            if (await run(() => startCctSession(eventId, passkey, name.trim()), "Session started")) { setName(""); state.reload(); }
          }}>Start session</Button>
        </div>
      </Panel>
      <EventsData state={state} isEmpty={(d) => d.length === 0} emptyText="No sessions yet.">
        {(d) => (
          <SimpleTable rows={d} rowKey={(r) => r.id} columns={[
            { header: "Session", cell: (r) => <>{r.name}{r.isCurrent && <span className="ml-2 text-xs font-medium text-primary">Current</span>}</> },
            { header: "Started", cell: (r) => (r.startedAt ? fmt.dateTime(r.startedAt) : "") },
            { header: "Ended", cell: (r) => (r.endedAt ? fmt.dateTime(r.endedAt) : "") },
            { header: "Referrals", cell: (r) => r.notes },
            { header: "", cell: (r) => (
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" disabled={busy} onClick={() => run(() => exportCct(eventId, r.id, "xlsx"))}>Export</Button>
                <Button size="sm" variant="outline" disabled={busy || !passkey || r.notes === 0} onClick={async () => {
                  if (!(await confirmDialog({ title: "Delete referrals", message: `Delete all ${r.notes} referrals in ${r.name}? This cannot be undone.`, destructive: true, confirmLabel: "Delete" }))) return;
                  if (await run(() => deleteCctNotes(eventId, r.id, passkey), "Referrals deleted")) state.reload();
                }}>Delete referrals</Button>
                {/* Any session can go (Events 998523d9): deleting the current one hands the board to the one before it. */}
                <Button size="sm" variant="outline" disabled={busy || !passkey} onClick={async () => {
                  const message = (r.notes ? `${r.notes} referrals in ${r.name} go for good, also from members' reports.` : `${r.name} has no referrals.`)
                    + (r.isCurrent ? " The board moves to the session before it, or a fresh one starts." : "") + " This cannot be undone.";
                  if (!(await confirmDialog({ title: `Delete ${r.name}?`, message, destructive: true, confirmLabel: "Delete" }))) return;
                  if (await run(() => deleteCctSession(eventId, r.id, passkey), "Session deleted")) state.reload();
                }}>Delete</Button>
              </div>
            ) },
          ]} />
        )}
      </EventsData>
    </div>
  );
}

function SettingsTab({ eventId }: { eventId: string }) {
  const state = useEventsData(`cctset:${eventId}`, (s) => getCctSettings(eventId, s));
  return <EventsData state={state} skeleton="form">{(d) => <SettingsForm key={JSON.stringify(d)} eventId={eventId} initial={d} onSaved={state.reload} />}</EventsData>;
}

function SettingsForm({ eventId, initial, onSaved }: { eventId: string; initial: CctSettings; onSaved: () => void }) {
  const [groups, setGroups] = useState(initial.groups.join("\n"));
  const [locked, setLocked] = useState(initial.locked);
  const [labels, setLabels] = useState({ eventTileLabel: initial.eventTileLabel ?? "", myTileLabel: initial.myTileLabel ?? "" });
  const usage = useEventsData(`cctuse:${eventId}`, (s) => getCctUsage(eventId, s));
  const { busy, run } = useEventsAction();
  const list = [...new Set(groups.split("\n").map((g) => g.trim()).filter(Boolean))];
  return (
    <div className="space-y-4">
      {!initial.cctOn && <p className="rounded-2lg border border-separator-border bg-background-secondary-default p-3 text-body-regular">CCT is off for this event. Turn on the CCT feature in Content, Features.</p>}
      <Panel title="Groups" description={`The business groups members pick from, one per line, up to ${CCT_GROUPS_MAX}.`}>
        <Textarea aria-label="CCT groups" rows={8} value={groups} onChange={(e) => setGroups(e.target.value)} />
        {list.length > CCT_GROUPS_MAX && <p className="text-sm text-destructive">At most {CCT_GROUPS_MAX} groups.</p>}
        <div className="flex items-center gap-2">
          <Switch id="cctLocked" checked={locked} onCheckedChange={setLocked} />
          <label htmlFor="cctLocked" className="text-sm">Lock the groups members chose</label>
        </div>
        {usage.data && usage.data.length > 0 && <p className="text-body-regular text-text-secondary">In use: {usage.data.map((u) => `${u.group} (${u.total})`).join(", ")}</p>}
      </Panel>
      <Panel title="App tile names" description={`Leave empty for "${initial.tiles.eventTotal}" and "${initial.tiles.myCct}".`}>
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="Event total tile" htmlFor="tileEvent"><Input id="tileEvent" maxLength={CCT_LABEL_MAX} value={labels.eventTileLabel} onChange={(e) => setLabels({ ...labels, eventTileLabel: e.target.value })} /></Field>
          <Field label="My CCT tile" htmlFor="tileMy"><Input id="tileMy" maxLength={CCT_LABEL_MAX} value={labels.myTileLabel} onChange={(e) => setLabels({ ...labels, myTileLabel: e.target.value })} /></Field>
        </div>
      </Panel>
      <Button disabled={busy || list.length > CCT_GROUPS_MAX} onClick={async () => {
        if (await run(() => saveCctSettings(eventId, { groups: list, locked, eventTileLabel: labels.eventTileLabel.trim(), myTileLabel: labels.myTileLabel.trim() }), "CCT settings saved")) onSaved();
      }}>Save</Button>
    </div>
  );
}
