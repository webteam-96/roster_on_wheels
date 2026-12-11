f='vol.py'; t=open(f,encoding='utf-8').read()
def rep(a, b):
    global t
    assert a in t, a[:60]
    t = t.replace(a, b)
rep('''            p.locator("label").filter(has_text="Public link").click()
''','''            pc = p.get_by_role("checkbox", name=re.compile("Public link"))
            if not pc.is_checked():
                p.locator("label").filter(has_text="Public link").click()
''')
rep('st == 200 and len([x for x in g if x["m"] == QMID]) == 1', 'st in (200, 204) and st2 >= 400 and len([x for x in g if x["m"] == QMID]) == 1')
rep('''q.locator("label").filter(has_text=re.compile("privacy policy")).locator("input[type=checkbox]").check()''','''q.get_by_role("checkbox").last.click()''')
rep('''with sync_playwright() as pw:''','''def pub_signup(tok, slot, name, consent=True, website=""):
    """public sign-up call with the form token the public page gets first"""
    s0, sheet = api("GET", f"/api/public/volunteers/{tok}", "anon")
    ft = sheet.get("formToken", "") if isinstance(sheet, dict) else ""
    time.sleep(4)   # the form refuses answers sent faster than a person types
    return api("POST", f"/api/public/volunteers/{tok}/signup", "anon", {"slotId": int(slot), "name": name, "email": QMAIL, "consent": consent, "formToken": ft, "website": website})


with sync_playwright() as pw:''')
import re as _re
t, n = _re.subn(r'api\("POST", f"/api/public/volunteers/\{TOK\}/signup", "anon", \{"slotId": int\((\w+)\), "name": "([^"]+)", "email": QMAIL, "consent": (True|False), "website": "([^"]*)"\}\)', r'pub_signup(TOK, \1, "\2", \3, "\4")', t)
print("replaced", n)
open(f,'w',encoding='utf-8').write(t)
import ast; ast.parse(t)
