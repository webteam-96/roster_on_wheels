import { describe, expect, it } from "vitest";
import { qs, splitList } from "@/lib/events/shared";
import { clampField } from "@/lib/events/badges";
import { actionsFor } from "@/lib/events/exhibitors";
import { canRetry } from "@/lib/events/messaging";

describe("events helpers", () => {
  it("qs keeps only set values and encodes them", () => {
    expect(qs({ a: 1, b: "", c: undefined, d: null, e: "x y", f: false })).toBe("?a=1&e=x+y&f=false");
    expect(qs({ a: undefined })).toBe("");
  });

  it("splitList splits on commas and lines", () => {
    expect(splitList(" a@x.org, b@x.org\n\nc@x.org ")).toEqual(["a@x.org", "b@x.org", "c@x.org"]);
  });

  it("clampField keeps a badge field on the page and snaps to 0.5 mm", () => {
    expect(clampField({ field_id: "name", x: 100, y: -3, width: 60, height: 8 }, 105, 148)).toMatchObject({ x: 45, y: 0 });
    expect(clampField({ field_id: "name", x: 10.3, y: 20.8, width: 200, height: 8 }, 105, 148)).toMatchObject({ x: 0, width: 105, y: 21 });
  });

  it("exhibitor actions follow the status", () => {
    expect(actionsFor("pending")).toEqual(["approve", "reject", "remove"]);
    expect(actionsFor("unknown")).toEqual(["remove"]);
  });

  it("only failed messages that are not links or codes can be retried", () => {
    const m = { id: "1", channel: "email", recipient: "", summary: "", attempts: 1, createdAt: "" };
    expect(canRetry({ ...m, status: "failed", purpose: "confirmation" })).toBe(true);
    expect(canRetry({ ...m, status: "failed", purpose: "invitation" })).toBe(false);
    expect(canRetry({ ...m, status: "sent", purpose: "confirmation" })).toBe(false);
  });
});
