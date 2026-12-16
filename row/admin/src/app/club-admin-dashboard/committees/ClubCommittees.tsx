"use client";

/**
 * Club admin view of the enhanced committees module, in the AG design. Same API calls and rules as the shared
 * CommitteesWorkspace (districts use the District Committee page instead): tree per Rotary year, move under another committee, private
 * documents and committee email. Only the layout differs: lead, ranked committees, 1/3 list + 2/3 detail.
 */

import { useEffect, useMemo, useState } from "react";
import { withBase } from "@/lib/basePath";
import { AgCard, AgPage, AgPageSkeleton, AgProgress, AgSectionHead } from "@/components/ag/AgUi";
import { useAgData } from "@/components/ag/useAgData";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { Avatar } from "@/components/base/avatar/avatar";
import { SearchField } from "@/components/base/search-field/search-field";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { apiMessage } from "@/components/membership/FoundationDesignationsCard";
import CommitteeFilesAndEmail from "@/components/committees/CommitteeFilesAndEmail";
import { flattenTree, subtreeIds } from "@/components/committees/CommitteesWorkspace";
import { FieldSelect } from "@/app/club-admin-dashboard/volunteers/boardFields";
import {
  getCommitteeDetail, getCommitteeTree, getRotaryYears, setCommitteeParent, type CommitteeDetail, type CommitteeNode,
} from "@/services/api";
import { cx } from "@/utils/cx";

const kind = "club" as const;
const initials = (s: string) => s.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

export default function ClubCommittees({ scopeId }: { scopeId: number }) {
  const years = useAgData("rotary-years", getRotaryYears);
  const [yearId, setYearId] = useState<number | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [moveError, setMoveError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState("");

  const yearList = years.data ?? [];
  const year = yearId ?? (yearList.find((y) => y.isCurrent) ?? yearList[0])?.id ?? null;
  const tree = useAgData<CommitteeNode[]>(year ? `club-committees:${scopeId}:${year}` : null, () => getCommitteeTree(kind, scopeId, year!));
  const nodes = tree.data;
  const rows = useMemo(() => flattenTree(nodes ?? []), [nodes]);
  const yearLabel = yearList.find((y) => y.id === year)?.yearLabel ?? "";
  const loadError = years.error ? apiMessage(years.error, "Could not load the Rotary years.")
    : tree.error ? apiMessage(tree.error, "Could not load the committees.") : null;

  const move = async (id: number, parentId: number | null) => {
    setBusy(true);
    setMoveError(null);
    try {
      await setCommitteeParent(kind, id, parentId);
      tree.reload();
    } catch (err) {
      setMoveError(apiMessage(err, "Could not move the committee."));
    } finally {
      setBusy(false);
    }
  };

  if (!nodes && !loadError) return <AgPageSkeleton />;
  const all = nodes ?? [];
  const members = all.reduce((s, n) => s + n.memberCount, 0);
  const docs = all.reduce((s, n) => s + n.documentCount, 0);
  const msgs = all.reduce((s, n) => s + n.messageCount, 0);
  const subs = rows.filter((r) => r.depth > 0).length;
  const shown = q.trim() ? rows.filter((r) => r.node.name.toLowerCase().includes(q.trim().toLowerCase())) : rows;
  const ranked = [...all].sort((a, b) => b.memberCount - a.memberCount).slice(0, 8);
  const top = Math.max(1, ...ranked.map((n) => n.memberCount));

  return (
    <AgPage>
      <AgHero
        chips={<>{yearLabel && <HeroChip dot="#4ADE80">RY {yearLabel}</HeroChip>}<HeroChip>Club committees</HeroChip></>}
        title="Committees"
        lead="Put committees under other committees to build subcommittees. Documents and messages of a committee are visible only to its members and to the club's administrators."
        action={
          <FieldSelect aria-label="Rotary year" className="w-40" value={year ? String(year) : ""} onChange={(v) => { setYearId(Number(v)); setSelected(null); }}
            options={yearList.map((y) => ({ value: String(y.id), label: y.yearLabel }))} />
        }
      >
        <HeroTile label="Committees" value={all.length} sub={`${all.length - subs} top level`} />
        <HeroTile label="Subcommittees" value={subs} sub="Placed under another committee" />
        <HeroTile label="Seats filled" value={members} sub="Members across all committees" />
        <HeroTile label="Private files" value={docs} sub={`${msgs} committee emails sent`} />
      </AgHero>

      {loadError && <AgCard><p className="m-0 text-body-medium text-status-rose-text" role="alert">{loadError}</p></AgCard>}
      {moveError && <AgCard><p className="m-0 text-body-medium text-status-rose-text" role="alert">{moveError}</p></AgCard>}

      {all.length === 0 && !loadError ? (
        <AgCard>
          <AgSectionHead title="No committees in this year yet" hint="Committees and their members are edited under Communication, Sub Groups. Once they exist they show here as a tree, with private documents and committee email for each." />
          <a href={withBase("/club-admin-dashboard/communication?tab=subgroups")} className="text-body-medium text-accent-500 underline-offset-2 hover:underline">Open Sub Groups</a>
        </AgCard>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <AgCard padded={false} className="self-start overflow-hidden">
            <div className="p-5 pb-3">
              <AgSectionHead title="Committee tree" hint={`${all.length} committees. Pick one to open it.`} />
              <SearchField aria-label="Find a committee" placeholder="Find a committee" value={q} onChange={setQ} />
            </div>
            <ul className="m-0 max-h-[640px] list-none overflow-y-auto p-2 pt-0">
              {shown.map(({ node, depth }) => (
                <li key={node.id}>
                  <button type="button" onClick={() => setSelected(node.id)} aria-current={selected === node.id ? "true" : undefined}
                    className={cx("flex w-full items-center gap-3 rounded-lg px-3 py-2 text-start",
                      selected === node.id ? "bg-background-secondary-default" : "hover:bg-background-primary-hover")}
                    style={{ paddingInlineStart: 12 + depth * 18 }}>
                    {depth > 0 && <span aria-hidden className="h-4 w-2 shrink-0 border-b border-s border-separator-border" />}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-body-medium text-text-primary" data-no-translate>{node.name}</span>
                      <span className="block text-caption-1-medium text-text-tertiary">
                        {node.memberCount} members, {node.documentCount} documents, {node.messageCount} messages
                      </span>
                    </span>
                  </button>
                </li>
              ))}
              {shown.length === 0 && <li className="px-3 py-4 text-body-regular text-text-secondary">No committee matches that name.</li>}
            </ul>
          </AgCard>

          {selected && nodes ? (
            <CommitteePanel key={selected} id={selected} nodes={nodes} busy={busy} onMove={move} onSelect={setSelected} onChanged={tree.reload} />
          ) : (
            <AgCard className="self-start">
              <AgSectionHead title="Largest committees" hint="Members per committee. Open one to see its members, documents and messages." />
              <div className="flex flex-col gap-4">
                {ranked.map((n) => (
                  <button key={n.id} type="button" onClick={() => setSelected(n.id)} className="grid grid-cols-[minmax(0,1fr)_3rem] items-center gap-x-4 gap-y-1.5 text-start sm:grid-cols-[minmax(0,14rem)_1fr_3rem]">
                    <span className="truncate text-body-medium text-text-primary" data-no-translate>{n.name}</span>
                    <span className="order-last col-span-2 sm:order-none sm:col-span-1"><AgProgress value={(n.memberCount / top) * 100} label={`${n.name}: ${n.memberCount} members`} /></span>
                    <span className="text-end text-body-medium tabular-nums text-text-secondary">{n.memberCount}</span>
                  </button>
                ))}
              </div>
            </AgCard>
          )}
        </div>
      )}
    </AgPage>
  );
}

function CommitteePanel({ id, nodes, busy, onMove, onSelect, onChanged }: {
  id: number; nodes: CommitteeNode[]; busy: boolean; onMove: (id: number, parentId: number | null) => void;
  onSelect: (id: number) => void; onChanged: () => void;
}) {
  const [detail, setDetail] = useState<CommitteeDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const node = nodes.find((n) => n.id === id);

  useEffect(() => {
    getCommitteeDetail(kind, id).then(setDetail).catch((err) => setError(apiMessage(err, "Could not load the committee.")));
  }, [id]);

  if (error) return <AgCard><p className="m-0 text-body-medium text-status-rose-text" role="alert">{error}</p></AgCard>;
  if (!detail) {
    return (
      <AgCard className="flex flex-col gap-3" ariaLabel="Loading committee">
        <Skeleton className="h-6 w-1/2" />
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-24 w-full" />
      </AgCard>
    );
  }
  const blocked = subtreeIds(nodes, id);
  const parentValue = node?.parentId != null && nodes.some((n) => n.id === node.parentId) ? String(node.parentId) : "";

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <AgCard>
        <nav aria-label="Committee path" className="flex flex-wrap items-center gap-1 text-caption-1-medium text-text-tertiary" data-no-translate>
          {detail.path.map((c, i) => (
            <span key={c.id} className="flex items-center gap-1">
              {i > 0 && <span aria-hidden>/</span>}
              {c.id === detail.id ? <span className="text-text-secondary">{c.name}</span>
                : <button type="button" className="hover:underline" onClick={() => onSelect(c.id)}>{c.name}</button>}
            </span>
          ))}
        </nav>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
          <h2 className="m-0 text-title-2-medium text-text-primary" data-no-translate>{detail.name}</h2>
          {node && (
            <FieldSelect label="Sits under" className="w-full sm:w-72" isDisabled={busy}
              value={parentValue} onChange={(v) => onMove(id, v ? Number(v) : null)}
              options={[{ value: "", label: "Top level" }, ...nodes.filter((n) => !blocked.has(n.id)).map((n) => ({ value: String(n.id), label: `Under ${n.name}` }))]} />
          )}
        </div>
        {detail.children.length > 0 && (
          <p className="m-0 mt-3 text-body-regular text-text-secondary">
            Subcommittees:{" "}
            {detail.children.map((c, i) => (
              <span key={c.id}>
                {i > 0 && ", "}
                <button type="button" className="text-accent-500 hover:underline" onClick={() => onSelect(c.id)} data-no-translate>{c.name}</button>
              </span>
            ))}
          </p>
        )}
        <div className="mt-5 border-t border-separator-border pt-4">
          <h3 className="m-0 text-body-medium text-text-secondary">Members ({detail.members.length})</h3>
          {detail.members.length === 0 ? (
            <p className="m-0 mt-2 text-body-regular text-text-tertiary">No members yet. Add them under Communication, Sub Groups.</p>
          ) : (
            <ul className="m-0 mt-3 grid list-none gap-3 p-0 sm:grid-cols-2" data-no-translate>
              {detail.members.map((m, i) => (
                <li key={`${m.memberId ?? "x"}-${i}`} className="flex min-w-0 items-center gap-3">
                  <Avatar size="md" color="blue" initials={initials(m.name)} />
                  <span className="min-w-0">
                    <span className="block truncate text-body-medium text-text-primary">{m.name}</span>
                    {m.designation && <span className="block truncate text-caption-1-medium text-text-tertiary">{m.designation}</span>}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </AgCard>
      <CommitteeFilesAndEmail kind={kind} id={id} onChanged={onChanged} />
    </div>
  );
}
