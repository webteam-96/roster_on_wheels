"""Third pass: subscription settings screen, finish Foundation designations (non-admin check with the QA AG login, remove), fix credit rows.
usage: python cr3.py"""
from common import *

QD, QC, QM = 484, 31766, 2219
flat = lambda t: " | ".join(x.strip() for x in t.split("\n") if x.strip())
one = lambda q: sql(q).split(chr(10))[-2].strip("| ") if chr(10) in sql(q) else ""
day = lambda n: time.strftime("%Y-%m-%d", time.gmtime(time.time() + n * 86400))
CM = "/api/credit-management"


def block(name, fn):
    try:
        fn()
    except Exception as e:
        print(f"BLOCK {name} ERR: {str(e)[:500]}")


with sync_playwright() as pw:
    remove_ids(["DEEP-MNY-CRE-27"] + [f"DEEP-MNY-CRE-{n:02d}" for n in range(29, 33)] + [f"DEEP-MNY-SUB-{n:02d}" for n in range(2, 12)] + [f"DEEP-MNY-FDN-{n:02d}" for n in range(10, 20)])
    s = Session(pw, "super_admin"); p = s.page
    r = Rec(s, "CRE", "credit-management", "super_admin", start=28)
    W = "Super Admin > Settings > Wallet > Offline. "

    def credits():
        s.go("/settings/wallet?view=offline"); p.wait_for_timeout(2500)
        x = api(s, "POST", CM, form=dict(FkDistrictId=QD, FkClubId=QC, CreditType="Email", CreditCount=5, ToDate=day(30), TransactionId="QA_TEST_ deep credit del")); i = x[1].get("id") if isinstance(x[1], dict) else 0
        b1 = api(s, "GET", f"{CM}/club/{QC}/balance")[1]; dl = api(s, "DELETE", f"{CM}/{i}"); b2 = api(s, "GET", f"{CM}/club/{QC}/balance")[1]; row = one(f"select isdeleted from club_credits where pk_credit_id={i}")
        r.add("Add 5 credits to the QA club, then delete the unused pack", "functional", "DELETE " + CM + "/{id}", W + "Add Credits: QA_TEST_ Club A, 5; then Delete on that row", "Club balance +5, then back; pack flagged deleted", x[0] < 300 and dl[0] < 300 and row == "1" and b1.get("emailRemaining", 0) - b2.get("emailRemaining", 0) == 5, f"add HTTP {x[0]}; balance {b1.get('emailRemaining')} -> delete HTTP {dl[0]} -> {b2.get('emailRemaining')}; isdeleted {row}", "High", shot=False, notes="The allocation email of this add goes to the QA club's admin address only (QA account).")
        used = int(one(f"select coalesce(max(pk_credit_id),0) from club_credits where fk_district_id={QD} and fk_club_id=0 and UsedCount>0 and isdeleted=0")); d2 = api(s, "DELETE", f"{CM}/{used}")
        r.add("A pack with used credits cannot be deleted", "validation", "DELETE " + CM + "/{id}", W + "Delete the QA district pack after 30 of its 80 credits were deducted", "Refused with the reason", d2[0] == 400, f"HTTP {d2[0]} {str(d2[1])[:110]}", "Medium", shot=False, notes="Left behind by design: QA district 484 pack (80 credited, 30 deducted) cannot be deleted.")
    block("credits", credits)

    r2 = Rec(s, "SUB", "subscriptions", "super_admin", start=1)

    def subs():
        s.go("/settings/club-subscription"); p.wait_for_timeout(3000); act = p.locator("button", has_text="Activate subscription").last
        dis0 = act.is_disabled() or act.get_attribute("aria-disabled") == "true" or act.get_attribute("disabled") is not None
        p.locator("#offline-id").fill("999999999"); p.locator("#offline-amount").fill("-5"); p.locator("#offline-currency").fill("USD"); p.wait_for_timeout(600); s.mark()
        dis1 = act.is_disabled() or act.get_attribute("aria-disabled") == "true"
        try:
            act.click(timeout=4000); p.wait_for_timeout(2500); clicked = True
        except Exception:
            clicked = False
        c2 = s.calls(); m2 = flat(p.inner_text("body"))[-240:]
        r2.add("Activate an offline subscription refuses an empty form, and a club that does not exist with amount -5", "validation", "/settings/club-subscription", "Super Admin > Settings > Club subscription: Activate subscription with nothing typed; then club id 999999999, amount -5, USD", "Nothing activated; a clear message", dis0 and " 200" not in c2, f"empty form: button disabled {dis0}; bad values: button disabled {dis1}, clicked {clicked}, calls [{c2}], text ...{m2[-150:]}", "High", "999999999 / -5")
        r2.add("Save a yearly price (negative, text, absurd, valid)", "validation", "/settings/club-subscription", "Type a price and Save price", "Negative / text refused; valid saved", "BLOCKED", "Not saved.", notes="The yearly price is one global value for every club and is 'Not set' today; a saved test value cannot be put back to 'Not set' from the screen and would open paid renewals for real clubs. Activating a subscription for a real club was not done either.", shot=False)
        for path in ("/settings/district-subscription", "/settings/club-email-credits", "/settings/district-email-credits", "/settings/wallet?view=online"):
            s.go(path); p.wait_for_timeout(2500); tt = flat(p.inner_text("main")); print("PAGE", path, "->", p.url.replace(BASE, ""), "|", tt[:300])
            r2.add(f"{path} opens", "functional", path, f"Super Admin opens {path}", "Page renders its figures with no error", len(tt) > 60 and "Something went wrong" not in tt and "Application error" not in tt, f"lands on {p.url.replace(BASE, '')}; {tt[:260]}", "Medium")
        s.go("/settings/wallet"); p.wait_for_timeout(3500); t = flat(p.inner_text("main")); body = [x.split("\t") for x in p.locator("main tbody").last.locator("tr").all_inner_texts()]
        creds = [int(x[6].replace(",", "")) for x in body if len(x) > 7 and x[6].replace(",", "").isdigit()]; tot = re.search(r"([\d,]+) \| Email credits in total \| Offline \(given\) \| ([\d,]+) \| \d+% \| Online \(bought\) \| ([\d,]+)", t)
        tv = [int(v.replace(",", "")) for v in tot.groups()] if tot else None
        r2.add("All email credits: totals add up", "functional", "/settings/wallet", "Super Admin > Settings > Wallet: read the totals and the table", "Sum of the rows' credits = total; offline + online = total", bool(tv) and tv[1] + tv[2] == tv[0] and sum(creds) == tv[0], f"rows' credits {creds} sum {sum(creds)}; total/offline/online {tv}", "High")
    block("subs", subs); s.close()

    c = Session(pw, "club_admin"); p = c.page
    r4 = Rec(c, "FDN", "foundation-designations", "club_admin", start=9)
    F = f"/api/members/{QM}/foundation-designations"

    def fdn():
        g = api(c, "GET", F)[1]; fid = next((x["id"] for x in g if "QA_TEST_ deep" in str(x.get("notes"))), 0); print("FDN NOW:", g)
        m = Session(pw, "QA_AG1"); m.go("/"); mres = {"POST": api(m, "POST", F, dict(type="MAJOR_DONOR", level=4, awardedDate=day(-1), notes="QA_TEST_ deep hack ag")), "DELETE": api(m, "DELETE", f"{F}/{fid}"), "POST self": api(m, "POST", "/api/members/2218/foundation-designations", dict(type="MAJOR_DONOR", level=4, awardedDate=day(-1), notes="QA_TEST_ deep hack self"))}; m.close()
        g4 = api(c, "GET", F)[1]; own = api(c, "GET", "/api/members/2218/foundation-designations")[1]
        r4.add("A non-admin (assistant governor login) cannot assign or remove designations, even for themselves", "authz", F, "Signed in as QA_TEST_ AG One (no club admin role): assign Major Donor Level 4 to the QA member; remove the PHF +2; assign to self", "Refused (403)", all(v[0] in (401, 403) for v in mres.values()) and "hack" not in str(g4) + str(own), f"statuses { {k: v[0] for k, v in mres.items()} }; QA member's designations now {[x.get('label') for x in g4]}", "Critical", shot=False, notes="The plain member login (QA_MEM1) could not sign in to the admin site (login timed out twice), so the AG login was used.")
        for x in own if isinstance(own, list) else []:
            if "QA_TEST_ deep hack" in str(x.get("notes")): print("   remove hack", api(c, "DELETE", f"/api/members/2218/foundation-designations/{x['id']}")[0])
        c.go("/club-admin-dashboard/foundation-designations"); p.wait_for_timeout(2500); n1 = re.search(r"Members listed \| (\d+)", flat(p.inner_text("main")))
        for x in api(c, "GET", F)[1]:
            if "QA_TEST_ deep" in str(x.get("notes")): print("   remove", x["id"], api(c, "DELETE", f"{F}/{x['id']}")[0])
        g5 = api(c, "GET", F)[1]; c.go("/club-admin-dashboard/foundation-designations"); p.wait_for_timeout(2500); t2 = flat(p.inner_text("main")); n2 = re.search(r"Members listed \| (\d+)", t2)
        r4.add("Remove the designation", "functional", "DELETE " + F + "/{id}", "ROW Test Club admin > Foundation Designations: remove the QA designation", "Gone; the member leaves the list; Members listed drops by one", g5 == [] and bool(n1 and n2) and int(n2.group(1)) == int(n1.group(1)) - 1, f"member's designations now {g5}; Members listed {n1 and n1.group(1)} -> {n2 and n2.group(1)}", "High")
        mm = Session(pw, "club_admin", mobile=True); mm.go("/club-admin-dashboard/foundation-designations"); mm.page.wait_for_timeout(2500); ov = mm.page.evaluate("() => [document.documentElement.scrollWidth, window.innerWidth]")
        r4.add("Foundation designations at phone width", "responsive", "/club-admin-dashboard/foundation-designations", "390 px wide", "No sideways page scroll", ov[0] <= ov[1] + 2, f"page width {ov[0]} vs screen {ov[1]}", "Medium", s=mm); mm.close()
    block("fdn", fdn)
    for x in (r, r2, r4): print(x.tally)
    print("FDN LEFT:", one("select count(*) from information_schema.tables where table_name like '%foundation_designation%'"), api(c, "GET", F)[1])
    c.close()
