"use client";

// Shared AG layout for the district Add / Edit sub group pages. Presentational only: each page keeps its own state,
// rights check, validation and save call, and passes values + handlers in.
import type { ReactNode } from "react";
import { RiArrowLeftLine, RiCloseLine } from "@remixicon/react";
import type { RotaryYear } from "@/types/rotaryYear";
import type { SubGroupMember } from "@/types/subGroup";
import { getPhotoUrl } from "@/services/api";
import { AgCard, AgSectionHead } from "@/components/ag/AgUi";
import { Avatar } from "@/components/base/avatar/avatar";
import { Button } from "@/components/base/buttons/button";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { Input } from "@/components/base/input/input";
import { SearchField } from "@/components/base/search-field/search-field";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { FieldSelect } from "@/app/club-admin-dashboard/volunteers/boardFields";

const ini = (n: string) => n.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("");

export function SubGroupPageHeader({ title, lead, onBack }: { title: string; lead: string; onBack: () => void }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="m-0 text-title-1-medium text-text-primary">{title}</h1>
        <p className="m-0 mt-1 max-w-[680px] text-body-regular text-text-secondary">{lead}</p>
      </div>
      <Button variant="secondary" leadingIcon={RiArrowLeftLine} onClick={onBack}>Back</Button>
    </header>
  );
}

export function SubGroupFormSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12" aria-busy="true">
      <Skeleton className="h-[420px] rounded-2lg lg:col-span-4" />
      <Skeleton className="h-[420px] rounded-2lg lg:col-span-8" />
    </div>
  );
}

export interface SubGroupFormBodyProps {
  groupName: string; setGroupName: (v: string) => void;
  years: RotaryYear[];
  selectedYearId: string; setSelectedYearId: (v: string) => void;
  loadingMembers: boolean;
  availableMembers: SubGroupMember[];
  selectedMembers: SubGroupMember[];
  selectedMemberIds: Set<number>;
  memberSearchQuery: string; setMemberSearchQuery: (v: string) => void;
  toggleMember: (id: number) => void;
  removeMember: (id: number) => void;
  selectAllAvailable: (checked: boolean) => void;
  requiredNote: ReactNode;
  actions: ReactNode;
}

export function SubGroupFormBody(p: SubGroupFormBodyProps) {
  const allChecked = p.availableMembers.length > 0 && p.availableMembers.every((m) => p.selectedMemberIds.has(m.memberId));
  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
      <div className="flex min-w-0 flex-col gap-4 lg:col-span-4">
        <AgCard>
          <AgSectionHead title="Group details" />
          <div className="flex flex-col gap-4">
            <Input label="Group name" isRequired value={p.groupName} onChange={p.setGroupName} placeholder="For example Club Presidents" />
            <FieldSelect label="Rotary year" isRequired value={p.selectedYearId} onChange={p.setSelectedYearId}
              options={[{ value: "", label: "Select year" }, ...p.years.map((y) => ({ value: String(y.id), label: `${y.yearLabel}${y.isCurrent ? " (Current)" : ""}` }))]} />
          </div>
          <div className="mt-5 border-t border-separator-border pt-4">
            {p.requiredNote}
            <div className="mt-3 flex flex-wrap justify-end gap-2">{p.actions}</div>
          </div>
        </AgCard>

        <AgCard>
          <AgSectionHead title={`Selected (${p.selectedMemberIds.size})`} hint="One row per person, with all their clubs." />
          {p.selectedMembers.length === 0 ? (
            <div className="rounded-2lg border border-dashed border-border-primary p-5">
              <p className="m-0 text-body-semibold text-text-primary">No members selected</p>
              <p className="m-0 mt-1 text-body-regular text-text-secondary">Tick members in the list to add them to this group.</p>
            </div>
          ) : (
            <ul className="m-0 flex max-h-[420px] list-none flex-col overflow-y-auto p-0">
              {p.selectedMembers.map((m) => (
                <li key={m.memberId} className="flex items-center gap-2.5 border-t border-separator-border py-2 first:border-t-0">
                  <Avatar size="sm" src={m.profilePhotoPath ? getPhotoUrl(m.profilePhotoPath) : undefined} initials={ini(m.memberName)} alt="" />
                  <span className="min-w-0 flex-1 truncate text-body-medium text-text-primary">{m.memberName}</span>
                  <Button size="small" variant="secondary" iconOnly leadingIcon={RiCloseLine} aria-label={`Remove ${m.memberName}`} onClick={() => p.removeMember(m.memberId)} />
                </li>
              ))}
            </ul>
          )}
        </AgCard>
      </div>

      <AgCard className="min-w-0 lg:col-span-8">
        <AgSectionHead title="Members" hint="Search the district's members by name, club, mobile or email, then tick them." />
        {p.loadingMembers ? <Skeleton className="h-[360px] rounded-2lg" /> : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <SearchField aria-label="Search members" placeholder="Search members" className="w-full sm:max-w-[360px]"
                value={p.memberSearchQuery} onChange={p.setMemberSearchQuery} />
              {p.availableMembers.length > 0 && (
                <Checkbox isSelected={allChecked} onChange={p.selectAllAvailable}>
                  <span className="text-body-medium text-text-secondary">Select all ({p.availableMembers.length})</span>
                </Checkbox>
              )}
            </div>
            <div className="mt-3 max-h-[520px] overflow-y-auto rounded-2lg border border-separator-border">
              {p.availableMembers.length === 0 ? (
                <p className="m-0 p-6 text-center text-body-regular text-text-secondary">
                  {p.memberSearchQuery ? "No members match the search." : "Every member is already selected."}
                </p>
              ) : (
                <ul className="m-0 list-none p-0">
                  {p.availableMembers.map((m, idx) => (
                    <li key={`${m.memberId}-${m.clubName ?? "_"}-${idx}`} className="border-t border-separator-border first:border-t-0">
                      <Checkbox className="flex w-full min-w-0 items-center gap-3 overflow-hidden px-3 [&>*]:min-w-0 py-2.5 hover:bg-background-secondary-default"
                        aria-label={`Select ${m.memberName}`} isSelected={p.selectedMemberIds.has(m.memberId)} onChange={() => p.toggleMember(m.memberId)}>
                        <span className="flex min-w-0 flex-1 items-center gap-2.5 overflow-hidden">
                          <Avatar size="sm" src={m.profilePhotoPath ? getPhotoUrl(m.profilePhotoPath) : undefined} initials={ini(m.memberName)} alt="" />
                          <span className="min-w-0">
                            <span className="block truncate text-body-medium text-text-primary">{m.memberName}</span>
                            <span className="block truncate text-caption-1-regular text-text-secondary">
                              {[m.clubName, m.mobileNumber, m.email].filter(Boolean).join(" | ") || "-"}
                            </span>
                          </span>
                        </span>
                      </Checkbox>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        )}
      </AgCard>
    </div>
  );
}
