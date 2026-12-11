"""Donation campaigns, part 2: server validation of the Save request (one call per value, anything saved is deleted at once).
usage: python don2.py"""
from common import *

A = f"/api/clubs/{CLUB}/donation-campaigns"
W = "ROW Test Club admin > Donations. "
one = lambda q: sql(q).split(chr(10))[-2].strip("| ") if chr(10) in sql(q) else ""
d0 = time.strftime("%Y-%m-%d", time.gmtime()); d1 = time.strftime("%Y-%m-%d", time.gmtime(time.time() + 20 * 86400))
base = dict(title=f"QA_TEST_ deep donation {STAMP} probe", description="QA_TEST_", imageUrl=None, goalAmount=1000, tiers=[10, 20, 40], allowCustom=True, minAmount=5, startDate=d0, endDate=d1, isActive=False)

with sync_playwright() as pw:
    remove_ids([f"DEEP-MNY-DON-{n:02d}" for n in range(20, 40)])
    s = Session(pw, "club_admin"); s.go("/club-admin-dashboard/donations")
    r = Rec(s, "DON", "donations", "club_admin", start=19)
    for label, over, sev in [("empty title", dict(title=""), "High"), ("title of 300 characters", dict(title="QA_TEST_ deep donation " + "x" * 300), "Medium"), ("negative goal -100", dict(goalAmount=-100), "High"),
                             ("absurd goal 1e15", dict(goalAmount=1e15), "Medium"), ("smallest amount 0", dict(minAmount=0), "High"), ("smallest amount -5", dict(minAmount=-5), "High"),
                             ("a negative suggested amount", dict(tiers=[-5, 10]), "High"), ("a text suggested amount", dict(tiers=["abc"]), "Medium"), ("end date before start date", dict(startDate=d0, endDate="2026-01-01"), "Medium"),
                             ("3-decimal goal 10.005", dict(goalAmount=10.005), "Low")]:
        m0 = one("select coalesce(max(pk_campaign_id),0) from donation_campaigns"); st, j = api(s, "POST", A, dict(base, **over)); m1 = one("select coalesce(max(pk_campaign_id),0) from donation_campaigns")
        saved = m1 != m0
        row = " | ".join(sql(f"select goal_amount, min_amount, tiers, end_date from donation_campaigns where pk_campaign_id={m1}").split("\n")[3:4]) if saved else ""
        r.add(f"Campaign refuses {label}", "validation", "POST " + A, W + f"The New campaign Save request with {label}", "Refused (400) with a clear message", st >= 400 and not saved, f"HTTP {st} {str(j)[:180]}; saved: {saved} {row}", sev, str(over)[:120], shot=False)
        if saved: print("   deleted probe", m1, api(s, "DELETE", f"{A}/{m1}")[0])
    print("live QA campaigns:", one(f"select count(*) from donation_campaigns where scope_id={CLUB} and isdeleted=0 and title like 'QA_TEST_%'"))
    print(r.tally); s.close()
