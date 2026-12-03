import { afterEach, describe, expect, it } from "vitest";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { clearAgDataCache, prefetchAgData, useAgData, type AgData } from "./useAgData";

// No DOM library in this repo: the probe renders nothing, so React only needs a container it can attach listeners to.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// The few browser globals react-dom touches when committing a tree that renders nothing.
const listeners = { addEventListener() {}, removeEventListener() {} };
const fakeWindow = { document: { activeElement: null }, HTMLIFrameElement: class {} };
(globalThis as { window?: object }).window ??= fakeWindow;
const container = { nodeType: 1, nodeName: "DIV", tagName: "DIV", namespaceURI: "http://www.w3.org/1999/xhtml", ownerDocument: { defaultView: fakeWindow, ...listeners }, ...listeners } as unknown as Element;

function deferred<T>() {
  let resolve!: (v: T) => void, reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

async function mount(key: string, fetcher: () => Promise<string>) {
  const seen: AgData<string>[] = [];
  function Probe() { seen.push(useAgData(key, fetcher)); return null; }
  const root = createRoot(container);
  await act(async () => { root.render(createElement(Probe)); });
  return { seen, last: () => seen[seen.length - 1], unmount: () => act(() => root.unmount()) };
}

afterEach(() => clearAgDataCache());

describe("useAgData", () => {
  it("a page opened during its prefetch waits for that request instead of starting another", async () => {
    const pre = deferred<string>();
    let calls = 0;
    prefetchAgData("p", () => { calls++; return pre.promise; });
    const page = await mount("p", () => { calls++; return Promise.resolve("second"); });
    expect(calls).toBe(1);
    expect(page.last()).toMatchObject({ loading: true, data: undefined });
    await act(async () => { pre.resolve("prefetched"); });
    expect(page.last()).toMatchObject({ loading: false, data: "prefetched" });
    await page.unmount();

    prefetchAgData("p", () => { calls++; return Promise.resolve("again"); }); // cached: no request
    expect(calls).toBe(1);
  });

  it("shows loading only on the first load, then serves the cache at once with a quiet refresh", async () => {
    const first = deferred<string>();
    const a = await mount("k", () => first.promise);
    expect(a.last()).toMatchObject({ loading: true, refreshing: false, data: undefined });
    await act(async () => { first.resolve("v1"); });
    expect(a.last()).toMatchObject({ loading: false, refreshing: false, data: "v1" });
    await a.unmount();

    const second = deferred<string>();
    const b = await mount("k", () => second.promise);
    expect(b.seen[0]).toMatchObject({ data: "v1", loading: false }); // very first render already has the data
    expect(b.last()).toMatchObject({ data: "v1", loading: false, refreshing: true });
    await act(async () => { second.resolve("v2"); });
    expect(b.last()).toMatchObject({ data: "v2", refreshing: false });
    await b.unmount();
  });

  it("keeps the last good data when a refresh fails, and reports the error when there is none", async () => {
    const ok = await mount("e", () => Promise.resolve("good"));
    await ok.unmount();
    const bad = await mount("e", () => Promise.reject(new Error("down")));
    expect(bad.last()).toMatchObject({ data: "good", error: null, loading: false, refreshing: false });
    await bad.unmount();

    const fresh = await mount("other", () => Promise.reject(new Error("down")));
    expect(fresh.last().data).toBeUndefined();
    expect(fresh.last().loading).toBe(false);
    expect((fresh.last().error as Error).message).toBe("down");
    await fresh.unmount();
  });
});
