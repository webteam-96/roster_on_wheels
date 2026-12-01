import { describe, expect, it } from "vitest";
import { PAYMENTS_ENABLED, platformMoneyAllowed, refundable, toPaise, type PaymentRow } from "./money";

describe("events money helpers", () => {
  it("is off unless the env switch is exactly true", () => {
    expect(PAYMENTS_ENABLED).toBe(process.env.NEXT_PUBLIC_EVENTS_PAYMENTS_ENABLED === "true");
  });

  it("reads typed amounts as integer paise", () => {
    expect(toPaise("12")).toBe(1200);
    expect(toPaise(" 12.5 ")).toBe(1250);
    expect(toPaise("0.07")).toBe(7);
    expect(toPaise("19.99")).toBe(1999);
    for (const bad of ["", "-1", "1.234", "1e3", "abc", "1,000"]) expect(toPaise(bad)).toBeNaN();
  });

  it("refunds only what is left of a paid payment", () => {
    const p = { id: "p", amountPaise: 5000, status: "paid", createdAt: "" } as PaymentRow;
    expect(refundable(p)).toBe(5000);
    expect(refundable({ ...p, refundedPaise: 2000 })).toBe(3000);
    expect(refundable({ ...p, refundedPaise: 5000 })).toBe(0);
    expect(refundable({ ...p, status: "failed" })).toBe(0);
  });
});

describe("platformMoneyAllowed", () => {
  it("needs both a ROW SuperAdmin and payments on", () => {
    expect(platformMoneyAllowed(true, true)).toBe(true);
    expect(platformMoneyAllowed(false, true)).toBe(false);
    expect(platformMoneyAllowed(true, false)).toBe(false);
  });
});
