"use client";

/**
 * useRouter with the page curtain (components/NavigationLoader): router.push / router.replace to another page close the
 * curtain over the old page first, then navigate. A change of query only (a tab, a filter) navigates at once, as do
 * absolute URLs. Same API as next/navigation's useRouter; without a mounted curtain (tests) it is that router unchanged.
 */

import { useMemo } from "react";
import { useRouter as useNextRouter } from "next/navigation";
import { BASE_PATH } from "@/lib/basePath";

type Go = () => void;
let curtain: ((go: Go) => void) | null = null;

/** NavigationLoader registers its cover function here; returns the unregister function. */
export function registerCurtain(cover: (go: Go) => void): () => void {
  curtain = cover;
  return () => { if (curtain === cover) curtain = null; };
}

/** True when href is another admin page than the open one (its path differs, not only its query). */
export function isOtherPage(href: string): boolean {
  if (typeof window === "undefined" || !href.startsWith("/") || href.startsWith("//")) return false;
  const current = window.location.pathname.slice(BASE_PATH.length) || "/";
  const target = new URL(href, window.location.origin).pathname;
  return target !== current;
}

export function useRouter(): ReturnType<typeof useNextRouter> {
  const router = useNextRouter();
  return useMemo(() => {
    const viaCurtain = (href: string, go: Go) => {
      if (curtain && isOtherPage(href)) curtain(go);
      else go();
    };
    return {
      ...router,
      push: (href, options) => viaCurtain(href, () => router.push(href, options)),
      replace: (href, options) => viaCurtain(href, () => router.replace(href, options)),
    };
  }, [router]);
}
