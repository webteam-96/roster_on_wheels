// Disha Goals = District Awards one level up (user 2026-11-17). Same function names / shapes as the District Awards
// calls in services/api.ts, so DishaAwardsModule (a copy of DistrictAwardsModule) works unchanged. The first
// "districtId" argument is ignored: Disha questions belong to the signed-in RI Director / Super Admin.
import { getCitationActivities as baseActivities } from "@/services/api";
import { apiClient as api } from "@/services/goalFlowApi";

/* eslint-disable @typescript-eslint/no-unused-vars */
export async function getCitationCategoriesByDistrict(_d: number, yearId?: number) {
  return (await api.get(`/api/disha-awards/categories`, { params: { yearId } })).data;
}
export async function createCitationCategory(_d: number, dto: any) { return (await api.post(`/api/disha-awards/categories`, dto)).data; }
export async function updateCitationCategory(_d: number, id: number, dto: any) { return (await api.put(`/api/disha-awards/categories/${id}`, dto)).data; }
export async function deleteCitationCategory(_d: number, id: number) { await api.delete(`/api/disha-awards/categories/${id}`); }

export async function getCitationAutoQuestions(_d: number, yearId?: number) {
  return (await api.get(`/api/disha-awards/auto-questions`, { params: { yearId } })).data;
}
export async function createCitationAutoQuestion(_d: number, dto: any) { return (await api.post(`/api/disha-awards/auto-questions`, dto)).data; }
export async function updateCitationAutoQuestion(_d: number, id: number, dto: any) { return (await api.put(`/api/disha-awards/auto-questions/${id}`, dto)).data; }
export async function deleteCitationAutoQuestion(_d: number, id: number) { await api.delete(`/api/disha-awards/auto-questions/${id}`); }

export async function getCitationManualCriteria(_d: number, yearId?: number) {
  return (await api.get(`/api/disha-awards/manual-criteria`, { params: { yearId } })).data;
}
export async function createCitationManualCriteria(_d: number, dto: any) { return (await api.post(`/api/disha-awards/manual-criteria`, dto)).data; }
export async function updateCitationManualCriteria(_d: number, id: number, dto: any) { return (await api.put(`/api/disha-awards/manual-criteria/${id}`, dto)).data; }
export async function deleteCitationManualCriteria(_d: number, id: number) { await api.delete(`/api/disha-awards/manual-criteria/${id}`); }

// The Auto list = the District Awards activities (incl. "RISAO - ...").
export const getCitationActivities = baseActivities;

// ── District Awards-only features the copied screen calls - not used by Disha (no switch, no clear, no description) ──
export async function getCitationAvailableYears(_d: number) { return []; }
export async function getDistrictAwardsConfig(_d: number, _y: number) { return { isEnabled: true }; }
export async function setDistrictAwardsConfig(_d: number, _y: number, _e: boolean) { return { isEnabled: true }; }
export async function getAwardsClearStatus(_d: number, _y: number): Promise<any> { return null; }
export async function clearAwardsPoints(_d: number, _y: number): Promise<any> { return { message: "" }; }
export async function restoreAwardsPoints(_d: number, _y: number): Promise<any> { return { message: "" }; }
export async function getCitationDescription(_d: number, _y: number) { return { descriptionHtml: "" }; }
export async function saveCitationDescription(_d: number, _dto: any) { return {}; }
export async function getCitationClubPoints(_d: number, _y: number) { return []; }
export async function downloadCitationClubReport(..._a: any[]): Promise<any> { return null; }
export async function downloadCitationSingleClubReport(..._a: any[]): Promise<any> { return null; }
export type AwardsClearStatus = any;

export async function downloadDistrictSetGoalsAllClubsReport(districtId: number, yearId?: number | null): Promise<Blob> {
  return (await api.get(`/api/goal-flow/district-set-goals/district/${districtId}/report`, { params: { yearId: yearId || undefined }, responseType: "blob", timeout: 600000 })).data;
}
export async function downloadClubSetGoalsReport(clubId: number, yearId?: number | null): Promise<Blob> {
  return (await api.get(`/api/goal-flow/district-set-goals/club/${clubId}/report`, { params: { yearId: yearId || undefined }, responseType: "blob", timeout: 300000 })).data;
}

// Month-wise (user 2026-11-18, option A): Auto lines by month (RISAO from the monthly import); Manual = yearly only.
export interface MonthlyLine {
  lineType: string; lineId: number; categoryName: string; title: string; source: string; isRisao: boolean;
  answerType: string; goalValue: number | null; answerValue: string | null; monthly: Record<string, number> | null;
  baseline?: number | null; youth?: boolean;   // Goal Setting box: Achieved = 1 July + the months
  isRcc?: boolean; rccGoal?: number | null;     // District Set Goals RCC line (user 2026-11-23)
}
// District Set Goals - the district's month-wise (all clubs added up; user 2026-11-19, RCC design).
export async function getDistrictSetGoalsMonthly(districtId: number, yearId?: number | null): Promise<{ yearId: number; months: number[]; risaoAsOn: string | null; lines: MonthlyLine[] }> {
  return (await api.get(`/api/goal-flow/district-set-goals/district/${districtId}/monthly`, { params: { yearId: yearId || undefined }, timeout: 300000 })).data;
}
export async function getClubSetGoalsMonthly(clubId: number, yearId?: number | null): Promise<{ yearId: number; months: number[]; risaoAsOn: string | null; lines: MonthlyLine[] }> {
  return (await api.get(`/api/goal-flow/district-set-goals/club/${clubId}/monthly`, { params: { yearId: yearId || undefined }, timeout: 300000 })).data;
}

