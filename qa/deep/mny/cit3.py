"""Citation, third pass: neutralise the claim that was accepted under district 5656 (row CIT-34), then switch District Awards on
for the QA district only (previous state recorded and put back), run the club claim checks, clear the QA entries and tidy.
usage: python cit3.py"""
from common import *

QD, QC, YEAR = 484, 31766, 47
D = f"/api/district-modules/{QD}/citation"
SV = f"/api/clubs/{QC}/citation/save-manual"
flat = lambda t: " | ".join(x.strip() for x in t.split("\n") if x.strip())
one = lambda q: sql(q).split(chr(10))[-2].strip("| ") if chr(10) in sql(q) else ""
WC = "Club admin of QA_TEST_ Club A > District Awards > Manual Points. "
ST = {}
score = lambda: one(f"select concat(coalesce(sum(points_earned),0), '/', coalesce(sum(bonus_earned),0), '/', count(*)) from district_citation_club_entry where fk_club_id={QC} and fk_district_id={QD} and entry_type='manual' and isdeleted=0")


def block(name, fn):
    try:
        fn()
    except Exception as e:
        print(f"BLOCK {name} ERR: {str(e)[:600]}")


with sync_playwright() as pw:
    remove_ids([f"DEEP-MNY-CIT-{n:02d}" for n in [30, 31, 32, 33, 37, 38] + list(range(40, 60))])
    prev = one(f"select is_enabled from district_awards_config where fk_district_id={QD} and fk_year_id={YEAR}"); print("awards switch for QA district before:", prev)
    s = Session(pw, "super_admin"); s.go("/")
    on = api(s, "PUT", f"/api/districts/{QD}/awards-config", dict(yearId=YEAR, isEnabled=True)); print("switch on:", on); s.close()

    d = Session(pw, "QA_DA2"); d.go("/")
    cat = int(one(f"select max(pk_id) from district_citation_category where fk_district_id={QD} and isdeleted=0") or 0) if "pk_id" in sql("show columns from district_citation_category") else 0
    if not cat:
        cats = api(d, "GET", f"{D}/categories?yearId={YEAR}")[1]; cat = cats[0]["id"]
    mk = api(d, "POST", f"{D}/manual-criteria", dict(yearId=YEAR, categoryId=cat, criteriaName=f"QA_TEST_ deep award {STAMP} claim", sortOrder=2, subCriteria=[dict(id=0, subCriteriaTitle="QA_TEST_ claim item", answerType="yesno", points=15, isBonus=False, bonusPoints=0, minBonus=0, maxBonus=0, remark="", sortOrder=1, options=[])]))
    crit = mk[1].get("id"); sub = int(one(f"select pk_id from district_citation_manual_sub_criteria where fk_criteria_id={crit} and isdeleted=0")); print("criteria", crit, "sub", sub); d.close()

    c = Session(pw, "QA_CA2"); c.go("/")
    r = Rec(c, "CIT", "citation", "club_admin", start=39)
    ent = lambda pts, **o: [dict(dict(districtId=QD, subCriteriaId=sub, answerValue="yes", pointsEarned=pts, bonusEarned=0), **o)]

    def claim():
        fix = api(c, "POST", SV, [dict(districtId=1, subCriteriaId=58, answerValue="", pointsEarned=0, bonusEarned=0)]); print("neutralise entry under district 5656:", fix, one(f"select concat(pk_id, ':', points_earned) from district_citation_club_entry where fk_club_id={QC} and fk_district_id=1 and isdeleted=0"))
        neg = api(c, "POST", SV, ent(-5)); s0 = score()
        r.add("Club claim refuses negative points", "validation", "POST " + SV, WC + "Save -5 for the QA item", "Refused; nothing saved", neg[0] == 400 and s0.startswith("0"), f"HTTP {neg[0]} {str(neg[1])[:100]}; saved points/bonus/rows {s0}", "High", shot=False)
        ok = api(c, "POST", SV, ent(15)); ok2 = api(c, "POST", SV, ent(15)); s1 = score()
        r.add("Club claims the item (Yes = 15 points), saved twice", "functional", "POST " + SV, WC + "Answer Yes on the QA item, Save; Save again", "One entry of 15 points (the second save updates, no duplicate)", ok[0] < 300 and ok2[0] < 300 and s1.startswith("15") and s1.endswith("/1"), f"HTTP {ok[0]} / {ok2[0]}; saved points/bonus/rows {s1}", "High", shot=False)
        c.go(f"/clubs/{QC}/citation/v2"); c.page.wait_for_timeout(3500); t = flat(c.page.inner_text("main")); g = re.search(r"Grand total \| ([\d,.]+) \| Auto points \| ([\d,.]+) \| Manual points \| ([\d,.]+)", t); gv = [float(v.replace(",", "")) for v in g.groups()] if g else None
        r.add("Club awards page: grand total = auto + manual", "functional", "/clubs/[id]/citation/v2", WC + "Open District Awards", "Manual points 15; Grand total = Auto + Manual", bool(gv) and gv[2] == 15 and abs(gv[0] - gv[1] - gv[2]) < 0.01, f"cards grand/auto/manual {gv}; {t[:160]}", "High")
        big = api(c, "POST", SV, ent(99999, bonusEarned=5000)); s2 = score()
        c.go(f"/clubs/{QC}/citation/v2"); c.page.wait_for_timeout(3000); t2 = flat(c.page.inner_text("main")); g2 = re.search(r"Grand total \| ([\d,.]+)", t2)
        r.add("A club cannot claim more points than the item is worth", "validation", "POST " + SV, WC + "The Save request for the 15-point yes/no item with pointsEarned 99999 and bonusEarned 5000 (the item has no bonus)", "Refused, or stored as 15 with no bonus: the server works the points out from the district's rule", big[0] >= 400 or s2.startswith("15.00/0"), f"HTTP {big[0]} {str(big[1])[:90]}; saved points/bonus/rows now {s2}; the club's Grand total card now shows {g2 and g2.group(1)}", "High", "pointsEarned 99999, bonusEarned 5000")
        back = api(c, "POST", SV, ent(0, answerValue="")); print("claim reset:", back[0], score())
    block("claim", claim); c.close()

    s = Session(pw, "super_admin"); s.go("/")
    st = api(s, "GET", f"/api/districts/{QD}/awards-clear-status?yearId={YEAR}"); print("clear status:", st)
    cl = api(s, "POST", f"/api/districts/{QD}/awards-clear", dict(yearId=YEAR)); print("clear QA district entries:", cl, "| left:", score())
    off = api(s, "PUT", f"/api/districts/{QD}/awards-config", dict(yearId=YEAR, isEnabled=(prev == "1"))); print("switch restored:", off, one(f"select is_enabled from district_awards_config where fk_district_id={QD} and fk_year_id={YEAR}")); s.close()

    d = Session(pw, "QA_DA2"); d.go("/"); r.s = d; r.role = "district_admin"
    g = api(d, "GET", f"{D}/manual-criteria?yearId={YEAR}")[1]; out = [("criteria", x["id"], *api(d, "DELETE", f"{D}/manual-criteria/{x['id']}")) for x in g]
    cats = api(d, "GET", f"{D}/categories?yearId={YEAR}")[1]; out += [("category", x["id"], *api(d, "DELETE", f"{D}/categories/{x['id']}")) for x in cats]
    g2 = api(d, "GET", f"{D}/manual-criteria?yearId={YEAR}")[1]; c2 = api(d, "GET", f"{D}/categories?yearId={YEAR}")[1]
    r.add("Delete the manual criteria and the category", "functional", "DELETE " + D + "/manual-criteria/{id}", "District admin of QA_TEST_9901 > District Awards setup: delete every QA criteria and category", "Both lists empty again", not g2 and not c2, f"{[(a, b, st_, str(m)[:70]) for a, b, st_, m in out]}; criteria left {len(g2)}; categories left {len(c2)}", "Medium", shot=False, notes="A criteria that a club has an entry on cannot be deleted (by design). The entry that row CIT-34 let the QA club save under district 5656 has no delete, so one QA criteria and its category stay in QA district 484.")
    rp = d.page.evaluate("""async (u) => { const r = await fetch(u, {headers: {Authorization: 'Bearer ' + localStorage.getItem('auth_token')}}); const b = new Uint8Array(await r.arrayBuffer()); return [r.status, r.headers.get('content-type'), b.length]; }""", f"{D}/club-report?yearId={YEAR}")
    pts = api(d, "GET", f"{D}/club-points?yearId={YEAR}")
    r.add("District club points and the club report download", "functional", "GET " + D + "/club-report", "District admin of QA_TEST_9901 > Club Points; download the report", "Club list with points; a spreadsheet downloads", rp[0] == 200 and rp[2] > 500 and pts[0] == 200, f"report HTTP {rp[0]} {rp[1]} {rp[2]} bytes; club points HTTP {pts[0]} {str(pts[1])[:200]}", "Medium", shot=False)
    d.close()
    print("ENTRIES:", flat(sql(f"select pk_id, fk_district_id, fk_question_id, points_earned, bonus_earned, isdeleted from district_citation_club_entry where fk_club_id={QC}"))[-420:])
    print(r.tally)
