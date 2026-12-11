"""District 5656 > Members & Clubs > District Committee: committee member (non-member) add / validate / edit / search / delete, and a group with a QA member."""
import re, json
from common import *
M, PATH, T = "district-committee", "/district-admin-dashboard/district-committee/committee", "DCM"
R.remove("DEEP-DST-DCM-"); n = [0]
NAME = f"QA_TEST_ deep committee {STAMP}"; NAME2 = f"QA_TEST_ deep committee {STAMP} ed {XSS}"
def case(s, feature, cat, steps, expected, ok, actual, sev="High", data="", role="district_admin", blocked=None, route=PATH):
    n[0] += 1
    rec(s, f"DEEP-DST-DCM-{n[0]:02d}", M, feature, route, role, cat, "District admin 5656 > Members & Clubs > District Committee: " + steps, expected, ok, actual, sev, data, blocked)
rows = lambda like="QA_TEST_ deep": sql(f"select id, fk_year_id y, fk_member_id m, name, mobile, email, district_designation des, club_name club, district_remark rem, profile_photo photo, isdeleted d from district_committee_member where fk_district_id=1 and name like '{like}%' order by 1 desc")
with sync_playwright() as pw:
    s = Session(pw, "district_admin"); p = s.page; reqs = []
    p.on("request", lambda r: r.method in ("POST", "PUT") and "/api/" in r.url and "ommittee" in r.url and reqs.append((r.method, r.url.replace(BASE, ""), r.post_data, r.headers.get("content-type", ""))))
    dlg = p.locator("[role=dialog]").filter(has_text=re.compile("Committee Member")).first
    inp = lambda i: dlg.locator("input:not([type=file]):not([type=hidden])").nth(i)
    def open_add():
        s.go(PATH); p.wait_for_timeout(1200); p.get_by_role("button", name="Add Committee Member").first.click(); inp(1).wait_for(timeout=10000)
    def fill(vals):
        off = dlg.locator("input:not([type=file]):not([type=hidden])").count() - 6
        for i, v in enumerate(vals): inp(i + off).fill(v)
    try:
        open_add(); s.mark(); ab = dlg.get_by_role("button", name="Add", exact=True); dis = ab.is_disabled()
        if not dis: ab.click(); p.wait_for_timeout(1500)
        w = [a for a in s.api if not a.startswith("GET")]
        case(s, "Empty form is refused", "validation", "Add Committee Member; press Add with nothing typed", "Not saved; Name asked for", not [a for a in w if a.endswith(" 200")], f"Add disabled={dis}; calls={w}; message={dismiss(s)!r}")
        # wrong formats
        open_add(); fill([f"QA_TEST_ deep bad {STAMP}", "abc-not-a-phone", "not-an-email", "x" * 320, "y" * 320, "z" * 600]); s.mark()
        if not ab.is_disabled(): ab.click(); p.wait_for_timeout(2500)
        w = [a for a in s.api if not a.startswith("GET")]; msg = dismiss(s); bad = rows("QA_TEST_ deep bad")
        case(s, "Wrong formats: letters as mobile, text as email, 320 / 600 character texts", "validation", "name QA_TEST_ deep bad, mobile 'abc-not-a-phone', email 'not-an-email', designation 320 x, club 320 y, remark 600 z; Add", "Refused with messages for mobile and email (and over-long text refused or cut); no server error",
             not bad and not any(a.endswith(" 500") for a in w), f"calls={w}; message={msg!r}; stored rows={[(r['id'], r['mobile'], r['email'], len(r['des']), len(r['club']), len(r['rem'])) for r in bad]}; dialog text={(dlg.inner_text()[-160:] if dlg.is_visible() else 'closed')!r}", "Medium", data="abc-not-a-phone / not-an-email")
        # valid, every field, photo, double click
        open_add(); fill([NAME, "5550109999", "qa+deepcommittee@kaizeninfotech.com", "QA_TEST_ designation", "QA_TEST_ club", "QA_TEST_ remark"])
        png = [x for x in TMP.glob("QA_TEST_ deep ocv*png")][:1]
        if png:
            dlg.locator("input[type=file]").set_input_files(str(png[0])); p.wait_for_timeout(1500)
            crop = p.locator("[role=dialog]").filter(has_text="Crop Profile Photo")
            if crop.count(): crop.get_by_role("button", name="Save").click(); p.wait_for_timeout(2500); print("crop saved; msg:", dismiss(s))
        s.mark(); reqs.clear()
        try: ab.dblclick(timeout=5000)
        except Exception as e: print("dbl", str(e)[:60])
        p.wait_for_timeout(3500); msg = dismiss(s); s.settle()
        r = [x for x in rows(NAME) if x["name"] == NAME]; print("ROWS", r, "REQ", [(a, b, (c or "")[:300], d) for a, b, c, d in reqs][:2])
        for x in r: R.created("district_committee_member", x["id"], NAME, "UI add", "Delete on the same screen")
        okv = len(r) == 1 and r[0]["mobile"] == "5550109999" and r[0]["email"] == "qa+deepcommittee@kaizeninfotech.com" and r[0]["des"] == "QA_TEST_ designation" and r[0]["club"] == "QA_TEST_ club" and r[0]["rem"] == "QA_TEST_ remark" and r[0]["y"] == "47"
        s.go(PATH); p.wait_for_timeout(1200); t = s.text()
        case(s, "Add a non-member with every field and a photo (double click on Add)", "functional", f"name '{NAME}', mobile 5550109999, email qa+deepcommittee@kaizeninfotech.com, designation, club, remark, PNG photo; double click Add; select; reload the list", "Exactly one row with the typed values, year 47, photo stored; shown in the list",
             okv and NAME in t and "QA_TEST_ designation" in t, f"SQL={r}; in list={NAME in t}; photo stored={bool(r) and r[0]['photo'] not in ('NULL', '')}; calls={[a for a in s.api if not a.startswith('GET')]}; message={msg!r}", data=NAME)
        if reqs:
            b0 = json.loads(reqs[0][2]); res = {}
            for label, ch in (("mobile with letters", {"mobile": "abc-not-a-phone"}), ("mobile of 40 digits", {"mobile": "5" * 40}), ("designation of 320 characters", {"districtDesignation": "x" * 320}), ("year that does not exist", {"yearId": 99999})):
                res[label] = A.call("POST", reqs[0][1], role="district_admin", body=dict(b0, name=f"QA_TEST_ deep bad {STAMP} {label[:6]}", profilePhoto=None, **ch))[:2]
            bad = rows("QA_TEST_ deep bad")
            case(None, "Server checks on mobile, text length and year", "validation", "replay the create call as the district admin with: letters as mobile; 40 digit mobile; 320 character designation; a Rotary year that does not exist", "Each refused with 400 and a message; nothing stored", not bad and not any(v[0] >= 500 for v in res.values()),
                 "; ".join(f"{k}: {v[0]} {str(v[1])[:60]}" for k, v in res.items()) + f"; rows stored={[(x['id'], x['mobile'][:16], x['y'], len(x['des'])) for x in bad]}", "Medium")
        # edit
        p.get_by_role("button", name=re.compile("^Edit " + re.escape(NAME))).first.click(); inp(3).wait_for(timeout=10000); p.wait_for_timeout(800)
        off = dlg.locator("input:not([type=file]):not([type=hidden])").count() - 6; pre = [inp(i + off).input_value() for i in range(6)]
        fill([NAME2, "5550108888", "qa+deepcommittee2@kaizeninfotech.com", "QA_TEST_ des 2", "QA_TEST_ club 2", "QA_TEST_ remark 2"]); s.mark()
        dlg.get_by_role("button", name=re.compile("^(Update|Save)", re.I)).first.click(); p.wait_for_timeout(3500); msg = dismiss(s)
        s.go(PATH); p.wait_for_timeout(1200); r2 = rows(NAME); t = s.text(); inj = p.locator('main img[src="x"]').count()
        okv = len(r2) == 1 and r2[0]["name"] == NAME2 and r2[0]["mobile"] == "5550108888" and r2[0]["email"].endswith("committee2@kaizeninfotech.com") and r2[0]["des"] == "QA_TEST_ des 2" and r2[0]["club"] == "QA_TEST_ club 2" and r2[0]["rem"] == "QA_TEST_ remark 2"
        case(s, "Edit every field (name with script text)", "functional", "Edit the QA row: the form opens with the saved values; change all six fields, Update; reload; select", "Form was pre-filled; all six values saved; photo kept; script text shown as text",
             okv and pre[0] == NAME and inj == 0 and r2[0]["photo"] == r[0]["photo"], f"form pre-filled with={pre}; SQL={r2}; injected img={inj}; message={msg!r}", data=NAME2)
        # search
        sb = p.locator("main input[type=search]").first; sb.fill("5550108888"); p.keyboard.press("Enter"); p.wait_for_timeout(1500); c1 = p.get_by_role("button", name=re.compile("^Edit ")).count(); t1 = NAME in s.text()
        sb.fill("zzzzqqq"); p.keyboard.press("Enter"); p.wait_for_timeout(1500); c0 = p.get_by_role("button", name=re.compile("^Edit ")).count()
        case(s, "Search by mobile", "functional", "search 5550108888 then zzzzqqq", "One row (the QA row); none for nonsense", c1 == 1 and t1 and c0 == 0, f"rows for the mobile={c1}, QA row shown={t1}; rows for nonsense={c0}", "Medium")
        # access
        if reqs:
            m_, u_, b_, ct = reqs[0]; out = {}
            print("CREATE CT", ct, u_)
            body = json.loads(b_) if b_ and b_.strip().startswith("{") else {"name": "x", "yearId": 47}
            for k in list(body):
                if body[k] == NAME: body[k] = f"QA_TEST_ deep authz {STAMP}"
            for role in ("club_admin", "QA_AG1", "QA_DA2"): out[role] = A.call(m_, u_, role=role, body=body)[0]
            if r2: out["QA_DA2 delete"] = A.call("DELETE", u_.rstrip("/") + "/" + r2[0]["id"], role="QA_DA2")[0]
            az = rows("QA_TEST_ deep authz"); still = [x for x in rows(NAME) if x["d"] == "0"]
            case(None, "Club admin, an AG and another district's admin cannot add or delete committee members of 5656", "authz", f"replay {m_} {u_} as club admin (ROW Test Club), QA_AG1 and QA_DA2 (district 484); DELETE the QA row as QA_DA2", "403 each; nothing stored; QA row still there", all(v in (401, 403, 404) for v in out.values()) and not az and bool(still), f"answers={out}; rows stored={len(az)}; QA row still live={bool(still)}", "Critical", role="QA_DA2")
        # phone
        p.set_viewport_size({"width": 390, "height": 844}); s.go(PATH); p.wait_for_timeout(1000)
        ov = p.evaluate("() => document.documentElement.scrollWidth - window.innerWidth"); vis = p.get_by_role("button", name="Add Committee Member").first.is_visible()
        case(s, "Phone width 390", "responsive", "open at 390 wide", "No sideways page scroll; Add reachable", ov <= 4 and vis, f"page {ov}px wider than screen; Add visible={vis}", "Low")
        p.set_viewport_size({"width": 1440, "height": 900})
    except Exception as e:
        print("ERROR", str(e)[:500]); p.screenshot(path=str(TMP / "dst_committee_fail.png"))
        case(s, "Script stopped", "functional", "see actual", "-", False, "automation stopped: " + str(e)[:300], "Medium")
    finally:
        for guard in range(5):
            s.go(PATH); p.wait_for_timeout(1200); b = p.get_by_role("button", name=re.compile("^Delete QA_TEST_ deep"))
            if not b.count(): break
            s.mark(); b.first.click(); p.wait_for_timeout(1200); print("confirm:", confirm(s), "| msg:", dismiss(s)); p.wait_for_timeout(1500)
        left = [x for x in rows() if x["d"] == "0"]
        case(s, "Delete the QA committee rows", "functional", "press Delete on each QA_TEST_ deep row and confirm; select", "Gone from the list; isdeleted=1", not left and "QA_TEST_ deep" not in s.text(), f"live QA rows left={[(x['id'], x['name'][:40]) for x in left]}; all QA rows={[(x['id'], x['d']) for x in rows()]}; calls={s.calls()}")
    s.close()
