"use client";

import { useMemo } from "react";
import { useLocale } from "next-intl";
import { useBrand } from "@/contexts/BrandContext";
import { createFormat, numberLocaleFor, todayIn, viewerTimeZone, type Formatters } from "@/lib/format";

/**
 * Formatters for the current interface language, with the instance's currency
 * and the viewer's time zone.
 */
export function useFormat(): Formatters {
  const locale = useLocale();
  const brand = useBrand();
  const { numberLocale, defaultCurrency } = brand.locale;
  // Times are typed in the viewer's zone (the API reads X-Time-Zone), so they are shown in it too;
  // zone-less dates still print as written (lib/format toInstant).
  return useMemo(
    () => createFormat(numberLocaleFor(locale, numberLocale), defaultCurrency, viewerTimeZone()),
    [locale, numberLocale, defaultCurrency],
  );
}

/** Today's date ("YYYY-MM-DD") in the instance's zone, not the browser's UTC date. */
export function useToday(): string {
  const { defaultTimeZone } = useBrand().locale;
  return todayIn(defaultTimeZone);
}
