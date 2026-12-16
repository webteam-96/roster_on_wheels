/** What a club still owes the district at the offline rate: its unpaid members, less any part payment. A club that paid
 *  online owes nothing here. Same rule as the app (district_club_dues_screen.dart `_pendingOffline`). */
export function offlinePending(c: { unpaidCount: number; offlinePerMemberRate: number; offlineAmount: number; offlinePaid: number }): number {
  return Math.min(c.unpaidCount * c.offlinePerMemberRate, Math.max(0, c.offlineAmount - c.offlinePaid));
}
