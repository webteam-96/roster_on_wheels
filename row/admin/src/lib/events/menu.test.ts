import { describe, expect, it } from "vitest";
import { EVENTS_MENU_PATH, eventsMenuVisible, keepNavItem } from "./menu";

describe("Events menu visibility (plan E12)", () => {
  it("is hidden while the events_qr switch is off, even for a SuperAdmin", () => {
    expect(eventsMenuVisible(false, true, null)).toBe(false);
    expect(eventsMenuVisible(false, false, 3)).toBe(false);
  });
  it("shows for a SuperAdmin whenever the switch is on", () => {
    expect(eventsMenuVisible(true, true, null)).toBe(true);
    expect(eventsMenuVisible(true, true, 0)).toBe(true);
  });
  it("needs at least one manageable scope for everyone else", () => {
    expect(eventsMenuVisible(true, false, 1)).toBe(true);
    expect(eventsMenuVisible(true, false, 0)).toBe(false);
    expect(eventsMenuVisible(true, false, null)).toBe(false);
  });
  it("filters only the Events entry", () => {
    expect(keepNavItem(EVENTS_MENU_PATH, false)).toBe(false);
    expect(keepNavItem(EVENTS_MENU_PATH, true)).toBe(true);
    expect(keepNavItem("/club-admin-dashboard/grants", false)).toBe(true);
    expect(keepNavItem("/club-admin-dashboard/events", false)).toBe(false);
    expect(keepNavItem("/district-admin-dashboard/events", false)).toBe(false);
    expect(keepNavItem("/district-admin-dashboard/events", true)).toBe(true);
  });
});
