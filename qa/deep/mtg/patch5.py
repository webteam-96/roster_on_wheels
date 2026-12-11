f='evt.py'; t=open(f,encoding='utf-8').read()
a="Title like 'QA_TEST_ deep ev%{STAMP}%' order by EventDate"; assert a in t
t=t.replace(a, "Title like 'QA_TEST_ deep ev {STAMP}%' order by EventDate")
a='''            s.mark(); b = p.get_by_role("button", name=f"Delete template {TPL}")
            if b.count():'''; assert a in t
t=t.replace(a, '''            s.mark(); b = p.get_by_role("button", name=f"Delete template {TPL}"); found = b.count()
            if found:''')
t=t.replace('f"button found {b.count()}; SQL rows left', 'f"button found {found}; SQL rows left')
open(f,'w',encoding='utf-8').write(t)
f='common.py'; t=open(f,encoding='utf-8').read()
a='''        R.add(case_id=cid,'''; assert a in t
t=t.replace(a, '''        for attempt in range(4):   # the shared results file can stay locked for a while when another tester rewrites it
            try:
                self._add(cid, feature, route, role, category, steps, data, expected, actual, status, sev, s, sc, blocked); break
            except RuntimeError:
                time.sleep(5)
        return ok

    def _add(self, cid, feature, route, role, category, steps, data, expected, actual, status, sev, s, sc, blocked):
        R.add(case_id=cid,''')
open(f,'w',encoding='utf-8').write(t)
import ast; ast.parse(t)
