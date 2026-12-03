"use client";

/**
 * Club Admin Dashboard › Accounts (gap agent 2026-11-19, api/clubs/{id}/accounts). The club's books: bank balances
 * and quick money in / out for the treasurer, the double-entry journal (posted entries are reversed, never edited),
 * the chart of accounts, payees with payment vouchers, bank reconciliation, and the reports (profit and loss, balance
 * sheet, budget against actual, dues owed by age) with CSV, Excel and PDF downloads. Paid membership dues post themselves.
 */

import { startTransition, useCallback, useEffect, useState } from "react";
import AgTabSwap from "@/components/ag/AgTabSwap";
import { Tab, TabList, TabPanel, Tabs } from "@/components/base/tabs/tabs";
import { AgCard, AgError, AgPageSkeleton, AgProgress, AgSectionHead } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { cx } from "@/utils/cx";
import ErrorAlert from "@/components/ErrorAlert";
import { useAuth } from "@/contexts/AuthContext";
import { useFormat } from "@/hooks/useFormat";
import { getClubAccounts, getClubAccountsSummary, getClubVendors, type ClubAccount, type ClubAccountsSummary, type ClubVendor } from "@/services/api";
import { ChartTab, EntryTable, JournalTab, QuickEntry, ReportsTab, errorText } from "@/components/club-accounts/AccountsParts";
import { ReconcileTab, VendorsTab } from "@/components/club-accounts/AccountsParts2";

export default function ClubAccountsPage() {
  const { selectedClubId: clubId } = useAuth();
  const fmt = useFormat();
  const [tab, setTab] = useState("overview");
  const [summary, setSummary] = useState<ClubAccountsSummary | null>(null);
  const [accounts, setAccounts] = useState<ClubAccount[] | null>(null);
  const [vendors, setVendors] = useState<ClubVendor[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(() => {
    if (!clubId) return;
    Promise.all([getClubAccountsSummary(clubId), getClubAccounts(clubId), getClubVendors(clubId)])
      .then(([s, a, v]) => { setSummary(s); setAccounts(a); setVendors(v); setLoadError(null); })
      .catch((err) => setLoadError(errorText(err, "Could not load the club's accounts.")));
  }, [clubId]);

  useEffect(() => { setSummary(null); setAccounts(null); setVendors(null); reload(); }, [reload]);

  if (!clubId) return <p className="m-0 p-6 text-body-regular text-text-secondary">Choose a club first.</p>;

  return (
    <div className="flex flex-col gap-6">
      {loadError ? (
        <AgError message={loadError} />
      ) : !summary || !accounts || !vendors ? (
        <AgPageSkeleton />
      ) : (
        <>
        {/* AG lead card (owner 3 Dec): the year's money figures from the summary. */}
        <AgHero
          chips={<>
            {summary.yearLabel && <HeroChip dot="#5EEAD4">RY {summary.yearLabel}</HeroChip>}
            <HeroChip>{summary.banks.length} bank account{summary.banks.length === 1 ? "" : "s"}</HeroChip>
          </>}
          title="Accounts"
          lead="The club's books in double entry. Paid membership dues are posted for you. A posted entry is never changed: reverse it and post it again."
        >
          <HeroTile label="Cash in Bank" value={fmt.money(summary.banks.reduce((t, x) => t + x.balance, 0))} sub="All bank accounts" />
          <HeroTile label="Money In" value={fmt.money(summary.yearIncome)} sub="Income this year" />
          <HeroTile label="Money Out" value={fmt.money(summary.yearExpenses)} sub="Expenses this year" />
          <HeroTile label="Surplus" value={fmt.money(summary.yearNet)} sub={summary.yearNet < 0 ? "Spent more than came in" : "Income less expenses"} />
        </AgHero>
        <Tabs selectedKey={tab} onSelectionChange={(k) => startTransition(() => setTab(String(k)))}>
          <div className="overflow-x-auto">
            <TabList aria-label="Accounts sections" className="w-max min-w-full">
              <Tab id="overview">Overview</Tab>
              <Tab id="journal">Journal</Tab>
              <Tab id="reconcile">Reconcile</Tab>
              <Tab id="payees">Payees</Tab>
              <Tab id="chart">Chart of accounts</Tab>
              <Tab id="reports">Reports</Tab>
            </TabList>
          </div>

          {/* Tab switches run in a transition; each panel crossfades in (owner 3 Dec). AgTabSwap sits inside the
              panels because React Aria Tabs does not see panels wrapped in another component. */}
          <TabPanel id="overview">
            <AgTabSwap id="overview" className="flex flex-col gap-6">
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <AgCard className="lg:col-span-5">
                <AgSectionHead title="Bank balances" hint="Each account's share of the cash" />
                {summary.banks.length === 0 ? (
                  <p className="m-0 text-body-regular text-text-secondary">No bank account yet. Add one in the Chart of accounts tab.</p>
                ) : (
                  <ul className="m-0 flex list-none flex-col gap-4 p-0">
                    {summary.banks.map((b) => {
                      const cash = summary.banks.reduce((t, x) => t + Math.max(0, x.balance), 0);
                      return (
                        <li key={b.id} className="flex flex-col gap-1.5">
                          <div className="flex items-baseline justify-between gap-3">
                            <span className="truncate text-body-medium text-text-primary">{b.name}{b.accountLast4 ? <span className="text-text-secondary"> ending {b.accountLast4}</span> : null}</span>
                            <span className={cx("shrink-0 text-body-semibold tabular-nums", b.balance < 0 ? "text-status-rose-text" : "text-text-primary")}>{fmt.money(b.balance)}</span>
                          </div>
                          <AgProgress value={cash > 0 ? (Math.max(0, b.balance) / cash) * 100 : 0} label={`${b.name}: ${fmt.money(b.balance)}`} />
                        </li>
                      );
                    })}
                  </ul>
                )}
              </AgCard>
              <AgCard className="lg:col-span-7">
                <AgSectionHead title={summary.yearLabel ? `Money in and out, ${summary.yearLabel}` : "Money in and out this year"} hint="Income against expenses" />
                {(() => {
                  const top = Math.max(summary.yearIncome, summary.yearExpenses, 1);
                  return (
                    <dl className="m-0 flex flex-col gap-5">
                      {[
                        { k: "Money in", v: summary.yearIncome, tone: "blue" as const },
                        { k: "Money out", v: summary.yearExpenses, tone: "gold" as const },
                      ].map((r) => (
                        <div key={r.k} className="flex flex-col gap-1.5">
                          <div className="flex items-baseline justify-between gap-3">
                            <dt className="text-body-medium text-text-secondary">{r.k}</dt>
                            <dd className="m-0 text-title-2-medium tabular-nums text-text-primary">{fmt.money(r.v)}</dd>
                          </div>
                          <AgProgress value={(r.v / top) * 100} tone={r.tone} label={`${r.k}: ${fmt.money(r.v)}`} />
                        </div>
                      ))}
                      <div className="flex items-baseline justify-between gap-3 border-t border-separator-border pt-4">
                        <dt className="text-body-semibold text-text-primary">Surplus</dt>
                        <dd className={cx("m-0 text-title-2-medium tabular-nums", summary.yearNet < 0 ? "text-status-rose-text" : "text-text-primary")}>{fmt.money(summary.yearNet)}</dd>
                      </div>
                      {summary.yearIncome === 0 && summary.yearExpenses === 0 && (
                        <p className="m-0 text-body-2-medium text-text-secondary">Nothing recorded for this year yet. Record money in or out below, or post an opening balance in the Journal tab.</p>
                      )}
                    </dl>
                  );
                })()}
              </AgCard>
            </div>
            <QuickEntry clubId={clubId} accounts={accounts} vendors={vendors} onSaved={reload} onError={setError} />
            <AgCard>
              <AgSectionHead title="Latest entries" hint="The most recent postings in the journal" />
              {summary.recent.length === 0 ? (
                <p className="m-0 text-body-regular text-text-secondary">Nothing posted yet. Record money in or out above, or post an opening balance in the Journal tab.</p>
              ) : (
                <EntryTable entries={summary.recent}
                  voucher={{ clubId, assetIds: new Set(accounts.filter((a) => a.type === "asset").map((a) => a.id)), onError: setError }} />
              )}
            </AgCard>
            </AgTabSwap>
          </TabPanel>

          <TabPanel id="journal">
            <AgTabSwap id="journal">
            <JournalTab clubId={clubId} accounts={accounts} onChanged={reload} onError={setError} />
            </AgTabSwap>
          </TabPanel>

          <TabPanel id="reconcile">
            <AgTabSwap id="reconcile">
            <ReconcileTab clubId={clubId} accounts={accounts} onError={setError} />
            </AgTabSwap>
          </TabPanel>

          <TabPanel id="payees">
            <AgTabSwap id="payees">
            <VendorsTab clubId={clubId} vendors={vendors} onChanged={reload} onError={setError} />
            </AgTabSwap>
          </TabPanel>

          <TabPanel id="chart">
            <AgTabSwap id="chart">
            <ChartTab clubId={clubId} accounts={accounts} onChanged={reload} onError={setError} />
            </AgTabSwap>
          </TabPanel>

          <TabPanel id="reports">
            <AgTabSwap id="reports">
            <ReportsTab clubId={clubId} accounts={accounts} onError={setError} />
            </AgTabSwap>
          </TabPanel>
        </Tabs>
        </>
      )}

      <ErrorAlert open={!!error} title="Could not do that" description={error || ""} onOk={() => setError(null)} />
    </div>
  );
}
