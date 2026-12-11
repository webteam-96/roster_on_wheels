f='svc.py'; t=open(f,encoding='utf-8').read()
def rep(a, b):
    global t
    assert a in t, a[:60]
    t = t.replace(a, b)
rep('show = p.get_by_label("Show")', 'show = p.locator("main select").filter(has=p.locator("option", has_text="Rejected")).first')
rep('p.get_by_label("Description (optional)").fill(', "p.locator('main input[maxlength=\"300\"]').fill(")
rep('''yrs.fill(bad); s.mark(); p.get_by_role("button", name="Save", exact=True).click(); p.wait_for_timeout(1500); res[bad] = ("SAVED" if wsucc(s, "engagement/settings") else "refused") + " " + dlgok(p)[:60]''',
'''yrs.fill(bad); p.wait_for_timeout(400); sb = p.get_by_role("button", name="Save", exact=True)
                    if sb.is_disabled():
                        res[bad] = "refused (Save disabled, hint shown)"; continue
                    s.mark(); sb.click(); p.wait_for_timeout(1500); res[bad] = ("SAVED" if wsucc(s, "engagement/settings") else "refused") + " " + dlgok(p)[:60]''')
open(f,'w',encoding='utf-8').write(t)
import ast; ast.parse(t)
