"use client";

import { confirmDialog } from "@/lib/confirm";
import { useEffect, useState } from "react";
import DuesDraftsCard from "@/components/dues/DuesDraftsCard";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { getClubDuesList, deleteClubDues, toggleClubDuesActive, createClubDuesGoogleSheet, deleteClubDuesGoogleSheet } from "@/services/api";
import { getCurrencySymbol } from "@/lib/currency";
import RotaryLoader from "@/components/RotaryLoader";
import ProtectedRoute from "@/components/ProtectedRoute";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import { appLocale } from "@/lib/appFormat";
import { BASE_PATH } from "@/lib/basePath";
import { AgCard, AgProgress, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { Button as BButton, ButtonLink as BButtonLink } from "@/components/base/buttons/button";
import { SearchField } from "@/components/base/search-field/search-field";
import { Chip } from "@/components/base/badges/chip";
import { SkeletonText } from "@/components/base/skeleton/skeleton";
import { RowMenu } from "@/app/club-admin-dashboard/communication/commsUi";
import { fmtInt } from "@/components/dashboard/formatters";
import { cx } from "@/utils/cx";
import { RiAddLine, RiArrowLeftLine, RiPencilLine, RiSearchLine } from "@remixicon/react";
interface ClubDuesRow {
  id: number;
  districtNumber?: string;
  rotaryYear?: string;
  purpose?: string;
  defaultPerMemberRate: number;
  clubCount: number;
  memberCount: number;
  paidMemberCount: number;
  unpaidMemberCount: number;
  collectedAmount: number;
  isActive: boolean;
  createdDate: string;
  googleSheetId?: string;
  currency?: string;
}

export default function ClubDuesListPage() {
  const router = useRouter();
  const { isSuperAdmin } = useAuth();
  const [rows, setRows] = useState<ClubDuesRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [success, setSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creatingSheetId, setCreatingSheetId] = useState<number | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const data = await getClubDuesList(search ? { search } : undefined);
      setRows(data);
    } catch (e: any) {
      setError(e?.response?.data?.message || "Failed to load district dues.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); /* eslint-disable-next-line */ }, []);

  const onToggle = async (id: number) => {
    try { await toggleClubDuesActive(id); load(); } catch { setError("Failed to toggle."); }
  };
  const onDelete = async (row: ClubDuesRow) => {
    if (row.isActive) {
      setError("Deactivate this district dues campaign before deleting it.");
      return;
    }
    if (!(await confirmDialog({ message: "Delete this district dues campaign?", destructive: true }))) return;
    try { await deleteClubDues(row.id); setSuccess("Deleted."); load(); } catch { setError("Failed to delete."); }
  };

  const createSheet = async (r: ClubDuesRow) => {
    try {
      setCreatingSheetId(r.id);
      await createClubDuesGoogleSheet(r.id);
      setSuccess("Google Sheet created successfully.");
      load();
    } catch (e: any) { setError(e?.response?.data?.message || "Failed to create Google Sheet."); }
    finally { setCreatingSheetId(null); }
  };
  const deleteSheet = async (r: ClubDuesRow) => {
    if (!(await confirmDialog({ message: "Delete this Google Sheet from Drive?", destructive: true }))) return;
    try {
      setCreatingSheetId(r.id);
      await deleteClubDuesGoogleSheet(r.id);
      setSuccess("Google Sheet deleted.");
      load();
    } catch { setError("Failed to delete Google Sheet."); }
    finally { setCreatingSheetId(null); }
  };

  const currencies = new Set(rows.map((r) => r.currency || ""));
  const collected = rows.reduce((a, r) => a + Number(r.collectedAmount || 0), 0);
  const members = rows.reduce((a, r) => ({ total: a.total + (r.memberCount || 0), paid: a.paid + (r.paidMemberCount || 0) }), { total: 0, paid: 0 });
  const money = (cur: string | undefined, n: number) => `${getCurrencySymbol(cur)}${Number(n).toLocaleString(appLocale())}`;

  return (
    <ProtectedRoute>
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
        <AgHero
          chips={<><HeroChip>Super Admin</HeroChip><HeroChip>Payments and dues</HeroChip></>}
          title="District Dues"
          lead="District-wise dues campaigns: what each district collects from its clubs."
          action={<div className="flex gap-2">
            <BButtonLink href="/settings/payments-and-dues" variant="secondary" size="small" leadingIcon={RiArrowLeftLine}>Payments</BButtonLink>
            {isSuperAdmin && <BButtonLink href="/settings/club-dues/create" size="small" leadingIcon={RiAddLine}>New district dues</BButtonLink>}
          </div>}
        >
          <HeroTile label="Campaigns" value={fmtInt(rows.length)} sub={`${fmtInt(rows.filter((r) => r.isActive).length)} active`} />
          <HeroTile label="Clubs billed" value={fmtInt(rows.reduce((a, r) => a + (r.clubCount || 0), 0))} />
          <HeroTile label="Members paid" value={fmtInt(members.paid)} sub={`of ${fmtInt(members.total)}`} />
          <HeroTile label="Collected" value={currencies.size <= 1 ? money(rows[0]?.currency, collected) : "Mixed"} sub={currencies.size > 1 ? "several currencies" : undefined} />
        </AgHero>

        {isSuperAdmin && <DuesDraftsCard kind="district" stepLabels={["Basic Info", "Payment & Split", "Club List", "Images & Email"]} />}

        <AgCard>
          <AgSectionHead title="All district dues" hint={loading ? "Loading" : `${fmtInt(rows.length)} ${rows.length === 1 ? "campaign" : "campaigns"}`} />
          <form className="mb-4 flex max-w-xl gap-2" onSubmit={(e) => { e.preventDefault(); load(); }}>
            <div className="min-w-0 flex-1"><SearchField aria-label="Search district dues" placeholder="Search by district or purpose" value={search} onChange={setSearch} /></div>
            <BButton type="submit" variant="secondary" size="medium" leadingIcon={RiSearchLine}>Search</BButton>
          </form>

          {loading ? (
            <SkeletonText lines={6} />
          ) : rows.length === 0 ? (
            <div className="flex flex-col items-center py-12 text-center">
              <p className="m-0 text-headline-medium text-text-primary">No district dues campaigns yet</p>
              <p className="m-0 mt-1 max-w-md text-body-regular text-text-secondary">A campaign bills every club in a district per member and tracks what each club has paid.</p>
              {isSuperAdmin && <div className="mt-4"><BButtonLink href="/settings/club-dues/create" size="small" leadingIcon={RiAddLine}>New district dues</BButtonLink></div>}
            </div>
          ) : (
            <AgTable label="District dues">
              <thead>
                <tr>
                  <th scope="col" className={agTh}>Campaign</th>
                  <th scope="col" className={agTh}>Year</th>
                  <th scope="col" className={cx(agTh, "min-w-40")}>Members paid</th>
                  <th scope="col" className={cx(agTh, "text-end")}>Collected</th>
                  <th scope="col" className={agTh}>Status</th>
                  <th scope="col" className={cx(agTh, "text-end")}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const pct = r.memberCount ? Math.round((r.paidMemberCount / r.memberCount) * 100) : 0;
                  return (
                    <tr key={r.id} className={r.isActive ? undefined : "text-text-secondary"}>
                      <td className={cx(agTd, "min-w-52")}>
                        <div className="text-body-medium">District {r.districtNumber}</div>
                        <div className="text-caption-1-regular text-text-secondary">{r.purpose || "District Dues"} · {fmtInt(r.clubCount)} clubs</div>
                      </td>
                      <td className={cx(agTd, "whitespace-nowrap tabular-nums")}>{r.rotaryYear}</td>
                      <td className={agTd}>
                        <div className="flex justify-between gap-2 text-caption-1-regular text-text-secondary"><span className="tabular-nums text-text-primary">{fmtInt(r.paidMemberCount)} / {fmtInt(r.memberCount)}</span><span className="tabular-nums">{pct}%</span></div>
                        <div className="mt-1"><AgProgress value={pct} label={`District ${r.districtNumber} paid`} /></div>
                      </td>
                      <td className={cx(agTd, "whitespace-nowrap text-end tabular-nums")}>{money(r.currency, r.collectedAmount)}</td>
                      <td className={agTd}><Chip variant="caption" color={r.isActive ? "lime" : "neutral"}>{r.isActive ? "Active" : "Inactive"}</Chip></td>
                      <td className={cx(agTd, "whitespace-nowrap")}>
                        <div className="flex items-center justify-end gap-1">
                          {creatingSheetId === r.id && <RotaryLoader size="sm" />}
                          <BButton size="small" variant="secondary" onClick={() => router.push(`/settings/club-dues/${r.id}/clubs`)}>Clubs</BButton>
                          <BButton variant="ghost" size="small" iconOnly leadingIcon={RiPencilLine} aria-label="Edit" title="Edit" onClick={() => router.push(`/settings/club-dues/create?edit=${r.id}`)} />
                          <RowMenu label={`More actions: District ${r.districtNumber}`} items={[
                            { label: "Copy report link", onSelect: () => { navigator.clipboard.writeText(`${window.location.origin}${BASE_PATH}/report/club-dues/${r.id}`); setSuccess("Report link copied."); } },
                            { label: r.isActive ? "Deactivate" : "Activate", onSelect: () => onToggle(r.id) },
                            ...(r.googleSheetId ? [
                              { label: "Open Google Sheet", onSelect: () => window.open(`https://docs.google.com/spreadsheets/d/${r.googleSheetId}`, "_blank") },
                              { label: "Delete Google Sheet", onSelect: () => deleteSheet(r), danger: true },
                            ] : [{ label: "Create Google Sheet", onSelect: () => createSheet(r) }]),
                            { label: r.isActive ? "Delete (deactivate first)" : "Delete", onSelect: () => onDelete(r), danger: true },
                          ]} />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </AgTable>
          )}
        </AgCard>
      </div>
      <SuccessAlert open={!!success} title="Success" description={success || ""} onOk={() => setSuccess(null)} />
      <ErrorAlert open={!!error} title="Error" description={error || ""} onOk={() => setError(null)} />
    </ProtectedRoute>
  );
}
