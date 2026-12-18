"use client";

import { useState, useCallback, useEffect } from "react";
import { useParams } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import { getEventPaymentLinks, getDistrict } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import { Pencil, Users, MoreHorizontal } from "@/components/icons";
import ProtectedRoute from "@/components/ProtectedRoute";
import SearchBox from "@/components/SearchBox";
import { withBase, BASE_PATH } from "@/lib/basePath";
import { AgPage, AgTable, agTh, agTd } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { ButtonLink as AgButtonLink } from "@/components/base/buttons/button";
import { Chip } from "@/components/base/badges/chip";
import { EmptyCard, ListSkeleton } from "@/app/districts/agAdminParts";
import { appLocale } from "@/lib/appFormat";

interface PaymentLink {
  id: number;
  formType: number;
  districtNumber?: string;
  clubName?: string;
  title?: string;
  registrationCount: number;
  paidCount: number;
  unpaidCount: number;
  isActive: boolean;
  createdDate: string;
  createdByName?: string;
  googleSheetId?: string;
}

export default function DistrictEventPaymentLinksPage() {
  const { isSuperAdmin, isAdmin } = useAuth();
  const params = useParams();
  const router = useRouter();
  const districtId = Number(params.id);
  const [districtName, setDistrictName] = useState("");
  const [items, setItems] = useState<PaymentLink[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const [d, data] = await Promise.all([
        getDistrict(districtId),
        getEventPaymentLinks({ districtId, search: search || undefined }),
      ]);
      setDistrictName(`District ${d.districtNumber}`);
      setItems(data);
    } catch { setErrorMessage("Failed to load payment links"); }
    finally { setLoading(false); }
  }, [districtId, search]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const filtered = items.filter(i => {
    const q = search.toLowerCase();
    return (i.title || "").toLowerCase().includes(q);
  });

  if (!isSuperAdmin && !isAdmin) {
    return (<ProtectedRoute><div className="flex flex-col items-center justify-center py-20"><h3 className="text-lg font-semibold">Access Denied</h3></div></ProtectedRoute>);
  }

  return (
    <ProtectedRoute>
      <AgPage>
        <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => setSuccessMessage(null)} />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />

        <AgHero
          chips={<HeroChip>{districtName || "District"}</HeroChip>}
          title="Event payment links"
          lead="Public links members use to register and pay for district events, with who has paid and who has not."
          action={<AgButtonLink href={`/districts/${districtId}/dashboard`} variant="secondary" size="small">Back</AgButtonLink>}
        >
          <HeroTile label="Payment links" value={loading ? "..." : items.length.toLocaleString()} sub={`${items.filter((i) => i.isActive).length} active`} />
          <HeroTile label="Paid" value={loading ? "..." : items.reduce((t, i) => t + (i.paidCount || 0), 0).toLocaleString()} sub="registrations across links" />
          <HeroTile label="Unpaid" value={loading ? "..." : items.reduce((t, i) => t + (i.unpaidCount || 0), 0).toLocaleString()} sub="still to pay" />
        </AgHero>

        {!loading && items.length > 0 && (
          <div className="flex flex-col gap-2 rounded-2lg border border-border-button-default bg-background-primary-default p-3 sm:flex-row sm:items-center">
            <SearchBox value={search} onChange={setSearch} placeholder="Search by title..." className="w-full sm:max-w-sm" />
          </div>
        )}

        {loading ? <ListSkeleton /> : items.length === 0 ? (
          <EmptyCard title="No payment links yet" text="Payment links are created with district events. Each one shows here with its paid and unpaid registrations, a report and its Google Sheet." />
        ) : filtered.length === 0 ? (
          <EmptyCard title="No link matches the search" text="Clear the search to see every payment link." />
        ) : (
          <AgTable label="Event payment links">
            <thead><tr>
              <th className={agTh}>Title</th><th className={agTh}>Type</th><th className={`${agTh} text-end`}>Paid</th><th className={`${agTh} text-end`}>Unpaid</th><th className={agTh}>Status</th><th className={agTh}>Created</th><th className={agTh}>Report</th><th className={agTh}>Google Sheet</th><th className={`${agTh} w-12`}><span className="sr-only">Actions</span></th>
            </tr></thead>
            <tbody>
              {filtered.map(item => (
                <tr key={item.id}>
                  <td className={`${agTd} min-w-[200px] max-w-[280px] truncate font-medium`}>{item.title || "Untitled"}</td>
                  <td className={agTd}><Chip variant="caption" color="gray">{item.formType === 1 ? "Standard" : "Dynamic"}</Chip></td>
                  <td className={`${agTd} text-end tabular-nums`}>{item.paidCount}</td>
                  <td className={`${agTd} text-end tabular-nums`}>{item.unpaidCount}</td>
                  <td className={agTd}><Chip variant="caption" color={item.isActive ? "lime" : "gray"}>{item.isActive ? "Active" : "Inactive"}</Chip></td>
                  <td className={`${agTd} whitespace-nowrap tabular-nums text-text-secondary`}>{new Date(item.createdDate).toLocaleDateString(appLocale())}</td>
                  <td className={`${agTd} whitespace-nowrap`}>
                    <button onClick={() => window.open(withBase(`/report/${item.id}`), "_blank")} className="text-accent-700 hover:underline">View</button>
                    <span className="mx-1.5 text-text-tertiary">|</span>
                    <button onClick={() => { navigator.clipboard.writeText(`${window.location.origin}${BASE_PATH}/report/${item.id}`); setSuccessMessage("Report link copied."); }} className="text-accent-700 hover:underline">Copy</button>
                  </td>
                  <td className={`${agTd} whitespace-nowrap`}>
                    {item.googleSheetId ? (<>
                      <button onClick={() => window.open(`https://docs.google.com/spreadsheets/d/${item.googleSheetId}`, "_blank")} className="text-accent-700 hover:underline">Open</button>
                      <span className="mx-1.5 text-text-tertiary">|</span>
                      <button onClick={() => { navigator.clipboard.writeText(`https://docs.google.com/spreadsheets/d/${item.googleSheetId}`); setSuccessMessage("Google Sheet URL copied."); }} className="text-accent-700 hover:underline">Copy URL</button>
                    </>) : <span className="text-text-tertiary">-</span>}
                  </td>
                  <td className={agTd}>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild><Button aria-label="More actions" variant="ghost" size="icon" className="h-8 w-8"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => router.push(`/districts/${districtId}/event-payment-links/${item.id}/members`)}><Users className="h-4 w-4 mr-2" />View Members</DropdownMenuItem>
                        <DropdownMenuItem onClick={() => router.push(`/districts/${districtId}/event-payment-links/edit?editId=${item.id}`)}><Pencil className="h-4 w-4 mr-2" />Edit Details</DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </td>
                </tr>
              ))}
            </tbody>
          </AgTable>
        )}
      </AgPage>
    </ProtectedRoute>
  );
}
