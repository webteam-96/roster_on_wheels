// M07 Landing page builder. Shapes from Kaizen.Domain/Landing/LandingPage.cs and Application/Landing/LandingPageDtos.cs.
import { adminUrl } from "@/lib/basePath";
import { eventsFetch, json } from "./http";

export type SectionType = "hero" | "about" | "speakers" | "schedule" | "pricing" | "faq" | "contact";
export const SECTION_LABEL: Record<SectionType, string> = {
  hero: "Banner", about: "About", speakers: "Speakers", schedule: "Programme", pricing: "Packages", faq: "Questions", contact: "Contact",
};
export const SECTION_TYPES = Object.keys(SECTION_LABEL) as SectionType[];
export const hasItems = (t: SectionType) => t === "speakers" || t === "schedule" || t === "pricing" || t === "faq";
export const hasContent = (t: SectionType) => t === "hero" || t === "about" || t === "contact";

export interface LandingItem {
  question?: string;
  answer?: string;
  name?: string;
  role?: string;
  imageUrl?: string;
  time?: string;
  title?: string;
  description?: string;
  price?: string;
  features?: string[];
  featured?: boolean;
}

export interface LandingSection {
  id: string;
  type: SectionType;
  title?: string;
  subtitle?: string;
  content?: string;
  imageUrl?: string;
  email?: string;
  phone?: string;
  address?: string;
  visible: boolean;
  items?: LandingItem[];
}

export interface LandingTheme {
  primaryColor?: string;
  secondaryColor?: string;
  backgroundColor?: string;
  textColor?: string;
  fontFamily?: string;
  headerImageUrl?: string;
}

export interface LandingPage {
  theme: LandingTheme;
  showRegistrationButton: boolean;
  sections: LandingSection[];
}

export interface LandingPageDto {
  version: number;
  page: LandingPage;
  showOnHome: boolean;
  savedAt?: string | null;
  savedByName?: string | null;
}

const l = (eventId: string) => `events/${encodeURIComponent(eventId)}/landing-page`;

export const getLandingPage = (eventId: string) => eventsFetch<LandingPageDto>(l(eventId));
export const saveLandingPage = (eventId: string, expectedVersion: number, page: LandingPage, showOnHome: boolean) =>
  eventsFetch<LandingPageDto>(l(eventId), json("PUT", { expectedVersion, page, showOnHome }));
export const deleteLandingPage = (eventId: string) => eventsFetch<{ deleted: boolean }>(l(eventId), json("DELETE"));

/** The id may hold lower-case letters, digits and hyphens only (LandingPageValidator.cs); an underscore is refused on save. */
export const newSection = (type: SectionType): LandingSection => ({
  id: `${type}-${Math.random().toString(36).slice(2, 8)}`,
  type,
  title: SECTION_LABEL[type],
  visible: true,
  ...(hasItems(type) ? { items: [] } : {}),
});

/** The ROW-hosted public pages of an event (app/e/[slug], app/register/[slug]): people never leave ROW. */
export const publicEventLink = (slug: string) => adminUrl(`/e/${encodeURIComponent(slug)}`);
export const publicFormLink = (slug: string) => adminUrl(`/register/${encodeURIComponent(slug)}`);
