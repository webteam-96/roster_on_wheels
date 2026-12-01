import { describe, expect, it } from "vitest";
import { sameRccGoal, sameText } from "./dsgRccDuplicates";

describe("dsgRccDuplicates", () => {
  const rcc = ["Service projects", "Annual Fund contributions"];
  it("matches an RCC goal by words, plurals and contained names", () => {
    expect(sameRccGoal("service project", rcc)).toBe("Service projects");
    expect(sameRccGoal("Service projects done", rcc)).toBe("Service projects");
    expect(sameRccGoal("Annual fund contribution", rcc)).toBe("Annual Fund contributions");
    expect(sameRccGoal("Blood donation camps", rcc)).toBeNull();
    expect(sameRccGoal("", rcc)).toBeNull();
  });
  it("sameText ignores case, punctuation and & vs and", () => {
    expect(sameText("Youth & Exchange!", "youth and exchanges")).toBe(true);
    expect(sameText("", "")).toBe(false);
  });
});
