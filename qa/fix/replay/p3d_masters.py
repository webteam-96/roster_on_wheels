"""Priority 3d: round1 rows marked not replayed: area of focus and module category (duplicate name, negative sort order), TRF amount,
grant report date; plus the district admin's goal entry save. Local API only."""
import lib, json, datetime
from lib import call, rec, sql, short
t = lib.tokens(); sa, ca, da = t["SA"], t["CA"], t["DA"]
C, D, Y = 31753, 1, 47
made = {}
def save(): json.dump(made, open(lib.HERE / "made_p3d.json", "w"))
rows = [l for l in lib.RESULTS.read_text(encoding="utf-8").splitlines() if l.strip() and '"GOAL-D1' not in l]   # first try picked no field: see below
lib.RESULTS.write_text("\n".join(rows) + "\n", encoding="utf-8")

# ---- district goal entry (district admin): save an existing typed figure +1, then put it back
st, f = call("GET", f"/api/goal-setting/districts/3?districtId={D}", da)
print("district fields:", [(x["fieldId"], x["dataType"], x["fieldRole"], x["numericValue"]) for x in f["fields"]][:12])
tgt = next((x for x in f["fields"] if x["fieldRole"] == "Target" and x["dataType"] in ("Currency", "Integer", "Decimal")), None)
fid, yid, old = tgt["fieldId"], f["yearId"], tgt["numericValue"]
q = f"select NumericValue from goal_entries where fk_district_id={D} and EntityType='District' and fk_year_id={yid} and fk_field_id={fid} and isdeleted=0"
before = sql(q); new = (old or 0) + 1
st, b = call("POST", f"/api/goal-setting/districts/3?districtId={D}", da, {"yearId": yid, "entries": [{"fieldId": fid, "numericValue": new}]})
mid = sql(q)
st2, b2 = call("POST", f"/api/goal-setting/districts/3?districtId={D}", da, {"yearId": yid, "entries": [{"fieldId": fid, "numericValue": -1}]})
st3, b3 = call("POST", f"/api/goal-setting/districts/3?districtId={D}", da, {"yearId": yid, "entries": [{"fieldId": fid, "numericValue": old}]})
after = sql(q)
rec("GOAL-D1 district admin saves a district goal figure, then puts it back", f"POST /api/goal-setting/districts/3?districtId={D} {{yearId, entries:[{{fieldId:{fid}, numericValue: old + 1}}]}}, then the old value", "200 both; value changes and returns",
    f"{st} stored {before!r} -> {mid!r}; restore {st3} -> {after!r}", st == 200 and st3 == 200 and mid != before and after == before)
rec("GOAL-D2 district goal -1 refused", "same call, numericValue -1", '400 "A goal figure cannot be negative."', f"{st2} {short(b2,100)}", st2 == 400 and "negative" in str(b2))

# ---- area of focus (Super Admin master): DEEP AOF-04
st, lst = call("GET", "/api/area-of-focus", sa)
items = lst if isinstance(lst, list) else (lst or {}).get("items", [])
modid = next((x.get("moduleId") for x in items if x.get("moduleId")), 1)
A = {"moduleId": modid, "name": "QA_TEST_ Area", "imagePath": None, "sortOrder": 99, "isActive": False}
st, b = call("POST", "/api/area-of-focus", sa, A); aid = b.get("id") if isinstance(b, dict) else None; made["aof"] = aid; save()
rec("AOF-1 create an area of focus (inactive, Super Admin)", "POST /api/area-of-focus {moduleId, name:'QA_TEST_ Area', sortOrder:99, isActive:false}", "200 with id", f"{st} {short(b,120)}", st == 200 and aid)
st, b = call("POST", "/api/area-of-focus", sa, A)
if st == 200 and isinstance(b, dict): made["aof_dup"] = b.get("id"); save()
rec("AOF-2 same name twice (DEEP AOF-04)", "POST /api/area-of-focus same body again", "400", f"{st} {short(b,160)}", st == 400)
st, b = call("POST", "/api/area-of-focus", sa, dict(A, name="QA_TEST_ Area neg", sortOrder=-1))
if st == 200 and isinstance(b, dict): made["aof_neg"] = b.get("id"); save()
rec("AOF-3 negative sort order refused", "POST /api/area-of-focus {sortOrder:-1}", "400", f"{st} {short(b,200)}", st == 400)
st, b = call("PUT", f"/api/area-of-focus/{aid}", sa, dict(A, name="QA_TEST_ Area edited", sortOrder=98))
rec("AOF-4 edit it", "PUT /api/area-of-focus/{id} (name, sort order)", "200", f"{st} {short(b,100)}", st == 200)
for k in ("aof", "aof_dup", "aof_neg"):
    if made.get(k):
        st, b = call("DELETE", f"/api/area-of-focus/{made[k]}", sa)
        if k == "aof": rec("AOF-5 delete it", "DELETE /api/area-of-focus/{id}", "200", f"{st} {short(b,80)}", st == 200)

# ---- module category (Super Admin master): DEEP CAT-04, CAT-05
st, b = call("POST", "/api/module-categories", sa, {"categoryName": "QA_TEST_ Category", "sortOrder": 99}); cid = b.get("id") if isinstance(b, dict) else None; made["cat"] = cid; save()
rec("CAT-1 create a module category", "POST /api/module-categories {categoryName:'QA_TEST_ Category', sortOrder:99}", "200 with id", f"{st} {short(b,120)}", st in (200, 201) and cid)
st, b = call("POST", "/api/module-categories", sa, {"categoryName": "QA_TEST_ Category", "sortOrder": 99})
if st in (200, 201) and isinstance(b, dict): made["cat_dup"] = b.get("id"); save()
rec("CAT-2 same category name twice (DEEP CAT-04)", "POST /api/module-categories same body again", "400", f"{st} {short(b,160)}", st == 400)
st, b = call("POST", "/api/module-categories", sa, {"categoryName": "QA_TEST_ Category neg", "sortOrder": -1})
if st in (200, 201) and isinstance(b, dict): made["cat_neg"] = b.get("id"); save()
rec("CAT-3 negative sort order refused (DEEP CAT-05)", "POST /api/module-categories {sortOrder:-1}", "400", f"{st} {short(b,200)}", st == 400)
st, b = call("PUT", f"/api/module-categories/{cid}", sa, {"categoryName": "QA_TEST_ Category edited", "sortOrder": 98, "isActive": True})
rec("CAT-4 edit it", "PUT /api/module-categories/{id}", "200", f"{st} {short(b,100)}", st == 200)
for k in ("cat", "cat_dup", "cat_neg"):
    if made.get(k):
        st, b = call("DELETE", f"/api/module-categories/{made[k]}", sa)
        if k == "cat": rec("CAT-5 delete it", "DELETE /api/module-categories/{id}", "200", f"{st} {short(b,80)}", st in (200, 204))

# ---- TRF contribution amount ([Money], zero not allowed)
T = f"/api/clubs/{C}/trf"
st, funds = call("GET", f"{T}/funds", ca)
fl = funds if isinstance(funds, list) else (funds or {}).get("items", []) if isinstance(funds, dict) else []
print("funds", st, short(funds, 200))
fund = next((x.get("id") for x in fl if x.get("id")), None)
if fund:
    base = {"yearId": Y, "trfDate": datetime.date.today().isoformat() + "T00:00:00", "donorName": "QA_TEST_ Donor", "fundId": fund, "otherFundName": None}
    st, b = call("POST", T, ca, dict(base, amountUSD=125.50)); tid = (b or {}).get("id") if isinstance(b, dict) else None; made["trf"] = tid; save()
    rec("TRF-1 record a TRF contribution of 125.50", f"POST {T} {{yearId, trfDate: today, donorName:'QA_TEST_ Donor', amountUSD:125.50, fundId}}", "200 with id", f"{st} {short(b,140)}", st == 200 and tid)
    for i, (amt, lab) in enumerate(((10.005, "three decimals"), (-5, "negative"), (0, "zero"), (99999999999, "absurd size"))):
        st, b = call("POST", T, ca, dict(base, amountUSD=amt, donorName="QA_TEST_ Donor bad"))
        if st == 200 and isinstance(b, dict) and b.get("id"): made[f"trf_bad{i}"] = b["id"]; save()
        rec(f"TRF-{i+2} amount {amt} ({lab}) refused", f"POST {T} {{amountUSD:{amt}}}", "400", f"{st} {short(b,200)}", st == 400)
    if tid:
        st, b = call("PUT", f"{T}/{tid}", ca, dict(base, amountUSD=130, donorName="QA_TEST_ Donor edited"))
        rec("TRF-6 edit the contribution (130.00)", f"PUT {T}/{{id}}", "200", f"{st} {short(b,100)}", st == 200)
        for k in [k for k in made if k.startswith("trf")]:
            st, b = call("DELETE", f"{T}/{made[k]}", ca)
            if k == "trf": rec("TRF-7 delete it", f"DELETE {T}/{{id}}", "200", f"{st} {short(b,80)}", st in (200, 204))
else:
    rec("TRF-1 record a TRF contribution", f"GET {T}/funds", "a fund to record against", f"{st} {short(funds,120)}", False, "not run: no fund on the copy")

# ---- grant report date (DEEP-MNY-GRL-03): the rule sits on the body, checked before the project is looked up
G = f"/api/grants/clubs/{C}/light/{Y}/99999999"
import re
src = open(lib.HERE.parents[2] / "row" / "api" / "Controllers" / "GrantsController.cs", encoding="utf-8").read()
m = re.search(r'const string Club\s*=\s*"([^"]+)"', src)
if m: G = "/" + m.group(1).replace("{clubId:int}", str(C)) + f"/light/{Y}/99999999"
st, b = call("PUT", G, ca, {"grantAmount": 100, "reportDate": "1800-01-01T00:00:00"})
rec("GRL-1 grant report date in 1800 refused (DEEP-MNY-GRL-03)", f"PUT {G} {{grantAmount:100, reportDate:'1800-01-01'}}", '400 "Report date must be between 2000 and 2100."', f"{st} {short(b,220)}", st == 400 and "2000 and 2100" in str(b))
st, b = call("PUT", G, ca, {"grantAmount": 100, "reportDate": "2026-12-01T00:00:00"})
rec("GRL-2 a normal report date passes the date rule", f"PUT {G} {{reportDate:'2026-12-01'}} on a project id that does not exist", "not the date message (404 for the unknown project)", f"{st} {short(b,160)}", "2000 and 2100" not in str(b) and st in (404, 400, 403))
save()
