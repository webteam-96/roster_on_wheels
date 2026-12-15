import { describe, expect, it, vi } from "vitest";

vi.mock("@/services/api", () => ({ apiClient: {}, publicApiClient: {} }));
vi.mock("file-saver", () => ({ saveAs: vi.fn() }));

import { approvalError, isRowApproval } from "./approvals";
import { EventsApiError } from "./http";
import { noticeHref } from "./notices";

const ID = "0198c0de-0000-7000-8000-000000000001";

describe("Events catch-up 15 Dec", () => {
  it("opens the ROW page for each Events notice link", () => {
    expect(noticeHref(`/event/${ID}`)).toBe(`/events/${ID}`);
    expect(noticeHref(`/event/${ID}/finance`)).toBe(`/events/${ID}/finance`);
    expect(noticeHref(`/event/${ID}#event-details`)).toBe(`/events/${ID}/edit`);
    expect(noticeHref(`/event/${ID}/gate/booths`)).toBe(`/events/${ID}/gate?tab=booths`);
    expect(noticeHref(`/event/${ID}?comments=event.contact`)).toBe(`/events/${ID}?comments=event.contact`);
    expect(noticeHref(`/event/${ID}/unknown`)).toBe(`/events/${ID}`);
    expect(noticeHref("https://example.org")).toBeUndefined();
  });

  it("keeps only the approval kinds ROW uses and names open setup items", () => {
    expect(["go_live", "refund", "fund_transfer", "bank_account"].filter((kind) => isRowApproval({ kind }))).toEqual(["go_live", "refund"]);
    expect(approvalError(new EventsApiError(409, "SETUP_NOT_READY", "x", { items: ["event.contact"] }))).toContain("Contact email or phone");
  });
});
