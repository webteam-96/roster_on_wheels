"use client";

/**
 * SuperAdmin › Wallet › District Wallet.
 * --------------------------------------------------------------------------
 * Per-district email credit balances with shareable top-up pay-links (specific + common).
 * Credits have a fixed rate (no per-district pricing) — this tab is copy-links only.
 */

import { useCallback, useEffect, useState } from "react";
import { RiCheckLine, RiFileCopyLine, RiRefreshLine, RiWallet3Line } from "@remixicon/react";
import { Button as BButton } from "@/components/base/buttons/button";
import { SearchField } from "@/components/base/search-field/search-field";
import { AgCard, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { AgShareBar, type AgShareItem } from "@/components/ag/AgCharts";
import { SaEmpty } from "@/app/settings/_ag/SaParts";
import { fmtInt } from "@/components/dashboard/formatters";
import { cx } from "@/utils/cx";
import ErrorAlert from "@/components/ErrorAlert";
import { getWalletDistricts, type WalletDistrictRow } from "@/services/api";

import { SkeletonRows } from "@/components/row/AppKit";
export default function DistrictWalletTab() {
  const [search, setSearch] = useState("");
  const [rows, setRows] = useState<WalletDistrictRow[]>([]);
  const [commonLinks, setCommonLinks] = useState<{ email: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((c) => (c === key ? null : c)), 1500);
    } catch {
      setErrorMessage(`Copy failed. Link:\n${text}`);
    }
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getWalletDistricts(search.trim() || undefined);
      setRows(res.items || []);
      setCommonLinks(res.commonLinks || null);
    } catch {
      setErrorMessage("Could not load districts. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const withBalance = rows.filter((r) => r.emailBalance > 0).sort((a, b) => b.emailBalance - a.emailBalance);
  const totalBalance = rows.reduce((t, r) => t + r.emailBalance, 0);
  const top = withBalance.slice(0, 5);
  const rest = withBalance.slice(5).reduce((t, r) => t + r.emailBalance, 0);
  const share: AgShareItem[] = [
    ...top.map((r) => ({ id: r.districtId, name: `District ${r.districtNumber ?? r.districtId}`, value: r.emailBalance, display: fmtInt(r.emailBalance) })),
    ...(rest > 0 ? [{ id: "rest", name: `${withBalance.length - 5} other districts`, value: rest, display: fmtInt(rest) }] : []),
  ];

  return (
    <div className="flex flex-col gap-4">
      <ErrorAlert open={!!errorMessage} title="Error" description={errorMessage || ""} onOk={() => setErrorMessage(null)} />

      <div className="flex flex-wrap items-end gap-3 rounded-2lg border border-separator-border bg-background-secondary-default p-3">
        <SearchField aria-label="Search district" placeholder="District number" value={search} onChange={setSearch}
          onSubmit={() => load()} className="w-full sm:w-64" />
        <BButton variant="secondary" leadingIcon={RiRefreshLine} onClick={load} disabled={loading}>Refresh</BButton>
        {rows.length > 0 && <span className="ms-auto text-body-regular text-text-secondary">{fmtInt(rows.length)} districts</span>}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="min-w-0 lg:col-span-2">
          {loading ? (
            <SkeletonRows />
          ) : rows.length === 0 ? (
            <div className="rounded-2lg border border-separator-border">
              <SaEmpty icon={RiWallet3Line} title="No districts found" text="No district matches this search. Clear the search to see every district and its email credit balance." />
            </div>
          ) : (
            <AgTable label="District email credit balances">
              <thead><tr>
                <th className={agTh}>District</th>
                <th className={cx(agTh, "text-end")}>Email balance</th>
                <th className={cx(agTh, "text-end")}>Pay link</th>
              </tr></thead>
              <tbody>
                {rows.map((r) => {
                  const key = `d:${r.districtId}`;
                  return (
                    <tr key={r.districtId}>
                      <td className={cx(agTd, "font-medium")}>District {r.districtNumber}</td>
                      <td className={cx(agTd, "text-end tabular-nums")}>{r.emailBalance > 0 ? fmtInt(r.emailBalance) : <span className="text-text-tertiary">0</span>}</td>
                      <td className={cx(agTd, "text-end")}>
                        <BButton variant="ghost" size="small" iconOnly leadingIcon={copiedKey === key ? RiCheckLine : RiFileCopyLine}
                          aria-label={`Copy pay link for district ${r.districtNumber}`} title="Copy pay link" onClick={() => copyText(key, r.emailPayLink)} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </AgTable>
          )}
        </div>

        <div className="flex flex-col gap-4">
          <AgCard>
            <AgSectionHead title="Where the credits sit" hint="Unused email credits by district." />
            {loading ? <SkeletonRows /> : share.length > 0 ? (
              <AgShareBar items={share} metric="email credits" total={fmtInt(totalBalance)} />
            ) : (
              <p className="m-0 text-body-regular text-text-secondary">No district holds email credits yet. Share a pay link to let a district top up.</p>
            )}
          </AgCard>
          {commonLinks && (
            <AgCard>
              <AgSectionHead title="Link for any district" hint="Opens a search: the district admin picks their district, sees its balance and pays." />
              <BButton variant="secondary" leadingIcon={copiedKey === "common:email" ? RiCheckLine : RiFileCopyLine}
                onClick={() => copyText("common:email", commonLinks.email)}>{copiedKey === "common:email" ? "Copied" : "Copy email credits link"}</BButton>
            </AgCard>
          )}
        </div>
      </div>
    </div>
  );
}
