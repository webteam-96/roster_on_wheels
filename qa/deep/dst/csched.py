from common import *
import re, json
PATH = "/club-admin-dashboard/custom-reports"
sched = lambda: sql("select count(*) n from custom_reports where schedule_monthly=1 and isdeleted=0")[0]["n"]
with sync_playwright() as pw:
    s = Session(pw, "club_admin"); p = s.page; main = p.locator("main"); n0 = sched()
    s.go(PATH); p.wait_for_timeout(2000); before = s.form_dump()["inputs"]
    lab = main.locator("label").filter(has_text="Email this report to the club's officers").first; s.mark(); lab.click(); p.wait_for_timeout(1200)
    after = s.form_dump()["inputs"]; new = [i for i in after if i not in before]; t = main.inner_text(); k = t.find("Email this report")
    print("NEW INPUTS", json.dumps(new)[:700]); print("TEXT", t[k - 200:k + 500].replace("\n", " / "))
    res = {}
    for i in main.locator("input[type=number]").all():
        if i.is_visible():
            for v in ("0", "32", "-1", "abc"):
                try: i.fill(v)
                except Exception as e: res[v] = "cannot type"; continue
                i.blur(); p.wait_for_timeout(300); res[v] = i.input_value() + " | min=" + str(i.get_attribute("min")) + " max=" + str(i.get_attribute("max"))
    sels = [x.evaluate("e => [...e.options].map(o => o.text).join('|')") for x in main.locator("select").all()][-3:]
    # Save with the box ticked but no column and no name: must be refused, so nothing is scheduled
    main.get_by_role("button", name="Save", exact=True).last.click(); p.wait_for_timeout(1500); m = dismiss(s); calls = [a for a in s.api if not a.startswith("GET")]
    lab.click(); p.wait_for_timeout(500); n1 = sched()
    rec(s, "DEEP-DST-CRP-11", "custom-reports", "Monthly email form (scheduled send): fields and validation, nothing scheduled", PATH, "club_admin", "validation",
        "Club admin (ROW Test Club) > Report Builder: tick 'Email this report to the club's officers', try day 0, 32, -1, abc, press Save with no name and no column, untick", "Day limited to a real day of the month; Save refused; no scheduled report created",
        n1 == n0 and not [a for a in calls if a.endswith(" 200")] and not any(v.split(" |")[0] in ("0", "32", "-1") for v in res.values()), f"fields shown after ticking={[(i['type'], i['ph'] or i['label']) for i in new]}; day field results={res}; last selects={sels}; Save says {m!r}; calls={calls}; scheduled reports before={n0} after={n1}", "Medium", shot=True)
    s.close()
