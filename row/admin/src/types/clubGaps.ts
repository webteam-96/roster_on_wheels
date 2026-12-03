// ClubRunner gaps (docs/plans/2026-12-03-clubrunner-gaps.md): participation points, member insights, event types and templates.
// api/Services/ParticipationPointsService.cs, api/Services/MemberInsightsService.cs, api/Controllers/ClubEventSetupController.cs.

export interface PointRules {
  meetingPoints: number;
  dutyPoints: number;
  volunteerPoints: number;
  serviceHourPoints: number;
}

export interface PointCounts {
  meetings: number;
  duties: number;
  volunteering: number;
  serviceHours: number;
  manual: number;
}

export interface MemberPoints {
  memberId: number;
  memberName: string;
  counts: PointCounts;
  total: number;
  rank: number;
}

export interface PointAward {
  id: number;
  memberId: number;
  memberName: string;
  points: number;
  reason: string;
  awardDate: string;
}

export interface AgeDistribution {
  members: number;
  averageAge: number | null;
  bands: { label: string; count: number }[];
}

export interface LoginActivityRow {
  memberId: number;
  memberName: string;
  email: string | null;
  lastWebLogin: string | null;
  lastAppVisit: string | null;
}

export interface EventType {
  id: number;
  name: string;
}

export interface EventTemplate {
  id: number;
  name: string;
  title: string;
  description: string | null;
  imagePath: string | null;
  eventVenue: string | null;
  registrationLink: string | null;
  eventTypeId: number | null;
  /** "HH:mm" */
  startTime: string | null;
}

export type EventRepeat = "" | "weekly" | "fortnightly" | "monthly";
