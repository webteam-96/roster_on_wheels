"""Walk the Super Admin 'Create Club Dues' wizard without saving: prints each step's fields (learning pass)."""
import json
from common import *
with sync_playwright() as pw:
    s = Session(pw, "super_admin"); p = s.page
    s.go("/settings/membership-dues/create"); p.wait_for_timeout(1500)
    sel = p.locator("main select")
    sel.nth(0).select_option(label="5656"); p.wait_for_timeout(2500)
    print("club opts:", sel.nth(1).locator("option").all_inner_texts()[:12])
    sel.nth(1).select_option(label="ROW Test Club"); p.wait_for_timeout(500)
    p.get_by_placeholder("Title / Purpose of the dues").fill("QA_TEST_ deep dues walk")
    p.locator('input[name=modeOfPayment]').nth(1).check(force=True)
    print("notifyEmail checked:", p.locator("#notifyEmail").is_checked(), "currency:", sel.nth(3).input_value() if sel.count() > 3 else "?")
    for step in range(2, 6):
        s.mark()
        nxt = p.get_by_role("button", name="Next", exact=True)
        if not nxt.count(): break
        if step == 3:
            p.get_by_placeholder("e.g. Standard").fill("Standard"); p.locator('main input[type=number]').first.fill("100")
        nxt.click(); p.wait_for_timeout(2500)
        if step == 2: continue
        print(f"===== STEP {step}", s.calls())
        print("TEXT:", re.sub(r"\n+", " | ", p.inner_text("main"))[:2600])
        d = s.form_dump()
        print("INPUTS:", json.dumps([{k: v for k, v in i.items() if v and k != "opts"} for i in d["inputs"]])[:1500])
        print("BUTTONS:", d["buttons"])
    s.close()
