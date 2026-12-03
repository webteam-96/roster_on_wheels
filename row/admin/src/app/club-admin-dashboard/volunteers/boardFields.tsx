"use client";

// BoardUI form fields the club grants, volunteers, service-hours and speaker pages share: a Select over plain string
// values (native-select semantics, "" allowed), a TextArea in the Input recipe, and an Input that passes min/max/step.
import { useId, type ReactNode } from "react";
import { parseDate } from "@internationalized/date";
import { DatePicker } from "@/components/base/date-picker/date-picker";
import { TextArea as AriaTextArea } from "react-aria-components";
import { HintText } from "@/components/base/input/hint-text";
import { InputBase, TextField, inputElementClassName, inputFieldClassName } from "@/components/base/input/input";
import { Label } from "@/components/base/input/label";
import { Select, SelectItem } from "@/components/base/select/select";
import { cx } from "@/utils/cx";

// React Aria keys cannot be "", so the empty option travels under this key.
const NONE = "__none__";

export interface FieldOption {
  value: string;
  label: ReactNode;
  disabled?: boolean;
}

interface FieldSelectProps {
  label?: ReactNode;
  "aria-label"?: string;
  "aria-labelledby"?: string;
  value: string;
  onChange: (value: string) => void;
  options: FieldOption[];
  isDisabled?: boolean;
  isRequired?: boolean;
  hint?: ReactNode;
  className?: string;
}

export function FieldSelect({ value, onChange, options, hint, ...props }: FieldSelectProps) {
  const empty = options.find((o) => o.value === "")?.label;
  return (
    <div className={cx("flex flex-col gap-1", props.className)}>
      <Select
        label={props.label}
        aria-label={props["aria-label"]}
        aria-labelledby={props["aria-labelledby"]}
        isDisabled={props.isDisabled}
        isRequired={props.isRequired}
        // A required select left on its "" option shows that option as the placeholder and selects nothing, so the
        // form's native required check still stops the submit, as the old <select required> did.
        selectedKey={value === "" ? (props.isRequired ? null : NONE) : value}
        placeholder={typeof empty === "string" ? empty : undefined}
        disabledKeys={options.filter((o) => o.disabled).map((o) => (o.value === "" ? NONE : o.value))}
        onSelectionChange={(k) => { if (k != null) onChange(k === NONE ? "" : String(k)); }}
      >
        {options.map((o) => (
          <SelectItem key={o.value === "" ? NONE : o.value} id={o.value === "" ? NONE : o.value}
            textValue={typeof o.label === "string" ? o.label : undefined}>
            {o.label}
          </SelectItem>
        ))}
      </Select>
      {hint && <HintText>{hint}</HintText>}
    </div>
  );
}

interface FieldTextAreaProps {
  label?: ReactNode;
  "aria-label"?: string;
  value: string;
  onChange: (value: string) => void;
  rows?: number;
  maxLength?: number;
  isRequired?: boolean;
  isDisabled?: boolean;
  placeholder?: string;
  className?: string;
}

export function FieldTextArea({ label, rows = 3, placeholder, className, ...props }: FieldTextAreaProps) {
  return (
    <TextField {...props} className={className}>
      {({ isRequired }) => (
        <>
          {label && <Label isRequired={isRequired}>{label}</Label>}
          <AriaTextArea
            rows={rows}
            placeholder={placeholder}
            className={({ isFocused, isHovered, isDisabled, isInvalid }) =>
              cx(inputFieldClassName({ isFocusWithin: isFocused, isHovered, isDisabled, isInvalid }), inputElementClassName, "h-auto min-h-20 w-full resize-y px-3 py-2")}
          />
        </>
      )}
    </TextField>
  );
}

interface FieldInputProps {
  label?: ReactNode;
  "aria-label"?: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  min?: number | string;
  max?: number | string;
  step?: number | string;
  maxLength?: number;
  list?: string;
  isRequired?: boolean;
  isDisabled?: boolean;
  isReadOnly?: boolean;
  placeholder?: string;
  hint?: ReactNode;
  className?: string;
  onFocus?: (e: React.FocusEvent<HTMLInputElement>) => void;
}

/** Input for number, date and datetime-local values: base Input omits min/max/step, so they go on InputBase here. */
export function FieldInput({ label, min, max, step, list, placeholder, hint, onFocus, ...props }: FieldInputProps) {
  if (props.type === "date") return <FieldDate label={label} hint={hint} {...props} />;
  return (
    <TextField {...props}>
      {({ isRequired }) => (
        <>
          {label && <Label isRequired={isRequired}>{label}</Label>}
          <InputBase min={min} max={max} step={step} list={list} placeholder={placeholder} onFocus={onFocus} />
          {hint && <HintText>{hint}</HintText>}
        </>
      )}
    </TextField>
  );
}

const toDate = (v: string) => { try { return v ? parseDate(v.slice(0, 10)) : null; } catch { return null; } };

/** Date field on BoardUI's DatePicker (same "yyyy-mm-dd" string in and out). A visually hidden native input keeps the
 *  form's required check, as the old native date input did. */
function FieldDate({ label, hint, value, onChange, isRequired, isDisabled, isReadOnly, className, ...props }: Omit<FieldInputProps, "min" | "max" | "step" | "list" | "placeholder" | "onFocus">) {
  const id = useId();
  return (
    <div className={cx("relative flex flex-col gap-1.5", className)}>
      {label && <Label id={id} isRequired={isRequired}>{label}</Label>}
      <DatePicker aria-label={props["aria-label"] ?? (typeof label === "string" ? label : "Date")} className="w-full"
        isDisabled={isDisabled || isReadOnly} value={toDate(value)} onChange={(d) => onChange(d ? d.toString() : "")} />
      {isRequired && (
        <input tabIndex={-1} aria-hidden required value={value} onChange={() => {}} aria-labelledby={label ? id : undefined}
          className="pointer-events-none absolute bottom-0 left-4 h-px w-px opacity-0" />
      )}
      {hint && <HintText>{hint}</HintText>}
    </div>
  );
}
