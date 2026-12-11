from common import *
PATH = "/district-admin-dashboard/district-committee/committee"
with sync_playwright() as pw:
    s = Session(pw, "district_admin"); p = s.page
    import re
    dlg = p.locator("[role=dialog]").filter(has_text=re.compile("Committee Member")).first
    inp = lambda i: dlg.locator("input:not([type=file]):not([type=hidden])").nth(i)
    s.go(PATH); p.wait_for_timeout(1200); p.get_by_role("button", name="Add Committee Member").first.click(); inp(1).wait_for(timeout=10000)
    ab = dlg.get_by_role("button", name="Add", exact=True)
    st = lambda: (p.locator("[role=dialog]").count(), dlg.locator("button").evaluate_all("els => els.map(e => e.innerText.trim().slice(0,20) + ':' + e.disabled)"))
    for i, v in enumerate(["QA_TEST_ deep dbg", "5550109999", "qa+deepcommittee@kaizeninfotech.com", "QA_TEST_ designation", "QA_TEST_ club", "QA_TEST_ remark"]):
        inp(i + 1).fill(v); print(i, st())
    png = [x for x in TMP.glob("QA_TEST_ deep ocv*png")][:1]; s.mark()
    dlg.locator("input[type=file]").set_input_files(str(png[0])); p.wait_for_timeout(3000); print("after photo", st(), s.api, dismiss(s))
    print(dlg.inner_text()[-300:].replace("\n", " / "))
    p.screenshot(path=str(TMP / "dst_committee_dbg.png"))
    s.close()
