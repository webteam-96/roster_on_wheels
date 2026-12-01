// M08 Form builder & coupons. Shapes from Kaizen.Domain/Forms/FormSchema.cs and Application/Forms/*Dtos.cs.
// ROW hides pricing until Stripe (plan E8): the builder never edits basePrice, formulas, pricing rules or the
// price field types, but keeps whatever a saved schema already holds.
import { eventsFetch, json } from "./http";

export type FieldType =
  | "name" | "text" | "email" | "phone" | "number" | "date" | "time" | "textarea" | "rich_text" | "dropdown" | "radio"
  | "checkbox" | "file_upload" | "section_header" | "terms_checkbox" | "price" | "custom_amount" | "currency" | "rating";

/** The types ROW offers (no price, custom_amount, currency while payments wait for Stripe). */
export const FIELD_TYPE_LABEL: Partial<Record<FieldType, string>> = {
  name: "Name", text: "Short text", email: "Email", phone: "Phone", number: "Number", date: "Date", time: "Time",
  textarea: "Long text", rich_text: "Text block", dropdown: "Dropdown", radio: "Single choice", checkbox: "Multiple choice",
  file_upload: "File upload", section_header: "Section heading", terms_checkbox: "Terms agreement", rating: "Rating",
};
export const isChoice = (t: FieldType) => t === "dropdown" || t === "radio" || t === "checkbox";

export const OPERATORS = [
  "equals", "not_equals", "contains", "not_contains", "starts_with", "ends_with", "is_empty", "is_not_empty",
  "greater_than", "less_than", "greater_equal", "less_equal",
] as const;
export const OPERATOR_LABEL: Record<string, string> = {
  equals: "is", not_equals: "is not", contains: "contains", not_contains: "does not contain", starts_with: "starts with",
  ends_with: "ends with", is_empty: "is empty", is_not_empty: "is not empty", greater_than: "is more than",
  less_than: "is less than", greater_equal: "is at least", less_equal: "is at most",
};
export const needsValue = (op: string) => op !== "is_empty" && op !== "is_not_empty";

export interface FormOption { label: string; value: string; priceModifier?: number }
export interface FormField {
  id: string;
  type: FieldType;
  label?: string;
  helpText?: string;
  placeholder?: string;
  required: boolean;
  visibility?: "show" | "hide" | "disabled";
  width?: "full" | "half";
  options?: FormOption[];
  maxLength?: number;
  maxRating?: number;
  maxSizeMb?: number;
  content?: string;
  [extra: string]: unknown;
}
export interface Condition { fieldId: string; operator: string; value?: string }
export interface FieldRule { matchType?: "all" | "any"; conditions: Condition[]; actions: { targetFieldId: string; action: "show" | "hide" }[] }
export interface PageRule { sourcePage: number; matchType?: "all" | "any"; conditions: Condition[]; action: "skip_to" | "jump_to"; targetPage: number }
export interface PageBreak { position: number; title?: string }
export interface FormSchema {
  basePrice?: number;
  pricingFormula?: string;
  fields: FormField[];
  pageBreaks: PageBreak[];
  fieldRules: FieldRule[];
  pageRules: PageRule[];
  pricingRules: unknown[];
}
export interface FormDto { version: number; schema: FormSchema; chargesMoney: boolean; savedAt?: string | null; savedByName?: string | null }
export interface FormEvaluation { formVersion: number; hiddenFieldIds: string[]; pagePath: number[]; fieldErrors?: Record<string, string> | null }
export interface PreviewLink { token: string; expiresAt: string; path: string; url?: string | null }

export const emptySchema = (): FormSchema => ({ fields: [], pageBreaks: [], fieldRules: [], pageRules: [], pricingRules: [] });

/** A saved schema with every list present. */
export const normalizeSchema = (s: Partial<FormSchema> | null | undefined): FormSchema => ({
  ...s,
  fields: s?.fields ?? [],
  pageBreaks: s?.pageBreaks ?? [],
  fieldRules: s?.fieldRules ?? [],
  pageRules: s?.pageRules ?? [],
  pricingRules: s?.pricingRules ?? [],
});

/** A field key from its type, as the Events builder does: name, email, text_2... */
export function newFieldId(type: FieldType, fields: { id: string }[]): string {
  const taken = new Set(fields.map((f) => f.id));
  if (!taken.has(type)) return type;
  let n = 2;
  while (taken.has(`${type}_${n}`)) n++;
  return `${type}_${n}`;
}

export function newField(type: FieldType, fields: { id: string }[]): FormField {
  return {
    id: newFieldId(type, fields),
    type,
    label: FIELD_TYPE_LABEL[type] ?? type,
    required: false,
    ...(isChoice(type) ? { options: [{ label: "Option 1", value: "option_1" }] } : {}),
    ...(type === "rating" ? { maxRating: 5 } : {}),
  };
}

/** Number of pages: one more than the page breaks. */
export const pageCount = (s: FormSchema) => s.pageBreaks.length + 1;

const f = (eventId: string) => `events/${encodeURIComponent(eventId)}`;

export const getForm = (eventId: string) => eventsFetch<FormDto>(`${f(eventId)}/form`);
export const saveForm = (eventId: string, expectedVersion: number, schema: FormSchema) =>
  eventsFetch<FormDto>(`${f(eventId)}/form`, json("PUT", { expectedVersion, schema }));
export const evaluateForm = (eventId: string, schema: FormSchema, answers: Record<string, unknown>) =>
  eventsFetch<FormEvaluation>(`${f(eventId)}/form/evaluate`, json("POST", { schema, answers, validate: true }));
export const createPreviewLink = (eventId: string) => eventsFetch<PreviewLink>(`${f(eventId)}/preview-links`, json("POST"));
export const revokePreviewLinks = (eventId: string) => eventsFetch<{ revoked: number }>(`${f(eventId)}/preview-links`, json("DELETE"));

// ─── Templates (fields only; ROW's own starting points, no prices) ───────────────────────────────────────────
type TemplateField = Omit<FormField, "id"> & { type: FieldType };
export interface FormTemplate { id: string; name: string; description: string; fields: TemplateField[] }
export const FORM_TEMPLATES: FormTemplate[] = [
  {
    id: "basic",
    name: "Basic registration",
    description: "Name, email, phone and club. Enough for most club events.",
    fields: [
      { type: "name", label: "Full name", required: true },
      { type: "email", label: "Email", required: true },
      { type: "phone", label: "Phone", required: true },
      { type: "text", label: "Club name", required: false },
    ],
  },
  {
    id: "conference",
    name: "District conference",
    description: "Delegate details, role, meal choice and terms.",
    fields: [
      { type: "section_header", label: "Delegate details", required: false },
      { type: "name", label: "Full name", required: true },
      { type: "email", label: "Email", required: true },
      { type: "phone", label: "Phone", required: true },
      { type: "text", label: "Club name", required: true },
      { type: "dropdown", label: "Attending as", required: true, options: [
        { label: "Rotarian", value: "rotarian" }, { label: "Spouse or partner", value: "partner" },
        { label: "Rotaractor", value: "rotaractor" }, { label: "Guest", value: "guest" },
      ] },
      { type: "radio", label: "Meal preference", required: true, options: [
        { label: "Vegetarian", value: "veg" }, { label: "Non-vegetarian", value: "non_veg" }, { label: "Jain", value: "jain" },
      ] },
      { type: "terms_checkbox", label: "I agree to the event terms", required: true },
    ],
  },
  {
    id: "service",
    name: "Service project volunteers",
    description: "Volunteer sign-up with availability and a skills note.",
    fields: [
      { type: "name", label: "Full name", required: true },
      { type: "phone", label: "Phone", required: true },
      { type: "email", label: "Email", required: false },
      { type: "checkbox", label: "Available on", required: true, options: [
        { label: "Saturday", value: "sat" }, { label: "Sunday", value: "sun" },
      ] },
      { type: "textarea", label: "Skills you can offer", required: false },
    ],
  },
];

export function applyTemplate(t: FormTemplate): FormSchema {
  const fields: FormField[] = [];
  for (const tf of t.fields) fields.push({ ...tf, id: newFieldId(tf.type, fields) } as FormField);
  return { ...emptySchema(), fields };
}

// ─── Coupons (CouponDtos.cs) ─────────────────────────────────────────────────────────────────────────────────
export interface Coupon {
  id: string;
  code: string;
  discountType: "percentage" | "fixed" | string;
  discountValue: number;
  timesUsed: number;
  isActive: boolean;
  status: string;
  description?: string | null;
  validFrom?: string | null;
  validUntil?: string | null;
  usageLimit?: number | null;
  minDiscountAmount?: number | null;
  maxDiscountAmount?: number | null;
  createdAt: string;
}
/** PUT replaces every term: a field left out is cleared and a missing isActive turns the coupon on. */
export interface SaveCoupon {
  code: string;
  discountType: string;
  discountValue: number;
  description?: string;
  validFrom?: string;
  validUntil?: string;
  usageLimit?: number;
  minDiscountAmount?: number | null;
  maxDiscountAmount?: number | null;
  isActive?: boolean;
}
const c = (eventId: string) => `${f(eventId)}/coupons`;
export const listCoupons = (eventId: string) => eventsFetch<Coupon[]>(c(eventId));
export const createCoupon = (eventId: string, body: SaveCoupon) => eventsFetch<Coupon>(c(eventId), json("POST", body));
export const updateCoupon = (eventId: string, id: string, body: SaveCoupon) => eventsFetch<Coupon>(`${c(eventId)}/${id}`, json("PUT", body));
export const setCouponActive = (eventId: string, id: string, value: boolean) =>
  eventsFetch<Coupon>(`${c(eventId)}/${id}/active`, json("POST", { value }));
export const deleteCoupon = (eventId: string, id: string) => eventsFetch<unknown>(`${c(eventId)}/${id}`, json("DELETE"));
