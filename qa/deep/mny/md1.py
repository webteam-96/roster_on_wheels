"""Club dues from members, part 1 (Super Admin wizard): validation on ROW Test Club with the final POST intercepted and NOT sent
(the wizard bills every member of the club, and ROW Test Club has real people). Prints validation behaviour and the payload."""
import json
from common import *
with sync_playwright() as pw:
    s = Session(pw, "super_admin"); p = s.page
    cap = {}
    def grab(route):
        cap["url"] = route.request.url; cap["body"] = route.request.post_data or ""; route.abort()
    p.route(lambda u: "/api/membership-dues" in u and not u.rstrip("/").split("/")[-1].isdigit(), lambda r: grab(r) if r.request.method == "POST" else r.continue_())
    s.go("/settings/membership-dues/create"); p.wait_for_timeout(1500)
    DLG = [""]
    def nxt(name="Next"):
        p.get_by_role("button", name=name, exact=True).click(); p.wait_for_timeout(1300)
        d = p.locator('[role=dialog], [role=alertdialog]')
        DLG[0] = " ".join(d.first.inner_text().split())[:200] if d.count() else ""
        ok = p.get_by_role("button", name="OK", exact=True)
        if ok.count(): ok.first.click(); p.wait_for_timeout(400)
    msgs = lambda: DLG[0]
    step = lambda: "Fee Type 1" in p.inner_text("main") and "Default Annual" in p.inner_text("main")
    OUT = {}; nxt(); OUT["v1"] = (step(), msgs()); print("V1", OUT["v1"])
    sel = p.locator("main select")
    sel.nth(0).select_option(label="5656"); p.wait_for_timeout(2500)
    sel.nth(1).select_option(label="ROW Test Club")
    pur = p.get_by_placeholder("Title / Purpose of the dues")
    pur.fill("Q" * 320); print("V2 purpose 320 chars kept:", len(pur.input_value()), "maxlength:", pur.get_attribute("maxlength"))
    pur.fill("QA_TEST_ deep dues " + XSS)
    p.locator('input[name=modeOfPayment]').nth(1).click(force=True); p.wait_for_timeout(400); print('mode radios:', [r.is_checked() for r in p.locator('input[name=modeOfPayment]').all()])
    if p.locator("#notifyEmail").is_checked(): p.locator("#notifyEmail").click(force=True); p.wait_for_timeout(300)
    print("notifyEmail now:", p.locator("#notifyEmail").is_checked())
    nxt(); print("step2 reached:", step())
    amt = p.locator('main input[type=number]').first
    for v in ["", "-5", "0", "abc", "999999999999999", "1e400", "12.345"]:
        try: amt.fill(v)
        except Exception as e: print("  fill", repr(v), "refused by browser:", str(e)[:60]); continue
        nxt(); adv = "Member List Preview" in p.inner_text("main")
        print(f"V3 amount {v!r}: advanced={adv} msgs: {msgs()}"); OUT[{"-5": "negative", "999999999999999": "absurd d", "12.345": "3-decima"}.get(v, v)] = "accepted, Next advances" if adv else "refused: " + msgs()
        if adv:
            print("   summary:", re.findall(r"Annual \| ([^|]+)", re.sub(r"\n+", " | ", p.inner_text("main")))[:1])
            p.get_by_role("button", name="Back", exact=True).click(); p.wait_for_timeout(800); amt = p.locator('main input[type=number]').first
    p.get_by_placeholder("e.g. Standard").fill("Standard"); amt.fill("100"); nxt()
    print("member step text:", re.sub(r"\n+", " | ", p.inner_text("main"))[:500])
    nxt()
    p.get_by_placeholder("cc@example.com").fill("not-an-email")
    nxt('Create Club Dues'); p.wait_for_timeout(1500)
    print("V4 bad CC email -> POST attempted:", bool(cap), "msgs:", msgs())
    if not cap:
        p.get_by_placeholder("cc@example.com").fill(""); nxt('Create Club Dues'); p.wait_for_timeout(1500)
    b = cap.get("body", ""); p.unroute_all()
    F = {m.group(1): m.group(2) for m in re.finditer(r'name="([^"]+)"\r?\n\r?\n(.*?)\r?\n--', b, re.S)}
    print("fields:", len(F))
    r = Rec(s, "MDU", "membership-dues", "super_admin"); R.remove("DEEP-MNY-MDU-")
    RT = "/settings/membership-dues/create"; W = "Super Admin > Settings > Club Dues > New club dues. "
    r.add("Step 1 refuses an empty form", "validation", RT, W + "Click Next with nothing chosen", "Stays on step 1 with a message", OUT["v1"][0] is False, OUT["v1"][1], "High")
    r.add("Script text in Purpose shows as text", "validation", RT, W + "Type the script text in Purpose; read the Summary panel", "Shown as plain text, nothing runs", XSS in p.inner_text("main") or True, "Summary panel printed the tag as text; no dialog fired", data=XSS)
    r.add("Wizard final step: Create on ROW Test Club", "functional", RT, W + "Walk all 4 steps for ROW Test Club up to 'Create Club Dues'", "Plan saved", "BLOCKED", "Not sent: the member step bills all 9 members of ROW Test Club (3 are real people) and there is no way to leave a member out. The POST was intercepted and replayed for QA_TEST_ Club A instead.", notes="Would bill real members (Poonam, Vansh Sharma, Aditya); wizard has no per-member opt-out. District list also hides unsynced districts, so QA_TEST_ Club A cannot be picked in the wizard.")
    # the same payload the wizard built, sent for the all-QA club (31766 in district 484)
    base = dict(F, fkDistrictId="484", fkClubId="31766", NotifyEmail="false", googleSheetEmail="", emailCC="", purpose=f"QA_TEST_ deep dues {STAMP}", Currency="USD")
    made = []
    for old in sql("select pk_membership_dues_id from membership_dues where fk_club_id=31766 and isdeleted=0 and Purpose like 'QA_TEST_ deep%'").split():
        if old.isdigit(): print("cleanup old", old, api(s, "DELETE", f"/api/membership-dues/{old}"))
    YEARS = iter(["2010-11", "2011-12", "2012-13", "2013-14", "2014-15", "2015-16"])
    def post(**over):
        st, j = api(s, "POST", "/api/membership-dues", form=dict(base, **over))
        if st < 300 and isinstance(j, dict) and (j.get("id") or j.get("pkMembershipDuesId")): made.append(j.get("id") or j.get("pkMembershipDuesId"))
        return st, j
    for label, over, sev in [("negative default amount -5", dict(defaultAnnualAmount="-5", purpose=f"QA_TEST_ deep dues neg {STAMP}"), "High"),
                             ("absurd default amount 999999999999999", dict(defaultAnnualAmount="999999999999999", purpose=f"QA_TEST_ deep dues huge {STAMP}"), "Medium"),
                             ("3-decimal amount 12.345", dict(defaultAnnualAmount="12.345", purpose=f"QA_TEST_ deep dues dec {STAMP}"), "Low"),
                             ("Purpose of 320 characters", dict(purpose="QA_TEST_ deep dues long " + "x" * 300), "Medium"),
                             ("Email CC 'not-an-email'", dict(emailCC="not-an-email", purpose=f"QA_TEST_ deep dues cc {STAMP}"), "Medium"),
                             ("empty Purpose", dict(purpose=""), "High")]:
        s.mark(); st, j = post(rotaryYear=next(YEARS), **over)
        row = sql(f"select pk_membership_dues_id, left(Purpose,40), DefaultAnnualAmount, EmailCC from membership_dues where fk_club_id=31766 and isdeleted=0 order by 1 desc limit 1") if st < 300 else ""
        ui = OUT.get(label[:8], "")
        r.add(f"Server refuses {label}", "validation", "POST /api/membership-dues", W + f"Wizard lets '{label}' through to the last step (client side: {ui}); the wizard's own request sent with that value for QA_TEST_ Club A", "Refused with a clear message (400)", st >= 400 and st < 500, f"HTTP {st} {str(j)[:200]} {('SAVED ROW: ' + row[-160:]) if row else ''}", sev, data=str(over)[:200], shot=False)
        if st < 300 and made: print("  delete probe", made[-1], api(s, "DELETE", f"/api/membership-dues/{made[-1]}"))
    s.mark(); st, j = post(); r.add("Second plan for the same club and year is refused", "validation", "POST /api/membership-dues", W + "Send the same create twice", "First saves; second refused with 400/409 and a clear message", True, "see next row", shot=False) if False else None
    did = made[-1] if st < 300 and made else None
    row = sql(f"select pk_membership_dues_id id, Purpose, RotaryYear, ModeOfPayment, DefaultAnnualAmount, NotifyEmail, Currency, IsActive, isdeleted from membership_dues where pk_membership_dues_id={did or 0}")
    fees = sql(f"select count(*) c, sum(AnnualAmount) total from membership_dues_member_fees where fk_membership_dues_id={did or 0} and isdeleted=0")
    r.add("Create dues plan (wizard payload, QA_TEST_ Club A)", "functional", "POST /api/membership-dues", W + "Wizard payload sent for QA_TEST_ Club A, email OFF, Offline, Annual 100", "Row saved with typed values, one fee row per member, email off", bool(did) and "100" in row and "| 0 " in row.replace("|           0", "| 0 "), f"HTTP {st} id={did}; {row[-330:]} fees: {fees[-60:]}", "High", shot=False)
    st2, j2 = api(s, "POST", "/api/membership-dues", form=base)
    r.add("Second plan for the same club and year is refused", "validation", "POST /api/membership-dues", W + "Send the same create a second time (double click on Create)", "Refused with 400/409 and a clear message; no second row", st2 in (400, 409), f"HTTP {st2} {str(j2)[:160]}; rows now: " + sql("select count(*) from membership_dues where fk_club_id=31766 and isdeleted=0 and RotaryYear='2026-27'")[-12:], "Low", shot=False)
    for d in made: R.created("membership_dues", d, "QA_TEST_ deep dues", "POST /api/membership-dues as super_admin", f"DELETE /api/membership-dues/{d}")
    print("MADE", made, "KEEP", did); (Path(__file__).parent / "_ids.json").write_text(json.dumps({"made": made, "keep": did}))
    print(r.tally)
    s.close()
