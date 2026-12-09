"use client";

// E-Governance → Reports → "Avenue of Service (Word)" (user 2026-11-23) - Club Admin and District Admin, ONE row:
//   Avenue of Service (dropdown with checkboxes, All) · From date · To date [· Clubs (district)] · Word.
// From / To by PROJECT date, 31 days or less, no future dates (the API checks the 31 days too).
// The Word file (CMR design): overview with the counts (district: club list - click a club to jump to it), then every
// entry in full with all its photos.

import { useContext, useEffect, useId, useMemo, useRef, useState } from "react";
import { saveAs } from "file-saver";
import { ChevronDown, FileText, Loader2, Search } from "@/components/icons";
import DateField from "@/components/DateField";
import { apiClient as api } from "@/services/api";
import { DownloadProgressContext } from "@/lib/downloadProgress";

const AVENUES = [
  { key: "club_service", label: "Club Service (Meetings)" },
  { key: "community_service", label: "Community Service" },
  { key: "vocational_service", label: "Vocational Service" },
  { key: "international_service", label: "International Service" },
  { key: "new_generation_service", label: "New Generation Service" },
  { key: "public_image_initiative", label: "Public Image Initiative" },
];
const MAX_DAYS = 31;
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const addDays = (s: string, n: number) => { const d = new Date(`${s}T00:00:00`); d.setDate(d.getDate() + n); return iso(d); };
const dayCount = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00`) - Date.parse(`${a}T00:00:00`)) / 86400000) + 1;

// A compact dropdown with checkboxes ("All" when everything / nothing is picked, per the caller).
function CheckDropdown({ label, summary, options, selected, onChange, searchable, width = "w-48" }: {
  label: string; summary: string; options: { value: string; label: string }[]; selected: string[];
  onChange: (v: string[]) => void; searchable?: boolean; width?: string;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);
  const shown = options.filter((o) => o.label.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-label={label} title={label}
        className={`${width} inline-flex items-center justify-between gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 hover:border-slate-300`}>
        <span className="truncate">{summary}</span><ChevronDown size={13} className="shrink-0 text-slate-400" />
      </button>
      {open && (
        <div className="absolute right-0 z-30 mt-1 w-72 rounded-lg border border-slate-200 bg-white p-2 shadow-lg">
          <div className="mb-1.5 flex items-center gap-3 px-1 text-[14px] font-semibold">
            <button type="button" className="text-blue-700 underline" onClick={() => onChange(options.map((o) => o.value))}>Select all</button>
            <button type="button" className="text-blue-700 underline" onClick={() => onChange([])}>Clear</button>
          </div>
          {searchable && (
            <div className="mb-1.5 flex items-center gap-1.5 rounded-md border border-slate-200 px-2">
              <Search size={12} className="text-slate-400" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search…" className="h-7 flex-1 bg-transparent text-xs outline-hidden" autoFocus />
            </div>
          )}
          <div className="max-h-60 overflow-y-auto">
            {shown.map((o) => (
              <label key={o.value} className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-xs text-slate-700 hover:bg-slate-50">
                <input type="checkbox" checked={selected.includes(o.value)}
                  onChange={() => onChange(selected.includes(o.value) ? selected.filter((x) => x !== o.value) : [...selected, o.value])} />
                <span className="truncate">{o.label}</span>
              </label>
            ))}
            {shown.length === 0 && <p className="px-1.5 py-1 text-xs text-slate-500">Nothing found.</p>}
          </div>
        </div>
      )}
    </div>
  );
}

export default function AvenueWordReportRow({ clubId, districtId, clubs, agMemberId }: {
  clubId?: number;                                   // club admin
  districtId?: number;                               // district admin (with clubs)
  clubs?: { clubId: number; clubName: string }[];
  agMemberId?: number;                               // AG report: only the AG's clubs (the API checks too)
}) {
  const isDistrict = !!districtId;
  const dl = useContext(DownloadProgressContext);   // the page tracker: % on the button, everything else off meanwhile
  const dlKey = useId();
  const today = iso(new Date());
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [avenues, setAvenues] = useState<string[]>(AVENUES.map((a) => a.key));
  const [picked, setPicked] = useState<string[]>([]);          // district: [] = all clubs
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  // How long this report took last time on this computer (user 2026-11-25: say how long it will take).
  const timeKey = `avenueWordSecs:${isDistrict ? `d${districtId}` : `c${clubId}`}`;
  const readLast = () => { try { const v = Number(localStorage.getItem(timeKey)); return v > 0 ? v : null; } catch { return null; } };
  const [lastSecs, setLastSecs] = useState<number | null>(null);
  useEffect(() => { setLastSecs(readLast()); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [timeKey]);
  const fmtDur = (s: number) => (s < 60 ? `${Math.max(5, Math.round(s / 5) * 5)} seconds` : `${Math.round(s / 60)} min`);

  const days = from && to ? dayCount(from, to) : 0;
  const problem = !from || !to ? "Select the From and To dates."
    : to < from ? "The To date must be on or after the From date."
    : from > today || to > today ? "Future dates are not allowed."
    : days > MAX_DAYS ? `Please select ${MAX_DAYS} days or less (${days} days selected).`
    : avenues.length === 0 ? "Select at least one Avenue of Service." : null;
  // To: not before From, at most 30 days after it (31 days in all), never in the future.
  const maxTo = from ? (addDays(from, MAX_DAYS - 1) < today ? addDays(from, MAX_DAYS - 1) : today) : today;

  const clubOptions = useMemo(() => (clubs ?? []).map((c) => ({ value: String(c.clubId), label: c.clubName })), [clubs]);
  const avenueSummary = avenues.length === AVENUES.length ? "All avenues" : avenues.length === 0 ? "No avenue" : avenues.length === 1
    ? AVENUES.find((a) => a.key === avenues[0])!.label : `${avenues.length} avenues`;
  const clubSummary = picked.length === 0 || picked.length === clubOptions.length ? `All clubs (${clubOptions.length})`
    : picked.length === 1 ? clubOptions.find((c) => c.value === picked[0])?.label ?? "1 club" : `${picked.length} clubs`;

  const download = async () => {
    if (problem) { setErr(problem); return; }
    setBusy(true); setErr(null);
    const started = Date.now();
    const work = async () => {
      const params: Record<string, string> = { from, to, avenues: avenues.join(",") };
      if (isDistrict && picked.length > 0 && picked.length < clubOptions.length) params.clubIds = picked.join(",");
      if (isDistrict && agMemberId) params.agMemberId = String(agMemberId);
      const url = isDistrict ? `/api/districts/${districtId}/district-report/avenue-word` : `/api/clubs/${clubId}/club-report/avenue-word`;
      const r = await api.get(url, { params, responseType: "blob", timeout: 1_200_000 });   // 20 min: a big district month has 1,000+ photos
      saveAs(r.data, `Avenue_of_Service_${from}_to_${to}.docx`);
      const took = Math.round((Date.now() - started) / 1000);
      try { localStorage.setItem(timeKey, String(took)); } catch { /* private window */ }
      setLastSecs(took);
    };
    try {
      if (dl) await dl.run(dlKey, work, true, lastSecs ?? (isDistrict ? 90 : 20)); else await work();
    } catch (e: any) {
      let msg = "Failed to download the report.";
      if (e?.code === "ECONNABORTED" || /timeout/i.test(e?.message || ""))
        msg = "This report is very large and took too long. Please choose fewer clubs, fewer avenues or a shorter date range.";
      try { const t = await (e?.response?.data as Blob)?.text?.(); if (t) msg = JSON.parse(t).message || msg; } catch { /* keep */ }
      setErr(msg);
    } finally { setBusy(false); }
  };

  return (
    <li className="list-none px-5 py-3 hover:bg-blue-50/40">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#003DA5]/10 text-[#003DA5] ring-1 ring-blue-100 shrink-0"><FileText size={16} /></div>
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-800 truncate">Avenue of Service (Word)</p>
            <p className="text-xs text-slate-500">
              {days > 0 ? <span className={days > MAX_DAYS ? "font-semibold text-red-600" : ""}>{days} day{days === 1 ? "" : "s"}</span> : `Up to ${MAX_DAYS} days`}
              <span className="text-slate-400"> · by project date · with photos</span>
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <CheckDropdown label="Avenue of Service" summary={avenueSummary} selected={avenues} onChange={(v) => { setAvenues(v); setErr(null); }}
            options={AVENUES.map((a) => ({ value: a.key, label: a.label }))} />
          {isDistrict && (
            <CheckDropdown label="Clubs" summary={clubSummary} selected={picked} onChange={(v) => { setPicked(v); setErr(null); }}
              options={clubOptions} searchable width="w-52" />
          )}
          <div className="w-36" title="From date"><DateField hideHint value={from} max={to && to < today ? to : today} onChange={(v) => { setFrom(v); setErr(null); }} /></div>
          <span className="text-xs text-slate-400">to</span>
          <div className="w-36" title="To date"><DateField hideHint value={to} min={from || undefined} max={maxTo} onChange={(v) => { setTo(v); setErr(null); }} /></div>
          <button type="button" onClick={download} disabled={busy || !!dl?.busy || !!dl?.isDone(dlKey)}
            className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-lg border border-blue-200 text-blue-700 hover:bg-blue-50 disabled:opacity-50">
            {dl?.is(dlKey) ? dl.bar(dlKey) : dl?.isDone(dlKey) ? dl.doneLabel
              : <>{busy ? <Loader2 size={13} className="animate-spin" /> : <FileText size={13} />} {busy ? "Preparing…" : "Word"}</>}
          </button>
        </div>
      </div>
      {(busy || dl?.is(dlKey)) && (
        <p className="mt-2 text-right text-xs text-slate-500">
          Preparing the Word report with all photos -{" "}
          {lastSecs ? <>it takes about <b>{fmtDur(lastSecs)}</b> (last time)</> : isDistrict ? <>a district with many clubs can take <b>1-3 min</b></> : <>about <b>20 seconds</b></>}.
          {" "}Please wait, don&apos;t click again.
        </p>
      )}
      {(err || (from && to && problem)) && <p className="mt-2 text-right text-xs font-medium text-red-600">{err || problem}</p>}
    </li>
  );
}
