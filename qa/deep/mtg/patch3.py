f='spk.py'; t=open(f,encoding='utf-8').read()
def rep(a, b):
    global t
    assert a in t, a[:70]
    t = t.replace(a, b)
rep('''    scope.get_by_role("button", name=re.compile(r"Select date|\d{4}")).first.click(); p.wait_for_timeout(500)
    d = p.locator("[role=dialog]").filter(has_text="Apply").last
''','''    b = scope.get_by_role("button", name=re.compile(r"Select date|\d{4}")).first
    b.scroll_into_view_if_needed(); p.wait_for_timeout(400)
    d = p.locator("[role=dialog]").filter(has_text="Apply").last
    for _ in range(3):   # the popover closes again when the page scrolls under it
        b.click(); p.wait_for_timeout(800)
        if d.count():
            break
''')
rep('''                f.locator("label").filter(has_text="Show on the club website").click()
                s.mark(); f.get_by_role("button", name="Add speaker").dblclick()''','''                web = f.get_by_label("Show on the club website"); webdefault = web.is_checked()
                if not webdefault:
                    f.locator("label").filter(has_text="Show on the club website").click()
                s.mark(); f.get_by_role("button", name="Add speaker").dblclick()''')
rep('''                    scope.locator("label").filter(has_text="Show on the club website").click()
''','''                    if scope.get_by_label("Show on the club website").is_checked():
                        scope.locator("label").filter(has_text="Show on the club website").click()
''')
open(f,'w',encoding='utf-8').write(t)
import ast; ast.parse(t); print("ok")
