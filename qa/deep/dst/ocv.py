"""OCV / GOV on ROW Test Club (31753) as club admin: upload, list, every download link (v1 + v2 + report + live documents), delete, access."""
import re, shutil
from common import *
M, C = "ocv-gov", "31753"
R.remove("DEEP-DST-OCV-")
NAME = f"QA_TEST_ deep ocv {STAMP}"
PDF = TMP / (NAME + ".pdf"); shutil.copy(TMP / "QA_TEST_doc.pdf", PDF)
TXT = TMP / "QA_TEST_ deep ocv bad.exe"; TXT.write_bytes(b"MZ not really an exe")
n = [0]
def case(s, feature, route, cat, steps, expected, ok, actual, sev="High", data="", blocked=None, role="club_admin"):
    n[0] += 1
    rec(s, f"DEEP-DST-OCV-{n[0]:02d}", M, feature, route, role, cat, steps, expected, ok, actual, sev, data, blocked)
mine = lambda: sql(f"select * from ocv_documents where fk_club_id={C} order by 1 desc limit 5")
print("cols", sql("select group_concat(column_name) c from information_schema.columns where table_schema='row_production' and table_name='ocv_documents'"))
before = sql(f"select count(*) n from ocv_documents where fk_club_id={C}")
print("before", before)
V2 = f"/clubs/{C}/ocv-gov/v2/static_documents?yearId=47"
post = {}
with sync_playwright() as pw:
    s = Session(pw, "club_admin"); p = s.page
    p.on("request", lambda r: r.method == "POST" and "ocv-gov/documents" in r.url and post.update(url=r.url, body=(r.post_data or "")[:1500]))
    try:
        # 1 empty upload
        s.go(V2); s.mark()
        up = p.get_by_role("button", name="Upload", exact=True)
        dis = up.is_disabled()
        if not dis: up.click(); p.wait_for_timeout(1500)
        w = [a for a in s.api if a.startswith("POST")]
        case(s, "Upload with nothing chosen is refused", "/clubs/[id]/ocv-gov/v2/[categoryCode]", "validation", f"Open {V2}; press Upload with no type and no file", "No upload; a message or a disabled button", not w,
             f"Upload button disabled={dis}; POST calls: {w}; text: " + " | ".join(t for t in p.locator('[role=alert], [class*=error], [class*=danger]').all_inner_texts()[:3]))
        # 2 file without type
        p.locator('input[type=file]').set_input_files(str(PDF)); p.wait_for_timeout(800); s.mark()
        dis = up.is_disabled()
        if not dis: up.click(); p.wait_for_timeout(2000)
        w = [a for a in s.api if a.startswith("POST")]
        case(s, "Upload without a document type is refused", "/clubs/[id]/ocv-gov/v2/[categoryCode]", "validation", "Choose a PDF, leave Document Type on 'Select type', press Upload", "Not uploaded; asks for a type", not [a for a in w if a.endswith(" 200") or a.endswith(" 201")],
             f"button disabled={dis}; calls {w}; rows now {sql(f'select count(*) n from ocv_documents where fk_club_id={C}')}")
        # 3 wrong file type
        s.go(V2); p.locator("main select").last.select_option(label="Others")
        p.locator('input[type=file]').set_input_files(str(TXT)); p.wait_for_timeout(800); s.mark()
        if not up.is_disabled(): up.click(); p.wait_for_timeout(2500)
        w = [a for a in s.api if a.startswith("POST")]
        okc = sql(f"select count(*) n from ocv_documents where fk_club_id={C}") == before
        case(s, "A file type that is not allowed (.exe) is refused", "/clubs/[id]/ocv-gov/v2/[categoryCode]", "validation", "Type Others, choose 'QA_TEST_ deep ocv bad.exe', press Upload", "Refused with a clear message; nothing stored", okc,
             f"calls {w}; stored rows unchanged={okc}; text: " + " | ".join(t for t in p.locator('[role=alert], [class*=error], [class*=danger], [class*=toast]').all_inner_texts()[:3])[:200], data="bad.exe")
        # 4 valid upload + double click
        s.go(V2); p.locator("main select").last.select_option(label="Others")
        p.locator('input[type=file]').set_input_files(str(PDF)); p.wait_for_timeout(800); s.mark()
        try: up.dblclick(timeout=5000)
        except Exception as e: print("dbl", e)
        p.wait_for_timeout(6000); s.settle()
        rows = [r for r in mine() if NAME in str(r)]
        print("ROWS", rows[:2]); print("POST", post)
        w = [a for a in s.api if a.startswith("POST")]
        case(s, "Upload a PDF (double click on Upload)", "/clubs/[id]/ocv-gov/v2/[categoryCode]", "functional", f"Type Others, choose '{NAME}.pdf', double click Upload; then select from ocv_documents", "Exactly one row for club 31753 with this file name, type Others, year 47; shown in the list",
             len(rows) == 1 and NAME in s.text(), f"rows in SQL with this name: {len(rows)}; shown in list: {NAME in s.text()}; calls {w}; row: {str(rows[:1])[:300]}", data=NAME + ".pdf")
        for r in rows: R.created("ocv_documents", list(r.values())[0], NAME, "OCV v2 upload", "delete in OCV screen")
        ids = [list(r.values())[0] for r in rows]
        # 5 row actions on v2 category page
        for label, path in (("v2 category page", V2), ("old category page", f"/clubs/{C}/ocv-gov/static_documents?yearId=47"), ("v2 report", f"/clubs/{C}/ocv-gov/v2/report?yearId=47"), ("old report", f"/clubs/{C}/ocv-gov/report?yearId=47")):
            s.go(path); p.wait_for_timeout(1500)
            acts = row_actions(s, NAME)
            print("ACTIONS", label, acts)
            if not acts:
                case(s, f"Uploaded document is listed on the {label}", path, "functional", f"Open {path}", "The uploaded file is listed with view / download actions", False, "file name not found on the page: " + s.text()[:200].replace("\n", " / "))
                continue
            for i, a in enumerate(acts):
                lab = (a["t"] or a["aria"] or a["title"] or "icon").strip()
                if re.search("delete|remove|edit|replace|back", lab + str(a["href"]), re.I) and not re.search("download|view|open", lab, re.I):
                    continue
                s.go(path); p.wait_for_timeout(1200); row_actions(s, NAME); s.mark()
                r = try_download(s, p.locator("[data-qa-row] button, [data-qa-row] a[href]").nth(i), name_hint="ocv")
                bad = [h for h in r["hits"] if h.rsplit(" ", 1)[-1] in ("404", "500", "403", "401")] or [x for x in r["popups"] if "404" in x or "could not be found" in x]
                ok = (r["file"] and r.get("size", 0) > 100) or (not bad and (r["popups"] or any(h.endswith(" 200") and ("download" in h or "upload" in h.lower()) for h in r["hits"])))
                case(s, f"'{lab}' on the uploaded document ({label})", path, "functional", f"Open {path}; on the row of '{NAME}.pdf' press action #{i + 1} '{lab}' (href {a['href']})", "The PDF downloads or opens; no 404",
                     bool(ok), f"downloaded file={r['file']} size={r.get('size')} head={r.get('head')}; url after={p.url.replace(ADMIN, '')[:90]}; requests={r['hits']}; new tab={r['popups']}; err={r.get('error') or r.get('dlerror')}")
        # 6 report exports
        for label, path, btns in (("v2 report", f"/clubs/{C}/ocv-gov/v2/report?yearId=47", ["Download All as Excel", "Download in Word Document"]), ("old report", f"/clubs/{C}/ocv-gov/report?yearId=47", ["Download All as Excel"])):
            for b in btns:
                s.go(path); p.wait_for_timeout(1200); s.mark()
                r = try_download(s, p.get_by_role("button", name=b).or_(p.get_by_role("link", name=b)).first, name_hint="ocvrep")
                has = False
                if r.get("path"):
                    raw = open(r["path"], "rb").read(); has = NAME.encode() in raw or b"Others" in raw or r["head"].startswith("504b")
                case(s, f"'{b}' on the {label}", path, "functional", f"Open {path}; press '{b}'", "A file downloads and contains the document rows", bool(r["file"]) and r.get("size", 0) > 200 and has,
                     f"file={r['file']} size={r.get('size')} head={r.get('head')} mentions upload={has}; requests={r['hits']}; err={r.get('error') or r.get('dlerror')}")
        # 7 report filters (v2)
        s.go(f"/clubs/{C}/ocv-gov/v2/report?yearId=47"); p.wait_for_timeout(1000)
        sels = p.locator("main select")
        sels.nth(2).select_option(label="Uploaded"); p.wait_for_timeout(1200); t1 = s.text()
        okf = NAME in t1 and "Club Constitution" not in t1.split("Compliance progress")[-1]
        case(s, "Report filter Status = Uploaded", "/clubs/[id]/ocv-gov/v2/report", "functional", "v2 report; Status = Uploaded", "Only uploaded document types remain (the QA file is shown, pending types are hidden)", okf, f"QA file shown={NAME in t1}; pending 'Club Constitution' still listed={'Club Constitution' in t1.split('Compliance progress')[-1]}; cards: " + t1.split("Compliance")[1][:120].replace("\n", " "), "Medium")
        # 8 live documents: every Download, both versions
        for label, path in (("v2", f"/clubs/{C}/ocv-gov/v2/live-documents?yearId=47"), ("old", f"/clubs/{C}/ocv-gov/live-documents?yearId=47")):
            s.go(path); p.wait_for_timeout(1500)
            names = p.evaluate("""() => [...document.querySelectorAll('main button, main a')].filter(b => (b.innerText||'').trim()==='Download').map(b => { let e=b.parentElement; while(e && e.innerText.trim()==='Download') e=e.parentElement; return e.innerText.replace('Download','').trim().split('\\n')[0].slice(0,40) })""")
            fails, oks = [], []
            for i, nm in enumerate(names):
                r = try_download(s, p.locator("main button, main a").filter(has_text=re.compile(r"^\s*Download\s*$")).nth(i), wait=15000, name_hint=f"live_{label}")
                (oks if r["file"] and r.get("size", 0) > 0 else fails).append(f"{nm}: file={r['file']} size={r.get('size')} {[h for h in r['hits'] if not h.endswith(' 200')]} {r.get('error', '')}"[:170])
                if p.url.replace(ADMIN, "").split("?")[0] != path.split("?")[0]:
                    s.go(path); p.wait_for_timeout(1000)
            s.mark()
            case(s, f"Live Documents ({label} screen): every Download button", path, "functional", f"Open {path}; press each of the {len(names)} Download buttons", "Each gives a file", not fails and len(oks) > 0,
                 f"{len(oks)} of {len(names)} downloaded. FAILED: {fails}" if fails else f"all {len(oks)} downloaded, e.g. {oks[:3]}")
        # 9 phone width
        p.set_viewport_size({"width": 390, "height": 844}); s.go(V2); p.wait_for_timeout(1000)
        ov = p.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
        case(s, "Phone width 390: OCV category page", "/clubs/[id]/ocv-gov/v2/[categoryCode]", "responsive", "Open the Static Documents page at 390 wide", "No sideways scroll; Upload reachable", ov <= 4 and up.is_visible(), f"page is {ov}px wider than the screen; Upload visible={up.is_visible()}", "Low")
        p.set_viewport_size({"width": 1440, "height": 900})
        # 10 access as another club's admin
        tok = A.token("QA_CA2"); cat = re.search(r"ocv-gov/documents/(\d+)", " ".join(s.api) + " " + str(post))
        g1 = A.call("GET", f"/api/clubs/{C}/ocv-gov/categories", tok=tok)[:2]
        g2 = A.call("GET", f"/api/clubs/{C}/ocv-gov/documents/{ids[0]}/download", tok=tok, raw=True)[:1] if ids else ("no doc",)
        g3 = A.call("DELETE", f"/api/clubs/{C}/ocv-gov/documents/{ids[0]}", tok=tok)[:2] if ids else ("no doc",)
        g4 = A.call("GET", f"/api/clubs/{C}/ocv-gov/report?yearId=47", tok=tok)[:1]
        still = len([r for r in mine() if NAME in str(r)])
        case(None, "Another club's admin cannot read, download or delete this club's OCV documents", "/api/clubs/31753/ocv-gov/*", "authz", "As QA_CA2 (club 31766, district 484): GET categories, GET report, GET download of the QA document, DELETE it", "All refused (403/404); the document is still there",
             g1[0] in (401, 403, 404) and g2[0] in (401, 403, 404) and g3[0] in (401, 403, 404) and g4[0] in (401, 403, 404) and still == len(ids), f"categories {g1[0]}; report {g4[0]}; download {g2[0]}; delete {g3[0]}; row still in SQL={still}", "Critical", role="QA_CA2")
        # 11 delete own
        s.go(V2); p.wait_for_timeout(1200); acts = row_actions(s, NAME) or []
        di = [i for i, a in enumerate(acts) if re.search("delete|remove", (a["t"] or "") + (a["aria"] or "") + (a["title"] or ""), re.I)]
        print("delete idx", di, acts)
        guard = 0
        while di and guard < 3:
            s.mark(); p.locator("[data-qa-row] button, [data-qa-row] a[href]").nth(di[0]).click(); p.wait_for_timeout(1200)
            c = p.get_by_role("button", name=re.compile("^(Delete|Confirm|Yes)", re.I)).last
            if c.count() and c.is_visible(): c.click()
            p.wait_for_timeout(2500); s.settle(); guard += 1
            acts = row_actions(s, NAME) or []
            di = [i for i, a in enumerate(acts) if re.search("delete|remove", (a["t"] or "") + (a["aria"] or "") + (a["title"] or ""), re.I)]
        left = [r for r in mine() if NAME in str(r)]
        case(s, "Delete the uploaded document", "/clubs/[id]/ocv-gov/v2/[categoryCode]", "functional", "On the row press Delete and confirm; select again", "Gone from the list and from ocv_documents (or flagged deleted)", NAME not in s.text() and (not left or "1" in [str(left[0].get(k)) for k in left[0] if "delet" in k.lower()]),
             f"in list={NAME in s.text()}; SQL rows left={str(left)[:250]}")
    finally:
        left = [r for r in mine() if "QA_TEST_ deep ocv" in str(r)]
        for r in left:
            if not any(str(r.get(k)) == "1" for k in r if "delet" in k.lower()):
                print("CLEANUP api delete", list(r.values())[0], A.call("DELETE", f"/api/clubs/{C}/ocv-gov/documents/{list(r.values())[0]}", role="club_admin")[:2])
        s.close()
print("after", sql(f"select count(*) n from ocv_documents where fk_club_id={C}"), "before", before)
