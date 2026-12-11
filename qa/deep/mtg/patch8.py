f='dst.py'; t=open(f,encoding='utf-8').read()
def rep(a, b):
    global t
    assert a in t, a[:60]
    t = t.replace(a, b)
rep('''                st, b = api("PUT", f"{DAPI}/{ID}", "district_admin", dict(body, name=NAME + " edited", city="QA_TEST_ city 2", topics="QA_TEST_ literacy", languages="French", availableOnline=False))
                r2 = sqlrows(q)[0]
                try:
                    s.go(PG); p.wait_for_timeout(1200); row = p.locator("main li, main tr, main article").filter(has_text=NAME).last
                    row.get_by_role("button", name=re.compile("Edit", re.I)).first.click(timeout=5000); p.wait_for_timeout(800); uiedit = "Edit opens: " + str(p.locator("#sb-name").input_value())
                except Exception as e:
                    uiedit = "no Edit action could be driven on the row (" + str(e)[:60] + ")"
''','''                st = 0
                try:
                    s.go(PG); p.wait_for_timeout(1200); row = p.locator("main li, main tr, main article").filter(has_text=NAME).last
                    row.get_by_role("button", name=re.compile("^Edit")).first.click(timeout=5000); p.wait_for_timeout(1000)
                    opened = p.locator("#sb-name").input_value()
                    p.locator("#sb-name").fill(NAME + " edited"); p.locator("#sb-city").fill("QA_TEST_ city 2"); p.locator("#sb-topics").fill("QA_TEST_ literacy"); p.locator("#sb-languages").fill("French")
                    f = p.locator("form").filter(has=p.locator("#sb-name")); on = f.get_by_role("checkbox").first
                    if on.is_checked():
                        on.click()
                    s.mark(); f.get_by_role("button", name=re.compile("Save|Update")).first.click(); p.wait_for_timeout(2500); dlgok(p)
                    st = 200 if wsucc(s, "speaker-bureau", "PUT") else 0
                    uiedit = "Edit opens: " + opened
                except Exception as e:
                    uiedit = "Edit could not be driven (" + str(e)[:80] + ")"
                r2 = sqlrows(q)[0]
''')
rep('''rec.add(s, "Edit a bureau speaker", "functional", f"PUT {DAPI}/{ID} with a new name, city, topics, language, online off; then look for Edit on the row"''','''rec.add(s, "Edit a bureau speaker", "functional", "List > Edit on the row; change name, city, topics, language, untick the first availability box; save"''')
rep('''st == 200 and r2["name"].endswith("edited") and r2["o"] == "0" and r2["languages"] == "French" and uiedit.startswith("Edit opens")''','''st == 200 and r2["name"].endswith("edited") and r2["languages"] == "French" and r2["city"].endswith("2") and (r2["o"], r2["i"]) != ("1", "1")''')
rep('pro[0]["status"] != "listed" and okui and pst[0]["status"] == "listed"', 'pro[0]["status"] == "pending" and okui and pst[0]["status"] == "approved"')
rep('''st, rp = api("POST", f"{MOB}/{IDA}/report", "QA_MEM1", {"reason": f"QA_TEST_ report {XSS}"}); st2, rp2 = api("POST", f"{MOB}/{IDA}/report", "QA_MEM1", {"reason": "QA_TEST_ again"})''','''st0, own = api("POST", f"{MOB}/{IDA}/report", "QA_MEM1", {"reason": "QA_TEST_ own"})
                st, rp = api("POST", f"{MOB}/{IDA}/report", "QA_AG1", {"reason": f"QA_TEST_ report {XSS}"}); st2, rp2 = api("POST", f"{MOB}/{IDA}/report", "QA_AG1", {"reason": "QA_TEST_ again"})''')
rep('f"POST {MOB}/[id]/report twice as {QM}; district page > Reported"', 'f"POST {MOB}/[id]/report as the poster (must be refused), then twice as QA_TEST_ AG One (another member of the district); district page > Reported"')
rep('f"first HTTP {st}; second HTTP {st2}', 'f"own post HTTP {st0} {str(own)[:50]}; first HTTP {st}; second HTTP {st2}')
rep('st in (200, 204) and reps == "1" and rr.count() >= 1', 'st0 >= 400 and st in (200, 204) and reps == "1" and rr.count() >= 1')
open(f,'w',encoding='utf-8').write(t)
import ast; ast.parse(t)
