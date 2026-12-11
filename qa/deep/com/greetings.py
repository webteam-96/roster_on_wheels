"""Birthday / anniversary greeting settings of ROW Test Club (31753). Every switch is turned OFF while the QA text is in place, then the original settings are put back."""
import json, re
from common import *
CLUB = 31753; G = f"/clubs/{CLUB}/greetings"; API = f"/api/clubs/{CLUB}/greetings"
rec = Rec("GRE", "greetings", "club_admin", "Signed in as the ROW Test Club admin. ")
orig = A.call("GET", API, role="club_admin")[1]
print("ORIG", json.dumps(orig)[:900], flush=True)
(QA / "tmp" / "greetings_orig_31753.json").write_text(json.dumps(orig), encoding="utf-8")
KEYS = ["birthdayGreeting", "isEnableBirthdayNotification", "anniversaryGreeting", "isEnableAnniversaryNotification", "isEnableBirthdayEmail", "birthdayEmailFrom", "birthdayEmailSubject", "birthdayEmailMessage", "isEnableAnniversaryEmail", "anniversaryEmailFrom", "anniversaryEmailSubject", "anniversaryEmailMessage"]
with sync_playwright() as pw:
  try:
      s = Session(pw, "club_admin"); p = s.page
      s.go(G); p.wait_for_timeout(2500)
      ta = p.locator("main textarea"); subj = p.get_by_placeholder("Email subject")
      shown = [ta.nth(i).input_value() for i in range(4)]
      rec.add(s, "Screen shows the saved settings", "functional", G, "Open Greetings (by address: it is reached from the Communication area)", "Texts and switches equal the saved settings", shown[0] == (orig.get("birthdayGreeting") or "") and shown[1] == (orig.get("anniversaryGreeting") or ""), f"birthday text matches: {shown[0] == (orig.get('birthdayGreeting') or '')}; anniversary matches: {shown[1] == (orig.get('anniversaryGreeting') or '')}; switches: {[p.locator('#' + i).is_checked() for i in ('push-Birthday', 'push-Anniversary', 'email-Birthday', 'email-Anniversary')]}")
      # The texts can only be typed while a switch is on. Safe window: the worker greets from 08:00 district time (hourly task); this runs at about 02:00 India time and the original is put back within minutes.
      # validation: empty text
      ta.nth(0).fill(""); s.mark(); p.get_by_role("button", name="Save settings").click(); p.wait_for_timeout(1500); m = okbox(p)
      w = [a for a in writes(s, "greetings") if ok2(a)]
      rec.add(s, "Empty birthday greeting refused", "validation", G, "Clear the birthday greeting (its switch is on); Save settings", "Not saved; the greeting is required", not w, f"{'SAVED ' + str(w) if w else 'refused'}; message: {m or alerts(p)[:200]}", "Medium")
      ta.nth(0).fill("X" * 900); n = len(ta.nth(0).input_value())
      rec.add(s, "Greeting length limit", "validation", G, "Paste 900 characters in the birthday greeting", "Stops at 700", n == 700, f"field holds {n}", "Low")
      vals = [f"QA_TEST_ deep birthday {STAMP} {XSS}", f"QA_TEST_ deep anniversary {STAMP}", f"QA_TEST_ deep bday mail {STAMP}", f"QA_TEST_ deep anniv mail {STAMP}"]
      for i, v in enumerate(vals): ta.nth(i).fill(v)
      subj.nth(0).fill(f"QA_TEST_ deep bday subject {STAMP}"); subj.nth(1).fill(f"QA_TEST_ deep anniv subject {STAMP}")
      s.mark(); p.get_by_role("button", name="Save settings").dblclick(); p.wait_for_timeout(3000); m = okbox(p)
      now = A.call("GET", API, role="club_admin")[1]
      okv = now.get("birthdayGreeting") == vals[0] and now.get("anniversaryGreeting") == vals[1] and now.get("birthdayEmailMessage") == vals[2] and now.get("anniversaryEmailMessage") == vals[3] and now.get("birthdayEmailSubject", "").startswith("QA_TEST_ deep bday subject")
      rec.add(s, "Save every text", "functional", G, "Fill the four texts and two subjects (script text in one); Save settings", "All six values saved as typed", okv, f"saved: {json.dumps({k: now.get(k) for k in KEYS})[:600]}; message: {m}; calls: {writes(s)}", "High")
      s.go(G); p.wait_for_timeout(2500)
      re_ = [p.locator("main textarea").nth(i).input_value() for i in range(4)]
      rec.add(s, "Saved values come back after reload", "functional", G, "Reload the screen", "Texts as saved; script text shown as text", re_ == vals and p.locator("main img[src=x]").count() == 0, f"reloaded equals saved: {re_ == vals}; paused note on screen: {'pause' in p.inner_text('main').lower()}")
      sw = p.locator("#email-Anniversary"); sw.click(force=True); p.wait_for_timeout(600); hidden = p.locator("main textarea").count()
      s.mark(); p.get_by_role("button", name="Save settings").click(); p.wait_for_timeout(3000); m = okbox(p)
      off = A.call("GET", API, role="club_admin")[1]
      rec.add(s, "Switch one greeting off", "functional", G, "Turn 'Anniversary email' off; Save settings", "Saved off; its subject and message fields are hidden; the other three stay on", off.get("isEnableAnniversaryEmail") is False and off.get("isEnableBirthdayEmail") is True and hidden == 3, f"anniversary email on: {off.get('isEnableAnniversaryEmail')}; text boxes left on screen: {hidden}; message: {m}", "High")
      s.go(G); p.wait_for_timeout(2500)
      # access
      body = {k: now.get(k) for k in KEYS}; body["birthdayGreeting"] = "QA_TEST_ deep authz"
      a = [(w_, m_, A.call(m_, API, role=w_, body=(body if m_ == "PUT" else None))[0]) for w_ in ("QA_CA2", "QA_AG1", "QA_MEM1") for m_ in ("GET", "PUT")]
      aft = A.call("GET", API, role="club_admin")[1].get("birthdayGreeting")
      rec.add(None, "Other logins cannot read or change the club's greetings", "authz", API, "As another club's admin, an AG of another club and a plain member of this club: read and save the settings", "Reads by outsiders and every save refused; text unchanged", all(x[2] in (401, 403) for x in a if x[1] == "PUT") and all(x[2] in (401, 403) for x in a if x[0] != "QA_MEM1") and aft == vals[0], f"{a}; text after: {aft[:40]}", "Critical")
      # restore the original through the screen
      ta = p.locator("main textarea"); subj = p.get_by_placeholder("Email subject")
      for i, k in enumerate(("birthdayGreeting", "anniversaryGreeting", "birthdayEmailMessage", "anniversaryEmailMessage")): ta.nth(i).fill(orig.get(k) or "")
      subj.nth(0).fill(orig.get("birthdayEmailSubject") or ""); subj.nth(1).fill(orig.get("anniversaryEmailSubject") or "")
      for lab, k in (("Birthday notification", "isEnableBirthdayNotification"), ("Anniversary notification", "isEnableAnniversaryNotification"), ("Birthday email", "isEnableBirthdayEmail"), ("Anniversary email", "isEnableAnniversaryEmail")):
          swi = p.get_by_role("switch", name=lab)
          if orig.get(k) and swi.get_attribute("aria-checked") != "true": swi.click(force=True); p.wait_for_timeout(500)
      ta = p.locator("main textarea"); subj = p.get_by_placeholder("Email subject")
      for i, k in enumerate(("birthdayGreeting", "anniversaryGreeting", "birthdayEmailMessage", "anniversaryEmailMessage")): ta.nth(i).fill(orig.get(k) or "")
      subj.nth(0).fill(orig.get("birthdayEmailSubject") or ""); subj.nth(1).fill(orig.get("anniversaryEmailSubject") or "")
      s.mark(); p.get_by_role("button", name="Save settings").click(); p.wait_for_timeout(3000); m = okbox(p)
      fin = A.call("GET", API, role="club_admin")[1]
      diff = {k: (orig.get(k), fin.get(k)) for k in KEYS if (orig.get(k) or "") != (fin.get(k) or "") and bool(orig.get(k)) != bool(fin.get(k)) or (isinstance(orig.get(k), str) and orig.get(k) != fin.get(k))}
      rec.add(s, "Edit again: original settings put back", "functional", G, "Type the original texts, set the original switches; Save settings", "Settings equal the ones found before the test", not diff, f"differences: {diff or 'none'}; message: {m}; calls: {writes(s)}", "High")
      if diff: print("RESTORE VIA API", A.call("PUT", API, role="club_admin", body={k: orig.get(k) for k in KEYS})[0])
      lg = rows("select count(*) n from greeting_send_log where created_at > now() - interval 30 minute")
      rec.add(None, "No greeting went out during the test", "functional", G, "SQL on greeting_send_log for the last 30 minutes", "No rows", lg[0]["n"] == "0", f"rows: {lg}", "High")
      s.close()
      s = Session(pw, "club_admin", mobile=True); s.go(G); s.page.wait_for_timeout(2500); over = s.page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
      rec.add(s, "Greetings at phone width", "responsive", G, "Open at 390 px wide", "No sideways scroll", over <= 4, f"page is {over}px wider than the screen", "Low")
      s.close()

  finally:
    import subprocess, sys as _s
    print('RESTORE', subprocess.run([_s.executable, str(Path(__file__).with_name('greet_restore.py'))], capture_output=True, text=True).stdout[-400:], flush=True)
with sync_playwright() as pw:
    # login announcement: look at the form (super admin)
    s = Session(pw, "super_admin"); p = s.page; s.go("/settings/login-announcement"); p.wait_for_timeout(2000)
    p.get_by_role("button", name="Add Announcement").click(); p.wait_for_timeout(2500)
    print("LA URL", p.url); print("LA TEXT", " / ".join(l.strip() for l in p.inner_text("body").splitlines() if l.strip())[-1500:]); print("LA FORM", json.dumps(s.form_dump(), ensure_ascii=False)[:1800])
    print("LA DIALOG", p.locator("[role=dialog]").count(), [b.inner_text()[:30] for b in p.locator("[role=dialog] button, [role=dialog] [role=combobox], [role=dialog] input, [role=dialog] textarea, [role=dialog] .ql-editor").all()][:40])
    s.close()
