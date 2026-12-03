"use client";

// M03 event team: the district or club admins ROW syncs into Events (read-only here, plan E5), and the event's own
// volunteers (event admin, scanner) picked from ROW members. Events emails each volunteer an invitation.

import { useState } from "react";
import { AgCard, AgPage, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { Button } from "@/components/base/buttons/button";
import { EventHero } from "@/components/events/EventHero";
import { NativeSelect } from "@/components/ui/native-select";
import ErrorAlert from "@/components/ErrorAlert";
import { useEvent } from "@/components/events/EventContext";
import DataState from "@/components/events/EventsStates";
import RowMemberPicker, { type PickedMember } from "@/components/events/RowMemberPicker";
import { useEventsData } from "@/components/events/useEventsData";
import { useFormat } from "@/hooks/useFormat";
import { confirmDialog } from "@/lib/confirm";
import { eventsErrorMessage } from "@/lib/events/http";
import {
  ROLE_LABEL, getEventStaff, getOrgStaff, inviteEventStaff, removeEventStaff, revokeEventInvite, type EventTeamRole, type StaffMember,
} from "@/lib/events/team";

export default function EventTeamPage() {
  const { event } = useEvent();
  const fmt = useFormat();
  const org = useEventsData(() => getOrgStaff(event.organizationId), [event.organizationId]);
  const staff = useEventsData(() => getEventStaff(event.id), [event.id]);
  const [role, setRole] = useState<EventTeamRole>("scanner");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(work: () => Promise<unknown>) {
    setBusy(true);
    try {
      await work();
      staff.reload();
    } catch (e) {
      setError(eventsErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  function add([m]: PickedMember[]) {
    if (!m.email) return setError(`${m.name} has no email address in ROW. Add one to their profile first.`);
    run(() => inviteEventStaff(event.id, { email: m.email, fullName: m.name, role }));
  }

  async function remove(s: StaffMember) {
    if (await confirmDialog({ title: "Remove from team", message: `${s.name} loses access to this event.`, confirmLabel: "Remove", destructive: true }))
      run(() => removeEventStaff(event.id, s.membershipId));
  }

  const memberRow = (s: StaffMember, action?: React.ReactNode) => (
    <tr key={s.membershipId}>
      <td className={agTd}><div>{s.name}</div><div className="text-caption-1-medium text-text-secondary">{s.email}</div></td>
      <td className={`${agTd} whitespace-nowrap`}>{ROLE_LABEL[s.role] ?? s.role}</td>
      <td className={`${agTd} whitespace-nowrap`}>{fmt.date(s.since)}</td>
      <td className={`${agTd} text-end`}>{action}</td>
    </tr>
  );
  const head = (
    <thead>
      <tr><th className={agTh}>Name</th><th className={agTh}>Role</th><th className={agTh}>Since</th><th className={agTh}><span className="sr-only">Actions</span></th></tr>
    </thead>
  );
  const members = staff.data?.members ?? [];
  const tiles = [
    { label: "Event admins", value: staff.data ? members.filter((m) => m.role === "event_admin").length : "..." },
    { label: "Scanner volunteers", value: staff.data ? members.filter((m) => m.role === "scanner").length : "..." },
    { label: "Invites waiting", value: staff.data ? staff.data.invites.length : "..." },
    { label: "Synced admins", value: org.data ? org.data.members.length : "...", sub: "District or club" },
  ];

  return (
    <AgPage>
      <EventHero section="Team" lead="Event admins manage this event; scanner volunteers check people in at the gate. Events emails each volunteer an invitation." tiles={tiles} />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <AgCard className="lg:col-span-8">
          <AgSectionHead title="Event volunteers" hint="People with access to this event only." />
          <DataState
            loading={staff.loading}
            error={staff.error}
            onRetry={staff.reload}
            empty={!staff.data?.members.length && !staff.data?.invites.length}
            emptyText="No volunteers yet. Add them from your members."
          >
            <AgTable label="Event volunteers">
              {head}
              <tbody>
                {members.map((s) => memberRow(s, <Button size="small" variant="secondary" disabled={busy} onClick={() => remove(s)}>Remove</Button>))}
                {staff.data?.invites.map((i) => (
                  <tr key={i.id}>
                    <td className={agTd}><div>{i.fullName}</div><div className="text-caption-1-medium text-text-secondary">{i.email}</div></td>
                    <td className={`${agTd} whitespace-nowrap`}>{ROLE_LABEL[i.role] ?? i.role}</td>
                    <td className={`${agTd} whitespace-nowrap text-text-secondary`}>Invited, until {fmt.date(i.expiresAt)}</td>
                    <td className={`${agTd} text-end`}>
                      <Button size="small" variant="secondary" disabled={busy} onClick={() => run(() => revokeEventInvite(event.id, i.id))}>Cancel invite</Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </AgTable>
          </DataState>
        </AgCard>

        <AgCard className="lg:col-span-4">
          <AgSectionHead title="Add a volunteer" hint="Pick a member. They get an email invitation for the role you choose." />
          <div className="space-y-4">
            <label className="block space-y-1.5 text-body-medium text-text-primary">
              <span>Add as</span>
              <NativeSelect value={role} onChange={(e) => setRole(e.target.value as EventTeamRole)}>
                <option value="scanner">Scanner volunteer</option>
                <option value="event_admin">Event admin</option>
              </NativeSelect>
            </label>
            <RowMemberPicker orgId={event.organizationId} actionLabel="Add to team" busy={busy} onPick={add} />
          </div>
        </AgCard>
      </div>

      <AgCard>
        <AgSectionHead title="District or club admins" hint="Kept in step with ROW roles. Change them in ROW, then use Refresh admins on the Events page." />
        <DataState loading={org.loading} error={org.error} onRetry={org.reload} empty={!org.data?.members.length} emptyText="No admins are synced yet.">
          <AgTable label="District or club admins">
            {head}
            <tbody>{org.data?.members.map((s) => memberRow(s))}</tbody>
          </AgTable>
        </DataState>
      </AgCard>

      <ErrorAlert open={!!error} title="Could not do that" description={error || ""} onOk={() => setError(null)} />
    </AgPage>
  );
}
