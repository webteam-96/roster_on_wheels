f='dst.py'; t=open(f,encoding='utf-8').read()
def rep(a, b):
    global t
    assert a in t, a[:60]
    t = t.replace(a, b)
rep('''s.mark(); sb.click(); p.wait_for_timeout(1500); res[bad] = ("SAVED" if wsucc(s, "") else "refused") + " " + dlgok(p)[:50]''',
'''s.mark(); sb.click(); p.wait_for_timeout(1500); sv = wsucc(s, "meeting-compliance/rule"); res[bad] = ("SAVED" if sv else "refused") + " " + dlgok(p)[:50]
                    if sv:
                        api("PUT", "/api/districts/1/meeting-compliance/rule", "district_admin", {"clubId": None, "meetingsPerMonth": int(o)})''')
rep('rule = p.get_by_label(re.compile("District rule")); rule.fill(mid or o or "2")', 'rule = p.get_by_label(re.compile("District rule")); rule.fill(o)')
rep('mo.fill(time.strftime("%Y-") + "11")', 'mo.fill("2026-10")')
rep('''bool([a for a in s.api if "compliance" in a or "meeting" in a]), f"calls {[a for a in s.api if 'GET' in a][-2:]}''', '''bool([a for a in s.api if "compliance" in a]), f"calls {[a for a in s.api if 'compliance' in a][-2:]}''')
rep('"Month = November"', '"Month = October 2026"')
open(f,'w',encoding='utf-8').write(t)
import ast; ast.parse(t)
