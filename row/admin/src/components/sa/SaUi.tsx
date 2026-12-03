"use client";
// Super admin club pages (3 Dec): BoardUI-styled controls with the old shadcn prop shapes (value/onValueChange,
// checked/onCheckedChange, variant/size/asChild), so every page keeps its handlers and validation unchanged while
// rendering the BoardUI field, button, select, chip, card and AG table look. Used only by src/app/clubs/** (non-v2).
import {
  Children,
  forwardRef,
  isValidElement,
  type ButtonHTMLAttributes,
  type ComponentProps,
  type HTMLAttributes,
  type ReactElement,
  type ReactNode,
} from "react";
import { Slot } from "@radix-ui/react-slot";
import { buttonStyles } from "@/components/base/buttons/button";
import { Select as BSelect, SelectItem as BSelectItem } from "@/components/base/select/select";
import { Checkbox as BCheckbox } from "@/components/base/checkbox/checkbox";
import { Switch as BSwitch } from "@/components/base/switch/switch";
import { CHIP_COLORS } from "@/components/base/badges/chip";
import { agTd, agTh } from "@/components/ag/AgUi";
import { cx } from "@/utils/cx";

/* ---------------------------------- Button --------------------------------- */

type LegacyVariant = "default" | "destructive" | "outline" | "secondary" | "gold" | "ghost" | "link" | "onDark";
type LegacySize = "default" | "sm" | "lg" | "icon";

const VARIANT: Record<LegacyVariant, string> = {
  default: buttonStyles.variant.primary,
  destructive: buttonStyles.variant.danger,
  outline: buttonStyles.variant.secondary,
  secondary: buttonStyles.variant.secondary,
  gold: buttonStyles.variant.secondary,
  ghost: buttonStyles.variant.ghost,
  link: "h-auto! p-0! text-text-primary underline-offset-4 hover:underline",
  onDark: "border border-white/60 bg-transparent text-white hover:bg-white/10",
};
const SIZE: Record<LegacySize, string> = {
  default: "h-9 rounded-2lg px-3 text-body-medium",
  sm: "h-8 rounded-lg px-2.5 text-body-medium",
  lg: "h-10 rounded-2lg px-4 text-body-medium",
  icon: "size-9 shrink-0 rounded-2lg p-0",
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: LegacyVariant | null;
  size?: LegacySize | null;
  asChild?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant, size, asChild = false, className, type, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        ref={ref}
        type={asChild ? undefined : (type ?? "button")}
        className={cx(
          buttonStyles.base,
          "gap-1.5 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 disabled:opacity-60",
          SIZE[size ?? "default"],
          VARIANT[variant ?? "default"],
          className,
        )}
        {...props}
      />
    );
  },
);
Button.displayName = "Button";

/* ------------------------------ Input / Textarea ----------------------------- */

const field = cx(
  "w-full min-w-0 rounded-2lg bg-background-primary-default px-2.5 text-body-regular text-text-primary",
  "ring-1 ring-inset ring-border-button-default outline-none placeholder:text-text-tertiary",
  "hover:ring-border-button-hover focus-visible:ring-2 focus-visible:ring-border-focus-ring",
  "disabled:cursor-not-allowed disabled:bg-background-primary-disabled disabled:text-text-tertiary",
  "aria-invalid:ring-text-error-primary",
);

export const Input = forwardRef<HTMLInputElement, ComponentProps<"input">>(({ className, type, ...props }, ref) => (
  <input
    ref={ref}
    type={type}
    className={cx(field, "h-9 file:me-3 file:border-0 file:bg-transparent file:text-body-medium file:text-text-primary", className)}
    {...props}
  />
));
Input.displayName = "Input";

export const Textarea = forwardRef<HTMLTextAreaElement, ComponentProps<"textarea">>(({ className, ...props }, ref) => (
  <textarea ref={ref} className={cx(field, "min-h-[88px] py-2", className)} {...props} />
));
Textarea.displayName = "Textarea";

export const Label = forwardRef<HTMLLabelElement, ComponentProps<"label">>(({ className, ...props }, ref) => (
  // eslint-disable-next-line jsx-a11y/label-has-associated-control
  <label ref={ref} className={cx("inline-flex items-center gap-0.5 text-body-medium text-text-primary", className)} {...props} />
));
Label.displayName = "Label";

/* ---------------------------------- Select ---------------------------------- */
// Compound shadcn shape on one BoardUI Select: the parts are markers that <Select> reads from its children.

interface TriggerProps { className?: string; id?: string; "aria-label"?: string; children?: ReactNode }
interface ItemProps { value: string; disabled?: boolean; children?: ReactNode; className?: string }

export function SelectTrigger(_: TriggerProps): null { return null; }
export function SelectValue(_: { placeholder?: string }): null { return null; }
export function SelectContent(_: { children?: ReactNode; className?: string; position?: string }): null { return null; }
export function SelectItem(_: ItemProps): null { return null; }

function collect<P>(node: ReactNode, type: unknown, out: ReactElement<P>[] = []): ReactElement<P>[] {
  Children.forEach(node, (c) => {
    if (!isValidElement(c)) return;
    if (c.type === type) out.push(c as ReactElement<P>);
    const kids = (c.props as { children?: ReactNode }).children;
    if (kids) collect(kids, type, out);
  });
  return out;
}

const textOf = (n: ReactNode): string | undefined =>
  typeof n === "string" || typeof n === "number" ? String(n)
    : Array.isArray(n) ? n.map(textOf).join("") : undefined;

export function Select({ value, defaultValue, onValueChange, disabled, required, label, children }: {
  label?: string; value?: string; defaultValue?: string; onValueChange?: (v: string) => void; disabled?: boolean; required?: boolean; children?: ReactNode;
}) {
  const trigger = collect<TriggerProps>(children, SelectTrigger)[0]?.props ?? {};
  const placeholder = collect<{ placeholder?: string }>(children, SelectValue)[0]?.props.placeholder;
  const items = collect<ItemProps>(children, SelectItem);
  return (
    <BSelect
      label={label}
      id={trigger.id}
      aria-label={trigger["aria-label"] ?? placeholder ?? "Select"}
      className={cx("w-full min-w-0", trigger.className)}
      placeholder={placeholder ?? "Select"}
      selectedKey={value !== undefined ? value : undefined}
      defaultSelectedKey={defaultValue}
      isDisabled={disabled}
      isRequired={required}
      onSelectionChange={(k) => { if (k != null) onValueChange?.(String(k)); }}
    >
      {items.map((it) => (
        <BSelectItem key={it.props.value} id={it.props.value} isDisabled={it.props.disabled} textValue={textOf(it.props.children)}>
          {it.props.children}
        </BSelectItem>
      ))}
    </BSelect>
  );
}

/* ----------------------------- Checkbox / Switch ----------------------------- */

interface CheckProps {
  checked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  disabled?: boolean;
  id?: string;
  className?: string;
  "aria-label"?: string;
}

export function Checkbox({ checked, onCheckedChange, disabled, id, className, ...rest }: CheckProps) {
  return <BCheckbox id={id} className={className} isSelected={!!checked} isDisabled={disabled} onChange={(v) => onCheckedChange?.(v)} aria-label={rest["aria-label"]} />;
}

export function Switch({ checked, onCheckedChange, disabled, id, className, ...rest }: CheckProps) {
  return <BSwitch id={id} className={className} isSelected={!!checked} isDisabled={disabled} onChange={(v) => onCheckedChange?.(v)} aria-label={rest["aria-label"]} />;
}

/* ----------------------------------- Badge ----------------------------------- */

const BADGE: Record<string, string> = {
  default: CHIP_COLORS.blue,
  secondary: CHIP_COLORS.neutral,
  destructive: CHIP_COLORS.rose,
  outline: "border border-border-button-default text-text-secondary",
};

export function Badge({ variant = "default", className, ...props }: HTMLAttributes<HTMLSpanElement> & { variant?: "default" | "secondary" | "destructive" | "outline" }) {
  return (
    <span
      className={cx("inline-flex w-fit items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 text-caption-1-semibold", BADGE[variant] ?? BADGE.default, className)}
      {...props}
    />
  );
}

/* ------------------------------------ Card ----------------------------------- */

export const Card = ({ className, ...p }: HTMLAttributes<HTMLDivElement>) => (
  <div className={cx("min-w-0 rounded-2lg border border-border-button-default bg-background-primary-default text-text-primary", className)} {...p} />
);
export const CardHeader = ({ className, ...p }: HTMLAttributes<HTMLDivElement>) => (
  <div className={cx("flex flex-col gap-1 px-6 pt-6 pb-4", className)} {...p} />
);
export const CardTitle = ({ className, ...p }: HTMLAttributes<HTMLHeadingElement>) => (
  <h2 className={cx("m-0 text-headline-semibold text-text-primary", className)} {...p} />
);
export const CardDescription = ({ className, ...p }: HTMLAttributes<HTMLParagraphElement>) => (
  <p className={cx("m-0 text-body-regular text-text-secondary", className)} {...p} />
);
export const CardContent = ({ className, ...p }: HTMLAttributes<HTMLDivElement>) => (
  <div className={cx("p-6 pt-0 first:pt-6", className)} {...p} />
);

/* ------------------------------------ Table ---------------------------------- */

export const Table = ({ className, ...p }: HTMLAttributes<HTMLTableElement>) => (
  <div className="relative w-full overflow-x-auto rounded-2lg border border-separator-border">
    <table className={cx("w-full border-collapse text-body-medium text-text-primary", className)} {...p} />
  </div>
);
export const TableHeader = (p: HTMLAttributes<HTMLTableSectionElement>) => <thead {...p} />;
export const TableBody = (p: HTMLAttributes<HTMLTableSectionElement>) => <tbody {...p} />;
export const TableRow = ({ className, ...p }: HTMLAttributes<HTMLTableRowElement>) => (
  <tr className={cx("hover:bg-background-secondary-default", className)} {...p} />
);
export const TableHead = ({ className, ...p }: ComponentProps<"th">) => <th className={cx(agTh, className)} {...p} />;
export const TableCell = ({ className, ...p }: ComponentProps<"td">) => <td className={cx(agTd, className)} {...p} />;
