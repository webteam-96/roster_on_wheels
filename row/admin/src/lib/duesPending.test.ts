import { describe, expect, it } from "vitest";
import { offlinePending } from "./duesPending";

// 4 members at 100 each
const club = (unpaidCount: number, offlinePaid: number) => ({ unpaidCount, offlinePaid, offlinePerMemberRate: 100, offlineAmount: 400 });

describe("offlinePending", () => {
  it("is the full amount when nothing is paid", () => expect(offlinePending(club(4, 0))).toBe(400));
  it("is nothing for a club that paid online", () => expect(offlinePending(club(0, 0))).toBe(0));
  it("counts only members added after an online payment", () => expect(offlinePending(club(1, 0))).toBe(100));
  it("takes off members paid offline", () => expect(offlinePending(club(2, 200))).toBe(200));
  it("takes off a part payment to one of two accounts", () => expect(offlinePending(club(4, 150))).toBe(250));
});
