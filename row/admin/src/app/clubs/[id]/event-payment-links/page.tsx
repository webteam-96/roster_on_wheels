"use client";

import { useState, useCallback, useEffect } from "react";
import { useParams } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import { getEventPaymentLinks } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { Button, Badge, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/sa/SaUi";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import { Pencil, Users, MoreHorizontal } from "@/components/icons";
import ProtectedRoute from "@/components/ProtectedRoute";
import { ListPageSkeleton } from "@/components/row/AppKit";
import { withBase, BASE_PATH } from "@/lib/basePath";
import { AgCard, AgSectionHead } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { SaBack, SaEmpty, SaSearch, SaToolbar } from "@/components/sa/SaModuleKit";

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

export default function ClubEventPaymentLinksPage() {
  const { isSuperAdmin, isAdmin } = useAuth();
  const params = useParams();
  const router = useRouter();
  const clubId = Number(params.id);
  const [items, setItems] = useState<PaymentLink[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const data = await getEventPaymentLinks({ clubId, search: search || undefined });
      setItems(data);
    } catch { setErrorMessage("Failed to load payment links"); }
    finally { setLoading(false); }
  }, [clubId, search]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const filtered = items.filter(i => {
    const q = search.toLowerCase();
    return (i.title || "").toLowerCase().includes(q);
  });

  if (!isSuperAdmin && !isAdmin) {
    return (<ProtectedRoute><div className="flex flex-col items-center justify-center py-20"><h3 className="m-0 text-headline-semibold text-text-primary">Access Denied</h3></div></ProtectedRoute>);
  }

  return (
    <ProtectedRoute>
      <div className="space-y-6">
        <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => setSuccessMessage(null)} />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />

        <SaBack href={`/clubs/${clubId}/dashboard`} />
        <AgHero
          chips={<><HeroChip>Payments</HeroChip><HeroChip>Event registration</HeroChip></>}
          title="Event Payment Links"
          lead="Registration and payment links for this club's events, with who has paid, the live report and the linked Google Sheet."
        >
          <HeroTile label="Links" value={loading ? "-" : items.length} sub={loading ? undefined : `${items.filter((i) => i.isActive).length} active`} />
          <HeroTile label="Registrations" value={loading ? "-" : items.reduce((s, i) => s + i.registrationCount, 0)} />
          <HeroTile label="Paid" value={loading ? "-" : items.reduce((s, i) => s + i.paidCount, 0)} />
          <HeroTile label="Unpaid" value={loading ? "-" : items.reduce((s, i) => s + i.unpaidCount, 0)} />
        </AgHero>

        <SaToolbar>
          <SaSearch value={search} onChange={setSearch} onSubmit={() => {}} onClear={() => setSearch("")} placeholder="Search by title" />
        </SaToolbar>

        {loading ? (
          <ListPageSkeleton />
        ) : filtered.length === 0 ? (
          <SaEmpty
            title={search ? "No payment links match your search" : "No payment links yet"}
            body={search ? `Nothing matches "${search}". Try another word or clear the search.` : "Payment links created for this club's events will be listed here with their paid and unpaid counts."}
            action={search ? <Button variant="outline" onClick={() => setSearch("")}>Clear search</Button> : undefined}
          />
        ) : (
          <AgCard>
            <AgSectionHead title="Payment links" hint={`${filtered.length} link${filtered.length === 1 ? "" : "s"}`} />
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Title</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead className="text-center">Paid</TableHead>
                  <TableHead className="text-center">Unpaid</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Created</TableHead>
                  <TableHead className="text-center">Report</TableHead>
                  <TableHead className="text-center">GoogleSheet</TableHead>
                  <TableHead className="w-[60px]">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.length === 0 ? (
                  <TableRow><TableCell colSpan={9} className="text-center text-text-tertiary py-8">No payment links found</TableCell></TableRow>
                ) : filtered.map(item => (
                  <TableRow key={item.id}>
                    <TableCell className="font-medium max-w-[200px] truncate">{item.title || "Untitled"}</TableCell>
                    <TableCell><Badge variant="outline">{item.formType === 1 ? "Standard" : "Dynamic"}</Badge></TableCell>
                    <TableCell className="text-center"><Badge variant="default">{item.paidCount}</Badge></TableCell>
                    <TableCell className="text-center"><Badge variant="secondary">{item.unpaidCount}</Badge></TableCell>
                    <TableCell><Badge variant={item.isActive ? "default" : "secondary"}>{item.isActive ? "Active" : "Inactive"}</Badge></TableCell>
                    <TableCell className="text-sm text-text-tertiary">{new Date(item.createdDate).toLocaleDateString()}</TableCell>

                    {/* Report */}
                    <TableCell className="text-center">
                      <div className="flex items-center justify-center gap-1">
                        <button onClick={() => window.open(withBase(`/report/${item.id}`), "_blank")}
                          className="text-sm text-accent-600 hover:underline">View</button>
                        <span className="text-text-tertiary">|</span>
                        <button onClick={() => { navigator.clipboard.writeText(`${window.location.origin}${BASE_PATH}/report/${item.id}`); setSuccessMessage("Report link copied."); }}
                          className="text-sm text-accent-600 hover:underline">Copy</button>
                      </div>
                    </TableCell>

                    {/* GoogleSheet */}
                    <TableCell className="text-center">
                      {item.googleSheetId ? (
                        <div className="flex flex-col items-center gap-0.5 text-sm">
                          <button onClick={() => window.open(`https://docs.google.com/spreadsheets/d/${item.googleSheetId}`, "_blank")}
                            className="text-accent-600 hover:underline">Open</button>
                          <button onClick={() => { navigator.clipboard.writeText(`https://docs.google.com/spreadsheets/d/${item.googleSheetId}`); setSuccessMessage("Google Sheet URL copied."); }}
                            className="text-accent-600 hover:underline">Copy URL</button>
                        </div>
                      ) : (
                        <span className="text-text-tertiary">&mdash;</span>
                      )}
                    </TableCell>

                    <TableCell>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild><Button variant="ghost" size="icon"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => router.push(`/clubs/${clubId}/event-payment-links/${item.id}/members`)}><Users className="h-4 w-4 mr-2" />View Members</DropdownMenuItem>
                          <DropdownMenuItem onClick={() => router.push(`/clubs/${clubId}/event-payment-links/edit?editId=${item.id}`)}><Pencil className="h-4 w-4 mr-2" />Edit Details</DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </AgCard>
        )}
      </div>
    </ProtectedRoute>
  );
}
