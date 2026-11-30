import { afterEach, describe, expect, it, vi } from "vitest";
import { confirmDialog, setConfirmListener } from "./confirm";

describe("confirmDialog", () => {
  afterEach(() => setConfirmListener(null));

  it("resolves true when the host confirms", async () => {
    setConfirmListener((_o, resolve) => resolve(true));
    await expect(confirmDialog({ message: "Delete?" })).resolves.toBe(true);
  });

  it("resolves false when the host cancels, and passes the options through", async () => {
    const seen = vi.fn();
    setConfirmListener((o, resolve) => { seen(o); resolve(false); });
    await expect(confirmDialog({ message: "Delete?", destructive: true })).resolves.toBe(false);
    expect(seen).toHaveBeenCalledWith({ message: "Delete?", destructive: true });
  });

  it("resolves false when no host is mounted", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(confirmDialog({ message: "Delete?" })).resolves.toBe(false);
  });
});
