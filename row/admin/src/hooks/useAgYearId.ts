"use client";

import { useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";

/**
 * The AG dashboard's global Rotary year, read from `?yearId=`, the same source AgYearSelector writes to.
 *
 * `ready` is false until AgYearSelector has loaded the years this AG holds (for the selected district) and the URL
 * year is one of them; the selector replaces a missing or foreign URL year. Pages fetch only when ready, so each
 * summary loads once, with its year, and a year the AG does not hold is never requested (bug 14, 7 Dec).
 * An AG with no held years is ready with yearId null (the API falls back to the current year).
 */
export interface AgHeldYears {
  districtId: number | null;
  ids: number[];
  currentYearId: number | null;
}

let held: AgHeldYears | null = null;
const listeners = new Set<() => void>();

/** Written by AgYearSelector only: the AG's years once loaded, null while loading or when it unmounts. */
export function setAgHeldYears(next: AgHeldYears | null) {
  held = next;
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => { listeners.delete(l); };
}

/** The year to show: the URL year when held, else the current year when held, else the first held year. */
export function pickAgYear(urlYearId: number | null, years: AgHeldYears): number | null {
  if (urlYearId != null && years.ids.includes(urlYearId)) return urlYearId;
  if (years.currentYearId != null && years.ids.includes(years.currentYearId)) return years.currentYearId;
  return years.ids[0] ?? null;
}

export function resolveAgYear(urlYearId: number | null, years: AgHeldYears | null, districtId: number | null):
  { yearId: number | null; ready: boolean } {
  if (!years || years.districtId !== districtId) return { yearId: null, ready: false };
  if (years.ids.length === 0) return { yearId: null, ready: true };
  const settled = urlYearId != null && years.ids.includes(urlYearId);
  return { yearId: settled ? urlYearId : null, ready: settled };
}

export function parseYearParam(raw: string | null): number | null {
  if (!raw) return null;
  const n = parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function useAgYearId(): { yearId: number | null; ready: boolean } {
  const searchParams = useSearchParams();
  const { selectedDistrictId } = useAuth();
  const years = useSyncExternalStore(subscribe, () => held, () => null);
  return resolveAgYear(parseYearParam(searchParams.get("yearId")), years, selectedDistrictId);
}
