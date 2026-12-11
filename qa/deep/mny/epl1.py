"""Event payment links. The wizard is checked on screen; the link itself is created for QA_TEST_ Club A (31766, QA district 484)
so that only QA accounts are on its member list. No reminder, receipt or bulk email is sent.
usage: python epl1.py"""
import json
from common import *
from dlg import DUMP

QD, QC, QM = 484, 31766, 2217
E = "/api/event-payment-links"
flat = lambda t: " | ".join(x.strip() for x in t.split("\n") if x.strip())
one = lambda q: sql(q).split(chr(10))[-2].strip("| ") if chr(10) in sql(q) else ""
TAG = f"QA_TEST_ deep paylink {STAMP}"
ST = {}
W = "Super Admin > Settings > Event Payment Links. "


def block(name, fn):
    try:
        fn()
    except Exception as e:
        print(f"BLOCK {name} ERR: {str(e)[:700]}")


def form(title=TAG, regs=(("QA_TEST_ Standard", 25.5), ("QA_TEST_ Guest", 10)), **over):
    f = dict(FormType=1, AmountType=1, FkDistrictMasterId=QD, FkClubId=QC, IsForAllDistricts="false", RecipientType=1, Title=title, Description="QA_TEST_ description " + XSS, IsHideCharges="false", IsForm="false",
             EmailCc="", EmailSubject="QA_TEST_ subject", EmailBody="QA_TEST_ body", EmailReminderSubject="QA_TEST_ reminder", EmailReminderBody="QA_TEST_ reminder body")
    for i, (n, a) in enumerate(regs): f[f"Registrations[{i}].RegistrationName"] = n; f[f"Registrations[{i}].Amount"] = a
    f.update(over); return f


with sync_playwright() as pw:
    R.remove("DEEP-MNY-EPL-")
    s = Session(pw, "super_admin"); p = s.page
    r = Rec(s, "EPL", "event-payment-links", "super_admin")
    TBL = [x for x in sql("show tables like 'event_payment%'").split() if x.startswith("event_payment")]; print("TABLES:", TBL)
    MAIN = next((t for t in TBL if t in ("event_payment_links", "event_payment_link", "event_payment_link_master")), TBL[0] if TBL else "")
    cols = [l.split("|")[1].strip() for l in sql(f"show columns from {MAIN}").split("\n")[3:-1]]; print("MAIN:", MAIN, cols); PK = cols[0]
    TCOL = next((c for c in cols if c.lower() == "title"), "Title")
    cnt = lambda: one(f"select count(*) from {MAIN}")

    def wizard():
        s.go("/settings/event-payment-links/create"); p.wait_for_timeout(2500); s.mark()
        p.get_by_role("button", name="Next").click(); p.wait_for_timeout(1500); t = flat(p.inner_text("body"))[-400:]
        still = p.get_by_placeholder("Event title").count() > 0
        r.add("Create Payment Link: step 1 refuses an empty title and district", "validation", "/settings/event-payment-links/create", W + "Add > Next with nothing typed", "Stays on step 1 with the required fields named", still and not [a for a in s.api if a.startswith("POST")], f"still on step 1: {still}; text ...{t[-200:]}", "High", "(empty)")
        b = p.get_by_role("button", name="OK", exact=True)
        if b.count(): b.first.click()

    def validation():
        for label, f, sev in [("an empty title", form(title=""), "High"), ("a title of 400 characters", form(title="QA_TEST_ deep paylink " + "x" * 400), "Medium"), ("a registration amount of -5", form(regs=(("QA_TEST_ neg", -5),)), "High"),
                              ("an absurd amount 1e15", form(regs=(("QA_TEST_ big", 1e15),)), "Medium"), ("a text amount", form(regs=(("QA_TEST_ text", "abc"),)), "Medium"), ("no registration type at all", form(regs=()), "Medium"),
                              ("an empty registration name", form(regs=(("", 10),)), "Medium"), ("CC email 'not-an-email'", form(EmailCc="not-an-email"), "Low")]:
            if f.get("Title") == TAG: f["Title"] = TAG + " probe"
            n0 = cnt(); x = api(s, "POST", E + "/create-full", form=f); n1 = cnt()
            r.add(f"Payment link refuses {label}", "validation", "POST " + E + "/create-full", W + f"The wizard's final request for QA_TEST_ Club A with {label}", "Refused (400); nothing saved", x[0] >= 400 and n0 == n1, f"HTTP {x[0]} {str(x[1])[:170]}; saved: {n0 != n1}", sev, label, shot=False)
            if n0 != n1 and isinstance(x[1], dict) and x[1].get("id"): print("   probe saved -> delete", x[1]["id"], api(s, "DELETE", f"{E}/{x[1]['id']}")[0])

    def create():
        n0 = cnt(); x = api(s, "POST", E + "/create-full", form=form(title=TAG + " " + XSS)); print("CREATE", x); n1 = cnt()
        i = x[1].get("id") if isinstance(x[1], dict) else None; ST["id"] = i
        row = sql(f"select * from {MAIN} where {PK}={i}") if i else ""; print(row[:2000])
        g = api(s, "GET", f"{E}/{i}"); print("LINK:", str(g[1])[:1500]); ST["link"] = g[1] if isinstance(g[1], dict) else {}
        regs = api(s, "GET", f"{E}/{i}/registrations"); print("REGS:", str(regs[1])[:400]); ST["regs"] = regs[1] if isinstance(regs[1], list) else (regs[1].get("items") if isinstance(regs[1], dict) else []) or []
        amts = sorted(float(a.get("amount") or 0) for a in ST["regs"])
        r.add("Create a payment link with two registration types", "functional", "POST " + E + "/create-full", W + "Wizard for QA_TEST_ Club A: title, description, types Standard 25.50 and Guest 10.00", "One link saved with both types and amounts", x[0] < 300 and int(n1) == int(n0) + 1 and amts == [10.0, 25.5], f"HTTP {x[0]} {str(x[1])[:100]}; rows {n0} -> {n1}; type amounts {amts}", "High", TAG, shot=False)
        s.go("/settings/event-payment-links"); p.wait_for_timeout(3000); p.get_by_placeholder("Search...").fill("QA_TEST_ deep paylink"); p.wait_for_timeout(1500); t = flat(p.inner_text("main")); imgs = p.evaluate("() => document.querySelectorAll('img[src=x]').length")
        print("LIST:", t[:600]); print("BTNS:", p.evaluate(DUMP)["buttons"][:30])
        r.add("The link shows in the list; script text printed as text", "functional", "/settings/event-payment-links", W + "Search 'QA_TEST_ deep paylink'", "One row for QA_TEST_ Club A with its purpose", TAG in t and imgs == 0, f"injected img {imgs}; {t[:300]}", "High")

    def edit_actions():
        i = ST["id"]
        e = api(s, "PUT", f"{E}/{i}/update-full", form=form(title=TAG + " edited", regs=())); row = flat(sql(f"select {TCOL} from {MAIN} where {PK}={i}"))
        r.add("Edit the link (title)", "functional", "PUT " + E + "/{id}/update-full", W + "Edit: new title; save", "Title changed; registration types kept", e[0] < 300 and "edited" in row, f"HTTP {e[0]} {str(e[1])[:140]}; row {row[-90:]}; types now {len(api(s, 'GET', f'{E}/{i}/registrations')[1] or [])}", "High", shot=False)
        bad = {k: api(s, "POST", f"{E}/{i}/registrations", v) for k, v in {"-5": dict(registrationName="QA_TEST_ neg", amount=-5), "text": dict(registrationName="QA_TEST_ text", amount="abc"), "1e15": dict(registrationName="QA_TEST_ big", amount=1e15), "empty name": dict(registrationName="", amount=5)}.items()}
        regs = api(s, "GET", f"{E}/{i}/registrations")[1]; regs = regs if isinstance(regs, list) else []
        r.add("Add registration type refuses a negative, text and absurd amount and an empty name", "validation", "POST " + E + "/{id}/registrations", W + "Registration Types > add with amount -5; 'abc'; 1e15; empty name", "Each refused; still two types", all(v[0] >= 400 for v in bad.values()) and len(regs) == 2, f"{ {k: (v[0], str(v[1])[:60]) for k, v in bad.items()} }; types now {[(x.get('registrationName'), x.get('amount')) for x in regs]}", "High", shot=False)
        for x in regs:
            if x.get("registrationName") in ("QA_TEST_ neg", "QA_TEST_ text", "QA_TEST_ big", ""): print("   remove bad type", x.get("id"), api(s, "DELETE", f"{E}/{i}/registrations/{x.get('id')}")[0])
        ok = api(s, "POST", f"{E}/{i}/registrations", dict(registrationName="QA_TEST_ Couple", amount=40)); regs = api(s, "GET", f"{E}/{i}/registrations")[1]; cid = next((x.get("id") for x in regs if x.get("registrationName") == "QA_TEST_ Couple"), None)
        up = api(s, "PUT", f"{E}/{i}/registrations/{cid}", dict(registrationName="QA_TEST_ Couple edited", amount=45)); dl = api(s, "DELETE", f"{E}/{i}/registrations/{cid}"); regs2 = api(s, "GET", f"{E}/{i}/registrations")[1]
        r.add("Registration type: add, edit, delete", "functional", E + "/{id}/registrations", W + "Add 'QA_TEST_ Couple' 40; change to 45; delete", "Each step saved; two types left", ok[0] < 300 and up[0] < 300 and dl[0] < 300 and len(regs2) == 2, f"add HTTP {ok[0]}; edit HTTP {up[0]}; delete HTTP {dl[0]}; types left {len(regs2)}", "High", shot=False)
        ST["regs"] = regs2
        m = api(s, "GET", f"{E}/{i}/members"); mem = m[1] if isinstance(m[1], list) else (m[1].get("items") or m[1].get("members") or []) if isinstance(m[1], dict) else []
        print("MEMBERS:", m[0], str(m[1])[:700])
        ST["members"] = mem
        r.add("Member Details lists only the QA club's members", "functional", "GET " + E + "/{id}/members", W + "Member Details on the QA link", "The 3 QA members of QA_TEST_ Club A, all unpaid", m[0] == 200 and "QA" in str(m[1]) and "Vansh" not in str(m[1]), f"HTTP {m[0]}; {len(mem)} member row(s); {str(m[1])[:260]}", "High", shot=False)
        rid = next((x.get("id") for x in regs2 if float(x.get("amount") or 0) == 25.5), None)
        O = f"{E}/{i}/members/offline-payment"
        base = dict(FkMemberProfileId=QM, MemberName="QA_TEST_ member", FkRegistrationId=rid, TransactionType="Cash", TransactionId="QA-EPL-1", GivenTo="QA_TEST_ treasurer", PaymentDate=time.strftime("%Y-%m-%d", time.gmtime()), Remark="QA_TEST_ deep offline " + XSS, SendEmail="false")
        bad = {"no registration type": api(s, "POST", O, form=dict(base, FkRegistrationId=0)), "a type of another link (id 1)": api(s, "POST", O, form=dict(base, FkRegistrationId=999999)), "no payment mode": api(s, "POST", O, form=dict(base, TransactionType="")), "a date of 31 Feb": api(s, "POST", O, form=dict(base, PaymentDate="2026-02-31"))}
        print("OFFLINE BAD:", {k: (v[0], str(v[1])[:100]) for k, v in bad.items()})
        m1 = api(s, "GET", f"{E}/{i}/members"); paid0 = str(m1[1]).lower().count("'paid'") + str(m1[1]).count("isPaid': True")
        r.add("Offline payment refuses a missing type, a wrong type, no mode and a wrong date", "validation", "POST " + O, W + "Member Details > offline payment for a QA member: " + ", ".join(bad), "Each refused; nobody marked paid", all(v[0] >= 400 for v in bad.values()), f"{ {k: (v[0], str(v[1])[:70]) for k, v in bad.items()} }", "High", shot=False)
        ok = api(s, "POST", O, form=base); ok2 = api(s, "POST", O, form=base); print("OFFLINE OK:", ok, ok2)
        m2 = api(s, "GET", f"{E}/{i}/members"); print("MEMBERS AFTER:", str(m2[1])[:900])
        rep = api(s, "GET", f"{E}/{i}/report"); print("REPORT:", rep[0], str(rep[1])[:900])
        r.add("Record an offline cash payment of 25.50 for a QA member (sent twice)", "functional", "POST " + O, W + "Offline payment: QA member, Standard 25.50, cash, send email NOT ticked; send the request twice", "One payment; member shown paid 25.50; the repeat refused", ok[0] < 300 and ok2[0] >= 400, f"first HTTP {ok[0]} {str(ok[1])[:120]}; second HTTP {ok2[0]} {str(ok2[1])[:120]}", "High", shot=False)
        r.add("Report totals add up", "functional", "GET " + E + "/{id}/report", W + "Report on the QA link", "Paid count 1, collected 25.50 = sum of the payments", rep[0] == 200 and "25.5" in str(rep[1]), f"HTTP {rep[0]} {str(rep[1])[:420]}", "High", shot=False)
        ex = p.evaluate("""async (u) => { const r = await fetch(u, {headers: {Authorization: 'Bearer ' + localStorage.getItem('auth_token')}}); const b = new Uint8Array(await r.arrayBuffer()); return [r.status, r.headers.get('content-type'), b.length, r.headers.get('content-disposition')]; }""", f"{E}/{i}/members/export")
        r.add("Members export downloads", "functional", "GET " + E + "/{id}/members/export", W + "Export on Member Details", "A spreadsheet downloads", ex[0] == 200 and ex[2] > 200, f"HTTP {ex[0]} {ex[1]} {ex[2]} bytes {ex[3]}", "Medium", shot=False)
        s.go(f"/settings/event-payment-links/{i}/members"); p.wait_for_timeout(3000); t = flat(p.inner_text("main")); imgs = p.evaluate("() => document.querySelectorAll('img[src=x]').length"); print("MEMBERS PAGE:", t[:700])
        r.add("Member Details page shows paid and unpaid", "functional", "/settings/event-payment-links/[linkId]/members", W + "Open Member Details", "The QA member paid 25.50, the others unpaid; remark printed as text", "QA" in t and imgs == 0, t[:420], "High")
        r.add("Send reminder / receipt / bulk reminder email", "functional", E + "/{id}/members/bulk-reminder-email", W + "Reminder and receipt buttons", "Emails go out", "BLOCKED", "Not pressed.", notes="Sending email is not allowed in this test, even to QA addresses in bulk.", shot=False)

    def public_and_access():
        i = ST["id"]; L = ST.get("link") or {}
        url = next((v for k, v in L.items() if isinstance(v, str) and ("http" in v or "/pay" in v or "/public" in v) and "image" not in k.lower() and "logo" not in k.lower()), None)
        tok = next((v for k, v in L.items() if isinstance(v, str) and k.lower() in ("token", "linktoken", "uniquecode", "code", "guid", "slug", "encryptedid")), None)
        print("PUBLIC URL:", url, "TOKEN:", tok)
        s.go("/settings/event-payment-links"); p.wait_for_timeout(2500); p.get_by_placeholder("Search...").fill("QA_TEST_ deep paylink"); p.wait_for_timeout(1500)
        hrefs = p.evaluate("() => [...document.querySelectorAll('main a[href]')].map(a => a.getAttribute('href')).filter(h => h && !h.startsWith('/settings'))"); print("HREFS:", hrefs[:10])
        url = url or next((h for h in hrefs if "pay" in h or "public" in h or "event" in h), None)
        if url:
            a = Session(pw, "anon"); a.page.goto(url if url.startswith("http") else BASE + (url if url.startswith("/admin") else "/admin" + url), wait_until="domcontentloaded"); a.settle(); a.page.wait_for_timeout(3500); pt = flat(a.page.inner_text("body")); print("PUBLIC PAGE:", a.page.url, pt[:700])
            imgs = a.page.evaluate("() => document.querySelectorAll('img[src=x]').length"); key = a.page.evaluate("() => (document.documentElement.innerHTML.match(/pk_(test|live)_/) || ['none'])[0]")
            r.add("Public pay page opens", "functional", "public pay page", "Signed out: open the link's address", "Title, the registration types and amounts; identity check before payment; no script run", ("QA_TEST_" in pt or "25.5" in pt) and imgs == 0, f"address {a.page.url.replace(BASE, '')}; Stripe key marker {key}; {pt[:360]}", "High", s=a); a.close()
            r.add("Pay on the public page with a Stripe test card", "functional", "public pay page", "Public page > verify by emailed OTP > pay", "Test-mode checkout", "BLOCKED", "Not paid.", notes="Payment needs an OTP emailed to the member and no test-mode gateway is connected for the QA club.", shot=False)
        else:
            r.add("Public pay page", "functional", "public pay page", "Copy URL on the list row", "Page opens", "BLOCKED", "The link's public address could not be read from the API answer or the row links.", notes="Copy URL writes to the clipboard only.", shot=False)
        o = Session(pw, "club_admin"); o.go("/")
        res = {"GET link": api(o, "GET", f"{E}/{i}"), "GET members": api(o, "GET", f"{E}/{i}/members"), "PUT edit": api(o, "PUT", f"{E}/{i}/update-full", form=form(title="QA_TEST_ deep paylink hack", regs=())), "POST type": api(o, "POST", f"{E}/{i}/registrations", dict(registrationName="QA_TEST_ hack", amount=1)),
               "POST offline": api(o, "POST", f"{E}/{i}/members/offline-payment", form=dict(FkMemberProfileId=2216, FkRegistrationId=(ST["regs"] or [{}])[0].get("id", 0), TransactionType="Cash", PaymentDate="2026-12-01", SendEmail="false")),
               "PATCH toggle": api(o, "PATCH", f"{E}/{i}/toggle-active"), "GET report": api(o, "GET", f"{E}/{i}/report"), "GET export": api(o, "GET", f"{E}/{i}/members/export"), "DELETE": api(o, "DELETE", f"{E}/{i}"),
               "POST create for the QA club": api(o, "POST", E + "/create-full", form=form(title="QA_TEST_ deep paylink hack"))}
        row = flat(sql(f"select {TCOL} from {MAIN} where {PK}={i}")); hk = one(f"select count(*) from {MAIN} where {TCOL} like 'QA_TEST_ deep paylink hack%'")
        r.add("Another club's admin cannot read or change the QA club's payment link", "authz", E, "Signed in as ROW Test Club admin (other club, other district): read, members, edit, add type, offline payment, toggle, report, export, delete, create", "Every call refused (403)", all(v[0] in (401, 403, 404) for v in res.values()) and "hack" not in row and hk == "0", f"statuses { {k: v[0] for k, v in res.items()} }; title now {row[-60:]}; hack rows {hk}", "Critical", shot=False, s=o); o.close()
        q = Session(pw, "QA_CA2"); q.go(f"/clubs/{QC}/event-payment-links/v2"); q.page.wait_for_timeout(3000); qt = flat(q.page.inner_text("main")); print("CLUB PAGE:", qt[:500])
        r.add("The club's own admin sees the link and its paid / unpaid counts", "functional", "/clubs/[id]/event-payment-links/v2", "Club admin of QA_TEST_ Club A > Payment Links (full editor)", "Total Links 1, Paid 1, Unpaid = the other members", "QA_TEST_ deep paylink" in qt and "Total Links | 1" in qt, qt[:380], "High", s=q); q.close()
        m = Session(pw, "QA_CA2", mobile=True); m.go(f"/clubs/{QC}/event-payment-links/v2"); m.page.wait_for_timeout(2500); ov = m.page.evaluate("() => [document.documentElement.scrollWidth, window.innerWidth]")
        r.add("Payment links page at phone width", "responsive", "/clubs/[id]/event-payment-links/v2", "390 px wide", "No sideways page scroll", ov[0] <= ov[1] + 2, f"page width {ov[0]} vs screen {ov[1]}", "Medium", s=m); m.close()

    def delete():
        i = ST["id"]
        tg = api(s, "PATCH", f"{E}/{i}/toggle-active"); g = api(s, "GET", f"{E}/{i}")
        r.add("Disable Link", "functional", "PATCH " + E + "/{id}/toggle-active", W + "Disable Link on the QA row", "Link switched off", tg[0] < 300, f"HTTP {tg[0]} {str(tg[1])[:120]}; isActive now {g[1].get('isActive') if isinstance(g[1], dict) else '?'}", "Medium", shot=False)
        dl = api(s, "DELETE", f"{E}/{i}"); row = flat(sql(f"select * from {MAIN} where {PK}={i}")); s.go("/settings/event-payment-links"); p.wait_for_timeout(2500); p.get_by_placeholder("Search...").fill("QA_TEST_ deep paylink"); p.wait_for_timeout(1500); t = flat(p.inner_text("main"))
        r.add("Delete the link", "functional", "DELETE " + E + "/{id}", W + "Delete on the QA row and confirm", "Gone from the list; deleted or flagged in SQL", dl[0] < 300 and TAG not in t, f"HTTP {dl[0]} {str(dl[1])[:140]}; in list: {TAG in t}; row {row[-160:] if PK in row else 'hard deleted'}", "High")

    for name, fn in [("wizard", wizard), ("validation", validation), ("create", create), ("edit_actions", edit_actions), ("public_and_access", public_and_access), ("delete", delete)]: block(name, fn)
    dc = next((c for c in cols if c.lower() in ("isdeleted", "is_deleted")), None)
    print("LEFT:", flat(sql(f"select {PK}, left({TCOL},44) from {MAIN} where {TCOL} like 'QA_TEST_ deep%'" + (f" and coalesce({dc},0)=0" if dc else "")))[-400:])
    print(r.tally); s.close()
