// Public event pages hosted by ROW (app/e/[slug], app/register/[slug]), through the anonymous bridge
// /api/events/public/... Shapes from Kaizen.Application/Forms/PublicEventDtos.cs and Registrations/RegistrationDtos.cs.
import { json, publicEventsFetch } from "./http";
import type { LandingPage } from "./landing";

export interface PublicOption { label: string; value: string; priceModifier?: number | null }
export interface PublicField {
  id: string;
  type: string;
  label?: string | null;
  helpText?: string | null;
  placeholder?: string | null;
  required: boolean;
  visibility?: string | null;
  width?: string | null;
  options?: PublicOption[] | null;
  maxLength?: number | null;
  minValue?: number | null;
  maxValue?: number | null;
  maxRating?: number | null;
  accept?: string[] | null;
  maxSizeMb?: number | null;
  content?: string | null;
  showMiddleName?: boolean | null;
}
export interface PublicForm {
  version: number;
  basePrice: number;
  chargesMoney: boolean;
  fields: PublicField[];
  pages: { number: number; fieldIds: string[]; title?: string | null }[];
}
export interface PublicEvent {
  slug: string;
  name: string;
  preview: boolean;
  registration: { open: boolean; reason?: string | null; message?: string | null };
  tagline?: string | null;
  description?: string | null;
  startsOn?: string | null;
  endsOn?: string | null;
  venue?: string | null;
  city?: string | null;
  logoUrl?: string | null;
  bannerUrl?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
  website?: string | null;
  organizerName?: string | null;
  form?: PublicForm | null;
  landing?: LandingPage | null;
  invitation?: { name: string; registered: boolean } | null;
  externalUrl?: string | null;
}
export interface PublicEvaluation {
  formVersion: number;
  hiddenFieldIds: string[];
  pagePath: number[];
  price: { total: number; currency: string };
  fieldErrors?: Record<string, string> | null;
}
export interface Receipt {
  reference: string;
  status: string;
  total: number;
  currency: string;
  name?: string | null;
  replayed: boolean;
}

/** Preview (?preview=) and invitation (?invite=) tokens travel as the headers Events reads. */
export interface PublicTokens { preview?: string | null; invite?: string | null }
const headers = (t: PublicTokens): Record<string, string> => ({
  ...(t.preview ? { "X-Preview-Token": t.preview } : {}),
  ...(t.invite ? { "X-Invite-Token": t.invite } : {}),
});
const ev = (slug: string) => `events/${encodeURIComponent(slug)}`;

export const getPublicEvent = (slug: string, t: PublicTokens) => publicEventsFetch<PublicEvent>(ev(slug), { headers: headers(t) });

export const evaluatePublicForm = (slug: string, t: PublicTokens, answers: Record<string, unknown>, validate: boolean) =>
  publicEventsFetch<PublicEvaluation>(`${ev(slug)}/form/evaluate`, { ...json("POST", { answers, validate }), headers: headers(t) });

export const submitRegistration = (slug: string, t: PublicTokens, formVersion: number, answers: Record<string, unknown>, idempotencyKey: string) =>
  publicEventsFetch<Receipt>(`${ev(slug)}/registrations`, { ...json("POST", { formVersion, answers, idempotencyKey }), headers: headers(t) });

/** One file for one file field; the returned id is that field's answer. */
export function uploadFile(slug: string, t: PublicTokens, fieldId: string, idempotencyKey: string, file: File) {
  const form = new FormData();
  form.append("fieldId", fieldId);
  form.append("idempotencyKey", idempotencyKey);
  form.append("file", file);
  return publicEventsFetch<{ id: string; fileName: string }>(`${ev(slug)}/uploads`, { method: "POST", body: form, headers: headers(t) });
}

/** http(s) only, so a stored image or website address can never be a script link. */
export function safeUrl(url: string | null | undefined): string | undefined {
  if (!url) return undefined;
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : undefined;
  } catch {
    return undefined;
  }
}

/** Which page fields to check before moving on: the page's fields that are not hidden. */
export function pageErrors(fieldIds: string[], hidden: string[], errors: Record<string, string> | null | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const id of fieldIds) if (!hidden.includes(id) && errors?.[id]) out[id] = errors[id];
  return out;
}
