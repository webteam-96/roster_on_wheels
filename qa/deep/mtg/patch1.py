f='att.py'; t=open(f,encoding='utf-8').read()
def rep(a, b, n=1):
    global t
    assert t.count(a) >= 1, a[:70]
    t = t.replace(a, b)
# helper
rep('''        def closing():''','''        jumps = []

        def saved(tabname):
            """press OK on the 'Saved' message; note whether the screen fell back to the first tab; go back to the tab"""
            m = dlgok(p)
            if p.get_by_role("tab", name=tabname, exact=True).get_attribute("aria-selected") != "true":
                jumps.append(tabname)
            tabc(p, tabname)
            return m

        def closing():''')
rep('''            s.mark(); row.get_by_role("button", name="Sign-in sheet").click(); p.wait_for_timeout(3000)
            g = [a for a in s.api if "sign-in-sheet" in a]
            rec.add(s, "Sign-in sheet for the meeting", "functional", "Standing > Meetings > Sign-in sheet on the QA meeting", "Sheet is fetched (200)", bool(g) and g[-1].endswith("200"), f"{g}; tabs open: {len(s.ctx.pages)}", "Medium", route=STAND)
            for extra in s.ctx.pages[1:]:
                extra.close()
''','''            s.mark(); fn, txt = download(s, lambda: row.get_by_role("button", name="Sign-in sheet").click()); p.wait_for_timeout(800)
            rec.add(s, "Sign-in sheet for the meeting", "functional", "Standing > Meetings > Sign-in sheet on the QA meeting", "A file downloads", bool(fn), f"{fn}: {len(txt or '')} bytes, starts {repr((txt or '')[:8])}", "Medium", route=STAND)
            saved("Meetings")
''')
rep('''row.get_by_role("button", name="Close", exact=True).click(); confirm(p); s.settle(5000)''','''row.get_by_role("button", name="Close", exact=True).click(); confirm(p); s.settle(5000); saved("Meetings")''')
rep('''get_by_role("button", name=re.compile("Reopen")).click(); confirm(p); s.settle(5000)''','''get_by_role("button", name=re.compile("Reopen")).click(); confirm(p); s.settle(5000); saved("Meetings")''')
rep('''            def rowdel(text):
                row =''','''            def rowdel(text, tabname):
                tabc(p, tabname)
                row =''')
rep('''.first.click(timeout=8000); confirm(p); s.settle(5000)
                return names''','''.first.click(timeout=8000); confirm(p); s.settle(5000); saved(tabname)
                return names''')
rep('''p.get_by_role("button", name="Record makeup").dblclick(); p.wait_for_timeout(2500); s.settle(5000)''','''p.get_by_role("button", name="Record makeup").dblclick(); p.wait_for_timeout(2500); s.settle(5000); saved("Makeups")''')
rep('rowdel("QA_TEST_ deep makeup " + STAMP)', 'rowdel("QA_TEST_ deep makeup " + STAMP, "Makeups")')
rep('''p.get_by_role("button", name="Save leave").dblclick(); p.wait_for_timeout(2500); s.settle(5000)''','''p.get_by_role("button", name="Save leave").dblclick(); p.wait_for_timeout(2500); s.settle(5000); saved("Leave of absence")''')
rep('names = rowdel(QM)\n                r2 = sqlrows(q)\n                rec.add(s, "Remove a leave', 'names = rowdel(QM, "Leave of absence")\n                r2 = sqlrows(q)\n                rec.add(s, "Remove a leave')
rep('''p.get_by_role("button", name="Save exemption").click(); p.wait_for_timeout(2500); s.settle(5000)''','''p.get_by_role("button", name="Save exemption").click(); p.wait_for_timeout(2500); s.settle(5000); saved("Exemptions")''')
rep('''                tabc(p, "Exemptions"); p.wait_for_timeout(800)
                names = rowdel(QM) if r else []''','''                names = rowdel(QM, "Exemptions") if r else []''')
rep('''num.fill("21"); s.mark(); p.get_by_role("button", name="Save", exact=True).first.click(); p.wait_for_timeout(2000)''','''num.fill("21"); s.mark(); p.get_by_role("button", name="Save", exact=True).first.click(); p.wait_for_timeout(2000); saved("Settings")''')
rep('''                    dlgok(p); res[bad] = (sqlrows(qd)''','''                    saved("Settings"); res[bad] = (sqlrows(qd)''')
rep('''num.fill(old or "14"); p.get_by_role("button", name="Save", exact=True).first.click(); p.wait_for_timeout(1500)''','''num.fill(old or "14"); p.get_by_role("button", name="Save", exact=True).first.click(); p.wait_for_timeout(1500); saved("Settings")''')
rep('''s.mark(); hon.select_option(label="Own figure only, not in the club total"); p.wait_for_timeout(2000)''','''s.mark(); hon.select_option(label="Own figure only, not in the club total"); p.wait_for_timeout(2000); saved("Settings")''')
rep('''                hon.select_option(value=oldv); p.wait_for_timeout(1500)''','''                sel = p.locator("main select"); hon = sel.nth(sel.count() - 1); hon.select_option(value=oldv); p.wait_for_timeout(1500); saved("Settings")''')
rep('''            tryit(rec, s, "Reports", reports)''','''            tryit(rec, s, "Reports", reports)
            rec.add(s, "The screen stays on the tab after a save", "functional", "Save on Makeups / Leave of absence / Exemptions / Meetings / Settings", "The same tab stays open", not jumps, f"fell back to the first tab (Standing) after a save on: {sorted(set(jumps))}" if jumps else "stayed", "Low", route=STAND)''')
# leave rowdel inside loop uses QM
rep('''                for _ in r:
                    names = rowdel(QM)''','''                for _ in r:
                    names = rowdel(QM, "Leave of absence")''') if 'names = rowdel(QM)\n' in t else None
open(f,'w',encoding='utf-8').write(t)
import ast; ast.parse(t); print("ok", t.count("rowdel("))
