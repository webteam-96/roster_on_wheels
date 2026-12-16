import { describe, expect, it } from "vitest";
import { newSection, SECTION_TYPES } from "./landing";

describe("newSection", () => {
  it("makes ids the Events server accepts", () => {
    for (const type of SECTION_TYPES) expect(newSection(type).id).toMatch(/^[a-z0-9-]{1,40}$/);
  });
});
