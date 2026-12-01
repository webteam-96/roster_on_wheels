// M22 visitor engagement (Events: EngagementAnalyticsController, EventReviewsController, exhibitor engagement counts).
// Meetings and enquiries are read per exhibitor here; the threads themselves stay with the exhibitor's console.
import { eventsFetch, eventsDownload } from "@/lib/events/http";
import { ev, enc, qs, type CursorPage, type Paged } from "@/lib/events/shared";

export interface EngagementTotals {
  exhibitorsEnabled: boolean; exhibitors: number; approved: number; awaitingApproval: number; stallScans: number; engagedVisitors: number;
  leads: number; callbacks: number; answered: number; answeredInTarget: number; meetings: number; reviews: number; avgRating: number | null; bookmarks: number;
}
export interface TopStall { participationId: string; company: string; stallNo: string | null; rating: number | null; reviews: number; leads: number; stallScans: number }
export interface EngagementAnalytics {
  range: { from: string; to: string };
  totals: EngagementTotals;
  daily: { day: string; stallScans: number; leads: number; meetings: number; reviews: number }[];
  bySector: { sector: string; approved: number; leads: number; stallScans: number }[];
  leadSources: { enquiryForm: number; qrScan: number; boothVisit: number };
  ratings: { one: number; two: number; three: number; four: number; five: number };
  topRated: TopStall[];
  topByLeads: TopStall[];
}
export const ENGAGEMENT_SORTS = ["leads", "stallScans", "meetings", "unanswered", "rating", "company"] as const;
export type EngagementSort = (typeof ENGAGEMENT_SORTS)[number];
export interface ExhibitorEngagementRow {
  participationId: string; company: string; stallNo: string | null; zone: string | null; sector: string; status: string;
  leads: number; callbacks: number; answered: number; unanswered: number; stallScans: number; uniqueVisitors: number;
  meetings: number; reviews: number; rating: number | null; bookmarks: number;
}

export type ReviewStatus = "visible" | "hidden" | "removed";
export type ReviewAction = "hide" | "remove" | "restore";
export interface AdminReview {
  id: string; company: string; author: string; rating: number; comment?: string | null; status: ReviewStatus; createdAt: string;
  moderatedByRole?: string | null; moderationReason?: string | null; flagged: boolean;
}

export interface Range { from?: string; to?: string }

export const getEngagement = (eventId: string, r: Range, signal?: AbortSignal) =>
  eventsFetch<EngagementAnalytics>(`${ev(eventId)}/analytics/engagement${qs({ ...r })}`, { signal });
export const getExhibitorEngagement = (eventId: string, q: Range & { sort?: EngagementSort; page: number }, signal?: AbortSignal) =>
  eventsFetch<Paged<ExhibitorEngagementRow>>(`${ev(eventId)}/exhibitors/engagement${qs({ ...q, pageSize: 25 })}`, { signal });
export const exportExhibitorEngagement = (eventId: string, r: Range, format: "xlsx" | "csv") =>
  eventsDownload(`${ev(eventId)}/exhibitors/engagement/export${qs({ ...r, format })}`, `exhibitor-engagement.${format}`);

export const getReviews = (eventId: string, status: ReviewStatus | undefined, cursor: string | undefined, signal?: AbortSignal) =>
  eventsFetch<CursorPage<AdminReview>>(`${ev(eventId)}/reviews${qs({ status, cursor, limit: 25 })}`, { signal });
export const moderateReview = (eventId: string, id: string, action: ReviewAction, reason?: string) =>
  eventsFetch<AdminReview>(`${ev(eventId)}/reviews/${enc(id)}/moderate`, { method: "POST", body: { action, reason } });
