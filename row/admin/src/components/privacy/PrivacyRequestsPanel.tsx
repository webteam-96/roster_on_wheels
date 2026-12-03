"use client";

/**
 * Privacy requests for a district (master plan WS7-02, WS7-03): export a
 * member's data, or erase it. Erasure asked for by a District Admin waits for a
 * second District Admin's approval; the server enforces who may approve.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Loader2, Search, ShieldAlert } from "@/components/icons";
import { RiAddLine, RiDownload2Line, RiRefreshLine } from "@remixicon/react";
import { AgCard, AgPage, AgPill, AgSectionHead, AgTable, agTd, agTh, type AgTone } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { Button as BoardButton } from "@/components/base/buttons/button";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import AlertModal from "@/components/AlertModal";
import EraseMemberDialog from "@/components/privacy/EraseMemberDialog";
import { useFormat } from "@/hooks/useFormat";
import { getErrorMessage } from "@/lib/errors";
import {
  approvePrivacyRequest,
  getPrivacyRequests,
  rejectPrivacyRequest,
  requestMemberExport,
  searchDistrictCommitteeMembers,
} from "@/services/api";
import type { PrivacyRequest, PrivacyRequestKind, PrivacyRequestStatus } from "@/types/privacy";

interface MemberHit {
  memberId: number;
  name: string;
  clubName?: string;
  mobile?: string;
}

const STATUS_TONE: Record<PrivacyRequestStatus, AgTone> = {
  pending: "neutral",
  awaiting_approval: "warn",
  processing: "info",
  completed: "good",
  rejected: "neutral",
  failed: "bad",
};

function NewRequestDialog({
  open,
  onOpenChange,
  districtId,
  onCreated,
  onErase,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  districtId: number;
  onCreated: (r: PrivacyRequest) => void;
  /** Erasure goes on to the preview and typed confirmation (EraseMemberDialog). */
  onErase: (memberId: number) => void;
}) {
  const t = useTranslations("privacy.create");
  const tKind = useTranslations("privacy.requests.kind");
  const tRoot = useTranslations();
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<MemberHit[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [member, setMember] = useState<MemberHit | null>(null);
  const [kind, setKind] = useState<PrivacyRequestKind>("export");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setHits(null);
    setMember(null);
    setKind("export");
    setError(null);
  }, [open]);

  const search = (value: string) => {
    setQuery(value);
    setMember(null);
    if (timer.current) clearTimeout(timer.current);
    if (value.trim().length < 2) {
      setHits(null);
      return;
    }
    setSearching(true);
    timer.current = setTimeout(async () => {
      try {
        setHits(await searchDistrictCommitteeMembers(districtId, value.trim()));
      } catch {
        setHits([]);
      } finally {
        setSearching(false);
      }
    }, 400);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!member) return;
    if (kind === "erase") {
      onOpenChange(false);
      onErase(member.memberId);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      onCreated(await requestMemberExport(member.memberId));
      onOpenChange(false);
    } catch (err) {
      setError(getErrorMessage(err, tRoot));
    } finally {
      setSubmitting(false);
    }
  };

  const canSubmit = !!member && !submitting;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>{t("title")}</DialogTitle>
            <DialogDescription className="sr-only">{t("title")}</DialogDescription>
          </DialogHeader>

          <div className="space-y-1.5">
            <Label htmlFor="pr-search">{t("searchLabel")}</Label>
            {member ? (
              <div className="flex items-center justify-between rounded-md border bg-slate-50 px-3 py-2 text-sm">
                <span>
                  <span className="font-medium text-slate-900">{member.name}</span>
                  {member.clubName && <span className="text-slate-500"> · {member.clubName}</span>}
                </span>
                <Button type="button" variant="ghost" size="sm" onClick={() => setMember(null)}>
                  {t("cancel")}
                </Button>
              </div>
            ) : (
              <>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <Input id="pr-search" className="pl-9" value={query} placeholder={t("searchPlaceholder")} onChange={(e) => search(e.target.value)} />
                </div>
                {searching && <p className="text-xs text-slate-500">{t("searching")}</p>}
                {hits && !searching && (
                  <ul className="max-h-56 overflow-y-auto rounded-md border bg-card">
                    {hits.length === 0 && <li className="px-3 py-2 text-sm text-slate-500">{t("noResults")}</li>}
                    {hits.map((h) => (
                      <li key={h.memberId}>
                        <button
                          type="button"
                          className="w-full px-3 py-2 text-left text-sm hover:bg-slate-50"
                          onClick={() => setMember(h)}
                        >
                          <span className="font-medium text-slate-900">{h.name}</span>
                          {h.clubName && <span className="block text-xs text-slate-500">{h.clubName}</span>}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </div>

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">{t("kindLabel")}</legend>
            {(["export", "erase"] as const).map((k) => (
              <label key={k} className="flex cursor-pointer gap-3 rounded-md border p-3 has-checked:border-primary has-checked:bg-primary/5">
                <input type="radio" name="pr-kind" value={k} checked={kind === k} onChange={() => setKind(k)} className="mt-1" />
                <span>
                  <span className="block text-sm font-medium">{tKind(k)}</span>
                  <span className="block text-xs text-slate-600">{k === "export" ? t("exportHelp") : t("eraseHelp")}</span>
                </span>
              </label>
            ))}
          </fieldset>

          {error && <p className="text-sm text-red-600" role="alert">{error}</p>}

          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>
              {t("cancel")}
            </Button>
            <Button type="submit" disabled={!canSubmit} variant={kind === "erase" ? "destructive" : "default"} className="gap-1.5">
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {submitting ? t("submitting") : kind === "erase" ? t("review") : t("submit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function PrivacyRequestsPanel({ districtId }: { districtId: number | null }) {
  const t = useTranslations("privacy.requests");
  const tCreate = useTranslations("privacy.create");
  const tRoot = useTranslations();
  const fmt = useFormat();
  const [rows, setRows] = useState<PrivacyRequest[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [confirming, setConfirming] = useState<PrivacyRequest | null>(null);
  const [erasing, setErasing] = useState<number | null>(null);
  const tErase = useTranslations("privacy.erase");

  const load = useCallback(async () => {
    if (!districtId) return;
    setRows(null);
    setError(null);
    try {
      setRows(await getPrivacyRequests(districtId));
    } catch (e) {
      setRows([]);
      setError(getErrorMessage(e, tRoot));
    }
  }, [districtId, tRoot]);

  useEffect(() => {
    load();
  }, [load]);

  const act = async (row: PrivacyRequest, call: (id: number) => Promise<PrivacyRequest>) => {
    setBusyId(row.id);
    setError(null);
    try {
      const updated = await call(row.id);
      setRows((list) => (list ?? []).map((r) => (r.id === updated.id ? updated : r)));
    } catch (e) {
      setError(getErrorMessage(e, tRoot));
    } finally {
      setBusyId(null);
    }
  };

  if (!districtId) return <p className="m-0 p-6 text-body-regular text-text-secondary">{t("selectDistrict")}</p>;
  const count = (st: PrivacyRequestStatus[]) => (rows ? rows.filter((r) => st.includes(r.status)).length : "-");

  return (
    <AgPage>
      <AgHero
        chips={<><HeroChip>District</HeroChip><HeroChip dot="#F7A81B">Privacy</HeroChip></>}
        title={t("title")}
        lead={t("intro")}
        action={
          <div className="flex flex-wrap gap-2">
            <BoardButton variant="secondary" leadingIcon={RiRefreshLine} onClick={load}>{t("refresh")}</BoardButton>
            <BoardButton leadingIcon={RiAddLine} onClick={() => setDialogOpen(true)}>{t("new")}</BoardButton>
          </div>
        }
      >
        <HeroTile label="Requests" value={rows ? rows.length : "-"} sub="Export and erasure" />
        <HeroTile label={t("status.awaiting_approval")} value={count(["awaiting_approval"])} sub="Need a second District Admin" />
        <HeroTile label="In progress" value={count(["pending", "processing"])} sub="Being prepared" />
        <HeroTile label={t("status.completed")} value={count(["completed"])} sub="Finished requests" />
      </AgHero>

      <AgCard>
        <AgSectionHead title={t("title")} hint={rows ? `${rows.length} ${rows.length === 1 ? "request" : "requests"}` : t("loading")} />
        {error && <p className="m-0 mb-4 text-body-medium text-text-error-primary" role="alert">{error}</p>}
        {notice && <p className="m-0 mb-4 text-body-medium text-status-lime-text" role="status">{notice}</p>}

        {rows === null ? (
          <div className="space-y-2" aria-busy="true">
            {[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-12 rounded-lg" />)}
          </div>
        ) : rows.length === 0 ? (
          !error && <p className="m-0 rounded-2lg bg-background-secondary-default px-5 py-8 text-center text-body-regular text-text-secondary">{t("empty")}</p>
        ) : (
          <AgTable label={t("title")}>
            <thead>
              <tr>
                <th className={agTh}>{t("columns.member")}</th>
                <th className={agTh}>{t("columns.kind")}</th>
                <th className={agTh}>{t("columns.status")}</th>
                <th className={agTh}>{t("columns.requested")}</th>
                <th className={`${agTh} text-end!`}>{t("columns.actions")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className={agTd}>
                    <span className="block text-body-medium text-text-primary" data-no-translate>{r.memberName}</span>
                    {r.clubName && <span className="block text-body-regular text-text-secondary" data-no-translate>{r.clubName}</span>}
                  </td>
                  <td className={agTd}>
                    {t(`kind.${r.kind}`)}
                    {r.reason && <span className="block max-w-64 truncate text-body-regular text-text-secondary" title={r.reason}>{r.reason}</span>}
                  </td>
                  <td className={agTd}>
                    <AgPill tone={STATUS_TONE[r.status]}>{t(`status.${r.status}`)}</AgPill>
                    {r.approvedBy && <span className="mt-1 block text-body-regular text-text-secondary">{t("approvedBy", { name: r.approvedBy })}</span>}
                  </td>
                  <td className={`${agTd} whitespace-nowrap`}>
                    {fmt.dateTime(r.requestedAt)}
                    <span className="block text-body-regular text-text-secondary">{t("requestedBy", { name: r.requestedBy })}</span>
                  </td>
                  <td className={`${agTd} text-end`}>
                    <div className="flex flex-wrap justify-end gap-2">
                      {r.kind === "export" && r.status === "completed" && r.downloadUrl && (
                        <a href={r.downloadUrl} className="inline-flex items-center gap-1.5 text-body-medium text-text-primary underline underline-offset-2"
                          title={r.downloadExpiresAt ? t("downloadUntil", { date: fmt.date(r.downloadExpiresAt) }) : undefined}>
                          <RiDownload2Line className="size-4" aria-hidden />
                          {t("download")}
                        </a>
                      )}
                      {r.status === "awaiting_approval" && (
                        <>
                          <BoardButton size="small" variant="secondary" className="text-text-destructive" disabled={busyId === r.id} onClick={() => setConfirming(r)}>
                            {t("approve")}
                          </BoardButton>
                          <BoardButton size="small" variant="secondary" disabled={busyId === r.id} onClick={() => act(r, rejectPrivacyRequest)}>
                            {t("reject")}
                          </BoardButton>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </AgTable>
        )}
      </AgCard>

      <NewRequestDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        districtId={districtId}
        onCreated={(r) => {
          setRows((list) => [r, ...(list ?? [])]);
          setNotice(tCreate("created"));
        }}
        onErase={setErasing}
      />

      <EraseMemberDialog
        memberId={erasing}
        onOpenChange={(o) => !o && setErasing(null)}
        onDone={(r) => {
          setRows((list) => [r, ...(list ?? [])]);
          setNotice(r.status === "awaiting_approval" ? tErase("awaiting") : tErase("done"));
        }}
      />

      <AlertModal
        open={!!confirming}
        onOpenChange={(o) => !o && setConfirming(null)}
        icon={ShieldAlert}
        iconClassName="text-red-600"
        title={t("approve")}
        description={confirming ? t("approveConfirm", { name: confirming.memberName }) : ""}
        confirmLabel={t("approve")}
        confirmClassName="bg-red-600 hover:bg-red-700"
        cancelLabel={tCreate("cancel")}
        onConfirm={() => {
          if (confirming) act(confirming, approvePrivacyRequest);
          setConfirming(null);
        }}
      />
    </AgPage>
  );
}
