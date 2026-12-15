"use client";

// Members of one club from a CSV or Excel file. The browser reads the sheet; the API checks every row for the
// preview (new, duplicate, not valid) and checks again on import. Super Admin only.

import { useRef, useState } from "react";
import { importClubMembers, previewMemberImport, type MemberImportPreviewRow } from "@/services/api";
import { errorText, label } from "@/lib/contacts";
import { COLUMNS, mapMemberRows, type MemberImportRow } from "@/lib/memberImport";
import { TableSkeleton } from "@/components/dashboard/DashboardSkeleton";
import { Button } from "@/components/base/buttons/button";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Loader2 } from "@/components/icons";

const MAX_ROWS = 500;
const STATUS_STYLE: Record<MemberImportPreviewRow["status"], string> = {
  new: "bg-emerald-50 text-emerald-800",
  duplicate: "bg-amber-50 text-amber-800",
  invalid: "bg-rose-50 text-rose-800",
};

interface Props {
  open: boolean;
  onClose: () => void;
  clubId: number;
  /** Called after members were added, so the list behind can reload. */
  onAdded: () => void;
}

async function readRows(file: File): Promise<MemberImportRow[]> {
  const XLSX = await import("xlsx-js-style");
  // A CSV stays text (raw), so leading zeros and dates are sent as typed. Excel dates are read as dates.
  const book = /\.csv$/i.test(file.name)
    ? XLSX.read(await file.text(), { type: "string", raw: true })
    : XLSX.read(new Uint8Array(await file.arrayBuffer()), { type: "array", cellDates: true });
  return mapMemberRows(XLSX.utils.sheet_to_json<unknown[]>(book.Sheets[book.SheetNames[0]], { header: 1, defval: "", blankrows: true }));
}

export default function MemberImportDialog({ open, onClose, clubId, onAdded }: Props) {
  const [rows, setRows] = useState<MemberImportRow[] | null>(null);
  const [preview, setPreview] = useState<MemberImportPreviewRow[] | null>(null);
  const [created, setCreated] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [welcome, setWelcome] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const reset = () => { setRows(null); setPreview(null); setCreated(null); setError(null); };
  const close = () => { reset(); setWelcome(false); setFileName(null); onClose(); };

  const readFile = async (file: File) => {
    reset(); setFileName(file.name); setBusy(true);
    try {
      const mapped = await readRows(file);
      if (mapped.length === 0) { setError(`The file has no rows. The first line must hold the column names: ${COLUMNS.join(", ")}.`); return; }
      if (mapped.length > MAX_ROWS) { setError(`Import at most ${MAX_ROWS} rows at a time.`); return; }
      setPreview(await previewMemberImport(clubId, mapped));
      setRows(mapped);
    } catch (e) {
      setError(errorText(e, "Could not read the file. Save it as CSV or Excel and try again."));
    } finally {
      setBusy(false);
    }
  };

  const run = async () => {
    if (!rows) return;
    setBusy(true); setError(null);
    try {
      const r = await importClubMembers(clubId, rows, welcome);
      setRows(null); setPreview(r.notAdded); setCreated(r.created);
      if (r.created > 0) onAdded();
    } catch (e) {
      setError(errorText(e, "The import stopped. Choose the file again: members already added show as duplicates."));
    } finally {
      setBusy(false);
    }
  };

  const downloadTemplate = () => {
    const url = URL.createObjectURL(new Blob([`﻿${COLUMNS.join(",")}\r\n`], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url; a.download = "members-template.csv"; a.click();
    URL.revokeObjectURL(url);
  };

  const count = (s: MemberImportPreviewRow["status"]) => preview?.filter((r) => r.status === s).length ?? 0;
  // What needs attention first, so three bad rows in five hundred are seen.
  const order = { invalid: 0, duplicate: 1, new: 2 };
  const sorted = preview && [...preview].sort((a, b) => order[a.status] - order[b.status] || a.row - b.row);

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o && !busy) close(); }}>
      <DialogContent className="max-w-3xl">
        <DialogHeader><DialogTitle>Import members</DialogTitle></DialogHeader>
        <div className="min-w-0 space-y-3">
          <div className="flex min-w-0 flex-wrap items-center gap-3">
            <Button type="button" variant="secondary" disabled={busy} onClick={() => fileInput.current?.click()}>Choose file</Button>
            <span className="min-w-0 flex-1 truncate text-body-regular text-text-secondary" data-no-translate={fileName ? true : undefined}>{fileName ?? "CSV or Excel"}</span>
            <Button type="button" variant="ghost" onClick={downloadTemplate}>Download template</Button>
          </div>
          <input ref={fileInput} type="file" accept=".csv,.xlsx,.xls" aria-label="Members file" className="sr-only"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) readFile(f); e.target.value = ""; }} />
          {busy && !preview && <TableSkeleton rows={4} />}
          {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
          {created !== null && <p role="status" className="text-sm text-emerald-800">{created} added, {preview?.length ?? 0} not added</p>}
          {created === null && preview && (
            <p className="text-sm text-slate-700">{count("new")} new, {count("duplicate")} duplicate, {count("invalid")} not valid</p>
          )}
          {sorted && sorted.length > 0 && (
            <div className="max-h-72 overflow-auto rounded-lg border border-slate-200">
              <table className="min-w-full text-xs">
                <thead className="sticky top-0 bg-slate-50 text-left uppercase text-slate-500">
                  <tr><th className="px-2 py-2">Row</th><th className="px-2 py-2">Name</th><th className="px-2 py-2">Email</th>
                    <th className="px-2 py-2">Mobile</th><th className="px-2 py-2">Status</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sorted.map((r) => (
                    <tr key={r.row}>
                      <td className="px-2 py-1.5 tabular-nums text-slate-500">{r.row}</td>
                      <td className="px-2 py-1.5 text-slate-800" data-no-translate>{r.name || "-"}</td>
                      <td className="px-2 py-1.5 text-slate-600" data-no-translate>{r.email || "-"}</td>
                      <td className="px-2 py-1.5 tabular-nums text-slate-600">{r.mobile || "-"}</td>
                      <td className="px-2 py-1.5">
                        <span className={`whitespace-nowrap rounded px-1.5 py-0.5 font-medium ${STATUS_STYLE[r.status]}`}>{label(r.status)}</span>
                        {r.reason && <span className="ml-2 text-slate-500">{r.reason}</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {rows && count("new") > 0 && <Checkbox isSelected={welcome} onChange={setWelcome}>Email each new member a welcome message</Checkbox>}
        </div>
        <DialogFooter>
          <Button variant="secondary" disabled={busy} onClick={close}>{created === null ? "Cancel" : "Close"}</Button>
          {created === null && (
            <Button disabled={!rows || busy || count("new") === 0} onClick={run}>
              {busy && preview && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Import
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
