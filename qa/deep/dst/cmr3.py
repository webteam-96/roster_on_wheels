from common import *
import json, re, sys
import apiclient as A
what = sys.argv[1:] or ["cmr", "ocv", "drp"]
C = 31753
def fill_all(box, tag):
    done = []
    for i in box.locator("input:not([type=hidden]):not([type=file]):not([type=checkbox]):not([type=radio]), textarea").all():
        try:
            if not i.is_visible() or not i.is_editable(): continue
            ty = i.get_attribute("type") or "text"; nm = (i.get_attribute("placeholder") or i.get_attribute("name") or i.get_attribute("aria-label") or "")[:25]
            v = "15/08/2026" if "dd/mm" in nm else "5" if ty == "number" else "2026-08-15" if ty == "date" else "10:30" if ty == "time" else f"QA_TEST_ deep {tag} {STAMP}"
            i.fill(v); done.append((ty, nm, v[:14]))
        except Exception as e: done.append(("ERR", str(e)[:60]))
    for sl in ([x for n, x in enumerate(box.locator("select").all()) if n != 1] if tag == "project" else box.locator("select").all()):
        try:
            if sl.is_visible() and sl.is_enabled():
                ot = sl.evaluate("e => [...e.options].map(o => [o.value, o.text])"); opts = [o[0] for o in ot if "grant" not in o[1].lower()]; pick = next((o[0] for o in ot if o[1] == "Self Funded"), None) or next((o for o in opts[1:] if o and not o.startswith("__")), None)
                if tag == "project": print("SELECT OPTS", ot[:12])
                if pick: sl.select_option(value=pick); done.append(("select", pick))
        except Exception as e: done.append(("SELERR", str(e)[:60]))
    return done
with sync_playwright() as pw:
    if "cmr" in what:
        P = f"/clubs/{C}/club-monthly-report/v3/47/8"; s = Session(pw, "club_admin"); p = s.page; main = p.locator("main"); bodies = []
        p.on("request", lambda r: bodies.append((r.method, r.url.split("/api/")[-1], (r.post_data or "")[:600])) if r.method != "GET" and "/api/" in r.url else None)
        case = lambda n, f, cat, st, ex, ok, act, sev="High", role="club_admin", shot=False: rec(s, f"DEEP-DST-CMR-{n:02d}", "club-monthly-report", f, "/clubs/[id]/club-monthly-report/v3/[yearId]/[month]", role, cat, "Club admin (ROW Test Club) > Club Monthly Report > August 2026: " + st, ex, ok, act, sev, shot=shot)
        api = lambda kind: A.call("GET", f"/api/clubs/{C}/monthly-reports/{kind}/47/8", role="club_admin")[1]
        cnt = lambda b: -1 if b is None else len(b) if isinstance(b, list) else sum(len(v) for v in b.values() if isinstance(v, list))
        for n0, kind, stage, addbtn in ((20, "meetings", "Meetings", "Add Meeting"), (30, "projects", "Projects", "Add Project")):
            if kind == "meetings" and "projonly" in sys.argv: continue
            try:
                b0 = api(kind); s.go(P); p.wait_for_timeout(3500)
                if kind == "projects": main.get_by_role("button", name=re.compile("^" + stage)).first.click(); p.wait_for_timeout(2000)
                print(kind, "STAGE BTNS", [x.inner_text()[:30].replace(chr(10), " ") for x in main.locator("button, a").all() if x.is_visible()][:30], "| text", main.inner_text()[-400:].replace(chr(10), " / "))
                ab = main.locator("button, a").filter(has_text=addbtn)
                if kind == "projects":
                    sl = main.locator("select"); print("PROJ SELECT", sl.count(), sl.first.evaluate("e => [...e.options].map(o => o.value + '=' + o.text).join('|')") if sl.count() else [x.inner_text()[:30] for x in main.locator("[role=combobox], button[aria-haspopup]").all()])
                    if sl.count(): sl.first.select_option(index=1)
                    else: main.get_by_text("Select service type").first.click(); p.wait_for_timeout(600); p.locator("[role=option]").first.click()
                    p.wait_for_timeout(800); print(kind, "add buttons", ab.all_inner_texts(), "| before", cnt(b0), str(b0)[:200])
                ab.first.click(); p.wait_for_timeout(2500); d = p.locator("[role=dialog]"); box = d.last if d.count() else main
                print(kind, "FORM url", p.url.split("/admin")[-1], "| dialog", d.count(), "|", box.inner_text()[:700].replace("\n", " / ")); print(kind, "FORM BTN", [x.inner_text()[:25] for x in box.locator("button").all() if x.is_visible()][:30])
                sb = box.locator("button").filter(has_text=re.compile("^(Save|Add|Create|Submit)")).last
                s.mark(); bodies.clear()
                if sb.count() and not sb.is_disabled(): sb.click(); p.wait_for_timeout(2000)
                e1 = [a for a in s.api if not a.startswith("GET")]; msg1 = dismiss(s); b1 = api(kind)
                case(n0 + 1, f"Add {stage[:-1].lower()} with nothing typed is refused", "validation", f"{stage} > {addbtn}, press save with an empty form", "Not saved; required fields marked", cnt(b1) == cnt(b0), f"save button found={sb.count() > 0}; calls={e1}; message={msg1!r}; count before={cnt(b0)} after={cnt(b1)}", "Medium")
                box = d.last if d.count() else main; done = fill_all(box, kind[:-1]); p.keyboard.press("Escape"); print(kind, "FILLED", done)
                for lab in (("Regular",) if kind == "meetings" else ("One Time Project",)):
                    try: main.get_by_text(lab, exact=True).first.click(timeout=4000); done.append(("choice", lab))
                    except Exception as e: print("CHOICE ERR", str(e)[:120])
                import zlib, struct
                png = TMP / "QA_TEST_deep_photo.png"; raw = b"".join(b"\x00" + b"\x40\x80\xc0" * 200 for _ in range(200)); ch = lambda ty, da: struct.pack(">I", len(da)) + ty + da + struct.pack(">I", zlib.crc32(ty + da) & 0xffffffff)
                png.write_bytes(b"\x89PNG\r\n\x1a\n" + ch(b"IHDR", struct.pack(">IIBBBBB", 200, 200, 8, 2, 0, 0, 0)) + ch(b"IDAT", zlib.compress(raw)) + ch(b"IEND", b""))
                fi = main.locator("input[type=file]"); print(kind, "FILE INPUTS", [(x.get_attribute("accept"), x.get_attribute("multiple")) for x in fi.all()])
                try:
                    fi.last.set_input_files(str(png)); p.wait_for_timeout(2000)
                    if p.locator("[role=dialog]").count(): print("PHOTO DLG", p.locator("[role=dialog]").last.inner_text()[:150].replace(chr(10), " / ")); p.locator("[role=dialog] button").filter(has_text=re.compile("^(Save|Crop|Apply|Done|OK)")).last.click(); p.wait_for_timeout(2000)
                    done.append(("photo", png.name))
                except Exception as e: print("PHOTO ERR", str(e)[:200])
                if kind == "projects":
                    for x in main.get_by_text("No", exact=True).all():
                        try: x.click(timeout=2000); done.append(("choice", "No"))
                        except Exception: pass
                print(kind, "DATE VALUE", [i.input_value() for i in main.locator("input[placeholder*='dd/mm']").all()])
                sb = box.locator("button").filter(has_text=re.compile("^(Save|Add|Create|Submit)")).last; s.mark(); bodies.clear(); sb.dblclick(timeout=8000); p.wait_for_timeout(4000); msg2 = dismiss(s)
                e2 = [a for a in s.api if not a.startswith("GET")]; b2 = api(kind); print(kind, "SAVE", e2, msg2, "count", cnt(b2), str(bodies[-1:])[:500], "| api", str(b2)[:400])
                case(n0 + 2, f"Add a {stage[:-1].lower()} inside the report (every field, double click save)", "functional", f"{addbtn}, fill every field ({len(done)} controls), double click save; GET /api/clubs/{C}/monthly-reports/{kind}/47/8", "Exactly one new entry, listed in the report", cnt(b2) == cnt(b0) + 1,
                     f"calls={e2}; message={msg2!r}; count before={cnt(b0)} after={cnt(b2)}; fields filled={done[:8]}", shot=True)
                s.go(P + "/preview"); p.wait_for_timeout(4000); pv = s.text()
                case(n0 + 3, f"The {stage[:-1].lower()} shows in the report preview", "functional", "open Preview of the August 2026 report", f"The QA_TEST_ {stage[:-1].lower()} is in the preview", f"QA_TEST_ deep {kind[:-1]}" in pv, f"found in preview={f'QA_TEST_ deep {kind[:-1]}' in pv}; preview length={len(pv)}", "Medium")
                # remove
                s.go(P); p.wait_for_timeout(3500)
                if kind == "projects": main.get_by_role("button", name=re.compile("^" + stage)).first.click(); p.wait_for_timeout(2000)
                row = main.locator("tr, li, article, div.rounded-lg").filter(has_text=f"QA_TEST_ deep {kind[:-1]}").last
                print(kind, "ROW BTNS", row.count(), [x.get_attribute("aria-label") or x.get_attribute("title") or x.inner_text()[:20] for x in row.locator("button, a").all()][:10], "| MAIN", main.inner_text()[-500:].replace(chr(10), " / "), "| ALL", [x.get_attribute("aria-label") or x.get_attribute("title") or x.inner_text()[:20] for x in main.locator("button, a").all() if x.is_visible()][5:25])
                db = row.locator("button").filter(has_text=re.compile("Delete|Remove", re.I)); db = db if db.count() else row.locator("button[aria-label*=Delete i], button[aria-label*=Remove i], button[title*=Delete i]")
                s.mark(); db.last.click(); p.wait_for_timeout(1500); cb = p.locator("[role=dialog] button, [role=alertdialog] button").filter(has_text=re.compile("^(Delete|Remove|Yes|Confirm|OK)", re.I)); cb.count() and cb.last.click(); p.wait_for_timeout(3000); dismiss(s)
                b3 = api(kind); case(n0 + 4, f"Remove the {stage[:-1].lower()} from the report", "functional", "press Delete on the QA_TEST_ entry and confirm; read the list again", "Entry gone; count back to the start", cnt(b3) == cnt(b0), f"calls={[a for a in s.api if not a.startswith('GET')]}; count now={cnt(b3)} (start {cnt(b0)})")
            except Exception as e:
                print(kind, "ERR", str(e)[:400]); p.screenshot(path=str(TMP / f"dst_cmr_{kind}.png")); print(kind, "count now", cnt(api(kind)), "start", cnt(b0))
        s.close()
    if "ocv" in what:
        s = Session(pw, "club_admin"); p = s.page; main = p.locator("main"); D = f"/clubs/{C}/ocv-gov/v2/static_documents?yearId=47"
        docs = lambda: sql(f"select * from ocv_documents where fk_club_id={C} order by 1 desc limit 6")
        files = {}
        import zipfile, struct, zlib
        dx = TMP / "QA_TEST_deep.docx"; 
        with zipfile.ZipFile(dx, "w") as z: z.writestr("[Content_Types].xml", '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'); z.writestr("word/document.xml", '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>QA_TEST_ deep docx</w:t></w:r></w:p></w:body></w:document>')
        xx = TMP / "QA_TEST_deep.xlsx"
        with zipfile.ZipFile(xx, "w") as z: z.writestr("[Content_Types].xml", '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/></Types>'); z.writestr("xl/workbook.xml", "<workbook/>")
        jp = TMP / "QA_TEST_deep.jpg"; jp.write_bytes(bytes.fromhex("ffd8ffe000104a46494600010100000100010000ffdb004300080606070605080707070909080a0c140d0c0b0b0c1912130f141d1a1f1e1d1a1c1c20242e2720222c231c1c2837292c30313434341f27393d38323c2e333432ffc0000b080001000101011100ffc4001f0000010501010101010100000000000000000102030405060708090a0bffda0008010100003f00fbfcffd9"))
        out = {}
        for val, f in (("1", dx), ("2", xx), ("3", jp)):
            try:
                s.go(D); p.wait_for_timeout(2000); dismiss(s); sel = main.locator("select").first; sel.select_option(value=val); main.locator("input[type=file]").set_input_files(str(f)); p.wait_for_timeout(800)
                tx = main.locator("input[type=text]:visible"); 
                if tx.count(): tx.first.fill(f"QA_TEST_ deep {f.suffix[1:]} {STAMP}")
                d0 = docs(); s.mark(); main.get_by_role("button", name=re.compile("^(Upload|Save|Add)")).last.click(); p.wait_for_timeout(4000); m = dismiss(s); d1 = [r for r in docs() if r not in d0]
                r = {"calls": [a for a in s.api if not a.startswith("GET")], "msg": m, "rows": len(d1)}
                if d1:
                    k = list(d1[0])[0]; R.created("ocv_documents", d1[0][k], f.name, "UI upload", "delete on the same screen")
                    st, body, hd = A.call("GET", f"/api/clubs/{C}/ocv-gov/documents/{d1[0][k]}/download", role="club_admin", raw=True); r["download"] = (st, len(body) if body else 0, f.stat().st_size, (hd or {}).get("content-type"))
                out[f.suffix] = r
            except Exception as e: out[f.suffix] = {"err": str(e)[:200]}
        print("OCV", json.dumps(out)[:900])
        okk = all(v.get("rows") == 1 and v.get("download", (0,))[0] == 200 and v["download"][1] == v["download"][2] for v in out.values())
        rec(s, "DEEP-DST-OCV-70", "ocv", "Upload and download .docx, .xlsx and .jpg documents", "/clubs/[id]/ocv-gov/v2/[categoryCode]", "club_admin", "functional", "Club admin (ROW Test Club) > OCV > Static documents: upload one .docx (Club Constitution), one .xlsx (Club Bylaws), one .jpg (Others); download each", "Each stored once and downloaded with the same size", okk, f"per file={json.dumps(out)[:600]}", "High", shot=True)
        # delete them
        try:
            for _ in range(4):
                s.go(D); p.wait_for_timeout(2000); dismiss(s); db = main.get_by_role("button", name=re.compile("Delete", re.I))
                if not db.count(): break
                db.first.click(); p.wait_for_timeout(1200); cb = p.locator("[role=dialog] button, [role=alertdialog] button").filter(has_text=re.compile("^(Delete|Remove|Yes|Confirm|OK)", re.I)); cb.count() and cb.last.click(); p.wait_for_timeout(2500); dismiss(s)
        except Exception as e: print("OCV DEL ERR", str(e)[:200])
        left = sql(f"select count(*) n from ocv_documents where fk_club_id={C} and isdeleted=0") if "isdeleted" in (docs() or [{}])[0] else docs()
        print("OCV LEFT", left, list((docs() or [{}])[0])[:14])
        s.close()
    if "drp" in what:
        s = Session(pw, "district_admin"); p = s.page; main = p.locator("main"); s.go("/districts/1/district-report"); p.wait_for_timeout(4000)
        btns = [(b.get_attribute("aria-label") or b.inner_text() or "").strip()[:40] for b in main.locator("button, a").all() if b.is_visible()]; print("DRP BTNS", btns[:60]); print("DRP TEXT", main.inner_text()[:500].replace("\n", " / "))
        res = {}
        for nm in [b for b in dict.fromkeys(btns) if re.search("excel|word|pdf|export|download|csv", b, re.I)][:6]:
            try:
                s.go("/districts/1/district-report"); p.wait_for_timeout(3500); r = try_download(s, main.locator("button, a").filter(has_text=nm).first if main.locator("button, a").filter(has_text=nm).count() else main.get_by_role("button", name=nm).first, name_hint="drp"); res[nm] = {k: r.get(k) for k in ("file", "size", "head") if r.get(k)} or {"hits": r.get("hits", [])[-3:], "modal": str(r.get("modal"))[:80]}
            except Exception as e: res[nm] = {"err": str(e)[:120]}
        print("DRP", json.dumps(res, default=str)[:1200])
        good = [k for k, v in res.items() if v.get("size", 0) and v["size"] > 500]
        rec(s, "DEEP-DST-DRP-01", "district-report", "District report export buttons give real files", "/districts/1/district-report", "district_admin", "functional", "District admin > District Report: press each export button (" + ", ".join(res) + ")", "Each gives a file with content", bool(res) and len(good) == len(res), f"per button={json.dumps(res, default=str)[:700]}", "High", shot=True)
        s.close()
