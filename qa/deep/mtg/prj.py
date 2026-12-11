"""Service projects, v2 forms: one create / view / edit / delete cycle per project type in ROW Test Club.
usage: python prj.py [type-folder ...]   "Send Email notification" is never ticked; a request that carries sendEmail=true is aborted."""
from common import *
CLUB, YEAR = 31753, 47
TYPES = [("club-service", "CS"), ("community-service", "CM"), ("international-service", "IN"), ("vocational-service", "VO"), ("new-generation-service", "NG"), ("public-image-initiative", "PI")]
want = sys.argv[1:]
IMG = str(STATE / "QA_TEST_img.png"); PDF = str(STATE / "QA_TEST_doc.pdf")
DATE = time.strftime("%d/%m/%Y", time.localtime(time.time() - 2 * 86400))
_lt = time.localtime(time.time() - 2 * 86400)
DAYLABEL = f"{time.strftime('%A', _lt)}, {_lt.tm_mday} {time.strftime('%B %Y', _lt)}"
PA = f"/api/clubs/{CLUB}/projects"
blocked_send = []


def guard(route):
    r = route.request
    if r.method in ("POST", "PUT") and "/projects" in r.url and "upload" not in r.url and "photos" not in r.url:
        try:
            d = r.post_data_json or {}
        except Exception:
            d = {}
        if any(v is True and re.search("mail|notif|sms|push", k, re.I) for k, v in d.items()):
            blocked_send.append(r.url); return route.abort()
    route.continue_()


def err_text(p):
    t = []
    for sel in ("[role=alert]", ".text-red-600", ".text-red-500", ".text-destructive", ".text-error"):
        for e in p.locator("main").locator(sel).all()[:4]:
            try:
                x = e.inner_text().strip()
                if x and x not in t:
                    t.append(x[:120])
            except Exception:
                pass
    return " | ".join(t)


def fill_form(p, title, extra="QA_TEST_ value", files=True):
    m = p.locator("main")
    for _ in range(3):
        info = m.locator("input[type=radio]").evaluate_all("""els => els.map((e, i) => ({i, g: e.name || 'g' + Array.from(document.querySelectorAll('*')).indexOf(e.parentElement.parentElement), l: (e.closest('label') ? e.closest('label').innerText : '').trim(), c: e.checked}))""")
        groups = {}
        for r in info:
            groups.setdefault(r["g"], []).append(r)
        todo = [g for g in groups.values() if not any(r["c"] for r in g)]
        if not todo:
            break
        for g in todo:
            pickr = next((r for r in g if r["l"].lower() in ("no", "no, own club project")), g[0])
            try:
                m.locator("input[type=radio]").nth(pickr["i"]).click(force=True, timeout=3000)
            except Exception:
                pass
        p.wait_for_timeout(500)
    p.wait_for_timeout(300)
    sel = m.locator("select")
    for i in range(sel.count()):
        e = sel.nth(i)
        try:
            if e.is_disabled() or e.input_value() not in ("", "0", "__v2_empty__"):
                continue
            vals = [o.get_attribute("value") for o in e.locator("option").all()]
            vals = [v for v in vals if v not in (None, "", "0", "__v2_empty__")]
            if vals:
                e.select_option(value=vals[-1] if "Global Grant" in e.inner_text() else vals[0]); p.wait_for_timeout(350)
        except Exception:
            pass
    p.wait_for_timeout(400)
    tx = m.locator("input[type=text], input:not([type])"); first = True; filled = []
    for i in range(tx.count()):
        e = tx.nth(i)
        try:
            if not e.is_visible() or e.is_disabled() or e.get_attribute("readonly") is not None:
                continue
            ph = e.get_attribute("placeholder", timeout=2000) or ""
            if "dd/mm" in ph.lower():
                if e.input_value():
                    continue
                e.click(); e.fill(DATE); p.keyboard.press("Escape"); p.wait_for_timeout(200)
                if not e.input_value():
                    cal = m.get_by_role("button", name="Open calendar")
                    cal.nth(min(len([x for x in filled if x.startswith("date=")]), cal.count() - 1)).click(); p.wait_for_timeout(700)
                    pop = p.locator("[role=dialog]").filter(has_text="Apply").last
                    pop.locator(f'[aria-label="{DAYLABEL}"]').first.click(); p.wait_for_timeout(300); pop.get_by_role("button", name="Apply").click(); p.wait_for_timeout(500)
                filled.append("date=" + e.input_value()); continue
            if "earch" in ph:
                continue
            mx = int(e.get_attribute("maxlength") or 60); im = (e.get_attribute("inputmode") or "")
            if e.input_value():
                first = False; continue
            if "locked" in ph.lower():
                continue
            if first:
                e.fill(title[:mx]); first = False
            elif im in ("numeric", "decimal") or re.search("amount|cost|number|no\\.|count|hours|benefici|rotarian", ph, re.I):
                e.fill("5")
            else:
                e.fill(extra[:mx])
            filled.append(ph[:18] or "text")
        except Exception:
            pass
    nm = m.locator("input[type=number]")
    for i in range(nm.count()):
        try:
            if nm.nth(i).is_visible() and not nm.nth(i).is_disabled() and not nm.nth(i).input_value():
                nm.nth(i).fill("5")
        except Exception:
            pass
    ta = m.locator("textarea")
    for i in range(ta.count()):
        try:
            if ta.nth(i).is_visible() and not ta.nth(i).input_value():
                mx = int(ta.nth(i).get_attribute("maxlength") or 500); ta.nth(i).fill((f"QA_TEST_ description {XSS}")[:mx])
        except Exception:
            pass
    fl = m.locator("input[type=file]"); nf = 0
    for i in range(fl.count() if files else 0):
        try:
            acc = (fl.nth(i).get_attribute("accept", timeout=2000) or "").lower()
            fl.nth(i).set_input_files(PDF if ".pdf" in acc else IMG, timeout=5000); nf += 1
            p.wait_for_timeout(2500)
            d = p.locator("[role=dialog]").last
            if d.count() and d.get_by_role("button", name=re.compile("^(Save|Crop|Apply|Done|Upload)")).count():
                d.get_by_role("button", name=re.compile("^(Save|Crop|Apply|Done|Upload)")).first.click(); p.wait_for_timeout(2000)
        except Exception:
            pass
    p.wait_for_timeout(2500)
    em = m.get_by_text(re.compile("Send Email notification|Send email|Notify", re.I))
    cb = m.locator("label").filter(has_text=re.compile("Send Email|Notify", re.I)).locator("input[type=checkbox]")
    ticked = any(cb.nth(i).is_checked() for i in range(cb.count()))
    return filled, nf, ticked


def find_mine(module_id, text):
    st, b = api("GET", f"{PA}?moduleId={module_id}&yearId={YEAR}&page=1&pageSize=50&search=QA_TEST_%20deep", "club_admin")
    items = (b.get("items") or b.get("data") or []) if isinstance(b, dict) else (b or [])
    return [x for x in items if text in str(x.get("title", ""))]


with sync_playwright() as pw:
    s = S(pw, "club_admin"); p = s.page; hook_bodies(s); p.route("**/api/clubs/*/projects**", guard)
    rec = Rec("PRJ", "service-projects", "club_admin"); first_body = None; first_id = None
    try:
        for folder, code in TYPES:
            if want and folder not in want:
                continue
            T = f"QA_TEST_ deep {code} {STAMP}"; ADD = f"/clubs/{CLUB}/{folder}/v2/add"; LIST = f"/clubs/{CLUB}/{folder}/v2"

            def cycle():
                global first_body, first_id
                s.go(ADD); p.wait_for_timeout(1800); head = p.locator("main").inner_text().split("\n")[0][:60]
                save = p.locator("main").get_by_role("button", name=re.compile("^(Save|Submit|Add |Create)")).last
                s.mark(); save.click(); p.wait_for_timeout(1500); e0 = (dlgok(p) + " " + err_text(p)).strip()
                rec.add(s, f"{folder}: empty form is refused", "validation", f"{ADD} ('{head}') > Save with nothing filled", "Not saved; says what is missing", not wsucc(s, "/projects"), f"refused: {e0[:160]}" if not wsucc(s, "/projects") else f"SAVED {s.calls()}", "High", route=ADD)
                filled, nf, ticked = fill_form(p, T)
                ai = p.locator("main").get_by_role("button", name="Auto-Suggest")
                if ai.count() and not ai.first.is_disabled():
                    s.mark(); ai.first.click(); p.wait_for_timeout(9000); aim = dlgok(p); aic = [a for a in s.api if "suggest" in a]
                    rec.add(s, f"{folder}: Auto-Suggest (AI) for the area of focus", "functional", "Title and description filled > Auto-Suggest", "Suggestions appear", bool(aic) and aic[-1].endswith("200"), f"calls {aic}; screen said '{aim[:120]}'", "Low", route=ADD)
                f2, _, ticked = fill_form(p, T, files=False); filled += ["| 2nd pass:"] + f2
                if ticked:
                    rec.add(s, f"{folder}: create", "functional", "fill the form", "saved", False, "", blocked="Send Email notification was ticked and could not be cleared; not saved", route=ADD); return
                s.mark(); save.dblclick(); p.wait_for_timeout(5000); s.settle(8000); e1 = (dlgok(p) + " " + err_text(p)).strip()
                body = s.bodies.get(f"POST clubs/{CLUB}/projects"); posts = wsucc(s, f"clubs/{CLUB}/projects", "POST"); posts = [c for c in posts if "upload" not in c and "photos" not in c]
                mid = (body or {}).get("moduleId"); mine = find_mine(mid, T) if mid else []
                for x in mine:
                    R.created("projects (year table)", x.get("id"), T, "prj.py", "deleted in the same run")
                okc = len(mine) == 1 and len(posts) == 1 and not (body or {}).get("sendEmail")
                rec.add(s, f"{folder}: create with every field and a photo (double click saves one)", "functional", f"Fill every input the form shows (title, description with script text, date {DATE}, type, numbers, lists, documents, photo), email notification left unticked; double-click Save",
                        "One project saved for 2026-27", okc, f"fields filled {filled}; files set {nf}; saved rows {len(mine)}; save calls {posts}; screen said '{e1[:200]}'; sendEmail in the request {(body or {}).get('sendEmail')}; sent keys {sorted((body or {}).keys())[:40]}", "High", T, route=ADD)
                if not mine:
                    return
                ID = mine[0]["id"]
                if first_body is None:
                    first_body, first_id = body, ID
                st, det = api("GET", f"{PA}/{YEAR}/{ID}", "club_admin"); ds = json.dumps(det) if st == 200 else str(det)
                sq = sql(f"select table_name from information_schema.columns where table_schema=database() and column_name in ('title','Title','project_title','ProjectTitle') and table_name like '%project%' limit 12") if folder == TYPES[0][0] or want else ""
                s.go(LIST); p.wait_for_timeout(2000); onlist = p.locator("main").get_by_text(T).count()
                rec.add(s, f"{folder}: saved values read back, listed, script text inert", "functional", f"GET the project; open {LIST}", "Title, description, date and at least one photo stored; row on the list; no script dialog",
                        st == 200 and T in ds and "QA_TEST_ description" in ds and bool(re.search(r'"(photos|images)": \[\{', ds) or "imagePath" in ds) and onlist >= 1 and not s.dialogs, f"HTTP {st}; photo stored {'imagePath' in ds}; on the list {onlist}; dialogs {s.dialogs}; record: {ds[:260]}", "High", route=LIST)
                if sq:
                    print("project tables:", " ".join(sq.split())[:500])
                # view page
                s.go(f"/clubs/{CLUB}/{folder}/{ID}"); p.wait_for_timeout(1800); vt = " ".join(p.locator("main").inner_text().split())
                if T in vt:
                    rec.add(s, f"{folder}: view page", "functional", f"/clubs/{CLUB}/{folder}/{ID}", "Shows the saved title, description as plain text and the photo", "QA_TEST_ description" in vt and not s.dialogs and p.locator("main img").count() >= 1, f"images {p.locator('main img').count()}; dialogs {s.dialogs}; text: {vt[:200]}", "Medium", route=f"/clubs/{CLUB}/{folder}/[id]")
                # edit
                s.go(f"{LIST}/{ID}/edit"); p.wait_for_timeout(2500); m = p.locator("main"); ti = m.locator("input[type=text], input:not([type])").first
                shown = ti.input_value() if ti.count() else ""
                if shown.startswith(T):
                    ti.fill(T + " ed"); ta = m.locator("textarea").first
                    if ta.count():
                        ta.fill("QA_TEST_ description edited")
                    nmi = m.locator("input[type=number]").first
                    if nmi.count() and nmi.is_visible():
                        nmi.fill("6")
                    cb = m.locator("label").filter(has_text=re.compile("Send Email|Notify", re.I)).locator("input[type=checkbox]")
                    if any(cb.nth(i).is_checked() for i in range(cb.count())):
                        rec.add(s, f"{folder}: edit", "functional", "edit", "saved", False, "", blocked="email notification ticked on the edit form"); return
                    s.mark(); m.get_by_role("button", name=re.compile("^(Save|Update|Submit)")).last.click(); p.wait_for_timeout(5000); e2 = (dlgok(p) + " " + err_text(p)).strip()
                st, det = api("GET", f"{PA}/{YEAR}/{ID}", "club_admin"); ds = json.dumps(det) if st == 200 else str(det)
                rec.add(s, f"{folder}: edit title, description and the first number", "functional", f"{LIST}/[id]/edit > change them > save", "Changes stored; the photo is still there", T + " ed" in ds and "description edited" in ds and "imagePath" in ds,
                        f"form opened with '{shown[:40]}'; calls {s.calls()}; screen said '{(e2 if shown.startswith(T) else '')[:160]}'; now: {ds[:200]}", "High", route=f"{LIST}/[id]/edit")
                # delete on the list
                s.go(LIST); p.wait_for_timeout(2000); row = p.locator("main tr, main li, main article, main [class*=card]").filter(has_text=T).last; acts = []
                try:
                    acts = [(b.get_attribute("aria-label") or b.get_attribute("title") or b.inner_text() or "").strip()[:20] for b in row.get_by_role("button").all()]
                    s.mark(); row.get_by_role("button", name=re.compile("Delete|Remove", re.I)).first.click(timeout=6000); confirm(p); p.wait_for_timeout(2500); dlgok(p); how = "Delete on the list"
                except Exception as e:
                    how = "no Delete could be driven on the list row: " + str(e)[:60]
                left = find_mine(mid, T); st, det = api("GET", f"{PA}/{YEAR}/{ID}", "club_admin")
                rec.add(s, f"{folder}: delete", "functional", "v2 list > Delete on the QA project, confirm", "Gone from the list; opening it gives not found", not left and "Delete on the list" == how, f"{how}; row actions {acts}; still listed {len(left)}; open now HTTP {st}", "High", route=LIST)
                s.mobile(); res = {}
                for path in (LIST, ADD):
                    s.go(path); p.wait_for_timeout(900); res[path.split(str(CLUB))[-1]] = s.overflow()
                rec.add(s, f"{folder}: phone width 390", "responsive", "v2 list and add form at 390 wide", "No sideways overflow", all(v <= 4 for v in res.values()), f"{res}", "Low", route=LIST); s.mobile(False)
            tryit(rec, s, f"{folder}", cycle, ADD)
            mid = (s.bodies.get(f"POST clubs/{CLUB}/projects") or {}).get("moduleId")
            for x in (find_mine(mid, "QA_TEST_ deep") if mid else []):
                print("cleanup project", folder, x.get("id"), api("DELETE", f"{PA}/{YEAR}/{x['id']}", "club_admin")[0])
            s.bodies.pop(f"POST clubs/{CLUB}/projects", None)

        if first_body and (not want or "api" in want or len(want) > 0):
            b = dict(first_body, title=f"QA_TEST_ deep API {STAMP}"); res = {}
            for k, bb in (("no title", dict(b, title="")), ("300 character title", dict(b, title="QA_TEST_ deep API " + LONG)), ("date in year 2031", dict(b, projectDate="2031-05-05")), ("cost -5", dict(b, projectCost=-5)), ("no photo", dict(b, photos=[]))):
                st, r = api("POST", PA, "club_admin", bb); res[k] = f"{st} {str(r)[:70]}"
            extra = find_mine(first_body.get("moduleId"), "QA_TEST_ deep API")
            for x in extra:
                api("DELETE", f"{PA}/{YEAR}/{x['id']}", "club_admin")
            rec.add(None, "Project save call: wrong values are refused by the server", "validation", f"POST {PA} with each wrong value (the form's own body otherwise)", "400 each; nothing saved", all(v[0] == "4" for v in res.values()) and not extra, f"{res}; rows saved (then deleted) {len(extra)}", "High", route=f"POST {PA}")
            refused(rec, "Add a project to another club", "POST", PA, b, ("QA_CA2", "QA_MEM1", "QA_AG2"), route=f"POST {PA}")
            refused(rec, "Delete another club's project", "DELETE", f"{PA}/{YEAR}/432", None, ("QA_CA2", "QA_MEM1"), route=f"DELETE {PA}/[year]/[id]")
        if blocked_send:
            print("ABORTED requests carrying a send flag:", blocked_send)
    finally:
        s.close()
