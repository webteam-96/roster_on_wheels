// Public event pages hosted by ROW (app/e/[slug], app/register/[slug]), through the anonymous bridge
// /api/events/public/... Shapes from Kaizen.Application/Forms/PublicEventDtos.cs and Registrations/RegistrationDtos.cs.
import { json, publicEventsFetch, requestEnvelope } from "./http";
import { publicApiClient } from "@/services/api";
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
  brandColor?: string | null;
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
  /** Null until the registration is confirmed (Events D-61). */
  reference: string | null;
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

// /badge#token=... (the holder's web badge, link from the confirmation and badge emails). Events reads the token only from
// the X-Badge-Link header; every call is anonymous POST (Kaizen web sections/public-badge/api.ts).
export interface PublicBadge {
  holderName: string;
  eventName: string;
  startsOn: string | null;
  endsOn: string | null;
  venue: string | null;
  categoryNames: string[];
  status: "active" | "cancelled" | "voided" | string;
  imageAvailable: boolean;
}

const BADGE_TOKEN = /^#token=([A-Za-z0-9_-]{43})$/;

/** The token from the address bar, which is cleared at once (before any request); null when missing or malformed. */
export function takeBadgeToken(): string | null {
  if (typeof window === "undefined") return null;
  const { hash, pathname, search } = window.location;
  const token = BADGE_TOKEN.exec(hash)?.[1] ?? null;
  if (hash) window.history.replaceState(window.history.state, "", pathname + search);
  return token;
}

export const getPublicBadge = (token: string, signal?: AbortSignal) =>
  requestEnvelope<PublicBadge>("/api/events/public/badge-page", { method: "POST", headers: { "X-Badge-Link": token }, signal }, true);

/** The badge picture (png) or printable file (pdf). */
export async function getPublicBadgeFile(token: string, kind: "png" | "pdf", signal?: AbortSignal): Promise<Blob> {
  const res = await publicApiClient.request({
    url: `/api/events/public/badge-page/badge.${kind}`,
    method: "POST",
    headers: { "X-Badge-Link": token },
    responseType: "blob",
    timeout: 120000,
    signal,
  });
  return res.data as Blob;
}
