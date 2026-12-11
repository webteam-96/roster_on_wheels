f='evt.py'; t=open(f,encoding='utf-8').read()
a='''            p.locator("main input[type=file]").first.set_input_files(IMG); p.wait_for_timeout(1500)
'''
assert a in t
t=t.replace(a, a+'''            crop = p.locator("[role=dialog]").filter(has_text="Crop Event Image")
            if crop.count():
                crop.get_by_role("button", name="Save", exact=True).click(); p.wait_for_timeout(2000)
''')
open(f,'w',encoding='utf-8').write(t)
