import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const nextRouter = { push: vi.fn(), replace: vi.fn(), back: vi.fn(), forward: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => nextRouter }));
vi.mock("react", () => ({ useMemo: (f: () => unknown) => f() }));

const { isOtherPage, registerCurtain, useRouter } = await import("./curtainRouter");

describe("curtainRouter", () => {
  beforeEach(() => {
    vi.stubGlobal("window", { location: { pathname: "/clubs/31753/documents", origin: "http://x" } });
    Object.values(nextRouter).forEach((f) => f.mockClear());
  });
  afterEach(() => vi.unstubAllGlobals());

  it("another path is another page; a query, a hash or an absolute URL is not", () => {
    expect(isOtherPage("/clubs/31753/members")).toBe(true);
    expect(isOtherPage("/clubs/31753/documents?tab=2")).toBe(false);
    expect(isOtherPage("/clubs/31753/documents#top")).toBe(false);
    expect(isOtherPage("https://example.org/x")).toBe(false);
    expect(isOtherPage("//example.org/x")).toBe(false);
  });

  it("push to another page waits for the curtain; a tab change goes at once", () => {
    const pending: Array<() => void> = [];
    const unregister = registerCurtain((go) => pending.push(go));
    const router = useRouter();

    router.push("/clubs/31753/members");
    expect(nextRouter.push).not.toHaveBeenCalled();
    pending[0]();
    expect(nextRouter.push).toHaveBeenCalledWith("/clubs/31753/members", undefined);

    router.replace("/clubs/31753/documents?tab=2", { scroll: false });
    expect(nextRouter.replace).toHaveBeenCalledWith("/clubs/31753/documents?tab=2", { scroll: false });
    expect(pending).toHaveLength(1);
    unregister();
  });

  it("without a curtain (not mounted) it navigates at once", () => {
    useRouter().push("/clubs/31753/members");
    expect(nextRouter.push).toHaveBeenCalledOnce();
  });
});
