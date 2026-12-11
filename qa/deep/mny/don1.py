"""Donation campaigns and receipt letter (ROW Test Club admin). No donation is paid: the public page is only opened and
the donate call is sent with refused amounts only. The receipt letter is saved and put back.
usage: python don1.py"""
import json
from common import *
from dlg import DUMP

PG = "/club-admin-dashboard/donations"
A = f"/api/clubs/{CLUB}/donation-campaigns"
T = f"/api/clubs/{CLUB}/donation-receipt-template"
W = "ROW Test Club admin > Donations. "
flat = lambda t: " | ".join(x.strip() for x in t.split("\n") if x.strip())
one = lambda q: sql(q).split(chr(10))[-2].strip("| ") if chr(10) in sql(q) else ""
TAG = f"QA_TEST_ deep donation {STAMP}"
d0 = time.strftime("%Y-%m-%d", time.gmtime()); d1 = time.strftime("%Y-%m-%d", time.gmtime(time.time() + 20 * 86400))


def block(name, fn):
    try:
        fn()
    except Exception as e:
        print(f"BLOCK {name} ERR: {str(e)[:600]}")


def rawget(s, url):
    return s.page.evaluate("""async (u) => { const r = await fetch(u, {headers: {Authorization: 'Bearer ' + localStorage.getItem('auth_token')}}); const b = new Uint8Array(await r.arrayBuffer()); return [r.status, r.headers.get('content-type'), b.length, new TextDecoder('latin1').decode(b.slice(0, 600))]; }""", url)


with sync_playwright() as pw:
    R.remove("DEEP-MNY-DON-")
    s = Session(pw, "club_admin"); p = s.page
    r = Rec(s, "DON", "donations", "club_admin")
    ST = {"body": None}
    p.on("request", lambda q: ST.__setitem__("body", q.post_data) if q.method == "POST" and q.url.endswith("/donation-campaigns") else None)

    def create():
        s.go(PG); p.wait_for_timeout(2000); print("LIST BEFORE:", flat(p.inner_text("main"))[:500])
        p.get_by_role("button", name="New campaign").first.click(); p.wait_for_timeout(1000)
        dl = p.locator("[role=dialog]:visible").last; s.mark()
        dl.get_by_role("button", name="Save", exact=True).click(); p.wait_for_timeout(1500)
        r.add("New campaign refuses an empty title", "validation", PG, W + "New campaign > Save with nothing typed", "Not saved; title required", not [a for a in s.api if a.startswith("POST")] and dl.is_visible(), f"dialog still open: {dl.is_visible()}; POSTs: {[a for a in s.api if a.startswith('POST')]}", "High", "(empty)")
        dl.locator("input[type=text]").first.fill(TAG + " " + XSS); dl.locator("textarea").fill("QA_TEST_ description " + XSS)
        nums = dl.locator("input[type=number]"); nums.nth(0).fill("1000"); nums.nth(1).fill("5")
        dl.get_by_placeholder("25, 50, 100").fill("10, 20, 40")
        dates = dl.locator("input[type=date]"); dates.nth(0).fill(d0); dates.nth(1).fill(d1)
        s.mark(); dl.get_by_role("button", name="Save", exact=True).dblclick(); p.wait_for_timeout(3500)
        row = sql(f"select * from donation_campaigns where title like '{TAG}%'"); print("ROW:", row[:1800])
        n = one(f"select count(*) from donation_campaigns where title like '{TAG}%'")
        ST["id"] = int(one(f"select coalesce(max(pk_campaign_id),0) from donation_campaigns where title like '{TAG}%'") or 0) if "pk_campaign_id" in row else 0
        print("BODY:", ST["body"]); t = flat(p.inner_text("main")); imgs = p.evaluate("() => document.querySelectorAll('img[src=x]').length")
        r.add("Create a campaign with every field (double click on Save)", "functional", PG, W + "New campaign: title, description, goal 1000, suggested 10/20/40, dates, smallest 5; double click Save", "Exactly one campaign row with the typed values; listed", n == "1" and "1000" in row and TAG in t, f"rows: {n}; calls {s.calls()}; row {flat(row)[-420:]}", "High", TAG)
        r.add("Script text in title and description shows as text", "validation", PG, W + "Read the list after saving a title with script text", "Printed as text", imgs == 0 and "onerror" in t, f"injected img elements: {imgs}", "High", XSS)

    def validation():
        b = json.loads(ST["body"]); ST["base"] = b; print("KEYS:", list(b.keys()))
        key = lambda *c: next((k for k in b if k.lower() in c), c[0])
        kt, kg, km, ks, ke, kst = key("title"), key("goalamount", "goal"), key("minamount", "minimumamount", "smallestamount"), key("suggestedamounts", "presetamounts", "suggested"), key("enddate", "endsat"), key("startdate", "startsat")
        for label, over, sev in [("empty title", {kt: ""}, "High"), ("title of 300 characters", {kt: "QA_TEST_ deep donation " + "x" * 300}, "Medium"), ("negative goal -100", {kg: -100}, "High"), ("absurd goal 1e15", {kg: 1e15}, "Medium"),
                                 ("smallest amount 0", {km: 0}, "High"), ("smallest amount -5", {km: -5}, "High"), ("negative suggested amount", {ks: [-5, 10] if isinstance(b.get(ks), list) else "-5, 10"}, "High"),
                                 ("text suggested amount", {ks: ["abc"] if isinstance(b.get(ks), list) else "abc, xyz"}, "Medium"), ("end date before start date", {ke: "2026-01-01", kst: d0}, "Medium")]:
            n0 = one("select count(*) from donation_campaigns"); st, j = api(s, "POST", A, dict(b, **{kt: TAG + " probe"}, **over)); n1 = one("select count(*) from donation_campaigns")
            r.add(f"Campaign refuses {label}", "validation", "POST " + A, W + f"The Save request with {label}", "Refused (400) with a clear message", st >= 400 and n0 == n1, f"HTTP {st} {str(j)[:200]}; row saved: {n0 != n1}", sev, str(over)[:120], shot=False)
            if n0 != n1 and isinstance(j, dict) and j.get("id"): print("  probe delete", j["id"], api(s, "DELETE", f"{A}/{j['id']}")[0])
        for x in [x for x in sql(f"select pk_campaign_id from donation_campaigns where fk_club_id={CLUB} and title like 'QA_TEST_ deep donation%probe%' and coalesce(isdeleted,0)=0").split() if x.isdigit()]:
            print("  probe delete", x, api(s, "DELETE", f"{A}/{x}")[0])

    def edit_and_views():
        i = ST["id"]; b = dict(ST["base"]); kt = next(k for k in b if k.lower() == "title"); kg = next((k for k in b if k.lower() in ("goalamount", "goal")), None)
        b[kt] = TAG + " edited"
        if kg: b[kg] = 2500
        st, j = api(s, "PUT", f"{A}/{i}", b); row = flat(sql(f"select title, goal_amount from donation_campaigns where pk_campaign_id={i}"))
        s.go(PG); p.wait_for_timeout(2500); t = flat(p.inner_text("main"))
        r.add("Edit the campaign (title and goal)", "functional", "PUT " + A + "/{id}", W + "Edit: new title and goal 2500 (the Edit dialog's request); reload the list", "SQL and list show the new values", st < 300 and "edited" in row and "2500" in row and TAG + " edited" in t, f"HTTP {st}; row {row[-120:]}; list {t[:300]}", "High")
        s.go(f"{PG}/{i}"); p.wait_for_timeout(3000); t = flat(p.inner_text("main")); print("DETAIL PAGE:", t[:900]); print("BUTTONS:", p.evaluate(DUMP)["buttons"][:30])
        raised = re.findall(r"(?:Raised|Collected|Total)[^|]*\| ?[^\d|-]*([\d,.]+)", t)
        r.add("Campaign page: donations list and totals with no donations", "functional", PG + "/[campaignId]", W + "Open the campaign", "Title, goal 2,500, raised 0, an empty donations list (clear empty state)", TAG + " edited" in t and ("2,500" in t or "2500" in t), t[:420], "High")
        ex = rawget(s, f"{A}/{i}/export"); qr = rawget(s, f"{A}/{i}/qr")
        r.add("Donations export and QR code", "functional", A + "/{id}/export", W + "Export and QR on the campaign page (their requests)", "A spreadsheet / CSV downloads (header row, no donors yet); QR is an image", ex[0] == 200 and ex[2] > 20 and qr[0] == 200 and ("image" in str(qr[1]) or "svg" in str(qr[1]) or "PNG" in qr[3][:8]), f"export HTTP {ex[0]} {ex[1]} {ex[2]} bytes starts {ex[3][:60]!r}; QR HTTP {qr[0]} {qr[1]} {qr[2]} bytes", "High", shot=False)
        a = Session(pw, "anon"); a.page.goto(f"{BASE}/admin/public/donate/{i}", wait_until="domcontentloaded"); a.settle(); a.page.wait_for_timeout(3000); pt = flat(a.page.inner_text("body")); print("PUBLIC:", pt[:700])
        imgs = a.page.evaluate("() => document.querySelectorAll('img[src=x]').length")
        keymode = a.page.evaluate("() => (document.documentElement.innerHTML.match(/pk_(test|live)_/) || ['none'])[0]")
        r.add("Public donate page opens", "functional", "/public/donate/[id]", "Signed out: open the campaign's public page", "Title, description as text, the suggested amounts 10 / 20 / 40, own amount with smallest 5", TAG in pt and "20" in pt and imgs == 0, f"Stripe key seen in page: {keymode}; injected img: {imgs}; page: {pt[:380]}", "High", s=a)
        out = {}
        for amt in (-5, 0, 1, "abc", 1e12):
            out[str(amt)] = a.page.evaluate("""async ([u, b]) => { const r = await fetch(u, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(b)}); return [r.status, (await r.text()).slice(0, 160)]; }""", [f"/api/public/donations/{i}/donate", dict(amount=amt, donorName="QA_TEST_ donor", donorEmail="qa+donor@example.org", name="QA_TEST_ donor", email="qa+donor@example.org")])
        dn = one(f"select count(*) from donations where fk_campaign_id={i}")
        r.add("Public donate refuses negative, zero, below-minimum, text and absurd amounts", "validation", "POST /api/public/donations/{id}/donate", "Signed out: the Donate request with amount -5, 0, 1 (smallest is 5), 'abc', 1e12", "Each refused (400); no donation or checkout created", all(v[0] >= 400 for v in out.values()) and dn == "0", f"{ {k: v[0] for k, v in out.items()} }; messages {[v[1][:70] for v in out.values()][:3]}; donation rows: {dn}", "High", shot=False, s=a)
        a.close()
        r.add("Pay a donation with a Stripe test card", "functional", "/public/donate/[id]", "Public page > Donate", "Checkout in test mode takes 4242...; donation appears in the campaign with a receipt", "BLOCKED", f"Not paid. Stripe key marker in the page: {keymode}.", notes="The page does not show which Stripe mode the club's payout account is in before checkout starts, and ROW Test Club has no connected payout account to take a test payment; starting a checkout was not risked on the production database.", shot=False)

    def letter():
        g = api(s, "GET", T); old = g[1]; print("TEMPLATE:", str(old)[:500])
        s.go(PG + "/receipt-letter"); p.wait_for_timeout(2500); t = flat(p.inner_text("main")); print("LETTER PAGE:", t[:600]); print("INPUTS:", json.dumps(p.evaluate(DUMP)["inputs"])[:600])
        old = old["template"]; k = "body"; new = dict(old, legalName="QA_TEST_ deep org", taxStatement="QA_TEST_ tax statement", signatoryName="QA_TEST_ signer", signatoryTitle="QA_TEST_ role")
        new[k] = f"QA_TEST_ deep letter {STAMP} {XSS} Dear {{donor_name}}"
        st, j = api(s, "PUT", T, new); back = api(s, "GET", T)[1]["template"]
        pv = p.evaluate("""async ([u, b]) => { const r = await fetch(u, {method: 'POST', headers: {'Content-Type': 'application/json', Authorization: 'Bearer ' + localStorage.getItem('auth_token')}, body: JSON.stringify(b)}); const x = new Uint8Array(await r.arrayBuffer()); return [r.status, r.headers.get('content-type'), x.length, new TextDecoder('latin1').decode(x.slice(0, 300))]; }""", [T + "/preview", new])
        r.add("Receipt letter: save the wording and preview it", "functional", PG + "/receipt-letter", W + f"Receipt letter: change '{k}', save, read back, preview", "Saved text read back; preview returns the letter (PDF) with the text; script text not run", st < 300 and STAMP in str(back.get(k)) and back.get("signatoryName") == "QA_TEST_ signer" and pv[0] == 200 and pv[3].startswith("%PDF"), f"PUT {st}; read back has new text: {STAMP in str(back.get(k))}; preview HTTP {pv[0]} {pv[1]} {pv[2]} bytes starts {pv[3][:30]!r}", "High")
        big = api(s, "PUT", T, dict(old, **{k: "x" * 200000}))
        rs = api(s, "PUT", T, old); again = api(s, "GET", T)[1]["template"]
        r.add("Receipt letter refuses a 200,000 character body", "validation", "PUT " + T, W + "Save a 200,000 character letter", "Refused (400)", big[0] >= 400, f"HTTP {big[0]} {str(big[1])[:140]}", "Medium", shot=False)
        print("letter restored:", rs[0], again == old)
        ST["letter_restored"] = again == old

    def access():
        i = ST["id"]
        o = Session(pw, "QA_CA2"); o.go("/")
        res = {"GET list": api(o, "GET", A), "GET one": api(o, "GET", f"{A}/{i}"), "POST": api(o, "POST", A, dict(ST["base"], title="QA_TEST_ deep donation hack")), "PUT": api(o, "PUT", f"{A}/{i}", dict(ST["base"], title="QA_TEST_ deep donation hack")),
               "DELETE": api(o, "DELETE", f"{A}/{i}"), "GET export": api(o, "GET", f"{A}/{i}/export"), "PUT letter": api(o, "PUT", T, dict(body="QA_TEST_ hack"))}
        hk = one("select count(*) from donation_campaigns where title like 'QA_TEST_ deep donation hack%'"); alive = one(f"select count(*) from donation_campaigns where pk_campaign_id={i} and title like '%edited%'")
        r.add("Another club's admin cannot read or change these campaigns", "authz", A, "Signed in as the club admin of QA_TEST_ Club A: list, read, create, edit, delete, export, receipt letter of ROW Test Club", "All refused (403)", all(v[0] in (401, 403, 404) for v in res.values()) and hk == "0" and alive == "1", f"statuses { {k: v[0] for k, v in res.items()} }; hack rows {hk}", "Critical", shot=False, s=o)
        o.close()
        own = api(s, "POST", f"/api/districts/{DIST}/donation-campaigns", dict(ST["base"], title="QA_TEST_ deep donation hack district"))
        r.add("A club admin cannot create a district campaign", "authz", f"/api/districts/{DIST}/donation-campaigns", W + "Send the create request to the district scope", "Refused (403)", own[0] in (401, 403), f"HTTP {own[0]} {str(own[1])[:120]}", "Critical", shot=False)
        if own[0] < 300 and isinstance(own[1], dict): print("  !! district campaign made", own[1])
        m = Session(pw, "club_admin", mobile=True); m.go(PG); m.page.wait_for_timeout(2500); ov = m.page.evaluate("() => [document.documentElement.scrollWidth, window.innerWidth]")
        r.add("Donations page at phone width", "responsive", PG, "ROW Test Club admin, 390 px wide", "No sideways page scroll", ov[0] <= ov[1] + 2, f"page width {ov[0]} vs screen {ov[1]}", "Medium", s=m); m.close()

    def delete():
        i = ST["id"]; s.go(PG); p.wait_for_timeout(2500); print("ROW BUTTONS:", p.evaluate(DUMP)["buttons"][:30]); s.mark()
        b = p.get_by_role("button", name=re.compile("Delete")).first
        if b.count():
            b.click(); p.wait_for_timeout(1000); c = p.locator("[role=alertdialog]:visible, [role=dialog]:visible").last.get_by_role("button", name=re.compile("^(Delete|Confirm|Yes|OK)"))
            if c.count(): c.last.click()
            p.wait_for_timeout(2500)
        else:
            print("no Delete button on the list; using the delete request", api(s, "DELETE", f"{A}/{i}"))
        row = flat(sql(f"select * from donation_campaigns where pk_campaign_id={i}")); s.go(PG); p.wait_for_timeout(2000); gone = TAG not in p.inner_text("main")
        pub = p.evaluate("""async (u) => { const r = await fetch(u); return [r.status, (await r.text()).slice(0, 120)]; }""", f"/api/public/donations/{i}")
        r.add("Delete the campaign", "functional", PG, W + "Delete the QA campaign and confirm", "Gone from the list; SQL deleted or flagged; public page closed", gone and pub[0] >= 400, f"UI delete button found: {bool(b.count())}; calls {s.calls()}; gone from list: {gone}; public API now HTTP {pub[0]} {pub[1][:80]}; row: {row[-200:] if 'pk_campaign_id' in row else 'hard deleted'}", "High")

    for name, fn in [("create", create), ("validation", validation), ("edit_and_views", edit_and_views), ("letter", letter), ("access", access), ("delete", delete)]: block(name, fn)
    print("LEFT:", flat(sql(f"select pk_campaign_id, left(title,40), is_active from donation_campaigns where title like 'QA_TEST_ deep%'"))[-400:])
    print(r.tally); s.close()
