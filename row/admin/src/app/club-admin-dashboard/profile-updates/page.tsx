"use client";

/**
 * Club Dashboard › Profile updates: ask chosen members, or every member with an incomplete profile, to check their
 * profile. Each member gets an email with a personal link (works 30 days, no sign-in) and an item in the app's bell.
 * The history shows who has updated. Data: api/clubs/{clubId}/profile-updates/*.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { stackOnMobile } from "@/app/club-admin-dashboard/stackTable";
import { RiSendPlaneLine } from "@remixicon/react";
import { fmtDate } from "@/components/dashboard/formatters";
import { apiMessage } from "@/components/membership/FoundationDesignationsCard";
import { Button } from "@/components/base/buttons/button";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { Select, SelectItem } from "@/components/base/select/select";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { AgCard, AgError, AgPill, AgProgress, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { Chip } from "@/components/base/badges/chip";
import { fmtInt } from "@/components/dashboard/formatters";
import { cx } from "@/utils/cx";
import { useSelectedClub } from "@/contexts/AuthContext";
import {
  getProfileUpdateMembers, getProfileUpdateRequests, sendProfileUpdateRequests,
  type ProfileUpdateField, type ProfileRequestStatus, type ProfileUpdateMember, type ProfileUpdateRequest,
} from "@/services/api";

const FIELD_LABELS: Record<ProfileUpdateField, string> = {
  photo: "Photo",
  email: "Email",
  mobile: "Mobile",
  birthDate: "Birth date",
  classification: "Classification",
};
const STATUS_LABELS: Record<ProfileRequestStatus, string> = { pending: "Waiting", updated: "Updated", expired: "Link expired" };
const VIA_LABELS = { link: "through the email link", confirm: "confirmed no change", profile: "in their profile" } as const;

type Filter = "incomplete" | "all";

export default function ClubProfileUpdatesPage() {
  const club = useSelectedClub();
  const clubId = club?.id ?? 0;
  const [members, setMembers] = useState<ProfileUpdateMember[] | null>(null);
  const [requests, setRequests] = useState<ProfileUpdateRequest[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("incomplete");
  const [chosen, setChosen] = useState<Set<number>>(new Set());
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!(clubId > 0)) return;
    setError(null);
    try {
      const [m, r] = await Promise.all([getProfileUpdateMembers(clubId), getProfileUpdateRequests(clubId)]);
      setMembers(m);
      setRequests(r);
    } catch (err) {
      setError(apiMessage(err, "Could not load the members."));
    }
  }, [clubId]);

  useEffect(() => {
    setMembers(null);
    setRequests(null);
    setChosen(new Set());
    load();
  }, [load]);

  const shown = useMemo(
    () => (members ?? []).filter((m) => filter === "all" || m.missing.length > 0),
    [members, filter],
  );
  const incompleteCount = (members ?? []).filter((m) => m.missing.length > 0).length;
  const allShownChosen = shown.length > 0 && shown.every((m) => chosen.has(m.memberId));

  if (!club) return <p className="text-body-regular text-text-secondary">No club selected.</p>;

  const toggle = (id: number) => setChosen((s) => {
    const n = new Set(s);
    if (n.has(id)) n.delete(id); else n.add(id);
    return n;
  });
  const toggleAll = () => setChosen(allShownChosen ? new Set() : new Set(shown.map((m) => m.memberId)));

  const send = async (incompleteOnly: boolean) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const r = await sendProfileUpdateRequests(clubId, {
        incompleteOnly,
        memberIds: incompleteOnly ? undefined : [...chosen],
        message: message.trim() || undefined,
      });
      setNotice(`Asked ${r.requested} member${r.requested === 1 ? "" : "s"}: ${r.emailed} by email and in the app`
        + (r.noEmail ? `, ${r.noEmail} in the app only (no email address)` : "")
        + (r.skipped ? `. ${r.skipped} skipped (no longer active in this club)` : "") + ".");
      setChosen(new Set());
      setMessage("");
      await load();
    } catch (err) {
      setError(apiMessage(err, "Could not send the requests."));
    } finally {
      setBusy(false);
    }
  };

  const updated = (requests ?? []).filter((r) => r.status === "updated").length;
  const waiting = (requests ?? []).filter((r) => r.status === "pending").length;
  const loaded = members !== null && requests !== null;

  return (
    <div className="flex flex-col gap-5">
      {!loaded ? (
        !error && <Skeleton className="h-[260px] rounded-2lg" />
      ) : (
        <AgHero
          chips={<>
            <HeroChip dot={incompleteCount > 0 ? "#F7A81B" : "#4ADE80"}>
              {incompleteCount > 0 ? `${fmtInt(incompleteCount)} profiles incomplete` : "All profiles complete"}
            </HeroChip>
            <HeroChip>Links work for 30 days</HeroChip>
          </>}
          title="Profile Updates"
          lead="Ask members to check their own details: each gets an email with a personal link (no sign-in) and a notice in the app."
        >
          <HeroTile label="Active Members" value={fmtInt(members!.length)} sub={`Incl. honorary · ${fmtInt(members!.length - incompleteCount)} complete`} />
          <HeroTile label="Incomplete Profiles" value={fmtInt(incompleteCount)} sub="Photo, email, mobile, birth date or classification missing" />
          <HeroTile
            label="Requests Updated"
            value={requests!.length ? `${fmtInt(updated)} / ${fmtInt(requests!.length)}` : "0"}
            sub={requests!.length ? (
              <span className="flex flex-col gap-2">
                <span>{fmtInt(waiting)} still waiting</span>
                <AgProgress dark value={(updated / requests!.length) * 100} label="Requests updated" />
              </span>
            ) : "No requests sent yet"}
          />
        </AgHero>
      )}

      {error && <AgError message={error} />}

      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-3">
        <AgCard className="xl:col-span-2">
          <AgSectionHead
            title="Members"
            hint={chosen.size > 0 ? `${fmtInt(chosen.size)} selected` : "Tick members to ask them individually"}
            action={
              <Select aria-label="Show" className="w-60" selectedKey={filter} onSelectionChange={(k) => k != null && setFilter(k as Filter)}>
                <SelectItem id="incomplete">Incomplete profiles</SelectItem>
                <SelectItem id="all">All active members</SelectItem>
              </Select>
            }
          />
          {members === null ? (
            !error && <Skeleton className="h-[280px] rounded-2lg" />
          ) : (
            <div className={stackOnMobile}><AgTable label="Members">
              <thead>
                <tr>
                  <th scope="col" className={cx(agTh, "w-10")}>
                    <Checkbox isSelected={allShownChosen} onChange={toggleAll} aria-label="Select all shown members" />
                  </th>
                  <th scope="col" className={agTh}>Member</th>
                  <th scope="col" className={agTh}>Missing</th>
                  <th scope="col" className={agTh}>Last asked</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((m) => (
                  <tr key={m.memberId}>
                    <td className={agTd}>
                      <Checkbox isSelected={chosen.has(m.memberId)} onChange={() => toggle(m.memberId)} aria-label={`Select ${m.memberName}`} />
                    </td>
                    <td className={cx(agTd, "whitespace-nowrap text-body-semibold")}>
                      {m.memberName}
                      {!m.hasEmail && <span className="ms-2 text-body-2-medium text-text-secondary">(app only)</span>}
                    </td>
                    <td className={agTd}>
                      {m.missing.length ? (
                        <span className="flex flex-wrap gap-1">
                          {m.missing.map((f) => <Chip key={f} variant="caption" color="gray">{FIELD_LABELS[f]}</Chip>)}
                        </span>
                      ) : <Chip variant="caption" color="lime">Complete</Chip>}
                    </td>
                    <td className={cx(agTd, "whitespace-nowrap text-text-secondary")}>
                      {m.lastRequestedAt ? `${fmtDate(m.lastRequestedAt)}: ${STATUS_LABELS[m.lastStatus!]}` : "Never"}
                    </td>
                  </tr>
                ))}
                {shown.length === 0 && (
                  <tr>
                    <td colSpan={4} className={cx(agTd, "py-8 text-center text-text-secondary")}>
                      {filter === "incomplete" ? "Every active member has a complete profile." : "The club has no active members."}
                    </td>
                  </tr>
                )}
              </tbody>
            </AgTable></div>
          )}
        </AgCard>

        <AgCard className="xl:sticky xl:top-4">
          <AgSectionHead title="Send the request" hint="Login details (main mobile and email) can only be changed in the app or by the club." />
          <label className="flex flex-col gap-1.5">
            <span className="text-body-medium text-text-primary">Note to include (optional)</span>
            <textarea value={message} maxLength={1000} rows={4} onChange={(e) => setMessage(e.target.value)}
              placeholder="For example: we are updating the club directory before the district conference."
              className="w-full resize-y rounded-2lg bg-background-primary-default p-3 text-body-regular text-text-primary ring-1 ring-inset ring-border-button-default outline-none placeholder:text-text-tertiary focus-visible:ring-2 focus-visible:ring-border-focus-ring" />
            <span className="text-end text-caption-1-medium tabular-nums text-text-tertiary">{message.length} / 1000</span>
          </label>
          <div className="mt-4 flex flex-col gap-2">
            <Button leadingIcon={RiSendPlaneLine} disabled={busy || chosen.size === 0} onClick={() => send(false)}>
              Ask {chosen.size} selected
            </Button>
            <Button variant="secondary" disabled={busy || incompleteCount === 0} onClick={() => send(true)}>
              Ask all {incompleteCount} with incomplete profiles
            </Button>
          </div>
          {notice && (
            <p className="m-0 mt-3 text-body-medium text-status-lime-text" role="status">{notice}</p>
          )}
        </AgCard>
      </div>

      <AgCard>
        <AgSectionHead
          title="Requests sent"
          hint={requests && requests.length > 0 ? `${updated} of ${requests.length} updated` : "Who was asked, and who has updated"}
        />
        {requests === null ? (
          !error && <Skeleton className="h-[200px] rounded-2lg" />
        ) : (
          <div className={stackOnMobile}><AgTable label="Requests sent">
            <thead>
              <tr>
                <th scope="col" className={agTh}>Member</th>
                <th scope="col" className={agTh}>Asked</th>
                <th scope="col" className={agTh}>By</th>
                <th scope="col" className={agTh}>Sent</th>
                <th scope="col" className={agTh}>Status</th>
              </tr>
            </thead>
            <tbody>
              {requests.map((r) => (
                <tr key={r.id}>
                  <td className={cx(agTd, "whitespace-nowrap text-body-semibold")}>{r.memberName}</td>
                  <td className={cx(agTd, "whitespace-nowrap text-text-secondary")}>{fmtDate(r.requestedAt)}</td>
                  <td className={cx(agTd, "whitespace-nowrap text-text-secondary")}>{r.requestedByName ?? "–"}</td>
                  <td className={cx(agTd, "whitespace-nowrap text-text-secondary")}>{r.emailStatus === "emailed" ? "Email and app" : r.emailStatus === "failed" ? "App only (email failed)" : "App only"}</td>
                  <td className={agTd}>
                    <AgPill tone={r.status === "updated" ? "good" : r.status === "expired" ? "bad" : "warn"}>{STATUS_LABELS[r.status]}</AgPill>
                    {r.status === "updated" && r.completedAt && (
                      <span className="text-text-secondary"> {fmtDate(r.completedAt)}, {r.completedVia ? VIA_LABELS[r.completedVia] : ""}</span>
                    )}
                  </td>
                </tr>
              ))}
              {requests.length === 0 && (
                <tr>
                  <td colSpan={5} className={cx(agTd, "py-8 text-center text-text-secondary")}>No requests sent yet. Tick members in the list, or ask everyone with an incomplete profile.</td>
                </tr>
              )}
            </tbody>
          </AgTable></div>
        )}
      </AgCard>
    </div>
  );
}
