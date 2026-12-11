import sys; sys.argv=[sys.argv[0],"__none__"]
src=open('prj.py',encoding='utf-8').read().split("with sync_playwright() as pw:")[0]
exec(src)
with sync_playwright() as pw:
    s = S(pw, "club_admin"); p = s.page
    try:
        for folder in ("international-service", "community-service"):
            s.go(f"/clubs/{CLUB}/{folder}/v2/add"); p.wait_for_timeout(1800)
            print(folder, fill_form(p, "QA_TEST_ deep dbg", files=False))
            ai = p.locator("main").get_by_role("button", name=re.compile("Auto-Suggest|Suggest"))
            print("ai buttons", ai.count(), [b.is_disabled() for b in ai.all()])
            if ai.count():
                s.mark(); ai.first.click(); p.wait_for_timeout(10000); print("after ai:", s.calls(), "|", dlgok(p))
            print(p.locator("main select").evaluate_all("els => els.map(e => ({d: e.disabled, v: e.value, n: e.options.length, o: Array.from(e.options).slice(0,4).map(o => o.value + '=' + o.text.slice(0,22)), lab: (e.closest('div').parentElement.innerText || '').slice(0,40)}))"))
            print([ (x.get_attribute("placeholder"), x.is_disabled(), x.input_value()[:20]) for x in p.locator("main input[type=text], main input:not([type])").all()])
            print("radios", p.locator("main input[type=radio]").evaluate_all("els => els.map(e => (e.closest('label') ? e.closest('label').innerText.trim() : '?') + ':' + e.checked)"))
    finally:
        s.close()
