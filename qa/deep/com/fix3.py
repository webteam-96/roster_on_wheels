"""LNG-01 is not a product check: /api/i18n/<lang> answers an empty list for every language while the screens do translate (LNG-02)."""
from common import *
drop("LNG", 1, 1)
R.add(case_id="DEEP-COM-LNG-01", module="languages", feature="Language packs on /api/i18n", route="/api/i18n/[lang]", role="QA_CA2", category="functional", steps="Signed in as QA_TEST_ Club Admin Two. Ask for /api/i18n/en, fr, de, it, ja, ko, pt, es", test_data="",
      expected="Texts per language", actual="every language answers 200 with an empty list, yet the screens translate when the language is switched (LNG-02), so the texts come from another source", status="BLOCKED", severity="", api_calls="", screenshot="",
      notes="not judged: unsure whether the empty answer is intended (overrides only). The on-screen switch through all seven languages passed in LNG-02.")
