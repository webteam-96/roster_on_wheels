t = open('acc1.py', encoding='utf-8').read()


def rep(a, b):
    global t
    assert t.count(a) >= 1, a
    t = t.replace(a, b)


rep('''    R.remove("DEEP-MNY-ACC-")
    s = Session(pw, "club_admin"); p = s.page
    r = Rec(s, "ACC", "accounts", "club_admin")''', '''    import sys
    ONLY = sys.argv[1:]
    if ONLY:
        for n in list(range(1, 10)) + list(range(18, 25)) + list(range(30, 90)): R.remove(f"DEEP-MNY-ACC-{n:02d}")
    else:
        R.remove("DEEP-MNY-ACC-")
    s = Session(pw, "club_admin"); p = s.page
    r = Rec(s, "ACC", "accounts", "club_admin", start=30 if ONLY else 0)''')
rep('''        s.mark(); p.get_by_role("button", name="Record", exact=True).click(); p.wait_for_timeout(1200)
        r.add("Money in: empty form is refused", "validation", PG, W + "Overview > Record money in or out > click Record with nothing filled", "Nothing saved; required fields flagged", not [a for a in s.api if a.startswith("POST")],''', '''        s.mark(); dis = p.get_by_role("button", name="Record", exact=True).is_disabled()
        r.add("Money in: empty form cannot be recorded", "validation", PG, W + "Overview > Record money in or out with nothing filled", "Record is disabled or refuses", dis,''')
rep('f"no POST sent; note: {note(p)}; cards {cards(p)}"', 'f"Record button disabled: {dis}"')
rep('p.get_by_role("button", name="Money out", exact=True).click()', 'p.get_by_text("Money out", exact=True).last.click()')
rep('p.get_by_role("button", name="Balance sheet").or_(p.get_by_role("tab", name="Balance sheet")).first.click()', 'p.get_by_text("Balance sheet", exact=True).first.click()')
rep('p.get_by_role("button", name="Dues owed by age").or_(p.get_by_role("tab", name="Dues owed by age")).first.click()', 'p.get_by_text("Dues owed by age", exact=True).first.click()')
rep('''("reverse_all", reverse_all), ("access", access)]:
        block(name, fn)''', '''("reverse_all", reverse_all), ("access", access)]:
        if not ONLY or name in ONLY: block(name, fn)''')
open('acc1.py', 'w', encoding='utf-8').write(t)
