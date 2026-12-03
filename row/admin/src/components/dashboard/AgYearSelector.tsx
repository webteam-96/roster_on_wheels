"use client";

/**
 * AgYearSelector
 * --------------------------------------------------------------------------
 * Global Rotary-year picker for the AG Dashboard topbar. Mirrors
 * DashboardYearSelector (club) in behaviour — source of truth is the URL
 * `?yearId=`, so every AG page reads the same value and refetches on change.
 *
 * Option list = the years this member actually holds an AG assignment for, per
 *   /api/ag-dashboard/available-years. Not "years with data", not the district's
 *   years — an AG appointed for one year only ever sees that year.
 *
 * One year   -> rendered DISABLED: it still shows which year you're viewing, but
 *               there is nothing to switch to.
 * Two+ years -> normal picker.
 *
 * Refetches on selectedDistrictId so a multi-district AG switching district
 * gets that district's year list.
 */

import { useEffect, useState } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { RiCalendarLine } from "@remixicon/react";
import { Select, SelectItem } from "@/components/base/select/select";
import { useAuth } from "@/contexts/AuthContext";
import { getAgAvailableYears } from "@/services/api";

interface YearOption {
  id: number;
  yearLabel: string;
  isCurrent: boolean;
}

export default function AgYearSelector() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { selectedDistrictId, isAuthenticated } = useAuth();
  const [options, setOptions] = useState<YearOption[]>([]);
  const [currentYearId, setCurrentYearId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    if (!isAuthenticated) return;
    setLoading(true);
    getAgAvailableYears(selectedDistrictId)
      .then((data) => {
        if (cancelled) return;
        setOptions(data.years || []);
        setCurrentYearId(data.currentYearId ?? null);
      })
      .catch(() => {
        if (cancelled) return;
        setOptions([]);
        setCurrentYearId(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedDistrictId, isAuthenticated]);

  // Plant the current year in the URL on first mount per session; leave an
  // explicit user pick alone (same rule as the club selector).
  useEffect(() => {
    if (loading) return;
    if (!currentYearId) return;
    const existing = searchParams.get("yearId");
    const existingId = existing ? parseInt(existing, 10) : null;
    if (existingId === currentYearId) return;
    const userPicked =
      typeof window !== "undefined" &&
      window.sessionStorage.getItem("agDashboardYearPicked") === "1";
    if (existingId && userPicked) return;
    const next = new URLSearchParams(searchParams.toString());
    next.set("yearId", String(currentYearId));
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  }, [loading, currentYearId, searchParams, router, pathname]);

  const urlYearStr = searchParams.get("yearId");
  const urlYearId = urlYearStr ? parseInt(urlYearStr, 10) : null;
  const selectedYearId = urlYearId ?? currentYearId;
  const selected = options.find((o) => o.id === selectedYearId);
  const labelText = selected?.yearLabel ?? (loading ? "…" : "Year");

  function pick(id: number) {
    if (id === selectedYearId) return;
    if (typeof window !== "undefined") {
      window.sessionStorage.setItem("agDashboardYearPicked", "1");
    }
    const next = new URLSearchParams(searchParams.toString());
    next.set("yearId", String(id));
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  }

  if (!loading && options.length === 0) return null;

  // An AG assigned for a single year has nothing to switch to — show the year so they
  // know what they're looking at, but make it inert rather than opening a 1-item menu.
  const locked = options.length <= 1;

  // BoardUI Select (React Aria): keyboard, typeahead and screen-reader support come with it.
  return (
    <Select
      aria-label="Rotary year"
     
      isDisabled={locked}
      selectedKey={selectedYearId != null ? String(selectedYearId) : null}
      onSelectionChange={(key) => { if (key != null) pick(Number(key)); }}
      placeholder={labelText}
      className="min-w-[150px]"
      renderValue={() => (
        <span className="flex items-center gap-2">
          <RiCalendarLine className="size-4 shrink-0 text-foreground-icon-secondary" aria-hidden />
          <span>{labelText}</span>
        </span>
      )}
    >
      {options.map((o) => (
        <SelectItem key={o.id} id={String(o.id)} textValue={o.yearLabel}>
          <span className="flex w-full items-center justify-between gap-3">
            <span>{o.yearLabel}</span>
            {o.isCurrent && <span className="text-caption-1-medium text-text-secondary">Current</span>}
          </span>
        </SelectItem>
      ))}
    </Select>
  );
}
