"use client";

/**
 * Club Admin Dashboard › Privacy: the club's former members (no active membership
 * anywhere) and one-click GDPR erasure with a preview and typed confirmation.
 * Shown when the instance sets privacy.enabled (ROW); the server re-checks every rule.
 */

import { useCallback, useEffect, useState } from "react";
import { stackOnMobile } from "@/app/club-admin-dashboard/stackTable";
import { useTranslations } from "next-intl";
import { RiDeleteBinLine } from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { SearchField } from "@/components/base/search-field/search-field";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { AgCard, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { Avatar } from "@/components/base/avatar/avatar";
import EraseMemberDialog from "@/components/privacy/EraseMemberDialog";
import { useSelectedClub } from "@/contexts/AuthContext";
import { useFormat } from "@/hooks/useFormat";
import { getErrorMessage } from "@/lib/errors";
import { getClubFormerMembers } from "@/services/api";
import type { FormerMember } from "@/types/privacy";

export default function ClubPrivacyPage() {
  const club = useSelectedClub();
  const t = useTranslations("privacy.former");
  const tErase = useTranslations("privacy.erase");
  const tRoot = useTranslations();
  const fmt = useFormat();
  const [query, setQuery] = useState("");
  const [rows, setRows] = useState<FormerMember[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [erasing, setErasing] = useState<number | null>(null);
  const clubId = club?.id ?? null;

  const load = useCallback(
    async (q: string) => {
      if (!clubId) return;
      setRows(null);
      setError(null);
      try {
        setRows(await getClubFormerMembers(clubId, q.trim() || undefined));
      } catch (e) {
        setRows([]);
        setError(getErrorMessage(e, tRoot));
      }
    },
    [clubId, tRoot],
  );

  useEffect(() => {
    const timer = setTimeout(() => load(query), 300);
    return () => clearTimeout(timer);
  }, [load, query]);

  if (!clubId) return <AgCard className="text-body-regular text-text-secondary">{t("noClub")}</AgCard>;

  const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="m-0 text-title-1-semibold text-text-primary">{t("title")}</h1>
          <p className="m-0 mt-1 max-w-[720px] text-body-regular text-text-secondary">{t("intro")}</p>
        </div>
        <SearchField className="w-full sm:w-72" value={query} placeholder={t("searchPlaceholder")} aria-label={t("searchPlaceholder")} onChange={setQuery} />
      </header>

      <AgCard>

        {error && <p className="m-0 mb-4 text-body-medium text-text-error-primary" role="alert">{error}</p>}
        {notice && <p className="m-0 mb-4 text-body-medium text-status-lime-text" role="status">{notice}</p>}

        {rows === null ? (
          <div className="space-y-2" aria-busy="true">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <Skeleton key={i} className="h-12 rounded-lg" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          !error && <p className="m-0 rounded-2lg bg-background-secondary-default px-5 py-8 text-center text-body-regular text-text-secondary">{t("empty")}</p>
        ) : (
          <div className={stackOnMobile}><AgTable label={t("title")}>
            <thead>
              <tr>
                <th className={agTh}>{t("columns.name")}</th>
                <th className={agTh}>{t("columns.leftOn")}</th>
                <th className={`${agTh} text-end!`}>{t("columns.actions")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.memberId}>
                  <td className={agTd}>
                    <span className="flex items-center gap-3">
                      <Avatar size="sm" initials={initials(r.name)} aria-hidden />
                      <span className="text-body-medium text-text-primary">{r.name}</span>
                    </span>
                  </td>
                  <td className={`${agTd} whitespace-nowrap`}>{r.leftOn ? fmt.date(r.leftOn) : <span className="text-text-secondary">{t("unknownDate")}</span>}</td>
                  <td className={`${agTd} text-end`}>
                    <Button size="small" variant="secondary" className="text-text-destructive" leadingIcon={RiDeleteBinLine} onClick={() => setErasing(r.memberId)}>
                      {t("erase")}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </AgTable></div>
        )}
      </AgCard>

      <EraseMemberDialog
        memberId={erasing}
        onOpenChange={(o) => !o && setErasing(null)}
        onDone={(r) => {
          setNotice(r.status === "awaiting_approval" ? tErase("awaiting") : tErase("done"));
          setRows((list) => (list ?? []).filter((x) => x.memberId !== r.memberId));
        }}
      />
    </div>
  );
}
