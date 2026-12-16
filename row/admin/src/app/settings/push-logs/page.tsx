"use client";

import { startTransition, useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import SuccessAlert from "@/components/SuccessAlert";
import ErrorAlert from "@/components/ErrorAlert";
import ProtectedRoute from "@/components/ProtectedRoute";
import { useAuth } from "@/contexts/AuthContext";
import { getRecentPushLogs, getPushRecipients, getStuckPushes, sendPushNow } from "@/services/api";
import { fmtInt } from "@/components/dashboard/formatters";
import { AgCard, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import AgTabSwap from "@/components/ag/AgTabSwap";
import HeroTabs from "@/components/ag/HeroTabs";
import { APP_TABS } from "@/components/superadmin/superAdminNav";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { Chip } from "@/components/base/badges/chip";
import { Button } from "@/components/base/buttons/button";
import { Select, SelectItem } from "@/components/base/select/select";
import { SkeletonText } from "@/components/base/skeleton/skeleton";
import { Spinner } from "@/components/base/spinner/spinner";
import { Tab, TabList, TabPanel, Tabs } from "@/components/base/tabs/tabs";
import { RiEyeLine, RiRefreshLine, RiSendPlaneLine } from "@remixicon/react";
import { cx } from "@/utils/cx";

const scopeOf = (row: any) => (row.districtId ? `District ${row.districtId}` : `Club ${row.clubId}`);
const when = (d: string | null | undefined) => (d ? new Date(d).toLocaleString() : "–");

export default function PushLogsPage() {
  const { isSuperAdmin } = useAuth();
  const [recent, setRecent] = useState<any[]>([]);
  const [stuck, setStuck] = useState<any[]>([]);
  const [filterType, setFilterType] = useState<string>("all");
  const [loading, setLoading] = useState(true);
  const [success, setSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [recipientsTarget, setRecipientsTarget] = useState<any | null>(null);
  const [recipientRows, setRecipientRows] = useState<any[]>([]);
  const [loadingRecipients, setLoadingRecipients] = useState(false);
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [tab, setTab] = useState("recent");

  const reload = async () => {
    setLoading(true);
    try {
      const [r, s] = await Promise.all([
        getRecentPushLogs({ type: filterType === "all" ? undefined : filterType }),
        getStuckPushes(),
      ]);
      setRecent(Array.isArray(r) ? r : []);
      setStuck(Array.isArray(s) ? s : []);
    } catch (e: any) {
      setError(e?.response?.data?.message || "Failed to load push logs");
    } finally { setLoading(false); }
  };

  useEffect(() => { if (isSuperAdmin) reload(); /* eslint-disable-next-line */ }, [isSuperAdmin, filterType]);

  const openRecipients = async (row: any) => {
    setRecipientsTarget(row);
    setRecipientRows([]);
    setLoadingRecipients(true);
    try {
      const rows = await getPushRecipients(row.type, row.entityId, !!row.isReminder, row.reminderId);
      setRecipientRows(Array.isArray(rows) ? rows : []);
    } catch (e: any) {
      setError(e?.response?.data?.message || "Failed to load recipients");
    } finally { setLoadingRecipients(false); }
  };

  const onSendNow = async (row: any) => {
    const key = `${row.type}-${row.entityId}`;
    setSendingId(key);
    try {
      const r = await sendPushNow(row.type, row.entityId);
      setSuccess(r?.message || "Queued");
      // Refresh after a brief delay so the user sees the queued state
      setTimeout(() => reload(), 2000);
    } catch (e: any) {
      setError(e?.response?.data?.message || "Failed to queue push");
    } finally { setSendingId(null); }
  };

  if (!isSuperAdmin) {
    return (
      <ProtectedRoute>
        <AgCard className="flex flex-col items-center py-14 text-center">
          <h2 className="m-0 text-headline-semibold text-text-primary">Access denied</h2>
        </AgCard>
      </ProtectedRoute>
    );
  }

  const sentAll = recent.reduce((n, r) => n + (r.totalSent || 0), 0);
  const failedAll = recent.reduce((n, r) => n + (r.totalFailed || 0), 0);

  return (
    <ProtectedRoute>
      <div className="flex flex-col gap-6">
        <AgHero
          tabs={<HeroTabs tabs={APP_TABS} label="Mobile app" />}
          swapKey="push-logs"
          chips={<><HeroChip>Last 5 days</HeroChip><HeroChip>Older logs deleted daily at 04:00</HeroChip></>}
          title="Push Notification Logs"
          lead="Announcements, events, documents and surveys pushed to the app, and who received them."
        >
          <HeroTile label="Pushes" value={loading ? "–" : fmtInt(recent.length)} sub="In the last 5 days" />
          <HeroTile label="Delivered" value={loading ? "–" : fmtInt(sentAll)} sub="Recipient devices" />
          <HeroTile label="Failed" value={loading ? "–" : fmtInt(failedAll)} sub={sentAll + failedAll > 0 ? `${((failedAll / (sentAll + failedAll)) * 100).toFixed(1)}% of attempts` : "None yet"} />
          <HeroTile label="Stuck" value={loading ? "–" : fmtInt(stuck.length)} sub="Publish date passed, not pushed" />
        </AgHero>

        <AgCard>
          <Tabs selectedKey={tab} onSelectionChange={(k) => startTransition(() => setTab(String(k)))}>
            {/* One row (owner 8 Dec): tabs sized to their labels, then the type filter and Refresh. */}
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <div className="w-fit">
                <TabList aria-label="Push log sections">
                  <Tab id="recent">Recent ({recent.length})</Tab>
                  <Tab id="stuck">Stuck ({stuck.length})</Tab>
                </TabList>
              </div>
              <div className="flex flex-wrap items-end gap-2">
                <Select aria-label="Type" className="w-44" selectedKey={filterType} onSelectionChange={(k) => { if (k != null) setFilterType(String(k)); }}>
                  <SelectItem id="all">All types</SelectItem>
                  <SelectItem id="announcement">Announcement</SelectItem>
                  <SelectItem id="event">Event</SelectItem>
                  <SelectItem id="document">Document</SelectItem>
                  <SelectItem id="survey">Survey</SelectItem>
                </Select>
                <Button variant="secondary" leadingIcon={RiRefreshLine} onClick={reload} disabled={loading}>Refresh</Button>
              </div>
            </div>

            <TabPanel id="recent">
              <AgTabSwap id="recent">
                {loading ? <SkeletonText lines={8} /> : (
                  <AgTable label="Recent pushes">
                    <thead>
                      <tr>
                        <th scope="col" className={agTh}>Type</th>
                        <th scope="col" className={agTh}>Title</th>
                        <th scope="col" className={agTh}>Scope</th>
                        <th scope="col" className={agTh}>Pushed at</th>
                        <th scope="col" className={cx(agTh, "text-end")}>Sent</th>
                        <th scope="col" className={cx(agTh, "text-end")}>Failed</th>
                        <th scope="col" className={cx(agTh, "text-end")}>Total</th>
                        <th scope="col" className={agTh}><span className="sr-only">Actions</span></th>
                      </tr>
                    </thead>
                    <tbody>
                      {recent.map((row: any, idx: number) => {
                        const key = `${row.type}-${row.entityId}`;
                        return (
                          <tr key={`${key}-${row.isReminder}-${row.reminderId || 0}-${idx}`}>
                            <td className={cx(agTd, "whitespace-nowrap")}>
                              <span className="inline-flex gap-1">
                                <Chip variant="caption" color="neutral">{row.type}</Chip>
                                {row.isReminder ? <Chip variant="caption" color="yellow">Reminder</Chip> : null}
                              </span>
                            </td>
                            <td className={cx(agTd, "max-w-[320px] truncate")} title={row.title}>{row.title}</td>
                            <td className={cx(agTd, "whitespace-nowrap text-text-secondary")}>{scopeOf(row)}</td>
                            <td className={cx(agTd, "whitespace-nowrap tabular-nums text-text-secondary")}>{when(row.pushedAt)}</td>
                            <td className={cx(agTd, "text-end tabular-nums")}>{fmtInt(row.totalSent || 0)}</td>
                            <td className={cx(agTd, "text-end tabular-nums", (row.totalFailed || 0) > 0 && "text-status-rose-text")}>{fmtInt(row.totalFailed || 0)}</td>
                            <td className={cx(agTd, "text-end tabular-nums")}>{fmtInt(row.totalRecipients || 0)}</td>
                            <td className={cx(agTd, "w-px whitespace-nowrap text-end")}>
                              <span className="inline-flex gap-1">
                                <Button size="small" variant="ghost" iconOnly leadingIcon={RiEyeLine} onClick={() => openRecipients(row)} title="View recipients" aria-label={`View recipients of ${row.title}`} />
                                {!row.isReminder && (sendingId === key
                                  ? <Spinner size="sm" aria-label="Queuing" />
                                  : <Button size="small" variant="ghost" iconOnly leadingIcon={RiSendPlaneLine} onClick={() => onSendNow(row)} title="Resend push to all eligible members" aria-label={`Resend ${row.title}`} />)}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                      {recent.length === 0 && <tr><td colSpan={8} className={cx(agTd, "py-10 text-center text-text-secondary")}>No push activity in the last 5 days.</td></tr>}
                    </tbody>
                  </AgTable>
                )}
              </AgTabSwap>
            </TabPanel>

            <TabPanel id="stuck">
              <AgTabSwap id="stuck">
                <AgSectionHead title="Stuck pushes" hint="Publish date has passed but the push has not fired. Send Now queues it: it fires within 60 seconds." />
                {loading ? <SkeletonText lines={5} /> : (
                  <AgTable label="Stuck pushes">
                    <thead>
                      <tr>
                        <th scope="col" className={agTh}>Type</th>
                        <th scope="col" className={agTh}>Title</th>
                        <th scope="col" className={agTh}>Scope</th>
                        <th scope="col" className={agTh}>Publish date</th>
                        <th scope="col" className={agTh}><span className="sr-only">Action</span></th>
                      </tr>
                    </thead>
                    <tbody>
                      {stuck.map((row: any) => {
                        const key = `${row.type}-${row.entityId}`;
                        return (
                          <tr key={key}>
                            <td className={agTd}><Chip variant="caption" color="orange">{row.type}</Chip></td>
                            <td className={cx(agTd, "max-w-[320px] truncate")} title={row.title}>{row.title}</td>
                            <td className={cx(agTd, "whitespace-nowrap text-text-secondary")}>{scopeOf(row)}</td>
                            <td className={cx(agTd, "whitespace-nowrap tabular-nums text-text-secondary")}>{when(row.publishDate)}</td>
                            <td className={cx(agTd, "w-px whitespace-nowrap text-end")}>
                              <Button size="small" leadingIcon={RiSendPlaneLine} onClick={() => onSendNow(row)} disabled={sendingId === key}>
                                {sendingId === key ? "Queuing" : "Send Now"}
                              </Button>
                            </td>
                          </tr>
                        );
                      })}
                      {stuck.length === 0 && <tr><td colSpan={5} className={cx(agTd, "py-10 text-center text-text-secondary")}>All clear. No stuck pushes.</td></tr>}
                    </tbody>
                  </AgTable>
                )}
              </AgTabSwap>
            </TabPanel>
          </Tabs>
        </AgCard>

        {/* Recipients dialog */}
        <Dialog open={!!recipientsTarget} onOpenChange={(o) => !o && setRecipientsTarget(null)}>
          <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="text-headline-semibold">Recipients: {recipientsTarget?.title}</DialogTitle>
            </DialogHeader>
            {loadingRecipients ? <SkeletonText lines={6} /> : (
              <AgTable label="Recipients">
                <thead>
                  <tr>
                    <th scope="col" className={agTh}>Member</th>
                    <th scope="col" className={agTh}>Mobile</th>
                    <th scope="col" className={agTh}>Email</th>
                    <th scope="col" className={agTh}>Status</th>
                    <th scope="col" className={agTh}>Sent at</th>
                    <th scope="col" className={agTh}>Error</th>
                  </tr>
                </thead>
                <tbody>
                  {recipientRows.map((r: any, i: number) => (
                    <tr key={i}>
                      <td className={cx(agTd, "whitespace-nowrap")}>{r.memberName}</td>
                      <td className={cx(agTd, "whitespace-nowrap text-text-secondary")}>{r.mobile || "–"}</td>
                      <td className={cx(agTd, "text-text-secondary")}>{r.email || "–"}</td>
                      <td className={agTd}><Chip variant="caption" color={r.status === "Sent" ? "lime" : "rose"}>{r.status}</Chip></td>
                      <td className={cx(agTd, "whitespace-nowrap tabular-nums text-text-secondary")}>{when(r.sentAt)}</td>
                      <td className={cx(agTd, "max-w-[300px] truncate text-status-rose-text")} title={r.errorMessage}>{r.errorMessage || ""}</td>
                    </tr>
                  ))}
                  {recipientRows.length === 0 && <tr><td colSpan={6} className={cx(agTd, "py-8 text-center text-text-secondary")}>No recipients</td></tr>}
                </tbody>
              </AgTable>
            )}
          </DialogContent>
        </Dialog>

        <SuccessAlert open={!!success} title="Success" description={success || ""} onOk={() => setSuccess(null)} />
        <ErrorAlert open={!!error} title="Error" description={error || ""} onOk={() => setError(null)} />
      </div>
    </ProtectedRoute>
  );
}
