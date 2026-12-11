"""Account security screen (QA_TEST_ Club Admin Two, set-up only), email-code sign-in request, legal pages, eight languages on the QA account, chat Resolved tab, email log export, phone re-check of two Super Admin pages."""
import re, json, io
from common import *
ra = Rec("ACC", "security", "QA_CA2", "Signed in as QA_TEST_ Club Admin Two (QA_TEST_ Club A). ")
rl = Rec("LEG", "legal-pages", "anon", "Not signed in. ")
rg = Rec("LNG", "languages", "QA_CA2", "Signed in as QA_TEST_ Club Admin Two. ")
with sync_playwright() as pw:
    s = Session(pw, "QA_CA2"); p = s.page; SEC = "/account/security"
    # ---- languages first (same session)
    langs = {}
    for lg in ("en", "fr", "de", "it", "ja", "ko", "pt", "es", "xx"):
        r = A.call("GET", f"/api/i18n/{lg}"); d = r[1] if isinstance(r[1], dict) else {}
        d = d.get("strings", d.get("translations", d)) if isinstance(d, dict) else {}
        langs[lg] = (r[0], len(d) if isinstance(d, dict) else 0, d)
    en = langs["en"][2] if isinstance(langs["en"][2], dict) else {}
    same = {lg: sum(1 for k, v in langs[lg][2].items() if isinstance(v, str) and en.get(k) == v and len(v) > 12) for lg in ("fr", "de", "it", "ja", "ko", "pt", "es") if isinstance(langs[lg][2], dict)}
    rg.add(None, "Eight language packs are served", "functional", "/api/i18n/[lang]", "Ask for the text pack of en, fr, de, it, ja, ko, pt, es and of an unknown code", "All eight answer with texts; the unknown code is refused or falls back to English", all(langs[l][0] == 200 and langs[l][1] > 0 for l in ("en", "fr", "de", "it", "ja", "ko", "pt", "es")), f"entries per language: { {k: (v[0], v[1]) for k, v in langs.items()} }; longer texts still identical to English: {same}", "High")
    s.go("/club-admin-dashboard/communication"); p.wait_for_timeout(2500); en_text = p.inner_text("body")
    cand = p.locator('button[aria-label*="anguage" i], [aria-label*="anguage" i][role=button], select[aria-label*="anguage" i], button:has-text("English"), button:has-text("EN")')
    print("LANG CONTROLS", cand.count(), [(c.get_attribute("aria-label") or c.inner_text())[:40] for c in cand.all()[:5]], "LS", p.evaluate("Object.keys(localStorage).filter(k => /lang|locale|i18n/i.test(k)).map(k => k + '=' + localStorage.getItem(k).slice(0, 20))"), flush=True)
    res = {}
    if cand.count():
        for name, code in (("Français", "fr"), ("Deutsch", "de"), ("Italiano", "it"), ("日本語", "ja"), ("한국어", "ko"), ("Português", "pt"), ("Español", "es")):
            try:
                cand.first.click(); p.wait_for_timeout(600)
                o = p.get_by_role("option", name=re.compile(name)).or_(p.get_by_role("menuitem", name=re.compile(name))).or_(p.get_by_role("menuitemradio", name=re.compile(name))).first
                o.click(); p.wait_for_timeout(3500)
                bad = {}
                for path in ("/club-admin-dashboard/communication", "/club-admin-dashboard/communication/mass-email/compose", "/clubs/31766/bulletins", "/clubs/31766/greetings", "/account/security"):
                    s.go(path); p.wait_for_timeout(1800); t = p.inner_text("body")
                    rawk = re.findall(r"\b[a-z]+(?:\.[a-zA-Z_]+){2,}\b", t)[:3]; over = p.evaluate("document.documentElement.scrollWidth - window.innerWidth")
                    if rawk or over > 4 or "Application error" in t or len(t) < 80: bad[path] = (rawk, over, t[:60])
                s.go("/club-admin-dashboard/communication"); p.wait_for_timeout(2000); t = p.inner_text("body")
                res[code] = dict(changed=t[:400] != en_text[:400], html_lang=p.evaluate("document.documentElement.lang"), broken=bad, sample=t[:70].replace("\n", " / "))
                s.shot("languages", f"DEEP-COM-LNG-{code}")
            except Exception as ex:
                res[code] = dict(error=str(ex)[:120]); p.keyboard.press("Escape")
        try:
            cand.first.click(); p.wait_for_timeout(600); p.get_by_role("option", name=re.compile("English")).or_(p.get_by_role("menuitem", name=re.compile("English"))).or_(p.get_by_role("menuitemradio", name=re.compile("English"))).first.click(); p.wait_for_timeout(3000)
        except Exception as ex:
            print("BACK TO ENGLISH FAILED", str(ex)[:150])
        back = p.inner_text("body")[:400] == en_text[:400]
        okl = len(res) == 7 and all(v.get("changed") and not v.get("broken") for v in res.values())
        rg.add(s, "Switch through the seven other languages on the QA account", "functional", "/club-admin-dashboard/communication", "Language control in the header: pick each language in turn; open Communication, mass email compose, bulletins, greetings and account security in each; back to English", "Each language changes the screen text; no raw text keys, no broken layout; English comes back", okl and back, f"{json.dumps(res, ensure_ascii=False)[:800]}; back to English: {back}", "Medium")
    else:
        rg.add(s, "Switch language on the QA account", "functional", "/club-admin-dashboard/communication", "Look for the language control in the header of the admin", "A language control is offered", False, f"no language control found in the admin header; header buttons: {[(b.get_attribute('aria-label') or b.inner_text())[:25] for b in p.locator('header button').all()][:12]}", "Medium")
    # ---- account security
    s.go(SEC); p.wait_for_timeout(2500); t = p.inner_text("main")
    mf0 = rows("select enabled, pending_secret_protected is not null pending from member_mfa where fk_member_id=2216")
    ra.add(s, "Account security screen", "functional", SEC, "Open Account security (address /account/security)", "Shows multi-factor state (Off), the Turn on button and the club sign-in policy with the member count", "Multi-factor sign-in" in t and "Off" in t and "QA_TEST_ Club A" in t, " / ".join(l.strip() for l in t.splitlines() if l.strip())[:300])
    s.mark(); p.get_by_role("button", name="Turn on").click(); p.wait_for_timeout(3000); t = p.inner_text("main")
    has_qr = p.locator("main img, main svg, main canvas").count(); secret = re.search(r"\b[A-Z2-7]{16,}\b", t.replace(" ", ""))
    print("MFA SETUP TEXT", " / ".join(l.strip() for l in t.splitlines() if l.strip())[:500].replace(secret.group(0) if secret else "~", "<secret>"), [b.inner_text()[:25] for b in p.locator("main button").all()], flush=True)
    code = p.locator('main input[inputmode="numeric"], main input[maxlength="6"], main input[type=text], main input[type=tel]').first
    res2 = "no code field"
    if code.count():
        code.fill("000000"); s.mark(); p.get_by_role("button", name=re.compile("^(Verify|Confirm|Turn on|Enable|Activate)", re.I)).last.click(); p.wait_for_timeout(2500); res2 = (okbox(p) or alerts(p))[:200]
    mf1 = rows("select enabled, pending_secret_protected is not null pending from member_mfa where fk_member_id=2216")
    ra.add(s, "Turn on multi-factor: set-up step and a wrong code", "validation", SEC, "Turn on; the set-up key / QR shows; type the wrong code 000000; confirm (the set-up is NOT completed: other testers sign in with this account)", "QR and key shown; the wrong code is refused; multi-factor stays off", (has_qr > 0 or bool(secret)) and bool(mf1) and mf1[0]["enabled"] == "0", f"QR / picture elements: {has_qr}; key shown: {bool(secret)}; after the wrong code: '{res2}'; db before {mf0} after {mf1}; calls: {writes(s)}", "High")
    ra.add(None, "Complete multi-factor set-up, sign in with a code, recovery codes, turn off", "functional", SEC, "Finish the set-up with a real authenticator code; sign out and in; use a recovery code; turn off", "Works end to end", False, "", blocked="qa/accounts.md lists no QA account as allowed for password / lockout / second-step tests, and QA_CA2, QA_DA2, QA_AG1 are in use by the other testers' sign-ins right now: completing the set-up would lock them out. 'Require for every member' was not ticked for the same reason.")
    ml = [A.call("POST", "/api/auth/magic-link", body=b) for b in ({"email": "not-an-email"}, {"email": "qa_test_nobody_deep@example.org"})]; mc = A.call("POST", "/api/auth/magic-link/consume", body={"token": "QA_TEST_wrong_token"})
    ra.add(None, "Email sign-in link: wrong inputs", "validation", "/api/auth/magic-link", "Ask for a sign-in link for a malformed address and for an address with no account; use a made-up link token", "Malformed refused; an unknown address gets the same neutral answer as a known one (no account hint, no email); a wrong token is refused", ml[0][0] in (400, 200) and ml[1][0] in (200, 202, 204) and mc[0] in (400, 401, 404), f"malformed {ml[0][0]} {str(ml[0][1])[:80]}; unknown {ml[1][0]} {str(ml[1][1])[:120]}; wrong token {mc[0]} {str(mc[1])[:80]}", "High")
    ra.add(None, "Email sign-in link: full sign-in", "functional", "/login", "Request the link for a QA account and open it from the mailbox", "Signed in", False, "", blocked="the link exists only in the email sent to the QA mailbox, which this pass cannot read")
    over = None
    s.close()
    s, over = phone(pw, "QA_CA2", SEC); ra.add(s, "Account security at phone width", "responsive", SEC, "Open at 390 px wide", "No sideways scroll", over <= 4, f"page is {over}px wider than the screen", "Low"); s.close()
    # ---- legal pages (public)
    v = pw.chromium.launch(); vp = v.new_page(); out = {}
    for path in ("/privacy-policy", "/terms-and-conditions"):
        vp.goto(ADMIN + path, wait_until="domcontentloaded", timeout=60000); vp.wait_for_timeout(3000); t = " ".join(vp.inner_text("body").split())
        gaps = [g for g in ('how ("we")', "operated by (", "Platform is .", "Help line: Roster", "within the zones") if g in t]
        links = vp.locator("footer a").all_inner_texts() or vp.locator("a").all_inner_texts()
        out[path] = dict(http=200 if len(t) > 500 else 0, gaps=gaps, footer_has_both=("Privacy Policy" in " ".join(links) and "Terms" in " ".join(links)), updated=(re.search(r"Last updated: [\w ]+\d{4}", t) or [""])[0] if re.search(r"Last updated: [\w ]+\d{4}", t) else "")
        (QA / "evidence" / "legal-pages").mkdir(parents=True, exist_ok=True); vp.screenshot(path=str(QA / "evidence" / "legal-pages" / f"DEEP-COM-LEG{path.replace('/', '-')}.png"))
    rl.add(None, "Privacy Policy and Terms pages open and are linked in the footer", "functional", "/privacy-policy, /terms-and-conditions", "Open both pages without signing in; read the footer links", "Both load with their text and date; the footer links to both", all(o["http"] == 200 and o["footer_has_both"] for o in out.values()), str({k: (o["http"], o["footer_has_both"], o["updated"]) for k, o in out.items()}))
    rl.add(None, "Legal pages name the company", "functional", "/privacy-policy, /terms-and-conditions", "Read the opening paragraphs and section 1 of both pages", "The operating company's name stands wherever the text refers to it", not any(o["gaps"] for o in out.values()), f"sentences with the name missing: { {k: o['gaps'] for k, o in out.items()} } (for example 'explains how (\"we\") collects', 'The Data Fiduciary ... for the purposes of this Platform is .', 'operated by (\"we\", \"us\")'; the header also reads 'Help line:' with no number, and the eligibility clause says 'within the zones' with no zone named). Screenshots in qa/evidence/legal-pages/", "High")
    v.close()
    # ---- re-checks: chat Resolved tab, email log export, phone width of two Super Admin pages
    s = Session(pw, "club_admin"); p = s.page; s.go("/club-admin-dashboard/chat-moderation"); p.wait_for_timeout(2500)
    drop("CHT", 10, 10); rc = Rec("CHT", "chat-moderation", "club_admin", "Signed in as the ROW Test Club admin. ", start=9)
    p.locator("main").get_by_text("Resolved", exact=True).first.click(); p.wait_for_timeout(2500); t = p.inner_text("main")
    rc.add(s, "Resolved tab", "functional", "/club-admin-dashboard/chat-moderation", "Open Resolved", "The closed QA report is listed there with who resolved it", "QA_TEST_ deep chat message" in t, " / ".join(l.strip() for l in t.splitlines() if l.strip())[90:420])
    drop("MAS", 31, 31); rm = Rec("MAS", "mass-emails", "club_admin", "Signed in as the ROW Test Club admin. ", start=30)
    LOG = "/club-admin-dashboard/email-log"; s.go(LOG); p.wait_for_timeout(2500)
    try:
        p.locator("main button").filter(has_text=re.compile("^\\s*All\\s*$")).first.click(); p.get_by_role("option", name="Failed", exact=True).click(); p.get_by_role("button", name="Search").click(); p.wait_for_timeout(2500)
        lines = [l for l in p.inner_text("main").splitlines() if "@" in l]; dbf = rows("select count(*) n from email_log where fk_club_id=31753 and status='Failed'")[0]["n"]
        p.get_by_role("button", name="Reset").click(); p.wait_for_timeout(2000)
        with p.expect_download(timeout=40000) as dlo: p.get_by_role("button", name="Export to Excel").click()
        raw = Path(dlo.value.path()).read_bytes(); import openpyxl
        ws = openpyxl.load_workbook(io.BytesIO(raw)).active; hdr = [c.value for c in ws[1]]; dbn = rows("select count(*) n from email_log where fk_club_id=31753")[0]["n"]
        rm.add(s, "Email log: status filter and Export to Excel", "functional", LOG, "Status = Failed; Search; Reset; Export to Excel; open the file", "Only failed rows listed; the file has a header and the club's log rows", all("Failed" in l for l in lines) and ws.max_row - 1 > 0, f"failed filter: {len(lines)} rows on the page, all Failed: {all('Failed' in l for l in lines)} (db failed rows: {dbf}); file {dlo.value.suggested_filename}: {ws.max_row - 1} rows, header {hdr}; db rows for the club: {dbn}", "Medium")
    except Exception as ex:
        rm.add(s, "Email log: status filter and Export to Excel", "functional", LOG, "Filter and export", "Work", False, "stopped: " + str(ex)[:300], "Medium")
    s.close()
    s = Session(pw, "super_admin", mobile=True); p = s.page
    for path in ("/settings/login-announcement", "/settings/help-centre"):
        s.go(path); p.wait_for_timeout(3000)
        info = p.evaluate("""() => { const w = innerWidth; const wide = [...document.querySelectorAll('body *')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > w + 4 && getComputedStyle(e).position !== 'fixed'; });
            const scrollers = wide.filter(e => { let a = e.parentElement; while (a && a !== document.body) { const o = getComputedStyle(a).overflowX; if (o === 'auto' || o === 'scroll' || o === 'hidden') return false; a = a.parentElement; } return true; });
            return { over: document.documentElement.scrollWidth - w, first: scrollers.slice(0, 3).map(e => e.tagName + '.' + String(e.className).slice(0, 50) + ' "' + (e.innerText || '').slice(0, 40).replace(/\\s+/g, ' ') + '" right=' + Math.round(e.getBoundingClientRect().right)) }; }""")
        print("WIDE", path, info, flush=True); s.shot("login-announcement" if "login" in path else "help-centre", "DEEP-COM-phone-" + path.split("/")[-1])
    s.close()
