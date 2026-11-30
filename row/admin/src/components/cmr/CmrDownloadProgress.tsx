"use client";

// CMR PDF / Word download progress (user 2026-11-19): shown INSIDE the clicked button while the file is made.
// The Design B PDF / Word is drawn in a hidden frame, so its real progress cannot be measured - the bar moves on an
// estimate (fast first, then slower, never past 95%) and the button returns to normal when the file is saved.
// Mount it only while the download runs; it starts again from 3% next time.

import { useEffect, useState } from "react";

export default function CmrDownloadProgress({ color = "bg-blue-600" }: { color?: string }) {
  const [pct, setPct] = useState(3);
  useEffect(() => {
    const t = setInterval(() => setPct((p) => (p < 95 ? p + (95 - p) * 0.07 : p)), 400);
    return () => clearInterval(t);
  }, []);
  const v = Math.round(pct);
  return (
    <span className="inline-flex min-w-[84px] items-center gap-1.5" role="status" aria-live="polite">
      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200">
        <span className={`block h-full rounded-full transition-all duration-300 ${color}`} style={{ width: `${v}%` }} />
      </span>
      <span className="tabular-nums text-[11px]">{v}%</span>
    </span>
  );
}
