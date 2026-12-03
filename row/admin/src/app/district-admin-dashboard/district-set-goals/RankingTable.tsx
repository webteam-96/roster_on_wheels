"use client";

// District Admin fork (AG design, 3 Dec) of components/goal-flow/RankingTable in its Club Ranking mode (points only,
// searchable, no zone): the same rows and the same open-a-club click, drawn as an AgTable with a points bar against
// the top club and BoardUI search + pagination. The shared table stays for Disha / RID callers.

import { useMemo, useState } from "react";
import { RiArrowRightSLine } from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { Chip } from "@/components/base/badges/chip";
import { SearchField } from "@/components/base/search-field/search-field";
import { Pagination } from "@/components/base/pagination/pagination";
import { AgProgress, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { ClubAvatar } from "@/app/ag-dashboard/membership/agPageParts";
import type { RankItem } from "@/components/goal-flow/RankingList";

// agTh is start-aligned; number columns right-align their heading with the figures.
const agThEnd = agTh.replace("text-start", "text-end");

const PAGE = 25;

export default function RankingTable({ items, onOpen, emptyText }: { items: RankItem[]; onOpen: (key: number) => void; emptyText: string }) {
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return t ? items.filter((i) => `${i.name} ${i.sub ?? ""}`.toLowerCase().includes(t)) : items;
  }, [items, q]);
  const pages = Math.max(1, Math.ceil(shown.length / PAGE));
  const cur = Math.min(page, pages);
  const top = Math.max(1, ...items.map((i) => i.points ?? 0));

  if (items.length === 0)
    return (
      <div className="rounded-2lg border border-dashed border-border-button-default px-6 py-10 text-center">
        <p className="m-0 text-headline-medium text-text-primary">No clubs yet</p>
        <p className="m-0 mt-1 text-body-regular text-text-secondary">{emptyText}</p>
      </div>
    );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-body-medium text-text-secondary">{shown.length === items.length ? `${items.length} clubs` : `${shown.length} of ${items.length} clubs`}</span>
        <SearchField aria-label="Search club" placeholder="Search club" value={q} onChange={(v) => { setQ(v); setPage(1); }} className="w-full sm:w-72" />
      </div>
      <AgTable label="Club ranking">
        <thead>
          <tr>
            <th className={`${agTh} w-16`}>Rank</th>
            <th className={agTh}>Club</th>
            <th className={`${agThEnd}`}>Goals set</th>
            <th className={`${agThEnd}`}>Achieved</th>
            <th className={`${agTh} w-56`}>Points</th>
            <th className={`${agTh} w-12`}><span className="sr-only">Open</span></th>
          </tr>
        </thead>
        <tbody>
          {shown.length === 0 && <tr><td colSpan={6} className={`${agTd} text-center text-text-secondary`}>No clubs match your search.</td></tr>}
          {shown.slice((cur - 1) * PAGE, cur * PAGE).map((i) => (
            <tr key={i.key} className="cursor-pointer" onClick={() => onOpen(i.key)}>
              <td className={`${agTd} tabular-nums`}>
                {i.rank <= 3 ? <Chip color="yellow" aria-label={`Rank ${i.rank}, top three`}>{i.rank}</Chip> : <span className="ps-1.5">{i.rank}</span>}
              </td>
              <td className={agTd}>
                <div className="flex min-w-48 items-center gap-3">
                  <ClubAvatar name={i.name} index={i.key} size={30} />
                  <div className="min-w-0">
                    <div className="text-body-medium text-text-primary">{i.name}</div>
                    {i.detail && <div className="text-caption-1-medium text-text-tertiary">{i.detail}</div>}
                  </div>
                </div>
              </td>
              <td className={`${agTd} whitespace-nowrap text-end tabular-nums`}>{i.goals.toLocaleString("en-IN")}</td>
              <td className={`${agTd} whitespace-nowrap text-end tabular-nums`}>{i.reached.toLocaleString("en-IN")}</td>
              <td className={agTd}>
                <div className="flex items-center gap-3">
                  <div className="min-w-16 flex-1"><AgProgress value={((i.points ?? 0) / top) * 100} tone="gold" label={`${i.name}: ${Math.round(i.points ?? 0)} points`} /></div>
                  <span className="w-14 text-end text-body-medium tabular-nums">{Math.round(i.points ?? 0).toLocaleString("en-IN")}</span>
                </div>
              </td>
              <td className={agTd}>
                <Button size="small" variant="ghost" iconOnly leadingIcon={RiArrowRightSLine} aria-label={`Open ${i.name}`} onClick={(e) => { e.stopPropagation(); onOpen(i.key); }} />
              </td>
            </tr>
          ))}
        </tbody>
      </AgTable>
      {pages > 1 && <Pagination page={cur} totalPages={pages} onChange={setPage} className="self-end" aria-label="Club ranking pages" />}
    </div>
  );
}
