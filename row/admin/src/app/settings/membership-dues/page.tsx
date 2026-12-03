"use client";

import { confirmDialog } from "@/lib/confirm";
import { useState, useCallback, useEffect, useMemo } from "react";
import DuesDraftsCard from "@/components/dues/DuesDraftsCard";
import { duesPayPath, getMembershipDuesList, deleteMembershipDues, toggleMembershipDuesActive, createMembershipDuesGoogleSheet, deleteMembershipDuesGoogleSheet, refreshMembershipDuesSettlements, getMembershipDuesSettlementReport, bulkMembershipDuesReminderEmail } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { getCurrencySymbol } from "@/lib/currency";
import { Button } from "@/components/ui/button";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/app/settings/_ag/agUiCompat";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import AlertModal from "@/components/AlertModal";
import { AlertTriangle } from "@/components/icons";
import { Input } from "@/app/settings/_ag/agUiCompat";

import { Label } from "@/app/settings/_ag/agUiCompat";
import RotaryLoader from "@/components/RotaryLoader";
import { useRouter } from "next/navigation";
import ProtectedRoute from "@/components/ProtectedRoute";

import { appLocale } from "@/lib/appFormat";
import { ListPageSkeleton } from "@/components/row/AppKit";
import { withBase, BASE_PATH } from "@/lib/basePath";
import { AgCard, AgProgress, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { Button as BButton, ButtonLink as BButtonLink } from "@/components/base/buttons/button";
import { Select as BSelect, SelectItem as BSelectItem } from "@/components/base/select/select";
import { SearchField } from "@/components/base/search-field/search-field";
import { Switch } from "@/components/base/switch/switch";
import { Chip } from "@/components/base/badges/chip";
import { SkeletonText } from "@/components/base/skeleton/skeleton";
import { RowMenu } from "@/app/club-admin-dashboard/communication/commsUi";
import { fmtInt } from "@/components/dashboard/formatters";
import { cx } from "@/utils/cx";
import { RiAddLine, RiArrowLeftLine, RiExternalLinkLine, RiLinkM, RiPencilLine } from "@remixicon/react";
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
  currency?: string; // "INR" | "USD" — display sign only
  notifyEmail?: boolean;    // Super Admin channel flags (missing = on)
  notifyWhatsApp?: boolean;
}

export default function MembershipDuesPage() {
  const { isSuperAdmin } = useAuth();
  const router = useRouter();
  const [items, setItems] = useState<MembershipDuesItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [yearFilter, setYearFilter] = useState("");
  const [districtFilter, setDistrictFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [deleteItem, setDeleteItem] = useState<MembershipDuesItem | null>(null);
  const [creatingSheetId, setCreatingSheetId] = useState<number | null>(null);
  const [refreshingSettlementId, setRefreshingSettlementId] = useState<number | null>(null);
  const [settlementReportOpen, setSettlementReportOpen] = useState(false);
  const [settlementReportLoading, setSettlementReportLoading] = useState(false);
  const [settlementReportData, setSettlementReportData] = useState<any[]>([]);
  const [settlementCurrency, setSettlementCurrency] = useState<string | undefined>(undefined);

  // Bulk reminder
  const [bulkEmailRemarkOpen, setBulkEmailRemarkOpen] = useState(false);
  const [bulkEmailRemarkDuesId, setBulkEmailRemarkDuesId] = useState<number>(0);
  const [bulkEmailRemark, setBulkEmailRemark] = useState("");

  // Note: year/district filters are NOT sent to API — applied client-side only.
  // Sending them shrinks `items`, which collapses the year/district dropdowns
  // (they derive their options from items).
  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const data = await getMembershipDuesList({ search: search || undefined });
      setItems(data);
    } catch { setErrorMessage("Failed to load Club Dues"); }
    finally { setLoading(false); }
  }, [search]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const handleToggle = async (item: MembershipDuesItem) => {
    try {
      await toggleMembershipDuesActive(item.id);
      setSuccessMessage(`Club Dues ${item.isActive ? "deactivated" : "activated"}.`);
      fetchData();
    } catch { setErrorMessage("Failed to toggle status."); }
  };

  const handleDelete = async () => {
    if (!deleteItem) return;
    try {
      await deleteMembershipDues(deleteItem.id);
      setSuccessMessage("Club Dues deleted.");
      fetchData();
    } catch { setErrorMessage("Failed to delete."); }
    setDeleteItem(null);
  };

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

  const availableDistricts = useMemo(() => {
    const districts = new Set<string>();
    items.forEach(i => { if (i.districtNumber) districts.add(i.districtNumber); });
    return Array.from(districts).sort();
  }, [items]);

  const handleRefreshSettlements = async (id: number) => {
    setRefreshingSettlementId(id);
    try {
      await refreshMembershipDuesSettlements(id);
      setSuccessMessage("Settlements refreshed successfully.");
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to refresh settlements.");
    } finally {
      setRefreshingSettlementId(null);
    }
  };

  const handleViewSettlementReport = async (id: number) => {
    setSettlementReportLoading(true);
    setSettlementReportData([]);
    setSettlementCurrency(items.find(i => i.id === id)?.currency);
    setSettlementReportOpen(true);
    try {
      const data = await getMembershipDuesSettlementReport(id);
      setSettlementReportData(Array.isArray(data) ? data : data?.settlements || []);
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || err?.response?.data || "Failed to load settlement report.");
      setSettlementReportOpen(false);
    } finally {
      setSettlementReportLoading(false);
    }
  };

  const filtered = items.filter(i => {
    const q = search.toLowerCase();
    const matchesSearch = !q || (i.purpose || "").toLowerCase().includes(q) ||
      (i.districtNumber || "").toLowerCase().includes(q) ||
      (i.clubName || "").toLowerCase().includes(q);
    const matchesYear = !yearFilter || i.rotaryYear === yearFilter;
    const matchesDistrict = !districtFilter || i.districtNumber === districtFilter;
    const matchesStatus = statusFilter === "all" || (statusFilter === "active" && i.isActive) || (statusFilter === "inactive" && !i.isActive);
    return matchesSearch && matchesYear && matchesDistrict && matchesStatus;
  });

  if (!isSuperAdmin) {
    return (<ProtectedRoute><div className="flex flex-col items-center justify-center py-20"><h3 className="text-lg font-semibold">Access Denied</h3></div></ProtectedRoute>);
  }

  const totals = filtered.reduce((a, i) => ({ members: a.members + (i.memberCount || 0), paid: a.paid + (i.paidCount || 0), active: a.active + (i.isActive ? 1 : 0) }), { members: 0, paid: 0, active: 0 });
  const paidPct = totals.members ? Math.round((totals.paid / totals.members) * 100) : 0;

  const createSheet = async (item: MembershipDuesItem) => {
    try {
      setCreatingSheetId(item.id);
      const res = await createMembershipDuesGoogleSheet(item.id);
      item.googleSheetId = res.googleSheetId;
      setSuccessMessage("Google Sheet created successfully.");
      fetchData();
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || "Failed to create Google Sheet.");
    } finally { setCreatingSheetId(null); }
  };
  const deleteSheet = async (item: MembershipDuesItem) => {
    if (!(await confirmDialog({ message: "Delete this Google Sheet from Drive?", destructive: true }))) return;
    try {
      setCreatingSheetId(item.id);
      await deleteMembershipDuesGoogleSheet(item.id);
      setSuccessMessage("Google Sheet deleted.");
      fetchData();
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || "Failed to delete Google Sheet.");
    } finally { setCreatingSheetId(null); }
  };
  const reportUrl = (id: number) => `${window.location.origin}${BASE_PATH}/report/dues/${id}`;
  const sheetUrl = (sid: string) => `https://docs.google.com/spreadsheets/d/${sid}`;

  return (
    <ProtectedRoute>
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
        <SuccessAlert open={!!successMessage} title="Success" description={successMessage || ""} onOk={() => setSuccessMessage(null)} />
        <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />

        <AgHero
          chips={<><HeroChip>Super Admin</HeroChip><HeroChip>Payments and dues</HeroChip></>}
          title="Club Dues"
          lead="Payment links clubs send to members for their dues, with collection, settlements and reminders."
          action={<div className="flex gap-2">
            <BButtonLink href="/settings/payments-and-dues" variant="secondary" size="small" leadingIcon={RiArrowLeftLine}>Payments</BButtonLink>
            <BButtonLink href="/settings/membership-dues/create" size="small" leadingIcon={RiAddLine}>New club dues</BButtonLink>
          </div>}
        >
          <HeroTile label="Dues links" value={fmtInt(filtered.length)} sub={`${fmtInt(totals.active)} active`} />
          <HeroTile label="Members billed" value={fmtInt(totals.members)} />
          <HeroTile label="Paid" value={fmtInt(totals.paid)} sub={`${paidPct}% of billed`} />
          <HeroTile label="Unpaid" value={fmtInt(Math.max(totals.members - totals.paid, 0))} />
        </AgHero>

        <DuesDraftsCard kind="club" stepLabels={["Basic Info & Payment", "Fee Types & Amounts", "Vendor Splits", "Member List", "Images & Email"]} />

        <AgCard>
          <AgSectionHead title="All club dues" hint={loading ? "Loading" : `${fmtInt(filtered.length)} of ${fmtInt(items.length)}`} />
          <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-12">
            <div className="sm:col-span-2 lg:col-span-6"><SearchField aria-label="Search club dues" placeholder="Search title, club or district" value={search} onChange={setSearch} /></div>
            <div className="lg:col-span-2">
              <BSelect aria-label="District" selectedKey={districtFilter || "all"} onSelectionChange={(k) => setDistrictFilter(k == null || k === "all" ? "" : String(k))}>
                {[<BSelectItem key="all" id="all">All districts</BSelectItem>, ...availableDistricts.map(d => <BSelectItem key={d} id={d}>{d}</BSelectItem>)]}
              </BSelect>
            </div>
            <div className="lg:col-span-2">
              <BSelect aria-label="Rotary year" selectedKey={yearFilter || "all"} onSelectionChange={(k) => setYearFilter(k == null || k === "all" ? "" : String(k))}>
                {[<BSelectItem key="all" id="all">All years</BSelectItem>, ...availableYears.map(y => <BSelectItem key={y} id={y}>{y}</BSelectItem>)]}
              </BSelect>
            </div>
            <div className="lg:col-span-2">
              <BSelect aria-label="Status" selectedKey={statusFilter} onSelectionChange={(k) => k != null && setStatusFilter(String(k))}>
                <BSelectItem id="all">All statuses</BSelectItem>
                <BSelectItem id="active">Active</BSelectItem>
                <BSelectItem id="inactive">Inactive</BSelectItem>
              </BSelect>
            </div>
          </div>

          {loading ? (
            <SkeletonText lines={8} />
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center py-12 text-center">
              <p className="m-0 text-headline-medium text-text-primary">No club dues found</p>
              <p className="m-0 mt-1 max-w-md text-body-regular text-text-secondary">{items.length ? "Nothing matches these filters. Clear them to see every dues link." : "Create the first dues link: members get a payment page and you get collection reports."}</p>
              {!items.length && <div className="mt-4"><BButtonLink href="/settings/membership-dues/create" size="small" leadingIcon={RiAddLine}>New club dues</BButtonLink></div>}
            </div>
          ) : (
            <AgTable label="Club dues">
              <thead>
                <tr>
                  <th scope="col" className={cx(agTh, "w-12 text-end")}>#</th>
                  <th scope="col" className={agTh}>Dues</th>
                  <th scope="col" className={agTh}>Year</th>
                  <th scope="col" className={cx(agTh, "min-w-44")}>Paid</th>
                  <th scope="col" className={agTh}>Link active</th>
                  <th scope="col" className={cx(agTh, "text-end")}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((item, index) => {
                  const pct = item.memberCount ? Math.round((item.paidCount / item.memberCount) * 100) : 0;
                  const busy = creatingSheetId === item.id || refreshingSettlementId === item.id;
                  return (
                    <tr key={item.id}>
                      <td className={cx(agTd, "text-end tabular-nums text-text-tertiary")}>{index + 1}</td>
                      <td className={cx(agTd, "min-w-56")}>
                        <div className="text-body-medium text-text-primary">{item.purpose || "Untitled dues"}</div>
                        <div className="text-caption-1-regular text-text-secondary">{[item.clubName, item.districtNumber && `District ${item.districtNumber}`].filter(Boolean).join(" · ")}</div>
                      </td>
                      <td className={cx(agTd, "whitespace-nowrap tabular-nums")}>{item.rotaryYear || "–"}</td>
                      <td className={agTd}>
                        <div className="flex items-baseline justify-between gap-2 text-caption-1-regular text-text-secondary">
                          <span className="tabular-nums text-text-primary">{fmtInt(item.paidCount)} / {fmtInt(item.memberCount)}</span>
                          <span className="tabular-nums">{pct}%</span>
                        </div>
                        <div className="mt-1"><AgProgress value={pct} label={`${item.purpose || "Dues"} paid`} tone="blue" /></div>
                      </td>
                      <td className={agTd}>
                        <div className="flex items-center gap-2">
                          <Switch aria-label={`Link active: ${item.purpose || item.id}`} isSelected={item.isActive} onChange={() => handleToggle(item)} size="sm" />
                          <Chip variant="caption" color={item.isActive ? "lime" : "neutral"}>{item.isActive ? "Active" : "Off"}</Chip>
                        </div>
                      </td>
                      <td className={cx(agTd, "whitespace-nowrap")}>
                        <div className="flex items-center justify-end gap-1">
                          {busy && <RotaryLoader size="sm" />}
                          <BButton variant="ghost" size="small" iconOnly leadingIcon={RiPencilLine} aria-label="Edit" title="Edit" onClick={() => router.push(`/settings/membership-dues/create?editId=${item.id}`)} />
                          <BButton variant="ghost" size="small" iconOnly leadingIcon={RiExternalLinkLine} aria-label="View payment page" title="View payment page" onClick={() => window.open(withBase(duesPayPath(item)), "_blank")} />
                          <BButton variant="ghost" size="small" iconOnly leadingIcon={RiLinkM} aria-label="Copy payment URL" title="Copy payment URL" onClick={() => handleCopyUrl(item)} />
                          <RowMenu label={`More actions: ${item.purpose || item.id}`} items={[
                            { label: "Open dues report", onSelect: () => window.open(reportUrl(item.id), "_blank", "noopener,noreferrer") },
                            { label: "Copy report link", onSelect: () => { navigator.clipboard.writeText(reportUrl(item.id)); setSuccessMessage("Report link copied."); } },
                            { label: "Refresh settlements", onSelect: () => handleRefreshSettlements(item.id) },
                            { label: "Settlement report", onSelect: () => handleViewSettlementReport(item.id) },
                            ...(item.googleSheetId ? [
                              { label: "Open Google Sheet", onSelect: () => window.open(sheetUrl(item.googleSheetId!), "_blank") },
                              { label: "Copy Google Sheet URL", onSelect: () => { navigator.clipboard.writeText(sheetUrl(item.googleSheetId!)); setSuccessMessage("Google Sheet URL copied."); } },
                              { label: "Delete Google Sheet", onSelect: () => deleteSheet(item), danger: true },
                            ] : [{ label: "Create Google Sheet", onSelect: () => createSheet(item) }]),
                            item.notifyEmail !== false && { label: "Email reminder", onSelect: () => { setBulkEmailRemarkDuesId(item.id); setBulkEmailRemark(""); setBulkEmailRemarkOpen(true); } },
                            !item.isActive && { label: "Delete", onSelect: () => setDeleteItem(item), danger: true },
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

        <AlertModal
          open={!!deleteItem}
          icon={AlertTriangle}
          iconClassName="text-destructive"
          title="Delete Club Dues"
          description={`Are you sure you want to delete "${deleteItem?.purpose}"? This action cannot be undone.`}
          confirmLabel="Delete"
          confirmClassName="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          onConfirm={handleDelete}
          cancelLabel="Cancel"
          onCancel={() => setDeleteItem(null)}
        />


        {/* Settlement Report Dialog */}
        <Dialog open={settlementReportOpen} onOpenChange={setSettlementReportOpen}>
          <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Settlement Report</DialogTitle>
            </DialogHeader>
            {settlementReportLoading ? (
              <div className="flex justify-center py-10"><ListPageSkeleton /></div>
            ) : settlementReportData.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">No settlement data found.</p>
            ) : (
              <div className="overflow-x-auto border rounded-lg">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted">
                      <TableHead>Member</TableHead>
                      <TableHead>Order ID</TableHead>
                      <TableHead>Vendor</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>UTR</TableHead>
                      <TableHead>Settlement Time</TableHead>
                      <TableHead>Payment Source</TableHead>
                      <TableHead>Webhook</TableHead>
                      <TableHead>Order Splits</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {settlementReportData.map((s: any, idx: number) => (
                      <TableRow key={idx}>
                        <TableCell className="text-xs">{s.memberName || s.member_name || "-"}</TableCell>
                        <TableCell className="font-mono text-xs">{s.cfOrderId || s.orderId || s.order_id || "-"}</TableCell>
                        <TableCell>{s.vendorName || s.vendor_name || s.vendorId || s.vendor_id || "-"}</TableCell>
                        <TableCell className="text-right">{s.amount != null ? `${getCurrencySymbol(settlementCurrency)}${Number(s.amount).toLocaleString(appLocale(), { minimumFractionDigits: 2 })}` : "-"}</TableCell>
                        <TableCell>
                          <span className={`text-xs font-medium px-2 py-0.5 rounded ${(s.settlementStatus || s.status) === "SETTLED" || (s.settlementStatus || s.status) === "SUCCESS" ? "bg-green-100 text-green-700" : (s.settlementStatus || s.status) === "PENDING" ? "bg-yellow-100 text-yellow-700" : "bg-gray-100 text-gray-700"}`}>
                            {s.settlementStatus || s.status || "-"}
                          </span>
                        </TableCell>
                        <TableCell className="font-mono text-xs">{s.settlementUtr || s.utr || s.utrNumber || "-"}</TableCell>
                        <TableCell className="text-xs">{s.settlementTime || s.settlement_time ? new Date(s.settlementTime || s.settlement_time).toLocaleString(appLocale()) : "-"}</TableCell>
                        <TableCell className="text-xs">{s.paidSource || s.paid_source || "-"}</TableCell>
                        <TableCell className="text-center">
                          <span className={`text-xs font-medium px-2 py-0.5 rounded ${s.isWebhookReceived ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-700"}`}>
                            {s.isWebhookReceived ? "Yes" : "No"}
                          </span>
                        </TableCell>
                        <TableCell className="text-xs max-w-[200px] truncate" title={s.orderSplitsJson || s.order_splits_json || ""}>
                          {s.orderSplitsJson || s.order_splits_json || "-"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </DialogContent>
        </Dialog>

        {/* Bulk Email Reminder Remark Dialog */}
        <Dialog open={bulkEmailRemarkOpen} onOpenChange={setBulkEmailRemarkOpen}>
          <DialogContent>
            <DialogHeader><DialogTitle>Send Bulk Email Reminder</DialogTitle></DialogHeader>
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">Send email reminder to all unpaid members for applicable fee types.</p>
              <div><Label>Remark (optional)</Label><Input value={bulkEmailRemark} onChange={e => setBulkEmailRemark(e.target.value)} placeholder="Add a remark to the reminder email" /></div>
              <Button onClick={async () => {
                try {
                  await bulkMembershipDuesReminderEmail(bulkEmailRemarkDuesId, { remark: bulkEmailRemark || undefined });
                  setSuccessMessage("Email reminders sent to unpaid members!");
                  setBulkEmailRemarkOpen(false);
                  setBulkEmailRemark("");
                } catch (err: any) { setErrorMessage(err?.response?.data?.message || "Failed to send email reminders."); }
              }} className="w-full">Send Reminders</Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </ProtectedRoute>
  );
}
