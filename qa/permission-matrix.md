# Role x permission matrix (expected, from code)

ALLOW = any caller of that role; SCOPED = only for the caller's own club / district / zone / record; DENY = refused.
Expected values come from the `[Authorize]` / `[AllowAnonymous]` attributes and the guard helpers each action calls. Actual results are in `qa/results.csv` (category `authz`) and mismatches in `qa/security-report.md`.

| Endpoint | Anonymous | Member | Club Admin | AG | District Admin | Super Admin | Basis | Code |
|---|---|---|---|---|---|---|---|---|
| `POST /api/auth/mfa/setup` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | AccountSecurityController.cs:53 |
| `POST /api/auth/mfa/verify` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | AccountSecurityController.cs:58 |
| `POST /api/auth/magic-link` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | AccountSecurityController.cs:69 |
| `POST /api/auth/magic-link/consume` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | AccountSecurityController.cs:79 |
| `POST /api/mobile/auth/mfa/setup` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | AccountSecurityController.cs:96 |
| `POST /api/mobile/auth/mfa/verify` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | AccountSecurityController.cs:101 |
| `POST /api/mobile/auth/magic-link` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | AccountSecurityController.cs:111 |
| `POST /api/mobile/auth/magic-link/consume` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | AccountSecurityController.cs:119 |
| `GET /api/Admin/club-admin-years` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanManageClubAdminsAsync, IsSuperAdminOrAdmin | AdminController.cs:36 |
| `GET /api/Admin/district-admin-years` | DENY | DENY | DENY | DENY | SCOPED | ALLOW | [Authorize] + guards: CanManageDistrictAdminsAsync, IsSuperAdminOrAdmin | AdminController.cs:72 |
| `POST /api/Admin/assign-role` | DENY | DENY | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: CanManageClubAdminsAsync, IsMemberOfClubAsync, IsSuperAdmin, IsSuper | AdminController.cs:196 |
| `POST /api/Admin/club-admin-years` | DENY | DENY | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: CanManageClubAdminsAsync, IsSuperAdminOrAdmin | AdminController.cs:305 |
| `POST /api/Admin/remove-role` | DENY | DENY | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: CanManageClubAdminsAsync, IsSuperAdminOrAdmin | AdminController.cs:334 |
| `GET /api/Admin/members-with-roles` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | AdminController.cs:398 |
| `GET /api/Admin/audit-log` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace, IsSuperAdmin (Super Admin only) | AdminController.cs:422 |
| `GET /api/ag-dashboard/available-years` | DENY | DENY | DENY | SCOPED | DENY | ALLOW | [Authorize] + guards: IsAuthorisedRole | AgDashboardController.cs:44 |
| `GET /api/ag-dashboard/clubs` | DENY | DENY | DENY | SCOPED | DENY | ALLOW | [Authorize] + guards: IsAuthorisedRole | AgDashboardController.cs:52 |
| `GET /api/ag-dashboard/clubs/{clubId:int}` | DENY | DENY | DENY | SCOPED | DENY | ALLOW | [Authorize] + guards: IsAuthorisedRole | AgDashboardController.cs:60 |
| `GET /api/ag-dashboard/membership` | DENY | DENY | DENY | SCOPED | DENY | ALLOW | [Authorize] + guards: IsAuthorisedRole | AgDashboardController.cs:69 |
| `GET /api/ag-dashboard/trf` | DENY | DENY | DENY | SCOPED | DENY | ALLOW | [Authorize] + guards: IsAuthorisedRole | AgDashboardController.cs:77 |
| `GET /api/ag-dashboard/excellence` | DENY | DENY | DENY | SCOPED | DENY | ALLOW | [Authorize] + guards: IsAuthorisedRole | AgDashboardController.cs:85 |
| `GET /api/ag-dashboard/youth` | DENY | DENY | DENY | SCOPED | DENY | ALLOW | [Authorize] + guards: IsAuthorisedRole | AgDashboardController.cs:93 |
| `GET /api/ag-dashboard/projects/{projectId:int}` | DENY | DENY | DENY | SCOPED | DENY | ALLOW | [Authorize] + guards: IsAuthorisedRole | AgDashboardController.cs:102 |
| `GET /api/ag-dashboard/projects` | DENY | DENY | DENY | SCOPED | DENY | ALLOW | [Authorize] + guards: IsAuthorisedRole | AgDashboardController.cs:114 |
| `GET /api/ag-dashboard/egovernance` | DENY | DENY | DENY | SCOPED | DENY | ALLOW | [Authorize] + guards: IsAuthorisedRole | AgDashboardController.cs:122 |
| `GET /api/ag-dashboard/district` | DENY | DENY | DENY | SCOPED | DENY | ALLOW | [Authorize] + guards: IsAuthorisedRole | AgDashboardController.cs:130 |
| `GET /api/ag/reports/my-clubs` | DENY | DENY | DENY | SCOPED | DENY | ALLOW | [Authorize] + guards: IsAG | AgReportsController.cs:68 |
| `GET /api/ag/reports/my-years` | DENY | DENY | DENY | SCOPED | DENY | ALLOW | [Authorize] + guards: IsAG | AgReportsController.cs:92 |
| `GET /api/ag/reports/clubs` | DENY | DENY | DENY | SCOPED | DENY | ALLOW | [Authorize] | AgReportsController.cs:112 |
| `GET /api/ag/reports/club-members` | DENY | DENY | DENY | SCOPED | DENY | ALLOW | [Authorize] | AgReportsController.cs:142 |
| `GET /api/ag/reports/club-leadership` | DENY | DENY | DENY | SCOPED | DENY | ALLOW | [Authorize] | AgReportsController.cs:170 |
| `GET /api/ag/reports/board-of-directors` | DENY | DENY | DENY | SCOPED | DENY | ALLOW | [Authorize] | AgReportsController.cs:203 |
| `GET /api/ag/reports/club-websites` | DENY | DENY | DENY | SCOPED | DENY | ALLOW | [Authorize] | AgReportsController.cs:234 |
| `GET /api/ag/reports/club-announcements` | DENY | DENY | DENY | SCOPED | DENY | ALLOW | [Authorize] | AgReportsController.cs:255 |
| `GET /api/ag/reports/club-upcoming-events` | DENY | DENY | DENY | SCOPED | DENY | ALLOW | [Authorize] | AgReportsController.cs:288 |
| `GET /api/ag/reports/club-attendance` | DENY | DENY | DENY | SCOPED | DENY | ALLOW | [Authorize] | AgReportsController.cs:321 |
| `GET /api/ag/reports/club-documents` | DENY | DENY | DENY | SCOPED | DENY | ALLOW | [Authorize] | AgReportsController.cs:350 |
| `GET /api/ag/reports/rotary-projects` | DENY | DENY | DENY | SCOPED | DENY | ALLOW | [Authorize] | AgReportsController.cs:384 |
| `GET /api/ag/reports/trf-contributions` | DENY | DENY | DENY | SCOPED | DENY | ALLOW | [Authorize] | AgReportsController.cs:421 |
| `GET /api/ag/reports/newsletters` | DENY | DENY | DENY | SCOPED | DENY | ALLOW | [Authorize] | AgReportsController.cs:453 |
| `GET /api/ag/reports/club-monthly-reports` | DENY | DENY | DENY | SCOPED | DENY | ALLOW | [Authorize] | AgReportsController.cs:479 |
| `GET /api/ag/reports/members-full-details` | DENY | DENY | DENY | SCOPED | DENY | ALLOW | [Authorize] | AgReportsController.cs:509 |
| `GET /api/ag/reports/members-contact-summary` | DENY | DENY | DENY | SCOPED | DENY | ALLOW | [Authorize] | AgReportsController.cs:539 |
| `GET /api/ag/reports/members-addresses` | DENY | DENY | DENY | SCOPED | DENY | ALLOW | [Authorize] | AgReportsController.cs:564 |
| `GET /api/ag/reports/mobile-app-users` | DENY | DENY | DENY | SCOPED | DENY | ALLOW | [Authorize] | AgReportsController.cs:594 |
| `GET /api/ag/reports/potential-members` | DENY | DENY | DENY | SCOPED | DENY | ALLOW | [Authorize] | AgReportsController.cs:623 |
| `GET /api/ag/reports/family-details` | DENY | DENY | DENY | SCOPED | DENY | ALLOW | [Authorize] | AgReportsController.cs:649 |
| `GET /api/clubs/{clubId}/announcements` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | AnnouncementsController.cs:28 |
| `GET /api/clubs/{clubId}/announcements/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | AnnouncementsController.cs:37 |
| `POST /api/clubs/{clubId}/announcements` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearlessAsync | AnnouncementsController.cs:46 |
| `PUT /api/clubs/{clubId}/announcements/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearlessAsync | AnnouncementsController.cs:58 |
| `DELETE /api/clubs/{clubId}/announcements/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearlessAsync | AnnouncementsController.cs:70 |
| `POST /api/clubs/{clubId}/announcements/upload` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearlessAsync | AnnouncementsController.cs:81 |
| `GET /api/area-of-focus` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | AreaOfFocusController.cs:32 |
| `GET /api/area-of-focus/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | AreaOfFocusController.cs:39 |
| `POST /api/area-of-focus` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | AreaOfFocusController.cs:47 |
| `PUT /api/area-of-focus/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | AreaOfFocusController.cs:54 |
| `DELETE /api/area-of-focus/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | AreaOfFocusController.cs:61 |
| `PUT /api/area-of-focus/reorder` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | AreaOfFocusController.cs:68 |
| `POST /api/area-of-focus/upload` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: EnsureWithinLimit | AreaOfFocusController.cs:83 |
| `GET /api/assistant/me` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | AssistantController.cs:48 |
| `GET /api/assistant/conversations` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | AssistantController.cs:70 |
| `GET /api/assistant/conversations/{id:long}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | AssistantController.cs:78 |
| `DELETE /api/assistant/conversations/{id:long}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | AssistantController.cs:87 |
| `POST /api/assistant/chat` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | AssistantController.cs:97 |
| `GET /api/clubs/{clubId}/attendance` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | AttendanceController.cs:46 |
| `GET /api/clubs/{clubId}/attendance/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | AttendanceController.cs:54 |
| `POST /api/clubs/{clubId}/attendance` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearForDateAsync | AttendanceController.cs:64 |
| `PUT /api/clubs/{clubId}/attendance/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearAsync, guard.ClubYearForDateAsync, guard.LoadClubRecor | AttendanceController.cs:76 |
| `DELETE /api/clubs/{clubId}/attendance/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearAsync, guard.LoadClubRecordScopeAsync | AttendanceController.cs:99 |
| `GET /api/clubs/{clubId}/attendance/years` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | AttendanceController.cs:114 |
| `GET /api/clubs/{clubId}/attendance/members` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | AttendanceController.cs:122 |
| `GET /api/clubs/{clubId}/attendance/standing` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | AttendanceMakeupsController.cs:61 |
| `GET /api/clubs/{clubId}/attendance/makeups` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | AttendanceMakeupsController.cs:71 |
| `GET /api/clubs/{clubId}/attendance/missed` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | AttendanceMakeupsController.cs:82 |
| `POST /api/clubs/{clubId}/attendance/makeups/{id}/review` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearForDateAsync | AttendanceMakeupsController.cs:92 |
| `POST /api/clubs/{clubId}/attendance/makeups` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearForDateAsync | AttendanceMakeupsController.cs:109 |
| `POST /api/attendance/my-makeups` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync, IsClubMemberAsync | AttendanceMakeupsController.cs:120 |
| `DELETE /api/attendance/my-makeups/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | AttendanceMakeupsController.cs:132 |
| `GET /api/clubs/{clubId}/attendance/meetings` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | AttendanceMakeupsController.cs:146 |
| `POST /api/clubs/{clubId}/attendance/{id:int}/close` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | AttendanceMakeupsController.cs:154 |
| `POST /api/clubs/{clubId}/attendance/{id:int}/reopen` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | AttendanceMakeupsController.cs:157 |
| `GET /api/clubs/{clubId}/attendance/{id:int}/sign-in-sheet` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | AttendanceMakeupsController.cs:174 |
| `GET /api/clubs/{clubId}/attendance/rule85` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | AttendanceMakeupsController.cs:189 |
| `GET /api/clubs/{clubId}/attendance/member-type-rules` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | AttendanceMakeupsController.cs:208 |
| `PUT /api/clubs/{clubId}/attendance/member-type-rules` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | AttendanceMakeupsController.cs:215 |
| `DELETE /api/clubs/{clubId}/attendance/makeups/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: EnsureMakeupOpenAsync, guard.ClubYearForDateAsync | AttendanceMakeupsController.cs:223 |
| `GET /api/clubs/{clubId}/attendance/leaves` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | AttendanceMakeupsController.cs:236 |
| `POST /api/clubs/{clubId}/attendance/leaves` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearForDateAsync | AttendanceMakeupsController.cs:243 |
| `DELETE /api/clubs/{clubId}/attendance/leaves/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | AttendanceMakeupsController.cs:253 |
| `GET /api/clubs/{clubId}/attendance/exemptions` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | AttendanceMakeupsController.cs:259 |
| `PUT /api/clubs/{clubId}/attendance/exemptions` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | AttendanceMakeupsController.cs:266 |
| `DELETE /api/clubs/{clubId}/attendance/exemptions/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | AttendanceMakeupsController.cs:275 |
| `GET /api/clubs/{clubId}/attendance/settings` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | AttendanceMakeupsController.cs:281 |
| `PUT /api/clubs/{clubId}/attendance/settings` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | AttendanceMakeupsController.cs:288 |
| `GET /api/settings/attendance-qr` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: EnsureTableAsync, IsSuperAdmin (Super Admin only) | AttendanceQrSettingsController.cs:33 |
| `PUT /api/settings/attendance-qr/all` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | AttendanceQrSettingsController.cs:71 |
| `PUT /api/settings/attendance-qr/club/{clubId:int}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | AttendanceQrSettingsController.cs:87 |
| `DELETE /api/settings/attendance-qr/club/{clubId:int}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | AttendanceQrSettingsController.cs:106 |
| `POST /api/Auth/login` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | AuthController.cs:22 |
| `POST /api/Auth/forgot-password` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | AuthController.cs:43 |
| `POST /api/Auth/reset-password` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | AuthController.cs:58 |
| `POST /api/Auth/change-password` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | AuthController.cs:73 |
| `GET /api/Auth/session` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | AuthController.cs:102 |
| `POST /api/Auth/logout` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | AuthController.cs:106 |
| `GET /api/Auth/login-logs` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | AuthController.cs:114 |
| `GET /api/designations` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | BoardOfDirectorsController.cs:33 |
| `POST /api/designations` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | BoardOfDirectorsController.cs:41 |
| `PUT /api/designations/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsNullOrEmpty | BoardOfDirectorsController.cs:49 |
| `DELETE /api/designations/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | BoardOfDirectorsController.cs:59 |
| `PUT /api/designations/reorder` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | BoardOfDirectorsController.cs:74 |
| `PUT /api/designations/reorder-all` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | BoardOfDirectorsController.cs:83 |
| `GET /api/clubs/{clubId}/board-of-directors` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | BoardOfDirectorsController.cs:92 |
| `GET /api/clubs/{clubId}/board-of-directors/rules` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsTestDistrictClubAsync | BoardOfDirectorsController.cs:105 |
| `GET /api/clubs/{clubId}/board-of-directors/years` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | BoardOfDirectorsController.cs:112 |
| `GET /api/clubs/{clubId}/board-of-directors/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | BoardOfDirectorsController.cs:121 |
| `POST /api/clubs/{clubId}/board-of-directors` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearAsync | BoardOfDirectorsController.cs:130 |
| `PUT /api/clubs/{clubId}/board-of-directors/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearMoveAsync, guard.LoadClubRecordScopeAsync | BoardOfDirectorsController.cs:153 |
| `DELETE /api/clubs/{clubId}/board-of-directors/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearAsync, guard.LoadClubRecordScopeAsync | BoardOfDirectorsController.cs:181 |
| `GET /api/clubs/{clubId}/board-of-directors/search-members` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | BoardOfDirectorsController.cs:198 |
| `PUT /api/clubs/{clubId}/board-of-directors/reorder` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync, guard.ClubYearAsync | BoardOfDirectorsController.cs:208 |
| `GET /api/public/booth/options` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | BoothSignupController.cs:58 |
| `POST /api/public/booth/signups` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | BoothSignupController.cs:71 |
| `GET /api/booth/signups` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | BoothSignupController.cs:98 |
| `POST /api/booth/signups/{id:int}/provision` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsOnAsync | BoothSignupController.cs:113 |
| `POST /api/booth/signups/{id:int}/reject` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | BoothSignupController.cs:162 |
| `POST /api/public/club/{clubId:int}/bulletin/subscribe` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | BulletinSubscribersController.cs:33 |
| `GET /api/public/bulletin/confirm/{token}` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | BulletinSubscribersController.cs:52 |
| `POST /api/public/bulletin/confirm/{token}` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | BulletinSubscribersController.cs:60 |
| `GET /api/public/bulletin/unsubscribe/{token}` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | BulletinSubscribersController.cs:67 |
| `POST /api/public/bulletin/unsubscribe/{token}` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | BulletinSubscribersController.cs:79 |
| `GET /api/clubs/{clubId:int}/bulletin-subscribers` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | BulletinSubscribersController.cs:85 |
| `DELETE /api/clubs/{clubId:int}/bulletin-subscribers/{id:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearlessAsync | BulletinSubscribersController.cs:93 |
| `GET /api/cashfree-kyc` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | CashfreeKycController.cs:24 |
| `POST /api/cashfree-kyc/send-otp` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | CashfreeKycController.cs:33 |
| `POST /api/cashfree-kyc/verify-and-save` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | CashfreeKycController.cs:49 |
| `DELETE /api/cashfree-kyc/{kycId}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | CashfreeKycController.cs:65 |
| `PUT /api/cashfree-kyc/{kycId}/toggle-active` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | CashfreeKycController.cs:74 |
| `GET /api/cashfree-kyc/{kycId}/detail` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | CashfreeKycController.cs:83 |
| `POST /api/cashfree-kyc/refresh-all` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | CashfreeKycController.cs:99 |
| `POST /api/cashfree-kyc/sync/{vendorId}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | CashfreeKycController.cs:108 |
| `POST /api/cashfree-kyc/{kycId}/refresh` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | CashfreeKycController.cs:124 |
| `GET /api/chat/conversations` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | ChatController.cs:41 |
| `POST /api/chat/conversations` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | ChatController.cs:44 |
| `GET /api/chat/conversations/{id:int}/members` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ChatController.cs:47 |
| `POST /api/chat/conversations/{id:int}/members` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ChatController.cs:50 |
| `DELETE /api/chat/conversations/{id:int}/members/{memberId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ChatController.cs:53 |
| `GET /api/chat/conversations/{id:int}/messages` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ChatController.cs:56 |
| `POST /api/chat/conversations/{id:int}/messages` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ChatController.cs:60 |
| `POST /api/chat/conversations/{id:int}/read` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ChatController.cs:63 |
| `POST /api/chat/messages/{messageId:long}/report` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ChatController.cs:66 |
| `GET /api/{scope:regex(^(clubs|districts)$)}/{ownerId:int}/chat-moderation/reports` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ChatController.cs:99 |
| `POST /api/{scope:regex(^(clubs|districts)$)}/{ownerId:int}/chat-moderation/messages/{messageId:long}/hide` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ChatController.cs:103 |
| `POST /api/{scope:regex(^(clubs|districts)$)}/{ownerId:int}/chat-moderation/messages/{messageId:long}/unhide` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ChatController.cs:107 |
| `POST /api/{scope:regex(^(clubs|districts)$)}/{ownerId:int}/chat-moderation/conversations/{conversationId:int}/mute/{memberId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ChatController.cs:111 |
| `POST /api/{scope:regex(^(clubs|districts)$)}/{ownerId:int}/chat-moderation/conversations/{conversationId:int}/unmute/{memberId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ChatController.cs:115 |
| `POST /api/{scope:regex(^(clubs|districts)$)}/{ownerId:int}/chat-moderation/reports/{reportId:int}/resolve` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ChatController.cs:119 |
| `GET /api/citation-matrix` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync, IsSuperAdmin, guard.IsSuperAdmin (Sup | CitationMatrixController.cs:32 |
| `GET /api/clubs/{clubId}/website-data/about` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | ClubAboutController.cs:28 |
| `GET /api/clubs/{clubId}/website-data/about/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | ClubAboutController.cs:36 |
| `POST /api/clubs/{clubId}/website-data/about` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearlessAsync | ClubAboutController.cs:45 |
| `PUT /api/clubs/{clubId}/website-data/about/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearlessAsync | ClubAboutController.cs:63 |
| `DELETE /api/clubs/{clubId}/website-data/about/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearlessAsync | ClubAboutController.cs:74 |
| `POST /api/clubs/{clubId}/website-data/about/upload` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearlessAsync | ClubAboutController.cs:85 |
| `GET /api/clubs/{clubId:int}/accounts/summary` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ClubAccountsController.cs:44 |
| `GET /api/clubs/{clubId:int}/accounts` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ClubAccountsController.cs:47 |
| `POST /api/clubs/{clubId:int}/accounts/chart` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ClubAccountsController.cs:51 |
| `PUT /api/clubs/{clubId:int}/accounts/chart/{accountId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ClubAccountsController.cs:55 |
| `GET /api/clubs/{clubId:int}/accounts/journal` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ClubAccountsController.cs:62 |
| `GET /api/clubs/{clubId:int}/accounts/journal/{entryId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ClubAccountsController.cs:66 |
| `POST /api/clubs/{clubId:int}/accounts/journal` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ClubAccountsController.cs:73 |
| `POST /api/clubs/{clubId:int}/accounts/journal/quick` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ClubAccountsController.cs:77 |
| `POST /api/clubs/{clubId:int}/accounts/journal/{entryId:int}/reverse` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ClubAccountsController.cs:81 |
| `GET /api/clubs/{clubId:int}/accounts/reports/profit-loss` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ClubAccountsController.cs:88 |
| `GET /api/clubs/{clubId:int}/accounts/reports/balance-sheet` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ClubAccountsController.cs:92 |
| `GET /api/clubs/{clubId:int}/accounts/reports/budget` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ClubAccountsController.cs:96 |
| `PUT /api/clubs/{clubId:int}/accounts/budget/{yearId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ClubAccountsController.cs:103 |
| `GET /api/clubs/{clubId:int}/accounts/vendors` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ClubAccountsController.cs:109 |
| `POST /api/clubs/{clubId:int}/accounts/vendors` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ClubAccountsController.cs:112 |
| `PUT /api/clubs/{clubId:int}/accounts/vendors/{vendorId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ClubAccountsController.cs:116 |
| `GET /api/clubs/{clubId:int}/accounts/reconciliation/{accountId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ClubAccountsController.cs:125 |
| `POST /api/clubs/{clubId:int}/accounts/reconciliation/{accountId:int}/lines` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ClubAccountsController.cs:129 |
| `POST /api/clubs/{clubId:int}/accounts/reconciliation/{accountId:int}/import` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ClubAccountsController.cs:135 |
| `POST /api/clubs/{clubId:int}/accounts/reconciliation/{accountId:int}/auto-match` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ClubAccountsController.cs:146 |
| `POST /api/clubs/{clubId:int}/accounts/statement-lines/{lineId:int}/match` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ClubAccountsController.cs:150 |
| `POST /api/clubs/{clubId:int}/accounts/statement-lines/{lineId:int}/unmatch` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ClubAccountsController.cs:154 |
| `DELETE /api/clubs/{clubId:int}/accounts/statement-lines/{lineId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ClubAccountsController.cs:158 |
| `GET /api/clubs/{clubId:int}/accounts/journal/{entryId:int}/voucher` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ClubAccountsController.cs:164 |
| `GET /api/clubs/{clubId:int}/accounts/reports/aged` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ClubAccountsController.cs:171 |
| `GET /api/clubs/{clubId:int}/accounts/export/{report}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ClubAccountsController.cs:176 |
| `GET /api/club-admin-dashboard/available-years` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | ClubAdminDashboardController.cs:57 |
| `GET /api/club-admin-dashboard/overview` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | ClubAdminDashboardController.cs:69 |
| `GET /api/club-admin-dashboard/foundation` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | ClubAdminDashboardController.cs:81 |
| `GET /api/club-admin-dashboard/membership` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | ClubAdminDashboardController.cs:93 |
| `GET /api/club-admin-dashboard/avenue` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | ClubAdminDashboardController.cs:105 |
| `GET /api/club-admin-dashboard/egovernance` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | ClubAdminDashboardController.cs:117 |
| `GET /api/club-admin-dashboard/communication` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | ClubAdminDashboardController.cs:129 |
| `GET /api/club-admin-dashboard/website` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | ClubAdminDashboardController.cs:141 |
| `GET /api/club-admin-dashboard/payments` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | ClubAdminDashboardController.cs:153 |
| `GET /api/club-admin-dashboard/dashboard-directory` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | ClubAdminDashboardController.cs:167 |
| `GET /api/club-admin-dashboard/dashboard-bod` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | ClubAdminDashboardController.cs:179 |
| `GET /api/club-admin-dashboard/dashboard-rotary-network` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | ClubAdminDashboardController.cs:191 |
| `GET /api/club-admin-dashboard/service-projects-overview` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | ClubAdminDashboardController.cs:205 |
| `GET /api/club-admin-dashboard/service-projects-avenue` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | ClubAdminDashboardController.cs:217 |
| `GET /api/club-admin-dashboard/rotary-org-terminated-members` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole, IsNullOrWhiteSpace | ClubAdminDashboardController.cs:235 |
| `GET /api/admin/club-admin-limit` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | ClubAdminLimitController.cs:50 |
| `PUT /api/admin/club-admin-limit` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | ClubAdminLimitController.cs:61 |
| `GET /api/admin/club-admin-limit/report` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | ClubAdminLimitController.cs:80 |
| `GET /api/clubs/{clubId}/website-data/advertisements` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | ClubAdvertisementController.cs:28 |
| `GET /api/clubs/{clubId}/website-data/advertisements/available-years` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | ClubAdvertisementController.cs:38 |
| `GET /api/clubs/{clubId}/website-data/advertisements/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | ClubAdvertisementController.cs:51 |
| `POST /api/clubs/{clubId}/website-data/advertisements` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearAsync | ClubAdvertisementController.cs:60 |
| `PUT /api/clubs/{clubId}/website-data/advertisements/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubRecordYearAsync | ClubAdvertisementController.cs:71 |
| `DELETE /api/clubs/{clubId}/website-data/advertisements/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubRecordYearAsync | ClubAdvertisementController.cs:83 |
| `POST /api/clubs/{clubId}/website-data/advertisements/upload-image` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearlessAsync | ClubAdvertisementController.cs:94 |
| `POST /api/clubs/{clubId}/website-data/advertisements/upload-document` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ClubAdvertisementController.cs:116 |
| `PUT /api/clubs/{clubId}/website-data/advertisements/reorder` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubReorderYearsAsync | ClubAdvertisementController.cs:134 |
| `PUT /api/clubs/{clubId}/website-data/advertisements/reorder-all` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubReorderYearsAsync | ClubAdvertisementController.cs:151 |
| `GET /api/club-analytics/excel` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsAuthorised, IsSuperAdmin (Super Admin only) | ClubAnalyticsController.cs:41 |
| `GET /api/clubs/{clubId}/website-data/banners` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | ClubBannerController.cs:35 |
| `GET /api/clubs/{clubId}/website-data/banners/available-years` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | ClubBannerController.cs:45 |
| `GET /api/clubs/{clubId}/website-data/banners/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | ClubBannerController.cs:58 |
| `POST /api/clubs/{clubId}/website-data/banners` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearAsync | ClubBannerController.cs:67 |
| `PUT /api/clubs/{clubId}/website-data/banners/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubRecordYearAsync | ClubBannerController.cs:78 |
| `DELETE /api/clubs/{clubId}/website-data/banners/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubRecordYearAsync | ClubBannerController.cs:90 |
| `POST /api/clubs/{clubId}/website-data/banners/upload` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: EnsureWithinLimit, guard.ClubYearlessAsync | ClubBannerController.cs:102 |
| `POST /api/clubs/{clubId}/website-data/banners/upload-document` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearlessAsync | ClubBannerController.cs:119 |
| `PUT /api/clubs/{clubId}/website-data/banners/reorder` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubReorderYearsAsync | ClubBannerController.cs:140 |
| `PUT /api/clubs/{clubId}/website-data/banners/reorder-all` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubReorderYearsAsync | ClubBannerController.cs:158 |
| `GET /api/clubs/{clubId}/bulletins` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ClubBulletinsController.cs:38 |
| `GET /api/clubs/{clubId}/bulletins/options` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ClubBulletinsController.cs:46 |
| `GET /api/clubs/{clubId}/bulletins/{id:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ClubBulletinsController.cs:53 |
| `POST /api/clubs/{clubId}/bulletins/preview` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ClubBulletinsController.cs:62 |
| `POST /api/clubs/{clubId}/bulletins` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearlessAsync | ClubBulletinsController.cs:70 |
| `PUT /api/clubs/{clubId}/bulletins/{id:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearlessAsync | ClubBulletinsController.cs:78 |
| `DELETE /api/clubs/{clubId}/bulletins/{id:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearlessAsync | ClubBulletinsController.cs:86 |
| `POST /api/clubs/{clubId}/bulletins/{id:int}/send` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearlessAsync | ClubBulletinsController.cs:93 |
| `GET /api/clubs/{clubId}/website-data/contact_details` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | ClubContactDetailController.cs:28 |
| `GET /api/clubs/{clubId}/website-data/contact_details/available-years` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | ClubContactDetailController.cs:38 |
| `GET /api/clubs/{clubId}/website-data/contact_details/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | ClubContactDetailController.cs:53 |
| `POST /api/clubs/{clubId}/website-data/contact_details` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearAsync | ClubContactDetailController.cs:62 |
| `PUT /api/clubs/{clubId}/website-data/contact_details/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubRecordYearAsync | ClubContactDetailController.cs:73 |
| `DELETE /api/clubs/{clubId}/website-data/contact_details/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubRecordYearAsync | ClubContactDetailController.cs:85 |
| `GET /api/club-dues` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ClubDuesController.cs:120 |
| `GET /api/club-dues/{id}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ClubDuesController.cs:127 |
| `POST /api/club-dues` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin, guard.DistrictYearByLabelAsync (Super Admin only) | ClubDuesController.cs:136 |
| `PUT /api/club-dues/{id}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin, guard.DuesCampaignYearAsync (Super Admin only) | ClubDuesController.cs:155 |
| `DELETE /api/club-dues/{id}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin, guard.DuesCampaignYearAsync (Super Admin only) | ClubDuesController.cs:167 |
| `PATCH /api/club-dues/{id}/toggle-active` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin, guard.DuesCampaignYearAsync (Super Admin only) | ClubDuesController.cs:178 |
| `POST /api/club-dues/{id}/sync` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin, guard.DuesCampaignYearAsync (Super Admin only) | ClubDuesController.cs:190 |
| `GET /api/club-dues/{id}/clubs` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsDistrictAdminForDuesAsync, IsSuperAdmin (Super Admin only) | ClubDuesController.cs:201 |
| `GET /api/club-dues/{id}/clubs/{clubId}/members` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsDistrictAdminForDuesAsync, IsSuperAdmin (Super Admin only) | ClubDuesController.cs:209 |
| `PUT /api/club-dues/{id}/clubs/{clubDuesClubId}/rate` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin, guard.DuesCampaignYearAsync (Super Admin only) | ClubDuesController.cs:216 |
| `POST /api/club-dues/{id}/offline-payment` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsDistrictAdminForDuesAsync, IsSuperAdmin, guard.DuesCampaignYearAsy | ClubDuesController.cs:230 |
| `POST /api/club-dues/payments/{paymentId}/approve-reject` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsDistrictAdminForPaymentAsync, IsSuperAdmin, guard.DuesPaymentYearA | ClubDuesController.cs:241 |
| `POST /api/club-dues/payments/{paymentId}/receipt` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin, guard.DuesPaymentYearAsync (Super Admin only) | ClubDuesController.cs:260 |
| `GET /api/club-dues/payments/{paymentId}/offline-details` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsDistrictAdminForPaymentAsync, IsSuperAdmin (Super Admin only) | ClubDuesController.cs:272 |
| `PUT /api/club-dues/payments/{paymentId}/update-offline` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsDistrictAdminForPaymentAsync, IsSuperAdmin, guard.DuesPaymentYearA | ClubDuesController.cs:281 |
| `GET /api/club-dues/{id}/clubs/{clubId}/vendors` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ClubDuesController.cs:293 |
| `GET /api/club-dues/{id}/all-club-vendors` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ClubDuesController.cs:300 |
| `PUT /api/club-dues/{id}/clubs/{clubId}/vendors` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin, guard.DuesCampaignYearAsync (Super Admin only) | ClubDuesController.cs:307 |
| `GET /api/club-dues/{id}/clubs/{clubId}/offline-accounts` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsDistrictAdminForDuesAsync, IsSuperAdmin (Super Admin only) | ClubDuesController.cs:320 |
| `GET /api/club-dues/officer/{duesId}/offline-accounts` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanPayForClubAsync | ClubDuesController.cs:329 |
| `POST /api/club-dues/{id}/reminder` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsDistrictAdminForDuesAsync, IsSuperAdmin, guard.DuesCampaignYearAsy | ClubDuesController.cs:338 |
| `POST /api/club-dues/{id}/clubs/{clubId}/reminder` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsDistrictAdminForDuesAsync, IsSuperAdmin, guard.DuesCampaignYearAsy | ClubDuesController.cs:350 |
| `POST /api/club-dues/test-email` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsDistrictAdminOfDistrictAsync, IsSuperAdmin, guard.DistrictYearless | ClubDuesController.cs:365 |
| `GET /api/club-dues/{id}/report` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsDistrictAdminForDuesAsync, IsSuperAdmin (Super Admin only) | ClubDuesController.cs:388 |
| `GET /api/club-dues/{id}/export` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ClubDuesController.cs:397 |
| `GET /api/club-dues/{id}/clubs/{clubId}/pay-link` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ClubDuesController.cs:405 |
| `POST /api/club-dues/{id}/create-google-sheet` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin, guard.DuesCampaignYearAsync (Super Admin only) | ClubDuesController.cs:414 |
| `DELETE /api/club-dues/{id}/delete-google-sheet` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin, guard.DuesCampaignYearAsync (Super Admin only) | ClubDuesController.cs:430 |
| `POST /api/club-dues/resync-all-google-sheets` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ClubDuesController.cs:449 |
| `GET /api/club-dues/officer/my-clubs` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | ClubDuesController.cs:468 |
| `GET /api/club-dues/officer/{duesId}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanPayForClubAsync | ClubDuesController.cs:492 |
| `POST /api/club-dues/officer/{duesId}/pay` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanPayForClubAsync | ClubDuesController.cs:502 |
| `POST /api/club-dues/officer/{duesId}/verify` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanPayForClubAsync | ClubDuesController.cs:516 |
| `GET /api/club-dues/officer/{duesId}/pay-link` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanPayForClubAsync | ClubDuesController.cs:525 |
| `POST /api/club-dues/officer/{duesId}/offline-payment` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanPayForClubAsync | ClubDuesController.cs:533 |
| `GET /api/club-dues/my-district` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsDistrictAdminOfDistrictAsync, IsSuperAdmin (Super Admin only) | ClubDuesController.cs:557 |
| `GET /api/club-dues/{id}/content` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsDistrictAdminForDuesAsync, IsSuperAdmin (Super Admin only) | ClubDuesController.cs:611 |
| `PATCH /api/club-dues/{id}/content` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsDistrictAdminForDuesAsync, IsSuperAdmin, guard.DuesCampaignYearAsy | ClubDuesController.cs:621 |
| `GET /api/mobile/club-finder` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: IsNullOrEmpty | ClubFinderController.cs:27 |
| `GET /api/mobile/club-finder/near-me` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: IsNullOrEmpty | ClubFinderController.cs:98 |
| `GET /api/mobile/club-finder/{clubId}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync, IsNullOrWhiteSpace | ClubFinderController.cs:185 |
| `GET /api/mobile/club-finder/{clubId}/members` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync, IsNullOrWhiteSpace | ClubFinderController.cs:316 |
| `GET /api/mobile/club-finder/members/{memberId}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ClubFinderController.cs:417 |
| `GET /api/mobile/club-finder/{clubId}/events` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | ClubFinderController.cs:545 |
| `GET /api/mobile/club-finder/events/{eventId}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ClubFinderController.cs:585 |
| `GET /api/mobile/club-finder/{clubId}/project-years` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | ClubFinderController.cs:629 |
| `GET /api/mobile/club-finder/{clubId}/projects` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | ClubFinderController.cs:655 |
| `GET /api/mobile/club-finder/projects/{projectId}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ClubFinderController.cs:717 |
| `GET /api/club-foundation-goals/list` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | ClubFoundationGoalsController.cs:33 |
| `POST /api/club-foundation-goals` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | ClubFoundationGoalsController.cs:45 |
| `DELETE /api/club-foundation-goals/{yearId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | ClubFoundationGoalsController.cs:63 |
| `GET /api/public/club/{clubId:int}/gallery` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | ClubGalleryPublicController.cs:79 |
| `GET /api/public/club/{clubId:int}/past-events` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | ClubGalleryPublicController.cs:176 |
| `GET /api/admin/club-leadership` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ClubLeadershipController.cs:45 |
| `GET /api/admin/club-leadership/club-members` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ClubLeadershipController.cs:107 |
| `POST /api/admin/club-leadership` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: EnsureActiveClubAdminRoleAsync, IsSuperAdmin (Super Admin only) | ClubLeadershipController.cs:135 |
| `POST /api/admin/club-leadership/schedule-email` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ClubLeadershipController.cs:280 |
| `POST /api/admin/club-leadership/make-admin` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: EnsureActiveClubAdminRoleAsync, IsNullOrWhiteSpace, IsSuperAdmin (Su | ClubLeadershipController.cs:324 |
| `DELETE /api/admin/club-leadership/schedule/{id}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ClubLeadershipController.cs:431 |
| `GET /api/admin/club-leadership/debug/member-roles` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ClubLeadershipController.cs:454 |
| `GET /api/admin/club-leadership/all-schedules` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ClubLeadershipController.cs:487 |
| `GET /api/admin/club-leadership/schedule-log` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ClubLeadershipController.cs:510 |
| `GET /api/admin/club-leadership/email-status` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ClubLeadershipController.cs:532 |
| `GET /api/clubs/{clubId}/mass-emails` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | ClubMassEmailsController.cs:37 |
| `GET /api/clubs/{clubId}/mass-emails/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | ClubMassEmailsController.cs:48 |
| `POST /api/clubs/{clubId}/mass-emails` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearlessAsync | ClubMassEmailsController.cs:59 |
| `PUT /api/clubs/{clubId}/mass-emails/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ClubMassEmailsController.cs:76 |
| `DELETE /api/clubs/{clubId}/mass-emails/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ClubMassEmailsController.cs:91 |
| `POST /api/clubs/{clubId}/mass-emails/{id}/send` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ClubMassEmailsController.cs:106 |
| `GET /api/clubs/{clubId}/mass-emails/{id}/non-openers` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ClubMassEmailsController.cs:122 |
| `POST /api/clubs/{clubId}/mass-emails/{id}/resend-non-openers` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearlessAsync | ClubMassEmailsController.cs:132 |
| `GET /api/clubs/{clubId}/mass-emails/{id}/recipients` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | ClubMassEmailsController.cs:149 |
| `GET /api/clubs/{clubId}/mass-emails/recipient-count` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync, IsNullOrEmpty | ClubMassEmailsController.cs:159 |
| `GET /api/clubs/{clubId:int}/members/{memberId:int}/honorary-status` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ClubMemberHonoraryController.cs:50 |
| `PATCH /api/clubs/{clubId:int}/members/{memberId:int}/honorary-status` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ClubMemberHonoraryController.cs:72 |
| `GET /api/clubs/{clubId}/has-website` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: HasWebsite, IsClubDrillReachableAsync | ClubMenuController.cs:44 |
| `GET /api/clubs/{clubId}/website-data/menu_list` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | ClubMenuController.cs:58 |
| `GET /api/clubs/{clubId}/website-data/menu_list/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | ClubMenuController.cs:66 |
| `POST /api/clubs/{clubId}/website-data/menu_list` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearlessAsync | ClubMenuController.cs:75 |
| `PUT /api/clubs/{clubId}/website-data/menu_list/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearlessAsync | ClubMenuController.cs:105 |
| `PUT /api/clubs/{clubId}/website-data/menu_list/{id}/active` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ClubMenuController.cs:136 |
| `DELETE /api/clubs/{clubId}/website-data/menu_list/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ClubMenuController.cs:162 |
| `PUT /api/clubs/{clubId}/website-data/menu_list/reorder` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearlessAsync | ClubMenuController.cs:175 |
| `POST /api/clubs/{clubId}/website-data/menu_list/upload-document` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearlessAsync | ClubMenuController.cs:186 |
| `GET /api/clubs/{clubId}/website-data/menu_list/{menuId}/submenus` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | ClubMenuController.cs:209 |
| `POST /api/clubs/{clubId}/website-data/menu_list/{menuId}/submenus` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ClubMenuController.cs:217 |
| `PUT /api/clubs/{clubId}/website-data/menu_list/{menuId}/submenus/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ClubMenuController.cs:227 |
| `DELETE /api/clubs/{clubId}/website-data/menu_list/{menuId}/submenus/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearlessAsync | ClubMenuController.cs:245 |
| `PUT /api/clubs/{clubId}/website-data/menu_list/{menuId}/submenus/reorder` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearlessAsync | ClubMenuController.cs:263 |
| `PUT /api/clubs/{clubId}/website-data/menu_list/reorder-bulk` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearlessAsync | ClubMenuController.cs:275 |
| `PUT /api/clubs/{clubId}/website-data/menu_list/{menuId}/submenus/reorder-bulk` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearlessAsync | ClubMenuController.cs:286 |
| `GET /api/clubs/{clubId}/monthly-reports/years` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | ClubMonthlyReportController.cs:36 |
| `GET /api/clubs/{clubId}/monthly-reports/months/{yearId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | ClubMonthlyReportController.cs:44 |
| `GET /api/clubs/{clubId}/monthly-reports/detail/{yearId:int}/{month:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | ClubMonthlyReportController.cs:52 |
| `POST /api/clubs/{clubId}/monthly-reports/init/{yearId:int}/{month:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearAsync | ClubMonthlyReportController.cs:60 |
| `GET /api/clubs/{clubId}/monthly-reports/meetings/{yearId:int}/{month:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | ClubMonthlyReportController.cs:72 |
| `GET /api/clubs/{clubId}/monthly-reports/projects/{yearId:int}/{month:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | ClubMonthlyReportController.cs:80 |
| `POST /api/clubs/{clubId}/monthly-reports/word-v2/{yearId:int}/{month:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync, IsNullOrWhiteSpace | ClubMonthlyReportController.cs:92 |
| `GET /api/clubs/{clubId}/monthly-reports/word/{yearId:int}/{month:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync, IsNullOrWhiteSpace | ClubMonthlyReportController.cs:122 |
| `GET /api/clubs/{clubId}/monthly-reports/member-stats/{yearId:int}/{month:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | ClubMonthlyReportController.cs:160 |
| `PUT /api/clubs/{clubId}/monthly-reports/member-info/{reportId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubRecordYearAsync | ClubMonthlyReportController.cs:169 |
| `GET /api/clubs/{clubId}/monthly-reports/preview/{yearId:int}/{month:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync, guard.ClubYearAsync | ClubMonthlyReportController.cs:189 |
| `POST /api/clubs/{clubId}/monthly-reports/upload-to-district/{reportId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace, guard.ClubRecordYearAsync | ClubMonthlyReportController.cs:205 |
| `POST /api/clubs/{clubId}/monthly-reports/send-report-email` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync, guard.ClubYearAsync | ClubMonthlyReportController.cs:245 |
| `GET /api/clubs/{clubId}/club-report/attendance-matrix` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | ClubReportController.cs:64 |
| `GET /api/clubs/{clubId}/club-report` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | ClubReportController.cs:137 |
| `GET /api/clubs/{clubId}/club-report/avenue-of-service-raw-data` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | ClubReportController.cs:668 |
| `GET /api/clubs/{clubId}/club-report/annual-club-service-raw-data` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | ClubReportController.cs:734 |
| `GET /api/clubs/{clubId}/club-report/avenue-word` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | ClubReportController.cs:787 |
| `GET /api/clubs/{clubId}/club-report/annual-report` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | ClubReportController.cs:809 |
| `GET /api/clubs/{clubId}/club-report/available-years` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | ClubReportController.cs:866 |
| `GET /api/clubs/{clubId}/rotary-org-credentials` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ClubRotaryOrgCredentialsController.cs:24 |
| `PUT /api/clubs/{clubId}/rotary-org-credentials` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace, guard.ClubYearlessAsync | ClubRotaryOrgCredentialsController.cs:38 |
| `GET /api/Clubs` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin, guard.IsSuperAdmin (Super Admin only) | ClubsController.cs:49 |
| `GET /api/Clubs/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ClubsController.cs:69 |
| `GET /api/Clubs/{id}/members` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync, IsSuperAdmin (Super Admin only) | ClubsController.cs:78 |
| `GET /api/Clubs/{id}/members/years` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync, IsSuperAdmin (Super Admin only) | ClubsController.cs:109 |
| `GET /api/Clubs/{id}/members/export` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ClubsController.cs:127 |
| `GET /api/Clubs/{id}/members/print` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace | ClubsController.cs:167 |
| `GET /api/Clubs/{id}/members/{memberId}/cog-designation` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ClubsController.cs:243 |
| `PUT /api/Clubs/{id}/members/{memberId}/cog-designation` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsMatch, IsSuperAdmin, guard.ClubYearlessAsync (Super Admin only) | ClubsController.cs:258 |
| `GET /api/Clubs/{id}/terminated-members` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ClubsController.cs:288 |
| `POST /api/Clubs` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ClubsController.cs:299 |
| `PUT /api/Clubs/{id}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ClubsController.cs:317 |
| `DELETE /api/Clubs/{id}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ClubsController.cs:339 |
| `POST /api/Clubs/{id}/members` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ClubsController.cs:354 |
| `DELETE /api/Clubs/{id}/members/{memberId}` | DENY | DENY | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsSuperAdminOrAdmin, IsValidAsync, guard.ClubYearlessAsync | ClubsController.cs:375 |
| `GET /api/Clubs/{id}/members/{memberId}/removal-preview` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsSuperAdminOrAdmin | ClubsController.cs:397 |
| `POST /api/Clubs/upload` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ClubsController.cs:410 |
| `GET /api/Clubs/{id:int}/logos` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ClubsController.cs:454 |
| `PUT /api/Clubs/{id:int}/logos` | DENY | DENY | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsSuperAdminOrAdmin | ClubsController.cs:465 |
| `POST /api/Clubs/{id:int}/upload-club-logo` | DENY | DENY | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsSuperAdminOrAdmin | ClubsController.cs:478 |
| `POST /api/Clubs/{id:int}/upload-rotary-logo` | DENY | DENY | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsSuperAdminOrAdmin | ClubsController.cs:491 |
| `GET /api/clubs/{clubId}/website-data/social_media_links` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | ClubSocialLinkController.cs:28 |
| `GET /api/clubs/{clubId}/website-data/social_media_links/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | ClubSocialLinkController.cs:36 |
| `POST /api/clubs/{clubId}/website-data/social_media_links` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearlessAsync | ClubSocialLinkController.cs:45 |
| `PUT /api/clubs/{clubId}/website-data/social_media_links/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearlessAsync | ClubSocialLinkController.cs:56 |
| `DELETE /api/clubs/{clubId}/website-data/social_media_links/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearlessAsync | ClubSocialLinkController.cs:67 |
| `PUT /api/clubs/{clubId}/website-data/social_media_links/reorder-all` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearlessAsync | ClubSocialLinkController.cs:79 |
| `GET /api/club-stories/{clubId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace | ClubStoriesController.cs:38 |
| `POST /api/club-stories/{clubId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ClubStoriesController.cs:46 |
| `PUT /api/club-stories/{clubId:int}/{id:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ClubStoriesController.cs:55 |
| `DELETE /api/club-stories/{clubId:int}/{id:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ClubStoriesController.cs:65 |
| `POST /api/club-stories/{clubId:int}/{id:int}/review` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ClubStoriesController.cs:73 |
| `GET /api/public/club/{clubId:int}/stories` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | ClubStoriesController.cs:87 |
| `GET /api/clubs/{clubId}/website-data/theme` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | ClubThemeController.cs:26 |
| `PUT /api/clubs/{clubId}/website-data/theme` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearlessAsync | ClubThemeController.cs:35 |
| `GET /api/public/club-website/by-host` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | ClubWebsitePublicController.cs:49 |
| `GET /api/public/club-website/renew-link` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | ClubWebsitePublicController.cs:145 |
| `GET /api/public/club-website/preview` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | ClubWebsitePublicController.cs:227 |
| `GET /api/public/club/{clubId:int}/years` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | ClubWebsitePublicDataController.cs:78 |
| `GET /api/public/club/{clubId:int}/about` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | ClubWebsitePublicDataController.cs:147 |
| `GET /api/public/club/{clubId:int}/banners` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | ClubWebsitePublicDataController.cs:246 |
| `GET /api/public/club/{clubId:int}/advertisements` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | ClubWebsitePublicDataController.cs:293 |
| `GET /api/public/club/{clubId:int}/bod` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | ClubWebsitePublicDataController.cs:347 |
| `GET /api/public/club/{clubId:int}/directory` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | ClubWebsitePublicDataController.cs:408 |
| `GET /api/public/club/{clubId:int}/past-presidents` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | ClubWebsitePublicDataController.cs:475 |
| `GET /api/public/club/{clubId:int}/calendar` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | ClubWebsitePublicDataController.cs:533 |
| `GET /api/public/club/{clubId:int}/projects/{projectId:int}` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | ClubWebsitePublicDataController.cs:735 |
| `GET /api/public/district/{districtId:int}/clubs/{clubId:int}/projects/{projectId:int}` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | ClubWebsitePublicDataController.cs:746 |
| `GET /api/public/district/{districtId:int}/projects` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | ClubWebsitePublicDataController.cs:757 |
| `GET /api/public/district/{districtId:int}/snapshot` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | ClubWebsitePublicDataController.cs:774 |
| `GET /api/public/club/{clubId:int}/projects` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | ClubWebsitePublicDataController.cs:1080 |
| `GET /api/clubs/{clubId:int}/showcase/projects` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | ClubWebsitePublicDataController.cs:1098 |
| `GET /api/public/club/{clubId:int}/meetings` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | ClubWebsitePublicDataController.cs:1113 |
| `GET /api/public/club/{clubId:int}/menus` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | ClubWebsitePublicDataController.cs:1237 |
| `GET /api/public/club/{clubId:int}/international-president` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | ClubWebsitePublicDataController.cs:1355 |
| `GET /api/public/club/{clubId:int}/district-governor` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | ClubWebsitePublicDataController.cs:1406 |
| `GET /api/public/club/{clubId:int}/upcoming-events` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | ClubWebsitePublicDataController.cs:1467 |
| `GET /api/public/club/{clubId:int}/newsletters` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | ClubWebsitePublicDataController.cs:1509 |
| `GET /api/public/club/{clubId:int}/v2/banners` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | ClubWebsitePublicDataV2Controller.cs:116 |
| `GET /api/public/club/{clubId:int}/v2/advertisements` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | ClubWebsitePublicDataV2Controller.cs:172 |
| `GET /api/public/club/{clubId:int}/v2/impact` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | ClubWebsitePublicDataV2Controller.cs:237 |
| `GET /api/public/club/{clubId:int}/v2/years` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | ClubWebsitePublicDataV2Controller.cs:372 |
| `GET /api/public/club/{clubId:int}/v2/about` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | ClubWebsitePublicDataV2Controller.cs:478 |
| `GET /api/public/club/{clubId:int}/v2/bod` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | ClubWebsitePublicDataV2Controller.cs:579 |
| `GET /api/public/club/{clubId:int}/v2/gallery` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | ClubWebsitePublicDataV2Controller.cs:644 |
| `GET /api/public/club/{clubId:int}/v2/projects` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | ClubWebsitePublicDataV2Controller.cs:766 |
| `GET /api/clubs/{clubId}/website-status` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace | ClubWebsitesController.cs:55 |
| `GET /api/admin/club-websites` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsNullOrEmpty, IsSuperAdmin (Super Admin only) | ClubWebsitesController.cs:112 |
| `GET /api/admin/club-websites/{id}/logs` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ClubWebsitesController.cs:221 |
| `GET /api/admin/club-websites/available-clubs` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ClubWebsitesController.cs:240 |
| `GET /api/admin/club-websites/club-history` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ClubWebsitesController.cs:261 |
| `GET /api/admin/club-websites/settings` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ClubWebsitesController.cs:277 |
| `POST /api/admin/club-websites/check-domain-pointing` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: CheckAsync, CheckDomainPointing, IsNullOrWhiteSpace, IsSuperAdmin (S | ClubWebsitesController.cs:299 |
| `GET /api/admin/club-websites/domain-plesk-status` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace, IsSuperAdmin (Super Admin only) | ClubWebsitesController.cs:310 |
| `PUT /api/admin/club-websites/settings` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace, IsSuperAdmin (Super Admin only) | ClubWebsitesController.cs:324 |
| `POST /api/admin/club-websites` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace, IsSuperAdmin (Super Admin only) | ClubWebsitesController.cs:374 |
| `PUT /api/admin/club-websites/{id}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: CheckAsync, IsNullOrWhiteSpace, IsSuperAdmin (Super Admin only) | ClubWebsitesController.cs:531 |
| `DELETE /api/admin/club-websites/{id}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ClubWebsitesController.cs:710 |
| `POST /api/admin/club-websites/{id}/activate` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ClubWebsitesController.cs:799 |
| `POST /api/admin/club-websites/{id}/retry-activation` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ClubWebsitesController.cs:806 |
| `POST /api/admin/club-websites/{id}/retry-ssl` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace, IsSuperAdmin (Super Admin only) | ClubWebsitesController.cs:814 |
| `GET /api/admin/club-websites/plesk/diagnostic-subdomain` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace, IsSuperAdmin (Super Admin only) | ClubWebsitesController.cs:858 |
| `GET /api/admin/club-websites/plesk/diagnostic` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ClubWebsitesController.cs:879 |
| `GET /api/admin/club-websites/plesk/list-subdomains` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ClubWebsitesController.cs:895 |
| `POST /api/admin/club-websites/plesk/force-delete-subdomain` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace, IsSuperAdmin (Super Admin only) | ClubWebsitesController.cs:916 |
| `GET /api/admin/club-websites/plesk/test-connection` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ClubWebsitesController.cs:942 |
| `POST /api/admin/club-websites/bulk-start-trial` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace, IsSuperAdmin (Super Admin only) | ClubWebsitesController.cs:992 |
| `POST /api/admin/club-websites/recycle-all-pools` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ClubWebsitesController.cs:1108 |
| `POST /api/admin/club-websites/{id}/deactivate` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ClubWebsitesController.cs:1116 |
| `POST /api/admin/club-websites/{id}/send-reminder` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ClubWebsitesController.cs:1140 |
| `GET /api/admin/club-websites/pricing/route-account` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ClubWebsitesController.cs:1297 |
| `PUT /api/admin/club-websites/pricing/route-account` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ClubWebsitesController.cs:1314 |
| `GET /api/admin/club-websites/default-pricing` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ClubWebsitesController.cs:1365 |
| `POST /api/admin/club-websites/default-pricing/send-otp` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsDevelopment, IsSuperAdmin (Super Admin only) | ClubWebsitesController.cs:1390 |
| `POST /api/admin/club-websites/default-pricing` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ClubWebsitesController.cs:1497 |
| `GET /api/admin/club-websites/pricing/years` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ClubWebsitesController.cs:1564 |
| `GET /api/admin/club-websites/pricing` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace, IsSuperAdmin (Super Admin only) | ClubWebsitesController.cs:1579 |
| `PUT /api/admin/club-websites/pricing/{clubId:int}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ClubWebsitesController.cs:1706 |
| `PUT /api/admin/club-websites/pricing/batch` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ClubWebsitesController.cs:1721 |
| `POST /api/admin/club-websites/pricing/send-reminders` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: HasActiveGlobalRouteAccountAsync, IsNullOrWhiteSpace, IsSuperAdmin ( | ClubWebsitesController.cs:1752 |
| `GET /api/clubs/{clubId:int}/website/active-theme` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | ClubWebsiteThemeController.cs:44 |
| `PUT /api/clubs/{clubId:int}/website/active-theme` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync, guard.ClubYearlessAsync | ClubWebsiteThemeController.cs:80 |
| `GET /api/public/club-website/visits` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | ClubWebsiteVisitsController.cs:38 |
| `GET /api/committees/mine` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | CommitteesController.cs:29 |
| `GET /api/committees/tree` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | CommitteesController.cs:33 |
| `GET /api/committees/{kind}/{id:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | CommitteesController.cs:43 |
| `PUT /api/committees/{kind}/{id:int}/parent` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | CommitteesController.cs:55 |
| `GET /api/committees/{kind}/{id:int}/documents` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | CommitteesController.cs:67 |
| `POST /api/committees/{kind}/{id:int}/documents` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | CommitteesController.cs:81 |
| `GET /api/committees/{kind}/{id:int}/documents/{documentId:int}/file` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | CommitteesController.cs:90 |
| `DELETE /api/committees/{kind}/{id:int}/documents/{documentId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | CommitteesController.cs:102 |
| `GET /api/committees/{kind}/{id:int}/messages` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | CommitteesController.cs:114 |
| `POST /api/committees/{kind}/{id:int}/messages` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | CommitteesController.cs:127 |
| `GET /api/mobile/comms/preferences` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | CommsController.cs:180 |
| `PUT /api/mobile/comms/preferences` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | CommsController.cs:188 |
| `GET /api/public/comms/unsubscribe/{token}` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | CommsController.cs:201 |
| `POST /api/public/comms/unsubscribe/{token}` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | CommsController.cs:216 |
| `POST /api/webhooks/brevo` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | CommsController.cs:255 |
| `GET /api/{scope:regex(^clubs$|^districts$)}/{ownerId:int}/contacts` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ContactsController.cs:51 |
| `POST /api/{scope:regex(^clubs$|^districts$)}/{ownerId:int}/contacts` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ContactsController.cs:59 |
| `PUT /api/{scope:regex(^clubs$|^districts$)}/{ownerId:int}/contacts/{id:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ContactsController.cs:66 |
| `DELETE /api/{scope:regex(^clubs$|^districts$)}/{ownerId:int}/contacts/{id:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ContactsController.cs:78 |
| `POST /api/{scope:regex(^clubs$|^districts$)}/{ownerId:int}/contacts/import/preview` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ContactsController.cs:84 |
| `POST /api/{scope:regex(^clubs$|^districts$)}/{ownerId:int}/contacts/import` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ContactsController.cs:91 |
| `POST /api/{scope:regex(^clubs$|^districts$)}/{ownerId:int}/contacts/invite-event` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ContactsController.cs:99 |
| `GET /api/{scope:regex(^clubs$|^districts$)}/{ownerId:int}/contact-groups` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ContactsController.cs:106 |
| `POST /api/{scope:regex(^clubs$|^districts$)}/{ownerId:int}/contact-groups` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ContactsController.cs:113 |
| `PUT /api/{scope:regex(^clubs$|^districts$)}/{ownerId:int}/contact-groups/{id:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ContactsController.cs:120 |
| `DELETE /api/{scope:regex(^clubs$|^districts$)}/{ownerId:int}/contact-groups/{id:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ContactsController.cs:132 |
| `GET /api/{scope:regex(^clubs$|^districts$)}/{ownerId:int}/contacts/export` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ContactToolsController.cs:37 |
| `GET /api/{scope:regex(^clubs$|^districts$)}/{ownerId:int}/contacts/duplicates` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ContactToolsController.cs:50 |
| `POST /api/{scope:regex(^clubs$|^districts$)}/{ownerId:int}/contacts/merge` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ContactToolsController.cs:54 |
| `GET /api/{scope:regex(^clubs$|^districts$)}/{ownerId:int}/contacts/{id:int}/merge-history` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ContactToolsController.cs:64 |
| `GET /api/Countries` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | CountriesController.cs:21 |
| `GET /api/credit-management` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | CreditManagementController.cs:85 |
| `POST /api/credit-management` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | CreditManagementController.cs:97 |
| `PUT /api/credit-management/{id}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | CreditManagementController.cs:123 |
| `DELETE /api/credit-management/{id}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | CreditManagementController.cs:140 |
| `POST /api/credit-management/{id}/deduct` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | CreditManagementController.cs:149 |
| `GET /api/credit-management/{id}/history` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | CreditManagementController.cs:162 |
| `GET /api/credit-management/club/{clubId}/balance` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanViewClubBalanceAsync, IsClubDrillReachableAsync | CreditManagementController.cs:170 |
| `GET /api/credit-management/district/{districtId}/balance` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanViewDistrictBalanceAsync, IsDistrictDrillReachableAsync | CreditManagementController.cs:180 |
| `GET /api/credit-management/notifications` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: CheckExpiringCreditsAsync, IsAdmin, IsSuperAdmin (Super Admin only) | CreditManagementController.cs:190 |
| `GET /api/credit-management/usage-history` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | CreditManagementController.cs:202 |
| `POST /api/daily-stats-report/run` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | DailyStatsReportController.cs:26 |
| `GET /api/daily-stats-report/preview` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | DailyStatsReportController.cs:51 |
| `GET /api/dashboard/resolve-landing` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | DashboardResolverController.cs:78 |
| `GET /api/mobile/dashboard/resolve-landing` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | DashboardResolverController.cs:83 |
| `GET /api/disha-awards/categories` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: EnsureDefaultsAsync | DishaAwardsController.cs:131 |
| `POST /api/disha-awards/categories` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace | DishaAwardsController.cs:145 |
| `PUT /api/disha-awards/categories/{id:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DishaAwardsController.cs:156 |
| `DELETE /api/disha-awards/categories/{id:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DishaAwardsController.cs:165 |
| `GET /api/disha-awards/auto-questions` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | DishaAwardsController.cs:206 |
| `POST /api/disha-awards/auto-questions` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | DishaAwardsController.cs:213 |
| `PUT /api/disha-awards/auto-questions/{id:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DishaAwardsController.cs:226 |
| `DELETE /api/disha-awards/auto-questions/{id:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DishaAwardsController.cs:263 |
| `GET /api/disha-awards/manual-criteria` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | DishaAwardsController.cs:300 |
| `POST /api/disha-awards/manual-criteria` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | DishaAwardsController.cs:307 |
| `PUT /api/disha-awards/manual-criteria/{id:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DishaAwardsController.cs:319 |
| `DELETE /api/disha-awards/manual-criteria/{id:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DishaAwardsController.cs:375 |
| `GET /api/disha-awards/districts` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DishaAwardsController.cs:509 |
| `GET /api/disha-awards/goals` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DishaAwardsController.cs:543 |
| `PUT /api/disha-awards/goals` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | DishaAwardsController.cs:589 |
| `GET /api/disha-awards/goal-state` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DishaAwardsController.cs:623 |
| `GET /api/disha-awards/district/{districtId:int}/goal-state` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.DistrictYearAsync | DishaAwardsController.cs:643 |
| `PUT /api/disha-awards/district/{districtId:int}/goals` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.DistrictYearAsync | DishaAwardsController.cs:668 |
| `PUT /api/disha-awards/rcc-goals` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | DishaAwardsController.cs:709 |
| `POST /api/disha-awards/locks` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | DishaAwardsController.cs:739 |
| `GET /api/disha-awards/district/{districtId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.DistrictYearAsync | DishaAwardsController.cs:760 |
| `POST /api/disha-awards/district/{districtId:int}/answers` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.DistrictYearAsync | DishaAwardsController.cs:787 |
| `GET /api/disha-awards/district/{districtId:int}/monthly` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsMonthly | DishaAwardsController.cs:895 |
| `GET /api/disha-awards/report` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DishaAwardsController.cs:957 |
| `GET /api/disha-awards/overview` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DishaAwardsController.cs:988 |
| `GET /api/disha-awards/district/{districtId:int}/overview` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DishaAwardsController.cs:998 |
| `POST /api/disha-awards/report-full` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | DishaAwardsController.cs:1106 |
| `POST /api/disha-awards/district/{districtId:int}/report-full` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DishaAwardsController.cs:1149 |
| `POST /api/disha-awards/district/{districtId:int}/clubs-report` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DishaAwardsController.cs:1184 |
| `GET /api/disha-awards/district/{districtId:int}/report` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DishaAwardsController.cs:1207 |
| `POST /api/disha-awards/district/{districtId:int}/refresh-auto` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.DistrictYearlessAsync | DishaAwardsController.cs:1230 |
| `POST /api/disha-awards/refresh-auto` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DishaAwardsController.cs:1243 |
| `GET /api/district-access-grants` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace | DistrictAccessGrantsController.cs:113 |
| `GET /api/district-access-grants/districts` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | DistrictAccessGrantsController.cs:132 |
| `GET /api/district-access-grants/members` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | DistrictAccessGrantsController.cs:146 |
| `POST /api/district-access-grants` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace | DistrictAccessGrantsController.cs:170 |
| `POST /api/district-access-grants/{id:int}/revoke` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace | DistrictAccessGrantsController.cs:207 |
| `GET /api/district-access-grants/mine` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | DistrictAccessGrantsController.cs:229 |
| `GET /api/district-admin-dashboard/overview` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | DistrictAdminDashboardController.cs:40 |
| `GET /api/district-admin-dashboard/membership` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | DistrictAdminDashboardController.cs:48 |
| `GET /api/district-admin-dashboard/foundation` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | DistrictAdminDashboardController.cs:56 |
| `GET /api/district-admin-dashboard/communication` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | DistrictAdminDashboardController.cs:64 |
| `GET /api/district-admin-dashboard/egovernance` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | DistrictAdminDashboardController.cs:72 |
| `GET /api/district-admin-dashboard/members` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | DistrictAdminDashboardController.cs:83 |
| `GET /api/district-admin-dashboard/rotary-network` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | DistrictAdminDashboardController.cs:101 |
| `GET /api/district-admin-dashboard/rotary-network/live-terminated` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | DistrictAdminDashboardController.cs:119 |
| `POST /api/district-admin-dashboard/rotary-network/refresh-terminated-cache/start` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | DistrictAdminDashboardController.cs:138 |
| `GET /api/district-admin-dashboard/rotary-network/refresh-terminated-cache/status` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | DistrictAdminDashboardController.cs:151 |
| `GET /api/district-admin-dashboard/egovernance/per-club` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | DistrictAdminDashboardController.cs:163 |
| `GET /api/district-admin-dashboard/membership-goal` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | DistrictAdminDashboardController.cs:181 |
| `POST /api/district-admin-dashboard/membership-goal` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: IsAuthorisedRole, IsElect | DistrictAdminDashboardController.cs:189 |
| `GET /api/district-admin-dashboard/foundation-goal` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | DistrictAdminDashboardController.cs:199 |
| `POST /api/district-admin-dashboard/foundation-goal` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: IsAuthorisedRole, IsElect | DistrictAdminDashboardController.cs:207 |
| `DELETE /api/district-admin-dashboard/membership-goal` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole, IsElect | DistrictAdminDashboardController.cs:217 |
| `DELETE /api/district-admin-dashboard/foundation-goal` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole, IsElect | DistrictAdminDashboardController.cs:230 |
| `GET /api/district-admin-dashboard/project-targets` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | DistrictAdminDashboardController.cs:243 |
| `POST /api/district-admin-dashboard/project-targets` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: IsAuthorisedRole | DistrictAdminDashboardController.cs:252 |
| `GET /api/club-award-status` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | DistrictAdminDashboardController.cs:286 |
| `POST /api/club-award-status` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: IsAuthorisedRole | DistrictAdminDashboardController.cs:294 |
| `GET /api/club-myrotary` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | DistrictAdminDashboardController.cs:303 |
| `POST /api/club-myrotary` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: IsAuthorisedRole | DistrictAdminDashboardController.cs:311 |
| `GET /api/districts/{districtId:int}/awards-config` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsEnabledAsync | DistrictAwardsConfigController.cs:37 |
| `PUT /api/districts/{districtId:int}/awards-config` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | DistrictAwardsConfigController.cs:48 |
| `GET /api/districts/{districtId:int}/awards-clear-status` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | DistrictAwardsConfigController.cs:80 |
| `POST /api/districts/{districtId:int}/awards-clear` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | DistrictAwardsConfigController.cs:114 |
| `POST /api/districts/{districtId:int}/awards-restore` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsNullOrEmpty, IsSuperAdmin (Super Admin only) | DistrictAwardsConfigController.cs:192 |
| `GET /api/districts/{districtId:int}/cmr-email-settings` | DENY | DENY | DENY | DENY | SCOPED | ALLOW | [Authorize] + guards: IsDistrictAdmin | DistrictCmrEmailSettingsController.cs:39 |
| `PUT /api/districts/{districtId:int}/cmr-email-settings` | DENY | DENY | DENY | DENY | SCOPED | ALLOW | [Authorize] + guards: IsDistrictAdmin, guard.DistrictYearAsync | DistrictCmrEmailSettingsController.cs:47 |
| `GET /api/districts/{districtId:int}/committee/documents` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictCommitteeDocumentsController.cs:59 |
| `POST /api/districts/{districtId:int}/committee/documents` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsNullOrEmpty | DistrictCommitteeDocumentsController.cs:76 |
| `DELETE /api/districts/{districtId:int}/committee/documents/{id:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictCommitteeDocumentsController.cs:107 |
| `GET /api/district-directory/{districtNumber}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace | DistrictDirectoryController.cs:42 |
| `GET /api/district-governors` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | DistrictGovernorController.cs:28 |
| `GET /api/district-governors/{id}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | DistrictGovernorController.cs:69 |
| `POST /api/district-governors` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: EnsureDgIsDistrictAdminAsync, IsNullOrWhiteSpace, IsSuperAdmin (Supe | DistrictGovernorController.cs:92 |
| `PUT /api/district-governors/{id}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace, IsSuperAdmin (Super Admin only) | DistrictGovernorController.cs:148 |
| `DELETE /api/district-governors/{id}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | DistrictGovernorController.cs:238 |
| `GET /api/district-governors/filter-districts` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | DistrictGovernorController.cs:251 |
| `GET /api/district-governors/filter-years` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | DistrictGovernorController.cs:267 |
| `POST /api/district-governors/upload-photo` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: EnsureWithinLimit, IsSuperAdmin (Super Admin only) | DistrictGovernorController.cs:285 |
| `GET /api/district-governors/search-members` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace, IsSuperAdmin (Super Admin only) | DistrictGovernorController.cs:307 |
| `GET /api/districts/{districtId}/upcoming-events` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | DistrictModulesController.cs:187 |
| `GET /api/districts/{districtId}/upcoming-events/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | DistrictModulesController.cs:195 |
| `POST /api/districts/{districtId}/upcoming-events` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.DistrictYearlessAsync | DistrictModulesController.cs:204 |
| `PUT /api/districts/{districtId}/upcoming-events/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.DistrictYearlessAsync | DistrictModulesController.cs:215 |
| `DELETE /api/districts/{districtId}/upcoming-events/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.DistrictYearlessAsync | DistrictModulesController.cs:226 |
| `POST /api/districts/{districtId}/upcoming-events/upload` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.DistrictYearlessAsync | DistrictModulesController.cs:236 |
| `GET /api/districts/{districtId}/announcements` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | DistrictModulesController.cs:261 |
| `GET /api/districts/{districtId}/announcements/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | DistrictModulesController.cs:269 |
| `POST /api/districts/{districtId}/announcements` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.DistrictYearlessAsync | DistrictModulesController.cs:278 |
| `PUT /api/districts/{districtId}/announcements/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.DistrictYearlessAsync | DistrictModulesController.cs:289 |
| `DELETE /api/districts/{districtId}/announcements/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.DistrictYearlessAsync | DistrictModulesController.cs:300 |
| `POST /api/districts/{districtId}/announcements/upload` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictModulesController.cs:310 |
| `GET /api/districts/{districtId}/newsletters` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | DistrictModulesController.cs:332 |
| `GET /api/districts/{districtId}/newsletters/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | DistrictModulesController.cs:340 |
| `POST /api/districts/{districtId}/newsletters` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.DistrictYearForDateAsync | DistrictModulesController.cs:349 |
| `PUT /api/districts/{districtId}/newsletters/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.DistrictRecordMoveByDateAsync | DistrictModulesController.cs:364 |
| `DELETE /api/districts/{districtId}/newsletters/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.DistrictRecordYearAsync | DistrictModulesController.cs:380 |
| `POST /api/districts/{districtId}/newsletters/upload` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.DistrictYearlessAsync | DistrictModulesController.cs:391 |
| `GET /api/districts/{districtId}/newsletters/years` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | DistrictModulesController.cs:415 |
| `GET /api/districts/{districtId}/documents` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | DistrictModulesController.cs:427 |
| `GET /api/districts/{districtId}/documents/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | DistrictModulesController.cs:435 |
| `POST /api/districts/{districtId}/documents` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.DistrictYearlessAsync | DistrictModulesController.cs:444 |
| `PUT /api/districts/{districtId}/documents/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.DistrictYearlessAsync | DistrictModulesController.cs:455 |
| `DELETE /api/districts/{districtId}/documents/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.DistrictYearlessAsync | DistrictModulesController.cs:466 |
| `POST /api/districts/{districtId}/documents/upload` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictModulesController.cs:476 |
| `GET /api/districts/{districtId}/greetings` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | DistrictModulesController.cs:493 |
| `PUT /api/districts/{districtId}/greetings` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.DistrictYearlessAsync | DistrictModulesController.cs:502 |
| `GET /api/districts/{districtId}/weblinks` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | DistrictModulesController.cs:516 |
| `GET /api/districts/{districtId}/weblinks/tree` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | DistrictModulesController.cs:524 |
| `POST /api/districts/{districtId}/weblinks` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.DistrictYearlessAsync | DistrictModulesController.cs:532 |
| `PUT /api/districts/{districtId}/weblinks/{weblinkId}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictModulesController.cs:584 |
| `DELETE /api/districts/{districtId}/weblinks/{weblinkId}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.DistrictYearlessAsync | DistrictModulesController.cs:634 |
| `PUT /api/districts/{districtId}/weblinks/{weblinkId}/toggle-active` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.DistrictYearlessAsync | DistrictModulesController.cs:645 |
| `GET /api/districts/{districtId}/sub-groups` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | DistrictModulesController.cs:659 |
| `GET /api/districts/{districtId}/sub-groups/available-years` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | DistrictModulesController.cs:667 |
| `GET /api/districts/{districtId}/sub-groups/{subGroupId}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | DistrictModulesController.cs:675 |
| `POST /api/districts/{districtId}/sub-groups` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.DistrictYearAsync | DistrictModulesController.cs:701 |
| `PUT /api/districts/{districtId}/sub-groups/{subGroupId}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.DistrictRecordYearByTableAsync, guard.DistrictYearAsync | DistrictModulesController.cs:713 |
| `DELETE /api/districts/{districtId}/sub-groups/{subGroupId}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.DistrictRecordYearByTableAsync | DistrictModulesController.cs:730 |
| `GET /api/districts/{districtId}/sub-groups/district-members` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | DistrictModulesController.cs:741 |
| `GET /api/districts/{districtId}/mass-emails` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | DistrictModulesController.cs:760 |
| `GET /api/districts/{districtId}/mass-emails/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | DistrictModulesController.cs:771 |
| `POST /api/districts/{districtId}/mass-emails` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.DistrictYearlessAsync | DistrictModulesController.cs:782 |
| `PUT /api/districts/{districtId}/mass-emails/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictModulesController.cs:799 |
| `DELETE /api/districts/{districtId}/mass-emails/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictModulesController.cs:814 |
| `POST /api/districts/{districtId}/mass-emails/{id}/send` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictModulesController.cs:829 |
| `GET /api/districts/{districtId}/mass-emails/{id}/recipients` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | DistrictModulesController.cs:844 |
| `GET /api/mass-emails/sender-info` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | DistrictModulesController.cs:860 |
| `GET /api/districts/{districtId}/mass-emails/recipient-count` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync, IsNullOrEmpty | DistrictModulesController.cs:866 |
| `POST /api/districts/{districtId}/members/{memberId}/assign-admin` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CheckRoleConflictPublicAsync | DistrictModulesController.cs:968 |
| `POST /api/districts/{districtId}/members/{memberId}/admin-years` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictModulesController.cs:1111 |
| `POST /api/districts/{districtId}/members/{memberId}/remove-admin` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace, guard.DistrictYearlessAsync | DistrictModulesController.cs:1134 |
| `POST /api/districts/{districtId}/members/{memberId}/club-access` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.DistrictYearlessAsync | DistrictModulesController.cs:1248 |
| `POST /api/district-admin/districts/{districtId}/members/{memberId}/assign-admin` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictModulesController.cs:1279 |
| `GET /api/district-admin/districts/{districtId}/all-clubs` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictModulesController.cs:1307 |
| `GET /api/districts/{districtId}/projects` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync, IsNullOrWhiteSpace | DistrictModulesController.cs:1341 |
| `GET /api/districts/{districtId}/projects/{yearId}/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | DistrictModulesController.cs:1413 |
| `POST /api/districts/{districtId}/projects` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsNullOrEmpty, guard.DistrictYearForDateAsync | DistrictModulesController.cs:1505 |
| `PUT /api/districts/{districtId}/projects/{yearId}/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: EnsureRotaryYearAsync, IsNullOrEmpty, IsNullOrWhiteSpace, guard.Dist | DistrictModulesController.cs:1596 |
| `DELETE /api/districts/{districtId}/projects/{yearId}/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.DistrictYearAsync | DistrictModulesController.cs:1691 |
| `POST /api/districts/{districtId}/projects/upload` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: EnsureWithinLimit, guard.DistrictYearlessAsync | DistrictModulesController.cs:1706 |
| `GET /api/districts/{districtId}/district-events` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync, IsNullOrWhiteSpace | DistrictModulesController.cs:1730 |
| `GET /api/districts/{districtId}/district-events/{yearId}/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | DistrictModulesController.cs:1769 |
| `POST /api/districts/{districtId}/district-events` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsNullOrEmpty, guard.DistrictYearForDateAsync | DistrictModulesController.cs:1796 |
| `PUT /api/districts/{districtId}/district-events/{yearId}/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: EnsureRotaryYearAsync, IsNullOrEmpty, IsNullOrWhiteSpace, guard.Dist | DistrictModulesController.cs:1839 |
| `DELETE /api/districts/{districtId}/district-events/{yearId}/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictModulesController.cs:1898 |
| `POST /api/districts/{districtId}/district-events/upload` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: EnsureWithinLimit | DistrictModulesController.cs:1910 |
| `POST /api/districts/{districtId}/projects/{yearId}/{id}/move` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: EnsureRotaryYearAsync, IsNullOrEmpty, IsNullOrWhiteSpace, guard.Dist | DistrictModulesController.cs:1984 |
| `POST /api/districts/{districtId}/district-events/{yearId}/{id}/move` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: EnsureRotaryYearAsync, IsNullOrEmpty, IsNullOrWhiteSpace, guard.Dist | DistrictModulesController.cs:2055 |
| `GET /api/districts/{districtId}/projects/available-years` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | DistrictModulesController.cs:2110 |
| `GET /api/districts/{districtId}/district-events/available-years` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | DistrictModulesController.cs:2133 |
| `GET /api/districts/{districtId}/website-data/banners/available-years` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | DistrictModulesController.cs:2154 |
| `GET /api/districts/{districtId}/website-data/advertisements/available-years` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | DistrictModulesController.cs:2166 |
| `GET /api/districts/{districtId}/website-data/banners` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | DistrictModulesController.cs:2182 |
| `POST /api/districts/{districtId}/website-data/banners` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace, guard.DistrictYearAsync | DistrictModulesController.cs:2214 |
| `PUT /api/districts/{districtId}/website-data/banners/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace, guard.DistrictRecordYearByTableAsync | DistrictModulesController.cs:2241 |
| `DELETE /api/districts/{districtId}/website-data/banners/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictModulesController.cs:2267 |
| `POST /api/districts/{districtId}/website-data/banners/upload-document` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.DistrictYearlessAsync | DistrictModulesController.cs:2280 |
| `POST /api/districts/{districtId}/website-data/banners/upload` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: EnsureWithinLimit | DistrictModulesController.cs:2299 |
| `PUT /api/districts/{districtId}/website-data/banners/reorder-all` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.DistrictReorderYearsAsync | DistrictModulesController.cs:2320 |
| `GET /api/districts/{districtId}/website-data/advertisements` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | DistrictModulesController.cs:2346 |
| `POST /api/districts/{districtId}/website-data/advertisements` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace | DistrictModulesController.cs:2382 |
| `PUT /api/districts/{districtId}/website-data/advertisements/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace, guard.DistrictRecordYearByTableAsync | DistrictModulesController.cs:2406 |
| `DELETE /api/districts/{districtId}/website-data/advertisements/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictModulesController.cs:2434 |
| `POST /api/districts/{districtId}/website-data/advertisements/upload-document` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictModulesController.cs:2447 |
| `POST /api/districts/{districtId}/website-data/advertisements/upload` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictModulesController.cs:2463 |
| `PUT /api/districts/{districtId}/website-data/advertisements/reorder-all` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.DistrictReorderYearsAsync | DistrictModulesController.cs:2480 |
| `GET /api/districts/{districtId}/website-data/social-links` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | DistrictModulesController.cs:2507 |
| `POST /api/districts/{districtId}/website-data/social-links` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.DistrictYearlessAsync | DistrictModulesController.cs:2524 |
| `PUT /api/districts/{districtId}/website-data/social-links/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictModulesController.cs:2562 |
| `DELETE /api/districts/{districtId}/website-data/social-links/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictModulesController.cs:2594 |
| `PUT /api/districts/{districtId}/website-data/social-links/reorder-all` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.DistrictYearlessAsync | DistrictModulesController.cs:2607 |
| `GET /api/districts/{districtId}/website-data/logo` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | DistrictModulesController.cs:2630 |
| `POST /api/districts/{districtId}/website-data/logo/upload` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictModulesController.cs:2647 |
| `GET /api/districts/{districtId}/website-data/menus` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | DistrictModulesController.cs:2680 |
| `POST /api/districts/{districtId}/website-data/menus` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictModulesController.cs:2708 |
| `PUT /api/districts/{districtId}/website-data/menus/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictModulesController.cs:2741 |
| `PUT /api/districts/{districtId}/website-data/menus/{id}/active` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictModulesController.cs:2771 |
| `DELETE /api/districts/{districtId}/website-data/menus/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictModulesController.cs:2792 |
| `POST /api/districts/{districtId}/website-data/menus/reorder` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictModulesController.cs:2818 |
| `GET /api/districts/{districtId}/website-data/menus/{menuId}/submenus` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | DistrictModulesController.cs:2837 |
| `POST /api/districts/{districtId}/website-data/menus/{menuId}/submenus` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictModulesController.cs:2863 |
| `PUT /api/districts/{districtId}/website-data/menus/{menuId}/submenus/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictModulesController.cs:2878 |
| `DELETE /api/districts/{districtId}/website-data/menus/{menuId}/submenus/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictModulesController.cs:2897 |
| `POST /api/districts/{districtId}/website-data/menus/{menuId}/submenus/reorder` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictModulesController.cs:2912 |
| `PUT /api/districts/{districtId}/website-data/menus/reorder-bulk` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictModulesController.cs:2927 |
| `PUT /api/districts/{districtId}/website-data/menus/{menuId}/submenus/reorder-bulk` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictModulesController.cs:2945 |
| `GET /api/districts/{districtId}/website-data/contact-details` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | DistrictModulesController.cs:2971 |
| `POST /api/districts/{districtId}/website-data/contact-details` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.DistrictYearAsync | DistrictModulesController.cs:2986 |
| `PUT /api/districts/{districtId}/website-data/contact-details/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.DistrictRecordYearByTableAsync | DistrictModulesController.cs:3003 |
| `DELETE /api/districts/{districtId}/website-data/contact-details/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictModulesController.cs:3020 |
| `GET /api/districts/{districtId}/website-data/contact-details/available-years` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | DistrictModulesController.cs:3029 |
| `GET /api/districts/{districtId}/website-data/theme` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | DistrictModulesController.cs:3048 |
| `PUT /api/districts/{districtId}/website-data/theme` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync, IsValid | DistrictModulesController.cs:3069 |
| `GET /api/districts/{districtId}/website-data/about` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | DistrictModulesController.cs:3089 |
| `POST /api/districts/{districtId}/website-data/about` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictModulesController.cs:3106 |
| `PUT /api/districts/{districtId}/website-data/about/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictModulesController.cs:3119 |
| `DELETE /api/districts/{districtId}/website-data/about/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictModulesController.cs:3132 |
| `POST /api/districts/{districtId}/website-data/about/upload-image` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictModulesController.cs:3142 |
| `POST /api/districts/{districtId}/website-data/menus/upload` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictModulesController.cs:3161 |
| `GET /api/districts/{districtId}/clubs/{clubId}/member-detail/{memberId}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | DistrictModulesController.cs:3191 |
| `GET /api/districts/{districtId}/clubs/{clubId}/projects-view` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | DistrictModulesController.cs:3231 |
| `GET /api/districts/{districtId}/clubs/{clubId}/projects-view/available-years` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | DistrictModulesController.cs:3277 |
| `GET /api/districts/{districtId}/clubs/{clubId}/info` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | DistrictModulesController.cs:3301 |
| `GET /api/districts/{districtId}/club-monthly-report/years` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | DistrictModulesController.cs:3335 |
| `GET /api/districts/{districtId}/club-monthly-report/months/{yearId}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | DistrictModulesController.cs:3355 |
| `GET /api/districts/{districtId}/club-monthly-report/month-detail/{yearId}/{month}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | DistrictModulesController.cs:3406 |
| `POST /api/districts/{districtId}/club-monthly-report/send-reminder/{yearId}/{month}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsNullOrEmpty, guard.DistrictYearAsync | DistrictModulesController.cs:3514 |
| `GET /api/districts/{districtId}/ag` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | DistrictModulesController.cs:3662 |
| `GET /api/districts/{districtId}/ag/years-with-data` | DENY | DENY | DENY | SCOPED | DENY | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | DistrictModulesController.cs:3695 |
| `GET /api/districts/{districtId}/ag/available-clubs` | DENY | DENY | DENY | SCOPED | DENY | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | DistrictModulesController.cs:3711 |
| `GET /api/districts/{districtId}/ag/search-members` | DENY | DENY | DENY | SCOPED | DENY | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync, IsNullOrWhiteSpace | DistrictModulesController.cs:3734 |
| `POST /api/districts/{districtId}/ag` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CheckRoleConflictPublicAsync, IsNullOrEmpty, IsNullOrWhiteSpace, gua | DistrictModulesController.cs:3797 |
| `DELETE /api/districts/{districtId}/ag/member/{memberId}` | DENY | DENY | DENY | SCOPED | DENY | ALLOW | [Authorize] + guards: IsNullOrEmpty | DistrictModulesController.cs:4004 |
| `GET /api/district-modules/citation/activities` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | DistrictModulesController.cs:4046 |
| `GET /api/district-modules/citation/meeting-types` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | DistrictModulesController.cs:4056 |
| `GET /api/district-modules/citation/area-of-focus` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: IsNullOrEmpty | DistrictModulesController.cs:4069 |
| `GET /api/district-modules/{districtId}/citation/categories` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | DistrictModulesController.cs:4085 |
| `POST /api/district-modules/{districtId}/citation/categories` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.DistrictYearAsync | DistrictModulesController.cs:4110 |
| `PUT /api/district-modules/{districtId}/citation/categories/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.DistrictRecordYearByTableAsync, guard.DistrictYearAsync | DistrictModulesController.cs:4127 |
| `DELETE /api/district-modules/{districtId}/citation/categories/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.DistrictRecordYearByTableAsync | DistrictModulesController.cs:4144 |
| `GET /api/district-modules/{districtId}/citation/description` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | DistrictModulesController.cs:4163 |
| `POST /api/district-modules/{districtId}/citation/description` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictModulesController.cs:4182 |
| `GET /api/district-modules/{districtId}/citation/auto-questions` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | DistrictModulesController.cs:4199 |
| `POST /api/district-modules/{districtId}/citation/auto-questions` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictModulesController.cs:4282 |
| `PUT /api/district-modules/{districtId}/citation/auto-questions/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.DistrictRecordYearByTableAsync, guard.DistrictYearAsync | DistrictModulesController.cs:4304 |
| `DELETE /api/district-modules/{districtId}/citation/auto-questions/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.DistrictRecordYearByTableAsync | DistrictModulesController.cs:4345 |
| `GET /api/district-modules/{districtId}/citation/manual-criteria` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | DistrictModulesController.cs:4362 |
| `POST /api/district-modules/{districtId}/citation/manual-criteria` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictModulesController.cs:4448 |
| `PUT /api/district-modules/{districtId}/citation/manual-criteria/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.DistrictRecordYearByTableAsync, guard.DistrictYearAsync | DistrictModulesController.cs:4477 |
| `DELETE /api/district-modules/{districtId}/citation/manual-criteria/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.DistrictRecordYearByTableAsync | DistrictModulesController.cs:4519 |
| `GET /api/district-modules/{districtId}/citation/club-points` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | DistrictModulesController.cs:4542 |
| `GET /api/district-modules/{districtId}/citation/club-report` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | DistrictModulesController.cs:4596 |
| `GET /api/district-modules/{districtId}/citation/club-report/{clubId}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | DistrictModulesController.cs:4840 |
| `GET /api/district-modules/{districtId}/citation/available-years` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | DistrictModulesController.cs:5070 |
| `GET /api/clubs/{clubId}/citation` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | DistrictModulesController.cs:5095 |
| `POST /api/clubs/{clubId}/citation/save-manual` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsEnabledAsync, guard.ClubYearlessAsync | DistrictModulesController.cs:5264 |
| `POST /api/clubs/{clubId}/citation/refresh-auto` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearlessAsync | DistrictModulesController.cs:5316 |
| `GET /api/districts/{districtId}/committee/search-members` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync, IsNullOrWhiteSpace | DistrictModulesController.cs:5331 |
| `POST /api/districts/{districtId}/committee/upload-photo` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.DistrictYearlessAsync | DistrictModulesController.cs:5434 |
| `GET /api/districts/{districtId}/committee/members` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync, IsNullOrWhiteSpace | DistrictModulesController.cs:5470 |
| `GET /api/districts/{districtId}/committee/members/available-years` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | DistrictModulesController.cs:5594 |
| `POST /api/districts/{districtId}/committee/members` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.DistrictYearAsync | DistrictModulesController.cs:5630 |
| `PUT /api/districts/{districtId}/committee/members/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.DistrictYearAsync | DistrictModulesController.cs:5657 |
| `DELETE /api/districts/{districtId}/committee/members/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictModulesController.cs:5679 |
| `GET /api/districts/{districtId}/committee/members/non-sync-removed` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictModulesController.cs:5694 |
| `POST /api/districts/{districtId}/committee/members/{id}/add-as-non-member` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictModulesController.cs:5717 |
| `GET /api/districts/{districtId}/committee/groups/{groupId}/members/non-sync-removed` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictModulesController.cs:5746 |
| `POST /api/districts/{districtId}/committee/groups/{groupId}/members/{id}/add-as-non-member` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictModulesController.cs:5768 |
| `GET /api/districts/{districtId}/committee/sub-groups/{subGroupId}/members/non-sync-removed` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictModulesController.cs:5800 |
| `POST /api/districts/{districtId}/committee/sub-groups/{subGroupId}/members/{id}/add-as-non-member` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictModulesController.cs:5822 |
| `GET /api/districts/{districtId}/committee/groups` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync, IsNullOrWhiteSpace | DistrictModulesController.cs:5854 |
| `GET /api/districts/{districtId}/committee/groups/{groupId}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | DistrictModulesController.cs:5897 |
| `GET /api/districts/{districtId}/committee/groups/available-years` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | DistrictModulesController.cs:5916 |
| `POST /api/districts/{districtId}/committee/groups` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.DistrictYearAsync | DistrictModulesController.cs:5932 |
| `PUT /api/districts/{districtId}/committee/groups/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.DistrictYearAsync | DistrictModulesController.cs:5956 |
| `DELETE /api/districts/{districtId}/committee/groups/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictModulesController.cs:5985 |
| `GET /api/districts/{districtId}/committee/groups/{groupId}/members` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync, IsNullOrWhiteSpace | DistrictModulesController.cs:6010 |
| `POST /api/districts/{districtId}/committee/groups/{groupId}/members` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictModulesController.cs:6119 |
| `PUT /api/districts/{districtId}/committee/groups/{groupId}/members/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictModulesController.cs:6148 |
| `DELETE /api/districts/{districtId}/committee/groups/{groupId}/members/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictModulesController.cs:6171 |
| `GET /api/districts/{districtId}/committee/groups/{groupId}/sub-groups` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | DistrictModulesController.cs:6188 |
| `POST /api/districts/{districtId}/committee/groups/{groupId}/sub-groups` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictModulesController.cs:6206 |
| `PUT /api/districts/{districtId}/committee/groups/{groupId}/sub-groups/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictModulesController.cs:6225 |
| `DELETE /api/districts/{districtId}/committee/groups/{groupId}/sub-groups/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictModulesController.cs:6237 |
| `GET /api/districts/{districtId}/committee/sub-groups/{subGroupId}/members` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | DistrictModulesController.cs:6249 |
| `POST /api/districts/{districtId}/committee/sub-groups/{subGroupId}/members` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictModulesController.cs:6289 |
| `PUT /api/districts/{districtId}/committee/sub-groups/{subGroupId}/members/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictModulesController.cs:6314 |
| `DELETE /api/districts/{districtId}/committee/sub-groups/{subGroupId}/members/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictModulesController.cs:6331 |
| `PUT /api/districts/{districtId}/committee/members/reorder` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictModulesController.cs:6345 |
| `PUT /api/districts/{districtId}/committee/groups/reorder` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictModulesController.cs:6359 |
| `PUT /api/districts/{districtId}/committee/groups/{groupId}/members/reorder` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictModulesController.cs:6374 |
| `PUT /api/districts/{districtId}/committee/groups/{groupId}/sub-groups/reorder` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictModulesController.cs:6386 |
| `PUT /api/districts/{districtId}/committee/sub-groups/{subGroupId}/members/reorder` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictModulesController.cs:6398 |
| `GET /api/district-performance-report/settings` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | DistrictPerformanceReportController.cs:28 |
| `GET /api/district-performance-report/districts` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | DistrictPerformanceReportController.cs:35 |
| `GET /api/district-performance-report/view` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | DistrictPerformanceReportController.cs:43 |
| `GET /api/district-performance-report/excel` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | DistrictPerformanceReportController.cs:62 |
| `POST /api/district-performance-report/send-test` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | DistrictPerformanceReportController.cs:77 |
| `GET /api/districts/{districtId}/district-report` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | DistrictReportController.cs:89 |
| `GET /api/districts/{districtId}/district-report/ocv-gov` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | DistrictReportController.cs:883 |
| `GET /api/districts/{districtId}/district-report/club-officers-ri` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync, IsNullOrWhiteSpace | DistrictReportController.cs:971 |
| `GET /api/districts/{districtId}/district-report/terminated-members` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | DistrictReportController.cs:1078 |
| `GET /api/districts/{districtId}/district-report/available-years` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | DistrictReportController.cs:1094 |
| `GET /api/districts/{districtId}/district-report/avenue-word` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync, IsNullOrWhiteSpace | DistrictReportController.cs:1145 |
| `GET /api/districts/{districtId}/district-report/avenue-of-service-all-clubs` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | DistrictReportController.cs:1184 |
| `GET /api/districts/{districtId}/district-report/avenue-of-service-club-count` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | DistrictReportController.cs:1280 |
| `GET /api/Districts` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | DistrictsController.cs:44 |
| `GET /api/Districts/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DistrictsController.cs:61 |
| `GET /api/Districts/{id}/clubs` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync, IsSuperAdmin, guard.IsSuperAdmin (Sup | DistrictsController.cs:70 |
| `GET /api/Districts/{id}/members` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | DistrictsController.cs:86 |
| `POST /api/Districts` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | DistrictsController.cs:104 |
| `PUT /api/Districts/{id}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | DistrictsController.cs:124 |
| `PUT /api/Districts/{id}/default-currency` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | DistrictsController.cs:150 |
| `POST /api/Districts/default-currency/from-country` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | DistrictsController.cs:166 |
| `GET /api/Districts/currency-rates` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | DistrictsController.cs:178 |
| `DELETE /api/Districts/{id}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | DistrictsController.cs:182 |
| `POST /api/Districts/upload` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | DistrictsController.cs:197 |
| `GET /api/public/district/{districtId:int}/menus` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | DistrictWebsitePublicDataController.cs:67 |
| `GET /api/public/district/{districtId:int}/citation/performance` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | DistrictWebsitePublicDataController.cs:145 |
| `GET /api/public/district/{districtId:int}/citation/years` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | DistrictWebsitePublicDataController.cs:219 |
| `GET /api/public/district/by-host` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | DistrictWebsitePublicDataController.cs:245 |
| `GET /api/public/district/{districtId:int}/site` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | DistrictWebsitePublicDataController.cs:273 |
| `GET /api/public/district/{districtId:int}/{kind:regex(^(banners|advertisements)$)}` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | DistrictWebsitePublicDataController.cs:309 |
| `GET /api/public/district/{districtId:int}/about` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | DistrictWebsitePublicDataController.cs:332 |
| `GET /api/public/district/{districtId:int}/dignitaries` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | DistrictWebsitePublicDataController.cs:346 |
| `GET /api/public/district/{districtId:int}/events` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | DistrictWebsitePublicDataController.cs:386 |
| `GET /api/public/district/{districtId:int}/newsletters` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | DistrictWebsitePublicDataController.cs:418 |
| `GET /api/public/district/{districtId:int}/committee` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | DistrictWebsitePublicDataController.cs:448 |
| `GET /api/public/district/{districtId:int}/clubs` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | DistrictWebsitePublicDataController.cs:489 |
| `GET /api/public/district/{districtId:int}/clubs/{clubId:int}/board` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | DistrictWebsitePublicDataController.cs:513 |
| `GET /api/districts/{districtId}/website-status` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace | DistrictWebsitesController.cs:43 |
| `GET /api/admin/district-websites` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsNullOrEmpty, IsSuperAdmin (Super Admin only) | DistrictWebsitesController.cs:80 |
| `GET /api/admin/district-websites/{id}/logs` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | DistrictWebsitesController.cs:114 |
| `GET /api/admin/district-websites/available-districts` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | DistrictWebsitesController.cs:133 |
| `POST /api/admin/district-websites` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace, IsSuperAdmin (Super Admin only) | DistrictWebsitesController.cs:160 |
| `PUT /api/admin/district-websites/{id}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace, IsSuperAdmin (Super Admin only) | DistrictWebsitesController.cs:314 |
| `DELETE /api/admin/district-websites/{id}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | DistrictWebsitesController.cs:369 |
| `POST /api/admin/district-websites/{id}/activate` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | DistrictWebsitesController.cs:435 |
| `POST /api/admin/district-websites/{id}/retry-activation` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | DistrictWebsitesController.cs:442 |
| `POST /api/admin/district-websites/{id}/retry-ssl` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace, IsSuperAdmin (Super Admin only) | DistrictWebsitesController.cs:449 |
| `POST /api/admin/district-websites/plesk/force-delete-subdomain` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace, IsSuperAdmin (Super Admin only) | DistrictWebsitesController.cs:494 |
| `GET /api/admin/district-websites/plesk/test-connection` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | DistrictWebsitesController.cs:516 |
| `GET /api/admin/district-websites/plesk/list-subdomains` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | DistrictWebsitesController.cs:525 |
| `POST /api/admin/district-websites/{id}/deactivate` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | DistrictWebsitesController.cs:644 |
| `GET /api/clubs/{clubId}/documents` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | DocumentsController.cs:26 |
| `GET /api/clubs/{clubId}/documents/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | DocumentsController.cs:34 |
| `POST /api/clubs/{clubId}/documents` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearlessAsync | DocumentsController.cs:43 |
| `PUT /api/clubs/{clubId}/documents/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearlessAsync | DocumentsController.cs:54 |
| `DELETE /api/clubs/{clubId}/documents/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearlessAsync | DocumentsController.cs:65 |
| `POST /api/clubs/{clubId}/documents/upload` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearlessAsync | DocumentsController.cs:75 |
| `GET /api/mobile/donations` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | DonationsController.cs:171 |
| `GET /api/public/donations/{id:int}` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | DonationsController.cs:179 |
| `GET /api/public/club/{clubId:int}/donation-campaigns` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | DonationsController.cs:189 |
| `POST /api/public/donations/{id:int}/donate` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | DonationsController.cs:195 |
| `GET /api/public/donations/{id:int}/order/{orderId}` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | DonationsController.cs:207 |
| `GET /api/public/donations/{id:int}/order/{orderId}/receipt` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | DonationsController.cs:216 |
| `GET /api/email-log` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace, IsSuperAdmin (Super Admin only) | EmailLogController.cs:27 |
| `GET /api/email-log/export` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace, IsSuperAdmin (Super Admin only) | EmailLogController.cs:87 |
| `GET /api/email-log/{id:long}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | EmailLogController.cs:156 |
| `GET /api/email-log/summary` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | EmailLogController.cs:176 |
| `GET /api/email-log/club/{clubId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanAccessClubAsync | EmailLogController.cs:321 |
| `GET /api/email-log/club/{clubId:int}/summary` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanAccessClubAsync | EmailLogController.cs:332 |
| `GET /api/email-log/club/{clubId:int}/export` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanAccessClubAsync | EmailLogController.cs:340 |
| `GET /api/email-log/district/{districtId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanAccessDistrictAsync | EmailLogController.cs:349 |
| `GET /api/email-log/district/{districtId:int}/summary` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanAccessDistrictAsync | EmailLogController.cs:360 |
| `GET /api/email-log/district/{districtId:int}/export` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanAccessDistrictAsync | EmailLogController.cs:368 |
| `GET /api/clubs/{clubId:int}/engagement/highlights` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | EngagementController.cs:118 |
| `GET /api/districts/{districtId:int}/engagement/highlights` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | EngagementController.cs:121 |
| `GET /api/clubs/{clubId:int}/engagement/cards` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | EngagementController.cs:136 |
| `GET /api/districts/{districtId:int}/engagement/cards` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | EngagementController.cs:139 |
| `GET /api/engagement/spotlight-cards/{id:int}/image` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | EngagementController.cs:161 |
| `POST /api/engagement/spotlight-cards/{id:int}/approve` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | EngagementController.cs:195 |
| `POST /api/engagement/spotlight-cards/{id:int}/reject` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | EngagementController.cs:198 |
| `GET /api/districts/{districtId:int}/engagement/settings` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | EngagementController.cs:217 |
| `PUT /api/districts/{districtId:int}/engagement/settings` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace | EngagementController.cs:234 |
| `POST /api/engagement/run` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | EngagementController.cs:260 |
| `GET /api/districts/{districtId:int}/escalation/settings` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | EscalationController.cs:48 |
| `PUT /api/districts/{districtId:int}/escalation/settings` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace | EscalationController.cs:57 |
| `GET /api/districts/{districtId:int}/escalation/alerts` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace | EscalationController.cs:95 |
| `POST /api/escalation/run` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | EscalationController.cs:122 |
| `POST /api/celebration/run` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | EscalationController.cs:129 |
| `GET /api/event-masters/tshirt-sizes` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | EventMastersController.cs:31 |
| `POST /api/event-masters/tshirt-sizes` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | EventMastersController.cs:38 |
| `PUT /api/event-masters/tshirt-sizes/{id}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | EventMastersController.cs:46 |
| `DELETE /api/event-masters/tshirt-sizes/{id}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | EventMastersController.cs:54 |
| `GET /api/event-masters/food-preferences` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | EventMastersController.cs:64 |
| `POST /api/event-masters/food-preferences` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | EventMastersController.cs:72 |
| `PUT /api/event-masters/food-preferences/{id}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | EventMastersController.cs:80 |
| `DELETE /api/event-masters/food-preferences/{id}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | EventMastersController.cs:88 |
| `GET /api/event-payment-links` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsSuperAdminOrAdmin | EventPaymentLinksController.cs:95 |
| `GET /api/event-payment-links/{linkId}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanReadLinkAsync, IsSuperAdminOrAdmin | EventPaymentLinksController.cs:108 |
| `POST /api/event-payment-links` | DENY | DENY | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: IsSuperAdminOrAdmin | EventPaymentLinksController.cs:122 |
| `POST /api/event-payment-links/create-full` | DENY | DENY | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: IsSuperAdminOrAdmin | EventPaymentLinksController.cs:143 |
| `PUT /api/event-payment-links/{linkId}/update-full` | DENY | DENY | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanReadLinkAsync, IsSuperAdminOrAdmin, guard.EventPaymentLinkAsync | EventPaymentLinksController.cs:164 |
| `PUT /api/event-payment-links/{linkId}` | DENY | DENY | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanReadLinkAsync, IsSuperAdminOrAdmin, guard.EventPaymentLinkAsync | EventPaymentLinksController.cs:185 |
| `DELETE /api/event-payment-links/{linkId}` | DENY | DENY | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanReadLinkAsync, IsSuperAdminOrAdmin, guard.EventPaymentLinkAsync | EventPaymentLinksController.cs:206 |
| `PATCH /api/event-payment-links/{linkId}/toggle-active` | DENY | DENY | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanReadLinkAsync, IsSuperAdminOrAdmin, guard.EventPaymentLinkAsync | EventPaymentLinksController.cs:225 |
| `GET /api/event-payment-links/subgroup-years` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsSuperAdminOrAdmin | EventPaymentLinksController.cs:245 |
| `GET /api/event-payment-links/{linkId}/registrations` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanReadLinkAsync, IsSuperAdminOrAdmin | EventPaymentLinksController.cs:255 |
| `POST /api/event-payment-links/{linkId}/registrations` | DENY | DENY | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanReadLinkAsync, IsSuperAdminOrAdmin, guard.EventPaymentLinkAsync | EventPaymentLinksController.cs:263 |
| `PUT /api/event-payment-links/{linkId}/registrations/{regId}` | DENY | DENY | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanReadLinkAsync, IsSuperAdminOrAdmin, guard.EventPaymentLinkAsync | EventPaymentLinksController.cs:276 |
| `DELETE /api/event-payment-links/{linkId}/registrations/{regId}` | DENY | DENY | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanReadLinkAsync, IsSuperAdminOrAdmin, guard.EventPaymentLinkAsync | EventPaymentLinksController.cs:289 |
| `GET /api/event-payment-links/{linkId}/vendor-splits` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanReadLinkAsync, IsSuperAdminOrAdmin | EventPaymentLinksController.cs:303 |
| `POST /api/event-payment-links/{linkId}/vendor-splits` | DENY | DENY | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanReadLinkAsync, IsSuperAdminOrAdmin, guard.EventPaymentLinkAsync | EventPaymentLinksController.cs:311 |
| `GET /api/event-payment-links/{linkId}/designations` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanReadLinkAsync, IsSuperAdminOrAdmin | EventPaymentLinksController.cs:325 |
| `POST /api/event-payment-links/{linkId}/designations` | DENY | DENY | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanReadLinkAsync, IsSuperAdminOrAdmin, guard.EventPaymentLinkAsync | EventPaymentLinksController.cs:333 |
| `DELETE /api/event-payment-links/{linkId}/designations/{desigId}` | DENY | DENY | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanReadLinkAsync, IsSuperAdminOrAdmin, guard.EventPaymentLinkAsync | EventPaymentLinksController.cs:346 |
| `GET /api/event-payment-links/{linkId}/report` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanReadLinkAsync, IsSuperAdminOrAdmin | EventPaymentLinksController.cs:361 |
| `GET /api/event-payment-links/{linkId}/members` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanReadLinkAsync, IsSuperAdminOrAdmin | EventPaymentLinksController.cs:370 |
| `POST /api/event-payment-links/{linkId}/members/offline-payment` | DENY | DENY | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanReadLinkAsync, IsSuperAdminOrAdmin, guard.EventPaymentLinkAsync | EventPaymentLinksController.cs:379 |
| `GET /api/event-payment-links/member-payment/{memberPaymentId}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanReadLinkAsync, IsSuperAdminOrAdmin | EventPaymentLinksController.cs:412 |
| `PUT /api/event-payment-links/members/{memberPaymentId}/update-offline` | DENY | DENY | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanManageMemberPaymentAsync, IsSuperAdminOrAdmin, guard.EventPayment | EventPaymentLinksController.cs:424 |
| `POST /api/event-payment-links/members/{memberPaymentId}/send-receipt` | DENY | DENY | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanManageMemberPaymentAsync, IsSuperAdminOrAdmin, guard.EventPayment | EventPaymentLinksController.cs:452 |
| `POST /api/event-payment-links/members/{memberPaymentId}/send-reminder-email` | DENY | DENY | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanManageMemberPaymentAsync, IsSuperAdminOrAdmin, guard.EventPayment | EventPaymentLinksController.cs:471 |
| `POST /api/event-payment-links/{linkId}/members/bulk-reminder-email` | DENY | DENY | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanReadLinkAsync, IsSuperAdminOrAdmin, guard.EventPaymentLinkAsync | EventPaymentLinksController.cs:490 |
| `DELETE /api/event-payment-links/{linkId}/delete-google-sheet` | DENY | DENY | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanReadLinkAsync, IsSuperAdminOrAdmin, guard.EventPaymentLinkAsync | EventPaymentLinksController.cs:509 |
| `POST /api/event-payment-links/{linkId}/create-google-sheet` | DENY | DENY | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanReadLinkAsync, IsSuperAdminOrAdmin, guard.EventPaymentLinkAsync | EventPaymentLinksController.cs:532 |
| `POST /api/event-payment-links/{linkId}/settlement-refresh` | DENY | DENY | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanReadLinkAsync, IsSuperAdminOrAdmin, guard.EventPaymentLinkAsync | EventPaymentLinksController.cs:555 |
| `GET /api/event-payment-links/{linkId}/settlement-report` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanReadLinkAsync, IsSuperAdminOrAdmin | EventPaymentLinksController.cs:574 |
| `GET /api/event-payment-links/{linkId}/members/export` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanReadLinkAsync, IsSuperAdminOrAdmin | EventPaymentLinksController.cs:589 |
| `POST /api/events/public/events/{slug}/form/evaluate` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | EventsBridgeController.cs:50 |
| `POST /api/events/public/badges/lookup` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | EventsBridgeController.cs:50 |
| `POST /api/events/public/badge-page` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | EventsBridgeController.cs:50 |
| `POST /api/events/public/badge-page/{file}` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | EventsBridgeController.cs:50 |
| `GET /api/health/events` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | EventsBridgeController.cs:69 |
| `GET /api/events-links` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | EventsLinksController.cs:23 |
| `GET /api/events-links/{scopeType}/{scopeId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: EnsureLinkedAsync | EventsLinksController.cs:31 |
| `PUT /api/events-links/{scopeType}/{scopeId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: EnsureLinkedAsync | EventsLinksController.cs:54 |
| `POST /api/events-links/{scopeType}/{scopeId:int}/sync` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: EnsureLinkedAsync | EventsLinksController.cs:65 |
| `POST /api/events-links/platform-admins/sync` | DENY | DENY | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: IsSuperAdminAsync | EventsLinksController.cs:76 |
| `POST /api/events-webhooks` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | EventsWebhooksController.cs:23 |
| `POST /api/auth/exec-code/request` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | ExecutiveSignInController.cs:30 |
| `POST /api/auth/exec-code/verify` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | ExecutiveSignInController.cs:43 |
| `GET /api/features` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | FeaturesController.cs:34 |
| `PUT /api/features/{key}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | FeaturesController.cs:42 |
| `GET /api/mobile/find-rotarian` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: IsNullOrEmpty | FindRotarianController.cs:27 |
| `GET /api/mobile/find-rotarian/{memberId}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | FindRotarianController.cs:185 |
| `GET /api/members/{memberId:int}/foundation-designations` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanManageAsync | FoundationDesignationsController.cs:95 |
| `POST /api/members/{memberId:int}/foundation-designations` | DENY | DENY | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanManageAsync, IsNullOrWhiteSpace, IsOnAsync | FoundationDesignationsController.cs:111 |
| `DELETE /api/members/{memberId:int}/foundation-designations/{id:int}` | DENY | DENY | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanManageAsync | FoundationDesignationsController.cs:153 |
| `GET /api/clubs/{clubId:int}/foundation-designations` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | FoundationDesignationsController.cs:166 |
| `GET /api/districts/{districtId:int}/foundation-designations` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | FoundationDesignationsController.cs:170 |
| `GET /api/funding` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | FundingController.cs:22 |
| `GET /api/funding/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | FundingController.cs:29 |
| `POST /api/funding` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | FundingController.cs:37 |
| `PUT /api/funding/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | FundingController.cs:44 |
| `DELETE /api/funding/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | FundingController.cs:51 |
| `GET /api/admin/global-member-search` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace, IsSuperAdmin (Super Admin only) | GlobalMemberSearchController.cs:33 |
| `GET /api/admin/global-member-search/{memberId:int}/card` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | GlobalMemberSearchController.cs:290 |
| `POST /api/admin/global-member-search/{id:int}/soft-delete` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | GlobalMemberSearchController.cs:340 |
| `PUT /api/admin/global-member-search/{id:int}/contact` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace, IsSuperAdmin (Super Admin only) | GlobalMemberSearchController.cs:397 |
| `GET /api/admin/global-search` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace, IsSuperAdminAsync | GlobalSearchController.cs:39 |
| `GET /api/admin/global-search/no-zone-districts` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: IsSuperAdminAsync | GlobalSearchController.cs:181 |
| `GET /api/goal-flow/risao-sources` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | GoalFlowController.cs:134 |
| `GET /api/goal-flow/district-set-goals/district/{districtId:int}/rcc-points` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.DistrictYearAsync | GoalFlowController.cs:382 |
| `PUT /api/goal-flow/district-set-goals/district/{districtId:int}/rcc-points` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: EnsureRccPointsAsync, guard.DistrictYearAsync | GoalFlowController.cs:401 |
| `PUT /api/goal-flow/district-set-goals/district/{districtId:int}/question-order` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.DistrictYearAsync | GoalFlowController.cs:425 |
| `PUT /api/goal-flow/district-set-goals/district/{districtId:int}/category-order` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.DistrictYearAsync | GoalFlowController.cs:446 |
| `GET /api/goal-flow/district-set-goals/district/{districtId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync, IsNullOrWhiteSpace, guard.DistrictYea | GoalFlowController.cs:654 |
| `GET /api/goal-flow/district-set-goals/district/{districtId:int}/clubs` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | GoalFlowController.cs:697 |
| `PUT /api/goal-flow/district-set-goals/district/{districtId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsNullOrEmpty, guard.DistrictYearAsync | GoalFlowController.cs:787 |
| `GET /api/goal-flow/district-set-goals/district/{districtId:int}/locks` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.DistrictYearAsync | GoalFlowController.cs:839 |
| `POST /api/goal-flow/district-set-goals/district/{districtId:int}/locks` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.DistrictYearAsync | GoalFlowController.cs:854 |
| `PUT /api/goal-flow/district-set-goals/club/{clubId:int}/goals` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.DistrictYearAsync | GoalFlowController.cs:877 |
| `POST /api/goal-flow/district-set-goals/district/{districtId:int}/sync-risao` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.DistrictYearAsync | GoalFlowController.cs:903 |
| `GET /api/goal-flow/district-set-goals/club/{clubId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync, IsEnabledAsync, guard.ClubYearlessAsync,  | GoalFlowController.cs:914 |
| `GET /api/goal-flow/district-set-goals/club/{clubId:int}/monthly` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | GoalFlowController.cs:948 |
| `GET /api/goal-flow/district-set-goals/district/{districtId:int}/monthly` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | GoalFlowController.cs:974 |
| `GET /api/goal-flow/district-set-goals/district/{districtId:int}/report` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | GoalFlowController.cs:1089 |
| `GET /api/goal-flow/district-set-goals/club/{clubId:int}/report` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync, IsLetterOrDigit | GoalFlowController.cs:1127 |
| `POST /api/goal-flow/district-set-goals/club/{clubId:int}/answers` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsEnabledAsync, guard.ClubYearlessAsync | GoalFlowController.cs:1162 |
| `GET /api/goal-flow/disha/districts` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | GoalFlowController.cs:1282 |
| `GET /api/goal-flow/disha/ranking` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | GoalFlowController.cs:1290 |
| `GET /api/goal-flow/disha/{districtId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanSetDishaAsync, IsDistrictDrillReachableAsync, guard.DistrictYearA | GoalFlowController.cs:1364 |
| `GET /api/goal-flow/disha/board` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | GoalFlowController.cs:1445 |
| `POST /api/goal-flow/disha/groups` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | GoalFlowController.cs:1486 |
| `PUT /api/goal-flow/disha/groups/{groupKey}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | GoalFlowController.cs:1503 |
| `PUT /api/goal-flow/disha/groups/{groupKey}/goals` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | GoalFlowController.cs:1526 |
| `DELETE /api/goal-flow/disha/groups/{groupKey}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | GoalFlowController.cs:1557 |
| `POST /api/goal-flow/disha/{districtId:int}/answers` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.DistrictYearAsync | GoalFlowController.cs:1571 |
| `POST /api/goal-flow/disha/{districtId:int}/refresh-auto` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanSetDishaAsync, IsNullOrEmpty, guard.DistrictYearAsync | GoalFlowController.cs:1595 |
| `GET /api/goal-setting-rotary/sync/as-on` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | GoalRotarySyncController.cs:184 |
| `GET /api/goal-setting-rotary/sync/status` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsConfigured, IsSuperAdminAsync | GoalRotarySyncController.cs:203 |
| `POST /api/goal-setting-rotary/sync/start` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: IsConfigured, IsMatch, IsNullOrWhiteSpace | GoalRotarySyncController.cs:290 |
| `POST /api/goal-setting-rotary/sync/cancel` | DENY | DENY | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: IsSuperAdminAsync | GoalRotarySyncController.cs:357 |
| `POST /api/goal-setting-rotary/sync/nightly` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | GoalRotarySyncController.cs:381 |
| `POST /api/goal-setting-rotary/sync/remove-login` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | GoalRotarySyncController.cs:393 |
| `GET /api/goal-setting/categories` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | GoalSettingController.cs:40 |
| `POST /api/goal-setting/targets/split/districts/{categoryId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | GoalSettingController.cs:48 |
| `POST /api/goal-setting/targets/split/clubs/{categoryId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | GoalSettingController.cs:57 |
| `GET /api/goal-setting/clubs/{categoryId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | GoalSettingController.cs:67 |
| `POST /api/goal-setting/clubs/{categoryId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | GoalSettingController.cs:80 |
| `GET /api/goal-setting/monthly/clubs/{categoryId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | GoalSettingController.cs:94 |
| `POST /api/goal-setting/monthly/clubs/{categoryId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | GoalSettingController.cs:107 |
| `GET /api/goal-setting/goals-excel/districts` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | GoalSettingController.cs:120 |
| `GET /api/goal-setting/goals-excel/clubs` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | GoalSettingController.cs:129 |
| `GET /api/goal-setting/goals-excel/clubs-all` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | GoalSettingController.cs:140 |
| `GET /api/goal-setting/monthly/districts/{categoryId:int}/excel` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | GoalSettingController.cs:149 |
| `GET /api/goal-setting/monthly/clubs/{categoryId:int}/excel` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | GoalSettingController.cs:159 |
| `GET /api/goal-setting/monthly/districts/{categoryId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | GoalSettingController.cs:169 |
| `GET /api/goal-setting/monthly/districts/{categoryId:int}/oversight` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | GoalSettingController.cs:183 |
| `POST /api/goal-setting/monthly/districts/{categoryId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | GoalSettingController.cs:195 |
| `GET /api/goal-setting/districts/{categoryId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | GoalSettingController.cs:206 |
| `POST /api/goal-setting/districts/{categoryId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | GoalSettingController.cs:219 |
| `POST /api/goal-setting/clubs/{categoryId:int}/lock` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | GoalSettingController.cs:233 |
| `POST /api/goal-setting/clubs/{categoryId:int}/unlock` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | GoalSettingController.cs:242 |
| `POST /api/goal-setting/districts/{categoryId:int}/lock` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | GoalSettingController.cs:251 |
| `POST /api/goal-setting/districts/{categoryId:int}/unlock` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | GoalSettingController.cs:260 |
| `GET /api/goal-setting/direct/contacts` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | GoalSettingController.cs:271 |
| `GET /api/goal-setting/direct/has-unread` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: HasUnreadDirectAsync | GoalSettingController.cs:277 |
| `GET /api/goal-setting/direct/{otherMemberId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | GoalSettingController.cs:282 |
| `POST /api/goal-setting/direct/{otherMemberId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | GoalSettingController.cs:290 |
| `GET /api/goal-setting/groups` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | GoalSettingController.cs:303 |
| `GET /api/goal-setting/groups/has-unread` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: HasUnreadGoalGroupsAsync | GoalSettingController.cs:308 |
| `GET /api/goal-setting/groups/conversation` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | GoalSettingController.cs:313 |
| `POST /api/goal-setting/groups/conversation` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | GoalSettingController.cs:322 |
| `GET /api/goal-setting/districts/{categoryId:int}/clubs` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | GoalSettingController.cs:333 |
| `GET /api/goal-setting/districts/{categoryId:int}/clubs-matrix` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | GoalSettingController.cs:346 |
| `GET /api/goal-setting/districts/{categoryId:int}/clubs-monthly-matrix` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | GoalSettingController.cs:359 |
| `GET /api/goal-setting/goals-excel/clubs-all/oversight` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | GoalSettingController.cs:374 |
| `GET /api/goal-setting/districts/{categoryId:int}/clubs-matrix/oversight` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | GoalSettingController.cs:387 |
| `GET /api/goal-setting/districts/{categoryId:int}/clubs-monthly-matrix/oversight` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | GoalSettingController.cs:398 |
| `GET /api/goal-setting/overview` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsSuperAdminRole | GoalSettingController.cs:410 |
| `GET /api/goal-setting/district-summary-matrix` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | GoalSettingController.cs:420 |
| `GET /api/goal-setting/scoped/districts/{categoryId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | GoalSettingController.cs:429 |
| `GET /api/goal-setting/district-report` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | GoalSettingController.cs:439 |
| `GET /api/goal-setting/district-report/{districtId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | GoalSettingController.cs:453 |
| `GET /api/goal-setting/comments/{categoryId:int}/{districtId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | GoalSettingController.cs:467 |
| `POST /api/goal-setting/comments/{categoryId:int}/{districtId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | GoalSettingController.cs:475 |
| `GET /api/goal-setting/messages/has-unread` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: HasUnreadZoneMessagesAsync | GoalSettingController.cs:485 |
| `GET /api/goal-setting/district-messages/{categoryId:int}/{districtId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | GoalSettingController.cs:492 |
| `POST /api/goal-setting/district-messages/{categoryId:int}/{districtId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | GoalSettingController.cs:500 |
| `GET /api/goal-setting/district-messages/inbox` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | GoalSettingController.cs:509 |
| `GET /api/goal-setting/messages/report` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | GoalSettingController.cs:516 |
| `POST /api/goal-setting/foundation-import` | DENY | DENY | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: IsSuperAdminRole | GoalSettingController.cs:549 |
| `POST /api/goal-setting/foundation-import/club` | DENY | DENY | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: IsSuperAdminRole | GoalSettingController.cs:566 |
| `POST /api/goal-setting/membership-import` | DENY | DENY | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: IsSuperAdminRole | GoalSettingController.cs:593 |
| `GET /api/goal-setting/foundation-import/sample` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: IsSuperAdminRole | GoalSettingController.cs:612 |
| `POST /api/goal-setting/foundation-import/club/convert` | DENY | DENY | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: IsSuperAdminRole | GoalSettingController.cs:626 |
| `GET /api/goal-setting/foundation-import/club/sample` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: IsSuperAdminRole | GoalSettingController.cs:648 |
| `GET /api/goal-setting-rotary/rag-bands` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanReadDistrictAsync | GoalSettingRotaryController.cs:42 |
| `GET /api/goal-setting-rotary/rotary-org-values` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanReadDistrictAsync | GoalSettingRotaryController.cs:82 |
| `POST /api/goal-setting-rotary/clubs-lock` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | GoalSettingRotaryController.cs:128 |
| `GET /api/goal-setting-rotary/report/districts` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | GoalSettingRotaryController.cs:161 |
| `GET /api/goal-setting-rotary/report/clubs-all` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | GoalSettingRotaryController.cs:177 |
| `GET /api/goal-setting-rotary/report/clubs/{clubId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | GoalSettingRotaryController.cs:189 |
| `GET /api/goal-setting-rotary/rag-clubs` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsSuperAdminAsync | GoalSettingRotaryController.cs:219 |
| `GET /api/goal-setting-rotary/source-dates` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsSuperAdminAsync | GoalSettingRotaryController.cs:239 |
| `GET /api/goal-setting-rotary/years` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | GoalSettingRotaryController.cs:330 |
| `GET /api/clubs/{clubId}/greetings` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | GreetingsController.cs:26 |
| `PUT /api/clubs/{clubId}/greetings` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearlessAsync | GreetingsController.cs:35 |
| `GET /api/clubs/{clubId:int}/growth` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | GrowthController.cs:33 |
| `PUT /api/clubs/{clubId:int}/growth/target` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | GrowthController.cs:37 |
| `GET /api/districts/{districtId:int}/growth` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | GrowthController.cs:44 |
| `GET /api/clubs/{clubId:int}/invite-prompts` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | GrowthController.cs:48 |
| `POST /api/clubs/{clubId:int}/invite-prompts` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | GrowthController.cs:51 |
| `POST /api/clubs/{clubId:int}/invite-prompts/{id:int}/send` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | GrowthController.cs:59 |
| `DELETE /api/clubs/{clubId:int}/invite-prompts/{id:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | GrowthController.cs:75 |
| `GET /api/clubs/{clubId:int}/invite-link` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsActiveMemberAsync | GrowthController.cs:80 |
| `GET /api/public/help` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | HelpCentreController.cs:37 |
| `GET /api/public/help/articles/{slug}` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | HelpCentreController.cs:46 |
| `POST /api/public/help/articles/{slug}/feedback` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | HelpCentreController.cs:57 |
| `GET /api/public/help/context` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | HelpCentreController.cs:68 |
| `GET /api/help/admin/categories` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | HelpCentreController.cs:78 |
| `POST /api/help/admin/categories` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | HelpCentreController.cs:86 |
| `PUT /api/help/admin/categories/{id:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | HelpCentreController.cs:90 |
| `DELETE /api/help/admin/categories/{id:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | HelpCentreController.cs:106 |
| `GET /api/help/admin/articles` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | HelpCentreController.cs:117 |
| `GET /api/help/admin/articles/{id:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | HelpCentreController.cs:126 |
| `POST /api/help/admin/articles` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | HelpCentreController.cs:135 |
| `PUT /api/help/admin/articles/{id:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | HelpCentreController.cs:139 |
| `DELETE /api/help/admin/articles/{id:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | HelpCentreController.cs:156 |
| `POST /api/i18n/translate` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | I18nController.cs:55 |
| `GET /api/i18n/memory/version` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | I18nController.cs:68 |
| `GET /api/i18n/memory` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsMatch, IsSuperAdmin (Super Admin only) | I18nController.cs:71 |
| `PUT /api/i18n/memory` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsMatch, IsSuperAdmin (Super Admin only) | I18nController.cs:88 |
| `DELETE /api/i18n/memory/{locale}/{hash}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsMatch, IsSuperAdmin (Super Admin only) | I18nController.cs:102 |
| `GET /api/i18n/{locale}` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | I18nController.cs:114 |
| `PUT /api/i18n/{locale}/{ns}/{key}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | I18nController.cs:132 |
| `DELETE /api/i18n/{locale}/{ns}/{key}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | I18nController.cs:153 |
| `GET /api/admin/international-president/all` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | InternationalPresidentController.cs:34 |
| `GET /api/admin/international-president` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | InternationalPresidentController.cs:58 |
| `PUT /api/admin/international-president` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace, IsSuperAdmin (Super Admin only) | InternationalPresidentController.cs:102 |
| `DELETE /api/admin/international-president/{id}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | InternationalPresidentController.cs:153 |
| `POST /api/admin/international-president/upload-photo` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | InternationalPresidentController.cs:170 |
| `GET /api/clubs/{clubId:int}/invoices` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | InvoicesController.cs:54 |
| `GET /api/clubs/{clubId:int}/invoices/{id:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | InvoicesController.cs:61 |
| `GET /api/clubs/{clubId:int}/invoices/{id:int}/pdf` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | InvoicesController.cs:69 |
| `POST /api/clubs/{clubId:int}/invoices/generate-dues` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | InvoicesController.cs:79 |
| `POST /api/clubs/{clubId:int}/invoices` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | InvoicesController.cs:85 |
| `POST /api/clubs/{clubId:int}/invoices/{id:int}/void` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | InvoicesController.cs:91 |
| `POST /api/clubs/{clubId:int}/invoices/email` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | InvoicesController.cs:102 |
| `GET /api/clubs/{clubId:int}/invoices/balances` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | InvoicesController.cs:105 |
| `GET /api/clubs/{clubId:int}/invoices/members/{memberId:int}/statement` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | InvoicesController.cs:108 |
| `GET /api/clubs/{clubId:int}/invoices/members/{memberId:int}/statement/pdf` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | InvoicesController.cs:120 |
| `GET /api/clubs/{clubId:int}/invoices/products` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | InvoicesController.cs:129 |
| `POST /api/clubs/{clubId:int}/invoices/products` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | InvoicesController.cs:134 |
| `PUT /api/clubs/{clubId:int}/invoices/products/{productId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | InvoicesController.cs:138 |
| `GET /api/clubs/{clubId:int}/invoices/receipts` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | InvoicesController.cs:142 |
| `POST /api/clubs/{clubId:int}/invoices/receipts` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | InvoicesController.cs:147 |
| `GET /api/clubs/{clubId:int}/invoices/meals/settings` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | InvoicesController.cs:159 |
| `PUT /api/clubs/{clubId:int}/invoices/meals/settings` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | InvoicesController.cs:164 |
| `GET /api/clubs/{clubId:int}/invoices/meals/meetings` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | InvoicesController.cs:171 |
| `GET /api/clubs/{clubId:int}/invoices/meals/meetings/{attendanceId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | InvoicesController.cs:181 |
| `PUT /api/clubs/{clubId:int}/invoices/meals/meetings/{attendanceId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | InvoicesController.cs:194 |
| `GET /api/clubs/{clubId:int}/invoices/meals/charges` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | InvoicesController.cs:198 |
| `POST /api/clubs/{clubId:int}/invoices/meals/bill` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | InvoicesController.cs:204 |
| `GET /api/clubs/{clubId:int}/invoices/export/quickbooks` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | InvoicesController.cs:209 |
| `GET /api/my/invoices` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | InvoicesController.cs:235 |
| `GET /api/my/invoices/{id:int}/pdf` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | InvoicesController.cs:252 |
| `GET /api/my/invoices/meals` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | InvoicesController.cs:260 |
| `GET /api/my/invoices/statement/pdf` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | InvoicesController.cs:270 |
| `GET /api/clubs/{clubId}/live-documents/export` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync, IsNullOrWhiteSpace | LiveDocumentsExportController.cs:26 |
| `GET /api/login-announcements` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | LoginAnnouncementController.cs:27 |
| `GET /api/login-announcements/{id}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | LoginAnnouncementController.cs:56 |
| `POST /api/login-announcements` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | LoginAnnouncementController.cs:79 |
| `PUT /api/login-announcements/{id}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | LoginAnnouncementController.cs:112 |
| `PUT /api/login-announcements/{id}/toggle` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | LoginAnnouncementController.cs:163 |
| `DELETE /api/login-announcements/{id}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | LoginAnnouncementController.cs:192 |
| `GET /api/login-announcements/active` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | LoginAnnouncementController.cs:207 |
| `POST /api/login-announcements/acknowledge` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | LoginAnnouncementController.cs:216 |
| `POST /api/login-announcements/{id}/acknowledge` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | LoginAnnouncementController.cs:226 |
| `GET /api/mobile/login-announcement/active` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: IsFamilySession | LoginAnnouncementController.cs:258 |
| `POST /api/mobile/login-announcement/acknowledge` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: IsFamilySession | LoginAnnouncementController.cs:268 |
| `POST /api/mobile/login-announcement/{id}/acknowledge` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsFamilySession | LoginAnnouncementController.cs:279 |
| `GET /api/{scope:regex(^(clubs|districts)$)}/{ownerId:int}/mass-email-templates` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | MassEmailComposeController.cs:62 |
| `POST /api/{scope:regex(^(clubs|districts)$)}/{ownerId:int}/mass-email-templates` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | MassEmailComposeController.cs:70 |
| `PUT /api/{scope:regex(^(clubs|districts)$)}/{ownerId:int}/mass-email-templates/{id:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | MassEmailComposeController.cs:79 |
| `DELETE /api/{scope:regex(^(clubs|districts)$)}/{ownerId:int}/mass-email-templates/{id:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | MassEmailComposeController.cs:93 |
| `GET /api/{scope:regex(^(clubs|districts)$)}/{ownerId:int}/mass-emails/{emailId:int}/attachments` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | MassEmailComposeController.cs:105 |
| `POST /api/{scope:regex(^(clubs|districts)$)}/{ownerId:int}/mass-emails/{emailId:int}/attachments` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | MassEmailComposeController.cs:113 |
| `DELETE /api/{scope:regex(^(clubs|districts)$)}/{ownerId:int}/mass-emails/{emailId:int}/attachments/{attachmentId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | MassEmailComposeController.cs:125 |
| `GET /api/{scope:regex(^(clubs|districts)$)}/{ownerId:int}/mass-emails/{emailId:int}/attachments/{attachmentId:int}/download` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | MassEmailComposeController.cs:138 |
| `GET /api/mass-email/signature` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | MassEmailComposeController.cs:148 |
| `PUT /api/mass-email/signature` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | MassEmailComposeController.cs:155 |
| `POST /api/mass-email/image` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace | MassEmailMediaController.cs:30 |
| `GET /api/clubs/{clubId:int}/calendar-feed` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | MeetingsController.cs:48 |
| `POST /api/clubs/{clubId:int}/calendar-feed` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | MeetingsController.cs:53 |
| `GET /api/mobile/calendar-feed` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | MeetingsController.cs:58 |
| `POST /api/mobile/calendar-feed` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | MeetingsController.cs:65 |
| `GET /api/public/calendar/{token}.ics` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | MeetingsController.cs:75 |
| `GET /api/districts/{districtId:int}/meeting-compliance` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | MeetingsController.cs:98 |
| `GET /api/clubs/{clubId:int}/meeting-compliance` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | MeetingsController.cs:108 |
| `PUT /api/districts/{districtId:int}/meeting-compliance/rule` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | MeetingsController.cs:117 |
| `GET /api/admin/member-duplicates/count` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: EnsureTablesAsync, IsSuperAdmin (Super Admin only) | MemberDuplicateController.cs:138 |
| `GET /api/admin/member-duplicates/list` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: EnsureTablesAsync, IsSuperAdmin (Super Admin only) | MemberDuplicateController.cs:169 |
| `GET /api/admin/member-duplicates/pair` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | MemberDuplicateController.cs:246 |
| `POST /api/admin/member-duplicates/resolve` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: EnsureTablesAsync, IsNullOrWhiteSpace, IsSuperAdmin (Super Admin onl | MemberDuplicateController.cs:405 |
| `POST /api/admin/member-duplicates/remark` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: EnsureTablesAsync, IsNullOrWhiteSpace, IsSuperAdmin (Super Admin onl | MemberDuplicateController.cs:635 |
| `POST /api/admin/member-duplicates/dismiss` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: EnsureTablesAsync, IsSuperAdmin (Super Admin only) | MemberDuplicateController.cs:713 |
| `POST /api/admin/member-duplicates/undismiss` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: EnsureTablesAsync, IsSuperAdmin (Super Admin only) | MemberDuplicateController.cs:755 |
| `POST /api/admin/member-duplicates/revert` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: EnsureTablesAsync, IsNullOrWhiteSpace, IsSuperAdmin (Super Admin onl | MemberDuplicateController.cs:822 |
| `GET /api/admin/member-duplicates/merge-history` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: EnsureTablesAsync, IsSuperAdmin (Super Admin only) | MemberDuplicateController.cs:896 |
| `GET /api/admin/member-duplicates/districts` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | MemberDuplicateController.cs:917 |
| `GET /api/admin/member-duplicates/clubs` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | MemberDuplicateController.cs:929 |
| `GET /api/clubs/{clubId:int}/tags` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | MemberFlexController.cs:55 |
| `POST /api/clubs/{clubId:int}/tags` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | MemberFlexController.cs:59 |
| `PUT /api/clubs/{clubId:int}/tags/{id:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | MemberFlexController.cs:63 |
| `DELETE /api/clubs/{clubId:int}/tags/{id:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | MemberFlexController.cs:67 |
| `PUT /api/clubs/{clubId:int}/members/{memberId:int}/tags` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | MemberFlexController.cs:71 |
| `PUT /api/clubs/{clubId:int}/contacts/{contactId:int}/tags` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | MemberFlexController.cs:76 |
| `GET /api/clubs/{clubId:int}/profile-fields` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsActiveMemberAsync | MemberFlexController.cs:84 |
| `POST /api/clubs/{clubId:int}/profile-fields` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | MemberFlexController.cs:91 |
| `PUT /api/clubs/{clubId:int}/profile-fields/{id:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | MemberFlexController.cs:95 |
| `DELETE /api/clubs/{clubId:int}/profile-fields/{id:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | MemberFlexController.cs:99 |
| `GET /api/clubs/{clubId:int}/members/{memberId:int}/profile-fields` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsActiveMemberAsync | MemberFlexController.cs:105 |
| `PUT /api/clubs/{clubId:int}/members/{memberId:int}/profile-fields` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsActiveMemberAsync | MemberFlexController.cs:114 |
| `GET /api/clubs/{clubId:int}/committees` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | MemberFlexController.cs:125 |
| `GET /api/clubs/{clubId:int}/smart-lists` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | MemberFlexController.cs:129 |
| `POST /api/clubs/{clubId:int}/smart-lists/preview` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | MemberFlexController.cs:135 |
| `GET /api/clubs/{clubId:int}/smart-lists/{id:int}/members` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | MemberFlexController.cs:139 |
| `POST /api/clubs/{clubId:int}/smart-lists` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | MemberFlexController.cs:148 |
| `PUT /api/clubs/{clubId:int}/smart-lists/{id:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | MemberFlexController.cs:152 |
| `DELETE /api/clubs/{clubId:int}/smart-lists/{id:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | MemberFlexController.cs:156 |
| `GET /api/clubs/{clubId:int}/smart-lists/{id:int}/export` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | MemberFlexController.cs:160 |
| `POST /api/clubs/{clubId:int}/smart-lists/{id:int}/mass-email` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | MemberFlexController.cs:173 |
| `GET /api/member-map/me` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | MemberMapController.cs:41 |
| `PUT /api/member-map/me` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | MemberMapController.cs:44 |
| `GET /api/clubs/{clubId:int}/member-map` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | MemberMapController.cs:48 |
| `GET /api/districts/{districtId:int}/member-map` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | MemberMapController.cs:52 |
| `GET /api/business-directory/me` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | MemberMapController.cs:58 |
| `PUT /api/business-directory/me` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | MemberMapController.cs:61 |
| `DELETE /api/business-directory/me` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | MemberMapController.cs:65 |
| `GET /api/districts/{districtId:int}/business-directory` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | MemberMapController.cs:72 |
| `GET /api/clubs/{clubId:int}/business-directory/review` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | MemberMapController.cs:76 |
| `GET /api/districts/{districtId:int}/business-directory/review` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | MemberMapController.cs:80 |
| `POST /api/business-directory/{id:int}/review` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | MemberMapController.cs:84 |
| `GET /api/public/club/{clubId:int}/business-directory` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | MemberMapController.cs:95 |
| `GET /api/Members` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | MembersController.cs:98 |
| `GET /api/Members/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanCrudDirectoryMember, CanPartialEditDirectoryMember, CanReadMember | MembersController.cs:129 |
| `GET /api/Members/{id}/device-token` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin, guard.IsSuperAdmin (Super Admin only) | MembersController.cs:149 |
| `POST /api/Members/{id}/device-token` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin, guard.IsSuperAdmin (Super Admin only) | MembersController.cs:174 |
| `POST /api/Members` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: CanCrudDirectoryMember, guard.CanCrudDirectoryMember | MembersController.cs:200 |
| `PUT /api/Members/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanCrudDirectoryMember, CanPartialEditDirectoryMember, IsMobileLogin | MembersController.cs:222 |
| `DELETE /api/Members/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanCrudDirectoryMember, guard.CanCrudDirectoryMember | MembersController.cs:391 |
| `POST /api/Members/upload` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | MembersController.cs:407 |
| `GET /api/membership-dues` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsSuperAdmin, IsSuperAdminOrAdmin | MembershipDuesController.cs:73 |
| `GET /api/membership-dues/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsSuperAdminOrAdmin | MembershipDuesController.cs:86 |
| `POST /api/membership-dues` | DENY | DENY | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: IsSuperAdminOrAdmin, guard.ClubYearByLabelAsync | MembershipDuesController.cs:96 |
| `PUT /api/membership-dues/{id}` | DENY | DENY | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsSuperAdminOrAdmin, guard.MembershipDuesYearAsync | MembershipDuesController.cs:118 |
| `PATCH /api/membership-dues/{id}/basic` | DENY | DENY | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsSuperAdminOrAdmin | MembershipDuesController.cs:139 |
| `DELETE /api/membership-dues/{id}` | DENY | DENY | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsSuperAdminOrAdmin | MembershipDuesController.cs:160 |
| `PATCH /api/membership-dues/{id}/toggle-active` | DENY | DENY | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsSuperAdminOrAdmin | MembershipDuesController.cs:179 |
| `GET /api/membership-dues/{id}/members` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsSuperAdminOrAdmin | MembershipDuesController.cs:196 |
| `POST /api/membership-dues/{id}/allocate` | DENY | DENY | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsSuperAdminOrAdmin | MembershipDuesController.cs:205 |
| `PUT /api/membership-dues/{id}/members/{memberFeeId}` | DENY | DENY | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsSuperAdminOrAdmin | MembershipDuesController.cs:220 |
| `POST /api/membership-dues/{id}/members/{memberFeeId}/offline-payment` | DENY | DENY | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsSuperAdminOrAdmin | MembershipDuesController.cs:238 |
| `GET /api/membership-dues/payments/{paymentId}/offline-details` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsSuperAdminOrAdmin | MembershipDuesController.cs:267 |
| `PUT /api/membership-dues/payments/{paymentId}/update-offline` | DENY | DENY | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsSuperAdminOrAdmin, guard.MembershipDuesYearAsync | MembershipDuesController.cs:310 |
| `DELETE /api/membership-dues/payments/{paymentId}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin, guard.MembershipDuesYearAsync (Super Admin only) | MembershipDuesController.cs:349 |
| `POST /api/membership-dues/{id}/members/{memberFeeId}/revert-payment` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin, guard.MembershipDuesYearAsync (Super Admin only) | MembershipDuesController.cs:378 |
| `GET /api/clubs/{clubId}/membership-dues/pending-offline-approvals` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | MembershipDuesController.cs:425 |
| `POST /api/membership-dues/payments/{paymentId}/approve-reject` | DENY | DENY | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsSuperAdminOrAdmin | MembershipDuesController.cs:449 |
| `POST /api/membership-dues/payments/{paymentId}/receipt` | DENY | DENY | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsSuperAdminOrAdmin | MembershipDuesController.cs:484 |
| `POST /api/membership-dues/member-fees/{memberFeeId}/send-receipt` | DENY | DENY | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsSuperAdminOrAdmin, guard.MembershipDuesYearAsync | MembershipDuesController.cs:504 |
| `POST /api/membership-dues/{id}/members/{memberFeeId}/reminder-email` | DENY | DENY | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsSuperAdminOrAdmin | MembershipDuesController.cs:521 |
| `POST /api/membership-dues/{id}/bulk-reminder-email` | DENY | DENY | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsSuperAdminOrAdmin | MembershipDuesController.cs:530 |
| `POST /api/membership-dues/{id}/settlement-refresh` | DENY | DENY | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsSuperAdminOrAdmin | MembershipDuesController.cs:541 |
| `GET /api/membership-dues/{id}/settlement-report` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsSuperAdminOrAdmin | MembershipDuesController.cs:556 |
| `GET /api/membership-dues/{id}/report` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsSuperAdminOrAdmin | MembershipDuesController.cs:575 |
| `GET /api/membership-dues/{id}/export` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsSuperAdminOrAdmin | MembershipDuesController.cs:585 |
| `POST /api/membership-dues/{id}/create-google-sheet` | DENY | DENY | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsSuperAdminOrAdmin | MembershipDuesController.cs:614 |
| `DELETE /api/membership-dues/{id}/delete-google-sheet` | DENY | DENY | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsSuperAdminOrAdmin | MembershipDuesController.cs:633 |
| `GET /api/menu-switches` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: EnsureTableAsync | MenuSwitchesController.cs:53 |
| `PUT /api/menu-switches` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: EnsureTableAsync, IsNullOrWhiteSpace, IsSuperAdmin (Super Admin only | MenuSwitchesController.cs:62 |
| `GET /api/mobile/ag-dashboard/available-years` | DENY | DENY | DENY | SCOPED | DENY | ALLOW | [Authorize] + guards: IsAuthorisedRole | MobileAgDashboardController.cs:39 |
| `GET /api/mobile/ag-dashboard/clubs` | DENY | DENY | DENY | SCOPED | DENY | ALLOW | [Authorize] + guards: IsAuthorisedRole | MobileAgDashboardController.cs:47 |
| `GET /api/mobile/ag-dashboard/clubs/{clubId:int}` | DENY | DENY | DENY | SCOPED | DENY | ALLOW | [Authorize] + guards: IsAuthorisedRole | MobileAgDashboardController.cs:55 |
| `GET /api/mobile/ag-dashboard/membership` | DENY | DENY | DENY | SCOPED | DENY | ALLOW | [Authorize] + guards: IsAuthorisedRole | MobileAgDashboardController.cs:64 |
| `GET /api/mobile/ag-dashboard/trf` | DENY | DENY | DENY | SCOPED | DENY | ALLOW | [Authorize] + guards: IsAuthorisedRole | MobileAgDashboardController.cs:72 |
| `GET /api/mobile/ag-dashboard/excellence` | DENY | DENY | DENY | SCOPED | DENY | ALLOW | [Authorize] + guards: IsAuthorisedRole | MobileAgDashboardController.cs:80 |
| `GET /api/mobile/ag-dashboard/youth` | DENY | DENY | DENY | SCOPED | DENY | ALLOW | [Authorize] + guards: IsAuthorisedRole | MobileAgDashboardController.cs:88 |
| `GET /api/mobile/ag-dashboard/projects/{projectId:int}` | DENY | DENY | DENY | SCOPED | DENY | ALLOW | [Authorize] + guards: IsAuthorisedRole | MobileAgDashboardController.cs:97 |
| `GET /api/mobile/ag-dashboard/projects` | DENY | DENY | DENY | SCOPED | DENY | ALLOW | [Authorize] + guards: IsAuthorisedRole | MobileAgDashboardController.cs:109 |
| `GET /api/mobile/ag-dashboard/egovernance` | DENY | DENY | DENY | SCOPED | DENY | ALLOW | [Authorize] + guards: IsAuthorisedRole | MobileAgDashboardController.cs:117 |
| `GET /api/mobile/ag-dashboard/district` | DENY | DENY | DENY | SCOPED | DENY | ALLOW | [Authorize] + guards: IsAuthorisedRole | MobileAgDashboardController.cs:125 |
| `GET /api/mobile/attendance/qr-status` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | MobileAttendanceQrController.cs:72 |
| `GET /api/mobile/attendance/qr-key` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | MobileAttendanceQrController.cs:87 |
| `GET /api/mobile/clubs/{clubId}/attendance/today` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubEnabledAsync, guard.ClubAnyYearAsync | MobileAttendanceQrController.cs:111 |
| `POST /api/mobile/attendance/{attendanceId}/scan` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | MobileAttendanceQrController.cs:138 |
| `POST /api/mobile/attendance/{attendanceId}/mark-self` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | MobileAttendanceQrController.cs:177 |
| `POST /api/mobile/auth/login` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | MobileAuthController.cs:34 |
| `POST /api/mobile/auth/forgot-password` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | MobileAuthController.cs:53 |
| `POST /api/mobile/auth/logout` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | MobileAuthController.cs:69 |
| `GET /api/auth/my-context` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: IsLoginAllowedAsync | MobileAuthController.cs:88 |
| `GET /api/mobile/club-calendar/my-clubs` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | MobileCalendarController.cs:32 |
| `GET /api/mobile/club-calendar/{clubId}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | MobileCalendarController.cs:59 |
| `GET /api/mobile/district-calendar/my-districts` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | MobileCalendarController.cs:237 |
| `GET /api/mobile/district-calendar/{districtId}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | MobileCalendarController.cs:260 |
| `GET /api/mobile/club-admin-dashboard/available-years` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | MobileClubAdminDashboardController.cs:38 |
| `GET /api/mobile/club-admin-dashboard/overview` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | MobileClubAdminDashboardController.cs:46 |
| `GET /api/mobile/club-admin-dashboard/foundation` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | MobileClubAdminDashboardController.cs:54 |
| `GET /api/mobile/club-admin-dashboard/membership` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | MobileClubAdminDashboardController.cs:62 |
| `GET /api/mobile/club-admin-dashboard/avenue` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | MobileClubAdminDashboardController.cs:70 |
| `GET /api/mobile/club-admin-dashboard/egovernance` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | MobileClubAdminDashboardController.cs:78 |
| `GET /api/mobile/club-admin-dashboard/communication` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | MobileClubAdminDashboardController.cs:86 |
| `GET /api/mobile/club-admin-dashboard/website` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | MobileClubAdminDashboardController.cs:94 |
| `GET /api/mobile/club-admin-dashboard/payments` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | MobileClubAdminDashboardController.cs:102 |
| `GET /api/mobile/club-admin-dashboard/dashboard-directory` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | MobileClubAdminDashboardController.cs:112 |
| `GET /api/mobile/club-admin-dashboard/dashboard-bod` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | MobileClubAdminDashboardController.cs:120 |
| `GET /api/mobile/club-admin-dashboard/dashboard-rotary-network` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | MobileClubAdminDashboardController.cs:128 |
| `GET /api/mobile/club-admin-dashboard/service-projects-overview` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | MobileClubAdminDashboardController.cs:138 |
| `GET /api/mobile/club-admin-dashboard/service-projects-avenue` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | MobileClubAdminDashboardController.cs:146 |
| `GET /api/mobile/club-admin/membership-dues` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsSuperAdminOrAdmin | MobileClubAdminMembershipDuesController.cs:64 |
| `GET /api/mobile/club-admin/membership-dues/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsSuperAdminOrAdmin | MobileClubAdminMembershipDuesController.cs:76 |
| `GET /api/mobile/club-admin/membership-dues/{id}/members` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsSuperAdminOrAdmin | MobileClubAdminMembershipDuesController.cs:88 |
| `POST /api/mobile/club-admin/membership-dues/{id}/members/{memberFeeId}/offline-payment` | DENY | DENY | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsSuperAdminOrAdmin, guard.MembershipDuesYearAsync | MobileClubAdminMembershipDuesController.cs:101 |
| `GET /api/mobile/club-admin/membership-dues/payments/{paymentId}/offline-details` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsSuperAdminOrAdmin | MobileClubAdminMembershipDuesController.cs:124 |
| `PUT /api/mobile/club-admin/membership-dues/payments/{paymentId}/update-offline` | DENY | DENY | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsSuperAdminOrAdmin, guard.MembershipDuesYearAsync | MobileClubAdminMembershipDuesController.cs:170 |
| `POST /api/mobile/club-admin/membership-dues/payments/{paymentId}/approve-reject` | DENY | DENY | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsSuperAdminOrAdmin | MobileClubAdminMembershipDuesController.cs:192 |
| `GET /api/mobile/club-admin/membership-dues/pending-offline-approvals` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsSuperAdminOrAdmin | MobileClubAdminMembershipDuesController.cs:213 |
| `POST /api/mobile/club-admin/membership-dues/payments/{paymentId}/receipt` | DENY | DENY | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsSuperAdminOrAdmin | MobileClubAdminMembershipDuesController.cs:244 |
| `POST /api/mobile/club-admin/membership-dues/{id}/members/{memberFeeId}/reminder-email` | DENY | DENY | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsSuperAdminOrAdmin | MobileClubAdminMembershipDuesController.cs:252 |
| `POST /api/mobile/club-admin/membership-dues/{id}/bulk-reminder-email` | DENY | DENY | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsSuperAdminOrAdmin | MobileClubAdminMembershipDuesController.cs:262 |
| `GET /api/mobile/club-admin/past-presidents` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync, IsSuperAdminOrAdmin | MobileClubAdminPastPresidentsController.cs:64 |
| `GET /api/mobile/club-admin/past-presidents/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanTouchAsync, IsSuperAdminOrAdmin | MobileClubAdminPastPresidentsController.cs:78 |
| `POST /api/mobile/club-admin/past-presidents` | DENY | DENY | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsSuperAdminOrAdmin, guard.ClubYearAsync | MobileClubAdminPastPresidentsController.cs:91 |
| `PUT /api/mobile/club-admin/past-presidents/{id}` | DENY | DENY | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanTouchAsync, IsSuperAdminOrAdmin, guard.ClubRecordYearAsync, guard | MobileClubAdminPastPresidentsController.cs:114 |
| `DELETE /api/mobile/club-admin/past-presidents/{id}` | DENY | DENY | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanTouchAsync, IsSuperAdminOrAdmin, guard.ClubRecordYearAsync | MobileClubAdminPastPresidentsController.cs:146 |
| `GET /api/mobile/club-admin/past-presidents/search-members` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync, IsSuperAdminOrAdmin | MobileClubAdminPastPresidentsController.cs:166 |
| `GET /api/mobile/club-admin/past-presidents/years` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: IsSuperAdminOrAdmin | MobileClubAdminPastPresidentsController.cs:184 |
| `GET /api/mobile/club-admin/club-report` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanReadClubAsync, IsSuperAdminOrAdmin | MobileClubAdminReportController.cs:49 |
| `GET /api/mobile/club-admin/club-report/avenue-of-service-raw-data` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanReadClubAsync, IsSuperAdminOrAdmin | MobileClubAdminReportController.cs:59 |
| `GET /api/mobile/club-admin/club-report/annual-club-service-raw-data` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanReadClubAsync, IsSuperAdminOrAdmin | MobileClubAdminReportController.cs:69 |
| `GET /api/mobile/club-admin/club-report/annual-report` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanReadClubAsync, IsSuperAdminOrAdmin | MobileClubAdminReportController.cs:79 |
| `GET /api/mobile/club-admin/club-report/available-years` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanReadClubAsync, IsSuperAdminOrAdmin | MobileClubAdminReportController.cs:89 |
| `GET /api/mobile/club-dues/my-clubs` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | MobileClubDuesController.cs:58 |
| `GET /api/mobile/club-dues/{duesId}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanPayForClubAsync | MobileClubDuesController.cs:81 |
| `POST /api/mobile/club-dues/{duesId}/pay-link` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanPayForClubAsync | MobileClubDuesController.cs:99 |
| `POST /api/mobile/club-dues/{duesId}/pay` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanPayForClubAsync | MobileClubDuesController.cs:106 |
| `POST /api/mobile/club-dues/{duesId}/offline-payment` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanPayForClubAsync | MobileClubDuesController.cs:115 |
| `GET /api/mobile/club-foundation-goals/list` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | MobileClubFoundationGoalsController.cs:35 |
| `POST /api/mobile/club-foundation-goals` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | MobileClubFoundationGoalsController.cs:47 |
| `DELETE /api/mobile/club-foundation-goals/{yearId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | MobileClubFoundationGoalsController.cs:65 |
| `GET /api/mobile/district-admin-dashboard/overview` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | MobileDistrictAdminDashboardController.cs:33 |
| `GET /api/mobile/district-admin-dashboard/membership` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | MobileDistrictAdminDashboardController.cs:41 |
| `GET /api/mobile/district-admin-dashboard/foundation` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | MobileDistrictAdminDashboardController.cs:49 |
| `GET /api/mobile/district-admin-dashboard/communication` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | MobileDistrictAdminDashboardController.cs:57 |
| `GET /api/mobile/district-admin-dashboard/egovernance` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | MobileDistrictAdminDashboardController.cs:65 |
| `GET /api/mobile/district-admin-dashboard/members` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | MobileDistrictAdminDashboardController.cs:75 |
| `GET /api/mobile/district-admin-dashboard/egovernance/per-club` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | MobileDistrictAdminDashboardController.cs:92 |
| `GET /api/mobile/district-admin-dashboard/membership-goal` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | MobileDistrictAdminDashboardController.cs:108 |
| `POST /api/mobile/district-admin-dashboard/membership-goal` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: IsAuthorisedRole | MobileDistrictAdminDashboardController.cs:116 |
| `GET /api/mobile/district-admin-dashboard/foundation-goal` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | MobileDistrictAdminDashboardController.cs:125 |
| `POST /api/mobile/district-admin-dashboard/foundation-goal` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: IsAuthorisedRole | MobileDistrictAdminDashboardController.cs:133 |
| `DELETE /api/mobile/district-admin-dashboard/membership-goal` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | MobileDistrictAdminDashboardController.cs:142 |
| `DELETE /api/mobile/district-admin-dashboard/foundation-goal` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | MobileDistrictAdminDashboardController.cs:155 |
| `GET /api/mobile/district-admin-dashboard/project-targets` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | MobileDistrictAdminDashboardController.cs:168 |
| `POST /api/mobile/district-admin-dashboard/project-targets` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: IsAuthorisedRole | MobileDistrictAdminDashboardController.cs:176 |
| `GET /api/mobile/club-award-status` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanReadClubAsync, IsAuthorisedRole | MobileDistrictAdminDashboardController.cs:219 |
| `POST /api/mobile/club-award-status` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: IsAuthorisedRole | MobileDistrictAdminDashboardController.cs:228 |
| `GET /api/mobile/club-myrotary` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanReadClubAsync, IsAuthorisedRole | MobileDistrictAdminDashboardController.cs:237 |
| `POST /api/mobile/club-myrotary` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: IsAuthorisedRole | MobileDistrictAdminDashboardController.cs:246 |
| `GET /api/mobile/district-admin/district-report` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanReadAsync | MobileDistrictAdminReportController.cs:77 |
| `GET /api/mobile/district-admin/district-report/ocv-gov` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanReadAsync | MobileDistrictAdminReportController.cs:85 |
| `GET /api/mobile/district-admin/district-report/club-officers-ri` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanReadAsync | MobileDistrictAdminReportController.cs:93 |
| `GET /api/mobile/district-admin/district-report/available-years` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanReadAsync | MobileDistrictAdminReportController.cs:101 |
| `GET /api/mobile/district-admin/district-report/avenue-of-service-all-clubs` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanReadAsync | MobileDistrictAdminReportController.cs:109 |
| `GET /api/mobile/district-admin/district-report/avenue-of-service-club-count` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanReadAsync | MobileDistrictAdminReportController.cs:117 |
| `GET /api/mobile/districts/{districtId}/awards/categories` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanReadAsync, IsDistrictDrillReachableAsync | MobileDistrictAwardsController.cs:42 |
| `GET /api/mobile/districts/{districtId}/awards/description` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanReadAsync, IsDistrictDrillReachableAsync | MobileDistrictAwardsController.cs:63 |
| `GET /api/mobile/districts/{districtId}/awards/auto-questions` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanReadAsync, IsDistrictDrillReachableAsync | MobileDistrictAwardsController.cs:80 |
| `GET /api/mobile/districts/{districtId}/awards/manual-questions` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanReadAsync, IsDistrictDrillReachableAsync | MobileDistrictAwardsController.cs:133 |
| `GET /api/mobile/districts/{districtId}/awards/club-points` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanReadAsync, IsDistrictDrillReachableAsync | MobileDistrictAwardsController.cs:188 |
| `GET /api/mobile/districts/{districtId:int}/cmr-email-settings` | DENY | DENY | DENY | DENY | SCOPED | ALLOW | [Authorize] + guards: IsDistrictAdmin | MobileDistrictCmrEmailSettingsController.cs:45 |
| `PUT /api/mobile/districts/{districtId:int}/cmr-email-settings` | DENY | DENY | DENY | DENY | SCOPED | ALLOW | [Authorize] + guards: IsDistrictAdmin, guard.DistrictYearAsync | MobileDistrictCmrEmailSettingsController.cs:56 |
| `POST /api/clubs/{clubId:int}/members/{memberId:int}/password-reset` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | MobileExtrasController.cs:38 |
| `GET /api/clubs/{clubId:int}/password-resets` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | MobileExtrasController.cs:77 |
| `GET /api/contact-exchange/my-code` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | MobileExtrasController.cs:103 |
| `POST /api/contact-exchange/scan` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace | MobileExtrasController.cs:116 |
| `POST /api/mobile/fcm/register` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: IsNullOrEmpty, IsNullOrWhiteSpace | MobileFcmController.cs:41 |
| `POST /api/mobile/fcm/unregister` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace | MobileFcmController.cs:100 |
| `GET /api/mobile/goal-setting/categories` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | MobileGoalSettingController.cs:48 |
| `GET /api/mobile/goal-setting/monthly/categories` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | MobileGoalSettingController.cs:57 |
| `POST /api/mobile/goal-setting/targets/split/districts/{categoryId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | MobileGoalSettingController.cs:66 |
| `POST /api/mobile/goal-setting/targets/split/clubs/{categoryId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | MobileGoalSettingController.cs:75 |
| `GET /api/mobile/goal-setting/clubs/{categoryId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | MobileGoalSettingController.cs:85 |
| `POST /api/mobile/goal-setting/clubs/{categoryId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | MobileGoalSettingController.cs:98 |
| `GET /api/mobile/goal-setting/districts/{categoryId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | MobileGoalSettingController.cs:112 |
| `POST /api/mobile/goal-setting/districts/{categoryId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | MobileGoalSettingController.cs:125 |
| `GET /api/mobile/goal-setting/monthly/clubs/{categoryId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | MobileGoalSettingController.cs:140 |
| `POST /api/mobile/goal-setting/monthly/clubs/{categoryId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | MobileGoalSettingController.cs:153 |
| `GET /api/mobile/goal-setting/monthly/districts/{categoryId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | MobileGoalSettingController.cs:163 |
| `POST /api/mobile/goal-setting/monthly/districts/{categoryId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | MobileGoalSettingController.cs:176 |
| `GET /api/mobile/goal-setting/goals-excel/districts` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | MobileGoalSettingController.cs:190 |
| `GET /api/mobile/goal-setting/goals-excel/clubs` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | MobileGoalSettingController.cs:203 |
| `GET /api/mobile/goal-setting/goals-excel/clubs-all` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | MobileGoalSettingController.cs:217 |
| `GET /api/mobile/goal-setting/monthly/districts/{categoryId:int}/excel` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | MobileGoalSettingController.cs:230 |
| `GET /api/mobile/goal-setting/monthly/clubs/{categoryId:int}/excel` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | MobileGoalSettingController.cs:244 |
| `GET /api/mobile/goal-setting/districts/{categoryId:int}/clubs` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsAuthorisedRole | MobileGoalSettingController.cs:259 |
| `GET /api/mobile/goal-setting/overview` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsSuperAdminRole | MobileGoalSettingController.cs:272 |
| `GET /api/mobile/goal-setting/comments/{categoryId:int}/{districtId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | MobileGoalSettingController.cs:300 |
| `POST /api/mobile/goal-setting/comments/{categoryId:int}/{districtId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | MobileGoalSettingController.cs:308 |
| `GET /api/mobile/goal-setting/district-messages/{categoryId:int}/{districtId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | MobileGoalSettingController.cs:320 |
| `POST /api/mobile/goal-setting/district-messages/{categoryId:int}/{districtId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | MobileGoalSettingController.cs:328 |
| `GET /api/mobile/goal-setting/district-messages/inbox` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | MobileGoalSettingController.cs:338 |
| `POST /api/mobile/goal-setting/foundation-import` | DENY | DENY | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: IsSuperAdminRole | MobileGoalSettingController.cs:357 |
| `POST /api/mobile/goal-setting/foundation-import/club` | DENY | DENY | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: IsSuperAdminRole | MobileGoalSettingController.cs:374 |
| `GET /api/mobile/goal-setting/foundation-import/sample` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: IsSuperAdminRole | MobileGoalSettingController.cs:389 |
| `GET /api/mobile/goal-setting/foundation-import/club/sample` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: IsSuperAdminRole | MobileGoalSettingController.cs:401 |
| `GET /api/admin/mobile-login-check` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: EnsureCanLoginAsync, IsSuperAdminAsync | MobileLoginCheckController.cs:28 |
| `GET /api/mobile/member-profile-options` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | MobileMemberProfileOptionsController.cs:27 |
| `GET /api/mobile/member-settings` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | MobileMemberSettingsController.cs:37 |
| `PUT /api/mobile/member-settings/privacy` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | MobileMemberSettingsController.cs:66 |
| `PUT /api/mobile/member-settings/notifications` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | MobileMemberSettingsController.cs:100 |
| `GET /api/mobile/my-membership-dues` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace | MobileMembershipDuesController.cs:44 |
| `GET /api/mobile/my-membership-dues/{duesId}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | MobileMembershipDuesController.cs:198 |
| `GET /api/mobile/my-membership-dues/payments/{paymentId:int}/receipt` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | MobileMembershipDuesController.cs:337 |
| `GET /api/mobile/my-membership-dues/payments/{paymentId:int}/receipt/data` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | MobileMembershipDuesController.cs:362 |
| `GET /api/mobile/notifications` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | MobileNotificationsController.cs:44 |
| `GET /api/mobile/version-check` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | MobileVersionController.cs:31 |
| `GET /api/admin/mobile-versions` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | MobileVersionController.cs:99 |
| `POST /api/admin/mobile-versions` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace, IsSuperAdmin (Super Admin only) | MobileVersionController.cs:122 |
| `PUT /api/admin/mobile-versions/{id:int}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | MobileVersionController.cs:156 |
| `POST /api/admin/mobile-versions/{id:int}/activate` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | MobileVersionController.cs:176 |
| `POST /api/admin/mobile-versions/{id:int}/deactivate` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | MobileVersionController.cs:196 |
| `DELETE /api/admin/mobile-versions/{id:int}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | MobileVersionController.cs:209 |
| `GET /api/mobile/districts/{districtId}/weblinks` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanReadAsync, IsDistrictDrillReachableAsync | MobileWeblinksController.cs:38 |
| `GET /api/mobile/clubs/{clubId}/weblinks` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanReadAsync, IsClubDrillReachableAsync | MobileWeblinksController.cs:50 |
| `GET /api/module-categories` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | ModulesController.cs:53 |
| `POST /api/module-categories` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ModulesController.cs:60 |
| `PUT /api/module-categories/{id}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ModulesController.cs:68 |
| `DELETE /api/module-categories/{id}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ModulesController.cs:76 |
| `GET /api/modules` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | ModulesController.cs:86 |
| `GET /api/modules/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ModulesController.cs:93 |
| `POST /api/modules` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ModulesController.cs:101 |
| `PUT /api/modules/{id}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ModulesController.cs:109 |
| `DELETE /api/modules/{id}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ModulesController.cs:117 |
| `GET /api/modules/{id}/usage` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ModulesController.cs:125 |
| `GET /api/modules/coming-soon` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | ModulesController.cs:137 |
| `PUT /api/modules/{id}/coming-soon` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ModulesController.cs:145 |
| `POST /api/modules/upload` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ModulesController.cs:155 |
| `GET /api/districts/{districtId}/modules` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | ModulesController.cs:183 |
| `GET /api/districts/{districtId}/modules/available` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | ModulesController.cs:191 |
| `POST /api/districts/{districtId}/modules/assign` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.DistrictYearlessAsync | ModulesController.cs:199 |
| `POST /api/districts/{districtId}/modules/unassign` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.DistrictYearlessAsync | ModulesController.cs:209 |
| `GET /api/clubs/{clubId}/modules` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | ModulesController.cs:222 |
| `GET /api/clubs/{clubId}/modules/available` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | ModulesController.cs:230 |
| `POST /api/clubs/{clubId}/modules/assign` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearlessAsync | ModulesController.cs:238 |
| `POST /api/clubs/{clubId}/modules/unassign` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearlessAsync | ModulesController.cs:248 |
| `POST /api/clubs/modules/bulk-assign-defaults-to-empty` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | ModulesController.cs:262 |
| `GET /api/districts/{districtId}/dashboard` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | ModulesController.cs:292 |
| `GET /api/clubs/{clubId}/dashboard` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | ModulesController.cs:301 |
| `GET /api/clubs/{clubId}/newsletters` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | NewslettersController.cs:28 |
| `GET /api/clubs/{clubId}/newsletters/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | NewslettersController.cs:37 |
| `POST /api/clubs/{clubId}/newsletters` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearForDateAsync | NewslettersController.cs:46 |
| `PUT /api/clubs/{clubId}/newsletters/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubRecordMoveByDateAsync | NewslettersController.cs:58 |
| `DELETE /api/clubs/{clubId}/newsletters/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubRecordYearAsync | NewslettersController.cs:74 |
| `POST /api/clubs/{clubId}/newsletters/upload` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearlessAsync | NewslettersController.cs:86 |
| `GET /api/clubs/{clubId}/newsletters/years` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | NewslettersController.cs:110 |
| `GET /api/clubs/{clubId}/ocv-gov/categories` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | OcvGovController.cs:41 |
| `GET /api/clubs/{clubId}/ocv-gov/document-types/{categoryId}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | OcvGovController.cs:51 |
| `GET /api/clubs/{clubId}/ocv-gov/documents/{categoryId}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | OcvGovController.cs:61 |
| `POST /api/clubs/{clubId}/ocv-gov/documents` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubAnyYearAsync, guard.ClubYearAsync, guard.OcvCategoryCodeAs | OcvGovController.cs:69 |
| `PUT /api/clubs/{clubId}/ocv-gov/documents/{documentId}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | OcvGovController.cs:112 |
| `DELETE /api/clubs/{clubId}/ocv-gov/documents/{documentId}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | OcvGovController.cs:137 |
| `GET /api/clubs/{clubId}/ocv-gov/documents/{documentId}/download` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync, IsNullOrWhiteSpace | OcvGovController.cs:152 |
| `GET /api/clubs/{clubId}/ocv-gov/report` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | OcvGovController.cs:176 |
| `GET /api/clubs/{clubId}/ocv-gov/report/word` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync, IsNullOrWhiteSpace | OcvGovController.cs:187 |
| `GET /api/clubs/{clubId}/ocv-gov/report/excel` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync, IsNullOrWhiteSpace | OcvGovController.cs:250 |
| `GET /api/clubs/{clubId}/ocv-gov/report/live-tables` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | OcvGovController.cs:291 |
| `POST /api/clubs/{clubId}/ocv-gov/settings/document-types` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearlessAsync | OcvGovController.cs:315 |
| `PUT /api/clubs/{clubId}/ocv-gov/settings/document-types/{typeId}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | OcvGovController.cs:328 |
| `DELETE /api/clubs/{clubId}/ocv-gov/settings/document-types/{typeId}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | OcvGovController.cs:338 |
| `GET /api/officer-progression` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: CanViewAsync, IsScope | OfficerProgressionController.cs:67 |
| `GET /api/officer-progression/pending` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: IsSuperAdminAsync | OfficerProgressionController.cs:76 |
| `GET /api/officer-progression/candidates` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: IsScope | OfficerProgressionController.cs:87 |
| `POST /api/officer-progression` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: IsScope | OfficerProgressionController.cs:95 |
| `DELETE /api/officer-progression/{progressionId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | OfficerProgressionController.cs:103 |
| `POST /api/officer-progression/steps/{stepId:int}/confirm` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearAsync, guard.DistrictYearAsync | OfficerProgressionController.cs:112 |
| `POST /api/officer-progression/steps/{stepId:int}/dismiss` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | OfficerProgressionController.cs:124 |
| `GET /api/districts/{districtId:int}/onboarding-kit/clubs/{clubId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | OnboardingKitController.cs:62 |
| `POST /api/districts/{districtId:int}/onboarding-kit/clubs/{clubId:int}/nudge` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | OnboardingKitController.cs:76 |
| `GET /api/mobile/participation-points` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ParticipationPointsController.cs:34 |
| `GET /api/clubs/{clubId}/past-presidents` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | PastPresidentsController.cs:30 |
| `GET /api/clubs/{clubId}/past-presidents/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | PastPresidentsController.cs:39 |
| `POST /api/clubs/{clubId}/past-presidents` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearAsync | PastPresidentsController.cs:49 |
| `PUT /api/clubs/{clubId}/past-presidents/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubRecordYearAsync, guard.ClubYearAsync | PastPresidentsController.cs:60 |
| `DELETE /api/clubs/{clubId}/past-presidents/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubRecordYearAsync | PastPresidentsController.cs:75 |
| `GET /api/clubs/{clubId}/past-presidents/search-members` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | PastPresidentsController.cs:86 |
| `GET /api/payments/collection` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: CanManageAsync | PaymentAccountsController.cs:75 |
| `PUT /api/payments/collection` | DENY | DENY | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: CanManageAsync | PaymentAccountsController.cs:91 |
| `GET /api/payments/accounts` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: CanManageAsync | PaymentAccountsController.cs:106 |
| `GET /api/payments/coverage` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: CanManageAsync | PaymentAccountsController.cs:116 |
| `POST /api/payments/accounts` | DENY | DENY | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: CanManageAsync, IsNullOrEmpty | PaymentAccountsController.cs:129 |
| `POST /api/payments/accounts/{id:int}/verify` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | PaymentAccountsController.cs:229 |
| `PUT /api/payments/accounts/{id:int}/active` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | PaymentAccountsController.cs:252 |
| `GET /api/planning/state` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | PlanningController.cs:40 |
| `GET /api/planning/me` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | PlanningController.cs:49 |
| `GET /api/planning/districts/{districtId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | PlanningController.cs:52 |
| `POST /api/planning/districts/{districtId:int}/start` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | PlanningController.cs:61 |
| `POST /api/planning/districts/{districtId:int}/appointments` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | PlanningController.cs:69 |
| `POST /api/planning/districts/{districtId:int}/invites` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | PlanningController.cs:77 |
| `DELETE /api/planning/districts/{districtId:int}/roles/{roleId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | PlanningController.cs:85 |
| `POST /api/planning/districts/{districtId:int}/cutover` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | PlanningController.cs:97 |
| `POST /api/planning/invites/accept` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PlanningController.cs:108 |
| `GET /api/clubs/{clubId}/potential-members` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | PotentialMembersController.cs:31 |
| `GET /api/clubs/{clubId}/potential-members/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | PotentialMembersController.cs:44 |
| `POST /api/clubs/{clubId}/potential-members` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearlessAsync | PotentialMembersController.cs:53 |
| `PUT /api/clubs/{clubId}/potential-members/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearlessAsync | PotentialMembersController.cs:63 |
| `DELETE /api/clubs/{clubId}/potential-members/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearlessAsync | PotentialMembersController.cs:77 |
| `POST /api/clubs/{clubId}/potential-members/{id}/convert` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | PotentialMembersController.cs:88 |
| `GET /api/private-files` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PrivateFilesController.cs:22 |
| `GET /api/clubs/{clubId:int}/profile-updates/members` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ProfileUpdatesController.cs:46 |
| `GET /api/clubs/{clubId:int}/profile-updates/requests` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ProfileUpdatesController.cs:54 |
| `POST /api/clubs/{clubId:int}/profile-updates/requests` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace | ProfileUpdatesController.cs:62 |
| `GET /api/clubs/{clubId:int}/anniversaries` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ProfileUpdatesController.cs:82 |
| `GET /api/public/profile-update/{token}` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | ProfileUpdatesController.cs:118 |
| `POST /api/public/profile-update/{token}` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | ProfileUpdatesController.cs:144 |
| `GET /api/project-classification/search` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | ProjectClassificationController.cs:35 |
| `POST /api/project-classification/suggest` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace | ProjectClassificationController.cs:66 |
| `GET /api/clubs/{clubId}/projects` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | ProjectsController.cs:33 |
| `GET /api/clubs/{clubId}/projects/{yearId}/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | ProjectsController.cs:48 |
| `POST /api/clubs/{clubId}/projects` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearForDateAsync | ProjectsController.cs:57 |
| `PUT /api/clubs/{clubId}/projects/{yearId}/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearAsync | ProjectsController.cs:82 |
| `POST /api/clubs/{clubId}/projects/{yearId}/{id}/move` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearAsync, guard.ClubYearForDateAsync | ProjectsController.cs:127 |
| `DELETE /api/clubs/{clubId}/projects/{yearId}/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearAsync | ProjectsController.cs:167 |
| `GET /api/clubs/{clubId}/projects/years` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | ProjectsController.cs:180 |
| `GET /api/clubs/{clubId}/projects/ongoing` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | ProjectsController.cs:188 |
| `POST /api/clubs/{clubId}/projects/upload` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: EnsureWithinLimit, guard.ClubYearAsync, guard.ClubYearlessAsync | ProjectsController.cs:200 |
| `POST /api/clubs/{clubId}/projects/upload-document` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearlessAsync | ProjectsController.cs:226 |
| `POST /api/clubs/{clubId}/projects/{yearId}/{id}/photos` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearAsync | ProjectsController.cs:261 |
| `DELETE /api/clubs/{clubId}/projects/{yearId}/{projectId}/photos/{photoId}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearAsync | ProjectsController.cs:272 |
| `PUT /api/clubs/{clubId}/projects/{yearId}/{projectId}/photos/{photoId}/primary` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearAsync | ProjectsController.cs:283 |
| `GET /api/public/clubs/{clubId}/projects` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | ProjectsController.cs:297 |
| `GET /api/mobile/prospect-tasks` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ProspectFollowUpController.cs:87 |
| `POST /api/mobile/prospect-tasks/{id:int}/complete` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ProspectFollowUpController.cs:90 |
| `GET /api/public/brand` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicBrandController.cs:21 |
| `GET /api/public/brand/email-logo.png` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicBrandController.cs:26 |
| `GET /api/health` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicBrandController.cs:43 |
| `GET /api/public/club-dues-approval/{token}` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicClubDuesApprovalController.cs:31 |
| `POST /api/public/club-dues-approval/{token}` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicClubDuesApprovalController.cs:60 |
| `GET /api/public/club-dues/{id}` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicClubDuesController.cs:41 |
| `POST /api/public/club-dues/{id}/pay` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicClubDuesController.cs:50 |
| `POST /api/public/club-dues/{id}/offline-payment` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicClubDuesController.cs:58 |
| `GET /api/public/club-dues/{id}/offline-accounts` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicClubDuesController.cs:68 |
| `POST /api/public/club-dues/{id}/verify-payment` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicClubDuesController.cs:77 |
| `POST /api/public/club-dues/webhook` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicClubDuesController.cs:84 |
| `GET /api/public/club-website/{token}` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicClubWebsiteController.cs:54 |
| `GET /api/public/club-website/{token}/check-subdomain` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicClubWebsiteController.cs:96 |
| `POST /api/public/club-website/{token}/create-order` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicClubWebsiteController.cs:106 |
| `POST /api/public/club-website/{token}/verify` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicClubWebsiteController.cs:129 |
| `GET /api/public/dues-approval/{token}` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicDuesApprovalController.cs:43 |
| `POST /api/public/dues-approval/{token}` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicDuesApprovalController.cs:51 |
| `GET /api/public/event-payment/{linkId}` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicEventPaymentController.cs:23 |
| `GET /api/public/event-payment/{linkId}/districts/{districtId}/clubs` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicEventPaymentController.cs:33 |
| `GET /api/public/event-payment/{linkId}/search-members` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicEventPaymentController.cs:42 |
| `POST /api/public/event-payment/{linkId}/send-otp` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicEventPaymentController.cs:53 |
| `POST /api/public/event-payment/{linkId}/verify-otp` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicEventPaymentController.cs:68 |
| `POST /api/public/event-payment/{linkId}/create-order` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicEventPaymentController.cs:83 |
| `GET /api/public/event-payment/{linkId}/verify-payment` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicEventPaymentController.cs:105 |
| `POST /api/public/event-payment/webhook` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicEventPaymentController.cs:119 |
| `GET /api/public/join/club/{clubId:int}` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicJoinController.cs:48 |
| `GET /api/public/join/district/{districtId:int}` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicJoinController.cs:57 |
| `POST /api/public/join` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicJoinController.cs:71 |
| `GET /api/public/invite/{token}` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicJoinController.cs:101 |
| `POST /api/public/invite/{token}/rsvp` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicJoinController.cs:106 |
| `GET /api/public/membership-dues/{id}` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicMembershipDuesController.cs:23 |
| `GET /api/public/membership-dues/{id}/search-members` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicMembershipDuesController.cs:35 |
| `GET /api/public/membership-dues/{id}/verify-mobile-token` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicMembershipDuesController.cs:51 |
| `GET /api/public/membership-dues/{id}/member/{memberProfileId}/status` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicMembershipDuesController.cs:69 |
| `POST /api/public/membership-dues/{id}/send-otp` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicMembershipDuesController.cs:81 |
| `POST /api/public/membership-dues/{id}/verify-otp` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicMembershipDuesController.cs:96 |
| `POST /api/public/membership-dues/{id}/pay` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicMembershipDuesController.cs:124 |
| `POST /api/public/membership-dues/{id}/offline-payment` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicMembershipDuesController.cs:142 |
| `GET /api/public/membership-dues/{id}/verify-payment` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicMembershipDuesController.cs:168 |
| `POST /api/public/membership-dues/webhook` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicMembershipDuesController.cs:182 |
| `GET /api/public/ocv-live-documents` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicOcvLiveDocumentsController.cs:91 |
| `GET /api/public/ocv-live-documents/word` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicOcvLiveDocumentsController.cs:153 |
| `POST /api/public/pay-link-request` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicPayLinkRequestController.cs:33 |
| `GET /api/public/payments/checkout/{token}` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicPaymentCheckoutController.cs:38 |
| `POST /api/public/payments/checkout/{token}/simulate` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicPaymentCheckoutController.cs:45 |
| `GET /api/public/projects/{id}` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicProjectController.cs:32 |
| `GET /api/public/projects/{id:int}/share` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicProjectShareController.cs:70 |
| `GET /api/public/projects/{id:int}/share-image.png` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicProjectShareController.cs:107 |
| `GET /api/public/project-stats/overview` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicProjectStatsController.cs:275 |
| `GET /api/public/project-stats/years` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicProjectStatsController.cs:381 |
| `GET /api/public/project-stats/states` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicProjectStatsController.cs:394 |
| `GET /api/public/project-stats/states/{state}/districts` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicProjectStatsController.cs:412 |
| `GET /api/public/project-stats/districts` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicProjectStatsController.cs:434 |
| `GET /api/public/project-stats/districts/{districtId:int}/clubs` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicProjectStatsController.cs:456 |
| `GET /api/public/project-stats/clubs/{clubId:int}/areas` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicProjectStatsController.cs:476 |
| `GET /api/public/project-stats/areas` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicProjectStatsController.cs:494 |
| `GET /api/public/project-stats/summary` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicProjectStatsController.cs:514 |
| `GET /api/public/project-stats/projects` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicProjectStatsController.cs:547 |
| `GET /api/public/project-stats/projects/{yearId:int}/{id:int}/children` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicProjectStatsController.cs:606 |
| `GET /api/public/project-stats/facets` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicProjectStatsController.cs:686 |
| `GET /api/public/wallet/{token}` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicWalletController.cs:106 |
| `GET /api/public/wallet/{token}/search` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicWalletController.cs:137 |
| `GET /api/public/wallet/{token}/entity/{entityId:int}` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicWalletController.cs:170 |
| `POST /api/public/wallet/{token}/website-token` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicWalletController.cs:188 |
| `GET /api/public/wallet/{token}/quote` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicWalletController.cs:208 |
| `POST /api/public/wallet/{token}/create-order` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicWalletController.cs:219 |
| `POST /api/public/wallet/{token}/verify` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicWalletController.cs:254 |
| `GET /api/public/website-directory/districts` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicWebsiteDirectoryController.cs:36 |
| `GET /api/public/website-directory/clubs` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PublicWebsiteDirectoryController.cs:64 |
| `GET /api/admin/push-logs/recent` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | PushLogsController.cs:31 |
| `GET /api/admin/push-logs/recipients` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsNullOrEmpty, IsSuperAdmin (Super Admin only) | PushLogsController.cs:128 |
| `GET /api/admin/push-logs/stuck` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | PushLogsController.cs:169 |
| `POST /api/admin/push-logs/send-now` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace, IsSuperAdmin (Super Admin only) | PushLogsController.cs:207 |
| `GET /api/admin/razorpay-route-accounts` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | RazorpayRouteAccountsController.cs:61 |
| `POST /api/admin/razorpay-route-accounts/send-otp` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace, IsSuperAdmin (Super Admin only) | RazorpayRouteAccountsController.cs:144 |
| `POST /api/admin/razorpay-route-accounts` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace, IsSuperAdmin (Super Admin only) | RazorpayRouteAccountsController.cs:201 |
| `PUT /api/admin/razorpay-route-accounts/{id}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace, IsSuperAdmin (Super Admin only) | RazorpayRouteAccountsController.cs:268 |
| `POST /api/admin/razorpay-route-accounts/{id}/refresh` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace, IsSuperAdmin (Super Admin only) | RazorpayRouteAccountsController.cs:308 |
| `POST /api/admin/razorpay-route-accounts/refresh-all` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace, IsSuperAdmin (Super Admin only) | RazorpayRouteAccountsController.cs:327 |
| `DELETE /api/admin/razorpay-route-accounts/{id}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | RazorpayRouteAccountsController.cs:366 |
| `GET /api/rcc-goals/report/district/{districtId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | RccGoalsReportController.cs:26 |
| `GET /api/rcc-goals/report/club/{clubId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | RccGoalsReportController.cs:34 |
| `GET /api/rcc-goals/rotary-goals` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | RccGoalsReportController.cs:43 |
| `GET /api/recipient-info/club/{clubId}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | RecipientInfoController.cs:32 |
| `GET /api/recipient-info/district/{districtId}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsDistrictDrillReachableAsync | RecipientInfoController.cs:51 |
| `GET /api/admin/reports/districts-list` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ReportsController.cs:29 |
| `GET /api/admin/reports/zones` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ReportsController.cs:45 |
| `GET /api/admin/reports/members-by-role` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ReportsController.cs:75 |
| `GET /api/admin/reports/districts` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ReportsController.cs:154 |
| `GET /api/admin/reports/district-governors` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ReportsController.cs:176 |
| `GET /api/admin/reports/clubs` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ReportsController.cs:207 |
| `GET /api/admin/reports/club-members` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ReportsController.cs:240 |
| `GET /api/admin/reports/club-leadership` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ReportsController.cs:270 |
| `GET /api/admin/reports/club-websites` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ReportsController.cs:301 |
| `GET /api/admin/reports/district-websites` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ReportsController.cs:329 |
| `GET /api/admin/reports/rotary-years` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ReportsController.cs:352 |
| `GET /api/admin/reports/designations` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ReportsController.cs:370 |
| `GET /api/admin/reports/themes` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ReportsController.cs:386 |
| `GET /api/admin/reports/module-master` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ReportsController.cs:407 |
| `GET /api/admin/reports/areas-of-focus` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ReportsController.cs:429 |
| `GET /api/admin/reports/funding` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ReportsController.cs:448 |
| `GET /api/admin/reports/international-president` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ReportsController.cs:465 |
| `GET /api/admin/reports/board-of-directors` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace, IsSuperAdmin (Super Admin only) | ReportsController.cs:492 |
| `GET /api/admin/reports/club-announcements` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ReportsController.cs:521 |
| `GET /api/admin/reports/club-upcoming-events` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ReportsController.cs:548 |
| `GET /api/admin/reports/club-attendance` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ReportsController.cs:575 |
| `GET /api/admin/reports/club-documents` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ReportsController.cs:602 |
| `GET /api/admin/reports/club-monthly-reports` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ReportsController.cs:635 |
| `GET /api/admin/reports/rotary-projects` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ReportsController.cs:664 |
| `GET /api/admin/reports/trf-contributions` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ReportsController.cs:713 |
| `GET /api/admin/reports/newsletters` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ReportsController.cs:741 |
| `GET /api/admin/reports/district-committee` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ReportsController.cs:777 |
| `GET /api/admin/reports/assistant-governors` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ReportsController.cs:811 |
| `GET /api/admin/reports/district-upcoming-events` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ReportsController.cs:839 |
| `GET /api/admin/reports/membership-dues` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ReportsController.cs:863 |
| `GET /api/admin/reports/event-payment-links` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ReportsController.cs:897 |
| `GET /api/admin/reports/district-citation` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ReportsController.cs:927 |
| `GET /api/admin/reports/members-full-details` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ReportsController.cs:957 |
| `GET /api/admin/reports/members-contact-summary` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ReportsController.cs:998 |
| `GET /api/admin/reports/mobile-app-users` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ReportsController.cs:1025 |
| `GET /api/admin/reports/members-addresses` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ReportsController.cs:1059 |
| `GET /api/admin/reports/club-weblinks` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ReportsController.cs:1103 |
| `GET /api/admin/reports/potential-members` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ReportsController.cs:1137 |
| `GET /api/admin/reports/club-mass-emails` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ReportsController.cs:1162 |
| `GET /api/admin/reports/ocv-documents` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ReportsController.cs:1192 |
| `GET /api/admin/reports/club-social-links` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ReportsController.cs:1230 |
| `GET /api/admin/ri-admin-cleanup/preview` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | RiAdminCleanupController.cs:117 |
| `POST /api/admin/ri-admin-cleanup/execute` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | RiAdminCleanupController.cs:137 |
| `GET /api/ri-codes` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | RiCodesController.cs:30 |
| `POST /api/ri-codes` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | RiCodesController.cs:39 |
| `PUT /api/ri-codes/{id:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | RiCodesController.cs:42 |
| `DELETE /api/ri-codes/{id:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | RiCodesController.cs:72 |
| `GET /api/clubs/{clubId:int}/members/{memberId:int}/ri-fields` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | RiCodesController.cs:81 |
| `PUT /api/clubs/{clubId:int}/members/{memberId:int}/ri-fields` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsValidAsync | RiCodesController.cs:95 |
| `GET /api/clubs/{clubId:int}/ri-tools/officers` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | RiDataToolsController.cs:32 |
| `GET /api/clubs/{clubId:int}/ri-tools/transfer-in` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | RiDataToolsController.cs:40 |
| `POST /api/clubs/{clubId:int}/ri-tools/transfer-in` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | RiDataToolsController.cs:50 |
| `GET /api/admin/rotary-org-manual-sync/clubs/compare` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsNullOrEmpty, IsNullOrWhiteSpace, IsSuperAdmin (Super Admin only) | RotaryOrgManualSyncController.cs:75 |
| `POST /api/admin/rotary-org-manual-sync/clubs/refresh-cache` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | RotaryOrgManualSyncController.cs:176 |
| `GET /api/admin/rotary-org-manual-sync/summary` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | RotaryOrgManualSyncController.cs:218 |
| `GET /api/admin/rotary-org-manual-sync/clubs/sync-districts` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | RotaryOrgManualSyncController.cs:307 |
| `GET /api/admin/rotary-org-manual-sync/clubs/sync-report` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | RotaryOrgManualSyncController.cs:327 |
| `POST /api/admin/rotary-org-manual-sync/clubs` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsNullOrEmpty, IsNullOrWhiteSpace, IsSuperAdmin (Super Admin only) | RotaryOrgManualSyncController.cs:480 |
| `PUT /api/admin/rotary-org-manual-sync/clubs/{clubId:int}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | RotaryOrgManualSyncController.cs:586 |
| `DELETE /api/admin/rotary-org-manual-sync/clubs/{clubId:int}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | RotaryOrgManualSyncController.cs:623 |
| `GET /api/admin/rotary-org-manual-sync/clubs/org-detail/{rotaryClubId:int}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | RotaryOrgManualSyncController.cs:676 |
| `GET /api/admin/rotary-org-manual-sync/clubs/india-detail/{clubId:int}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | RotaryOrgManualSyncController.cs:689 |
| `GET /api/admin/rotary-org-manual-sync/members/compare` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsNullOrEmpty, IsNullOrWhiteSpace, IsSuperAdmin (Super Admin only) | RotaryOrgManualSyncController.cs:753 |
| `POST /api/admin/rotary-org-manual-sync/members/refresh-cache` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsNullOrEmpty, IsNullOrWhiteSpace, IsSuperAdmin (Super Admin only) | RotaryOrgManualSyncController.cs:872 |
| `POST /api/admin/rotary-org-manual-sync/members` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsNullOrEmpty, IsSuperAdmin (Super Admin only) | RotaryOrgManualSyncController.cs:994 |
| `PUT /api/admin/rotary-org-manual-sync/members/{memberId:int}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | RotaryOrgManualSyncController.cs:1024 |
| `DELETE /api/admin/rotary-org-manual-sync/members/{memberId:int}/from-club/{clubId:int}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | RotaryOrgManualSyncController.cs:1106 |
| `GET /api/admin/rotary-org-manual-sync/members/org-detail/{rotaryMemberId:long}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | RotaryOrgManualSyncController.cs:1128 |
| `GET /api/admin/rotary-org-manual-sync/members/india-detail/{memberId:int}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | RotaryOrgManualSyncController.cs:1141 |
| `GET /api/admin/rotary-org-manual-sync/sync-exceptions` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace, IsSuperAdmin (Super Admin only) | RotaryOrgManualSyncController.cs:1191 |
| `POST /api/admin/rotary-org-manual-sync/sync-exceptions/{id:long}/resolve` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | RotaryOrgManualSyncController.cs:1273 |
| `GET /api/admin/rotary-org-manual-sync/members/district-clubs` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | RotaryOrgManualSyncController.cs:1337 |
| `GET /api/admin/rotary-org-manual-sync/members/club-org-count` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | RotaryOrgManualSyncController.cs:1363 |
| `GET /api/admin/rotary-org-manual-sync/members/club-diff` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace, IsSuperAdmin (Super Admin only) | RotaryOrgManualSyncController.cs:1407 |
| `POST /api/admin/rotary-org-manual-sync/members/soft-delete-club-links` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | RotaryOrgManualSyncController.cs:1488 |
| `POST /api/admin/rotary-org-manual-sync/members/sweep-club` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace, IsSuperAdmin (Super Admin only) | RotaryOrgManualSyncController.cs:1542 |
| `POST /api/admin/rotary-org-manual-sync/members/sweep-district` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | RotaryOrgManualSyncController.cs:1559 |
| `POST /api/admin/rotary-org-manual-sync/members/reconcile-district` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace, IsSuperAdmin (Super Admin only) | RotaryOrgManualSyncController.cs:1582 |
| `POST /api/admin/rotary-org-manual-sync/clubs/mark-synced` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace, IsSuperAdmin (Super Admin only) | RotaryOrgManualSyncController.cs:1641 |
| `GET /api/rotary-org-sync/token` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | RotaryOrgProjectSyncController.cs:39 |
| `POST /api/public/rotary-org-sync/confirm` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | RotaryOrgProjectSyncController.cs:57 |
| `POST /api/rotary-org-sync/reset` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | RotaryOrgProjectSyncController.cs:92 |
| `GET /api/settings/project-sync/clubs` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | RotaryOrgProjectSyncLogController.cs:32 |
| `GET /api/settings/project-sync/clubs/{clubId:int}/projects` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | RotaryOrgProjectSyncLogController.cs:63 |
| `GET /api/settings/project-sync/clubs/{clubId:int}/projects/{projectId:int}/history` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | RotaryOrgProjectSyncLogController.cs:142 |
| `GET /api/admin/rotary-org-sync/ping` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsNullOrEmpty, IsSuperAdmin (Super Admin only) | RotaryOrgSyncController.cs:36 |
| `POST /api/admin/rotary-org-sync/bootstrap` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | RotaryOrgSyncController.cs:82 |
| `GET /api/admin/rotary-org-sync/status/{logId:int}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | RotaryOrgSyncController.cs:98 |
| `GET /api/rotary-years` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | RotaryYearsController.cs:27 |
| `GET /api/rotary-years/current` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | RotaryYearsController.cs:34 |
| `POST /api/rotary-years/add-next` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: EnsureRotaryYearAsync, IsSuperAdmin (Super Admin only) | RotaryYearsController.cs:46 |
| `GET /api/app/route-maintenance` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | RouteMaintenanceController.cs:34 |
| `GET /api/app/route-maintenance/all` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: IsSuperAdminAsync | RouteMaintenanceController.cs:43 |
| `PUT /api/app/route-maintenance` | DENY | DENY | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace, IsSuperAdminAsync | RouteMaintenanceController.cs:55 |
| `POST /api/clubs/{clubId:int}/speakers/{speakerId:int}/share-to-bureau` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | SpeakerBureauController.cs:120 |
| `GET /api/mobile/meeting-duties` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | SpeakersController.cs:81 |
| `GET /api/public/club/{clubId:int}/speakers` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | SpeakersController.cs:85 |
| `POST /api/public/payments/stripe/webhook` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | StripeWebhookController.cs:38 |
| `GET /api/clubs/{clubId}/sub-groups` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | SubGroupsController.cs:28 |
| `GET /api/clubs/{clubId}/sub-groups/{subGroupId}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | SubGroupsController.cs:37 |
| `POST /api/clubs/{clubId}/sub-groups` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearAsync | SubGroupsController.cs:62 |
| `PUT /api/clubs/{clubId}/sub-groups/{subGroupId}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubRecordYearAsync, guard.ClubYearAsync | SubGroupsController.cs:74 |
| `DELETE /api/clubs/{clubId}/sub-groups/{subGroupId}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubRecordYearAsync | SubGroupsController.cs:90 |
| `GET /api/clubs/{clubId}/sub-groups/club-members` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | SubGroupsController.cs:101 |
| `GET /api/clubs/{clubId}/sub-groups/available-years` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | SubGroupsController.cs:109 |
| `GET /api/subscriptions/club/{clubId:int}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | SubscriptionsController.cs:31 |
| `GET /api/subscriptions/district/{districtId:int}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsDistrictBuyerAsync, IsSuperAdmin (Super Admin only) | SubscriptionsController.cs:54 |
| `POST /api/subscriptions/orders` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | SubscriptionsController.cs:83 |
| `GET /api/subscriptions/orders/{orderId:long}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | SubscriptionsController.cs:96 |
| `GET /api/subscriptions/prices` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | SubscriptionsController.cs:103 |
| `PUT /api/subscriptions/prices/{kind}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | SubscriptionsController.cs:109 |
| `POST /api/subscriptions/activate-offline` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | SubscriptionsController.cs:120 |
| `GET /api/subscriptions/club/{clubId:int}/executives` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | SubscriptionsController.cs:129 |
| `POST /api/subscriptions/run-daily` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | SubscriptionsController.cs:153 |
| `GET /api/admin/super-admins` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | SuperAdminController.cs:55 |
| `GET /api/admin/super-admins/search-members` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | SuperAdminController.cs:92 |
| `POST /api/admin/super-admins/send-otp` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace, IsSuperAdmin (Super Admin only) | SuperAdminController.cs:141 |
| `POST /api/admin/super-admins/verify-otp` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace, IsSuperAdmin (Super Admin only) | SuperAdminController.cs:247 |
| `GET /api/clubs/{clubId:int}/surveys/sub-groups` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | SurveysController.cs:48 |
| `GET /api/mobile/surveys` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | SurveysController.cs:115 |
| `GET /api/mobile/surveys/{id:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | SurveysController.cs:118 |
| `POST /api/mobile/surveys/{id:int}/responses` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | SurveysController.cs:122 |
| `GET /api/mobile/surveys/{id:int}/results` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | SurveysController.cs:129 |
| `GET /api/districts/{districtId:int}/targets` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | TargetDashboardController.cs:24 |
| `GET /api/clubs/{clubId:int}/targets` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | TargetDashboardController.cs:28 |
| `GET /api/districts/{districtId:int}/targets/proposals` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | TargetProposalsController.cs:39 |
| `PUT /api/districts/{districtId:int}/targets/proposals` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | TargetProposalsController.cs:50 |
| `GET /api/clubs/{clubId:int}/targets/proposals` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | TargetProposalsController.cs:75 |
| `POST /api/clubs/{clubId:int}/targets/proposals/{id:int}/accept` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | TargetProposalsController.cs:85 |
| `POST /api/clubs/{clubId:int}/targets/proposals/{id:int}/counter` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | TargetProposalsController.cs:88 |
| `POST /api/tenants/renewals/run` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | TenantsController.cs:38 |
| `GET /api/editions` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | TenantsController.cs:47 |
| `PUT /api/editions/{code}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | TenantsController.cs:59 |
| `GET /api/tenants` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | TenantsController.cs:107 |
| `GET /api/tenants/{districtId:int}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | TenantsController.cs:115 |
| `PUT /api/tenants/{districtId:int}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | TenantsController.cs:132 |
| `POST /api/tenants/{districtId:int}/apply-edition` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | TenantsController.cs:180 |
| `POST /api/tenants/{districtId:int}/trial` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | TenantsController.cs:240 |
| `POST /api/tenants/{districtId:int}/convert-trial` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | TenantsController.cs:258 |
| `GET /api/tenants/{districtId:int}/state` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | TenantsController.cs:273 |
| `GET /api/themes` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | ThemesController.cs:27 |
| `POST /api/themes` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ThemesController.cs:34 |
| `PUT /api/themes/{id}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ThemesController.cs:44 |
| `DELETE /api/themes/{id}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ThemesController.cs:54 |
| `POST /api/themes/upload` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: EnsureWithinLimit, IsSuperAdmin (Super Admin only) | ThemesController.cs:64 |
| `GET /api/time-zone` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | TimeZoneController.cs:24 |
| `GET /api/training-appointments/availability` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanActForClubAsync, HasActiveWebsiteAsync | TrainingAppointmentController.cs:46 |
| `POST /api/training-appointments/book` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: CanActForClubAsync | TrainingAppointmentController.cs:55 |
| `GET /api/training-appointments/mine` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanActForClubAsync | TrainingAppointmentController.cs:64 |
| `POST /api/training-appointments/{id:long}/reschedule` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanActForClubAsync | TrainingAppointmentController.cs:71 |
| `GET /api/admin/training-appointments` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | TrainingAppointmentController.cs:83 |
| `GET /api/admin/training-availability` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | TrainingAppointmentController.cs:92 |
| `PUT /api/admin/training-availability/week` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | TrainingAppointmentController.cs:99 |
| `POST /api/admin/training-availability/overrides` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | TrainingAppointmentController.cs:112 |
| `DELETE /api/admin/training-availability/overrides/{id:int}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | TrainingAppointmentController.cs:124 |
| `GET /api/clubs/{clubId}/trf/funds` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | TrfContributionsController.cs:31 |
| `POST /api/clubs/{clubId}/trf/settings/funds` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearlessAsync | TrfContributionsController.cs:39 |
| `PUT /api/clubs/{clubId}/trf/settings/funds/{fundId}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | TrfContributionsController.cs:52 |
| `DELETE /api/clubs/{clubId}/trf/settings/funds/{fundId}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | TrfContributionsController.cs:62 |
| `GET /api/clubs/{clubId}/trf` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | TrfContributionsController.cs:74 |
| `POST /api/clubs/{clubId}/trf` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearAsync | TrfContributionsController.cs:82 |
| `PUT /api/clubs/{clubId}/trf/{trfId}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubRecordYearAsync | TrfContributionsController.cs:92 |
| `DELETE /api/clubs/{clubId}/trf/{trfId}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubRecordYearAsync | TrfContributionsController.cs:106 |
| `GET /api/clubs/{clubId}/trf/year-total` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | TrfContributionsController.cs:119 |
| `GET /api/clubs/{clubId}/trf/month-total` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | TrfContributionsController.cs:127 |
| `GET /api/clubs/{clubId}/trf/by-month` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | TrfContributionsController.cs:135 |
| `GET /api/clubs/{clubId}/upcoming-events` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | UpcomingEventsController.cs:28 |
| `GET /api/clubs/{clubId}/upcoming-events/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | UpcomingEventsController.cs:37 |
| `POST /api/clubs/{clubId}/upcoming-events` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearlessAsync | UpcomingEventsController.cs:46 |
| `PUT /api/clubs/{clubId}/upcoming-events/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearlessAsync | UpcomingEventsController.cs:58 |
| `DELETE /api/clubs/{clubId}/upcoming-events/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearlessAsync | UpcomingEventsController.cs:70 |
| `POST /api/clubs/{clubId}/upcoming-events/upload` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearlessAsync | UpcomingEventsController.cs:81 |
| `GET /api/mobile/volunteers/my-signups` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | VolunteerExtrasController.cs:72 |
| `GET /api/mobile/volunteers` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | VolunteersController.cs:91 |
| `POST /api/mobile/volunteers/slots/{slotId:int}/signup` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsActiveMemberAsync | VolunteersController.cs:94 |
| `DELETE /api/mobile/volunteers/slots/{slotId:int}/signup` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | VolunteersController.cs:104 |
| `GET /api/public/volunteers/{token}` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | VolunteersController.cs:111 |
| `POST /api/public/volunteers/{token}/signup` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | VolunteersController.cs:117 |
| `GET /api/wallet/quote` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | WalletController.cs:68 |
| `POST /api/wallet/create-order` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | WalletController.cs:72 |
| `POST /api/wallet/verify` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | WalletController.cs:84 |
| `POST /api/wallet/webhook` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | WalletController.cs:98 |
| `GET /api/admin/wallet/districts` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace, IsSuperAdmin (Super Admin only) | WalletLinksController.cs:49 |
| `GET /api/admin/wallet/club-balances` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | WalletLinksController.cs:87 |
| `GET /api/admin/wallet/credit-entries` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | WalletLinksController.cs:125 |
| `GET /api/admin/wallet/reports/club-website` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | WalletLinksController.cs:141 |
| `GET /api/admin/wallet/reports/email` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | WalletLinksController.cs:146 |
| `GET /api/admin/wallet/reports/district-email` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | WalletLinksController.cs:151 |
| `GET /api/clubs/{clubId}/weblinks` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | WeblinksController.cs:32 |
| `GET /api/clubs/{clubId}/weblinks/tree` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsClubDrillReachableAsync | WeblinksController.cs:42 |
| `POST /api/clubs/{clubId}/weblinks` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearlessAsync | WeblinksController.cs:52 |
| `PUT /api/clubs/{clubId}/weblinks/{weblinkId}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | WeblinksController.cs:106 |
| `DELETE /api/clubs/{clubId}/weblinks/{weblinkId}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearlessAsync | WeblinksController.cs:158 |
| `PUT /api/clubs/{clubId}/weblinks/{weblinkId}/toggle-active` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: guard.ClubYearlessAsync | WeblinksController.cs:171 |
| `GET /api/{scopes:regex(^(clubs|districts)$)}/{scopeId:int}/website-api/keys` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | WebsiteApiKeysController.cs:35 |
| `POST /api/{scopes:regex(^(clubs|districts)$)}/{scopeId:int}/website-api/keys` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | WebsiteApiKeysController.cs:42 |
| `DELETE /api/{scopes:regex(^(clubs|districts)$)}/{scopeId:int}/website-api/keys/{keyId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | WebsiteApiKeysController.cs:56 |
| `GET /api/{scopes:regex(^(clubs|districts)$)}/{scopeId:int}/website-api/documents` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | WebsiteApiKeysController.cs:65 |
| `PUT /api/{scopes:regex(^(clubs|districts)$)}/{scopeId:int}/website-api/documents/{documentId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | WebsiteApiKeysController.cs:72 |
| `GET /api/website-billing/quote` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanBuyWebsiteAsync | WebsiteBillingController.cs:49 |
| `GET /api/website-billing/check-subdomain` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: CheckSubdomain, CheckSubdomainAsync, IsSuperAdmin (Super Admin only) | WebsiteBillingController.cs:57 |
| `POST /api/website-billing/create-order` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: CanBuyWebsiteAsync | WebsiteBillingController.cs:64 |
| `POST /api/website-billing/verify` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: CanBuyWebsiteAsync | WebsiteBillingController.cs:75 |
| `GET /api/website-billing/order-status/{orderId:long}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanBuyWebsiteAsync | WebsiteBillingController.cs:87 |
| `GET /api/website-billing/latest-order` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanBuyWebsiteAsync | WebsiteBillingController.cs:97 |
| `POST /api/website-billing/webhook` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | WebsiteBillingController.cs:106 |
| `GET /api/public/connector/v1/site` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | WebsiteConnectorController.cs:28 |
| `GET /api/public/connector/v1/events` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | WebsiteConnectorController.cs:32 |
| `GET /api/public/connector/v1/officers` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | WebsiteConnectorController.cs:36 |
| `GET /api/public/connector/v1/news` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | WebsiteConnectorController.cs:40 |
| `GET /api/public/connector/v1/projects` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | WebsiteConnectorController.cs:44 |
| `GET /api/public/connector/v1/directory` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | WebsiteConnectorController.cs:48 |
| `GET /api/public/connector/v1/documents` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | WebsiteConnectorController.cs:52 |
| `GET /api/website-data-modules` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | WebsiteDataModulesController.cs:22 |
| `POST /api/website-data-modules` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | WebsiteDataModulesController.cs:29 |
| `PUT /api/website-data-modules/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | WebsiteDataModulesController.cs:36 |
| `DELETE /api/website-data-modules/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | WebsiteDataModulesController.cs:43 |
| `PUT /api/website-data-modules/reorder` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | WebsiteDataModulesController.cs:50 |
| `GET /api/{scope:regex(^(clubs|districts)$)}/{ownerId:int}/website-extras` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | WebsiteExtrasController.cs:27 |
| `PUT /api/{scope:regex(^(clubs|districts)$)}/{ownerId:int}/website-extras` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | WebsiteExtrasController.cs:30 |
| `GET /api/{scope:regex(^(clubs|districts)$)}/{ownerId:int}/website-extras/qr` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: IsSafePath | WebsiteExtrasController.cs:38 |
| `GET /api/public/website-extras/{scope:regex(^(club|district)$)}/{ownerId:int}` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | WebsiteExtrasController.cs:66 |
| `GET /api/public/website-extras/club/{clubId:int}/search` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | WebsiteExtrasController.cs:70 |
| `GET /api/public/website-extras/club/{clubId:int}/sitemap` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | WebsiteExtrasController.cs:74 |
| `GET /api/public/website-extras/sitemap-xml` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | WebsiteExtrasController.cs:83 |
| `GET /api/public/website-extras/robots-txt` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | WebsiteExtrasController.cs:93 |
| `GET /api/{scope:regex(^(clubs|districts)$)}/{ownerId:int}/website-languages` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | WebsiteLanguagesController.cs:27 |
| `PUT /api/{scope:regex(^(clubs|districts)$)}/{ownerId:int}/website-languages` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | WebsiteLanguagesController.cs:31 |
| `GET /api/{scope:regex(^(clubs|districts)$)}/{ownerId:int}/website-languages/{language}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | WebsiteLanguagesController.cs:38 |
| `PUT /api/{scope:regex(^(clubs|districts)$)}/{ownerId:int}/website-languages/{language}/{type}/{itemId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | WebsiteLanguagesController.cs:45 |
| `DELETE /api/{scope:regex(^(clubs|districts)$)}/{ownerId:int}/website-languages/{language}/{type}/{itemId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | WebsiteLanguagesController.cs:53 |
| `GET /api/public/website-languages/{scope:regex(^(club|district)$)}/{ownerId:int}` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | WebsiteLanguagesController.cs:74 |
| `GET /api/{scope:regex(^(clubs|districts)$)}/{ownerId:int}/website-pages` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | WebsitePagesController.cs:85 |
| `GET /api/{scope:regex(^(clubs|districts)$)}/{ownerId:int}/website-pages/{id:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | WebsitePagesController.cs:93 |
| `POST /api/{scope:regex(^(clubs|districts)$)}/{ownerId:int}/website-pages` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | WebsitePagesController.cs:102 |
| `PUT /api/{scope:regex(^(clubs|districts)$)}/{ownerId:int}/website-pages/{id:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | WebsitePagesController.cs:114 |
| `POST /api/{scope:regex(^(clubs|districts)$)}/{ownerId:int}/website-pages/{id:int}/publish` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | WebsitePagesController.cs:135 |
| `POST /api/{scope:regex(^(clubs|districts)$)}/{ownerId:int}/website-pages/{id:int}/unpublish` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | WebsitePagesController.cs:139 |
| `DELETE /api/{scope:regex(^(clubs|districts)$)}/{ownerId:int}/website-pages/{id:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | WebsitePagesController.cs:151 |
| `GET /api/{scope:regex(^(clubs|districts)$)}/{ownerId:int}/website-media` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | WebsitePagesController.cs:163 |
| `GET /api/{scope:regex(^(clubs|districts)$)}/{ownerId:int}/website-media/{id:int}/link` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | WebsitePagesController.cs:174 |
| `POST /api/{scope:regex(^(clubs|districts)$)}/{ownerId:int}/website-media` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | WebsitePagesController.cs:185 |
| `DELETE /api/{scope:regex(^(clubs|districts)$)}/{ownerId:int}/website-media/{id:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | WebsitePagesController.cs:215 |
| `POST /api/public/website-session/club/{clubId:int}` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | WebsitePagesController.cs:233 |
| `GET /api/public/website-session/club/{clubId:int}` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | WebsitePagesController.cs:247 |
| `GET /api/public/website-files/{id:int}` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | WebsitePagesController.cs:259 |
| `GET /api/public/website-pages/{owner:regex(^(club|district)$)}/{ownerId:int}/{slug}` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | WebsitePagesController.cs:276 |
| `POST /api/mobile/auth/web-sso-token` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: EnsureTableAsync | WebSsoController.cs:49 |
| `POST /api/auth/sso-exchange` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | WebSsoController.cs:75 |
| `GET /api/rollover/{scope}/{scopeId:int}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | YearRolloverController.cs:45 |
| `POST /api/rollover/{scope}/{scopeId:int}/apply` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | YearRolloverController.cs:52 |
| `POST /api/rollover/runs/{runId:int}/undo` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] + guards: CanRunAsync | YearRolloverController.cs:65 |
| `GET /api/settings/year-rule` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | YearRuleSettingsController.cs:88 |
| `GET /api/settings/year-rule/effective` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin, guard.ResolveClubAsync, guard.ResolveDistrictAsync (Su | YearRuleSettingsController.cs:131 |
| `PUT /api/settings/year-rule/global` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin, guard.SetAsync (Super Admin only) | YearRuleSettingsController.cs:148 |
| `PUT /api/settings/year-rule/district/{districtId:int}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin, guard.SetAsync (Super Admin only) | YearRuleSettingsController.cs:164 |
| `DELETE /api/settings/year-rule/district/{districtId:int}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin, guard.ClearAsync (Super Admin only) | YearRuleSettingsController.cs:179 |
| `PUT /api/settings/year-rule/club/{clubId:int}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin, guard.SetAsync (Super Admin only) | YearRuleSettingsController.cs:188 |
| `DELETE /api/settings/year-rule/club/{clubId:int}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin, guard.ClearAsync (Super Admin only) | YearRuleSettingsController.cs:206 |
| `GET /api/settings/year-rule/messages` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace, IsSuperAdmin (Super Admin only) | YearRuleSettingsController.cs:260 |
| `PUT /api/settings/year-rule/messages` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsNullOrWhiteSpace, IsSuperAdmin (Super Admin only) | YearRuleSettingsController.cs:303 |
| `GET /api/settings/year-rule/preflight` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | YearRuleSettingsController.cs:372 |
| `GET /api/youth/years` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | YouthController.cs:43 |
| `GET /api/youth/me` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | YouthController.cs:47 |
| `GET /api/Zones` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ZonesController.cs:23 |
| `GET /api/Zones/{id}` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | ZonesController.cs:36 |
| `POST /api/Zones` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ZonesController.cs:45 |
| `PUT /api/Zones/{id}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ZonesController.cs:63 |
| `DELETE /api/Zones/{id}` | DENY | DENY | DENY | DENY | DENY | ALLOW | [Authorize] + guards: IsSuperAdmin (Super Admin only) | ZonesController.cs:85 |
| `GET /api/privacy/consent` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | PrivacyController.cs:49 |
| `POST /api/privacy/consent` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | PrivacyController.cs:52 |
| `POST /api/privacy/consent/withdraw` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | PrivacyController.cs:60 |
| `GET /api/privacy/requests` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | PrivacyController.cs:63 |
| `POST /api/privacy/members/{memberId:int}/export` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | PrivacyController.cs:70 |
| `POST /api/privacy/members/{memberId:int}/erase` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | PrivacyController.cs:73 |
| `POST /api/privacy/me/erase-request` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | PrivacyController.cs:79 |
| `GET /api/privacy/me/erase-request` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | PrivacyController.cs:85 |
| `GET /api/privacy/members/{memberId:int}/erase-preview` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | PrivacyController.cs:91 |
| `GET /api/privacy/clubs/{clubId:int}/former-members` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | PrivacyController.cs:95 |
| `POST /api/privacy/requests/{requestId:int}/approve` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | PrivacyController.cs:98 |
| `POST /api/privacy/requests/{requestId:int}/reject` | DENY | SCOPED | SCOPED | SCOPED | SCOPED | ALLOW | [Authorize] | PrivacyController.cs:101 |
| `GET /api/privacy/registry/unlisted` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | PrivacyController.cs:105 |
| `POST /api/privacy/retention/run` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] | PrivacyController.cs:113 |
| `GET /api/privacy/exports/{guid}` | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | AllowAnonymous / no [Authorize] | PrivacyController.cs:122 |
| `PUT /api/members/me/language` | DENY | ALLOW | ALLOW | ALLOW | ALLOW | ALLOW | [Authorize] + guards: IsMatch | PrivacyController.cs:142 |
