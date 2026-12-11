"""Learning pass: run the Create Club Dues wizard on ROW Test Club, with the final POST intercepted and NOT sent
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
    nxt(); print("V1 empty step1 -> advanced:", step(), "| msgs:", msgs())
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
        print(f"V3 amount {v!r}: advanced={adv} value={amt.input_value() if not adv else ''!r} msgs: {msgs()}")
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
    print("URL:", cap.get("url"))
    b = cap.get("body", "")
    for m in re.finditer(r'name="([^"]+)"(?:; filename="[^"]*")?\r?\n(?:Content-Type:[^\n]*\n)?\r?\n(.*?)\r?\n--', b, re.S):
        print("  FIELD", m.group(1), "=", m.group(2)[:200].replace("\n", " "))
    (Path(__file__).parent / "_payload.txt").write_text(b, encoding="utf-8")
    s.close()
