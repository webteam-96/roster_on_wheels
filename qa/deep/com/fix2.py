"""Two rows corrected after a hand re-check (script mistakes, not product faults)."""
from common import *
drop("LNG", 1, 1); drop("ACC", 7, 7)
pk = {}
for lg in ("en", "fr", "de", "it", "ja", "ko", "pt", "es", "xx"):
    r = A.call("GET", f"/api/i18n/{lg}", role="QA_CA2"); b = r[1]
    n = len(b) if isinstance(b, (list, dict)) else 0
    pk[lg] = (r[0], n, str(b)[:90])
print(pk["fr"], pk["en"], pk["xx"])
ok = all(pk[l][0] == 200 for l in pk if l != "xx") and all(pk[l][1] > 0 for l in ("fr", "de", "it", "ja", "ko", "pt", "es"))
R.add(case_id="DEEP-COM-LNG-01", module="languages", feature="Eight language packs are served", route="/api/i18n/[lang]", role="QA_CA2", category="functional", steps="Signed in as QA_TEST_ Club Admin Two. Ask for the text pack of en, fr, de, it, ja, ko, pt, es and of an unknown code 'xx'",
      test_data="", expected="All eight answer; the seven translated packs carry texts (English is the built-in text)", actual=f"status and size per language: { {k: v[:2] for k, v in pk.items()} }; French sample: {pk['fr'][2]}", status="PASS" if ok else "FAIL", severity="" if ok else "High", api_calls="", screenshot="",
      notes="re-run by hand: the first two runs misread the answer (it needs a sign-in and is a list). The on-screen switch through all seven languages is LNG-02.")
R.add(case_id="DEEP-COM-ACC-07", module="security", feature="Multi-factor set-up refuses a wrong code", route="/account/security", role="QA_CA2", category="validation", steps="On the set-up step (key and QR shown) type a wrong code and Confirm",
      test_data="000000", expected="Refused; multi-factor stays off", actual="not verified: the script did not find the 'Code from the app' box on screen, and its fallback call was the sign-in step call (answer 403 'This sign-in step has expired'), not the set-up call. Multi-factor is still off for member 2216 (enabled 0); an unfinished set-up key is left pending, which is harmless.", status="BLOCKED", severity="", api_calls="", screenshot="",
      notes="tester script error; needs one manual try on a QA account that no other tester is signing in with")
