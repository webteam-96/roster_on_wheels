"use client";

/**
 * DistrictAdminTopbarStatus
 * --------------------------------------------------------------------------
 * Persistent header widget for the District Admin dashboard — email
 * credit balances, mirroring the club-admin ClubAdminTopbarStatus. Balances come
 * from the district credit wallet (getClubCreditBalance, which is district-scoped
 * here → emailRemaining).
 */

import { useEffect, useState } from "react";
import { Mail } from "@/components/icons";
import { getDistrictCreditBalance } from "@/services/api";
import { fmtInt } from "@/components/dashboard/formatters";
import { useAuth, useSelectedDistrict } from "@/contexts/AuthContext";

const CHIP =
  "inline-flex items-center gap-1.5 h-9 px-3 rounded-md border text-sm font-medium whitespace-nowrap";

// Session cache so the chips repaint instantly (no flash) as you navigate.
const balCache = new Map<number, { email: number }>();

export default function DistrictAdminTopbarStatus({ districtId: districtIdProp }: { districtId?: number | null } = {}) {
  const { selectedDistrictId } = useAuth();
  const districtId = districtIdProp ?? selectedDistrictId;
  const district = useSelectedDistrict();
  const [bal, setBal] = useState<{ email: number } | null>(
    () => (districtId ? balCache.get(districtId) ?? null : null),
  );

  useEffect(() => {
    if (!districtId) return;
    let alive = true;
    const cached = balCache.get(districtId);
    if (cached) setBal(cached);
    const load = () => {
      getDistrictCreditBalance(districtId)
        .then((b: any) => {
          const v = { email: b?.emailRemaining ?? 0 };
          balCache.set(districtId, v);
          if (alive) setBal(v);
        })
        .catch(() => { /* keep last-known / hidden */ });
    };
    load();
    // Refetch when the tab regains focus (e.g. after a reminder send deducts credits).
    window.addEventListener("focus", load);
    return () => { alive = false; window.removeEventListener("focus", load); };
  }, [districtId]);

  // Page title lives in the header (owner 7 Dec): "District Dashboard" + the district number.
  const title = (
    <span className="flex min-w-0 flex-col leading-tight">
      <span className="text-[14px] uppercase tracking-wide text-slate-400">District Dashboard</span>
      <span className="truncate text-base font-bold text-blue-700">{district?.number ? `District ${district.number}` : "District"}</span>
    </span>
  );
  if (!bal) return title;

  return (
    <div className="flex items-center gap-4">
      {title}
      <span className="hidden lg:inline-flex">
      <span className={`${CHIP} bg-blue-50 border-blue-200 text-blue-700`} title="Available Email credits">
        <Mail className="h-3.5 w-3.5" />
        Email <span className="tabular-nums">{fmtInt(bal.email)}</span>
      </span>
      </span>
    </div>
  );
}
