"""Event payment links, second pass: remove the probe links of epl1.py, then a clean cycle on one QA link
(types kept on edit, offline payment, report totals, public page, club page, delete).
usage: python epl2.py"""
import json
from common import *

QD, QC, QM = 484, 31766, 2217
E = "/api/event-payment-links"
flat = lambda t: " | ".join(x.strip() for x in t.split("\n") if x.strip())
one = lambda q: sql(q).split(chr(10))[-2].strip("| ") if chr(10) in sql(q) else ""
TAG = f"QA_TEST_ deep paylink {STAMP}"
ST = {}
W = "Super Admin > Settings > Event Payment Links. "
REGS = (("QA_TEST_ Standard", 25.5), ("QA_TEST_ Guest", 10))


def block(name, fn):
    try:
        fn()
    except Exception as e:
        print(f"BLOCK {name} ERR: {str(e)[:700]}")


def form(title=TAG, regs=REGS, **over):
    f = dict(FormType=1, AmountType=1, FkDistrictMasterId=QD, FkClubId=QC, IsForAllDistricts="false", RecipientType=1, Title=title, Description="QA_TEST_ description " + XSS, IsHideCharges="false", IsForm="false",
             EmailCc="", EmailSubject="QA_TEST_ subject", EmailBody="QA_TEST_ body", EmailReminderSubject="QA_TEST_ reminder", EmailReminderBody="QA_TEST_ reminder body")
    for i, (n, a) in enumerate(regs): f[f"Registrations[{i}].RegistrationName"] = n; f[f"Registrations[{i}].Amount"] = a
    f.update(over); return f


def raw(page, url, auth=True):
    return page.evaluate("""async ([u, a]) => { const h = {}; if (a && localStorage.getItem('auth_token')) h.Authorization = 'Bearer ' + localStorage.getItem('auth_token'); const r = await fetch(u, {headers: h}); return [r.status, (await r.text()).slice(0, 400)]; }""", [url, auth])


with sync_playwright() as pw:
    remove_ids([f"DEEP-MNY-EPL-{n:02d}" for n in [13, 14, 16, 17, 18, 22, 23, 25, 28] + list(range(30, 60))])
    s = Session(pw, "super_admin"); p = s.page; s.go("/settings/event-payment-links"); p.wait_for_timeout(2000)
    r = Rec(s, "EPL", "event-payment-links", "super_admin", start=29)

    def cleanup():
        ids = [int(x) for x in sql(f"select pk_id from event_payment_links where fk_club_id={QC} and coalesce(isdeleted,0)=0").split() if x.isdigit()]; print("QA links alive:", ids)
        first = None
        for i in ids:
            g = api(s, "GET", f"{E}/{i}")[1]; d0 = None
            if isinstance(g, dict) and g.get("isActive"):
                d0 = api(s, "DELETE", f"{E}/{i}"); first = first or d0; api(s, "PATCH", f"{E}/{i}/toggle-active")
            print("   removed", i, "active-delete:", d0 and d0[0], "->", api(s, "DELETE", f"{E}/{i}")[0])
        if first:
            r.add("Delete on an active link is refused with a clear answer", "functional", "DELETE " + E + "/{id}", W + "Delete a QA link that is still active (the list offers Delete only after Disable Link)", "Refused with 400 / 409 and the reason", first[0] in (400, 409), f"HTTP {first[0]} {str(first[1])[:130]}", "Low", shot=False)
        print("alive now:", one(f"select count(*) from event_payment_links where fk_club_id={QC} and coalesce(isdeleted,0)=0"))
    block("cleanup", cleanup)

    def cycle():
        x = api(s, "POST", E + "/create-full", form=form(title=TAG + " " + XSS)); i = x[1].get("id"); ST["id"] = i
        L = api(s, "GET", f"{E}/{i}")[1]; ST["key"] = L.get("payKey"); print("LINK keys:", [k for k in L if "key" in k.lower() or "active" in k.lower()], "payKey present:", bool(ST["key"]))
        e = api(s, "PUT", f"{E}/{i}/update-full", form=form(title=TAG + " edited")); regs = api(s, "GET", f"{E}/{i}/registrations")[1]; title = one(f"select Title from event_payment_links where pk_id={i}")
        r.add("Edit the link: title changed, registration types kept", "functional", "PUT " + E + "/{id}/update-full", W + "Edit: new title, the two types unchanged; save", "Title changed; still Standard 25.50 and Guest 10.00 (no duplicates)", e[0] < 300 and title.endswith("edited") and sorted(float(a["amount"]) for a in regs) == [10.0, 25.5], f"HTTP {e[0]}; title {title[-30:]}; types {[(a['registrationName'], a['amount']) for a in regs]}", "High", shot=False)
        bad = {k: api(s, "POST", f"{E}/{i}/registrations", v) for k, v in {"-5": dict(registrationName="QA_TEST_ neg", amount=-5), "text": dict(registrationName="QA_TEST_ text", amount="abc"), "1e15": dict(registrationName="QA_TEST_ big", amount=1e15), "empty name": dict(registrationName="", amount=5)}.items()}
        regs1 = api(s, "GET", f"{E}/{i}/registrations")[1]
        r.add("Add registration type refuses a negative, text and absurd amount and an empty name", "validation", "POST " + E + "/{id}/registrations", W + "Registration Types > add with amount -5; 'abc'; 1e15; empty name", "Each refused; still two types", all(v[0] >= 400 for v in bad.values()) and len(regs1) == len(regs), f"{ {k: v[0] for k, v in bad.items()} }; e.g. {str(bad['-5'][1])[-160:]}; types now {len(regs1)}", "High", shot=False)
        ok = api(s, "POST", f"{E}/{i}/registrations", dict(registrationName="QA_TEST_ Couple", amount=40)); cid = next((a["id"] for a in api(s, "GET", f"{E}/{i}/registrations")[1] if a["registrationName"] == "QA_TEST_ Couple"), 0)
        up = api(s, "PUT", f"{E}/{i}/registrations/{cid}", dict(registrationName="QA_TEST_ Couple edited", amount=45)); a45 = one(f"select Amount from event_payment_registrations where pk_id={cid}"); dl = api(s, "DELETE", f"{E}/{i}/registrations/{cid}"); regs2 = api(s, "GET", f"{E}/{i}/registrations")[1]
        r.add("Registration type: add, edit, delete", "functional", E + "/{id}/registrations", W + "Add 'QA_TEST_ Couple' 40; change to 45; delete", "Each step saved; two types left", ok[0] < 300 and up[0] < 300 and a45.startswith("45") and dl[0] < 300 and len(regs2) == 2, f"add HTTP {ok[0]}; edit HTTP {up[0]} (amount in SQL {a45}); delete HTTP {dl[0]}; types left {len(regs2)}", "High", shot=False)
        rid = next(a["id"] for a in regs2 if float(a["amount"]) == 25.5); O = f"{E}/{i}/members/offline-payment"
        base = dict(FkMemberProfileId=QM, MemberName="QA_TEST_ AG Two", FkRegistrationId=rid, TransactionType="Cash", TransactionId="QA-EPL-1", GivenTo="QA_TEST_ treasurer", PaymentDate=time.strftime("%Y-%m-%d", time.gmtime()), Remark="QA_TEST_ deep offline " + XSS, SendEmail="false")
        n0 = one(f"select count(*) from event_payment_members where fk_event_payment_link_id={i}") if "fk_event_payment_link_id" in sql("show columns from event_payment_members") else "?"
        print("MEMBER COLS:", " ".join(l.split("|")[1].strip() for l in sql("show columns from event_payment_members").split("\n")[3:-1])[:600])
        bad = {"registration type 0 (none chosen)": api(s, "POST", O, form=dict(base, FkMemberProfileId=2216, MemberName="QA_TEST_ Club Admin Two", FkRegistrationId=0)), "a registration type that does not exist (999999)": api(s, "POST", O, form=dict(base, FkMemberProfileId=2215, MemberName="QA_TEST_ District Admin Two", FkRegistrationId=999999))}
        m0 = api(s, "GET", f"{E}/{i}/members")[1]
        r.add("Offline payment refuses a missing or wrong registration type", "validation", "POST " + O, W + "Member Details > offline payment for a QA member with: " + "; ".join(bad), "Each refused; the member stays unpaid", all(v[0] >= 400 for v in bad.values()), f"{ {k: (v[0], str(v[1])[:60]) for k, v in bad.items()} }; members now paid: {[(m.get('memberName'), m.get('amount')) for m in m0 if m.get('isPaid')]}", "High", "FkRegistrationId 0 / 999999", shot=False)
        ok = api(s, "POST", O, form=base); ok2 = api(s, "POST", O, form=base); m1 = api(s, "GET", f"{E}/{i}/members")[1]; mine = [m for m in m1 if m.get("fkMemberProfileId") == QM or m.get("memberName") == "QA_TEST_ AG Two"]
        print("OFFLINE:", ok, ok2, "| MINE:", str(mine)[:500])
        r.add("Record an offline cash payment of 25.50 for a QA member (sent twice)", "functional", "POST " + O, W + "Offline payment: QA_TEST_ AG Two, Standard 25.50, cash, send email NOT ticked; the same request sent twice", "One paid row of 25.50 for the member; the repeat refused", ok[0] < 300 and ok2[0] >= 400 and len([m for m in mine if m.get("isPaid")]) == 1 and float(mine[0].get("amount") or 0) == 25.5, f"first HTTP {ok[0]} {str(ok[1])[:80]}; second HTTP {ok2[0]} {str(ok2[1])[:100]}; this member's rows {[(m.get('isPaid'), m.get('amount'), m.get('registrationType')) for m in mine]}", "High", shot=False)
        rep = api(s, "GET", f"{E}/{i}/report")[1]; rm = rep.get("members") or []; print("REPORT:", str({k: v for k, v in rep.items() if k != 'members'})[:500], "| rows", [(m.get("memberName"), m.get("registrationName"), m.get("amount")) for m in rm])
        tot = next((v for k, v in rep.items() if "total" in k.lower() and isinstance(v, (int, float))), None)
        r.add("Report: rows and total", "functional", "GET " + E + "/{id}/report", W + "Report on the QA link", "Every paid row carries its type and amount; total = sum of the rows", bool(rm) and all(m.get("registrationName") and float(m.get("amount") or 0) > 0 for m in rm) and (tot is None or abs(tot - sum(float(m.get('amount') or 0) for m in rm)) < 0.01), f"rows (name, type, amount) {[(m.get('memberName'), m.get('registrationName'), m.get('amount')) for m in rm]}; total field {tot}", "High", shot=False)
        s.go(f"/settings/event-payment-links/{i}/members"); p.wait_for_timeout(3000); t = flat(p.inner_text("main")); imgs = p.evaluate("() => document.querySelectorAll('img[src=x]').length")
        r.add("Member Details page shows paid and unpaid", "functional", "/settings/event-payment-links/[linkId]/members", W + "Open Member Details", "Paid tab lists QA_TEST_ AG Two with Standard, 25.50, cash; remark printed as text", "QA_TEST_ AG Two" in t and "25.5" in t and imgs == 0, t[:420], "High")
        # public page
        k = ST["key"]; a = Session(pw, "anon"); url = f"{BASE}/admin/pay/{i}" + (f"?k={k}" if k else "")
        a.page.goto(url, wait_until="domcontentloaded"); a.settle(); a.page.wait_for_timeout(3500); pt = flat(a.page.inner_text("body")); print("PUBLIC:", a.page.url.split("?")[0], pt[:600])
        imgs = a.page.evaluate("() => document.querySelectorAll('img[src=x]').length"); live = a.page.evaluate("() => (document.documentElement.innerHTML.match(/pk_(test|live)_/) || ['none'])[0]")
        r.add("Public pay page opens with the link's key", "functional", "/pay/[linkId]?k=", "Signed out: open the copied URL", "Title and the member check (name / email) before the types; script text not run", "QA_TEST_ deep paylink" in pt and imgs == 0, f"Stripe key marker in page: {live}; {pt[:360]}", "High", s=a)
        nk = raw(a.page, f"/api/public/event-payment/{i}/search-members?query=QA&clubId={QC}", False); wk = raw(a.page, f"/api/public/event-payment/{i}/search-members?query=QA&clubId={QC}&k=wrongkey123", False); gk = raw(a.page, f"/api/public/event-payment/{i}/search-members?query=QA&clubId={QC}&k={k}", False) if k else (0, "")
        leak = lambda v: "qa+" in v[1] or "5550100" in v[1]
        r.add("Public member search needs the link's key", "authz", "GET /api/public/event-payment/{id}/search-members", "Signed out: search members 'QA' with no key, with a wrong key, with the right key", "No key / wrong key refused; with the key only what the payer needs (no full email or mobile list)", nk[0] >= 400 and wk[0] >= 400 and not leak(nk) and not leak(wk), f"no key HTTP {nk[0]} {nk[1][:70]}; wrong key HTTP {wk[0]} {wk[1][:70]}; right key HTTP {gk[0]} {gk[1][:200]}", "High", shot=False, s=a)
        a.page.goto(f"{BASE}/admin/pay/{i}", wait_until="domcontentloaded"); a.settle(); a.page.wait_for_timeout(3000); nt = flat(a.page.inner_text("body"))
        r.add("Public pay page without the key", "authz", "/pay/[linkId]", "Signed out: open /pay/{id} with the key removed", "Not usable: no member search, a clear message", "QA_TEST_ AG" not in nt, nt[:260], "Medium", s=a); a.close()
        r.add("Pay on the public page with a Stripe test card", "functional", "/pay/[linkId]", "Public page > member check by emailed OTP > pay", "Test-mode checkout", "BLOCKED", "Not paid.", notes="Paying needs an OTP emailed to the member (no email may be sent) and no gateway is connected ('Online payments are not available yet').", shot=False)
        q = Session(pw, "QA_CA2"); q.go(f"/clubs/{QC}/event-payment-links/v2"); q.page.wait_for_timeout(3000); qt = flat(q.page.inner_text("main")); nm = len(m1)
        r.add("The club's own admin sees the link with its paid and unpaid counts", "functional", "/clubs/[id]/event-payment-links/v2", "Club admin of QA_TEST_ Club A > Payment Links (full editor)", "Total Links 1; the QA link with Paid 1 and Unpaid = the other members", "Total Links | 1" in qt and TAG + " edited\tStandard\t1\t" in qt, qt[:330], "High", s=q)
        qe = api(q, "PUT", f"{E}/{i}/update-full", form=form(title=TAG + " edited by club")); qd = api(q, "POST", E + "/create-full", form=form(title=TAG + " by club", FkDistrictMasterId=1, FkClubId=31753))
        r.add("The club admin can edit its own link but cannot create one for another club", "authz", E, "Club admin of QA_TEST_ Club A: edit own link; create a link for ROW Test Club", "Own edit allowed (or a clear refusal if Super Admin only); other club refused", qd[0] in (401, 403) and qe[0] in (200, 403), f"own edit HTTP {qe[0]} {str(qe[1])[:70]}; create for ROW Test Club HTTP {qd[0]} {str(qd[1])[:70]}", "Critical", shot=False, s=q); q.close()
        if qd[0] < 300 and isinstance(qd[1], dict): print("   !! link created for ROW Test Club:", qd[1], api(s, "PATCH", f"{E}/{qd[1].get('id')}/toggle-active")[0], api(s, "DELETE", f"{E}/{qd[1].get('id')}")[0])
        tg = api(s, "PATCH", f"{E}/{i}/toggle-active"); a2 = Session(pw, "anon"); a2.page.goto(url, wait_until="domcontentloaded"); a2.settle(); a2.page.wait_for_timeout(3000); ot = flat(a2.page.inner_text("body"))
        r.add("Disable Link closes the public page", "functional", "PATCH " + E + "/{id}/toggle-active", W + "Disable Link; open the public URL signed out", "Page says the link is not available", tg[0] < 300 and ("not available" in ot.lower() or "deactivated" in ot.lower() or "inactive" in ot.lower() or "closed" in ot.lower()), f"toggle HTTP {tg[0]}; public page: {ot[:200]}", "High", s=a2); a2.close()
        dl = api(s, "DELETE", f"{E}/{i}"); row = one(f"select concat(coalesce(isdeleted,0), '/', IsActive) from event_payment_links where pk_id={i}"); s.go("/settings/event-payment-links"); p.wait_for_timeout(2500); p.get_by_placeholder("Search...").fill(TAG); p.wait_for_timeout(1500); t = flat(p.inner_text("main"))
        r.add("Delete the link", "functional", "DELETE " + E + "/{id}", W + "Delete on the disabled QA row and confirm", "Gone from the list; flagged deleted in SQL", dl[0] < 300 and TAG not in t and row.startswith("1"), f"HTTP {dl[0]} {str(dl[1])[:80]}; in list: {TAG in t}; isdeleted/IsActive {row}", "High")
    block("cycle", cycle)
    print("LEFT:", flat(sql(f"select pk_id, left(Title,40), IsActive from event_payment_links where (fk_club_id={QC} or Title like 'QA_TEST_ deep%') and coalesce(isdeleted,0)=0"))[-300:])
    print(r.tally); s.close()
