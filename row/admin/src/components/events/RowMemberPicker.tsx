"use client";

// Pick ROW members of the district or club that owns an Events org (events-links maps the org back to ROW).
// A district can narrow to one club. Uses the existing ROW member lists, so ROW's own access rules apply.

import { FormEvent, useState } from "react";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { TableSkeleton } from "@/components/dashboard/DashboardSkeleton";
import DataState from "@/components/events/EventsStates";
import { useEventsData } from "@/components/events/useEventsData";
import { getClubMembers, getDistrictClubs, getDistrictMembers } from "@/services/api";
import { getEventsLinks } from "@/lib/events/orgs";

export interface PickedMember { key: string; name: string; email: string; phone: string }

interface Props {
  orgId: string;
  multiple?: boolean;
  actionLabel: string;
  busy?: boolean;
  onPick: (members: PickedMember[]) => void;
}

const PAGE = 50;

export default function RowMemberPicker({ orgId, multiple, actionLabel, busy, onPick }: Props) {
  const links = useEventsData(() => getEventsLinks(true), []);
  const link = links.data?.find((l) => l.eventsOrgId === orgId) ?? null;
  const [clubId, setClubId] = useState("");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<Map<string, PickedMember>>(new Map());

  const clubs = useEventsData(
    link?.scopeType === "district" ? () => getDistrictClubs(link.scopeId) : null,
    [link?.scopeType, link?.scopeId],
  );
  const members = useEventsData<PickedMember[]>(
    link
      ? async () => {
          const club = link.scopeType === "club" ? link.scopeId : Number(clubId) || null;
          const res = club ? await getClubMembers(club, 1, PAGE, query) : await getDistrictMembers(link.scopeId, 1, PAGE, query);
          return res.items.map((m) => ({ key: String(m.id), name: m.memberName, email: m.emailId ?? "", phone: m.primaryMobileNumber ?? "" }));
        }
      : null,
    [link?.scopeType, link?.scopeId, clubId, query],
  );

  function toggle(m: PickedMember) {
    setPicked((p) => {
      const n = new Map(multiple ? p : []);
      if (p.has(m.key)) n.delete(m.key);
      else n.set(m.key, m);
      return n;
    });
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    setQuery(search.trim());
  }

  if (!links.loading && !links.error && !link) {
    return <p className="m-0 text-body-medium text-text-secondary">This event belongs to a district or club you do not manage in ROW, so its members cannot be listed here.</p>;
  }

  const rows = members.data ?? [];
  return (
    <div className="space-y-3">
      <form onSubmit={submit} className="flex flex-wrap gap-2">
        {link?.scopeType === "district" && (
          <NativeSelect className="max-w-[240px]" value={clubId} onChange={(e) => setClubId(e.target.value)} aria-label="Club">
            <option value="">Whole district</option>
            {(clubs.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.clubName}</option>)}
          </NativeSelect>
        )}
        <Input className="max-w-xs flex-1" placeholder="Search name, email or phone" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search members" />
        <Button type="submit" size="small" variant="secondary">Search</Button>
      </form>
      <DataState
        loading={links.loading || members.loading}
        error={links.error || members.error}
        onRetry={members.reload}
        skeleton={<TableSkeleton rows={3} />}
        empty={rows.length === 0}
        emptyText="No members match."
      >
        <ul className="m-0 max-h-72 list-none divide-y divide-separator-border overflow-y-auto rounded-lg border border-separator-border p-0">
          {rows.map((m) => (
            <li key={m.key}>
              <label className="flex cursor-pointer items-center gap-3 px-3 py-2 text-body-medium text-text-primary">
                <input type={multiple ? "checkbox" : "radio"} name="row-member" checked={picked.has(m.key)} onChange={() => toggle(m)} />
                <span className="min-w-0 flex-1">
                  <span>{m.name}</span>
                  <span className="block truncate text-caption-1-medium text-text-secondary">{[m.email, m.phone].filter(Boolean).join(", ")}</span>
                </span>
              </label>
            </li>
          ))}
        </ul>
        {rows.length === PAGE && <p className="m-0 text-caption-1-medium text-text-secondary">Showing the first {PAGE}. Search to narrow the list.</p>}
      </DataState>
      <Button size="small" disabled={busy || picked.size === 0} onClick={() => onPick([...picked.values()])}>
        {actionLabel}{multiple && picked.size > 0 ? ` (${picked.size})` : ""}
      </Button>
    </div>
  );
}
