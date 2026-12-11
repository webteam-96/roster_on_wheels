"""Priority 1c: district dues (club dues) vendor split with a computed many-decimal figure. Super Admin screen (settings/club-dues/create);
made on district 5657 (id 483, no clubs on the copy) so no club or member rows are synced. Local API only."""
import lib, json
from lib import call, rec, sql, short
t = lib.tokens(); sa, da = t["SA"], t["DA"]
def form(purpose, rate, vendors, amount_type="1"):
    f = {"FkDistrictId": "483", "RotaryYear": "2026-27", "Purpose": purpose, "PurposeDescription": "QA_TEST_ replay", "DefaultPerMemberRate": rate, "OnlineSurchargePercent": "0",
         "RateModel": "0", "OnlinePerMemberRate": "0", "OfflinePerMemberRate": "0", "AmountType": amount_type, "ModeOfPayment": "1", "ApproverEmail": "", "IsShowBankInReceipt": "false",
         "OfflineBankName": "", "OfflineAccountNumber": "", "OfflineIfscCode": "", "EmailCC": "", "EmailSubject": "", "EmailBody": "", "EmailReminderSubject": "", "EmailReminderBody": "",
         "ReminderButtonText": "", "GoogleSheetEmail": "", "NotifyEmail": "false", "Currency": "INR", "VendorsJson": json.dumps(vendors)}
    return lib.multipart(f, [])
# amount mode, rate 1500, two payees typed as 500 and 1000: the form sends splitPercentage = val / rate * 100
v = [{"fkRouteAccountId": 999901, "accountId": "acc_QA_TEST_1", "splitPercentage": 500 / 1500 * 100, "splitAmount": 500, "isDefault": True},
     {"fkRouteAccountId": 999902, "accountId": "acc_QA_TEST_2", "splitPercentage": 1000 / 1500 * 100, "splitAmount": 1000, "isDefault": False}]
body, ct = form("QA_TEST_ district dues", "1500", v)
st, b = call("POST", "/api/club-dues", sa, raw=body, ctype=ct)
did = b.get("id") if isinstance(b, dict) else None
rows = sql(f"select SplitAmount,SplitPercentage from club_dues_vendors where fk_club_dues_id={did} and isdeleted=0") if did else ""
rec("CDU-1 create district dues, split percentage worked out by the form (33.33333333333333 / 66.66666666666667)", "POST /api/club-dues (form; VendorsJson [{splitAmount 500, splitPercentage 33.33333333333333}, {1000, 66.66666666666667}])",
    "200 with id, two payee rows", f"{st} {short(b,100)}; stored (SplitAmount, SplitPercentage): {rows!r}", st == 200 and did and rows.count("\n") >= 1)
# percentage mode edit: the many-decimal figure is the amount (rate x percentage)
v2 = [{"fkRouteAccountId": 999901, "accountId": "acc_QA_TEST_1", "splitPercentage": 33.333, "splitAmount": 1234.57 * 33.333 / 100, "isDefault": True}]
body, ct = form("QA_TEST_ district dues edited", "1234.57", v2, "2")
st, b = call("PUT", f"/api/club-dues/{did}", sa, raw=body, ctype=ct)
rows = sql(f"select SplitAmount,SplitPercentage from club_dues_vendors where fk_club_dues_id={did} and isdeleted=0")
p = sql(f"select Purpose,DefaultPerMemberRate from club_dues where pk_club_dues_id={did}")
rec("CDU-2 edit district dues, split amount worked out as rate x percentage (411.5192181)", "PUT /api/club-dues/{id} (form; rate 1234.57, VendorsJson [{splitPercentage 33.333, splitAmount 411.5192181}])",
    "200, purpose and rate saved", f"{st} {short(b,80)}; dues: {p!r}; payees: {rows!r}", st == 200 and "edited" in p and "1234.57" in p)
body, ct = form("QA_TEST_ district dues edited", "12.345", v2, "2")
st, b = call("PUT", f"/api/club-dues/{did}", sa, raw=body, ctype=ct)
rec("CDU-3 typed rate 12.345 still refused (the [Money] rule stays on typed money)", "PUT /api/club-dues/{id} (DefaultPerMemberRate 12.345)", "400", f"{st} {short(b)}", st == 400)
st, b = call("GET", f"/api/club-dues/{did}", da)
rec("CDU-4 district admin of 5656 cannot read another district's dues", "GET /api/club-dues/{id} as district admin 5656 (dues of 5657)", "403 or 404", f"{st} {short(b,80)}", st in (403, 404))
st, b = call("DELETE", f"/api/club-dues/{did}", sa)
rec("CDU-5 delete district dues", "DELETE /api/club-dues/{id}", "200", f"{st} {short(b,80)}", st == 200)
json.dump({"club_dues": did}, open(lib.HERE / "made_p1c.json", "w"))
print(sql(f"select pk_club_dues_id,Purpose,isdeleted from club_dues where pk_club_dues_id={did}; select count(*) from club_dues_clubs where fk_club_dues_id={did}; select count(*) from club_dues_members where fk_club_dues_id={did}"))
