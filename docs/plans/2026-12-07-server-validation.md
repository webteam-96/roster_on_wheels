# 2026-12-07 Server-side input validation (follow-up to the 5 Dec pen test)

Status: two passes done, uncommitted. `dotnet test`: 1154 passed, 4 skipped, 0 failed (was ~1025 + the 5 Dec tests).

## What changed

### 1. Global backstop (every write endpoint)
`row/api/Program.cs` exception middleware + new `row/api/Services/DbInputErrors.cs`: a MySQL strict-mode input
error now answers **400 `{ message }`** (the existing envelope) instead of 500:
- 1406 Data too long -> "A value is too long (column)."
- 1048 Column cannot be null -> "A required value is missing (column)."
- 1264 Out of range -> "A number is out of range (column)."
- 1366 / 1292 Wrong value -> "A value is not valid (column)."
Covers column lengths and numeric overflow on every endpoint, including the ~350 body types without DTO rules yet.
Only works when the server's MySQL runs in strict mode (MySQL 8 default); otherwise MySQL truncates silently as before.

### 2. Shared attributes: `row/api/DTOs/InputRules.cs`
- `[OptionalEmail]`: blank or one email (built-in `[EmailAddress]` refuses "", which optional fields send).
- `[SafeLink]`: blank, scheme-less ("www.x.org", "/page"), or http/https/mailto/tel. Refuses `javascript:`, `data:` etc.
  (whitespace inside the scheme stripped first). Not "must be absolute http": saved data has scheme-less links.
- `[OneOf(...)]`: written for enum fields, not used yet (no field had a confirmed value list; see "Not added").

### 3. DTO rules (max length = DB column in `database/schema.sql`; required = form requires it and column NOT NULL)
| DTO (create + update) | Rules |
|---|---|
| PotentialMember | Name req ≤200; Email optional-email ≤200; Mobile ≤20; Reference ≤500; Notes ≤2000 |
| BoardDirector | NonMember name ≤200, mobile ≤20, email optional-email ≤200; DesignationId ≥1; YearId ≥1 |
| Designation (BOD) | DesignationName req ≤100 |
| ClubBanner | BannerImagePath req ≤500; Description ≤500; LinkUrl SafeLink |
| ClubAdvertisement | AdvertisementImagePath req ≤500; DocumentPath ≤500; Description ≤500 |
| ClubContactDetail | Email optional-email ≤200; Phone ≤20 |
| ClubSocialLink | Platform req ≤50; LinkUrl req ≤500 SafeLink |
| ClubMenu / ClubSubMenu | name req ≤200; LinkType ≤20; LinkValue ≤500 (req on sub-menu, as the service already did) |
| SubGroup | GroupName req ≤300 |
| Zone | ZoneName req ≤100 |
| CreateMassEmail (club + district) | FromName req ≤200; Subject req ≤500 (all 3 compose forms require both); ReplyName ≤200; ReplyEmail optional-email ≤200. ResendNonOpeners.Subject ≤500 |
| Project (club) | Title req ≤50; Description ≤1000; Location/OngoingGroupTitle/CoHost/CSR ≤200; OtherAreaOfFocus ≤100; GG number ≤50; host/partner ≤500; cost + GG/CSR amounts 0..decimal(15,2); counts (beneficiaries, man hours, rotarians, rotaractors, RCC, attendance) ≥0; attendance % 0..100 |
| TrfFund | FundName req ≤200 |
| TrfContribution | DonorName req ≤200; AmountUSD 0..decimal(15,2); FundId ≥1; OtherFundName ≤200 |
| Funding | Name req ≤200 |
| Weblink | Title req ≤300; LinkType ≤20; LinkUrl / YoutubeUrl ≤1000 SafeLink; ButtonText ≤100 |
| CreateMember / UpdateMember | MemberName req ≤200; EmailId optional-email ≤200; mobiles ≤20; BloodGroup ≤10; Gender ≤20; Language ≤50; 6 social/website links ≤300 SafeLink; RotaryId ≤50; DonorRecognition ≤200; photo paths ≤500 |
| FamilyMemberDto (nested in member) | Name ≤200; Relation ≤100; BloodGroup ≤10; Phone ≤20; Email optional-email ≤200; Photo ≤500 |
| MemberAddressDto (nested in member) | AddressType ≤20; Phone ≤20; State/City/PinCode ≤100; BusinessName ≤300; BusinessEmail optional-email ≤200; Keywords ≤500 |
| Greeting settings (club + district) | greetings ≤700; email From/Subject ≤200 |
| Event masters | TshirtSize ≤100 req; FoodPreference ≤100 req; Designation ≤200 req; Registration name ≤200 req, Amount 0..decimal(12,2) |
| District inline DTOs (`DistrictModulesController.cs`) | Banner / Advertisement image req ≤500, doc ≤500, desc ≤500, LinkUrl SafeLink; SocialLink platform req ≤50, url req ≤500 SafeLink; Menu / SubMenu name req ≤200, type ≤20, value ≤500; ContactDetail email optional-email ≤200, phone ≤20; Project / Event Title req; CommitteeMember name ≤200, mobile ≤20, email optional-email ≤200, designation/club name ≤300; CommitteeGroup / SubGroup name req ≤300 |

5 Dec (unchanged): announcements, documents, newsletters, upcoming events.

### 4. Batch 2 (7 Dec, second pass)
| DTO | Rules |
|---|---|
| PostGoalComment / PostGoalDirectMessage / PostGoalGroupMessage | CommentText req ≤4000 (the direct-message service limit; columns are TEXT) |
| ManualDeductDto (credits) | Count ≥1; Reason req (service already clips to 450) |
| Citation (`DistrictModulesController`) | Category name req ≤300; manual criteria name req ≤500; sub-criteria title ≤500, answer type ≤20; option text ≤500; auto sub-item type ≤50, name ≤300; club manual entry answer ≤500 |
| Disha (`DishaAwardsController`, `GoalFlowController`) | Category name req ≤300; answers ≤2000; Disha question category ≤150, text ≤500, answer type ≤20, sub-item type ≤50 / name ≤255, risao key ≤40 (sizes from `DatabaseInitializer.GoalFlow.cs`) |
| Module category / Module (SA) | CategoryName req ≤100; ModuleName req ≤100; ModuleKey req ≤50; ModuleLevel req, `[OneOf("District","Club","Both")]` (the `module_master.ModuleLevel` DB enum); icon class ≤100, icon path ≤200, description ≤255, route ≤200 |
| Theme (SA) | ThemeName req ≤100; image path ≤500 |
| District create/update (SA) + currency | DistrictNumber req ≤50; logo ≤500; Country ≤100; DefaultCurrency ≤5; Timezone ≤64 |
| Club create/update | ClubName req ≤300; ClubRotaryId ≤50 (not required: saved clubs have none); Timezone ≤100; logo ≤500; ClubWebsite ≤500 SafeLink; MeetingDay ≤20; Country/State/City ≤100; Pincode ≤20; Latitude -90..90; Longitude -180..180 |
| Area of focus (SA) | Name req ≤200; image ≤500 |
| Website data module (SA) | ModuleName req ≤100; ModuleKey req ≤50; IconClass ≤50 |

Checked in batch 2 and already validated in code (no rule added): club accounts (journal, quick entry, reverse,
budget, vendors, statement lines: `ClubLedger.Validate` + `AccountsException` -> 400), credit management (count,
reason), grants (all 11 DTOs: title, amounts, lines, comments, payments in `GrantService`), planning (roles, members,
tokens; `ArgumentException` -> 400 in the controller), goal entries / monthly / target split (`GoalSettingService`),
all InvoicesController inline bodies (`DuesInvoiceService` / `DuesInvoiceMath`: dates, lines, amounts, method, notes,
products, meals), website billing, help centre, comms, mass email compose, past presidents, prospect follow-up,
training appointments, OCV, member flex, member map.

Batch 2 tests: same file, `An_empty_body_is_refused_batch2` (15 DTOs), `Complete_records_are_accepted_batch2`,
`Bad_values_are_refused_batch2`. `dotnet test`: 1154 passed, 4 skipped, 0 failed.

Tests: `row/api.Tests/ServerValidationTests.cs` (SafeLink / OptionalEmail cases, empty body refused for 28 DTOs,
complete records accepted, too long / negative / bad percentage / bad email / script link refused).

## Checked, already validated in code (no DTO rule added)
Public join + RSVP (`ContactRules`), bulletin signup, volunteer sheets + public signup, surveys (`SurveyRules`),
youth (`YouthRules`), job board, service hours + contributions, speaker bureau, event payment links, club / membership
dues, chat, district projects + events lengths (`ProjectText`), attendance (DataAnnotations since 4 Dec), auth DTOs.

## Not added, and why
- Enum lists (menu LinkType, social Platform, project ProjectType, weblink LinkType): no confirmed value list in the
  API; a guessed list could refuse saved data. `[OneOf]` is ready when the lists are confirmed.
- Required on optional-looking NOT NULL columns (club contact email/phone, committee member name when a member is
  picked): the forms allow blank and the service stores "".
- "Not in the past" date rules: would block editing older records (same call as 5 Dec).
- Stripe / Razorpay / Cashfree webhook bodies: signature-verified, left alone.
- `ClubAbout.Content`, mass email body, member introduction: longtext/text, no useful limit.

## Remaining
The DB backstop covers column lengths and numeric overflow on every body (live MySQL runs STRICT_TRANS_TABLES,
checked by the coordinator). Not annotated and not checked one by one: tenant edition (`UpdateEditionDto`, no
schema column found), custom report definitions (2 service checks), club about content (longtext), reorder /
toggle bodies (ids and bools only), and the remaining inline request records in Super Admin controllers
(`ClubWebsites`, `DistrictWebsites`, `Subscriptions`, `RotaryOrg*` sync). Club `ActiveTo >= ActiveFrom` and meeting
`To >= From` not added (would need a check that saved clubs satisfy them).
