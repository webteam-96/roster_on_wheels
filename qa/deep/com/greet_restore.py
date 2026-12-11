"""Safety net: put the greeting settings of club 31753 back from qa/tmp/greetings_orig_31753.json."""
import json
from common import *
KEYS = ["birthdayGreeting", "isEnableBirthdayNotification", "anniversaryGreeting", "isEnableAnniversaryNotification", "isEnableBirthdayEmail", "birthdayEmailFrom", "birthdayEmailSubject", "birthdayEmailMessage", "isEnableAnniversaryEmail", "anniversaryEmailFrom", "anniversaryEmailSubject", "anniversaryEmailMessage"]
orig = json.loads((QA / "tmp" / "greetings_orig_31753.json").read_text(encoding="utf-8"))
assert "QA_TEST_" not in json.dumps(orig)
print(A.call("PUT", "/api/clubs/31753/greetings", role="club_admin", body={k: orig.get(k) for k in KEYS})[:2])
now = A.call("GET", "/api/clubs/31753/greetings", role="club_admin")[1]
print({k: (orig.get(k) == now.get(k)) for k in KEYS}, now.get("isGreetingPaused"))
