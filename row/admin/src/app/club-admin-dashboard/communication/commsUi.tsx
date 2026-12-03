"use client";

// BoardUI bits shared by the Communication tab's sections (events, announcements, documents, newsletters,
// mass email, subgroups, web links): the row "more" menu and the busy glyph for saving buttons.
import { useState, type ReactNode } from "react";
import Link from "next/link";
import { RiMoreLine } from "@remixicon/react";
import { ButtonLink, buttonStyles } from "@/components/base/buttons/button";
import { RiAddLine } from "@remixicon/react";
import { appLocale } from "@/lib/appFormat";
import { Dropdown, DropdownItem, DropdownPopover, DropdownTrigger } from "@/components/base/dropdown/dropdown";
import { MENU_ITEM, MENU_ITEM_COMPACT, MENU_ITEM_INTERACTIVE } from "@/components/base/dropdown/menu-styles";
import { SpinnerGlyph } from "@/components/base/spinner/spinner";
import { cx } from "@/utils/cx";

export interface RowMenuItem {
  label: string;
  onSelect?: () => void;
  /** Renders a real link (middle-click, open in new tab) instead of a button. */
  href?: string;
  danger?: boolean;
}

/** BoardUI Dropdown behind a ghost "more" button; picking an item closes the menu. */
export function RowMenu({ items, label = "Row actions" }: { items: (RowMenuItem | false)[]; label?: string }) {
  const [open, setOpen] = useState(false);
  const shown = items.filter((i): i is RowMenuItem => !!i);
  return (
    <Dropdown isOpen={open} onOpenChange={setOpen}>
      <DropdownTrigger
        aria-label={label}
        className={cx(buttonStyles.base, buttonStyles.size.small, buttonStyles.variant.ghost, buttonStyles.iconOnlySize.small, "shrink-0")}
      >
        <RiMoreLine className="size-[18px]" aria-hidden />
      </DropdownTrigger>
      <DropdownPopover aria-label={label} placement="bottom end" variant="compact" className="w-40">
        {shown.map((it) => {
          const cls = cx("text-body-medium", it.danger && "text-text-destructive");
          return it.href ? (
            <Link key={it.label} href={it.href} onClick={() => setOpen(false)} className={cx(MENU_ITEM, MENU_ITEM_COMPACT, MENU_ITEM_INTERACTIVE, cls)}>
              {it.label}
            </Link>
          ) : (
            <DropdownItem key={it.label} className={cls} onSelect={() => { setOpen(false); it.onSelect?.(); }}>
              {it.label}
            </DropdownItem>
          );
        })}
      </DropdownPopover>
    </Dropdown>
  );
}

/** Busy glyph for a Button's leadingIcon while it saves (inherits the button's text colour). */
export function Busy({ className }: { className?: string }) {
  return <SpinnerGlyph size="sm" className={cx("text-current", className)} />;
}

/** Calendar tile for a list row: short month over the day number. */
export function DateTile({ iso }: { iso?: string | null }) {
  const d = iso ? new Date(iso) : null;
  const ok = !!d && !isNaN(d.getTime());
  return (
    <div aria-hidden className="flex w-12 shrink-0 flex-col items-center rounded-lg border border-separator-border bg-background-secondary-default py-1.5">
      <span className="text-caption-1-medium text-text-secondary">{ok ? d!.toLocaleDateString(appLocale(), { month: "short" }) : "No"}</span>
      <span className="text-title-3-semibold tabular-nums text-text-primary">{ok ? d!.getDate() : "date"}</span>
    </div>
  );
}

/** One list row: date tile, optional thumbnail, title + meta line (opens the record), row menu on the right. */
export function ItemRow({ date, thumb, title, meta, onOpen, actions }: {
  date?: string | null; thumb?: ReactNode; title: string; meta: ReactNode; onOpen: () => void; actions: ReactNode;
}) {
  return (
    <li className="flex items-center gap-4 px-6 py-3 hover:bg-background-secondary-default">
      <div
        role="button"
        tabIndex={0}
        onClick={onOpen}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpen(); } }}
        className="flex min-w-0 flex-1 cursor-pointer items-center gap-4 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
      >
        <DateTile iso={date} />
        {thumb}
        <div className="min-w-0 flex-1">
          <p className="m-0 truncate text-body-semibold text-text-primary">{title || "–"}</p>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-caption-1-medium text-text-secondary">{meta}</div>
        </div>
      </div>
      {actions}
    </li>
  );
}

/** Designed empty list: what lives here, why it is empty, and the real action that fills it. */
export function EmptyList({ title, body, addHref, addLabel }: { title: string; body: string; addHref?: string; addLabel?: string }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 py-12 text-center">
      <p className="m-0 text-headline-semibold text-text-primary">{title}</p>
      <p className="m-0 max-w-md text-body-regular text-text-secondary">{body}</p>
      {addHref && <ButtonLink href={addHref} size="small" variant="secondary" leadingIcon={RiAddLine}>{addLabel ?? "Add"}</ButtonLink>}
    </div>
  );
}
