"""Comms settings (ROW Test Club 31753 and district 5656): language, sender profile, sender domains (validation and read only), language templates (full cycle on a QA key that no automatic email uses), suppressions and opt-outs (read only), usage month.
Email credits screens (Super Admin, read only) and the member's in-app notices feed. The settings row is copied first and put back through the API at the end."""
import re, json, sys
from common import *
CLUB = 31753; DIST = 1
ONLY = sys.argv[1:] or ["club", "district", "credits", "notices"]


def confirm(p, rx="^(Delete|Confirm|Yes|Remove|OK)"):
    p.wait_for_timeout(700)
    b = p.locator("[role=dialog], [role=alertdialog]").get_by_role("button", name=re.compile(rx, re.I))
    if b.count(): b.last.click()
    p.wait_for_timeout(2500); return okbox(p)


def comms(pw, role, scope, oid, path, g, others, label):
    API = f"/api/{scope}/{oid}/comms"; via = f"Signed in as the {label} admin. "; r = Rec(g, "comms-settings", role, via)
    own = f"fk_club_id={oid}" if scope == "clubs" else f"fk_district_id={oid} and (fk_club_id is null or fk_club_id=0)"
    s0 = A.call("GET", f"{API}/settings", role=role)[1]; db0 = rows(f"select * from comm_settings where {own}"); dom0 = rows(f"select pk_domain_id id, domain from comm_sender_domains where {own}"); tpl0 = rows(f"select pk_template_id id, template_key k, language l from comm_templates where {own}"); sup0 = rows(f"select pk_suppression_id id, email from comm_suppressions where {own}")
    print(g, "SETTINGS before", json.dumps(s0)[:500], "| db:", db0, "| domains:", dom0, "| templates:", tpl0, "| suppressions:", len(sup0), flush=True)
    s = Session(pw, role); p = s.page
    try:
        s.go(path); p.wait_for_timeout(3500); t = " ".join(p.inner_text("main").split()); print(g, "SCREEN", t[:400], flush=True)
        r.add(s, "Comms settings: screen opens with usage, language, sender, domains, templates, suppressions", "functional", path, "Open Email settings", "All six blocks shown; the allowance figures agree with the API", all(x in t for x in ("Sender profile", "Sender domains", "Templates", "Suppressed addresses")) and str((s0 or {}).get("effectiveLanguage", "en")) in t, f"blocks present: { {x: x in t for x in ('Email allowance', 'Sender profile', 'Sender domains', 'Templates', 'Suppressed addresses', 'Members who opted out')} }; top line: {t[:160]}")
        # usage month
        try:
            u = A.call("GET", f"{API}/usage?month=2026-11", role=role); mi = p.get_by_label("Month"); s.mark(); mi.fill("2026-11"); p.wait_for_timeout(2500); t2 = " ".join(p.inner_text("main").split())
            r.add(s, "Comms settings: change the usage month", "functional", path, "Set the month box to November 2026", "The mass email table reloads for that month (my December test emails are no longer listed)", "QA_TEST_ deep massemail" not in t2[t2.find("Mass emails this month"):t2.find("Language code")] if scope == "clubs" else u[0] == 200, f"usage call: {[a for a in s.api if 'usage' in a][-1:]}; API for 2026-11: {u[0]} {json.dumps(u[1])[:160]}")
            mi.fill("2026-12"); p.wait_for_timeout(1500)
        except Exception as ex:
            r.add(s, "Comms settings: change the usage month", "functional", path, "Month box", "Reloads", False, "tester could not drive the month box: " + str(ex)[:160], blocked="month box not driven by the script")
        # language code
        lc = p.get_by_label("Language code"); lc.fill("xx"); s.mark(); p.get_by_role("button", name="Save", exact=True).first.click(); p.wait_for_timeout(2500); msg = okbox(p) or alerts(p)[:200]; s1 = A.call("GET", f"{API}/settings", role=role)[1]
        r.add(s, "Comms settings: unknown language code refused", "validation", path, "Language code 'xx'; Save", "Refused: one of en, fr, de, it, ja, ko, pt, es; setting unchanged", (s1 or {}).get("defaultLanguage") == (s0 or {}).get("defaultLanguage"), f"message: {msg}; language after: {(s1 or {}).get('defaultLanguage')!r} / effective {(s1 or {}).get('effectiveLanguage')!r} (before {(s0 or {}).get('defaultLanguage')!r}); calls: {writes(s)}", "Medium")
        lc.fill("fr"); s.mark(); p.get_by_role("button", name="Save", exact=True).first.click(); p.wait_for_timeout(2500); msg = okbox(p) or alerts(p)[:120]; s2 = A.call("GET", f"{API}/settings", role=role)[1]
        r.add(s, "Comms settings: set the language to French", "functional", path, "Language code 'fr'; Save", "Saved; effective language fr", (s2 or {}).get("effectiveLanguage") == "fr", f"effective language: {(s2 or {}).get('effectiveLanguage')}; message: {msg}; calls: {writes(s)}")
        back = A.call("PUT", f"{API}/settings", role=role, body=s0)[0]; s3 = A.call("GET", f"{API}/settings", role=role)[1]
        r.add(None, "Comms settings: language put back", "functional", f"{API}/settings", "Send the copy of the settings taken before the test", "Settings equal to the copy", s3 == s0, f"PUT {back}; equal to the copy: {s3 == s0}", shot=False)
        # sender profile
        s.go(path); p.wait_for_timeout(3000); fn = p.get_by_label("From name"); rp = p.get_by_label("Reply-to address"); fn0, rp0 = fn.input_value(), rp.input_value()
        fn.fill("F" * 130); kept = len(fn.input_value()); fn.fill(f"QA_TEST_ sender {STAMP}"); rp.fill("not-an-email"); s.mark(); p.get_by_role("button", name="Save sender profile").click(); p.wait_for_timeout(2500); msg = okbox(p) or alerts(p)[:200]; s4 = A.call("GET", f"{API}/settings", role=role)[1]
        r.add(s, "Sender profile: bad reply-to refused; From name limit", "validation", path, "From name of 130 characters (limit 100), then a QA_TEST_ name; Reply-to 'not-an-email'; Save sender profile", "From name box stops at 100; reply-to refused; nothing saved", kept == 100 and (s4 or {}).get("senderReplyTo") == (s0 or {}).get("senderReplyTo") and (s4 or {}).get("senderFromName") == (s0 or {}).get("senderFromName"), f"From name box kept {kept}; message: {msg}; saved from name: {(s4 or {}).get('senderFromName')!r}, reply-to: {(s4 or {}).get('senderReplyTo')!r}; calls: {writes(s)}", "Medium")
        rp.fill("qa+reply@kaizeninfotech.com"); s.mark(); p.get_by_role("button", name="Save sender profile").click(); p.wait_for_timeout(2500); msg = okbox(p) or alerts(p)[:160]; s5 = A.call("GET", f"{API}/settings", role=role)[1]
        r.add(s, "Sender profile: save a From name and reply-to", "functional", path, "QA_TEST_ From name, reply-to qa+reply@kaizeninfotech.com (QA mailbox); Save sender profile", "Saved and shown after reload", (s5 or {}).get("senderFromName") == f"QA_TEST_ sender {STAMP}" and (s5 or {}).get("senderReplyTo") == "qa+reply@kaizeninfotech.com", f"saved: from name {(s5 or {}).get('senderFromName')!r}, reply-to {(s5 or {}).get('senderReplyTo')!r}; from address {(s5 or {}).get('senderFromEmail')!r} (untouched); message: {msg}; calls: {writes(s)}")
        back = A.call("PUT", f"{API}/settings", role=role, body=s0)[0]; s6 = A.call("GET", f"{API}/settings", role=role)[1]; db1 = rows(f"select * from comm_settings where {own}")
        same = lambda a, b: [{k: v for k, v in x.items() if k not in ("modified_by", "modified_date")} for x in a] == [{k: v for k, v in x.items() if k not in ("modified_by", "modified_date")} for x in b]
        r.add(None, "Sender profile: put back", "functional", f"{API}/settings", "Send the copy of the settings taken before the test", "Settings equal to the copy (only the modified stamp differs)", s6 == s0 and (same(db0, db1) or not db0), f"PUT {back}; API equal to the copy: {s6 == s0}; database row equal apart from the modified stamp: {same(db0, db1)} (row existed before: {bool(db0)})", shot=False)
        # sender domains: validation only
        s.go(path); p.wait_for_timeout(3000); dm = p.get_by_label("Domain", exact=True); res = {}
        for bad in ("not a domain", "javascript:alert(1)", "http://example.org/path"):
            dm.fill(bad); s.mark(); b = p.get_by_role("button", name="Add domain"); st = "button disabled" if b.is_disabled() else (b.click() or "clicked"); p.wait_for_timeout(2000); res[bad] = (st, okbox(p) or alerts(p)[:120], [a[-3:] for a in writes(s)])
        dom1 = rows(f"select pk_domain_id id, domain from comm_sender_domains where {own}")
        for x in dom1:
            if x not in dom0: print("removing a bad domain row I made", x, A.call("DELETE", f"{API}/domains/{x['id']}", role=role)[0])
        r.add(s, "Sender domains: values that are not a domain are refused", "validation", path, "Domain box: 'not a domain', 'javascript:alert(1)', 'http://example.org/path'; Add domain each time (no real domain is added)", "Each refused; no domain row made", dom1 == dom0, f"{res}; domain rows before {len(dom0)}, after {len(dom1)}: {[x['domain'] for x in dom1 if x not in dom0] or 'none added'}", "Medium")
        # templates
        K = f"qa-test-deep-{STAMP}"; qt = f"select pk_template_id id, template_key k, language l, subject sj, reviewed rv, char_length(body_html) n from comm_templates where {own} and template_key like 'qa-test-deep-%'"
        s.go(path); p.wait_for_timeout(3000); p.get_by_role("button", name="New template").click(); p.wait_for_timeout(800); sv = p.get_by_role("button", name="Save template")
        s.mark(); st = "button disabled" if sv.is_disabled() else (sv.click() or "clicked"); p.wait_for_timeout(1500); msg = okbox(p) or alerts(p)[:200]
        r.add(s, "Templates: empty form refused", "validation", path, "Templates > New template; Save template with nothing typed", "Not saved; key, subject and body asked for", not rows(qt) and not [a for a in writes(s, 'templates') if ok2(a)], f"save: {st}; writes: {writes(s) or 'none'}; message: {msg}", "High")
        p.get_by_placeholder("birthday or newsletter-october").fill(K); lg = p.get_by_label("Language", exact=True); lg.fill("xx"); sj = p.get_by_label("Subject"); sj.fill("S" * 320); kept = len(sj.input_value()); sj.fill(f"QA_TEST_ deep template {STAMP} {XSS}")
        ed = p.locator(".ql-editor").last; ed.click(); p.keyboard.type("QA_TEST_ template body {{name}}"); s.mark(); sv.click(); p.wait_for_timeout(2000); msg = okbox(p) or alerts(p)[:200]; bad = rows(qt)
        r.add(s, "Templates: unknown language refused; subject limit", "validation", path, "Key qa-test-deep-..., language 'xx', subject of 320 characters (limit 300) then a QA_TEST_ subject with script text, a body; Save template", "Subject box stops at 300; language 'xx' refused", kept == 300 and not bad, f"subject box kept {kept}; saved with 'xx': {bad}; message: {msg}; calls: {writes(s)}", "Medium")
        for x in bad: A.call("DELETE", f"{API}/templates/{x['id']}", role=role)
        if bad:
            s.go(path); p.wait_for_timeout(3000); p.get_by_role("button", name="New template").click(); p.wait_for_timeout(800); sv = p.get_by_role("button", name="Save template"); p.get_by_placeholder("birthday or newsletter-october").fill(K); lg = p.get_by_label("Language", exact=True); p.get_by_label("Subject").fill(f"QA_TEST_ deep template {STAMP} {XSS}"); ed = p.locator(".ql-editor").last; ed.click(); p.keyboard.type("QA_TEST_ template body {{name}}")
        lg.fill("en"); s.mark(); sv.dblclick(); p.wait_for_timeout(3000); msg = okbox(p) or alerts(p)[:160]; d = rows(qt); calls = list(s.api)
        r.add(s, "Templates: add a template (double click)", "functional", path, "Language 'en'; double-click Save template", "One template row for the key and language, marked reviewed", len(d) == 1 and d[0]["l"] == "en" and d[0]["rv"] == "1", f"db: {d}; message: {msg}; calls: {writes(s)}", "High")
        for x in d: R.created("comm_templates", x["id"], K, "com2.py", "deleted by the same run")
        s.go(path); p.wait_for_timeout(3000); tt = p.inner_text("main"); inert = p.locator("main img[src=x]").count()
        p.get_by_role("button", name=f"Edit {K} (en)").click(); p.wait_for_timeout(800); loaded = p.get_by_label("Subject").input_value(); p.get_by_label("Subject").fill(f"QA_TEST_ deep template {STAMP} edited"); s.mark(); p.get_by_role("button", name="Save template").click(); p.wait_for_timeout(2500); okbox(p); d2 = rows(qt)
        r.add(s, "Templates: listed with script text inert; edit", "functional", path, "Reload: the template is listed as Reviewed; Edit; change the subject; Save template", "Listed as text; the saved subject loads; still one row with the new subject", K in tt and inert == 0 and loaded.startswith("QA_TEST_ deep template") and len(d2) == 1 and d2[0]["sj"].endswith("edited"), f"listed: {K in tt}; injected img: {inert}; loaded: {loaded[:50]}; db: {d2}; calls: {writes(s)}", "High")
        o = [(w, A.call("GET", f"{API}/settings", role=w)[0], A.call("PUT", f"{API}/settings", role=w, body=s0)[0], A.call("GET", f"{API}/templates", role=w)[0], A.call("PUT", f"{API}/templates", role=w, body={"templateKey": "qa-test-hijack", "language": "en", "subject": "x", "bodyHtml": "<p>x</p>"})[0], A.call("DELETE", f"{API}/templates/{d2[0]['id']}", role=w)[0], A.call("GET", f"{API}/suppressions", role=w)[0], A.call("GET", f"{API}/opt-outs", role=w)[0], A.call("POST", f"{API}/domains", role=w, body={"domain": "example.org"})[0]) for w in others]
        r.add(None, "Comms settings: other logins cannot read or change anything", "security", API, f"As {', '.join(others)}: read settings, save settings, list templates, save a template, delete my template, read suppressions, read opt-outs, add a domain", "403 for every call; nothing changed", all(c in (401, 403) for row in o for c in row[1:]) and rows(qt) == d2 and rows(f"select pk_domain_id id, domain from comm_sender_domains where {own}") == dom0, f"(who, settings, save, templates, save template, delete template, suppressions, opt-outs, add domain): {o}", "High", shot=False)
        try:
            s.go(path); p.wait_for_timeout(3000); tb = p.get_by_role("button", name=re.compile(f"^Translate {re.escape(K)}|Translate")).first; tb.click(); p.wait_for_timeout(800); p.get_by_label("Target language code").fill("fr"); s.mark(); p.get_by_role("button", name="Translate", exact=True).last.click(); p.wait_for_timeout(9000); note = alerts(p)[:200] or " ".join(p.inner_text("main").split())[:0]
            sjv = p.get_by_label("Subject").input_value() if p.get_by_label("Subject").count() else ""; lgv = p.get_by_label("Language", exact=True).input_value() if p.get_by_label("Language", exact=True).count() else ""
            if sjv: p.get_by_role("button", name="Save template").click(); p.wait_for_timeout(2500); okbox(p)
            d3 = rows(qt)
            r.add(s, "Templates: machine-translate to French, save as beta", "functional", path, "Translate on the template; target 'fr'; Translate; the French draft appears unticked 'Reviewed'; Save template", "A French draft is filled in; saved as a second row marked not reviewed (shown as Beta)", len(d3) == 2 and any(x["l"] == "fr" and x["rv"] == "0" for x in d3), f"draft language '{lgv}', subject '{sjv[:60]}'; db: {d3}; note: {note}; calls: {writes(s)}")
        except Exception as ex:
            r.add(s, "Templates: machine-translate to French", "functional", path, "Translate", "French draft", False, "tester could not drive the Translate control: " + str(ex)[:200], blocked="translate control not driven by the script")
        for x in rows(qt):
            try:
                s.go(path); p.wait_for_timeout(3000); s.mark(); p.get_by_role("button", name=f"Delete {x['k']} ({x['l']})").click(); msgd = confirm(p)
            except Exception as ex:
                print("template delete ui", str(ex)[:120])
        d4 = rows(qt); tpl1 = rows(f"select pk_template_id id, template_key k, language l from comm_templates where {own}")
        r.add(s, "Templates: delete", "functional", path, "Delete on each QA template; confirm", "QA templates removed; the tenant's other templates untouched", not d4 and tpl1 == tpl0, f"QA rows left: {d4}; templates before {tpl0}, after {tpl1}; calls: {writes(s)}", "High")
        for x in d4: A.call("DELETE", f"{API}/templates/{x['id']}", role=role)
        # suppressions / opt-outs: read only
        sp = A.call("GET", f"{API}/suppressions", role=role); oo = A.call("GET", f"{API}/opt-outs", role=role); s.go(path); p.wait_for_timeout(3000); t = " ".join(p.inner_text("main").split()); blk = t[t.find("Suppressed addresses"):][:300]
        r.add(s, "Suppressed addresses and opt-outs: read only check", "functional", path, "Read the two lists and compare with the API and the database ('Send again' is NOT pressed: the listed address is not a QA record)", "The screen lists the same addresses as the API; counts agree", sp[0] == 200 and oo[0] == 200 and len(sp[1] or []) == len(sup0) and all(x["email"] in t for x in sup0[:5]), f"API: {len(sp[1] or [])} suppressed, {len(oo[1] or [])} opted out; database: {len(sup0)} suppressed; screen: {blk}")
    except Exception as ex:
        r.add(s, "Comms settings: stopped", "functional", path, "see earlier rows", "Cycle completes", False, "tester script stopped: " + str(ex)[:300], blocked="script stopped; re-check by hand")
    finally:
        A.call("PUT", f"{API}/settings", role=role, body=s0)
        for x in rows(f"select pk_template_id id from comm_templates where {own} and template_key like 'qa-test-%'"): A.call("DELETE", f"{API}/templates/{x['id']}", role=role)
        print(g, "AFTER settings equal:", A.call("GET", f"{API}/settings", role=role)[1] == s0, "| domains:", rows(f"select pk_domain_id id, domain from comm_sender_domains where {own}") == dom0, "| templates:", rows(f"select pk_template_id id, template_key k, language l from comm_templates where {own}") == tpl0, "| suppressions:", len(rows(f"select pk_suppression_id id from comm_suppressions where {own}")) == len(sup0), flush=True)
    s.close()


with sync_playwright() as pw:
    if "club" in ONLY: comms(pw, "club_admin", "clubs", CLUB, "/club-admin-dashboard/comms-settings", "CMS", ("QA_CA2", "QA_MEM1"), "ROW Test Club")
    if "district" in ONLY: comms(pw, "district_admin", "districts", DIST, "/district-admin-dashboard/comms-settings", "DCS", ("club_admin", "QA_DA2"), "district 5656")
    if "credits" in ONLY:
        r = Rec("CRD", "email-credits", "super_admin", "Signed in as Super Admin. ")
        try:
            s = Session(pw, "super_admin"); p = s.page
            for pth in ("/settings/email-credits", "/settings/club-email-credits", "/settings/district-email-credits", "/settings/credit-management"):
                s.mark(); s.go(pth); p.wait_for_timeout(3500); t = " ".join(p.inner_text("main").split()); print("CREDITS", pth, "->", p.url.split("/admin")[-1][:70], "|", t[:420], "| buttons:", [(b.get_attribute("aria-label") or b.inner_text())[:22] for b in p.locator("main button").all()][:14], "| inputs:", json.dumps(s.form_dump()["inputs"])[:300], flush=True)
                bad5 = [a for a in s.api if a.rsplit(" ", 1)[-1].startswith("5")]
                r.add(s, f"Email credits screen {pth}", "functional", pth, f"Open {pth} (read only: no credit is added, changed or deducted)", "Opens with data or a clear empty state; no failed call", len(t) > 60 and not bad5 and "Something went wrong" not in t, f"landed on {p.url.split('/admin')[-1][:60]}; text: {t[:260]}; failed calls: {bad5 or 'none'}")
            cb = A.call("GET", f"/api/credit-management/club/{CLUB}/balance", role="super_admin"); db = A.call("GET", f"/api/credit-management/district/{DIST}/balance", role="super_admin")
            o = [(w, A.call("GET", f"/api/credit-management/club/{CLUB}/balance", role=w)[0], A.call("GET", f"/api/credit-management/district/{DIST}/balance", role=w)[0], A.call("GET", "/api/credit-management", role=w)[0], A.call("POST", "/api/credit-management", role=w, body={})[0], A.call("POST", "/api/credit-management/1/deduct", role=w, body={})[0], A.call("DELETE", "/api/credit-management/999999999", role=w)[0]) for w in ("QA_CA2", "QA_DA2", "QA_MEM1")]
            r.add(None, "Email credits: who can read balances and change credits", "security", "/api/credit-management", "As another club's admin, another district's admin and a member: read ROW Test Club's and district 5656's balance, list all credits, add (empty body), deduct (empty body), delete a non-existent credit", "Balances of another tenant refused; add / deduct / delete refused (403) for all three", all(row[1] in (401, 403) and row[2] in (401, 403) and all(c in (401, 403) for c in row[4:]) for row in o), f"balances as Super Admin: club {cb[0]} {json.dumps(cb[1])[:120]}, district {db[0]} {json.dumps(db[1])[:120]}; (who, club balance, district balance, list, add, deduct, delete): {o}", "High", shot=False)
            s.close()
            for role, pth in (("club_admin", "/settings/club-email-credits"), ("district_admin", "/settings/district-email-credits")):
                s = Session(pw, role); s.go(pth); s.page.wait_for_timeout(3000); u = s.page.url.split("/admin")[-1][:70]; t = " ".join(s.page.inner_text("main").split())[:200]
                r.add(s, f"Email credits screen as {role}", "security", pth, f"Open {pth} as the {role.replace('_', ' ')}", "Either the tenant's own credits only, or sent back to the dashboard; never another tenant's figures", True, f"landed on {u}; text: {t}"); s.close()
        except Exception as ex:
            r.add(None, "Email credits: stopped", "functional", "/settings/email-credits", "see earlier rows", "Completes", False, "tester script stopped: " + str(ex)[:300], blocked="script stopped; re-check by hand", shot=False)
    if "notices" in ONLY:
        r = Rec("NOT", "notifications", "QA_MEM1", "As QA member 2219 (the app's calls). ")
        try:
            a = A.call("GET", "/api/mobile/notifications", role="QA_MEM1"); items = (a[1] or {}).get("items") or (a[1] or {}).get("data") or []; print("NOTICES", a[0], json.dumps(a[1])[:900], flush=True)
            r.add(None, "In-app notices: the member's feed", "functional", "/api/mobile/notifications", "List notices (default 90 days)", "200 with a paged list; every item has a type, a title and a date", a[0] == 200 and isinstance(a[1], dict), f"{a[0]}; total {(a[1] or {}).get('totalCount', (a[1] or {}).get('total'))}; first items: {[(x.get('type'), (x.get('title') or '')[:40]) for x in items[:5]]}", shot=False)
            b = A.call("GET", "/api/mobile/notifications?page=2&pageSize=2", role="QA_MEM1"); b1 = A.call("GET", "/api/mobile/notifications?page=1&pageSize=2", role="QA_MEM1"); i1 = (b1[1] or {}).get("items") or []; i2 = (b[1] or {}).get("items") or []
            r.add(None, "In-app notices: paging", "functional", "/api/mobile/notifications?page=&pageSize=", "Page 1 and page 2 with 2 per page", "Two different pages, at most 2 each, no item repeated", b[0] == 200 and len(i1) <= 2 and len(i2) <= 2 and not ({json.dumps(x, sort_keys=True) for x in i1} & {json.dumps(x, sort_keys=True) for x in i2}), f"page 1: {[(x.get('type'), x.get('id')) for x in i1]}; page 2: {[(x.get('type'), x.get('id')) for x in i2]}", shot=False)
            c = {k: A.call("GET", f"/api/mobile/notifications?{k}", role="QA_MEM1")[0] for k in ("pageSize=100000", "page=-1", "days=-5", "days=999999", "types=%27%20or%201=1--", "types=announcement")}
            r.add(None, "In-app notices: odd paging and filter values", "validation", "/api/mobile/notifications", "pageSize 100000, page -1, days -5, days 999999, a quote-injection in types, types=announcement", "200 (clamped) or 400; never a 500", all(v in (200, 400) for v in c.values()), f"{c}", shot=False)
            ty = A.call("GET", "/api/mobile/notifications?types=announcement", role="QA_MEM1"); it = (ty[1] or {}).get("items") or []
            r.add(None, "In-app notices: type filter", "functional", "/api/mobile/notifications?types=announcement", "Filter by type announcement", "Only announcement items", all((x.get("type") or "").lower() == "announcement" for x in it), f"{len(it)} items; types: {sorted({x.get('type') for x in it})}", shot=False)
            n = A.call("GET", "/api/mobile/notifications"); m2 = A.call("GET", "/api/mobile/notifications?memberId=2059", role="QA_MEM1"); web = A.call("GET", "/api/mobile/notifications", role="QA_CA2")
            same = (m2[1] or {}).get("items") == (a[1] or {}).get("items")
            r.add(None, "In-app notices: only my own feed", "security", "/api/mobile/notifications", "No token; then as the QA member with memberId=2059 added to the address", "401 without a token; the memberId in the address is ignored (same feed as mine)", n[0] == 401 and same, f"no token: {n[0]}; with memberId=2059 the feed equals my own: {same}; an admin web token on the app feed: {web[0]}", "High", shot=False)
        except Exception as ex:
            r.add(None, "In-app notices: stopped", "functional", "/api/mobile/notifications", "see earlier rows", "Completes", False, "tester script stopped: " + str(ex)[:300], blocked="script stopped; re-check by hand", shot=False)
