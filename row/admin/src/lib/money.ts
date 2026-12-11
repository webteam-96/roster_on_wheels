/**
 * Typed money amounts. The API refuses an amount with more than two decimals, so the boxes do not take a third:
 * use moneyText on what the user types (onChange), together with step="0.01" on the input.
 * Percent boxes and goal figures are not money: do not use it there.
 */

/** What was typed, cut after the second decimal: "12.345" gives "12.34". Anything else comes back as typed. */
export function moneyText(text: string): string {
  return text.replace(/([.,]\d{2})\d+$/, "$1");
}
