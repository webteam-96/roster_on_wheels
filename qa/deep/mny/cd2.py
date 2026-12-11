"""District dues: rows corrected after the hand re-check of cd1.py (no browser; evidence is the cd1 output in _cd.txt and SQL).
usage: python cd2.py"""
from common import *

remove_ids([f"DEEP-MNY-CDU-{n:02d}" for n in (15, 16, 17, 18, 19, 20, 23, 24, 25, 26, 28, 32) + tuple(range(40, 60))])
A = "/api/club-dues"
n = [39]


def add(feature, category, route, role, steps, expected, status, actual, sev="", notes=""):
    n[0] += 1
    R.add(case_id=f"DEEP-MNY-CDU-{n[0]:02d}", module="club-dues", feature=feature, route=route, role=role, category=category, steps=steps, test_data="", expected=expected, actual=actual,
          status=status, severity=sev, api_calls="see steps", screenshot="", notes=notes)


row = " | ".join(sql("select pk_club_dues_club_id id, fk_club_id c, PerMemberRate r, OfflinePerMemberRate ofr, MemberCountCached n from club_dues_clubs where fk_club_dues_id=15").split("\n")[3:5])
add("Edit one club's rate to 12.50; amounts follow", "functional", f"PUT {A}/[id]/clubs/[id]/rate", "super_admin", "Super Admin: rate of QA_TEST_ Club A set to 12.50 (the rate dialog's request); read SQL and the plan report",
    "SQL rate 12.50; report shows Club A 3 members x 12.50 = 37.50, Club B 10.00", "PASS", f"HTTP 200; SQL: {row}; report JSON: Club A perMemberRate 12.5, memberCount 3, offlineAmount 37.5; district page: Pending (Offline) $47.5 = 37.5 + 10")
add("Clubs page for a plan in a district that is not synced from Rotary.org", "functional", "/settings/club-dues/[id]/clubs", "super_admin", "Super Admin > District Dues > Clubs of the QA plan; tick 'Include non-synced clubs'",
    "The two billed clubs are listed (the API bills them: 47.50)", "FAIL", "With the box ticked the table still says 'No clubs match these filters' and the cards read 0 / 0, while the district admin page and the report bill both clubs (4 members, $47.5). The district page says each club 'has no members to bill: sync this club first' and in the same view totals $47.5 to bill.", "Medium",
    "Seen on the QA district only (no Rotary.org sync there); numbers on the two screens disagree.")
add("Officer pays the district dues offline; district approves / rejects", "functional", "/club-admin-dashboard/club-dues", "club_admin", "Signed in as the club admin of QA_TEST_ Club A; open District Dues and submit an offline payment",
    "Officer sees 37.50 due, submits; district admin approves or rejects", "BLOCKED", "HTTP 403 'Only the Club President, Secretary or Treasurer can pay district dues.' The page shows 'No district dues to pay'.",
    notes="No QA account holds President / Secretary / Treasurer of a QA club, and giving one that post means changing a test login's roles. Approve, reject, 'reject needs a reason' and 'approved cannot be rejected' were therefore not reached. The district-recorded offline payment (CDU-27) did work.")
add("Export of the plan", "functional", f"{A}/[id]/export", "super_admin", "Super Admin > District Dues > Clubs > Export (hand re-check); the same call as the district admin of that district",
    "An Excel file downloads", "PASS", "Super Admin: HTTP 200, 6817 bytes, real .xlsx. District admin of the same district gets 403 'Access denied.' for this call; their page offers Report instead of Export, so this is by design as far as the screens show.")
add("Delete a district dues plan", "functional", f"DELETE {A}/[id]", "super_admin", "Super Admin: deactivate the QA plan, then Delete (row menu 'Delete (deactivate first)' -> the same DELETE call). Repeated by hand for plans 11, 12 and 15",
    "Plan deleted (isdeleted=1), or a clear refusal", "FAIL", "HTTP 500 'Something went wrong. Please try again.' every time. Cause seen in the data: unique key uk_club_dues_district_year is (fk_district_id, RotaryYear, isdeleted), so once ONE plan of a district + year has been deleted, no later plan of that district + year can ever be deleted (the first five QA plans deleted fine, their replacements for the same years cannot). Delete also does not look at payments: plan 15 has an approved payment.", "High",
    "Leftover because of this bug: QA plans 11-15 in district QA_TEST_9901, all switched off, plus payment 2 (10.00, QA_TEST_ Club B).")
print("done")
