"use client";

import { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import { getMonthlyReportYears, getMonthlyReportMonths, getClub, getMonthlyReportPreview } from "@/services/api";
import { downloadCmrFile } from "@/lib/cmrFileDownload";
import CmrDownloadProgress from "@/components/cmr/CmrDownloadProgress";

const NEW_CMR_FILES = true;   // the new Design B PDF / Word (RIZones 2026-11-13)
import { MonthlyReportListItem, ReportYear } from "@/types/clubMonthlyReport";
import { Button, Card, CardContent, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, Badge } from "@/components/sa/SaUi";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Plus, Pencil, Calendar, CheckCircle2, Clock, Download, FileText, FileSpreadsheet } from "@/components/icons";
import ErrorAlert from "@/components/ErrorAlert";
import ProtectedRoute from "@/components/ProtectedRoute";
import { downloadPDF, downloadWord } from "@/utils/reportDownload";
import { ListPageSkeleton } from "@/components/row/AppKit";
import { AG, AgProgress } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { SaBack, SaEmpty, SaToolbar } from "@/components/sa/SaModuleKit";

export default function ClubMonthlyReportPage() {
  const params = useParams();
  const router = useRouter();
  const clubId = Number(params.id);

  const [clubName, setClubName] = useState("");
  const [years, setYears] = useState<ReportYear[]>([]);
  const [selectedYearId, setSelectedYearId] = useState<number | null>(null);
  const [months, setMonths] = useState<MonthlyReportListItem[]>([]);
  const [loadingYears, setLoadingYears] = useState(true);
  const [loadingMonths, setLoadingMonths] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [downloadingMonth, setDownloadingMonth] = useState<number | null>(null);

  const handleDownload = async (month: number, format: "pdf" | "word") => {
    if (!selectedYearId) return;
    try {
      setDownloadingMonth(month);
      // NEW Design B PDF / new Word, same as everywhere else (user 2026-11-13). The old calls below are kept, not used.
      if (NEW_CMR_FILES) { await downloadCmrFile(clubId, selectedYearId, month, format); return; }
      const preview = await getMonthlyReportPreview(clubId, selectedYearId, month);
      if (format === "pdf") {
        downloadPDF(preview);
      } else {
        await downloadWord(preview);
      }
    } catch (err: unknown) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const respData = (err as any)?.response?.data;
      const msg = respData?.message || respData?.detail || respData?.title || (err instanceof Error ? err.message : "Failed to download report.");
      setErrorMessage(msg);
    } finally {
      setDownloadingMonth(null);
    }
  };

  // Fetch years on mount
  useEffect(() => {
    async function fetchYears() {
      setLoadingYears(true);
      try {
        const club = await getClub(clubId);
        setClubName(club.clubName);
        const data = await getMonthlyReportYears(clubId);
        setYears(data);
        // Default to current year, or first year if none is current
        const currentYear = data.find((y) => y.isCurrent);
        if (currentYear) {
          setSelectedYearId(currentYear.id);
        } else if (data.length > 0) {
          setSelectedYearId(data[0].id);
        }
      } catch (err: unknown) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const respData = (err as any)?.response?.data;
        setErrorMessage(respData?.message || respData?.detail || respData?.title || (err instanceof Error ? err.message : "Failed to load report years."));
      } finally {
        setLoadingYears(false);
      }
    }
    fetchYears();
  }, [clubId]);

  // Fetch months when year changes
  useEffect(() => {
    if (selectedYearId === null) return;

    async function fetchMonths() {
      setLoadingMonths(true);
      try {
        const data = await getMonthlyReportMonths(clubId, selectedYearId!);
        setMonths(data);
      } catch (err: unknown) {
        setMonths([]);
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const respData = (err as any)?.response?.data;
        setErrorMessage(respData?.message || respData?.detail || respData?.title || (err instanceof Error ? err.message : "Failed to load report months."));
      } finally {
        setLoadingMonths(false);
      }
    }
    fetchMonths();
  }, [clubId, selectedYearId]);

  const selectedYear = years.find((y) => y.id === selectedYearId);
  const isLoading = loadingYears || loadingMonths;

  const createdCount = months.filter((m) => m.isCreated).length;
  const uploadedCount = months.filter((m) => m.isUploadedToDistrict).length;

  return (
    <ProtectedRoute>
      <div className="flex flex-col gap-5">
        <SaBack href={`/clubs/${clubId}/dashboard`} />
        <AgHero
          chips={<>{selectedYear && <HeroChip dot={AG.gold}>RY {selectedYear.yearLabel}</HeroChip>}<HeroChip>{clubName || "Club"}</HeroChip></>}
          title="Club Monthly Reports"
          lead="One report per month of the Rotary year. Create it, edit it until it is uploaded to the district, then download it as PDF or Word."
        >
          <HeroTile label="Months open" value={isLoading ? "-" : months.length} sub="So far this year" />
          <HeroTile label="Reports created" value={isLoading ? "-" : createdCount} sub={months.length ? `${Math.round((createdCount / months.length) * 100)}% of months` : undefined} />
          <HeroTile label="Uploaded to district" value={isLoading ? "-" : uploadedCount} />
          <HeroTile label="Still to create" value={isLoading ? "-" : months.length - createdCount} />
        </AgHero>

        {!loadingYears && years.length > 0 && (
          <SaToolbar
            end={months.length > 0 ? (
              <div className="flex min-w-[220px] flex-col gap-1.5">
                <span className="text-caption-1-medium text-text-secondary tabular-nums">{createdCount} of {months.length} months created</span>
                <AgProgress value={months.length ? (createdCount / months.length) * 100 : 0} label="Reports created this year" />
              </div>
            ) : undefined}
          >
            <Select label="Rotary year" value={selectedYearId?.toString() || ""} onValueChange={(v) => setSelectedYearId(Number(v))}>
              <SelectTrigger className="w-full sm:w-[200px]" aria-label="Rotary year"><SelectValue placeholder="Select Year" /></SelectTrigger>
              <SelectContent>
                {years.map((year) => (
                  <SelectItem key={year.id} value={year.id.toString()}>{`${year.yearLabel}${year.isCurrent ? " (Current)" : ""}`}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </SaToolbar>
        )}

        {isLoading && <ListPageSkeleton />}

        {!isLoading && months.length === 0 && (
          <SaEmpty
            icon={Calendar}
            title="No months available"
            body={years.length === 0 ? "No Rotary years have been configured yet. Months appear here once the year is set up." : "No report months found for the selected year. Each month opens here as the year goes on."}
          />
        )}

        {/* Table */}
        {!isLoading && months.length > 0 && (
          <Card className="overflow-hidden rounded-2lg">
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow className="bg-background-secondary-default hover:bg-background-secondary-default">
                    <TableHead className="w-12 text-body-medium font-normal text-text-tertiary whitespace-nowrap">
                      S.No.
                    </TableHead>
                    <TableHead className="text-body-medium font-normal text-text-tertiary whitespace-nowrap">
                      Month
                    </TableHead>
                    <TableHead className="text-body-medium font-normal text-text-tertiary whitespace-nowrap text-center">
                      Status
                    </TableHead>
                    <TableHead className="text-body-medium font-normal text-text-tertiary whitespace-nowrap text-center">
                      Actions
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {months.map((item, index) => (
                    <TableRow key={item.month}>
                      <TableCell className="font-medium">
                        {index + 1}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap items-center gap-2">
                          <Calendar className="h-4 w-4 text-text-tertiary" />
                          <span className="font-medium">{item.monthName}</span>
                        </div>
                      </TableCell>
                      <TableCell className="text-center">
                        <div className="flex items-center justify-center gap-2 flex-wrap">
                          {item.isCreated ? (
                            <Badge variant="default" className="bg-status-lime-background text-status-lime-text">
                              <CheckCircle2 className="mr-1 h-3 w-3" />
                              Created
                            </Badge>
                          ) : (
                            <Badge variant="secondary">
                              <Clock className="mr-1 h-3 w-3" />
                              Pending
                            </Badge>
                          )}
                          {item.isUploadedToDistrict && (
                            <Badge variant="default" className="bg-status-blue-background text-status-blue-text">
                              Uploaded to District
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-center">
                        <div className="flex items-center justify-center gap-2">
                          {item.isCreated ? (
                            <>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                  router.push(
                                    `/clubs/${clubId}/club-monthly-report/${selectedYearId}/${item.month}`
                                  )
                                }
                              >
                                <Pencil className="mr-2 h-4 w-4" />
                                Edit
                              </Button>
                              {/* Download only after the report is uploaded to district — an
                                  in-progress report is still live/unfrozen, so we don't hand out
                                  a not-yet-submitted copy. */}
                              {item.isUploadedToDistrict && (
                                <DropdownMenu>
                                  <DropdownMenuTrigger asChild>
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      disabled={downloadingMonth === item.month}
                                    >
                                      {downloadingMonth === item.month ? <CmrDownloadProgress /> : <><Download className="mr-2 h-4 w-4" />Download</>}
                                    </Button>
                                  </DropdownMenuTrigger>
                                  <DropdownMenuContent>
                                    <DropdownMenuItem onClick={() => handleDownload(item.month, "pdf")}>
                                      <FileText className="mr-2 h-4 w-4 text-text-error-primary" />
                                      Download PDF
                                    </DropdownMenuItem>
                                    <DropdownMenuItem onClick={() => handleDownload(item.month, "word")}>
                                      <FileSpreadsheet className="mr-2 h-4 w-4 text-status-blue-text" />
                                      Download Word
                                    </DropdownMenuItem>
                                  </DropdownMenuContent>
                                </DropdownMenu>
                              )}
                            </>
                          ) : (
                            <Button
                              size="sm"
                              onClick={() =>
                                router.push(
                                  `/clubs/${clubId}/club-monthly-report/${selectedYearId}/${item.month}`
                                )
                              }
                            >
                              <Plus className="mr-2 h-4 w-4" />
                              Create
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )}

        <ErrorAlert
          open={!!errorMessage}
          title="Error"
          description={errorMessage || ""}
          onOk={() => setErrorMessage(null)}
        />
      </div>
    </ProtectedRoute>
  );
}
