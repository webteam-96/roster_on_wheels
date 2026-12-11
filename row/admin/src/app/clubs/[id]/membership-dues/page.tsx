"use client";

import { useState, useCallback, useEffect, useMemo } from "react";
import { useParams, useRouter } from "next/navigation";
import { getMembershipDuesList, exportMembershipDuesReport, getClub, duesPayPath } from "@/services/api";
import { fileTimestamp } from "@/lib/dateUtils";
import { useAuth } from "@/contexts/AuthContext";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import ProtectedRoute from "@/components/ProtectedRoute";
import { Button as BaseButton, ButtonLink } from "@/components/base/buttons/button";
import { IconButton } from "@/components/base/buttons/icon-button";
import { RiDownloadLine, RiExternalLinkLine, RiEyeLine, RiFileCopyLine, RiLinksLine, RiTeamLine } from "@remixicon/react";
import { AG, agTd, agTh } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { SaBack, SaEmpty, SaRowActions, SaSearch, SaSelect, SaTableCard, SaToolbar } from "@/components/sa/SaModuleKit";
import { cx } from "@/utils/cx";
import { ListPageSkeleton } from "@/components/row/AppKit";
import { withBase, BASE_PATH } from "@/lib/basePath";

interface MembershipDuesItem {
  id: number;
  districtNumber?: string;
  clubName?: string;
  rotaryYear?: string;
  purpose?: string;
  memberCount: number;
  paidCount: number;
  unpaidCount: number;
  isActive: boolean;
  weblinkUrl?: string;
  googleSheetId?: string;
  createdDate: string;
}

export default function ClubMembershipDuesPage() {
  const { isSuperAdmin, isAdmin } = useAuth();
  const params = useParams();
  const router = useRouter();
  const clubId = Number(params.id);
  const [items, setItems] = useState<MembershipDuesItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [yearFilter, setYearFilter] = useState("");
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [clubName, setClubName] = useState("");

  useEffect(() => {
    getClub(clubId).then(c => setClubName(c.clubName || "")).catch(() => {});
  }, [clubId]);

  // Note: year filter is NOT sent to API — applied client-side only, so the
  // year dropdown keeps all available years after selection.
  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const data = await getMembershipDuesList({ clubId, search: search || undefined });
      setItems(data);
    } catch { setErrorMessage("Failed to load club dues"); }
    finally { setLoading(false); }
  }, [clubId, search]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const handleCopyUrl = (item: MembershipDuesItem) => {
    const url = `${window.location.origin}${BASE_PATH}${duesPayPath(item)}`;
    navigator.clipboard.writeText(url);
    setSuccessMessage("URL copied to clipboard.");
  };

  const availableYears = useMemo(() => {
    const years = new Set<string>();
    items.forEach(i => { if (i.rotaryYear) years.add(i.rotaryYear); });
    return Array.from(years).sort().reverse();
  }, [items]);

  const filtered = items.filter(i => {
    const q = search.toLowerCase();
    const matchesSearch = (i.purpose || "").toLowerCase().includes(q) ||
      (i.districtNumber || "").toLowerCase().includes(q) ||
      (i.clubName || "").toLowerCase().includes(q);
    const matchesYear = !yearFilter || i.rotaryYear === yearFilter;
    return matchesSearch && matchesYear;
  });

  if (!isSuperAdmin && !isAdmin) {
    return (<ProtectedRoute><div className="flex flex-col items-center justify-center py-20"><h3 className="text-lg font-semibold">Access Denied</h3></div></ProtectedRoute>);
  }

  const paidTotal = filtered.reduce((n, i) => n + (i.paidCount || 0), 0);
  const unpaidTotal = filtered.reduce((n, i) => n + (i.unpaidCount || 0), 0);
  const paidPct = paidTotal + unpaidTotal ? Math.round((paidTotal / (paidTotal + unpaidTotal)) * 100) : 0;
  const downloadReport = async (item: MembershipDuesItem) => {
    try {
      const blob = await exportMembershipDuesReport(item.id);
      const url = window.URL.createObjectURL(new Blob([blob]));
      const a = document.createElement("a");
      a.href = url;
      a.download = `membership-dues-${item.id}_${fileTimestamp()}.xlsx`;
      a.click();
      window.URL.revokeObjectURL(url);
    } catch { setErrorMessage("Failed to download report."); }
  };

  return (
    <ProtectedRoute>
      <div className="flex flex-col gap-5">
        <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => setSuccessMessage(null)} />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />

        <SaBack href={`/clubs/${clubId}/dashboard`} />
        <AgHero
          chips={<>{yearFilter && <HeroChip dot={AG.gold}>RY {yearFilter}</HeroChip>}<HeroChip>{clubName || "Club"}</HeroChip></>}
          title="Club Dues"
          lead="Dues collections set up for this club, with who has paid and the links members use to pay."
          action={<ButtonLink variant="secondary" href={`/clubs/${clubId}/invoices`}>Invoices and statements</ButtonLink>}
        >
          <HeroTile label="Collections" value={loading ? "-" : filtered.length} sub={yearFilter ? `In ${yearFilter}` : "All years"} />
          <HeroTile label="Paid" value={loading ? "-" : paidTotal} sub={`${paidPct}% of members billed`} />
          <HeroTile label="Unpaid" value={loading ? "-" : unpaidTotal} sub="Still to pay" />
        </AgHero>

        <SaToolbar>
          <SaSelect label="Rotary year" value={yearFilter || "all"} onChange={(v) => setYearFilter(v === "all" ? "" : v)} options={[{ id: "all", label: "All years" }, ...availableYears.map((y) => ({ id: String(y), label: String(y) }))]} />
          <SaSearch label="Filter" value={search} onChange={setSearch} onSubmit={() => {}} onClear={() => setSearch("")} placeholder="Title or year" />
        </SaToolbar>

        {loading ? (
          <ListPageSkeleton />
        ) : items.length === 0 ? (
          <SaEmpty
            title="Club dues collection is not set up yet"
            body="Once dues collection is set up, each collection is listed here with paid and unpaid members, a pay link and a report."
            action={<BaseButton onClick={() => window.open("https://club.example.org/", "_blank")}>Learn more</BaseButton>}
          />
        ) : filtered.length === 0 ? (
          <SaEmpty title="No club dues found" body="Nothing matches the year or filter. Try another year or clear the filter." action={<BaseButton variant="secondary" onClick={() => { setSearch(""); setYearFilter(""); }}>Clear filters</BaseButton>} />
        ) : (
          <SaTableCard title="Collections" hint={`${filtered.length} shown`} label="Club dues">
            <thead>
              <tr>
                <th scope="col" className={cx(agTh, "w-12 text-end")}>#</th>
                <th scope="col" className={agTh}>Title</th>
                <th scope="col" className={agTh}>Year</th>
                <th scope="col" className={cx(agTh, "text-end")}>Paid</th>
                <th scope="col" className={cx(agTh, "text-end")}>Unpaid</th>
                <th scope="col" className={agTh}>Google Sheet</th>
                <th scope="col" className={agTh}><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((item, index) => (
                <tr key={item.id}>
                  <td className={cx(agTd, "text-end tabular-nums text-text-tertiary")}>{index + 1}</td>
                  <td className={agTd}><div className="min-w-[180px] text-body-semibold text-text-primary">{item.purpose || ""}</div></td>
                  <td className={cx(agTd, "whitespace-nowrap")}>{item.rotaryYear || ""}</td>
                  <td className={cx(agTd, "text-end tabular-nums")}>{item.paidCount}</td>
                  <td className={cx(agTd, "text-end tabular-nums")}>{item.unpaidCount}</td>
                  <td className={agTd}>
                    {item.googleSheetId ? (
                      <div className="flex items-center gap-1.5">
                        <IconButton size="small" icon={RiExternalLinkLine} aria-label="Open Google Sheet" title="Open Google Sheet" onClick={() => window.open(`https://docs.google.com/spreadsheets/d/${item.googleSheetId}`, "_blank")} />
                        <IconButton size="small" icon={RiFileCopyLine} aria-label="Copy Google Sheet URL" title="Copy Google Sheet URL" onClick={() => { navigator.clipboard.writeText(`https://docs.google.com/spreadsheets/d/${item.googleSheetId}`); setSuccessMessage("Google Sheet URL copied."); }} />
                      </div>
                    ) : <span className="text-text-tertiary">-</span>}
                  </td>
                  <td className={agTd}>
                    <SaRowActions name={item.purpose || "dues"} onEdit={() => router.push(`/clubs/${clubId}/membership-dues/edit/${item.id}`)}>
                      <IconButton size="small" icon={RiTeamLine} aria-label="Members" title="Members" onClick={() => router.push(`/clubs/${clubId}/membership-dues/${item.id}/members`)} />
                      <IconButton size="small" icon={RiEyeLine} aria-label="View pay page" title="View pay page" onClick={() => window.open(withBase(duesPayPath(item)), "_blank")} />
                      <IconButton size="small" icon={RiLinksLine} aria-label="Copy pay page URL" title="Copy pay page URL" onClick={() => handleCopyUrl(item)} />
                      <IconButton size="small" icon={RiDownloadLine} aria-label="Download report" title="Download report" onClick={() => downloadReport(item)} />
                      <IconButton size="small" icon={RiFileCopyLine} aria-label="Copy report link" title="Copy report link" onClick={() => {
                        const url = `${window.location.origin}${BASE_PATH}/report/dues/${item.id}`;
                        navigator.clipboard.writeText(url);
                        setSuccessMessage("Report link copied.");
                      }} />
                    </SaRowActions>
                  </td>
                </tr>
              ))}
            </tbody>
          </SaTableCard>
        )}
      </div>
    </ProtectedRoute>
  );
}
