import { describe, expect, it } from "vitest";
import { DEFAULT_BRAND } from "./brand";
import { merchantFrom } from "./merchantInfo";

describe("merchantFrom", () => {
  it("uses the product name while the operating company is not set, so legal text never reads blank", () => {
    expect(merchantFrom(DEFAULT_BRAND).legalName).toBe(DEFAULT_BRAND.productName);
  });
  it("uses the configured company name when there is one", () => {
    const brand = { ...DEFAULT_BRAND, support: { ...DEFAULT_BRAND.support, legalName: "Example Company Ltd" } };
    expect(merchantFrom(brand).legalName).toBe("Example Company Ltd");
  });
});
