/** Months of a Rotary year whose club monthly report is due (fully past): "2026-27" in Dec 2026 = Jul..Nov = 5. */
export function monthsDue(yearLabel: string | undefined, now = new Date()): number {
  const start = Number((yearLabel ?? "").slice(0, 4));
  if (!start) return 0;
  return Math.max(0, Math.min(12, (now.getFullYear() - start) * 12 + now.getMonth() + 1 - 7));
}
