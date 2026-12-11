"""Citation / district awards scoring in the QA district (484) and QA_TEST_ Club A (31766): category, manual criteria,
club claim, totals, access, delete. Only QA accounts are in this district.
usage: python cit2.py"""
import json
from common import *

QD, QC, YEAR = 484, 31766, 47
D = f"/api/district-modules/{QD}/citation"
flat = lambda t: " | ".join(x.strip() for x in t.split("\n") if x.strip())
one = lambda q: sql(q).split(chr(10))[-2].strip("| ") if chr(10) in sql(q) else ""
TAG = f"QA_TEST_ deep award {STAMP}"
ST = {}
WD, WC = "District admin of QA_TEST_9901 > District Awards (citation) setup. ", "Club admin of QA_TEST_ Club A > District Awards. "


def block(name, fn):
    try:
        fn()
    except Exception as e:
        print(f"BLOCK {name} ERR: {str(e)[:600]}")


def login(pw, role, **kw):
    try:
        return Session(pw, role, **kw)
    except Exception as e:
        print("login failed once, waiting 60 s:", str(e)[:80]); time.sleep(60); return Session(pw, role, **kw)


def crit(cat, name, points=10, **sub):
    return dict(yearId=YEAR, categoryId=cat, criteriaName=name, sortOrder=1, subCriteria=[dict(dict(id=0, subCriteriaTitle="QA_TEST_ sub " + XSS, answerType="yesno", points=points, isBonus=False, bonusPoints=0, minBonus=0, maxBonus=0, remark="QA_TEST_", sortOrder=1, options=[]), **sub)])


with sync_playwright() as pw:
    remove_ids([f"DEEP-MNY-CIT-{n:02d}" for n in range(20, 50)])
    d = login(pw, "QA_DA2"); d.go("/")
    r = Rec(d, "CIT", "citation", "district_admin", start=19)

    def setup():
        cfg = api(d, "GET", f"/api/districts/{QD}/awards-config"); print("AWARDS CONFIG:", cfg[0], str(cfg[1])[:300])
        c0 = api(d, "GET", f"{D}/categories?yearId={YEAR}"); print("CATS:", c0[0], str(c0[1])[:300])
        bad = {"an empty name": api(d, "POST", f"{D}/categories", dict(yearId=YEAR, categoryName="", sortOrder=1)), "a name of 400 characters": api(d, "POST", f"{D}/categories", dict(yearId=YEAR, categoryName="QA_TEST_ deep award " + "x" * 400, sortOrder=1))}
        c1 = api(d, "GET", f"{D}/categories?yearId={YEAR}"); l1 = c1[1] if isinstance(c1[1], list) else []
        r.add("Award category refuses an empty name and a 400 character name", "validation", "POST " + D + "/categories", WD + "Add category with no name; with 400 characters", "Both refused (400)", all(v[0] >= 400 and v[0] < 500 for v in bad.values()), f"{ {k: (v[0], str(v[1])[:80]) for k, v in bad.items()} }; categories now {len(l1)}", "Medium", shot=False)
        for x in l1:
            if not str(x.get("categoryName") or x.get("name") or "").strip() or "xxxx" in str(x): print("   remove probe category", x.get("id"), api(d, "DELETE", f"{D}/categories/{x.get('id')}")[0])
        ok = api(d, "POST", f"{D}/categories", dict(yearId=YEAR, categoryName=TAG + " " + XSS, sortOrder=1)); cid = ok[1].get("id") if isinstance(ok[1], dict) else None; ST["cat"] = cid
        up = api(d, "PUT", f"{D}/categories/{cid}", dict(yearId=YEAR, categoryName=TAG + " edited", sortOrder=2)); c2 = api(d, "GET", f"{D}/categories?yearId={YEAR}")
        r.add("Award category: add and rename", "functional", D + "/categories", WD + "Add a category, then rename it", "Saved and listed with the new name", ok[0] < 300 and up[0] < 300 and TAG + " edited" in str(c2[1]), f"add HTTP {ok[0]} {str(ok[1])[:80]}; rename HTTP {up[0]}; listed: {TAG + ' edited' in str(c2[1])}", "High", shot=False)
        M = f"{D}/manual-criteria"
        bad = {"negative points -10": api(d, "POST", M, crit(cid, TAG + " probe neg", points=-10)), "absurd points 2000000000": api(d, "POST", M, crit(cid, TAG + " probe big", points=2000000000)), "an empty criteria name": api(d, "POST", M, crit(cid, "")),
               "a category of another district (id 1)": api(d, "POST", M, crit(1, TAG + " probe cat")), "an answer type that does not exist": api(d, "POST", M, crit(cid, TAG + " probe type", answerType="banana")), "bonus range 50 to 5": api(d, "POST", M, crit(cid, TAG + " probe bonus", isBonus=True, bonusPoints=5, minBonus=50, maxBonus=5))}
        for k, v in bad.items():
            r.add(f"Manual criteria refuses {k}", "validation", "POST " + M, WD + f"Add manual criteria with {k}", "Refused (400); nothing saved", 400 <= v[0] < 500, f"HTTP {v[0]} {str(v[1])[:150]}", "High" if "negative" in k or "another" in k else "Medium", k, shot=False)
            if v[0] < 300 and isinstance(v[1], dict) and v[1].get("id"): print("   probe saved -> delete", v[1]["id"], api(d, "DELETE", f"{M}/{v[1]['id']}")[0])
        ok = api(d, "POST", M, crit(cid, TAG + " criteria " + XSS, points=10)); mid = ok[1].get("id") if isinstance(ok[1], dict) else None; ST["crit"] = mid
        up = api(d, "PUT", f"{M}/{mid}", crit(cid, TAG + " criteria edited", points=15)); g = api(d, "GET", f"{M}?yearId={YEAR}"); print("CRITERIA:", str(g[1])[:900])
        mine = next((x for x in (g[1] if isinstance(g[1], list) else []) if x.get("id") == mid), {}); subs = mine.get("subCriteria") or []; ST["sub"] = subs[0].get("id") if subs else None
        r.add("Manual criteria: add (10 points) and edit (15 points)", "functional", M, WD + "Add criteria with one yes/no item worth 10; edit name and points to 15", "Saved; one item worth 15", ok[0] < 300 and up[0] < 300 and mine.get("criteriaName") == TAG + " criteria edited" and len(subs) == 1 and subs[0].get("points") == 15, f"add HTTP {ok[0]}; edit HTTP {up[0]} {str(up[1])[:80]}; criteria {mine.get('criteriaName')}; items {[(x.get('id'), x.get('points')) for x in subs]}", "High", shot=False)
        d.go(f"/districts/{QD}/citation/v2"); d.page.wait_for_timeout(3500); t = flat(d.page.inner_text("main")); imgs = d.page.evaluate("() => document.querySelectorAll('img[src=x]').length"); print("DISTRICT PAGE:", t[:700])
        r.add("District awards setup page shows the category and criteria", "functional", "/districts/[id]/citation/v2", WD + "Open the page", "Category and manual criteria listed; names printed as text", imgs == 0 and len(t) > 80 and "Access Denied" not in t, f"injected img {imgs}; QA names on page: {'QA_TEST_ deep award' in t}; {t[:300]}", "Medium")
    block("setup", setup); d.close()

    c = login(pw, "QA_CA2"); c.go("/"); r.s = c; r.role = "club_admin"
    SV = f"/api/clubs/{QC}/citation/save-manual"

    def claim():
        g0 = api(c, "GET", f"/api/clubs/{QC}/citation?districtId={QD}"); print("CLUB CITATION:", g0[0], str(g0[1])[:900]); sub = ST["sub"]
        ent = lambda pts, **o: [dict(dict(districtId=QD, subCriteriaId=sub, answerValue="yes", pointsEarned=pts, bonusEarned=0), **o)]
        score = lambda: one(f"select concat(coalesce(sum(points_earned),0), '/', coalesce(sum(bonus_earned),0), '/', count(*)) from district_citation_club_entry where fk_club_id={QC} and entry_type='manual' and isdeleted=0")
        neg = api(c, "POST", SV, ent(-5)); s0 = score()
        r.add("Club claim refuses negative points", "validation", "POST " + SV, WC + "Manual Points: save -5 for the QA item", "Refused; nothing saved", neg[0] == 400 and s0.startswith("0"), f"HTTP {neg[0]} {str(neg[1])[:100]}; saved points/bonus/rows {s0}", "High", shot=False)
        ok = api(c, "POST", SV, ent(15)); ok2 = api(c, "POST", SV, ent(15)); s1 = score()
        g1 = api(c, "GET", f"/api/clubs/{QC}/citation?districtId={QD}"); j = g1[1] if isinstance(g1[1], dict) else {}; print("AFTER CLAIM keys:", list(j.keys())[:20], str({k: v for k, v in j.items() if not isinstance(v, (list, dict))})[:400])
        r.add("Club claims the item (yes = 15 points), saved twice", "functional", "POST " + SV, WC + "Manual Points: answer Yes on the QA item, Save; Save again", "One entry of 15 points (the second save updates, no duplicate)", ok[0] < 300 and ok2[0] < 300 and s1.startswith("15") and s1.endswith("/1"), f"HTTP {ok[0]} / {ok2[0]}; saved points/bonus/rows {s1}", "High", shot=False)
        c.go(f"/clubs/{QC}/citation/v2"); c.page.wait_for_timeout(3500); t = flat(c.page.inner_text("main")); g = re.search(r"Grand total \| ([\d,.]+) \| Auto points \| ([\d,.]+) \| Manual points \| ([\d,.]+)", t); gv = [float(v.replace(",", "")) for v in g.groups()] if g else None
        r.add("Club awards page: grand total = auto + manual", "functional", "/clubs/[id]/citation/v2", WC + "Open District Awards", "Manual points 15; Grand total = Auto + Manual", bool(gv) and gv[2] == 15 and abs(gv[0] - gv[1] - gv[2]) < 0.01, f"cards grand/auto/manual {gv}; {t[:200]}", "High")
        big = api(c, "POST", SV, ent(99999, bonusEarned=5000)); s2 = score()
        c.go(f"/clubs/{QC}/citation/v2"); c.page.wait_for_timeout(3000); t2 = flat(c.page.inner_text("main")); g2 = re.search(r"Grand total \| ([\d,.]+)", t2)
        r.add("A club cannot claim more points than the item is worth", "validation", "POST " + SV, WC + "The Save request for the 15-point yes/no item with pointsEarned 99999 and bonus 5000 (the item has no bonus)", "Refused, or stored as 15 with no bonus: the server works out the points from the district's rule", big[0] >= 400 or s2.startswith("15.00/0"), f"HTTP {big[0]} {str(big[1])[:90]}; saved points/bonus/rows now {s2}; the club's Grand total card now shows {g2 and g2.group(1)}", "High", "pointsEarned 99999, bonusEarned 5000", s=c)
        oth = api(c, "POST", SV, ent(7, districtId=1)); o1 = one(f"select count(*) from district_citation_club_entry where fk_club_id={QC} and fk_district_id=1 and isdeleted=0")
        r.add("A club cannot save its claim under another district", "authz", "POST " + SV, WC + "The Save request with districtId 1 (district 5656) for QA_TEST_ Club A", "Refused; no entry under district 5656", oth[0] >= 400 and o1 == "0", f"HTTP {oth[0]} {str(oth[1])[:100]}; entries of the QA club under district 5656: {o1}", "High", shot=False)
        back = api(c, "POST", SV, ent(0, answerValue="")); print("claim reset to 0:", back[0], score())
        m = login(pw, "QA_CA2", mobile=True); m.go(f"/clubs/{QC}/citation/v2"); m.page.wait_for_timeout(2500); ov = m.page.evaluate("() => [document.documentElement.scrollWidth, window.innerWidth]")
        r.add("Club awards page at phone width", "responsive", "/clubs/[id]/citation/v2", "390 px wide", "No sideways page scroll", ov[0] <= ov[1] + 2, f"page width {ov[0]} vs screen {ov[1]}", "Medium", s=m); m.close()
    block("claim", claim); c.close()

    o = login(pw, "club_admin"); o.go("/"); r.s = o

    def outsider():
        res = {"GET categories": api(o, "GET", f"{D}/categories?yearId={YEAR}"), "POST category": api(o, "POST", f"{D}/categories", dict(yearId=YEAR, categoryName="QA_TEST_ deep award hack", sortOrder=9)), "PUT category": api(o, "PUT", f"{D}/categories/{ST['cat']}", dict(yearId=YEAR, categoryName="QA_TEST_ deep award hack", sortOrder=9)),
               "POST manual criteria": api(o, "POST", f"{D}/manual-criteria", crit(ST["cat"], "QA_TEST_ deep award hack")), "PUT manual criteria": api(o, "PUT", f"{D}/manual-criteria/{ST['crit']}", crit(ST["cat"], "QA_TEST_ deep award hack", points=999)),
               "DELETE manual criteria": api(o, "DELETE", f"{D}/manual-criteria/999999999"), "GET club report": api(o, "GET", f"{D}/club-report?yearId={YEAR}"), "GET club points": api(o, "GET", f"{D}/club-points?yearId={YEAR}"),
               "POST description": api(o, "POST", f"{D}/description", dict(yearId=YEAR, description="QA_TEST_ deep award hack")), "GET other club score": api(o, "GET", f"/api/clubs/{QC}/citation?districtId={QD}"),
               "POST other club claim": api(o, "POST", SV, [dict(districtId=QD, subCriteriaId=ST["sub"], answerValue="yes", pointsEarned=3, bonusEarned=0)])}
        hk = one(f"select (select count(*) from district_citation_manual_criteria where fk_district_id={QD} and criteria_name like '%hack%' and coalesce(isdeleted,0)=0) + (select count(*) from district_citation_club_entry where fk_club_id={QC} and created_by=2059)")
        bad = {k: v[0] for k, v in res.items() if v[0] not in (401, 403, 404)}
        r.add("A club admin of another district cannot read or change the QA district's awards setup or the QA club's claim", "authz", D, "Signed in as ROW Test Club admin (district 5656): categories, manual criteria, description, club report, club points of district QA_TEST_9901; score and claim of QA_TEST_ Club A", "Every call refused (403)", not bad and hk == "0", f"NOT refused: {bad}; all statuses { {k: v[0] for k, v in res.items()} }; rows written by this login: {hk}", "Critical", shot=False)
        print("OUTSIDER DETAIL:", {k: (v[0], str(v[1])[:90]) for k, v in res.items()})
    block("outsider", outsider); o.close()

    d = login(pw, "QA_DA2"); d.go("/"); r.s = d; r.role = "district_admin"

    def tidy():
        g = api(d, "GET", f"{D}/manual-criteria?yearId={YEAR}"); cats = api(d, "GET", f"{D}/categories?yearId={YEAR}")
        rep = api(d, "GET", f"{D}/club-report?yearId={YEAR}"); print("CLUB REPORT:", rep[0], str(rep[1])[:500])
        r.add("District club report lists the QA club's score", "functional", "GET " + D + "/club-report", WD + "Club report for 2026-27", "QA_TEST_ Club A with its auto, manual and total points", rep[0] == 200 and "QA_TEST_ Club A" in str(rep[1]), f"HTTP {rep[0]} {str(rep[1])[:300]}", "Medium", shot=False)
        out = []
        for x in (g[1] if isinstance(g[1], list) else []):
            if "QA_TEST_" in str(x.get("criteriaName")) or not x.get("criteriaName"): out.append(("criteria", x.get("id"), api(d, "DELETE", f"{D}/manual-criteria/{x.get('id')}")[0]))
        for x in (cats[1] if isinstance(cats[1], list) else []):
            if "QA_TEST_" in str(x) or not str(x.get("categoryName") or "").strip(): out.append(("category", x.get("id"), api(d, "DELETE", f"{D}/categories/{x.get('id')}")[0]))
        desc = api(d, "GET", f"{D}/description?yearId={YEAR}"); print("DESCRIPTION:", str(desc[1])[:200])
        if "hack" in str(desc[1]): out.append(("description reset", 0, api(d, "POST", f"{D}/description", dict(yearId=YEAR, description=""))[0]))
        g2 = api(d, "GET", f"{D}/manual-criteria?yearId={YEAR}"); c2 = api(d, "GET", f"{D}/categories?yearId={YEAR}")
        r.add("Delete the manual criteria and the category", "functional", "DELETE " + D + "/manual-criteria/{id}", WD + "Delete every QA criteria and category", "Both lists empty again", all(x[2] < 300 for x in out) and "QA_TEST_" not in str(g2[1]) + str(c2[1]), f"deleted {out}; criteria left {len(g2[1]) if isinstance(g2[1], list) else g2[1]}; categories left {len(c2[1]) if isinstance(c2[1], list) else c2[1]}", "High", shot=False)
    block("tidy", tidy); d.close()
    print("ENTRIES LEFT:", flat(sql(f"select pk_id, fk_district_id, fk_question_id, points_earned, bonus_earned, created_by, isdeleted from district_citation_club_entry where fk_club_id={QC}"))[-500:])
    print(r.tally)
