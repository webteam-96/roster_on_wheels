"use client";

// Person avatar for the club admin pages: the photo when it loads, the initials when there is none or it is broken.
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cx } from "@/utils/cx";

export const initialsOf = (name: string) =>
  name.split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w[0] ?? "")).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";

export function PersonMark({ name, src, className = "size-10" }: { name: string; src?: string | null; className?: string }) {
  return (
    <Avatar className={cx(className, "shrink-0 border border-separator-border")}>
      {src && <AvatarImage src={src} alt="" className="object-cover" />}
      <AvatarFallback className="bg-background-tertiary-default text-body-semibold text-text-secondary">{initialsOf(name)}</AvatarFallback>
    </Avatar>
  );
}

/** Date tile for a dated row: day over month, as on the overview's upcoming events. */
export function DateTile({ iso, muted = false }: { iso: string; muted?: boolean }) {
  const d = new Date(`${iso.slice(0, 10)}T00:00:00`);
  return (
    <div className={cx("flex w-12 shrink-0 flex-col items-center rounded-lg px-1 py-1.5", muted ? "bg-background-secondary-default" : "bg-background-tertiary-default")}>
      <span className="text-headline-semibold tabular-nums text-text-primary">{d.getDate()}</span>
      <span className="text-caption-1-medium text-text-secondary">{d.toLocaleString(undefined, { month: "short" })}</span>
    </div>
  );
}
