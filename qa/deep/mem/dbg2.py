from common import *
with sync_playwright() as pw:
    s = session(pw, "club_admin"); p = s.page
    s.go("/club-admin-dashboard/contacts"); p.wait_for_timeout(2000)
    p.get_by_role("button", name="Add contact").first.click(); p.wait_for_timeout(1000)
    print(p.evaluate("""() => [...document.querySelectorAll('[role=dialog] input, [role=dialog] select, [role=dialog] textarea, [role=dialog] label')].map(e => e.tagName + '#' + e.id + ' for=' + (e.htmlFor||'') + ' name=' + (e.name||'') + ' ' + (e.innerText||'').slice(0,20))"""))
    s.close()
