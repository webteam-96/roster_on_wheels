"use client";

import { useState, type FormEvent } from "react";
import { RiCheckboxCircleLine, RiCloseCircleLine, RiSearchLine } from "@remixicon/react";
import ProtectedRoute from "@/components/ProtectedRoute";
import { AgCard, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { ErrorState, SkeletonRows } from "@/components/row/AppKit";
import { checkMobileLogin, type MobileLoginCheckResult } from "@/services/api";
import { AgHero } from "@/app/ag-dashboard/membership/agPageParts";
import HeroTabs from "@/components/ag/HeroTabs";
import { APP_TABS } from "@/components/superadmin/superAdminNav";
import { cx } from "@/utils/cx";

export default function AppSignInCheckPage() {
  return (
    <ProtectedRoute requireSuperAdmin>
      <AppSignInCheck />
    </ProtectedRoute>
  );
}

/** Would this member get into the app, and which clubs would they see? ROW signs in by email. */
function AppSignInCheck() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<MobileLoginCheckResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const check = async (e?: FormEvent) => {
    e?.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) return;
    setError(null);
    setResult(null);
    setLoading(true);
    try {
      setResult(await checkMobileLogin(trimmed));
    } catch (err: any) {
      setError(err?.response?.data?.message || "The check did not run.");
    } finally {
      setLoading(false);
    }
  };

  // One card (owner 8 Dec, as Global Member Search): the email box sits in the heading row, the answer below it.
  const title = result ? (result.allowed ? "Can sign in" : "Cannot sign in") : "Check a member";
  return (
    <div className="flex w-full flex-col gap-6">
      <AgHero tabs={<HeroTabs tabs={APP_TABS} label="Mobile app" />} swapKey="signin" title="App Sign-in Check" />

      <AgCard>
        <AgSectionHead
          title={title}
          action={
            <form onSubmit={check} className="flex w-full gap-2 sm:w-[32rem]">
              <div className="min-w-0 flex-1">
                <Input aria-label="Member email" type="email" autoComplete="off" placeholder="Member's email, e.g. name@example.org"
                  value={email} onChange={setEmail} isDisabled={loading} />
              </div>
              <Button type="submit" variant="primary" size="medium" leadingIcon={RiSearchLine} disabled={loading || !email.trim()}>
                Check
              </Button>
            </form>
          }
        />

        {error ? (
          <ErrorState message={error} onRetry={() => check()} retryLabel="Try again" />
        ) : loading ? (
          <SkeletonRows rows={3} />
        ) : !result ? (
          <p className="m-0 rounded-2lg border border-dashed border-border-button-default px-6 py-10 text-center text-body-regular text-text-secondary">
            Enter a member&apos;s email to see if they can sign in to the app, and why not. Nothing is sent to them.
          </p>
        ) : (
          <div className="flex flex-col gap-5" aria-live="polite">
            <div className={cx("flex items-start gap-3 rounded-2lg border px-5 py-4",
              result.allowed ? "border-go-success-600/30 bg-go-success-50" : "border-go-danger-600/30 bg-go-danger-50")}>
              {result.allowed
                ? <RiCheckboxCircleLine size={24} aria-hidden className="mt-0.5 shrink-0 text-go-success-600" />
                : <RiCloseCircleLine size={24} aria-hidden className="mt-0.5 shrink-0 text-go-danger-600" />}
              <div className="min-w-0">
                <p className="m-0 text-body-medium text-text-primary">{result.reason ?? "The right password opens the app with the clubs below."}</p>
                {result.member && (
                  <p className="m-0 mt-1 wrap-break-word text-body-regular text-text-secondary">
                    <span className="font-semibold text-text-primary">{result.member.name}</span>
                    {result.member.email ? `, ${result.member.email}` : ""} (member {result.member.id})
                  </p>
                )}
              </div>
            </div>

            {result.clubs.length > 0 && (
              <div>
                <h3 className="m-0 mb-3 text-headline-medium text-text-primary">Clubs in the app ({result.clubs.length})</h3>
                <AgTable label="Clubs this member sees in the app">
                  <thead>
                    <tr>
                      <th className={agTh}>Club</th>
                      <th className={agTh}>District</th>
                      <th className={agTh}>Zone</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.clubs.map((c) => (
                      <tr key={c.clubId}>
                        <td className={agTd}>{c.clubName}</td>
                        <td className={cx(agTd, "text-text-secondary")}>{c.districtNumber ?? "-"}</td>
                        <td className={cx(agTd, "text-text-secondary")}>{c.zoneName ?? "-"}</td>
                      </tr>
                    ))}
                  </tbody>
                </AgTable>
              </div>
            )}
          </div>
        )}
      </AgCard>
    </div>
  );
}
