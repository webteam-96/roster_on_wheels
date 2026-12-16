import { describe, expect, it } from "vitest";
import { boothUsername } from "./gate";

describe("boothUsername", () => {
  it.each(["Main gate", "A", "मुख्य द्वार", "Gate #1 (north)", "x".repeat(80), "  "])("makes a name the Events server accepts from %j", (name) => {
    expect(boothUsername(name)).toMatch(/^[A-Za-z0-9._-]{3,50}$/);
  });
  it("keeps the scanner's name readable", () => expect(boothUsername("Main gate")).toBe("main-gate"));
});
