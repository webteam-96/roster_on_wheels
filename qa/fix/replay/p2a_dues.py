"""Priority 2a: membership dues, one normal create + edit + delete as club admin of ROW Test Club (31753). Local API only."""
import lib, json
from lib import call, rec, sql, short
t = lib.tokens(); ca = t["CA"]
print("existing:", sql("select pk_membership_dues_id,RotaryYear,Purpose,isdeleted from membership_dues where fk_club_id=31753"))
print("years:", sql("select pk_year_id,YearLabel from rotary_year_master where coalesce(isdeleted,0)=0 order by pk_year_id desc limit 4").replace("\n", " | "))
def form(year, purpose, annual="120"):
    f = {"fkDistrictId": "1", "fkClubId": "31753", "rotaryYear": year, "purpose": purpose, "purposeDescription": "QA_TEST_ replay", "modeOfPayment": "2", "isShowBankInReceipt": "false",
         "offlineBankName": "", "offlineAccountNumber": "", "offlineIfscCode": "", "isFees1": "true", "fees1Text": "Annual", "isFees2": "false", "fees2Text": "", "isFees3": "false", "fees3Text": "",
         "defaultCategoryType": "Annual", "defaultAnnualAmount": annual, "defaultSemi1Amount": "0", "defaultSemi2Amount": "0", "onlineSurchargePercent": "0", "amountType": "1", "defaultPercentage": "0",
         "vendorsJson": "[]", "emailCC": "", "emailSubject": "QA_TEST_ dues", "emailBody": "", "emailReminderSubject": "", "emailReminderBody": ""}
    return lib.multipart(f, [])
did = None
for year in ("2026-27", "2027-28", "2025-26"):
    body, ct = form(year, "QA_TEST_ membership dues")
    st, b = call("POST", "/api/membership-dues", ca, raw=body, ctype=ct)
    print("create", year, st, short(b, 200))
    if st == 200:
        did = b["id"]; break
    first_refusal = first_refusal if "first_refusal" in dir() else (year, st, b)
if "first_refusal" in dir():
    y, s, bb = first_refusal
    rec("MDU-0 second dues for a club and year that already has one", f"POST /api/membership-dues (form, club 31753, year {y}, offline only, annual 120.00)", "400 with a plain reason (one dues per club and year)", f"{s} {short(bb,160)}", s == 400 and "already exist" in str(bb))
rec("MDU-1 create membership dues (club admin)", f"POST /api/membership-dues (form, club 31753, year {year}, offline only, annual 120.00)", "200 with id", f"{st} {short(b,120)}", st == 200 and did)
if did:
    json.dump({"membership_dues": did}, open(lib.HERE / "made_p2a.json", "w"))
    st, d = call("GET", f"/api/membership-dues/{did}", ca)
    rec("MDU-2 read it back", "GET /api/membership-dues/{id}", "200, purpose and amount as sent", f"{st} purpose={(d or {}).get('purpose')!r} annual={(d or {}).get('defaultAnnualAmount')}", st == 200 and d.get("purpose") == "QA_TEST_ membership dues" and float(d.get("defaultAnnualAmount") or 0) == 120)
    st, m = call("GET", f"/api/membership-dues/{did}/members", ca)
    n = len(m if isinstance(m, list) else (m or {}).get("items", m.get("members", [])) if isinstance(m, dict) else [])
    rec("MDU-3 member fee list of the new dues", "GET /api/membership-dues/{id}/members", "200", f"{st} rows {n}", st == 200)
    body, ct = form(year, "QA_TEST_ membership dues edited", "150.50")
    st, b = call("PUT", f"/api/membership-dues/{did}", ca, raw=body, ctype=ct)
    row = sql(f"select Purpose,DefaultAnnualAmount from membership_dues where pk_membership_dues_id={did}")
    rec("MDU-4 edit (purpose, annual 150.50)", "PUT /api/membership-dues/{id} (same form, purpose changed, annual 150.50)", "200, saved", f"{st} {short(b,80)}; row {row!r}", st == 200 and "edited" in row and "150.50" in row)
    body, ct = lib.multipart({"purpose": "QA_TEST_ membership dues basic", "purposeDescription": "QA_TEST_", "emailCC": "", "emailSubject": "QA_TEST_", "emailBody": "", "emailReminderSubject": "", "emailReminderBody": ""}, [])
    st, b = call("PATCH", f"/api/membership-dues/{did}/basic", ca, raw=body, ctype=ct)
    rec("MDU-5 basic edit (club admin's own edit form)", "PATCH /api/membership-dues/{id}/basic (form: purpose, description, email text)", "200", f"{st} {short(b,80)}", st == 200)
    st, b = call("PATCH", f"/api/membership-dues/{did}/toggle-active", ca)
    rec("MDU-6 deactivate", "PATCH /api/membership-dues/{id}/toggle-active", "200", f"{st} {short(b,80)}", st == 200)
    st, b = call("DELETE", f"/api/membership-dues/{did}", ca)
    rec("MDU-7 delete", "DELETE /api/membership-dues/{id}", "200", f"{st} {short(b,120)}", st == 200)
    print(sql(f"select pk_membership_dues_id,Purpose,isdeleted from membership_dues where pk_membership_dues_id={did}; select count(*) from membership_dues_member_fees where fk_membership_dues_id={did}"))
