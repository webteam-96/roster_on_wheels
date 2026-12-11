"""Service projects second pass: deliberate fills of the conditional blocks on the v2 forms, and the old (non-v2) add forms.
usage: python prj2.py [v2] [old] [folder ...]   Email notification is never ticked (requests carrying a send flag are aborted)."""
import sys
_argv = sys.argv; sys.argv = [sys.argv[0], "__none__"]
exec(open("prj.py", encoding="utf-8").read().split("with sync_playwright() as pw:")[0])
sys.argv = _argv
args = sys.argv[1:]
V2 = [("community-service", "CM"), ("international-service", "IN"), ("vocational-service", "VO"), ("new-generation-service", "NG"), ("public-image-initiative", "PI")]
OLD = [("club-service", "CS"), ("international-service", "IN"), ("vocational-service", "VO"), ("new-generation-service", "NG"), ("public-image-initiative", "PI"), ("projects", "PR")]
only = [a for a in args if a not in ("v2", "old")]
VARIANTS = {
    "A": dict(kind="One Time Project", joint="Yes", fund="Global Grant", note="one time, joint Yes (co-host, role Co-Host Club), Global Grant block"),
    "B": dict(kind="Ongoing / Repeat Project", joint="No", fund="CSR", note="ongoing / repeat (Create New), joint No, CSR block"),
}


def lab(p, text, exact=True):
    l = p.locator("main label").filter(has_text=re.compile("^" + re.escape(text) + "$") if exact else text)
    if l.count():
        l.first.click(); p.wait_for_timeout(600)
        d = p.locator("[role=dialog], [role=alertdialog]")
        if d.count() and d.last.get_by_role("button", name="Close").count():
            d.last.get_by_role("button", name="Close").first.click(); p.wait_for_timeout(500)
        return True
    return False


def by_label(p, text, value):
    """fill the input that sits under a label starting with the text"""
    e = p.locator("main label").filter(has_text=re.compile("^" + re.escape(text))).first
    if not e.count():
        return False
    box = e.locator("xpath=following::input[not(@type) or @type='text' or @type='number'][1]").first
    box.fill(value); return True


def set_blocks(p, v, T):
    done = []
    if lab(p, v["kind"]):
        done.append(v["kind"])
    if v["kind"].startswith("Ongoing") and lab(p, "Create New"):
        done.append("Create New=" + str(by_label(p, "Ongoing/Repeat Type", "QA_TEST_ ongoing type")))
    if lab(p, v["joint"]):
        done.append("joint " + v["joint"])
        if v["joint"] == "Yes":
            done.append("co-host=" + str(by_label(p, "Name of Co-host", "QA_TEST_ co-host club"))); lab(p, "Co-Host Club"); done.append("role Co-Host Club")
    f = p.locator("main select").filter(has=p.locator("option", has_text="Global Grant")).first
    if f.count():
        f.select_option(label=v["fund"]); p.wait_for_timeout(700); done.append("funding " + v["fund"])
        if v["fund"] == "Global Grant":
            for l_, val in (("Global Grant Number", "7712345"), ("Amount Sanctioned", "3000"), ("Amount Received", "2000"), ("Amount spent", "1500"), ("Host Clubs", "QA_TEST_ host club"), ("Global Partner", "QA_TEST_ partner club")):
                done.append(f"{l_}={by_label(p, l_, val)}")
        if v["fund"] == "CSR":
            for l_, val in (("Name of the CSR Company", "QA_TEST_ CSR Co"), ("Amount Sanctioned", "900"), ("Amount Received", "800")):
                done.append(f"{l_}={by_label(p, l_, val)}")
    return done


def sweep(folder):
    for x in sqlrows(f"select pk_project_id id, title from rotary_projects_2026_27 where fk_club_id={CLUB} and title like 'QA_TEST_%' and (isdeleted=0 or isdeleted is null)"):
        print("cleanup", folder, x, api("DELETE", f"{PA}/{YEAR}/{x['id']}", "club_admin")[0])


def sqlrow(ID):
    r = sqlrows(f"select * from rotary_projects_2026_27 where pk_project_id={ID}")
    return {k: v for k, v in (r[0] if r else {}).items() if re.search("joint|host|grant|csr|sanction|receiv|spent|type|funding|title|ongoing|partner|role|isdeleted", k, re.I) and v not in ("NULL", "")}


with sync_playwright() as pw:
    s = S(pw, "club_admin"); p = s.page; hook_bodies(s); p.route("**/api/clubs/*/projects**", guard)
    try:
        if not args or "v2" in args:
            rec = Rec("PJ2", "service-projects", "club_admin")
            for folder, code in V2:
                if only and folder not in only:
                    continue
                for vk, v in VARIANTS.items():
                    T = f"QA_TEST_ deep {code}{vk} {STAMP}"; ADD = f"/clubs/{CLUB}/{folder}/v2/add"; LIST = f"/clubs/{CLUB}/{folder}/v2"

                    def cycle():
                        s.go(ADD); p.wait_for_timeout(1800)
                        p.get_by_placeholder("Project title").first.fill(T)
                        done = set_blocks(p, v, T); filled, nf, ticked = fill_form(p, T); f2, _, ticked = fill_form(p, T, files=False)
                        if ticked:
                            rec.add(s, f"{folder} {vk}: create", "functional", "fill", "saved", False, "", blocked="email notification ticked"); return
                        s.mark(); p.locator("main").get_by_role("button", name=re.compile("^Save")).last.click(); p.wait_for_timeout(5000); s.settle(8000); e1 = (dlgok(p) + " " + err_text(p)).strip()
                        body = s.bodies.get(f"POST clubs/{CLUB}/projects") or {}; mid = body.get("moduleId"); mine = [{"id": int(x["id"])} for x in sqlrows(f"select pk_project_id id from rotary_projects_2026_27 where fk_club_id={CLUB} and title='{T}' and (isdeleted=0 or isdeleted is null)")]
                        onlist = len(find_mine(mid, T)) if mid else 0
                        if not mine:
                            rec.add(s, f"{folder} {vk}: create ({v['note']})", "functional", f"{ADD}: {done}; then every other field and a photo; Save", "Saved", False, f"not saved; screen said '{e1[:220]}'; blocks set {done}; calls {s.calls()}", "High", T, route=ADD); return
                        ID = mine[0]["id"]; R.created("rotary_projects", ID, T, "prj2.py", "deleted in the same run")
                        st, det = api("GET", f"{PA}/{YEAR}/{ID}", "club_admin"); ds = json.dumps(det); sq = sqlrow(ID)
                        want = (["QA_TEST_ co-host club"] if "co-host=True" in done else []) + (["7712345", "QA_TEST_ host club", "QA_TEST_ partner club"] if "Global Grant Number=True" in done else []) + (["QA_TEST_ CSR Co"] if "Name of the CSR Company=True" in done else []) + (["QA_TEST_ ongoing type"] if "Create New=True" in done else [])
                        miss = [w for w in want if w not in ds]; missq = [w for w in want if w not in json.dumps(sq)]
                        rec.add(s, f"{folder} {vk}: create and read back ({v['note']})", "functional", f"{ADD}: {done}; every other field and a photo; Save; GET the record; SQL rotary_projects", "Every conditional value typed is stored (API and SQL)",
                                st == 200 and not miss and not missq, f"on the list API {onlist}; missing in the API record {miss}; missing in SQL {missq}; type sent '{body.get('projectType')}', joint sent {body.get('isJointProject')}; SQL {str(sq)[:420]}; screen said '{e1[:60]}'", "High", T, route=ADD)
                        res = {}
                        for path in (f"/clubs/{CLUB}/{folder}/{ID}", f"{LIST}/{ID}/edit"):
                            s.go(path); p.wait_for_timeout(2200); txt = " ".join(p.locator("main").inner_text().split()); vals = " ".join(x.input_value() for x in p.locator("main input[type=text], main input:not([type]), main input[type=number]").all()[:40])
                            s.mobile(); p.wait_for_timeout(700); ov = s.overflow(); s.mobile(False); p.wait_for_timeout(300)
                            res[path.split(str(CLUB))[-1].replace(str(ID), "[id]")] = {"shows the title": T in txt + vals, "conditional values shown": [w for w in want if w in txt + vals], "overflow at 390": ov}
                        vw = res.get(f"/{folder}/[id]", {}); ed = res.get(f"/{folder}/v2/[id]/edit", {})
                        rec.add(s, f"{folder} {vk}: view and edit pages show the conditional values; phone width", "functional", "Open the view page and the v2 edit page; same at 390 wide", "Both carry the co-host / grant / CSR / ongoing values; no sideways overflow",
                                ed.get("shows the title") and len(ed.get("conditional values shown", [])) == len(want) and all(r["overflow at 390"] <= 4 for r in res.values()) and (not vw.get("shows the title") or len(vw["conditional values shown"]) >= 1 or not want), f"{res}; expected values {want}", "Medium", route=f"/clubs/{CLUB}/{folder}/[id]")
                        # edit: switch the blocks the other way
                        s.go(f"{LIST}/{ID}/edit"); p.wait_for_timeout(2500); m = p.locator("main")
                        f = m.locator("select").filter(has=p.locator("option", has_text="Global Grant")).first; ch = []
                        if f.count():
                            f.select_option(label="Self Funded"); p.wait_for_timeout(600); ch.append("funding -> Self Funded")
                        if v["joint"] == "Yes" and lab(p, "No"):
                            ch.append("joint -> No")
                        ti = m.locator("input[type=text], input:not([type])").filter(has=p.locator("xpath=self::*[@maxlength='50']")).first
                        if not ti.count():
                            ti = m.get_by_placeholder("Project title").first
                        ti.fill(T + " ed"); s.mark(); m.get_by_role("button", name=re.compile("^(Save|Update)")).last.click(); p.wait_for_timeout(5000); e2 = (dlgok(p) + " " + err_text(p)).strip()
                        st, det = api("GET", f"{PA}/{YEAR}/{ID}", "club_admin"); ds = json.dumps(det); stale = [w for w in want if w in ds and w != "QA_TEST_ ongoing type"]
                        rec.add(s, f"{folder} {vk}: edit, switching the blocks off", "functional", f"v2 edit: {ch}, title + ' ed'; save", "Saved; the grant / CSR / co-host values of the block that was switched off are cleared", (T + " ed") in ds and not stale,
                                f"calls {s.calls()}; screen said '{e2[:120]}'; title edited {(T + ' ed') in ds}; values still stored after switching off {stale}", "Medium", route=f"{LIST}/[id]/edit")
                        st, _ = api("DELETE", f"{PA}/{YEAR}/{ID}", "QA_CA2"); s.go(LIST); p.wait_for_timeout(2000); row = p.locator("main tr, main li, main article, main [class*=card]").filter(has_text=T).last
                        acts = []; how = "Delete on the list"
                        try:
                            acts = [(b.get_attribute("aria-label") or b.get_attribute("title") or b.inner_text() or "").strip()[:22] for b in row.get_by_role("button").all()]
                            row.get_by_role("button", name=re.compile("Delete|Remove", re.I)).first.click(timeout=6000); confirm(p); p.wait_for_timeout(2500); how += " -> " + dlgok(p)[:120]
                        except Exception as e:
                            how = f"could not delete on the list (rows with the title {row.count()}): {str(e)[:60]}"
                        st2, _ = api("GET", f"{PA}/{YEAR}/{ID}", "club_admin"); sq = sqlrow(ID)
                        rec.add(s, f"{folder} {vk}: delete (another club's admin refused first)", "functional", "DELETE as another club's admin; then Delete on the v2 list", "403 for the other club; then gone (open gives 404, SQL isdeleted = 1)", st == 403 and st2 == 404, f"other club HTTP {st}; {how}; row actions {acts}; open now HTTP {st2}; SQL {dict((k, w) for k, w in sq.items() if 'delet' in k.lower())}", "High", route=LIST)
                    tryit(rec, s, f"{folder} {vk}", cycle, ADD)
                    sweep(folder)
                    s.bodies.pop(f"POST clubs/{CLUB}/projects", None)

        if not args or "old" in args:
            rec = Rec("PJO", "service-projects", "club_admin")
            for folder, code in OLD:
                if only and folder not in only:
                    continue
                T = f"QA_TEST_ deep O{code} {STAMP}"; ADD = f"/clubs/{CLUB}/{folder}/add"

                def old():
                    s.go(ADD); p.wait_for_timeout(2200); head = " ".join(p.locator("main").inner_text().split())[:70]; url = p.url.split("/admin")[-1]
                    sv = p.locator("main").get_by_role("button", name=re.compile("^(Save|Submit|Add |Create)"))
                    if not sv.count():
                        rec.add(s, f"old form {folder}/add", "functional", ADD, "An add form", False, f"no save button; landed on {url}; text: {head}", "Medium", route=ADD); return
                    s.mark(); sv.last.click(); p.wait_for_timeout(1500); e0 = (dlgok(p) + " " + err_text(p)).strip(); emp = not [c for c in wsucc(s, "/projects") if "upload" not in c]
                    filled, nf, ticked = fill_form(p, T); fill_form(p, T, files=False)
                    for b in p.locator("main").get_by_role("button", name="Upload").all():
                        try:
                            b.click(timeout=2000); p.wait_for_timeout(2500)
                        except Exception:
                            pass
                    if ticked:
                        rec.add(s, f"old form {folder}/add", "functional", "fill", "saved", False, "", blocked="email notification ticked"); return
                    s.mark(); sv.last.dblclick(); p.wait_for_timeout(5000); s.settle(8000); e1 = (dlgok(p) + " " + err_text(p)).strip()
                    body = s.bodies.get(f"POST clubs/{CLUB}/projects") or {}; mid = body.get("moduleId"); mine = find_mine(mid, T) if mid else []
                    posts = [c for c in wsucc(s, f"clubs/{CLUB}/projects", "POST") if "upload" not in c and "photos" not in c]
                    for x in mine:
                        R.created("rotary_projects", x["id"], T, "prj2.py (old form)", "deleted in the same run")
                    ds = json.dumps(api("GET", f"{PA}/{YEAR}/{mine[0]['id']}", "club_admin")[1]) if mine else ""
                    rec.add(s, f"old form {folder}/add: empty refused, then create with every field (double click saves one), read back", "functional", f"{ADD} (landed on {url}, '{head[:40]}'): Save empty; fill every field + photo; double-click Save; GET the record",
                            "Empty refused; one project saved with the typed title and description; script text stored as text", emp and len(mine) == 1 and len(posts) == 1 and "QA_TEST_ description" in ds,
                            f"empty: {'refused ' + e0[:80] if emp else 'SAVED'}; fields {filled}; files {nf}; saved {len(mine)}; save calls {len(posts)}; screen said '{e1[:160]}'; module {mid}; photo stored {'imagePath' in ds}; dialogs {s.dialogs}", "High", T, route=ADD)
                    if mine:
                        ID = mine[0]["id"]; res = {}
                        for path in (f"/clubs/{CLUB}/{folder}/{ID}", f"/clubs/{CLUB}/{folder}/{ID}/edit"):
                            s.go(path); p.wait_for_timeout(2200); txt = " ".join(p.locator("main").inner_text().split()) + " ".join(x.input_value() for x in p.locator("main input[type=text], main input:not([type])").all()[:10])
                            s.mobile(); p.wait_for_timeout(600); ov = s.overflow(); s.mobile(False); res[path.split(str(CLUB))[-1].replace(str(ID), "[id]")] = {"shows it": T in txt, "overflow at 390": ov, "landed": p.url.split("/admin")[-1].replace(str(ID), "[id]")[:60]}
                        s.go(f"/clubs/{CLUB}/{folder}"); p.wait_for_timeout(2200); row = p.locator("main tr, main li, main article, main [class*=card]").filter(has_text=T).last; how = "not on the old list"
                        if row.count():
                            try:
                                row.get_by_role("button", name=re.compile("Delete|Remove", re.I)).first.click(timeout=6000); confirm(p); p.wait_for_timeout(2500); dlgok(p); how = "Delete on the old list"
                            except Exception as e:
                                how = "listed, but no Delete could be driven: " + str(e)[:50]
                        st, _ = api("GET", f"{PA}/{YEAR}/{ID}", "club_admin")
                        rec.add(s, f"old form {folder}: view and edit pages, phone width, delete from the old list", "functional", "Open the view and edit pages (also at 390 wide); old list > Delete", "Both show the project; no overflow; deleted",
                                all(r["shows it"] and r["overflow at 390"] <= 4 for r in res.values()) and st == 404, f"{res}; {how}; open after delete HTTP {st}", "Medium", route=f"/clubs/{CLUB}/{folder}")
                tryit(rec, s, f"old form {folder}", old, ADD)
                sweep(folder)
                s.bodies.pop(f"POST clubs/{CLUB}/projects", None)
        if blocked_send:
            print("ABORTED requests carrying a send flag:", blocked_send)
    finally:
        s.close()
