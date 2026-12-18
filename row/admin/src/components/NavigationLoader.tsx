"use client";

/**
 * Page change curtain (owner 18 Dec: no white "page load" screen on any click; a curtain transition like
 * motion.dev's "curtains, mixed": one effect covers, another reveals).
 *
 *  - Cover: navy blinds drop from the top, one after another.
 *  - Reveal: when the new route is there, the whole curtain wipes away upwards in one piece.
 *  - When the next page is slow, a loader fades in on the curtain after the cover. It never shows on a quick change.
 *
 * App Router has no router events, so a capture-phase click listener on internal links starts the cover and holds the
 * link's navigation until the curtain is closed (the old page goes under it, not the new one); the pathname / query
 * change ends it. router.push / replace to another page go through the curtain too (lib/curtainRouter's useRouter).
 * Clicks that only change the query (tabs such as ?tab=x) and links inside a tab bar (role="tablist" or
 * data-curtain="off") do not draw the curtain: the page stays and its content swaps in place. A safety timeout
 * lifts the curtain if a click resolves to no navigation.
 */

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { animate, stagger, type AnimationPlaybackControls } from "motion";
import RotaryLoader from "@/components/RotaryLoader";
import { BASE_PATH } from "@/lib/basePath";
import { registerCurtain } from "@/lib/curtainRouter";

const BLINDS = 6;
const EASE = [0.76, 0, 0.24, 1] as const;
const LOADER_AFTER_MS = 250; // after the cover: a quick page never shows the loader
const SAFETY_MS = 12000;

type Phase = "idle" | "covering" | "covered" | "revealing";

export default function NavigationLoader() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter(); // the same instance on every render
  const pendingGo = useRef<(() => void) | null>(null); // a link's navigation, held until the curtain is closed
  const rootRef = useRef<HTMLDivElement>(null);
  const phase = useRef<Phase>("idle");
  const arrived = useRef(false); // the route changed while the curtain was up
  const anim = useRef<AnimationPlaybackControls | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const [active, setActive] = useState(false);
  const [slow, setSlow] = useState(false);
  const routeKey = `${pathname}?${searchParams?.toString() ?? ""}`;
  const lastRoute = useRef(routeKey);

  const clearTimers = () => { timers.current.forEach(clearTimeout); timers.current = []; };
  const blinds = () => Array.from(rootRef.current?.querySelectorAll<HTMLElement>("[data-blind]") ?? []);
  const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const finish = () => {
    clearTimers();
    phase.current = "idle";
    arrived.current = false;
    const root = rootRef.current;
    if (root) root.style.clipPath = "";
    delete document.documentElement.dataset.curtain;
    blinds().forEach((b) => { b.style.transform = "scaleY(0)"; });
    setSlow(false);
    setActive(false);
  };

  const reveal = () => {
    const root = rootRef.current;
    if (!root || phase.current === "revealing" || phase.current === "idle") return;
    clearTimers();
    phase.current = "revealing";
    setSlow(false);
    anim.current?.stop();
    if (reduced()) { finish(); return; }
    anim.current = animate(root, { clipPath: ["inset(0% 0% 0% 0%)", "inset(0% 0% 100% 0%)"] }, { duration: 0.5, ease: EASE });
    anim.current.finished.then(() => { if (phase.current === "revealing") finish(); }, () => {});
  };

  const cover = (go?: () => void) => {
    const root = rootRef.current;
    if (!root) { go?.(); return; }
    if (phase.current === "covering") { if (go) pendingGo.current = go; return; }
    if (phase.current === "covered") { go?.(); return; }
    pendingGo.current = go ?? null;
    anim.current?.stop();
    clearTimers();
    arrived.current = false;
    root.style.clipPath = "";
    document.documentElement.dataset.curtain = "on"; // page-transitions.css: no view transition under the curtain
    setActive(true);
    const fromRevealing = phase.current === "revealing";
    phase.current = "covering";
    timers.current.push(setTimeout(reveal, SAFETY_MS));
    const covered = () => {
      if (phase.current !== "covering") return;
      phase.current = "covered";
      const next = pendingGo.current;
      pendingGo.current = null;
      if (next) next(); // the old page stays under the curtain until it is closed, then the route changes
      else if (arrived.current) { reveal(); return; }
      timers.current.push(setTimeout(() => { if (phase.current === "covered") setSlow(true); }, LOADER_AFTER_MS));
    };
    if (fromRevealing || reduced()) {
      blinds().forEach((b) => { b.style.transform = "scaleY(1)"; });
      covered();
      return;
    }
    anim.current = animate(blinds(), { scaleY: [0, 1] }, { duration: 0.36, ease: EASE, delay: stagger(0.04) });
    anim.current.finished.then(covered, () => {});
  };

  // Route (path or query) changed: the new page is there, lift the curtain (after the cover has closed).
  useEffect(() => {
    if (routeKey === lastRoute.current) return;
    lastRoute.current = routeKey;
    if (phase.current === "covered") reveal();
    else if (phase.current === "covering") arrived.current = true;
  }, [routeKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      // Modified clicks (new tab), other buttons and handled clicks are not page changes here.
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const anchor = (e.target as HTMLElement | null)?.closest("a");
      if (!anchor) return;
      const href = anchor.getAttribute("href");
      if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:")) return;
      if (anchor.target && anchor.target !== "_self") return;
      if (anchor.hasAttribute("download")) return;
      if (anchor.closest('[role="tablist"], [data-curtain="off"]')) return; // tabs swap in place

      let url: URL;
      try { url = new URL(anchor.href, window.location.href); } catch { return; }
      if (url.origin !== window.location.origin) return;
      // Same page, other query (a tab) or the same address: no curtain.
      if (url.pathname === window.location.pathname) return;
      // Only the admin's own pages: not files, route handlers or paths outside the base path (those load normally).
      if (BASE_PATH && url.pathname !== BASE_PATH && !url.pathname.startsWith(`${BASE_PATH}/`)) return;
      const path = url.pathname.slice(BASE_PATH.length) || "/";
      if (path.startsWith("/api/") || /\.[a-z0-9]+$/i.test(path)) return;
      e.preventDefault(); // the Link sees this and leaves the navigation to the curtain
      cover(() => router.push(path + url.search + url.hash));
    };
    const onShow = () => cover();
    const unregister = registerCurtain((go) => cover(go)); // router.push / replace from lib/curtainRouter

    document.addEventListener("click", onClick, true);
    window.addEventListener("nav-loader:show", onShow);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("nav-loader:show", onShow);
      unregister();
      clearTimers();
      anim.current?.stop();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div
      ref={rootRef}
      data-page-curtain
      aria-hidden={!active}
      className="fixed inset-0 z-9999 flex"
      style={{ visibility: active ? "visible" : "hidden", pointerEvents: active ? "auto" : "none" }}
    >
      {Array.from({ length: BLINDS }, (_, i) => (
        // -mr-px: no hairline gaps between blinds on fractional widths.
        <div key={i} data-blind className="-mr-px h-full flex-1 origin-top bg-accent-950" style={{ transform: "scaleY(0)" }} />
      ))}
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none absolute inset-0 flex items-center justify-center transition-opacity duration-300"
        style={{ opacity: slow ? 1 : 0 }}
      >
        {slow && (
          <span className="flex flex-col items-center gap-3 rounded-lg bg-white/95 px-6 py-5">
            <RotaryLoader size="lg" />
            <span className="text-sm text-slate-600">Loading</span>
          </span>
        )}
      </div>
    </div>
  );
}
