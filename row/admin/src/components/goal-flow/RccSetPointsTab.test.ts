import { describe, expect, it } from "vitest";
import { pointsFor } from "./RccSetPointsTab";

// The example line must follow the API's RCC points rule (GoalFlowController.RccPointsOf).
const item = (o: Partial<Parameters<typeof pointsFor>[0]> = {}) => ({
  itemNo: 1, category: "C", title: "T", points: 2, perUnit: 5, isBonus: false, bonusPoints: 0, minBonus: 0, maxBonus: 0, ...o,
});

describe("pointsFor", () => {
  it("gives points per whole block of achieved", () => {
    expect(pointsFor(item(), 12)).toEqual({ base: 4, bonus: 0 });
    expect(pointsFor(item(), 0)).toEqual({ base: 0, bonus: 0 });
  });
  it("bonus without min/max is always added", () => {
    expect(pointsFor(item({ isBonus: true, bonusPoints: 10 }), 5)).toEqual({ base: 2, bonus: 10 });
  });
  it("bonus needs min; max caps the counted achieved", () => {
    const it2 = item({ isBonus: true, bonusPoints: 10, minBonus: 8, maxBonus: 10 });
    expect(pointsFor(it2, 7)).toEqual({ base: 2, bonus: 0 });
    expect(pointsFor(it2, 30)).toEqual({ base: 4, bonus: 10 });
  });
});
