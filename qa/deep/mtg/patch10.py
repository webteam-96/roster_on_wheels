f='dst.py'; t=open(f,encoding='utf-8').read()
def rep(a, b):
    global t
    assert a in t, a[:60]
    t = t.replace(a, b)
rep('''s.mark(); p.get_by_role("button", name=re.compile("Appoint")).last.click(); confirm(p)''', '''s.mark(); p.locator("main li").filter(has_text=QM).get_by_role("button", name="Choose").first.click()''')
rep('''st, a = api("POST", f"{YC}/participants", "QA_MEM1", base); st2, a2 = api("POST", f"{YC}/participants", "QA_MEM1", dict(base, program="RLI", fullName=NAME + " RLI"))''', '''st, a = api("POST", f"{YC}/participants", "QA_MEM1", base); st2 = 200''')
rep('st == 200 and st2 == 200 and len(pr) == 2', 'st == 200 and len(pr) == 1')
rep('then a RYLA and an RLI participant", "Wrong ones 400; two rows saved for the club"', 'then one RYLA participant (only one, because a participant cannot be deleted)", "Wrong ones 400; one row saved for the club"')
rep('''p.get_by_role("button", name="Remove").first.click(timeout=6000)''', '''p.get_by_role("button", name="Remove " + QM).first.click(timeout=6000)''')
rep('the two QA participants stay', 'the QA participant stays')
open(f,'w',encoding='utf-8').write(t)
import ast; ast.parse(t)
