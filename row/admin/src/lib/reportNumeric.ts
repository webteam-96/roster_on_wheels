// Super Admin report files: counts and amounts go out as real Excel numbers (Sum on selection,
// right-aligned), as the RIZones server-built file does (ReportExcelWriter.NumericValue). Columns that
// only look numeric (ids, phones, district numbers, postal codes, years, coordinates) stay text.
const NUMERIC_KEY_EXCLUDE =
  /(id$|mobile|phone|number|pincode|pin$|year|month|otp|receipt|order|serial|grant|clubno|latitude|longitude|whatsapp|zip|code|imei|time|date)/i;
const PLAIN_NUMBER = /^-?(0|[1-9]\d{0,14})(\.\d+)?$/;

/** Marks a column numeric when its key is not an id-like one and every filled cell is a plain number.
 *  One value such as "007" or "N/A" keeps the whole column as text, so nothing is rewritten. */
export function withNumericColumns<C extends { key: string; hyperlink?: boolean }>(
  columns: C[],
  rows: Record<string, unknown>[],
): (C & { numeric?: boolean })[] {
  return columns.map((col) => {
    if (col.hyperlink || NUMERIC_KEY_EXCLUDE.test(col.key)) return col;
    let filled = 0;
    for (const row of rows) {
      const v = row[col.key];
      if (v == null || v === "") continue;
      if (typeof v === "boolean" || !PLAIN_NUMBER.test(String(v).trim())) return col;
      filled++;
    }
    return filled > 0 ? { ...col, numeric: true } : col;
  });
}
