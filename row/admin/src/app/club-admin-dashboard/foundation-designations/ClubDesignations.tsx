"use client";

/**
 * Club admin Foundation designations in the AG design (build spec 3.12). Same API calls and rules as
 * components/membership/FoundationDesignationsReport.tsx + FoundationDesignationsCard.tsx (district admin and the
 * member profile keep those): members at a chosen level or higher, and assign / remove on one member at a time.
 */

import { useCallback, useEffect, useState } from "react";
import { RiAddLine, RiDeleteBinLine, RiPencilLine } from "@remixicon/react";
import AlertModal from "@/components/AlertModal";
import { AlertTriangle } from "@/components/icons";
import { useFeatureOn } from "@/components/FeatureGate";
import { useAuth } from "@/contexts/AuthContext";
import { useFormat } from "@/hooks/useFormat";
import { DESIGNATION_OPTIONS } from "@/lib/foundationDesignations";
import {
  addMemberDesignation, getClubMembers, getDesignationReport, getMemberDesignations, removeMemberDesignation,
  type DesignationReportRow, type MemberDesignation,
} from "@/services/api";
import { AgCard, AgError, AgPill, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { FieldInput, FieldSelect } from "../volunteers/boardFields";
import { PersonMark } from "../clubAvatar";

const apiMessage = (err: unknown, fallback: string) =>
  (err as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;
const OPTIONS = DESIGNATION_OPTIONS.map((o) => ({ value: o.value, label: o.label }));

export default function ClubDesignations({ clubId }: { clubId: number }) {
  const fmt = useFormat();
  const [choice, setChoice] = useState(DESIGNATION_OPTIONS[0].value);
  const [rows, setRows] = useState<DesignationReportRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [members, setMembers] = useState<{ id: number; memberName: string }[]>([]);
  const [managed, setManaged] = useState(0);

  useEffect(() => {
    getClubMembers(clubId, 1, 500)
      .then((r) => setMembers(r.items.map((m) => ({ id: m.id, memberName: m.memberName })).sort((a, b) => a.memberName.localeCompare(b.memberName))))
      .catch(() => setMembers([]));
  }, [clubId]);

  useEffect(() => {
    const opt = DESIGNATION_OPTIONS.find((o) => o.value === choice) ?? DESIGNATION_OPTIONS[0];
    let live = true;
    setRows(null);
    setError(null);
    getDesignationReport("clubs", clubId, opt.type, opt.level ?? 0)
      .then((r) => live && setRows(r))
      .catch((err) => live && setError(apiMessage(err, "Could not load the report.")));
    return () => { live = false; };
  }, [clubId, choice, reload]);

  const chosen = OPTIONS.find((o) => o.value === choice)?.label ?? "";
  const latest = rows?.length ? [...rows].sort((a, b) => b.awardedDate.localeCompare(a.awardedDate))[0] : null;
  const managedName = members.find((m) => m.id === managed)?.memberName;

  return (
    <div className="flex flex-col gap-6">
      <AgHero
        chips={<><HeroChip dot="#4ADE80">The Rotary Foundation</HeroChip><HeroChip>{chosen} or higher</HeroChip></>}
        title="Foundation designations"
        lead="Members of this club with a Rotary Foundation designation: Paul Harris Fellow, Major Donor and Bequest Society, with the date each was reached."
      >
        <HeroTile label="Members listed" value={rows ? rows.length : "-"} sub={`${chosen} or higher`} />
        <HeroTile label="Share of members" value={rows && members.length ? `${Math.round((rows.length / members.length) * 100)}%` : "-"} sub={`Of ${members.length} members`} />
        <HeroTile label="Latest reached" value={latest ? fmt.date(latest.awardedDate.slice(0, 10)) : "-"} sub={latest ? latest.memberName : "None yet"} />
      </AgHero>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <AgCard className="lg:col-span-8">
          <AgSectionHead title="Members with the designation" hint={rows ? `${rows.length} ${rows.length === 1 ? "member" : "members"}` : "Loading"}
            action={<FieldSelect aria-label="Members with at least" className="w-full sm:w-72" value={choice} onChange={setChoice} options={OPTIONS} />} />
          {error ? (
            <AgError message={error} />
          ) : rows === null ? (
            <div aria-busy="true" className="flex flex-col gap-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-12 w-full rounded-lg" />)}</div>
          ) : rows.length === 0 ? (
            <div className="rounded-lg bg-background-secondary-default p-6">
              <p className="m-0 text-body-semibold text-text-primary">No members at {chosen} or higher yet</p>
              <p className="m-0 mt-1 text-body-regular text-text-secondary">
                Pick a lower level above, or record a member&apos;s designation with &ldquo;Assign or remove&rdquo; beside this list.
              </p>
            </div>
          ) : (
            <AgTable label="Members with the designation">
              <thead>
                <tr>
                  <th className={agTh}>Member</th>
                  <th className={agTh}>Highest designation</th>
                  <th className={agTh}>Reached</th>
                  <th className={agTh}><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.memberId}>
                    <td className={agTd}>
                      <span className="flex items-center gap-3"><PersonMark name={r.memberName} className="size-8" /><span className="text-body-semibold">{r.memberName}</span></span>
                    </td>
                    <td className={agTd}><AgPill tone="info">{r.label}</AgPill></td>
                    <td className={`${agTd} whitespace-nowrap tabular-nums`}>{fmt.date(r.awardedDate.slice(0, 10))}</td>
                    <td className={`${agTd} text-end`}>
                      <Button variant="ghost" size="small" iconOnly leadingIcon={RiPencilLine} aria-label={`Assign or remove for ${r.memberName}`} onClick={() => setManaged(r.memberId)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </AgTable>
          )}
        </AgCard>

        <AgCard className="lg:col-span-4">
          <AgSectionHead title="Assign or remove" hint="One member's designation history" />
          <FieldSelect label="Member" value={managed ? String(managed) : ""} onChange={(v) => setManaged(Number(v) || 0)}
            options={[{ value: "", label: "Choose a member" }, ...members.map((m) => ({ value: String(m.id), label: m.memberName }))]} />
          {managed > 0 ? (
            <div className="mt-4"><MemberDesignations key={managed} memberId={managed} name={managedName ?? ""} onChange={() => setReload((n) => n + 1)} /></div>
          ) : (
            <p className="m-0 mt-4 text-body-regular text-text-secondary">Choose a member, or the edit button on a row, to see and change their designations.</p>
          )}
        </AgCard>
      </div>
    </div>
  );
}

/** One member's designations with add / remove (same calls and rules as FoundationDesignationsCard). */
function MemberDesignations({ memberId, name, onChange }: { memberId: number; name: string; onChange: () => void }) {
  const fmt = useFormat();
  const on = useFeatureOn("membership_fields");
  const { isSuperAdmin, isAdmin, isAG } = useAuth();
  const canEdit = isSuperAdmin || isAdmin || isAG;
  const [rows, setRows] = useState<MemberDesignation[] | null>(null);
  const [hidden, setHidden] = useState(false);
  const [choice, setChoice] = useState(DESIGNATION_OPTIONS[0].value);
  const [date, setDate] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<MemberDesignation | null>(null);

  const load = useCallback(async () => {
    try { setRows(await getMemberDesignations(memberId)); } catch { setHidden(true); } // module off (404) or no access (403)
  }, [memberId]);
  useEffect(() => { if (on) load(); }, [on, load]);

  if (!on || hidden) {
    return <p className="m-0 text-body-regular text-text-secondary">Designations cannot be changed here while the membership fields module is off.</p>;
  }

  const add = async () => {
    const opt = DESIGNATION_OPTIONS.find((o) => o.value === choice) ?? DESIGNATION_OPTIONS[0];
    setBusy(true);
    setError(null);
    try {
      await addMemberDesignation(memberId, { type: opt.type, level: opt.level, awardedDate: date, notes: notes.trim() || null });
      setDate(""); setNotes("");
      await load();
      onChange();
    } catch (err) {
      setError(apiMessage(err, "Could not add the designation."));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!removing) return;
    const target = removing;
    setRemoving(null);
    setBusy(true);
    setError(null);
    try {
      await removeMemberDesignation(memberId, target.id);
      await load();
      onChange();
    } catch (err) {
      setError(apiMessage(err, "Could not remove the designation."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {rows === null ? (
        <div className="flex flex-col gap-2" aria-busy="true"><Skeleton className="h-10 w-full rounded-lg" /><Skeleton className="h-10 w-full rounded-lg" /></div>
      ) : rows.length === 0 ? (
        <p className="m-0 text-body-regular text-text-secondary">{name || "This member"} has no designations recorded yet.</p>
      ) : (
        <ul className="m-0 flex list-none flex-col p-0">
          {rows.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-3 border-t border-separator-border py-2.5 first:border-t-0 first:pt-0">
              <span className="min-w-0">
                <span className="text-body-semibold text-text-primary">{r.label}</span>
                <span className="text-body-regular text-text-secondary"> · {fmt.date(r.awardedDate.slice(0, 10))}</span>
                {r.notes && <span className="block text-caption-1-medium text-text-secondary">{r.notes}</span>}
              </span>
              {canEdit && (
                <Button variant="ghost" size="small" iconOnly leadingIcon={RiDeleteBinLine} disabled={busy} aria-label={`Remove ${r.label}`} onClick={() => setRemoving(r)} />
              )}
            </li>
          ))}
        </ul>
      )}

      {canEdit && (
        <div className="grid grid-cols-1 gap-3 border-t border-separator-border pt-4">
          <FieldSelect label="Designation" value={choice} onChange={setChoice} options={OPTIONS} />
          <FieldInput label="Date reached" type="date" value={date} onChange={setDate} />
          <Input label="Notes (optional)" maxLength={500} value={notes} onChange={setNotes} />
          <div className="flex justify-end">
            <Button leadingIcon={RiAddLine} onClick={add} disabled={busy || !date}>Add designation</Button>
          </div>
        </div>
      )}
      {error && <p className="m-0 text-body-medium text-status-rose-text" role="alert">{error}</p>}

      <AlertModal
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(null)}
        icon={AlertTriangle}
        iconClassName="text-destructive"
        title="Remove designation"
        description={removing ? `Remove ${removing.label} from this member's history?` : ""}
        confirmLabel="Remove"
        confirmClassName="bg-destructive text-destructive-foreground hover:bg-destructive/90"
        onConfirm={remove}
        cancelLabel="Cancel"
        onCancel={() => setRemoving(null)}
      />
    </div>
  );
}
