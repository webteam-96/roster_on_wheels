import { describe, expect, it } from "vitest";
import { moneyText } from "./money";

describe("moneyText", () => {
  it("drops a third decimal and beyond", () => {
    expect(moneyText("12.345")).toBe("12.34");
    expect(moneyText("0.999999")).toBe("0.99");
    expect(moneyText("1,005")).toBe("1,00"); // a comma typed as the decimal mark
  });

  it("leaves amounts with up to two decimals, and unfinished typing, alone", () => {
    for (const text of ["", "12", "12.", "12.3", "12.34", "-5.25", "1000000"]) expect(moneyText(text)).toBe(text);
  });

  it("does not round up", () => {
    expect(Number(moneyText("1.019"))).toBe(1.01);
  });
});
