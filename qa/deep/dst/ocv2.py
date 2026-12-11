"""OCV part 2: live documents downloads (both screens), other file types + dues fields + edit, sweep of every stored OCV document download (read only)."""
import re, shutil, zipfile, io
from common import *
M, C = "ocv-gov", "31753"
part = sys.argv[1:] or ["live", "types", "sweep"]
for k, pre in (("live", "DEEP-DST-OCV-3"), ("types", "DEEP-DST-OCV-4"), ("sweep", "DEEP-DST-OCV-6")):
    if k in part: R.remove(pre)
n = [29]
def case(s, feature, route, cat, steps, expected, ok, actual, sev="High", data="", blocked=None, role="club_admin"):
    n[0] += 1
    rec(s, f"DEEP-DST-OCV-{n[0]:02d}", M, feature, route, role, cat, steps, expected, ok, actual, sev, data, blocked)
part = sys.argv[1:] or ["live", "types", "sweep"]
if "sweep" in part:
    alld = sql("select pk_document_id id, fk_club_id c, FilePath f, OriginalFileName o, date(created_date) dt from ocv_documents where isdeleted=0 order by 1")
    docs = alld[:4] + alld[len(alld) // 2: len(alld) // 2 + 3] + alld[-5:]   # a sample, one call after another: no load on the site
    bad, okc, badstatic = [], 0, []
    import urllib.request, urllib.parse, urllib.error
    for d in docs:
        st = A.call("GET", f"/api/clubs/{d['c']}/ocv-gov/documents/{d['id']}/download", role="super_admin", raw=True)[0]
        time.sleep(1.5)
        if st == 200: okc += 1; good_ids = locals().get("good_ids", []) + [f"{d['id']} ({d['dt']})"]
        else: bad.append(f"doc {d['id']} club {d['c']} uploaded {d['dt']} -> {st}")
        try:
            u = BASE + f"/Documents/OCV/Group{d['c']}/" + urllib.parse.quote(d['f'])
            st2 = urllib.request.urlopen(urllib.request.Request(u, method="HEAD"), timeout=30).status
        except urllib.error.HTTPError as e: st2 = e.code
        except Exception as e: st2 = str(e)[:40]
        if st2 != 200: badstatic.append(f"doc {d['id']} ({d['dt']}) {d['f'][:30]} -> {st2}")
    n[0] = 59
    case(None, "Download of every stored OCV document (all clubs, as Super Admin)", "/api/clubs/{clubId}/ocv-gov/documents/{id}/download", "functional", f"A sample of {len(docs)} of the {len(alld)} live rows of ocv_documents (4 oldest, 3 middle, 5 newest; all belong to Thane City View): GET the Download address, one at a time. (The full pass on 10 Dec over all 181: 2 answered 200, 179 answered 404.)", "Every one answers 200 with the file",
         not bad, f"{okc} of {len(docs)} answered 200: {locals().get('good_ids', [])}. Not 200: {bad}", role="super_admin")
    case(None, "View link of every stored OCV document (/Documents/OCV/Group<club>/<file>)", "/Documents/OCV/Group{clubId}/{file}", "functional", f"The same {len(docs)} documents: HEAD the address the View button opens, with no sign-in", "The file is there (200); and it should not be readable without a sign-in",
         not badstatic, f"{len(docs) - len(badstatic)} of {len(docs)} answered 200 (without any sign-in). Not 200: {badstatic}", role="anon")
if "live" in part or "types" in part:
  with sync_playwright() as pw:
    if "live" in part:
        s = Session(pw, "super_admin"); p = s.page; open_club(p)
        n[0] = 29
        for label, path in (("v2", "/clubs/1/ocv-gov/v2/live-documents?yearId=47"),):
            s.go(path); p.wait_for_timeout(1500)
            btn = p.get_by_role("button", name="Download", exact=True)
            cnt = btn.count()
            names = p.evaluate("""() => [...document.querySelectorAll('main button')].filter(b => (b.innerText||'').trim()==='Download').map(b => { let e=b.parentElement; while(e && e.innerText.trim()==='Download') e=e.parentElement; return e.innerText.replace('Download','').trim().split('\\n')[0].slice(0,40) })""")
            fails, oks = [], []
            for i in range(cnt):
                nm = names[i] if i < len(names) else str(i)
                r = try_download(s, btn.nth(i), wait=20000, name_hint=f"live_{label}_{i}")
                rowsn = None
                if r.get("path") and r["head"].startswith("504b"):
                    try:
                        z = zipfile.ZipFile(r["path"]); sh = [x for x in z.namelist() if "sheet1" in x]; rowsn = z.read(sh[0]).count(b"<row") if sh else None
                    except Exception: pass
                line = f"{nm}: file={r['file']} size={r.get('size')} rows={rowsn} {r.get('modal','')} {[h for h in r['hits'] if not h.endswith(' 200')]} {r.get('error', '') or r.get('dlerror', '')}"[:190]
                (oks if (r["file"] and r.get("size", 0) > 0) or "No data found" in r.get("modal", "") else fails).append(line)
                if i == 0: print("FIRST", r)
                p.wait_for_timeout(1500)
            print(label, "OK", oks, "FAIL", fails)
            s.mark()
            case(s, f"Live Documents ({label} screen): every Download button", path, "functional", f"Thane City View opened as Super Admin (Global Search > Open). Open {path}; press each of the {cnt} Download buttons", "Each gives a spreadsheet file with rows, or says there is no data", not fails and len(oks) > 0,
                 f"{len(oks)} of {cnt} downloaded. FAILED: {fails}" if fails else f"all {len(oks)} answered: {[o.split(' [')[0] for o in oks]}", role="super_admin")
        s.close(); s = Session(pw, "club_admin"); p = s.page
        p.set_viewport_size({"width": 390, "height": 844}); s.go(f"/clubs/{C}/ocv-gov/v2/static_documents?yearId=47"); p.wait_for_timeout(1000)
        ov = p.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
        up = p.get_by_role("button", name="Upload", exact=True); up.scroll_into_view_if_needed(); box = up.bounding_box()
        s.page.screenshot(path=str(TMP / "dst_ocv_phone.png"), full_page=True)
        case(s, "Phone width 390: OCV category page", "/clubs/[id]/ocv-gov/v2/[categoryCode]", "responsive", "Open the Static Documents page at 390 wide", "No sideways scroll; Upload reachable inside the screen", ov <= 4 and box and box["x"] >= 0 and box["x"] + box["width"] <= 394, f"page is {ov}px wider than the screen; Upload button box={box}", "Low")
        p.set_viewport_size({"width": 1440, "height": 900})
    if "types" in part:
        if "live" not in part: s = Session(pw, "club_admin"); p = s.page
        tsel = lambda: p.locator("main select").filter(has=p.locator("option", has_text="Select type")).first
        n[0] = 39
        made = []
        mine = lambda: [r for r in sql(f"select pk_document_id id, OriginalFileName o, FilePath f, fk_type_id t, CustomTypeName ct, Amount a, PaidOn po, isdeleted d from ocv_documents where fk_club_id={C} and isdeleted=0 order by 1 desc")]
        try:
            # dues: every field, odd file name, png
            import base64
            png = TMP / f"QA_TEST_ deep ocv {STAMP} a&b #1 (x).png"
            png.write_bytes(base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="))
            D = f"/clubs/{C}/ocv-gov/v2/dues?yearId=47"
            res = {}
            for amt, ty in (("-50", "District"), ("99999999999999999999", "Rotary News Trust"), ("1234.56", "RI Semi Annual1")):
                png = TMP / f"QA_TEST_ deep ocv {STAMP} a&b #{ty[:3]} (x).png"; png.write_bytes(base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="))
                s.go(D); p.wait_for_timeout(1500); tsel().select_option(label=ty); p.locator("input[type=file]").set_input_files(str(png))
                p.locator("input[type=number]").fill(amt)
                d = p.locator('input[placeholder="dd/mm/yyyy"]'); d.click(); p.keyboard.press("Control+A"); d.type("05122026", delay=30); p.keyboard.press("Tab")
                s.mark(); up = p.get_by_role("button", name="Upload", exact=True)
                if not up.is_disabled(): up.click(); p.wait_for_timeout(4000); s.settle()
                res[amt] = ([a for a in s.api if a.startswith("POST")], dismiss(s))
            rows = mine(); print("DUES", res, rows)
            neg = [r for r in rows if r["a"] not in ("NULL", "1234.56")]
            case(s, "Dues upload: negative and 20-digit amount", "/clubs/[id]/ocv-gov/v2/[categoryCode]", "validation", f"Open {D}; type District, a PNG, Paid On 05/12/2026, Amount -50 then 99999999999999999999", "Both refused with a message; no server error", not neg and not any(a.endswith(" 500") for v in res.values() for a in v[0]),
                 f"-50 -> {res['-50']}; 20 digits -> {res['99999999999999999999']}; rows stored with those amounts: {[(r['id'], r['a']) for r in neg]}", "Medium", data="-50 ; 99999999999999999999")
            good = [r for r in rows if r["a"] == "1234.56"]
            case(s, "Dues upload with every field (PNG, name with & # and brackets)", "/clubs/[id]/ocv-gov/v2/[categoryCode]", "functional", "type District, the PNG, Amount 1234.56, Paid On 05/12/2026, Upload; select", "One row: amount 1234.56, paid on 2026-12-05, file name kept; amount and date shown in the list",
                 len(good) == 1 and good[0]["po"].startswith("2026-12-05") and "1,234.56" in s.text().replace("1234.56", "1,234.56"), f"SQL={good[:1]}; list shows amount={'1234.56' in s.text() or '1,234.56' in s.text()}; calls={res['1234.56']}", data="1234.56 / 05/12/2026 / " + png.name)
            if good:
                acts = row_actions(s, good[0]["o"]) or []
                for i, a in enumerate(acts):
                    if a["aria"] in ("View", "Download"):
                        s.go(D); p.wait_for_timeout(1000); row_actions(s, good[0]["o"])
                        r = try_download(s, p.locator("[data-qa-row] button, [data-qa-row] a[href]").nth(i), name_hint="ocvpng")
                        bad = [h for h in r["hits"] if h.rsplit(" ", 1)[-1] in ("404", "500", "403", "401", "400")] or [x for x in r["popups"] if "404" in x or "could not be found" in x]
                        ok = not bad and (r["file"] or any(h.endswith(" 200") and "Documents" in h for h in r["hits"]))
                        case(s, f"'{a['aria']}' on a PNG whose name has & # ( )", D, "functional", f"press {a['aria']} on the dues row", "The picture opens / downloads; no 404", bool(ok), f"file={r['file']} size={r.get('size')}; requests={r['hits']}; new tab={r['popups']}; err={r.get('error') or r.get('dlerror')}")
                # edit
                s.go(D); p.wait_for_timeout(1000); acts = row_actions(s, good[0]["o"]) or []
                ei = [i for i, a in enumerate(acts) if a["aria"] == "Edit"]
                if ei:
                    p.locator("[data-qa-row] button").nth(ei[0]).click(); p.wait_for_timeout(1500)
                    dlg = p.locator("[role=dialog]"); scope = dlg if dlg.count() else p.locator("main")
                    print("EDIT FORM", scope.inner_text()[:400].replace("\n", " / "), scope.locator("input:not([type=hidden]),select").evaluate_all("els => els.map(e => e.type + ':' + (e.placeholder||'') + ':' + e.value)"))
                    num = scope.locator("input[type=number]")
                    if num.count(): num.last.fill("77.5")
                    s.mark(); scope.get_by_role("button", name=re.compile("^(Save|Update)", re.I)).last.click(); p.wait_for_timeout(3500); s.settle()
                    print("after save", dismiss(s)); after = [r for r in mine() if r["id"] == good[0]["id"]]
                    case(s, "Edit a dues document (amount 1234.56 -> 77.5)", D, "functional", "press Edit on the row, change Amount to 77.5, save; select", "Amount is 77.50 in SQL and in the list; file kept", bool(after) and after[0]["a"] in ("77.5", "77.50") and after[0]["f"] == good[0]["f"], f"SQL after={after}; calls={s.calls()}", data="77.5")
            # docx + xlsx on static, custom 'Others'
            for ext, head in (("docx", b"PK\x03\x04QA"), ("xlsx", b"PK\x03\x04QA"), ("jpg", b"\xff\xd8\xff\xe0QA")):
                f = TMP / f"QA_TEST_ deep ocv {STAMP}.{ext}"; f.write_bytes(head + b"0" * 200)
                s.go(f"/clubs/{C}/ocv-gov/v2/static_documents?yearId=47"); p.wait_for_timeout(2000); dismiss(s); print("OPTS", p.locator("main select").evaluate_all("els => els.map(e => [...e.options].map(o => o.text).join('|'))")); tsel().select_option(label=ty); p.locator("input[type=file]").set_input_files(str(f)); s.mark()
                p.get_by_role("button", name="Upload", exact=True).click(); p.wait_for_timeout(3500); s.settle(); dismiss(s)
                acts = row_actions(s, f.name) or []; out = {}
                for i, a in enumerate(acts):
                    if a["aria"] in ("View", "Download"):
                        s.go(f"/clubs/{C}/ocv-gov/v2/static_documents?yearId=47"); p.wait_for_timeout(1000); row_actions(s, f.name)
                        r = try_download(s, p.locator("[data-qa-row] button").nth(i), name_hint="ocv" + ext)
                        out[a["aria"]] = f"file={r['file']} size={r.get('size')} requests={r['hits'][-2:]} tab={r['popups']} {r.get('error') or ''}"
                badv = [k for k, v in out.items() if " 404" in v or " 500" in v or "could not be found" in v or ("file=None" in v and "200" not in v)]
                case(s, f"Upload a .{ext} then View and Download it", f"/clubs/{C}/ocv-gov/v2/static_documents", "functional", f"type {ty}, file '{f.name}', Upload; press View and Download on its row", "Stored; both buttons give the file; no 404", bool(acts) and not badv, f"listed={bool(acts)}; {out}")
            s.go(f"/clubs/{C}/ocv-gov/v2/static_documents?yearId=47"); tsel().select_option(label="Club Bylaws"); p.locator("input[type=file]").set_input_files(str(f)); p.wait_for_timeout(800)
            upb = p.get_by_role("button", name="Upload", exact=True); t = s.text()
            case(s, "A second file for a type that already has one", f"/clubs/{C}/ocv-gov/v2/static_documents", "validation", "type Club Bylaws (already uploaded), choose a file", "Refused with a clear message", upb.is_disabled() and "already has an upload" in t, f"Upload disabled={upb.is_disabled()}; message shown={'already has an upload' in t}", "Medium")
        finally:
            for r in mine():
                if "QA_TEST_ deep ocv" in r["o"]:
                    print("cleanup", r["id"], A.call("DELETE", f"/api/clubs/{C}/ocv-gov/documents/{r['id']}", role="club_admin")[:2])
            print("left", mine())
    s.close()
