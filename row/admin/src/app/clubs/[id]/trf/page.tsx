"use client";

import { moneyText } from "@/lib/money";
import { confirmDialog } from "@/lib/confirm";
import { useState, useEffect, useCallback } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import { TrfFund, TrfContribution } from "@/types/trfContribution";
import { ReportYear } from "@/types/clubMonthlyReport";
import {
  getClub,
  getTrfYears,
  getTrfFunds,
  getTrfContributions,
  createTrfContribution,
  updateTrfContribution,
  deleteTrfContribution,
} from "@/services/api";
import { useFeatureLoadedOn } from "@/components/FeatureGate";
import { Button, Input, Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/sa/SaUi";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import RotaryLoader from "@/components/RotaryLoader";
import ErrorAlert from "@/components/ErrorAlert";
import SuccessAlert from "@/components/SuccessAlert";
import ProtectedRoute from "@/components/ProtectedRoute";

import { appLocale } from "@/lib/appFormat";
import { ListPageSkeleton } from "@/components/row/AppKit";
import { Button as BButton } from "@/components/base/buttons/button";
import { Chip } from "@/components/base/badges/chip";
import { RiAddLine } from "@remixicon/react";
import { AG, AgCard, AgProgress, AgSectionHead, agTd, agTh } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { SaBack, SaEmpty, SaPager, SaRowActions, SaSearch, SaTableCard, SaToolbar } from "@/components/sa/SaModuleKit";
import { cx } from "@/utils/cx";
interface TrfFormData {
  trfDate: string;
  donorName: string;
  amountUSD: number;
  fundId: number;
  otherFundName: string;
}

const emptyForm: TrfFormData = {
  trfDate: "",
  donorName: "",
  amountUSD: 0,
  fundId: 0,
  otherFundName: "",
};

export default function TrfContributionPage() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const clubId = Number(params.id);
  const fromParam = searchParams.get("from");
  const yearIdParam = searchParams.get("yearId");
  const monthParam = searchParams.get("month");
  // True only when CMR drove us here AND we have both year + month context.
  const isFromCmrMonth = fromParam === "cmr" && !!yearIdParam && !!monthParam;

  const [clubName, setClubName] = useState("");
  const [years, setYears] = useState<ReportYear[]>([]);
  const cmrOn = useFeatureLoadedOn("club_monthly_report");
  const [selectedYearId, setSelectedYearId] = useState<number | null>(null);
  const [funds, setFunds] = useState<TrfFund[]>([]);
  const [contributions, setContributions] = useState<TrfContribution[]>([]);
  const [loading, setLoading] = useState(true);
  const [tableLoading, setTableLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Pagination — client-side, since data is already year-scoped (typically small).
  const PAGE_SIZE = 20;
  const [currentPage, setCurrentPage] = useState(1);

  // Dialog state
  const [searchQuery, setSearchQuery] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<TrfFormData>({ ...emptyForm });

  const isFrozenYear = fromParam === "cmr" && !!yearIdParam;

  // Determine back URL. When CMR sent us a month too, the back/redirect target is the
  // specific month wizard with ?step=trf so the wizard opens on the TRF tab (not Meetings).
  const backUrl = isFromCmrMonth
    ? `/clubs/${clubId}/club-monthly-report/${yearIdParam}/${monthParam}?step=trf`
    : fromParam === "cmr"
      ? `/clubs/${clubId}/club-monthly-report`
      : `/clubs/${clubId}/dashboard`;

  // Lock the TRF date to the CMR month when isFromCmrMonth. yearLabel is "YYYY-YY"; calendar
  // year for the locked month = startYear when month >= 7 (Jul-Dec), else startYear + 1.
  const lockedMonth = isFromCmrMonth ? Number(monthParam) : null;
  const yearObj = years.find((y) => y.id === Number(yearIdParam));
  const lockedCalendarYear = (() => {
    if (!lockedMonth || !yearObj?.yearLabel) return null;
    const startYear = Number(yearObj.yearLabel.split("-")[0]);
    if (!Number.isFinite(startYear)) return null;
    return lockedMonth >= 7 ? startYear : startYear + 1;
  })();
  const pad2 = (n: number) => n.toString().padStart(2, "0");
  const lockedMinIso =
    lockedMonth && lockedCalendarYear
      ? `${lockedCalendarYear}-${pad2(lockedMonth)}-01T00:00`
      : undefined;
  const lockedMaxIso = (() => {
    if (!lockedMonth || !lockedCalendarYear) return undefined;
    // Last day of the locked month: day 0 of (month+1) in JS Date.
    const lastDay = new Date(lockedCalendarYear, lockedMonth, 0).getDate();
    return `${lockedCalendarYear}-${pad2(lockedMonth)}-${pad2(lastDay)}T23:59`;
  })();

  // Load initial data
  useEffect(() => {
    async function init() {
      setLoading(true);
      try {
        const [club, yearsData, fundsData] = await Promise.all([
          getClub(clubId),
          getTrfYears(clubId, cmrOn),
          getTrfFunds(clubId),
        ]);
        setClubName(club.clubName);
        setYears(yearsData);
        setFunds(fundsData.filter((f) => f.isActive));

        if (yearIdParam && yearsData.some((y) => y.id === Number(yearIdParam))) {
          setSelectedYearId(Number(yearIdParam));
        } else {
          const currentYear = yearsData.find((y) => y.isCurrent);
          if (currentYear) {
            setSelectedYearId(currentYear.id);
          } else if (yearsData.length > 0) {
            setSelectedYearId(yearsData[0].id);
          }
        }
      } catch (err: unknown) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const respData = (err as any)?.response?.data;
        setErrorMessage(
          respData?.message ||
            respData?.detail ||
            respData?.title ||
            (err instanceof Error ? err.message : "Failed to load data.")
        );
      } finally {
        setLoading(false);
      }
    }
    init();
  }, [clubId, yearIdParam, cmrOn]);

  // Load contributions when year changes
  const loadContributions = useCallback(async () => {
    if (!selectedYearId) return;
    setTableLoading(true);
    try {
      const data = await getTrfContributions(clubId, selectedYearId);
      setContributions(data);
    } catch (err: unknown) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const respData = (err as any)?.response?.data;
      setErrorMessage(
        respData?.message ||
          (err instanceof Error ? err.message : "Failed to load contributions")
      );
    } finally {
      setTableLoading(false);
    }
  }, [clubId, selectedYearId]);

  useEffect(() => {
    if (selectedYearId) {
      loadContributions();
    }
  }, [selectedYearId, loadContributions]);

  const formatDate = (dateStr: string | null) => {
    if (!dateStr) return "-";
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString(appLocale(), {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
    } catch {
      return dateStr;
    }
  };

  const getSelectedFund = (fundId: number) => funds.find((f) => f.id === fundId);

  const openAddDialog = () => {
    setEditingId(null);
    // From CMR: prefill with the locked month's first day at midnight so the date input opens
    // already inside the allowed range; user can only nudge the day within Min/Max bounds.
    setForm({ ...emptyForm, trfDate: lockedMinIso || "" });
    setDialogOpen(true);
  };

  const openEditDialog = (entry: TrfContribution) => {
    setEditingId(entry.id);
    setForm({
      trfDate: entry.trfDate ? entry.trfDate.slice(0, 16) : "",
      donorName: entry.donorName,
      amountUSD: entry.amountUSD,
      fundId: entry.fundId,
      otherFundName: entry.otherFundName || "",
    });
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!form.trfDate) {
      setErrorMessage("Date & Time is required");
      return;
    }
    // Defensive bounds check — browser min/max can be bypassed by paste / direct input.
    if (isFromCmrMonth && lockedMinIso && lockedMaxIso) {
      if (form.trfDate < lockedMinIso || form.trfDate > lockedMaxIso) {
        setErrorMessage("Date must be within the monthly report's month.");
        return;
      }
    }
    if (!form.donorName.trim()) {
      setErrorMessage("Name is required");
      return;
    }
    if (form.donorName.length > 200) {
      setErrorMessage("Name must be 200 characters or less");
      return;
    }
    if (form.amountUSD < 0) {
      setErrorMessage("Amount must be 0 or greater");
      return;
    }
    if (!form.fundId) {
      setErrorMessage("Fund Type is required");
      return;
    }

    const selectedFund = getSelectedFund(form.fundId);
    if (
      selectedFund?.fundName === "Others" &&
      !form.otherFundName?.trim()
    ) {
      setErrorMessage("Please specify the fund name");
      return;
    }

    setSaving(true);
    try {
      const otherName =
        selectedFund?.fundName === "Others" ? form.otherFundName : null;

      if (editingId) {
        await updateTrfContribution(clubId, editingId, {
          trfDate: form.trfDate,
          donorName: form.donorName.trim(),
          amountUSD: form.amountUSD,
          fundId: form.fundId,
          otherFundName: otherName,
        });
        setSuccessMessage("Contribution updated successfully");
      } else {
        if (!selectedYearId) return;
        await createTrfContribution(clubId, {
          yearId: selectedYearId,
          trfDate: form.trfDate,
          donorName: form.donorName.trim(),
          amountUSD: form.amountUSD,
          fundId: form.fundId,
          otherFundName: otherName,
        });
        setSuccessMessage("Contribution added successfully");
      }
      setDialogOpen(false);
      // From CMR month: send the user back to the same CMR wizard step so they don't have
      // to navigate manually. Normal Club → TRF flow stays on the TRF page as before.
      if (isFromCmrMonth) {
        router.push(backUrl);
        return;
      }
      await loadContributions();
    } catch (err: unknown) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const respData = (err as any)?.response?.data;
      setErrorMessage(
        respData?.message ||
          (err instanceof Error ? err.message : "Failed to save contribution")
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (trfId: number) => {
    if (!(await confirmDialog({ message: "Are you sure you want to delete this TRF contribution?", destructive: true })))
      return;
    try {
      setDeletingId(trfId);
      await deleteTrfContribution(clubId, trfId);
      setContributions((prev) => prev.filter((c) => c.id !== trfId));
      setSuccessMessage("Contribution deleted successfully");
    } catch (err: unknown) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const respData = (err as any)?.response?.data;
      setErrorMessage(
        respData?.message ||
          (err instanceof Error ? err.message : "Failed to delete contribution")
      );
    } finally {
      setDeletingId(null);
    }
  };

  const filteredContributions = contributions.filter((entry) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      (entry.donorName || "").toLowerCase().includes(q) ||
      (entry.fundType || "").toLowerCase().includes(q) ||
      String(entry.amountUSD).includes(q) ||
      (entry.trfDate ? formatDate(entry.trfDate).toLowerCase().includes(q) : false)
    );
  });

  const totalAmount = contributions.reduce((sum, c) => sum + c.amountUSD, 0);

  // Reset to page 1 whenever the filtered set changes (search edit / year change).
  // Without this, after filtering you might land on a non-existent page.
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, selectedYearId]);

  const totalPages = Math.max(1, Math.ceil(filteredContributions.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const pageStart = (safePage - 1) * PAGE_SIZE;
  const paginatedContributions = filteredContributions.slice(pageStart, pageStart + PAGE_SIZE);

  const fundLabel = (e: TrfContribution) => (e.fundType === "Others" ? e.otherFundName || "Others" : e.fundType);
  const byFund = Object.entries(
    contributions.reduce<Record<string, number>>((acc, c) => { const k = fundLabel(c) || "Other"; acc[k] = (acc[k] || 0) + c.amountUSD; return acc; }, {}),
  ).sort((a, b) => b[1] - a[1]);
  const donors = new Set(contributions.map((c) => (c.donorName || "").trim().toLowerCase()).filter(Boolean)).size;
  const yearLabel = years.find((y) => y.id === selectedYearId)?.yearLabel;
  const usd = (n: number) => `$${n.toLocaleString()}`;

  return (
    <ProtectedRoute>
      <div className="flex flex-col gap-5">
        <SaBack href={backUrl} label={isFromCmrMonth ? "Back to monthly report" : "Back to club"} />
        <AgHero
          chips={<>{yearLabel && <HeroChip dot={AG.gold}>RY {yearLabel}</HeroChip>}<HeroChip>{clubName || "Club"}</HeroChip>{isFrozenYear && <HeroChip>Year locked by report</HeroChip>}</>}
          title="TRF Contributions"
          lead="Gifts the club and its members made to The Rotary Foundation in the selected Rotary year, in US dollars."
          action={!loading && selectedYearId ? <BButton variant="secondary" leadingIcon={RiAddLine} onClick={openAddDialog}>Add contribution</BButton> : undefined}
        >
          <HeroTile label="Total given" value={loading ? "-" : usd(totalAmount)} sub="USD, this year" />
          <HeroTile label="Contributions" value={loading ? "-" : contributions.length} />
          <HeroTile label="Donors" value={loading ? "-" : donors} sub="Distinct names" />
          <HeroTile label="Top fund" value={loading ? "-" : byFund[0]?.[0] ?? "-"} sub={byFund[0] ? usd(byFund[0][1]) : undefined} />
        </AgHero>

        {!loading && years.length > 0 && (
          <SaToolbar>
            <Select label="Rotary year" value={selectedYearId?.toString() || ""} onValueChange={(v) => setSelectedYearId(Number(v))} disabled={isFrozenYear}>
              <SelectTrigger className="w-full sm:w-[200px]" aria-label="Rotary year"><SelectValue placeholder="Select Year" /></SelectTrigger>
              <SelectContent>
                {years.map((year) => (
                  <SelectItem key={year.id} value={year.id.toString()}>{`${year.yearLabel}${year.isCurrent ? " (Current)" : ""}`}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {contributions.length > 0 && !tableLoading && (
              <SaSearch value={searchQuery} onChange={setSearchQuery} onSubmit={() => {}} onClear={() => setSearchQuery("")} placeholder="Donor, fund type or amount" />
            )}
          </SaToolbar>
        )}

        {(loading || tableLoading) && <ListPageSkeleton />}

        {!loading && !tableLoading && selectedYearId && contributions.length === 0 && (
          <SaEmpty
            title="No TRF contributions this year"
            body={`Contributions to The Rotary Foundation for ${yearLabel ?? "this year"} will be listed here with donor, fund and amount, and counted in the club monthly report.`}
            action={<BButton leadingIcon={RiAddLine} onClick={openAddDialog}>Add the first contribution</BButton>}
          />
        )}

        {!loading && !tableLoading && filteredContributions.length === 0 && contributions.length > 0 && searchQuery && (
          <SaEmpty title="No results found" body={`No contributions match "${searchQuery}".`} action={<BButton variant="secondary" onClick={() => setSearchQuery("")}>Clear search</BButton>} />
        )}

        {!loading && !tableLoading && selectedYearId && filteredContributions.length > 0 && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="min-w-0 lg:col-span-8">
              <SaTableCard
                title="Contributions"
                hint={`${filteredContributions.length} of ${contributions.length}, total ${usd(totalAmount)} USD`}
                label="TRF contributions"
                footer={totalPages > 1 ? <SaPager page={safePage} pageSize={PAGE_SIZE} totalCount={filteredContributions.length} onChange={setCurrentPage} /> : undefined}
              >
                <thead>
                  <tr>
                    <th scope="col" className={cx(agTh, "w-12 text-end")}>#</th>
                    <th scope="col" className={agTh}>Date</th>
                    <th scope="col" className={agTh}>Donor</th>
                    <th scope="col" className={agTh}>Fund</th>
                    <th scope="col" className={cx(agTh, "text-end")}>Amount (USD)</th>
                    <th scope="col" className={agTh}><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedContributions.map((entry, index) => (
                    <tr key={entry.id}>
                      <td className={cx(agTd, "text-end tabular-nums text-text-tertiary")}>{pageStart + index + 1}</td>
                      <td className={cx(agTd, "whitespace-nowrap")}>{formatDate(entry.trfDate)}</td>
                      <td className={cx(agTd, "text-body-semibold")}>{entry.donorName}</td>
                      <td className={agTd}><Chip variant="subtle" color="neutral">{fundLabel(entry)}</Chip></td>
                      <td className={cx(agTd, "text-end tabular-nums")}>{usd(entry.amountUSD)}</td>
                      <td className={agTd}>
                        {deletingId === entry.id ? <div className="flex justify-end"><RotaryLoader size="sm" /></div> : (
                          <SaRowActions name={entry.donorName || "contribution"} onEdit={() => openEditDialog(entry)} onDelete={() => handleDelete(entry.id)} />
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </SaTableCard>
            </div>
            <AgCard className="lg:col-span-4">
              <AgSectionHead title="By fund" hint={`Share of ${usd(totalAmount)} USD`} />
              <ul className="m-0 flex list-none flex-col gap-4 p-0">
                {byFund.map(([name, amt]) => (
                  <li key={name} className="flex flex-col gap-1.5">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="min-w-0 truncate text-body-medium text-text-primary">{name}</span>
                      <span className="text-body-medium tabular-nums text-text-secondary">{usd(amt)}</span>
                    </div>
                    <AgProgress value={totalAmount ? (amt / totalAmount) * 100 : 0} label={`${name} share`} />
                  </li>
                ))}
              </ul>
            </AgCard>
          </div>
        )}

        {/* Add/Edit Dialog */}
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogContent className="sm:max-w-2xl">
            <DialogHeader>
              <DialogTitle>
                {editingId ? "Edit Contribution" : "Add Contribution"}
              </DialogTitle>
            </DialogHeader>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="trfDate">
                  Date & Time <span className="text-text-error-primary">*</span>
                </Label>
                <Input
                  id="trfDate"
                  type="datetime-local"
                  value={form.trfDate}
                  min={lockedMinIso}
                  max={lockedMaxIso}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, trfDate: e.target.value }))
                  }
                />
                {isFromCmrMonth && lockedCalendarYear && lockedMonth && (
                  <p className="text-xs text-text-tertiary mt-1">
                    Locked to {[
                      "", "January", "February", "March", "April", "May", "June",
                      "July", "August", "September", "October", "November", "December",
                    ][lockedMonth]} {lockedCalendarYear} (from monthly report)
                  </p>
                )}
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="donorName">
                  Name <span className="text-text-error-primary">*</span>
                </Label>
                <Input
                  id="donorName"
                  type="text"
                  maxLength={200}
                  value={form.donorName}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, donorName: e.target.value }))
                  }
                  placeholder="Enter donor name"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="amountUSD">
                  Amount USD <span className="text-text-error-primary">*</span>
                </Label>
                <Input
                  id="amountUSD"
                  type="number"
                  min={0}
                  step="0.01"
                  value={form.amountUSD}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      amountUSD: parseFloat(moneyText(e.target.value)) || 0,
                    }))
                  }
                  placeholder="0.00"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="fundType">
                  Fund Type <span className="text-text-error-primary">*</span>
                </Label>
                <Select
                  value={form.fundId ? form.fundId.toString() : ""}
                  onValueChange={(value) => {
                    const fId = Number(value);
                    const fund = getSelectedFund(fId);
                    setForm((prev) => ({
                      ...prev,
                      fundId: fId,
                      otherFundName:
                        fund?.fundName !== "Others" ? "" : prev.otherFundName,
                    }));
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select fund type" />
                  </SelectTrigger>
                  <SelectContent>
                    {funds.map((f) => (
                      <SelectItem key={f.id} value={f.id.toString()}>
                        {f.fundName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {getSelectedFund(form.fundId)?.fundName === "Others" && (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="otherFundName">
                    Fund Name <span className="text-text-error-primary">*</span>
                  </Label>
                  <Input
                    id="otherFundName"
                    type="text"
                    value={form.otherFundName}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        otherFundName: e.target.value,
                      }))
                    }
                    placeholder="Enter fund name"
                  />
                </div>
              )}
            </div>
            <DialogFooter className="flex-row justify-end">
              <Button variant="outline" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button onClick={handleSave} disabled={saving}>
                {saving ? (
                  <RotaryLoader size="sm" />
                ) : editingId ? (
                  "Update"
                ) : (
                  "Add"
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Alerts */}
        <ErrorAlert
          open={!!errorMessage}
          title="Error"
          description={errorMessage || ""}
          onOk={() => setErrorMessage(null)}
        />
        <SuccessAlert
          open={!!successMessage}
          title="Success"
          description={successMessage || ""}
          onOk={() => setSuccessMessage(null)}
        />
      </div>
    </ProtectedRoute>
  );
}
