"""District side in the QA district (484, QA_DA2): donation campaign cycle, auto questions of District Awards, district wallet.
usage: python n1.py"""
import json
from common import *

QD, QC, YEAR = 484, 31766, 47
flat = lambda t: " | ".join(x.strip() for x in t.split("\n") if x.strip())
one = lambda q: sql(q).split(chr(10))[-2].strip("| ") if chr(10) in sql(q) else ""
A = f"/api/districts/{QD}/donation-campaigns"
T = f"/api/districts/{QD}/donation-receipt-template"
D = f"/api/district-modules/{QD}/citation"
TAG = f"QA_TEST_ deep ddonation {STAMP}"
d0 = time.strftime("%Y-%m-%d", time.gmtime()); d1 = time.strftime("%Y-%m-%d", time.gmtime(time.time() + 20 * 86400))
WD = "District admin of QA_TEST_9901 > "


def block(name, fn):
    try:
        fn()
    except Exception as e:
        print(f"BLOCK {name} ERR: {str(e)[:600]}")


def rawget(page, url, auth=True):
    return page.evaluate("""async ([u, a]) => { const h = {}; if (a) h.Authorization = 'Bearer ' + localStorage.getItem('auth_token'); const r = await fetch(u, {headers: h}); const b = new Uint8Array(await r.arrayBuffer()); return [r.status, r.headers.get('content-type'), b.length, new TextDecoder('latin1').decode(b.slice(0, 300))]; }""", [url, auth])


def width(pw, role, path):
    m = Session(pw, role, mobile=True); m.go(path); m.page.wait_for_timeout(2500); ov = m.page.evaluate("() => [document.documentElement.scrollWidth, window.innerWidth]"); return m, ov


with sync_playwright() as pw:
    remove_ids([f"DEEP-MNY-{g}-{n:02d}" for g, a, b in (("DDN", 1, 30), ("DWL", 1, 15)) for n in range(a, b)])
    d = Session(pw, "QA_DA2"); p = d.page
    r = Rec(d, "DDN", "donations", "district_admin")

    def donations():
        d.go("/district-admin-dashboard/donations"); p.wait_for_timeout(2500); t0 = flat(p.inner_text("main")); print("PAGE:", t0[:400])
        base = dict(title=TAG + " " + XSS, description="QA_TEST_ " + XSS, imageUrl=None, goalAmount=1000, tiers=[10, 20, 40], allowCustom=True, minAmount=5, startDate=d0, endDate=d1, isActive=True)
        bad = {"an empty title": dict(title=""), "a negative goal -100": dict(goalAmount=-100), "smallest amount -5": dict(minAmount=-5), "end date before start": dict(endDate="2026-01-01"), "a text suggested amount": dict(tiers=["abc"])}
        res = {k: api(d, "POST", A, dict(dict(base, title=TAG + " probe"), **v)) for k, v in bad.items()}
        r.add("District campaign refuses empty title, negative goal, negative smallest amount, wrong dates, text amount", "validation", "POST " + A, WD + "Donations > New campaign: the Save request with " + "; ".join(bad), "Each refused (400)", all(400 <= v[0] < 500 for v in res.values()), f"{ {k: (v[0], str(v[1].get('message') if isinstance(v[1], dict) else v[1])[:50]) for k, v in res.items()} }", "High", shot=False)
        for v in res.values():
            if v[0] < 300 and isinstance(v[1], dict): print("   probe delete", api(d, "DELETE", f"{A}/{v[1].get('id')}")[0])
        # through the screen
        p.get_by_role("button", name="New campaign").first.click(); p.wait_for_timeout(1000); dl = p.locator("[role=dialog]:visible").last
        dl.locator("input").first.fill(base["title"]); dl.locator("textarea").fill(base["description"]); nums = dl.locator("input[type=number]"); nums.nth(0).fill("1000"); nums.nth(1).fill("5")
        dl.get_by_placeholder("25, 50, 100").fill("10, 20, 40"); dates = dl.locator("input[type=date]"); dates.nth(0).fill(d0); dates.nth(1).fill(d1)
        d.mark(); dl.get_by_role("button", name="Save", exact=True).dblclick(); p.wait_for_timeout(3500)
        n = one(f"select count(*) from donation_campaigns where title like '{TAG}%' and scope_type='district' and scope_id={QD}"); i = int(one(f"select coalesce(max(pk_campaign_id),0) from donation_campaigns where title like '{TAG}%'")); cur = one(f"select currency from donation_campaigns where pk_campaign_id={i}")
        t = flat(p.inner_text("main")); imgs = p.evaluate("() => document.querySelectorAll('img[src=x]').length")
        r.add("Create a district campaign on the screen (double click on Save)", "functional", "/district-admin-dashboard/donations", WD + "Donations > New campaign: every field; double click Save", "Exactly one campaign, listed; script text printed as text", n == "1" and TAG in t and imgs == 0, f"rows {n} (id {i}, currency {cur}); calls {d.calls()}; injected img {imgs}", "High", TAG)
        e = api(d, "PUT", f"{A}/{i}", dict(base, title=TAG + " edited", goalAmount=2500)); row = one(f"select concat(title, ' / ', goal_amount) from donation_campaigns where pk_campaign_id={i}")
        r.add("Edit the district campaign", "functional", "PUT " + A + "/{id}", WD + "Edit: new title, goal 2,500", "Saved", e[0] < 300 and "edited / 2500" in row, f"HTTP {e[0]}; row {row}", "High", shot=False)
        d.go(f"/district-admin-dashboard/donations/{i}"); p.wait_for_timeout(3000); t = flat(p.inner_text("main")); ex = rawget(p, f"{A}/{i}/export"); qr = rawget(p, f"{A}/{i}/qr")
        r.add("District campaign page, donor list export and QR", "functional", "/district-admin-dashboard/donations/[campaignId]", WD + "Open the campaign; Donor list (Excel); QR code", "0 raised of 2,500, no donations; a workbook and an image download", "2,500" in t and "0 raised" in t.replace("₹", "").replace("$", "") and ex[0] == 200 and ex[2] > 1000 and qr[0] == 200, f"{t[:200]}; export HTTP {ex[0]} {ex[2]} bytes; QR HTTP {qr[0]} {qr[1]}", "High")
        a = Session(pw, "anon"); a.page.goto(f"{BASE}/admin/public/donate/{i}", wait_until="domcontentloaded"); a.settle(); a.page.wait_for_timeout(3000); pt = flat(a.page.inner_text("body")); imgs = a.page.evaluate("() => document.querySelectorAll('img[src=x]').length")
        r.add("Public page of the district campaign", "functional", "/public/donate/[id]", "Signed out: open the district campaign's giving page", "District name, title, goal, the amounts 10 / 20 / 40, other amount; links to Terms and Privacy", TAG in pt and "40" in pt and imgs == 0 and "Privacy" in pt, pt[:330], "High", s=a)
        a.page.set_viewport_size({"width": 390, "height": 800}); a.page.wait_for_timeout(1200); ov = a.page.evaluate("() => [document.documentElement.scrollWidth, window.innerWidth]")
        r.add("Public giving page at phone width", "responsive", "/public/donate/[id]", "390 px wide", "No sideways page scroll", ov[0] <= ov[1] + 2, f"page width {ov[0]} vs screen {ov[1]}", "Medium", s=a); a.close()
        old = api(d, "GET", T)[1]["template"]; new = dict(old, legalName="QA_TEST_ deep district org", taxStatement="QA_TEST_ tax no 123", signatoryName="QA_TEST_ signer", signatoryTitle="QA_TEST_ role", body="QA_TEST_ deep dletter Dear {donor_name}, thank you for {amount} {currency} to {campaign}.")
        st = api(d, "PUT", T, new); pv = p.evaluate("""async ([u, b]) => { const r = await fetch(u, {method: 'POST', headers: {'Content-Type': 'application/json', Authorization: 'Bearer ' + localStorage.getItem('auth_token')}, body: JSON.stringify(b)}); const x = new Uint8Array(await r.arrayBuffer()); return [r.status, Array.from(x)]; }""", [T + "/preview", new])
        txt = ""
        try:
            import fitz
            txt = " ".join(pg.get_text() for pg in fitz.open(stream=bytes(pv[1]), filetype="pdf"))
        except Exception as ex2:
            txt = "PDF text not read: " + str(ex2)[:80]
        txt = " ".join(txt.split()); print("LETTER PDF TEXT:", txt[:600])
        rs = api(d, "PUT", T, old); back = api(d, "GET", T)[1]["template"] == old
        r.add("Tax receipt letter: sample PDF carries the saved wording", "functional", "/district-admin-dashboard/donations/receipt-letter", WD + "Receipt letter: organisation name, letter text with placeholders, tax statement, signer; Sample PDF", "PDF shows the organisation, the tax statement, the signer, and the placeholders filled with sample values (no raw {amount})", st[0] < 300 and pv[0] == 200 and "QA_TEST_ deep district org" in txt and "QA_TEST_ tax no 123" in txt and "QA_TEST_ signer" in txt and "{amount}" not in txt and "{donor_name}" not in txt, f"save HTTP {st[0]}; PDF {len(pv[1])} bytes; text: {txt[:300]}; template put back: {back}", "High", shot=False)
        o = Session(pw, "district_admin"); o.go("/")
        res = {"GET list": api(o, "GET", A), "POST": api(o, "POST", A, dict(base, title="QA_TEST_ deep ddonation hack")), "PUT": api(o, "PUT", f"{A}/{i}", dict(base, title="QA_TEST_ deep ddonation hack")), "DELETE": api(o, "DELETE", f"{A}/{i}"), "GET export": api(o, "GET", f"{A}/{i}/export"), "PUT letter": api(o, "PUT", T, dict(body="QA_TEST_ hack"))}
        hk = one("select count(*) from donation_campaigns where title like 'QA_TEST_ deep ddonation hack%'")
        r.add("Another district's admin cannot read or change these campaigns", "authz", A, "Signed in as the district 5656 admin: list, create, edit, delete, export, receipt letter of district QA_TEST_9901", "All refused (403)", all(v[0] in (401, 403, 404) for v in res.values()) and hk == "0", f"statuses { {k: v[0] for k, v in res.items()} }; hack rows {hk}", "Critical", shot=False, s=o); o.close()
        m, ov = width(pw, "QA_DA2", "/district-admin-dashboard/donations")
        r.add("District donations page at phone width", "responsive", "/district-admin-dashboard/donations", "390 px wide", "No sideways page scroll", ov[0] <= ov[1] + 2, f"page width {ov[0]} vs screen {ov[1]}", "Medium", s=m); m.close()
        dl2 = api(d, "DELETE", f"{A}/{i}"); pub = p.evaluate("""async (u) => { const r = await fetch(u); return r.status; }""", f"/api/public/donations/{i}"); left = one(f"select count(*) from donation_campaigns where scope_type='district' and scope_id={QD} and isdeleted=0")
        r.add("Delete the district campaign", "functional", "DELETE " + A + "/{id}", WD + "Delete the QA campaign", "Deleted; public page closed", dl2[0] < 300 and pub >= 400 and left == "0", f"HTTP {dl2[0]}; public API now {pub}; live district campaigns {left}", "High", shot=False)
    block("donations", donations)

    r2 = Rec(d, "CIT", "citation", "district_admin", start=49)
    Q = f"{D}/auto-questions"

    def autoq():
        for x in api(d, "GET", f"{Q}?yearId={YEAR}")[1]: print("   leftover auto question removed", x["id"], api(d, "DELETE", f"{Q}/{x['id']}")[0])
        acts = api(d, "GET", "/api/district-modules/citation/activities")[1]
        cats = api(d, "GET", f"{D}/categories?yearId={YEAR}")[1]; cat = cats[0]["id"]; aid = next(a.get("id") for a in acts if a.get("id") not in (16, 17, 22, 23))
        q = lambda **o: dict(dict(yearId=YEAR, categoryId=cat, activityId=aid, points=10, isBonus=False, bonusPoints=0, minBonus=0, maxBonus=0, sortOrder=1, perUnit=1, subItems=[]), **o)
        n = lambda: one(f"select count(*) from district_citation_auto_question where fk_district_id={QD} and coalesce(isdeleted,0)=0")
        for label, body, sev in [("negative points -10", q(points=-10), "High"), ("absurd points 2000000000", q(points=2000000000), "Medium"), ("a category of another district (id 1)", q(categoryId=1), "High"), ("an activity that does not exist (999999)", q(activityId=999999), "Medium"),
                                 ("a goal-only activity (Annual Fund, id 16)", q(activityId=16), "Medium"), ("a bonus range of 50 to 5", q(isBonus=True, bonusPoints=5, minBonus=50, maxBonus=5), "Medium"), ("a year that does not exist", q(yearId=999999), "Medium")]:
            n0 = n(); x = api(d, "POST", Q, body); n1 = n()
            r2.add(f"Auto question refuses {label}", "validation", "POST " + Q, WD + f"District Awards > Auto Questions > add with {label}", "Refused (400); nothing saved", 400 <= x[0] < 500 and n0 == n1, f"HTTP {x[0]} {str(x[1])[:140]}; saved: {n0 != n1}", sev, label, shot=False)
            if x[0] < 300 and isinstance(x[1], dict) and x[1].get("id"): print("   probe delete", x[1]["id"], api(d, "DELETE", f"{Q}/{x[1]['id']}")[0])
        ok = api(d, "POST", Q, q()); i = ok[1].get("id"); dup = api(d, "POST", Q, q()); lst = api(d, "GET", f"{Q}?yearId={YEAR}")[1]; mine = [x for x in lst if x.get("activityId") == aid]
        r2.add("Add an auto question (10 points per item); the same one again", "functional", "POST " + Q, WD + "Auto Questions > add: QA category, first activity, 10 points; send the same again", "Saved once; the repeat of the same activity in the same category refused", ok[0] < 300 and dup[0] >= 400 and len(mine) == 1, f"first HTTP {ok[0]}; second HTTP {dup[0]} {str(dup[1])[:90]}; questions for that activity {len(mine)}", "Medium", shot=False)
        up = api(d, "PUT", f"{Q}/{i}", q(points=25, perUnit=2)); lst = api(d, "GET", f"{Q}?yearId={YEAR}")[1]; row = next((x for x in lst if x.get("id") == i), {})
        r2.add("Edit the auto question (25 points per 2)", "functional", "PUT " + Q + "/{id}", WD + "Edit: 25 points, per 2 units", "Saved and read back", up[0] < 300 and row.get("points") == 25 and row.get("perUnit") == 2, f"HTTP {up[0]} {str(up[1])[:80]}; now points {row.get('points')} per {row.get('perUnit')}", "High", shot=False)
        d.go(f"/districts/{QD}/citation/v2"); p.wait_for_timeout(3000); p.locator("button:visible, [role=tab]:visible, a:visible").filter(has_text="Auto Questions").first.click(); p.wait_for_timeout(2000); t = flat(p.inner_text("main"))
        r2.add("Auto Questions tab lists the question", "functional", "/districts/[id]/citation/v2", WD + "District Awards > Auto Questions", "The QA question with its activity and 25 points", "25" in t and "Auto" in t, t[t.find("Auto Questions"):][:330], "Medium")
        o = Session(pw, "club_admin"); o.go("/"); res = {"GET": api(o, "GET", f"{Q}?yearId={YEAR}"), "POST": api(o, "POST", Q, q(points=99)), "PUT": api(o, "PUT", f"{Q}/{i}", q(points=99)), "DELETE": api(o, "DELETE", f"{Q}/{i}")}; o.close()
        row = next((x for x in api(d, "GET", f"{Q}?yearId={YEAR}")[1] if x.get("id") == i), {})
        r2.add("A club admin of another district cannot read or change the auto questions", "authz", Q, "Signed in as ROW Test Club admin: list, add, edit, delete in district QA_TEST_9901", "All refused (403)", all(v[0] in (401, 403, 404) for v in res.values()) and row.get("points") == 25, f"statuses { {k: v[0] for k, v in res.items()} }; question still 25 points: {row.get('points') == 25}", "Critical", shot=False)
        m, ov = width(pw, "QA_DA2", f"/districts/{QD}/citation/v2")
        r2.add("District awards setup at phone width", "responsive", "/districts/[id]/citation/v2", "390 px wide", "No sideways page scroll", ov[0] <= ov[1] + 2, f"page width {ov[0]} vs screen {ov[1]}", "Medium", s=m); m.close()
        for x in api(d, "GET", f"{Q}?yearId={YEAR}")[1]: print("   delete auto question", x["id"], (dl := api(d, "DELETE", f"{Q}/{x['id']}"))[0])
        left = api(d, "GET", f"{Q}?yearId={YEAR}")[1]
        r2.add("Delete the auto question", "functional", "DELETE " + Q + "/{id}", WD + "Delete the QA question", "List empty again", left == [], f"questions left {len(left)}", "High", shot=False)

    r3 = Rec(d, "DWL", "wallet", "district_admin")

    def wallet():
        d.go("/district-admin-dashboard/wallet"); p.wait_for_timeout(7000); t = flat(p.inner_text("main")); print("DWALLET:", t[:900]); bal = re.search(r"Email balance \| ([\d,]+)", t); api_bal = api(d, "GET", f"/api/credit-management/district/{QD}/balance")[1]
        r3.add("District wallet shows the district's email balance", "functional", "/district-admin-dashboard/wallet", WD + "Wallet & Credits", "Balance = the district's unexpired credits minus used (50 after the earlier credit test)", bool(bal) and int(bal.group(1).replace(",", "")) == api_bal.get("emailRemaining"), f"page {bal and bal.group(1)}; API {api_bal}; {t[:200]}", "High")
        o5 = Session(pw, "district_admin"); o5.go("/district-admin-dashboard/wallet"); o5.page.wait_for_timeout(7000); t5 = flat(o5.page.inner_text("main")); print("WALLET 5656:", t5[:500]); o5.close()
        r3.add("District wallet page content (compared with district 5656)", "functional", "/district-admin-dashboard/wallet", "Open Wallet as the QA district admin and as the district 5656 admin (read only)", "Balance, price per credit and the top-up form, or a clear reason why not", len(t) > 120, f"QA district page: {t[:200]!r}; district 5656 page: {t5[:260]!r}", "Medium")
        inp = p.locator("main input[type=number]").first; out = {}
        if inp.count():
            for v in ("-5", "0", "5", "25"):
                inp.fill(v); p.wait_for_timeout(800); b = p.locator("main button").filter(has_text=re.compile("^Pay")).first; out[v] = (b.inner_text().strip(), "disabled" if b.is_disabled() else "ENABLED")
        r3.add("District top-up refuses negative, zero and below the minimum", "validation", "/district-admin-dashboard/wallet", WD + "Wallet: type -5, 0, 5; then 25", "Pay disabled for the bad amounts", bool(out) and all(out[v][1] == "disabled" for v in ("-5", "0", "5")), f"{out}", "High")
        bad = {"amount -5": api(d, "POST", "/api/wallet/create-order", dict(scope="district", clubId=0, districtId=QD, creditType="Email", amount=-5)), "district 5656": api(d, "POST", "/api/wallet/create-order", dict(scope="district", clubId=0, districtId=1, creditType="Email", amount=10)), "ROW Test Club": api(d, "POST", "/api/wallet/create-order", dict(scope="club", clubId=31753, districtId=0, creditType="Email", amount=10))}
        r3.add("A top-up order is refused for a bad amount and for another district or its club", "authz", "POST /api/wallet/create-order", WD + "The Pay request with amount -5; for district 5656; for ROW Test Club", "All refused; no credits added", all(v[0] >= 400 for v in bad.values()), f"{ {k: (v[0], str(v[1])[:60]) for k, v in bad.items()} }", "Critical", shot=False)
        m, ov = width(pw, "QA_DA2", "/district-admin-dashboard/wallet")
        r3.add("District wallet at phone width", "responsive", "/district-admin-dashboard/wallet", "390 px wide", "No sideways page scroll", ov[0] <= ov[1] + 2, f"page width {ov[0]} vs screen {ov[1]}", "Medium", s=m); m.close()
        for path in ("/district-admin-dashboard/payment-accounts", "/district-admin-dashboard/subscription", "/district-admin-dashboard/grants"):
            m, ov = width(pw, "QA_DA2", path); tt = flat(m.page.inner_text("main"))[:160]
            r3.add(f"{path} opens at phone width", "responsive", path, "390 px wide", "Page renders; no sideways page scroll", ov[0] <= ov[1] + 2 and len(tt) > 40, f"page width {ov[0]} vs screen {ov[1]}; {tt}", "Medium", s=m); m.close()
    block("wallet", wallet)
    for x in (r, r2, r3): print(x.tally)
    d.close()
