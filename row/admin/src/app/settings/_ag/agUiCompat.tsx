"use client";

/**
 * Super admin settings pages: the shadcn-shaped API (Card, Table, Badge, Input, Select, Checkbox, Switch, Tabs, Label,
 * Textarea) rendered with the AG kit + BoardUI parts, so the long settings forms keep their logic untouched while they
 * draw in the AG dashboard design. Only for src/app/settings/** and src/app/admin/**.
 */

import {
  Children, createContext, forwardRef, isValidElement, useContext, useState,
  type ComponentProps, type HTMLAttributes, type KeyboardEvent, type ReactNode, type TdHTMLAttributes, type ThHTMLAttributes,
} from "react";
import { cx } from "@/utils/cx";
import { agTd, agTh } from "@/components/ag/AgUi";
import { Chip, type ChipColor } from "@/components/base/badges/chip";
import { Select as BSelect, SelectItem as BSelectItem } from "@/components/base/select/select";
import { Checkbox as BCheckbox } from "@/components/base/checkbox/checkbox";
import { Switch as BSwitch } from "@/components/base/switch/switch";
import AgTabSwap from "@/components/ag/AgTabSwap";

/* ---------- Card ---------- */

export const Card = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(({ className, ...p }, ref) => (
  <div ref={ref} className={cx("min-w-0 rounded-2lg border border-border-button-default bg-background-primary-default text-text-primary", stripLegacy(className))} {...p} />
));
Card.displayName = "Card";
export const CardHeader = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(({ className, ...p }, ref) => (
  <div ref={ref} className={cx("flex flex-col gap-1 p-6 pb-4", stripLegacy(className))} {...p} />
));
CardHeader.displayName = "CardHeader";
export const CardTitle = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement> & { as?: "div" | "h1" | "h2" }>(
  ({ className, as: Tag = "h2", ...p }, ref) => (
    <Tag ref={ref} className={cx("m-0 flex items-center gap-2 text-headline-semibold text-text-primary", stripType(className))} {...p} />
  ),
);
CardTitle.displayName = "CardTitle";
export const CardDescription = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(({ className, ...p }, ref) => (
  <div ref={ref} className={cx("m-0 text-body-regular text-text-secondary", stripType(className))} {...p} />
));
CardDescription.displayName = "CardDescription";
export const CardContent = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(({ className, ...p }, ref) => (
  <div ref={ref} className={cx("p-6 pt-0", stripLegacy(className))} {...p} />
));
CardContent.displayName = "CardContent";
export const CardFooter = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(({ className, ...p }, ref) => (
  <div ref={ref} className={cx("flex flex-wrap items-center justify-end gap-2 p-6 pt-0", stripLegacy(className))} {...p} />
));
CardFooter.displayName = "CardFooter";

/* ---------- Table (AgTable look: hairline frame, light head, row borders) ---------- */

// Old pages painted navy header rows and big bold heads; the AG table has a quiet light head.
const LEGACY_HEAD = /^(hover:)?(bg-primary|bg-muted(\/\d+)?|bg-\[#[0-9a-fA-F]+\]|bg-background-secondary-default|text-primary-foreground|text-white|text-base|font-semibold|font-bold|border-slate-\d+|bg-slate-\d+)$/;
const clean = (c: string | undefined, re: RegExp) => (c ?? "").split(/\s+/).filter((t) => t && !re.test(t)).join(" ");

export const Table = forwardRef<HTMLTableElement, HTMLAttributes<HTMLTableElement> & { bare?: boolean }>(({ className, bare, ...p }, ref) => {
  const table = <table ref={ref} className={cx("w-full border-collapse text-body-medium text-text-primary", stripType(className))} {...p} />;
  return bare ? table : <div className="relative w-full overflow-x-auto rounded-2lg border border-separator-border">{table}</div>;
});
Table.displayName = "Table";
export const TableHeader = forwardRef<HTMLTableSectionElement, HTMLAttributes<HTMLTableSectionElement>>(({ className, ...p }, ref) => (
  <thead ref={ref} className={cx(clean(className, LEGACY_HEAD))} {...p} />
));
TableHeader.displayName = "TableHeader";
export const TableBody = forwardRef<HTMLTableSectionElement, HTMLAttributes<HTMLTableSectionElement>>((p, ref) => <tbody ref={ref} {...p} />);
TableBody.displayName = "TableBody";
export const TableFooter = forwardRef<HTMLTableSectionElement, HTMLAttributes<HTMLTableSectionElement>>(({ className, ...p }, ref) => (
  <tfoot ref={ref} className={cx("bg-background-secondary-default text-body-medium", clean(className, LEGACY_HEAD))} {...p} />
));
TableFooter.displayName = "TableFooter";
export const TableRow = forwardRef<HTMLTableRowElement, HTMLAttributes<HTMLTableRowElement>>(({ className, ...p }, ref) => (
  <tr ref={ref} className={cx("data-[state=selected]:bg-background-secondary-default", clean(className, LEGACY_HEAD))} {...p} />
));
TableRow.displayName = "TableRow";
export const TableHead = forwardRef<HTMLTableCellElement, ThHTMLAttributes<HTMLTableCellElement>>(({ className, ...p }, ref) => {
  const sticky = /\bsticky\b/.test(className ?? "");
  return <th ref={ref} scope="col" className={cx(agTh, clean(className, LEGACY_HEAD), sticky && "bg-background-secondary-default")} {...p} />;
});
TableHead.displayName = "TableHead";
export const TableCell = forwardRef<HTMLTableCellElement, TdHTMLAttributes<HTMLTableCellElement>>(({ className, ...p }, ref) => (
  <td ref={ref} className={cx(agTd, className)} {...p} />
));
TableCell.displayName = "TableCell";
export const TableCaption = forwardRef<HTMLTableCaptionElement, HTMLAttributes<HTMLTableCaptionElement>>(({ className, ...p }, ref) => (
  <caption ref={ref} className={cx("mt-3 text-body-regular text-text-secondary", className)} {...p} />
));
TableCaption.displayName = "TableCaption";

/* ---------- Badge -> Chip (palette classes become the matching token colour) ---------- */

const BADGE_COLOR: Record<string, ChipColor> = { default: "blue", secondary: "neutral", destructive: "rose", outline: "gray" };
function colourFromClasses(c: string): ChipColor | null {
  if (/(green|emerald|lime|teal)-/.test(c)) return "lime";
  if (/(red|rose|pink)-|destructive/.test(c)) return "rose";
  if (/(amber|orange)-/.test(c)) return "orange";
  if (/yellow-/.test(c)) return "yellow";
  if (/(blue|sky|indigo)-|bg-primary/.test(c)) return "blue";
  if (/(purple|violet)-/.test(c)) return "purple";
  if (/(cyan)-/.test(c)) return "cyan";
  return null;
}
const COLOUR_CLASS = /^((hover|dark):)*(bg|text|border)-/;
export function Badge({ variant, className, children, color, ...p }: HTMLAttributes<HTMLSpanElement> & { variant?: "default" | "secondary" | "destructive" | "outline" | null }) {
  void color;
  const chip = colourFromClasses(className ?? "") ?? BADGE_COLOR[variant ?? "default"];
  const rest = (className ?? "").split(/\s+/).filter((t) => t && !COLOUR_CLASS.test(t) && !/^text-(xs|sm|\[\d+px\])$/.test(t)).join(" ");
  return <Chip variant="caption" color={chip} className={cx("whitespace-nowrap", rest)} {...p}>{children}</Chip>;
}

/* ---------- Text fields (BoardUI input shell on native elements, same onChange(event) API) ---------- */

const field = "w-full rounded-2lg border-0 bg-background-primary-default px-2.5 text-body-regular text-text-primary ring-1 ring-inset ring-border-button-default outline-none placeholder:text-text-tertiary hover:ring-border-button-hover focus:ring-2 focus:ring-border-button-active disabled:cursor-not-allowed disabled:bg-input-disabled-background disabled:text-input-disabled-text aria-invalid:bg-background-tertiary-error";

export const Input = forwardRef<HTMLInputElement, ComponentProps<"input">>(({ className, type, ...p }, ref) => (
  <input
    ref={ref}
    type={type}
    className={cx(field, type === "file" ? "h-auto py-1.5 file:me-3 file:rounded-lg file:border-0 file:bg-background-secondary-default file:px-2.5 file:py-1 file:text-body-medium file:text-text-primary" : "h-9", stripLegacy(className))}
    {...p}
  />
));
Input.displayName = "Input";
export const Textarea = forwardRef<HTMLTextAreaElement, ComponentProps<"textarea">>(({ className, ...p }, ref) => (
  <textarea ref={ref} className={cx(field, "min-h-20 py-2", stripLegacy(className))} {...p} />
));
Textarea.displayName = "Textarea";
export const Label = forwardRef<HTMLLabelElement, ComponentProps<"label">>(({ className, ...p }, ref) => (
  <label ref={ref} className={cx("text-body-medium text-text-primary", stripType(className))} {...p} />
));
Label.displayName = "Label";

/* ---------- Select: shadcn markup in, BoardUI Select out ---------- */

type MarkerProps = { children?: ReactNode; className?: string; value?: string; placeholder?: ReactNode; disabled?: boolean; id?: string; "aria-label"?: string };
function marker(name: string) {
  const C = (props: MarkerProps) => { void props; return null; };
  C.displayName = name;
  return C;
}
export const SelectTrigger = marker("SelectTrigger");
export const SelectValue = marker("SelectValue");
export const SelectContent = marker("SelectContent");
export const SelectGroup = marker("SelectGroup");
export const SelectLabel = marker("SelectLabel");
export const SelectSeparator = marker("SelectSeparator");
export const SelectItem = marker("SelectItem");

function textOf(n: ReactNode): string {
  if (n == null || typeof n === "boolean") return "";
  if (typeof n === "string" || typeof n === "number") return String(n);
  if (Array.isArray(n)) return n.map(textOf).join("");
  if (isValidElement<{ children?: ReactNode }>(n)) return textOf(n.props.children);
  return "";
}

interface Parsed { items: { value: string; label: ReactNode; disabled?: boolean }[]; placeholder?: ReactNode; trigger?: MarkerProps }
function parse(node: ReactNode, acc: Parsed) {
  Children.forEach(node, (el) => {
    if (!isValidElement<MarkerProps>(el)) return;
    if (el.type === SelectItem) { acc.items.push({ value: String(el.props.value), label: el.props.children, disabled: el.props.disabled }); return; }
    if (el.type === SelectValue) { acc.placeholder = el.props.placeholder; return; }
    if (el.type === SelectTrigger) acc.trigger = el.props;
    if (el.type === SelectLabel) return;
    parse(el.props.children, acc);
  });
}

export function Select({ value, defaultValue, onValueChange, disabled, children, name, required }: {
  value?: string; defaultValue?: string; onValueChange?: (v: string) => void; disabled?: boolean; children: ReactNode; name?: string; required?: boolean;
  open?: boolean; onOpenChange?: (o: boolean) => void;
}) {
  const acc: Parsed = { items: [] };
  parse(children, acc);
  // Only layout classes from the old trigger carry over (width / flex / grid span); the look is BoardUI's.
  const layout = (acc.trigger?.className ?? "").split(/\s+/).filter((t) => /(^|:)(w-|min-w-|max-w-|flex-|grow|shrink|col-span|basis-)/.test(t)).join(" ");
  const ph = textOf(acc.placeholder) || "Select";
  return (
    <BSelect
      aria-label={acc.trigger?.["aria-label"] ?? ph}
      id={acc.trigger?.id}
      placeholder={ph}
      name={name}
      isRequired={required}
      isDisabled={disabled || acc.trigger?.disabled}
      {...(value !== undefined ? { selectedKey: value === "" ? null : value } : defaultValue !== undefined ? { defaultSelectedKey: defaultValue } : {})}
      onSelectionChange={(k) => { if (k != null) onValueChange?.(String(k)); }}
      className={cx("w-full", layout)}
    >
      {acc.items.map((i) => (
        <BSelectItem key={i.value} id={i.value} textValue={textOf(i.label) || i.value} isDisabled={i.disabled}>{i.label}</BSelectItem>
      ))}
    </BSelect>
  );
}

/* ---------- Checkbox / Switch ---------- */

type CheckedState = boolean | "indeterminate";
export function Checkbox({ checked, defaultChecked, onCheckedChange, disabled, id, className, ...rest }: {
  checked?: CheckedState; defaultChecked?: boolean; onCheckedChange?: (c: CheckedState) => void; disabled?: boolean; id?: string; className?: string;
  "aria-label"?: string; "aria-labelledby"?: string; name?: string; title?: string; onClick?: (e: React.MouseEvent) => void;
}) {
  return (
    <BCheckbox
      id={id}
      name={rest.name}
      aria-label={rest["aria-label"] ?? rest.title}
      aria-labelledby={rest["aria-labelledby"]}
      isSelected={checked === undefined ? undefined : checked === true}
      isIndeterminate={checked === "indeterminate"}
      defaultSelected={defaultChecked}
      isDisabled={disabled}
      onChange={(v) => onCheckedChange?.(v)}
      className={clean(className, /^(h-|w-|size-|rounded|border|bg-|data-)/)}
    />
  );
}

export function Switch({ checked, defaultChecked, onCheckedChange, disabled, id, className, status, ...rest }: {
  /** Green when on, red when off (base Switch `status`). */
  status?: boolean;
  checked?: boolean; defaultChecked?: boolean; onCheckedChange?: (c: boolean) => void; disabled?: boolean; id?: string; className?: string;
  "aria-label"?: string; "aria-labelledby"?: string; name?: string; title?: string;
}) {
  return (
    <BSwitch
      id={id}
      name={rest.name}
      aria-label={rest["aria-label"] ?? rest.title}
      aria-labelledby={rest["aria-labelledby"]}
      isSelected={checked}
      defaultSelected={defaultChecked}
      isDisabled={disabled}
      onChange={(v) => onCheckedChange?.(v)}
      size="sm"
      status={status}
      className={clean(className, /^(h-|w-|data-|bg-)/)}
    />
  );
}

/* ---------- Tabs (underline tab bar; only the panel crossfades) ---------- */

const TabsCtx = createContext<{ value: string; set: (v: string) => void }>({ value: "", set: () => {} });

export function Tabs({ value, defaultValue, onValueChange, className, children }: {
  value?: string; defaultValue?: string; onValueChange?: (v: string) => void; className?: string; children: ReactNode;
}) {
  const [inner, setInner] = useState(defaultValue ?? "");
  const current = value ?? inner;
  const set = (v: string) => { if (value === undefined) setInner(v); onValueChange?.(v); };
  return <TabsCtx.Provider value={{ value: current, set }}><div className={cx("flex flex-col gap-5", stripLegacy(className))}>{children}</div></TabsCtx.Provider>;
}

export function TabsList({ className, children }: { className?: string; children: ReactNode }) {
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const tabs = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>("[role=tab]:not([disabled])"));
    const i = tabs.indexOf(document.activeElement as HTMLButtonElement);
    if (i < 0) return;
    const next = tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length];
    next.focus();
    next.click();
  };
  const layout = (className ?? "").split(/\s+/).filter((t) => /(^|:)(w-|grid-cols|mb-|mt-)/.test(t)).join(" ");
  return (
    <div role="tablist" onKeyDown={onKey} className={cx("flex max-w-full gap-1 overflow-x-auto border-b border-separator-border", layout.replace(/\S*grid-cols\S*/g, ""))}>
      {children}
    </div>
  );
}

export function TabsTrigger({ value, disabled, className, children }: { value: string; disabled?: boolean; className?: string; children: ReactNode }) {
  const ctx = useContext(TabsCtx);
  const active = ctx.value === value;
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      tabIndex={active ? 0 : -1}
      disabled={disabled}
      onClick={() => ctx.set(value)}
      className={cx(
        "-mb-px inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap border-b-2 px-3 text-body-medium outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring disabled:cursor-not-allowed disabled:opacity-50",
        active ? "border-accent-600 text-text-primary" : "border-transparent text-text-secondary hover:text-text-primary",
        clean(className, /^(rounded|px-|py-|h-|text-|font-|bg-|data-|flex-1|w-)/),
      )}
    >
      {children}
    </button>
  );
}

export function TabsContent({ value, className, children }: { value: string; className?: string; children: ReactNode }) {
  const ctx = useContext(TabsCtx);
  if (ctx.value !== value) return null;
  return <div role="tabpanel" className={cx(stripLegacy(className))}><AgTabSwap id={value}>{children}</AgTabSwap></div>;
}

/* ---------- helpers ---------- */

// Drop the old shadcn surface classes (shadows, big radii, pastel fills) a page may still pass in.
function stripLegacy(c?: string) { return clean(c, /^(shadow(-\w+)?|rounded-(xl|2xl|3xl|\[\d+px\])|bg-(white|card|muted)(\/\d+)?|bg-gradient\S*|from-\S+|to-\S+|backdrop-\S+)$/); }
function stripType(c?: string) { return clean(c, /^(text-(xs|sm|base|lg|xl|2xl)|font-(semibold|bold|medium|display)|leading-\w+|tracking-\w+)$/); }
