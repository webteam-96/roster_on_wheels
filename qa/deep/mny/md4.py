"""Club dues from members, part 4: delete. A plan with payments cannot be deleted, so the test payment is removed first.
usage: python md4.py"""
import json
from common import *
from dlg import DUMP

D = json.loads((Path(__file__).parent / "_ids.json").read_text())["keep"]
flat = lambda t: " | ".join(x.strip() for x in t.split("\n") if x.strip())
one = lambda q: sql(q).split("\n")[-2].strip("| ")

with sync_playwright() as pw:
    for c in ("DEEP-MNY-MDX-06", "DEEP-MNY-MDX-07"): R.remove(c)
    s = Session(pw, "super_admin"); p = s.page
    r = Rec(s, "MDX", "membership-dues", "super_admin", start=5)

    def ui_delete():
        s.go("/settings/membership-dues"); p.wait_for_timeout(2500)
        p.get_by_placeholder("Search title, club or district").fill("QA_TEST_ deep"); p.wait_for_timeout(1500); s.mark()
        assert "QA_TEST_ deep" in p.locator("main tbody tr").first.inner_text(), "first row is not the QA plan"
        p.get_by_role("button", name=re.compile("More actions")).first.click(); p.wait_for_timeout(900)
        items = p.evaluate(DUMP)["buttons"]
        dl = p.get_by_role("button", name="Delete", exact=True).or_(p.get_by_role("menuitem", name="Delete", exact=True))
        if not dl.count():
            p.keyboard.press("Escape"); return f"no Delete in the row menu: {items}"
        dl.first.click(); p.wait_for_timeout(1200)
        print("DELETE CONFIRM:", json.dumps(p.evaluate(DUMP))[:400])
        b = p.locator("[role=alertdialog]:visible, [role=dialog]:visible").last.get_by_role("button", name=re.compile("^(Delete|Confirm|Yes|OK)"))
        if b.count(): b.last.click()
        p.wait_for_timeout(3000)
        m = " / ".join(" ".join(t.split())[:200] for t in p.locator("[role=alertdialog]:visible, [role=dialog]:visible, [data-sonner-toast]").all_inner_texts())
        ok = p.get_by_role("button", name="OK", exact=True)
        if ok.count(): ok.first.click()
        return m

    m1 = ui_delete(); d1 = one(f"select isdeleted from membership_dues where pk_membership_dues_id={D}")
    r.add("Delete is refused while the plan has a payment", "functional", "/settings/membership-dues", "Super Admin > Club Dues > search the QA_TEST_ plan > More actions > Delete > confirm (one offline payment exists)", "Refused with a clear reason (or Delete not offered); plan stays", d1 == "0" and ("payment" in m1.lower() or "no Delete" in m1), f"message: {m1[:220]}; isdeleted={d1}; calls {s.calls()}", "Medium")
    live = [x for x in sql(f"select pk_id from membership_dues_payments where fk_membership_dues_id={D} and isdeleted=0").split() if x.isdigit()]
    out = {x: api(s, "DELETE", f"/api/membership-dues/payments/{x}") for x in live}
    # Delete is only offered on a plan whose link is switched off
    s.go("/settings/membership-dues"); p.wait_for_timeout(2500)
    p.get_by_placeholder("Search title, club or district").fill("QA_TEST_ deep"); p.wait_for_timeout(1500); s.mark()
    row0 = p.locator("main tbody tr").first
    assert "QA_TEST_ deep" in row0.inner_text()
    row0.locator("input[type=checkbox]").first.click(force=True); p.wait_for_timeout(2500)
    okb = p.get_by_role("button", name=re.compile("^(OK|Yes|Confirm|Turn off|Deactivate)"))
    if okb.count(): okb.last.click(); p.wait_for_timeout(2000)
    act = one(f"select IsActive from membership_dues where pk_membership_dues_id={D}")
    link = one(f"select WeblinkUrl from membership_dues where pk_membership_dues_id={D}")
    a = Session(pw, "anon"); a.page.goto(link, wait_until="domcontentloaded"); a.settle(); a.page.wait_for_timeout(2500); pt = flat(a.page.inner_text("body")); a.close()
    r.add("Switch the plan's link off", "functional", "/settings/membership-dues", "Untick 'Link active' on the QA_TEST_ plan; then open its pay page signed out", "SQL IsActive=0; the pay page says the dues are closed and offers no payment", act == "0" and "Offline Entry" not in pt, f"IsActive={act}; calls {s.calls()}; pay page now: {pt[:200]}", "High")
    m2 = ui_delete(); d2 = one(f"select isdeleted from membership_dues where pk_membership_dues_id={D}")
    feesleft = one(f"select count(*) from membership_dues_member_fees where fk_membership_dues_id={D} and isdeleted=0")
    s.go("/settings/membership-dues"); p.wait_for_timeout(2000); gone = "QA_TEST_ deep" not in p.inner_text("main")
    r.add("Delete the plan after its payment is removed", "functional", "/settings/membership-dues", "Delete the test offline payment (same call as the club screen's delete), then More actions > Delete > confirm", "Plan leaves the list; SQL isdeleted=1", gone and d2 == "1", f"payment deletes: { {k: v[0] for k, v in out.items()} } {[str(v[1])[:80] for v in out.values()]}; message: {m2[:160]}; isdeleted={d2}; live fee rows left: {feesleft}; calls {s.calls()}", "High")
    link = one(f"select WeblinkUrl from membership_dues where pk_membership_dues_id={D}")
    a = Session(pw, "anon"); a.page.goto(link, wait_until="domcontentloaded"); a.settle(); a.page.wait_for_timeout(2500); pt = flat(a.page.inner_text("body"))
    if d2 == "1":
        r.add("Pay page of a deleted plan is closed", "functional", "/pay/dues/[id]", "Open the deleted plan's payment link signed out", "Says the dues are not available; no plan details or member search", "QA_TEST_ Club A" not in pt, pt[:300], "High", s=a)
    a.close(); print(r.tally); s.close()
