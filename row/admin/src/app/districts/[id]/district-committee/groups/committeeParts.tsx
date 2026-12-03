// Committee member table shared by the group and sub-group pages (AG design, 3 Dec): one avatar + name cell,
// contact stacked, member type as a Chip, row actions as BoardUI icon buttons, drag handle for the sort order.
import { useState, type HTMLAttributes } from "react";
import { AgTable, agTh, agTd } from "@/components/ag/AgUi";
import { Avatar } from "@/components/base/avatar/avatar";
import { Chip } from "@/components/base/badges/chip";
import { Button } from "@/components/base/buttons/button";
import { getPhotoUrl } from "@/services/api";
import { GripVertical, Pencil, Trash2 } from "@/components/icons";

/** Right-aligned header cell (agTh carries text-start, which beats an added text-right). */
type CommitteeRow = { id: number; name?: string; isMember?: boolean; profilePhoto?: string; mobile?: string; email?: string; districtDesignation?: string; clubName?: string; districtRemark?: string };

export const agThEnd = agTh.replace("text-start", "text-end");

export function CommitteeMembersTable({ members, start, canManage, onEdit, onDelete, dragProps }: {
  members: CommitteeRow[];
  start: number;
  canManage: boolean;
  onEdit: (m: CommitteeRow) => void;
  onDelete: (m: CommitteeRow) => void;
  dragProps: (idx: number) => HTMLAttributes<HTMLElement>;
}) {
  // Photos missing on the server would show a broken image: fall back to initials for those rows.
  const [broken, setBroken] = useState<Set<number>>(() => new Set());
  return (
    <AgTable label="Members">
      <thead>
        <tr>
          {canManage && <th className={`${agTh} w-10`}><span className="sr-only">Sort</span></th>}
          <th className={`${agThEnd} w-12`}>#</th>
          <th className={agTh}>Member</th>
          <th className={agTh}>Contact</th>
          <th className={agTh}>Designation</th>
          <th className={agTh}>Club</th>
          <th className={agTh}>Remark</th>
          {canManage && <th className={`${agThEnd}`}>Actions</th>}
        </tr>
      </thead>
      <tbody>
        {members.map((m, idx) => (
          <tr key={m.id}>
            {canManage && (
              <td className={`${agTd} text-center`} {...dragProps(idx)} title="Drag to reorder">
                <GripVertical className="inline-block size-4 cursor-grab text-foreground-icon-tertiary" />
              </td>
            )}
            <td className={`${agTd} text-right tabular-nums text-text-tertiary`}>{start + idx + 1}</td>
            <td className={agTd}>
              <div className="flex items-center gap-3">
                <Avatar size="lg" src={m.profilePhoto && !broken.has(m.id) ? getPhotoUrl(m.profilePhoto) : undefined} alt="" initials={m.name?.charAt(0)?.toUpperCase()} />
                {m.profilePhoto && !broken.has(m.id) && <img hidden alt="" src={getPhotoUrl(m.profilePhoto)} onError={() => setBroken((b) => new Set(b).add(m.id))} />}
                <div className="min-w-0">
                  <div className="whitespace-nowrap text-body-semibold text-text-primary">{m.name}</div>
                  <Chip color={m.isMember ? "lime" : "gray"} className="mt-1">{m.isMember ? "Member" : "Non-Member"}</Chip>
                </div>
              </div>
            </td>
            <td className={agTd}>
              <div className="whitespace-nowrap tabular-nums">{m.mobile || "-"}</div>
              <div className="whitespace-nowrap text-text-secondary">{m.email || "-"}</div>
            </td>
            <td className={`${agTd} min-w-[140px]`}>{m.districtDesignation || "-"}</td>
            <td className={`${agTd} min-w-[200px]`}>{m.clubName || "-"}</td>
            <td className={`${agTd} max-w-[200px] truncate`} title={m.districtRemark || undefined}>{m.districtRemark || "-"}</td>
            {canManage && (
              <td className={`${agTd} text-right`}>
                <div className="flex items-center justify-end gap-1">
                  <Button variant="ghost" size="small" iconOnly leadingIcon={Pencil} aria-label={`Edit ${m.name}`} title="Edit" onClick={() => onEdit(m)} />
                  <Button variant="ghost" size="small" iconOnly leadingIcon={Trash2} aria-label={`Delete ${m.name}`} title="Delete" className="text-status-rose-text" onClick={() => onDelete(m)} />
                </div>
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </AgTable>
  );
}
