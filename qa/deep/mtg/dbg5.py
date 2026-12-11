import sys; sys.argv=[sys.argv[0],"__none__"]
exec(open('prj.py',encoding='utf-8').read().split("with sync_playwright() as pw:")[0])
def dump(p, tag):
    m = p.locator("main")
    ins = m.locator("input:visible, textarea:visible, select:visible").evaluate_all("""els => els.map(e => { const lab = e.closest('label') ? e.closest('label').innerText : (e.parentElement.parentElement.querySelector('label') ? e.parentElement.parentElement.querySelector('label').innerText : ''); return (e.tagName[0] + ':' + (e.type||'') + ':' + (lab||'').trim().slice(0,34) + ':' + (e.placeholder||'').slice(0,24) + (e.tagName=='SELECT' ? ' [' + Array.from(e.options).slice(1,9).map(o=>o.text.slice(0,16)).join('|') + ']' : '')) })""")
    print("##", tag, len(ins)); print("\n".join(ins))
with sync_playwright() as pw:
    s = S(pw, "club_admin"); p = s.page
    try:
        s.go(f"/clubs/{CLUB}/community-service/v2/add"); p.wait_for_timeout(1800)
        def dlg(tag):
            d = p.locator("[role=dialog], [role=alertdialog]")
            if d.count():
                print("DIALOG", tag, ":", " ".join(d.last.inner_text().split())[:400]); print("  dialog buttons", [b.strip() for b in d.last.get_by_role("button").all_inner_texts()])
                dlgok(p); p.keyboard.press("Escape"); p.wait_for_timeout(500)
        p.locator("main label").filter(has_text="One Time Project").first.click(); p.wait_for_timeout(700); dlg("one time")
        p.locator("main label").filter(has_text=re.compile("^Yes$")).first.click(); p.wait_for_timeout(900); dlg("joint yes")
        dump(p, "one time + joint yes"); print("TEXT-JOINT", " ".join(p.locator("main").inner_text().split())[250:1100])
        f = p.locator("main select").filter(has=p.locator("option", has_text="Global Grant")).first
        for lab in ("Global Grant", "District Grant", "CSR", "Other Agencies"):
            f.select_option(label=lab); p.wait_for_timeout(700); dlg(lab)
            print("FUND", lab, "::", " ".join(p.locator("main").inner_text().split()).split("Funding")[-1][:420])
        p.locator("main label").filter(has_text="Ongoing / Repeat Project").first.click(); p.wait_for_timeout(900); dlg("ongoing")
        p.locator("main label").filter(has_text="Select Existing").first.click(); p.wait_for_timeout(900); dlg("select existing")
        print("TEXT-EXISTING", " ".join(p.locator("main").inner_text().split())[250:800])
        p.locator("main label").filter(has_text="Create New").first.click(); p.wait_for_timeout(900); dlg("create new")
        dump(p, "ongoing create new")
        s.go(f"/clubs/{CLUB}/international-service/add"); p.wait_for_timeout(2000)
        print("OLD FORM url", p.url); dump(p, "old international add"); print(" ".join(p.locator("main").inner_text().split())[:700])
        print("old buttons", [b.strip()[:24] for b in p.locator("main button").all_inner_texts() if b.strip()])
    finally:
        s.close()
