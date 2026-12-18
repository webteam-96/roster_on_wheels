"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRouter } from "@/lib/curtainRouter";
import { cx } from "@/utils/cx";

/** Corner piece that rounds the navy hero where it meets the notch (an inverted radius). */
const CORNER = "radial-gradient(circle at 100% 100%, transparent 19.5px, var(--color-background-full) 20px)";
/** Set when a tab is clicked, read once by the next page's tabs: the landing ripple plays after a switch only. */
const RIPPLE_KEY = "hero-tab-ripple";

/**
 * Tabs cut into the top-left corner of a navy AgHero (owner 6 Dec): the hero's corner is notched out in the page
 * colour with curved edges, and the tabs sit in the notch. The active tab is a navy pill, so it reads as part of the
 * hero. Each tab is its own URL; AgHero leaves room for the notch when it has tabs. The notch sits 1px out so it
 * covers the hero's border.
 *
 * Switching tabs (styles/page-transitions.css): the pill moves to the new tab like a water droplet (view transition
 * hero-tab-pill), the hero text and the list crossfade, and the pill sends out a ripple when it lands. The tabs start
 * the view transition themselves: the pages draw after their sign-in check, outside the navigation's transition, so
 * React would not animate the switch. Without view transitions or with reduced motion the link just navigates.
 */
function switchWithTransition(e: React.MouseEvent<HTMLAnchorElement>, href: string, push: (href: string) => void, label: string) {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  if (typeof document.startViewTransition !== "function" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  e.preventDefault();
  const isOpen = () =>
    !!document.querySelector(`nav[aria-label="${CSS.escape(label)}"] a[aria-current="page"][href$="${CSS.escape(href)}"]`);
  document.startViewTransition(() => {
    push(href);
    // Hold the old frame until the new tab is drawn (at most 1.5s, then animate whatever is there). Timers, not
    // requestAnimationFrame: the browser does not draw frames while it holds the old one.
    return new Promise<void>((resolve) => {
      const start = performance.now();
      const check = () => (isOpen() || performance.now() - start > 1500 ? resolve() : setTimeout(check, 16));
      setTimeout(check, 16);
    });
  });
}
export default function HeroTabs({ tabs, label }: { tabs: { href: string; label: string }[]; label: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const [ripple, setRipple] = useState(false);
  useEffect(() => {
    try {
      if (sessionStorage.getItem(RIPPLE_KEY) !== pathname) return;
      sessionStorage.removeItem(RIPPLE_KEY);
    } catch { return; }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-shot animation flag read from sessionStorage
    setRipple(true);
    const t = setTimeout(() => setRipple(false), 1200);
    return () => clearTimeout(t);
  }, [pathname]);
  // On a narrow screen the strip scrolls: bring the open tab into view (no change when every tab already fits).
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    list.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [pathname]);

  return (
    // max-w: on a narrow screen the strip stays inside the hero (room left for the 20px corner) and scrolls sideways.
    <nav aria-label={label} data-curtain="off" className="absolute -start-px -top-px max-w-[calc(100%-19px)] rounded-ee-[20px] bg-background-full pe-2 pb-2">
      <span aria-hidden className="pointer-events-none absolute start-full top-0 size-5" style={{ background: CORNER }} />
      <span aria-hidden className="pointer-events-none absolute start-0 top-full size-5" style={{ background: CORNER }} />
      {/* -m/p: room for the focus ring, which the scroll box would clip. */}
      <ul ref={list} className="scrollbar-none -m-0.5 flex list-none items-center gap-1 overflow-x-auto p-0.5">
        {tabs.map((t, i) => {
          const selected = pathname === t.href;
          return (
            <li key={t.href}>
              <Link
                href={t.href}
                aria-current={selected ? "page" : undefined}
                onClick={(e) => {
                  if (selected) return;
                  try { sessionStorage.setItem(RIPPLE_KEY, t.href); } catch { /* no storage */ }
                  switchWithTransition(e, t.href, router.push, label);
                }}
                className={cx(
                  "relative flex h-9 items-center whitespace-nowrap rounded-full px-4 text-body-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-border-focus-ring",
                  selected ? "text-white" : "text-text-secondary hover:bg-background-secondary-hover hover:text-text-primary",
                  selected && ripple && "hero-tab-ripple",
                )}
              >
                {selected && (
                  <span aria-hidden className="absolute inset-0 rounded-full bg-accent-950" style={{ viewTransitionName: "hero-tab-pill" }} />
                )}
                <span className="relative" style={{ viewTransitionName: `hero-tab-label-${i}`, viewTransitionClass: "hero-tab-label" } as React.CSSProperties}>
                  {t.label}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
