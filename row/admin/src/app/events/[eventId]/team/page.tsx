"use client";

// M03 event team: the district or club admins ROW syncs into Events (read-only here, plan E5), and the event's own
// volunteers (event admin, scanner) picked from ROW members. Events emails each volunteer an invitation.

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
    <tr key={s.membershipId} className="border-b last:border-0">
      <td className="p-3"><div className="font-medium">{s.name}</div><div className="text-xs text-muted-foreground">{s.email}</div></td>
      <td className="p-3">{ROLE_LABEL[s.role] ?? s.role}</td>
      <td className="p-3">{fmt.date(s.since)}</td>
      <td className="p-3 text-right">{action}</td>
    </tr>
  );
  const head = (
    <thead className="bg-muted text-[13px]">
      <tr className="border-b text-left text-muted-foreground">
        <th className="p-3 font-medium">Name</th><th className="p-3 font-medium">Role</th><th className="p-3 font-medium">Since</th><th className="p-3" />
      </tr>
    </thead>
  );

  return (
    <>
      <section className="space-y-3">
        <div>
          <h3 className="text-lg font-semibold">Event volunteers</h3>
          <p className="text-sm text-muted-foreground">Event admins manage this event; scanner volunteers check people in at the gate.</p>
        </div>
        <DataState
          loading={staff.loading}
          error={staff.error}
          onRetry={staff.reload}
          empty={!staff.data?.members.length && !staff.data?.invites.length}
          emptyText="No volunteers yet. Add them from your members below."
        >
          <Card>
            <CardContent className="overflow-x-auto p-0">
              <table className="w-full min-w-[620px] text-sm">
                {head}
                <tbody>
                  {staff.data?.members.map((s) => memberRow(s, <Button size="sm" variant="outline" disabled={busy} onClick={() => remove(s)}>Remove</Button>))}
                  {staff.data?.invites.map((i) => (
                    <tr key={i.id} className="border-b last:border-0">
                      <td className="p-3"><div className="font-medium">{i.fullName}</div><div className="text-xs text-muted-foreground">{i.email}</div></td>
                      <td className="p-3">{ROLE_LABEL[i.role] ?? i.role}</td>
                      <td className="p-3 text-muted-foreground">Invited, until {fmt.date(i.expiresAt)}</td>
                      <td className="p-3 text-right">
                        <Button size="sm" variant="outline" disabled={busy} onClick={() => run(() => revokeEventInvite(event.id, i.id))}>Cancel invite</Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </DataState>
        <Card>
          <CardContent className="space-y-3 p-5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-medium">Add as</span>
              <NativeSelect className="max-w-[200px]" value={role} onChange={(e) => setRole(e.target.value as EventTeamRole)} aria-label="Role">
                <option value="scanner">Scanner volunteer</option>
                <option value="event_admin">Event admin</option>
              </NativeSelect>
            </div>
            <RowMemberPicker orgId={event.organizationId} actionLabel="Add to team" busy={busy} onPick={add} />
          </CardContent>
        </Card>
      </section>

      <section className="space-y-3">
        <div>
          <h3 className="text-lg font-semibold">District or club admins</h3>
          <p className="text-sm text-muted-foreground">Kept in step with ROW roles. Change them in ROW, then use Refresh admins on the Events page.</p>
        </div>
        <DataState loading={org.loading} error={org.error} onRetry={org.reload} empty={!org.data?.members.length} emptyText="No admins are synced yet.">
          <Card>
            <CardContent className="overflow-x-auto p-0">
              <table className="w-full min-w-[620px] text-sm">
                {head}
                <tbody>{org.data?.members.map((s) => memberRow(s))}</tbody>
              </table>
            </CardContent>
          </Card>
        </DataState>
      </section>

      <ErrorAlert open={!!error} title="Could not do that" description={error || ""} onOk={() => setError(null)} />
    </>
  );
}
