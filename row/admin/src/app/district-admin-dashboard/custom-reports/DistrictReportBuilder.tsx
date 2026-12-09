"use client";

/**
 * District admin Report builder in the AG design: saved reports beside the builder, BoardUI controls on a grid,
 * results in an AgTable. Covers every club of the district (api/Controllers/CustomReportsController.cs).
 * Club admin uses it too (scope "club", 2026-12-03); the old components/custom-reports/ReportBuilder.tsx is gone.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { parseDate } from "@internationalized/date";
import { RiAddLine, RiCloseLine, RiDeleteBinLine, RiDownload2Line, RiMailSendLine, RiPlayLine, RiSave3Line } from "@remixicon/react";
import { AgCard, AgPage, AgPill, AgSectionHead, AgTable, agTd, agTh } from "@/components/ag/AgUi";
import { AgHero, HeroChip, HeroTile } from "@/app/ag-dashboard/membership/agPageParts";
import { Button } from "@/components/base/buttons/button";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { DatePicker } from "@/components/base/date-picker/date-picker";
import { Input } from "@/components/base/input/input";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { FieldInput, FieldSelect } from "@/app/club-admin-dashboard/volunteers/boardFields";
import ErrorAlert from "@/components/ErrorAlert";
import { useFormat } from "@/hooks/useFormat";
import {
  deleteCustomReport, exportCustomReport, getCustomReportCatalog, getCustomReports, getRotaryYears, runCustomReport,
  saveCustomReport, sendCustomReport,
} from "@/services/api";
import { OP_LABELS, cellText, definitionProblem, emptyDefinition, keepValid, needsValue, opsFor } from "@/lib/customReports";
import type { CustomReport, CustomReportDefinition, CustomReportScope, CustomReportFormat, CustomReportOp, CustomReportResult, CustomReportSource } from "@/types/customReports";
import type { RotaryYear } from "@/types/rotaryYear";
import { cx } from "@/utils/cx";

const FORMATS: { key: CustomReportFormat; label: string }[] = [
  { key: "xlsx", label: "Excel" }, { key: "csv", label: "CSV" }, { key: "pdf", label: "PDF" },
];
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const message = (err: any, fallback: string): string => err?.response?.data?.message || fallback;

function Step({ n, title, hint, children }: { n: number; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <fieldset className="m-0 min-w-0 border-0 border-t border-separator-border p-0 pt-5 first:border-t-0 first:pt-0">
      <legend className="sr-only">{title}</legend>
      <div className="mb-3 flex items-baseline gap-3">
        <span aria-hidden className="flex size-6 shrink-0 items-center justify-center rounded-full bg-background-secondary-default text-body-semibold tabular-nums text-text-primary">{n}</span>
        <span className="min-w-0">
          <span className="block text-body-semibold text-text-primary">{title}</span>
          {hint && <span className="block text-body-regular text-text-tertiary">{hint}</span>}
        </span>
      </div>
      {children}
    </fieldset>
  );
}

export default function DistrictReportBuilder({ scopeId, scope: SCOPE = "district" }: { scopeId: number; scope?: CustomReportScope }) {
  const fmt = useFormat();
  const [catalog, setCatalog] = useState<CustomReportSource[] | null>(null);
  const [saved, setSaved] = useState<CustomReport[] | null>(null);
  const [years, setYears] = useState<RotaryYear[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [def, setDef] = useState<CustomReportDefinition>(emptyDefinition("members"));
  const [monthly, setMonthly] = useState(false);
  const [day, setDay] = useState(1);
  const [format, setFormat] = useState<CustomReportFormat>("xlsx");

  const [result, setResult] = useState<CustomReportResult | null>(null);
  const [running, setRunning] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<number | null>(null);

  const loadSaved = useCallback(() => {
    getCustomReports(SCOPE, scopeId).then(setSaved).catch((err) => setLoadError(message(err, "Could not load the saved reports.")));
  }, [SCOPE, scopeId]);

  useEffect(() => {
    setCatalog(null);
    setSaved(null);
    setLoadError(null);
    getCustomReportCatalog(SCOPE, scopeId).then(setCatalog).catch((err) => setLoadError(message(err, "Could not load the report builder.")));
    loadSaved();
    getRotaryYears().then(setYears).catch(() => setYears([]));
  }, [SCOPE, scopeId, loadSaved]);

  const source = useMemo(() => catalog?.find((s) => s.key === def.source) ?? null, [catalog, def.source]);
  const fields = source?.fields ?? [];
  const numberFields = fields.filter((f) => f.type === "number");
  const fieldOf = (key: string) => fields.find((f) => f.key === key);

  const update = (patch: Partial<CustomReportDefinition>) => { setDef((d) => ({ ...d, ...patch })); setResult(null); };

  const changeSource = (key: string) => {
    const next = catalog?.find((s) => s.key === key);
    setDef((d) => keepValid({ ...d, source: key, yearId: key === "projects" ? d.yearId : null }, next?.fields ?? []));
    setResult(null);
  };

  const toggle = (list: string[], key: string) => (list.includes(key) ? list.filter((k) => k !== key) : [...list, key]);

  const newReport = () => {
    setEditingId(null); setName(""); setDef(emptyDefinition(catalog?.[0]?.key ?? "members"));
    setMonthly(false); setDay(1); setFormat("xlsx"); setResult(null);
  };

  const open = (r: CustomReport) => {
    setEditingId(r.id); setName(r.name); setDef({ ...emptyDefinition(r.definition.source), ...r.definition });
    setMonthly(r.scheduleMonthly); setDay(r.scheduleDay); setFormat(r.scheduleFormat); setResult(null);
  };

  const run = async () => {
    const problem = definitionProblem(def);
    if (problem) { setError(problem); return; }
    setRunning(true);
    setResult(null);
    try { setResult(await runCustomReport(SCOPE, scopeId, def)); }
    catch (err) { setError(message(err, "Could not run the report.")); }
    finally { setRunning(false); }
  };

  const save = async () => {
    const problem = definitionProblem(def) ?? (name.trim() ? null : "Give the report a name.");
    if (problem) { setError(problem); return; }
    setBusy("save");
    try {
      const { id } = await saveCustomReport(SCOPE, scopeId, editingId,
        { name: name.trim(), definition: def, scheduleMonthly: monthly, scheduleDay: day, scheduleFormat: format });
      setEditingId(id);
      setNotice("Report saved.");
      loadSaved();
    } catch (err) { setError(message(err, "Could not save the report.")); }
    finally { setBusy(null); }
  };

  const remove = async (id: number) => {
    setBusy(`delete-${id}`);
    try {
      await deleteCustomReport(SCOPE, scopeId, id);
      if (editingId === id) newReport();
      setConfirmDelete(null);
      loadSaved();
    } catch (err) { setError(message(err, "Could not delete the report.")); }
    finally { setBusy(null); }
  };

  const send = async (r: CustomReport) => {
    setBusy(`send-${r.id}`);
    try {
      const { sent } = await sendCustomReport(SCOPE, scopeId, r.id);
      setNotice(`Sent to ${sent} officer${sent === 1 ? "" : "s"}.`);
      loadSaved();
    } catch (err) { setError(message(err, "Could not send the report.")); }
    finally { setBusy(null); }
  };

  const download = async (f: CustomReportFormat) => {
    const problem = definitionProblem(def);
    if (problem) { setError(problem); return; }
    setBusy(`export-${f}`);
    try {
      const title = name.trim() || source?.label || "Report";
      const blob = await exportCustomReport(SCOPE, scopeId, def, f, title);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${title.replace(/[^\w-]+/g, "-").toLowerCase()}.${f}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch { setError("Could not export the report."); }
    finally { setBusy(null); }
  };

  const setFilter = (i: number, patch: Partial<CustomReportDefinition["filters"][number]>) =>
    update({ filters: def.filters.map((f, j) => (j === i ? { ...f, ...patch } : f)) });

  const fieldOptions = fields.map((f) => ({ value: f.key, label: f.label }));

  return (
    <AgPage>
      <AgHero
        chips={<>
          <HeroChip>{SCOPE === "club" ? "Club" : scopeId === 0 ? "All districts" : "District"}</HeroChip>
          {editingId != null && <HeroChip dot="#4ADE80">Editing a saved report</HeroChip>}
        </>}
        title="Report builder"
        lead={SCOPE === "club"
          ? "Build a report on the club's members, attendance, dues and projects, then export it or email it to the officers every month."
          : scopeId === 0
            ? "Build a report across every district's clubs and export it. Monthly emails go to one district's officers, so schedule them on a district."
            : "Build a report across the district's clubs, then export it or email it to the district officers every month."}
        action={<Button variant="secondary" leadingIcon={RiAddLine} onClick={newReport}>New report</Button>}
      >
        <HeroTile label="Saved reports" value={saved ? saved.length : "-"} sub={saved?.length ? "Open one to run or edit it" : "None saved yet"} />
        <HeroTile label="Monthly emails" value={saved ? saved.filter((r) => r.scheduleMonthly).length : "-"} sub="Reports sent to the officers" />
        <HeroTile label="Sources" value={catalog ? catalog.length : "-"} sub="Data you can report on" />
        <HeroTile label="Last run" value={result ? fmt.number(result.rows.length) : "-"} sub={result ? (result.truncated ? "Rows, first ones only" : "Rows") : "Run a report to see rows"} />
      </AgHero>

      {loadError ? (
        <AgCard className="flex items-center gap-3"><AgPill tone="bad">Error</AgPill><p role="alert" className="m-0 text-body-medium">{loadError}</p></AgCard>
      ) : (
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
          {/* Builder */}
          <AgCard className="lg:col-span-8">
            <AgSectionHead title={editingId ? "Edit report" : "New report"} hint={source ? `${source.label}: ${fields.length} columns to pick from` : undefined}
              action={editingId ? <AgPill tone="info">Saved report</AgPill> : undefined} />
            {catalog == null ? (
              <div className="flex flex-col gap-3" aria-busy="true"><Skeleton className="h-10 w-full rounded-lg" /><Skeleton className="h-48 w-full rounded-lg" /></div>
            ) : (
              <div className="flex flex-col gap-5">
                <Step n={1} title="Name and source">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Input label="Report name" maxLength={150} value={name} onChange={setName} placeholder={SCOPE === "club" ? undefined : "Members by club"} />
                    <FieldSelect label="Source" value={def.source} onChange={changeSource} options={catalog.map((s) => ({ value: s.key, label: s.label }))} />
                    {def.source === "projects" && (
                      <FieldSelect label="Rotary year" value={def.yearId ? String(def.yearId) : ""}
                        onChange={(v) => update({ yearId: v ? Number(v) : null })}
                        options={[{ value: "", label: "Current year" }, ...years.map((y) => ({ value: String(y.id), label: y.yearLabel }))]} />
                    )}
                  </div>
                </Step>

                <Step n={2} title="Columns" hint={`${def.columns.length} of ${fields.length} chosen`}>
                  <div className="grid grid-cols-1 gap-x-4 gap-y-2.5 rounded-2lg bg-background-secondary-default p-4 sm:grid-cols-2 xl:grid-cols-3">
                    {fields.map((f) => (
                      <Checkbox key={f.key} isSelected={def.columns.includes(f.key)} onChange={() => update({ columns: toggle(def.columns, f.key) })}>{f.label}</Checkbox>
                    ))}
                  </div>
                </Step>

                <Step n={3} title="Filters" hint={def.filters.length === 0 ? "No filters: every row in scope is included." : undefined}>
                  <div className="flex flex-col gap-3">
                    {def.filters.map((flt, i) => {
                      const field = fieldOf(flt.field);
                      const type = field?.type ?? "text";
                      return (
                        <div key={i} className="grid grid-cols-1 items-end gap-3 sm:grid-cols-[1fr_1fr_1fr_auto]">
                          <FieldSelect aria-label="Filter field" value={flt.field} options={fieldOptions}
                            onChange={(v) => { const t = fieldOf(v)?.type ?? "text"; setFilter(i, { field: v, op: opsFor(t)[0], value: t === "bool" ? "true" : "" }); }} />
                          <FieldSelect aria-label="Condition" value={flt.op} onChange={(v) => setFilter(i, { op: v as CustomReportOp })}
                            options={opsFor(type).map((op) => ({ value: op, label: OP_LABELS[op] }))} />
                          {!needsValue(flt.op) ? <span className="hidden sm:block" /> : type === "bool" ? (
                            <FieldSelect aria-label="Value" value={flt.value ?? "true"} onChange={(v) => setFilter(i, { value: v })}
                              options={[{ value: "true", label: "Yes" }, { value: "false", label: "No" }]} />
                          ) : type === "date" ? (
                            <DatePicker aria-label="Value" className="w-full" value={flt.value && /^\d{4}-\d{2}-\d{2}$/.test(flt.value) ? parseDate(flt.value) : null}
                              onChange={(d) => setFilter(i, { value: d ? d.toString() : "" })} />
                          ) : (
                            <FieldInput aria-label="Value" type={type === "number" ? "number" : "text"} maxLength={200} value={flt.value ?? ""} onChange={(v) => setFilter(i, { value: v })} />
                          )}
                          <Button variant="secondary" iconOnly leadingIcon={RiCloseLine} aria-label="Remove filter"
                            onClick={() => update({ filters: def.filters.filter((_, j) => j !== i) })} />
                        </div>
                      );
                    })}
                    {fields.length > 0 && def.filters.length < 20 && (
                      <div>
                        <Button size="small" variant="secondary" leadingIcon={RiAddLine} onClick={() => {
                          const f = fields[0];
                          update({ filters: [...def.filters, { field: f.key, op: opsFor(f.type)[0], value: f.type === "bool" ? "true" : "" }] });
                        }}>Add filter</Button>
                      </div>
                    )}
                  </div>
                </Step>

                <Step n={4} title="Group and sort">
                  <div className="grid grid-cols-1 items-end gap-4 sm:grid-cols-2">
                    <FieldSelect label="Group by" value={def.groupBy ?? ""}
                      onChange={(v) => update({ groupBy: v || null, sumFields: v ? def.sumFields : [] })}
                      options={[{ value: "", label: "No grouping (one row each)" }, ...fieldOptions]} />
                    <FieldSelect label="Sort by" value={def.sortBy ?? ""} onChange={(v) => update({ sortBy: v || null })}
                      options={[
                        { value: "", label: def.groupBy ? "Group value" : "No sorting" },
                        ...(def.groupBy
                          ? [{ value: "count", label: "Count" }, ...def.sumFields.map((k) => ({ value: k, label: `Total ${fieldOf(k)?.label.toLowerCase()}` }))]
                          : fieldOptions),
                      ]} />
                    <div className="sm:col-span-2">
                      <Checkbox isSelected={def.sortDesc} onChange={(v) => update({ sortDesc: v })}>Largest or latest first</Checkbox>
                    </div>
                  </div>
                  {def.groupBy && numberFields.length > 0 && (
                    <div className="mt-4">
                      <p className="m-0 mb-2 text-body-medium text-text-secondary">Totals per group</p>
                      <div className="grid grid-cols-1 gap-x-4 gap-y-2.5 sm:grid-cols-2 xl:grid-cols-3">
                        {numberFields.map((f) => (
                          <Checkbox key={f.key} isSelected={def.sumFields.includes(f.key)} onChange={() => update({ sumFields: toggle(def.sumFields, f.key) })}>{f.label}</Checkbox>
                        ))}
                      </div>
                    </div>
                  )}
                </Step>

                <Step n={5} title="Monthly email" hint="Saved reports only.">
                  <Checkbox isSelected={monthly} onChange={setMonthly}>Email this report to the {SCOPE === "club" ? "club's" : "district's"} officers every month</Checkbox>
                  {monthly && (
                    <div className="mt-3 grid grid-cols-2 gap-4 sm:max-w-[420px]">
                      <FieldInput label="Day of the month" type="number" min={1} max={28} value={String(day)}
                        onChange={(v) => setDay(Math.min(28, Math.max(1, Number(v) || 1)))} />
                      <FieldSelect label="Attach as" value={format} onChange={(v) => setFormat(v as CustomReportFormat)}
                        options={FORMATS.map((f) => ({ value: f.key, label: f.label }))} />
                    </div>
                  )}
                </Step>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-separator-border pt-4">
                  <div className="flex flex-wrap gap-2">
                    {FORMATS.map((f) => (
                      <Button key={f.key} size="small" variant="secondary" leadingIcon={RiDownload2Line} disabled={busy === `export-${f.key}`} onClick={() => download(f.key)}>
                        {f.label}
                      </Button>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="secondary" leadingIcon={RiSave3Line} disabled={busy === "save"} onClick={save}>
                      {busy === "save" ? "Saving" : editingId ? "Save changes" : "Save"}
                    </Button>
                    <Button leadingIcon={RiPlayLine} disabled={running} onClick={run}>{running ? "Running" : "Run"}</Button>
                  </div>
                </div>
              </div>
            )}
          </AgCard>

          {/* Saved reports */}
          <AgCard className="lg:col-span-4">
            <AgSectionHead title="Saved reports" hint="Open one to run it again, or email it to the officers now." />
            {saved == null ? (
              <div className="flex flex-col gap-2" aria-busy="true">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-16 rounded-lg" />)}</div>
            ) : saved.length === 0 ? (
              <div className="rounded-2lg border border-dashed border-border-primary p-5">
                <p className="m-0 text-body-semibold text-text-primary">No saved reports yet</p>
                <p className="m-0 mt-1 text-body-regular text-text-secondary">Build one, give it a name and save it to run it again or email it every month.</p>
              </div>
            ) : (
              <ul className="m-0 flex list-none flex-col gap-2 p-0">
                {saved.map((r) => (
                  <li key={r.id} className={cx("rounded-2lg border p-3", editingId === r.id ? "border-border-focus-ring bg-background-secondary-default" : "border-border-primary")}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="m-0 truncate text-body-semibold text-text-primary">{r.name}</p>
                        <p className="m-0 text-body-regular text-text-tertiary">{catalog?.find((s) => s.key === r.definition.source)?.label ?? r.definition.source}</p>
                      </div>
                      <AgPill tone={r.scheduleMonthly ? "good" : "neutral"}>{r.scheduleMonthly ? `Day ${r.scheduleDay}` : "Not scheduled"}</AgPill>
                    </div>
                    {r.lastSentAt && <p className="m-0 mt-1 text-body-regular text-text-tertiary">Last sent {fmt.date(r.lastSentAt)}</p>}
                    <div className="mt-3 flex flex-wrap items-center gap-1.5">
                      <Button size="small" variant="secondary" onClick={() => open(r)}>Open</Button>
                      <Button size="small" variant="secondary" leadingIcon={RiMailSendLine} disabled={busy === `send-${r.id}`} onClick={() => send(r)}>
                        {busy === `send-${r.id}` ? "Sending" : "Email officers now"}
                      </Button>
                      {confirmDelete === r.id ? (
                        <>
                          <Button size="small" variant="danger" disabled={busy === `delete-${r.id}`} onClick={() => remove(r.id)}>Confirm delete</Button>
                          <Button size="small" variant="secondary" iconOnly leadingIcon={RiCloseLine} aria-label="Keep the report" onClick={() => setConfirmDelete(null)} />
                        </>
                      ) : (
                        <Button size="small" variant="secondary" iconOnly leadingIcon={RiDeleteBinLine} aria-label={`Delete ${r.name}`} onClick={() => setConfirmDelete(r.id)} />
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </AgCard>
        </div>
      )}

      {/* Results */}
      {running ? (
        <AgCard><div className="flex flex-col gap-2" aria-busy="true">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-10 rounded-lg" />)}</div></AgCard>
      ) : result && (
        <AgCard>
          <AgSectionHead title="Results"
            hint={`${fmt.number(result.rows.length)} row${result.rows.length === 1 ? "" : "s"}${result.truncated ? ". Only the first rows are shown: add a filter or export a narrower report." : "."}`} />
          {result.rows.length === 0 ? (
            <p className="m-0 rounded-2lg bg-background-secondary-default p-4 text-body-regular text-text-secondary">No rows match this report.</p>
          ) : (
            <AgTable label="Report results">
              <thead><tr>{result.columns.map((c) => <th key={c.key} className={cx(agTh, c.type === "number" && "text-end")}>{c.label}</th>)}</tr></thead>
              <tbody>
                {result.rows.map((row, i) => (
                  <tr key={i}>
                    {row.map((v, j) => (
                      <td key={j} className={cx(agTd, result.columns[j].type === "number" && "text-end tabular-nums")}>
                        {cellText(v, result.columns[j].type, { number: (n) => fmt.number(n), date: (d) => fmt.date(d) })}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </AgTable>
          )}
        </AgCard>
      )}

      <ErrorAlert open={!!error} title="Could not do that" description={error || ""} onOk={() => setError(null)} />
      <ErrorAlert open={!!notice} title="Done" description={notice || ""} onOk={() => setNotice(null)} />
    </AgPage>
  );
}
