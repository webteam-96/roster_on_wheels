"""Priority 1: goal entry NumericValue, event payment link vendor split, district dues vendor split. Local API only."""
import lib, json
from lib import call, rec, sql, short
t = lib.tokens(); ca, da, sa = t["CA"], t["DA"], t["SA"]
CLUB = 31753

# ---------- goal entries (club form, Foundation category 3, Currency Target field 40; Membership cat 1, Integer Target field 6)
pre_max = sql("select coalesce(max(pk_id),0) from goal_entries")
before = sql(f"select fk_field_id,NumericValue from goal_entries where fk_club_id={CLUB} and fk_year_id=47 and fk_field_id in (40,6,43) and isdeleted=0")
print("goal rows before:", before or "(none)")
def gsave(cat, entries, tok=ca):
    return call("POST", f"/api/goal-setting/clubs/{cat}?clubId={CLUB}", tok, {"yearId": 47, "entries": entries})
def stored(fid):
    return sql(f"select NumericValue from goal_entries where fk_club_id={CLUB} and fk_year_id=47 and fk_field_id={fid} and isdeleted=0")
R = "POST /api/goal-setting/clubs/{cat}?clubId=31753 {yearId:47, entries:[{fieldId, numericValue}]}"
st, b = gsave(3, [{"fieldId": 40, "numericValue": 12.345}])
v = stored(40)
rec("GOAL-1 12.345 accepted", R + " field 40 (Currency target) 12.345", "200, stored with its decimals (12.345)", f"{st}; stored NumericValue={v} (column goal_entries.NumericValue is decimal(18,2))", st == 200 and v == "12.345",
    "accepted, but the column keeps two decimals" if st == 200 else "")
st, b = gsave(3, [{"fieldId": 40, "numericValue": 1500.5}])
rec("GOAL-2 normal figure 1500.50", R + " field 40 1500.5", "200, stored 1500.50", f"{st}; stored {stored(40)}", st == 200 and stored(40) == "1500.50")
st, b = gsave(1, [{"fieldId": 6, "numericValue": 12}])
rec("GOAL-3 normal whole number", R + " cat 1 field 6 (Integer target) 12", "200, stored 12", f"{st}; stored {stored(6)}", st == 200 and stored(6) == "12.00")
st, b = gsave(3, [{"fieldId": 40, "numericValue": -1}])
rec("GOAL-4 -1 on a typed field", R + " field 40 -1", '400 "A goal figure cannot be negative."', f"{st} {short(b)}; stored still {stored(40)}", st == 400 and (b or {}).get("message") == "A goal figure cannot be negative." and stored(40) == "1500.50")
st, b = gsave(3, [{"fieldId": 43, "numericValue": 77}, {"fieldId": 40, "numericValue": -1}])
rec("GOAL-5 -1 refused before any write", R + " [{43: 77}, {40: -1}]", "400 and field 43 not written", f"{st} {short(b,120)}; field 43 stored '{stored(43)}'", st == 400 and stored(43) == "")
st, b = gsave(3, [{"fieldId": 42, "numericValue": -5}, {"fieldId": 40, "numericValue": 1500.5}])
rec("GOAL-6 negative Computed field sent back is ignored", R + " [{42 (Computed): -5}, {40: 1500.5}]", "200 (the form sends computed fields back)", f"{st} {short(b,80)}", st == 200)
st, b = gsave(3, [{"fieldId": 40, "numericValue": 9999999999}])
rec("GOAL-7 9999999999 refused", R + " field 40 9999999999", "400 (limit 999,999,999)", f"{st} {short(b)}; stored still {stored(40)}", st == 400 and stored(40) == "1500.50")
st, b = gsave(3, [{"fieldId": 40, "numericValue": 999999999}])
rec("GOAL-8 999999999 (the ceiling) accepted", R + " field 40 999999999", "200", f"{st}; stored {stored(40)}", st == 200 and stored(40) == "999999999.00")
# put the form back as it was (empty) and remove the rows this run made
st, b = gsave(3, [{"fieldId": 40, "numericValue": None}]); st2, b2 = gsave(1, [{"fieldId": 6, "numericValue": None}])
rec("GOAL-9 clear the figure again (edit to empty)", R + " field 40 null, field 6 null", "200", f"{st}/{st2}; stored 40='{stored(40)}' 6='{stored(6)}'", st == 200 and st2 == 200 and stored(40) in ("", "NULL") and stored(6) in ("", "NULL"))
print("goal cleanup:", sql(f"delete from goal_entries where pk_id>{pre_max} and fk_club_id={CLUB}; select row_count()"))
print("goal rows after :", sql(f"select fk_field_id,NumericValue from goal_entries where fk_club_id={CLUB} and fk_year_id=47 and fk_field_id in (40,6,43) and isdeleted=0") or "(none)")

# ---------- event payment link vendor split
sql("insert into cashfree_kyc (vendor_id,email,phone,account_holder,account_number,ifsc,name,pan,status,created_by) values ('QA_TEST_VENDOR','qa_test@example.invalid','0000000000','QA_TEST_','0000','QATEST0000','QA_TEST_ vendor','QATEST0000','ACTIVE',1)")
kyc = int(sql("select pk_kyc_id from cashfree_kyc where vendor_id='QA_TEST_VENDOR'"))
def link_form(title, amount_type, splits, reg_amount="100"):
    f = {"formType": "1", "amountType": str(amount_type), "title": title, "description": "QA_TEST_ replay", "isForAllDistricts": "false", "districtIdsList": "",
         "fkDistrictMasterId": "1", "fkClubId": str(CLUB), "recipientType": "1", "subgroupIds": "", "subgroupYear": "", "isHideCharges": "false",
         "emailCc": "", "emailSubject": "", "emailBody": "", "emailReminderSubject": "", "emailReminderBody": "", "googleSheetEmail": "",
         "registrations[0].registrationName": "QA_TEST_ Delegate", "registrations[0].amount": reg_amount}
    for k in ("isForm", "isTshirtSize", "isFood", "isPartner", "isPartnerName", "isPartnerMobile", "isPartnerEmail", "isPartnerGender", "isRemark1", "isRemark2", "isRemark3", "isDesignation", "isPersonal", "isPersonalName", "isPersonalMobile", "isPersonalEmail", "isPersonalDistrict", "isPersonalClub"):
        f[k] = "false"
    for i, s in enumerate(splits):
        f[f"vendorSplits[{i}].fkRegistrationId"] = "0"; f[f"vendorSplits[{i}].fkKycId"] = str(kyc); f[f"vendorSplits[{i}].splitAmount"] = str(s)
    return lib.multipart(f, [])
def create_full(title, at, splits, tok=ca, reg_amount="100"):
    body, ct = link_form(title, at, splits, reg_amount)
    return call("POST", "/api/event-payment-links/create-full", tok, raw=body, ctype=ct)
def splits_of(lid):
    return sql(f"select SplitAmount from event_payment_vendor_splits where fk_payment_link_id={lid} and isdeleted=0")
made = []
CF = "POST /api/event-payment-links/create-full (form, club 31753, 1 registration type 100.00"
# percentage link
st, b = create_full("QA_TEST_ pct link", 2, [])
pct = (b or {}).get("id") if isinstance(b, dict) else None; made.append(pct)
rec("EPL-1 create a percentage link with a registration type (club admin)", CF + ", amountType 2, no split)", "200 with id", f"{st} {short(b,120)}", st == 200 and pct)
st, b = call("GET", f"/api/event-payment-links/{pct}", ca)
reg = (b.get("registrations") or [{}])[0].get("id") if isinstance(b, dict) else None
VS = "POST /api/event-payment-links/{id}/vendor-splits {splits:[{fkRegistrationId, fkKycId, splitAmount:"
def vs(lid, regid, amt): return call("POST", f"/api/event-payment-links/{lid}/vendor-splits", ca, {"splits": [{"fkRegistrationId": regid, "fkKycId": kyc, "splitAmount": amt}]})
st, b = vs(pct, reg, 33.333)
rec("EPL-2 percentage 33.333 accepted", VS + " 33.333}]} on the percentage link", "200", f"{st} {short(b,100)}; stored SplitAmount={splits_of(pct)} (column decimal(12,2))", st == 200, "stored as 33.33: the column keeps two decimals")
st, b = vs(pct, reg, 50)
rec("EPL-3 percentage 50 accepted (normal)", VS + " 50}]}", "200", f"{st}; stored {splits_of(pct)}", st == 200 and splits_of(pct) == "50.00")
st, b = vs(pct, reg, 100)
rec("EPL-4 percentage 100 accepted (edge)", VS + " 100}]}", "200", f"{st}; stored {splits_of(pct)}", st == 200 and splits_of(pct) == "100.00")
st, b = vs(pct, reg, 0)
rec("EPL-5 percentage 0 refused", VS + " 0}]}", "400, old split kept", f"{st} {short(b)}; stored still {splits_of(pct)}", st == 400 and splits_of(pct) == "100.00")
st, b = vs(pct, reg, 100.5)
rec("EPL-6 percentage 100.5 refused", VS + " 100.5}]}", "400, old split kept", f"{st} {short(b)}; stored still {splits_of(pct)}", st == 400 and splits_of(pct) == "100.00")
# amount link
st, b = create_full("QA_TEST_ amount link", 1, [10.50])
amt = (b or {}).get("id") if isinstance(b, dict) else None; made.append(amt)
rec("EPL-7 create an amount link with split 10.50 in the wizard", CF + ", amountType 1, vendorSplits[0].splitAmount 10.5)", "200, split stored 10.50", f"{st} {short(b,100)}; stored {splits_of(amt) if amt else ''}", st == 200 and amt and splits_of(amt) == "10.50")
st, b = call("GET", f"/api/event-payment-links/{amt}", ca)
reg2 = (b.get("registrations") or [{}])[0].get("id") if isinstance(b, dict) else None
st, b = vs(amt, reg2, 10.005)
rec("EPL-8 amount 10.005 refused", VS + " 10.005}]} on the amount link", "400, old split kept", f"{st} {short(b)}; stored still {splits_of(amt)}", st == 400 and splits_of(amt) == "10.50")
st, b = vs(amt, reg2, 10.50)
rec("EPL-9 amount 10.50 accepted", VS + " 10.50}]}", "200", f"{st}; stored {splits_of(amt)}", st == 200 and splits_of(amt) == "10.50")
# the wizard path (create-full / update-full) is what the screen sends: same rule expected there
for case, at, val, exp_ok in (("EPL-10 wizard: percentage 0", 2, 0, False), ("EPL-11 wizard: percentage 100.5", 2, 100.5, False), ("EPL-12 wizard: amount 10.005", 1, 10.005, False), ("EPL-13 wizard: percentage 33.333", 2, 33.333, True)):
    st, b = create_full("QA_TEST_ wizard " + case[:6], at, [val])
    lid = (b or {}).get("id") if isinstance(b, dict) else None
    if lid: made.append(lid)
    ok = (st == 200) if exp_ok else (st == 400)
    rec(case + (" accepted" if exp_ok else " refused"), CF + f", amountType {at}, vendorSplits[0].splitAmount {val})", "200" if exp_ok else "400", f"{st} {short(b,160)}" + (f"; stored SplitAmount={splits_of(lid)}" if lid else ""), ok,
        "" if ok else "the wizard's create-full / update-full insert vendor splits without ValueRules.Split; only POST {id}/vendor-splits checks")
# update-full on the percentage link with a bad split
body, ct = link_form("QA_TEST_ pct link edited", 2, [100.5])
st, b = call("PUT", f"/api/event-payment-links/{pct}/update-full", ca, raw=body, ctype=ct)
rec("EPL-14 wizard edit: percentage 100.5 refused", f"PUT /api/event-payment-links/{{id}}/update-full (same form, vendorSplits[0].splitAmount 100.5)", "400", f"{st} {short(b,160)}; stored SplitAmount={splits_of(pct)}", st == 400,
    "" if st == 400 else "update-full has no split check either")
body, ct = link_form("QA_TEST_ pct link edited", 2, [40])
st, b = call("PUT", f"/api/event-payment-links/{pct}/update-full", ca, raw=body, ctype=ct)
st2, d = call("GET", f"/api/event-payment-links/{pct}", ca)
rec("EPL-15 wizard edit: normal edit (title, split 40)", "PUT /api/event-payment-links/{id}/update-full (title changed, split 40)", "200, title and split saved", f"{st} {short(b,80)}; title='{(d or {}).get('title')}' split={splits_of(pct)}", st == 200 and (d or {}).get("title") == "QA_TEST_ pct link edited" and splits_of(pct) == "40.00")
# registration type amount keeps [Money]
st, b = create_full("QA_TEST_ reg 3 decimals", 1, [], reg_amount="10.005")
if isinstance(b, dict) and b.get("id"): made.append(b["id"])
rec("EPL-16 registration type amount 10.005 refused", CF.replace("100.00", "10.005") + ")", "400", f"{st} {short(b)}", st == 400)
st, b = create_full("QA_TEST_ reg negative", 1, [], reg_amount="-1")
if isinstance(b, dict) and b.get("id"): made.append(b["id"])
rec("EPL-17 registration type amount -1 refused", CF.replace("100.00", "-1") + ")", "400", f"{st} {short(b)}", st == 400)
for lid in [x for x in made if x]:
    st, b = call("DELETE", f"/api/event-payment-links/{lid}", ca)
    if lid in (pct, amt): rec(f"EPL-18 delete link ({'percentage' if lid == pct else 'amount'})", "DELETE /api/event-payment-links/{id}", "200", f"{st} {short(b,80)}", st == 200)
    else: print("delete", lid, st)
json.dump({"links": made, "kyc": kyc}, open(lib.HERE / "made_p1.json", "w"))
