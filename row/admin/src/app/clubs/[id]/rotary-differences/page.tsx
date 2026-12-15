"use client";

// Club > Members > Compare with Rotary.org: each member whose details differ between ROW and the list ROW last fetched
// from Rotary.org. The club takes one value at a time; nothing is sent to Rotary.org.

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import ProtectedRoute from "@/components/ProtectedRoute";
import ErrorAlert from "@/components/ErrorAlert";
import { SaBack, SaFormHeader } from "@/components/sa/SaModuleKit";
import { ListPageSkeleton } from "@/components/row/AppKit";
import { Button } from "@/components/ui/button";
import { useFormat } from "@/hooks/useFormat";
import { confirmDialog } from "@/lib/confirm";
import { acceptRotaryDifference, getRotaryDifferences, refreshRotaryDifferences, type RotaryDifference, type RotaryDifferencesReport } from "@/services/api";

const messageOf = (e: unknown, fallback: string) => (e as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;

export default function RotaryDifferencesPage() {
  const clubId = Number(useParams().id);
  const fmt = useFormat();
  const [report, setReport] = useState<RotaryDifferencesReport | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try { setReport(await getRotaryDifferences(clubId)); }
    catch (e) { setFailed(messageOf(e, "Could not load the comparison.")); }
  }, [clubId]);
  useEffect(() => { void load(); }, [load]);

  const show = (d: RotaryDifference, value: string | null) => !value ? "Empty" : d.field === "birthDate" || d.field === "joinedDate" ? fmt.date(value) : value;

  const accept = async (memberId: number, name: string, d: RotaryDifference) => {
    const note = d.field === "email" ? " They sign in with this email from now on." : d.field === "mobile" ? " They have to sign in to the app again." : "";
    if (!(await confirmDialog({ message: `Change the ${d.label.toLowerCase()} of ${name} to "${show(d, d.inRotary)}"?${note}` }))) return;
    setBusy(`${memberId}-${d.field}`);
    try { await acceptRotaryDifference(clubId, memberId, d.field); }
    catch (e) { setError(messageOf(e, "Could not save. Please try again.")); }
    finally { await load(); setBusy(null); }
  };

  const refresh = async () => {
    setBusy("refresh");
    try { await refreshRotaryDifferences(clubId); }
    catch (e) { setError(messageOf(e, "Rotary.org did not answer. Please try again later.")); }
    finally { await load(); setBusy(null); }
  };
  const fetchButton = (
    <Button size="sm" variant="outline" disabled={busy !== null} onClick={refresh}>
      {busy === "refresh" ? "Getting the list, up to a minute" : "Get the latest list from Rotary.org"}
    </Button>
  );

  const names = (title: string, list: string[]) => list.length > 0 && (
    <section className="space-y-2">
      <h2 className="text-body-semibold text-text-primary">{title} ({list.length})</h2>
      <p className="m-0 text-sm text-text-secondary">{list.join(", ")}</p>
    </section>
  );

  return (
    <ProtectedRoute>
      <div className="flex flex-col gap-5">
        <SaFormHeader back={<SaBack href={`/clubs/${clubId}/members`} />} title="Compare with Rotary.org" />
        {failed ? <p className="m-0 text-sm" role="alert">{failed}</p>
          : !report ? <ListPageSkeleton />
          : !report.hasRotaryId ? <p className="m-0 text-sm">This club has no Rotary.org club number in ROW.</p>
          : !report.fetchedAt ? <div className="flex flex-wrap items-center gap-3"><p className="m-0 text-sm">ROW has not fetched this club&apos;s members from Rotary.org yet.</p>{fetchButton}</div>
          : (
            <>
              <div className="flex flex-wrap items-center gap-3"><p className="m-0 text-sm text-text-secondary">Rotary.org list of {fmt.date(report.fetchedAt)}</p>{fetchButton}</div>
              {report.members.length === 0 ? <p className="m-0 text-sm">Every member&apos;s details match.</p> : (
                <div className="overflow-x-auto rounded-2lg ring-1 ring-border-button-default">
                  <table className="min-w-full text-sm">
                    <thead className="bg-background-secondary-default text-left text-caption-1-medium text-text-tertiary">
                      <tr><th className="px-4 py-2.5">Member</th><th className="px-4 py-2.5">Detail</th><th className="px-4 py-2.5">In ROW</th><th className="px-4 py-2.5">On Rotary.org</th><th className="px-4 py-2.5"><span className="sr-only">Action</span></th></tr>
                    </thead>
                    <tbody className="divide-y divide-border-button-default">
                      {report.members.flatMap((m) => m.differences.map((d, i) => (
                        <tr key={`${m.memberId}-${d.field}`}>
                          {i === 0 && <th scope="rowgroup" rowSpan={m.differences.length} className="px-4 py-2.5 text-left align-top font-medium text-text-primary">{m.name}</th>}
                          <td className="px-4 py-2.5 text-text-secondary">{d.label}</td>
                          <td className="px-4 py-2.5">{show(d, d.inRow)}</td>
                          <td className="px-4 py-2.5 font-medium">{show(d, d.inRotary)}</td>
                          <td className="px-4 py-2.5 text-right">
                            {d.canAccept && (
                              <Button size="sm" variant="outline" className="whitespace-nowrap" disabled={busy !== null} onClick={() => accept(m.memberId, m.name, d)}
                                aria-label={`Use the Rotary.org ${d.label.toLowerCase()} for ${m.name}`}>
                                {busy === `${m.memberId}-${d.field}` ? "Saving" : "Use this"}
                              </Button>
                            )}
                          </td>
                        </tr>
                      )))}
                    </tbody>
                  </table>
                </div>
              )}
              {names("Only in ROW", report.onlyInRow)}
              {names("Only on Rotary.org", report.onlyInRotary)}
            </>
          )}
        <ErrorAlert open={!!error} title="Error" description={error || ""} onOk={() => setError(null)} />
      </div>
    </ProtectedRoute>
  );
}
