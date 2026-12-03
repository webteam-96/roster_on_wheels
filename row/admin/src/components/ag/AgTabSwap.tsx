"use client";

// Tab content crossfade (owner 3 Dec: tabs keep the page and change only the content, smoothly, with no reload look).
// Wrap the content UNDER a tab bar; the tab bar stays still and only this part fades.
// - No `id`: the content stays mounted and whatever changes inside a transition crossfades (route tabs, and in-page
//   tabs that keep visited tabs mounted so a revisit is instant).
// - `id`: the content is replaced per id (fade out, fade in); use when each tab is a different component.
// In-page tabs must switch inside startTransition(...) so React runs the animation; Links and router.replace already do.
// Timing: styles/page-transitions.css (.ag-tab-in / .ag-tab-out / .ag-tab-swap).
import { ViewTransition, type ReactNode } from "react";

export default function AgTabSwap({ id, className, children }: { id?: string; className?: string; children: ReactNode }) {
  if (id === undefined) {
    return (
      <ViewTransition default="none" update="ag-tab-swap">
        <div className={className}>{children}</div>
      </ViewTransition>
    );
  }
  return (
    <ViewTransition key={id} default="none" enter="ag-tab-in" exit="ag-tab-out">
      <div className={className}>{children}</div>
    </ViewTransition>
  );
}
