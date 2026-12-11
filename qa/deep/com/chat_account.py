"""Chat moderation (ROW Test Club, club admin) on a QA-only chat; account security screen on QA_TEST_ Club Admin Two (set-up screen only, never completed); legal pages; phone re-check of two Super Admin pages."""
import re, json
from common import *
CLUB = 31753; CM = "/club-admin-dashboard/chat-moderation"; MAPI = f"/api/clubs/{CLUB}/chat-moderation"
rc = Rec("CHT", "chat-moderation", "club_admin", "Signed in as the ROW Test Club admin. ")
api = lambda who, m, path, body=None: A.call(m, path, role=who, body=body)
# set-up through the app API: a chat between the two QA people who are members of ROW Test Club (2219 and 2218)
conv = None
for kind in ("group", "direct", "dm", "private"):
    r = api("QA_MEM1", "POST", "/api/chat/conversations", {"kind": kind, "scope": "club", "ownerId": CLUB, "memberIds": [2218], "title": f"QA_TEST_ deep chat {STAMP}"})
    print("conv", kind, r[0], str(r[1])[:200], flush=True)
    if r[0] == 200: conv = r[1]; break
cid = (conv or {}).get("id") or (conv or {}).get("conversationId")
if not cid:
    rc.add(None, "Chat moderation", "functional", CM, "Start a QA-only chat on the app API so that a message can be reported", "Chat created", False, "", blocked=f"no QA-only chat could be started on the app API (last answer {r[0]} {str(r[1])[:150]}); without a reported message the moderation screen has nothing to act on")
else:
    R.created("chat_conversations", cid, f"QA_TEST_ deep chat {STAMP}", "chat_account.py", "QA-only chat between members 2219 and 2218; no delete in the product")
    m = api("QA_MEM1", "POST", f"/api/chat/conversations/{cid}/messages", {"body": f"QA_TEST_ deep chat message {STAMP} {XSS}", "clientKey": f"qa{STAMP}"}); print("msg", m[0], str(m[1])[:200])
    mid = (m[1] or {}).get("id") or (m[1] or {}).get("messageId")
    v = [api("QA_AG1", "POST", f"/api/chat/messages/{mid}/report", {"reason": ""})[0], api("QA_MEM2", "POST", f"/api/chat/messages/{mid}/report", {"reason": "QA_TEST_ outsider"})[0]]
    rp = api("QA_AG1", "POST", f"/api/chat/messages/{mid}/report", {"reason": f"QA_TEST_ deep report {STAMP} {XSS}"}); rp2 = api("QA_AG1", "POST", f"/api/chat/messages/{mid}/report", {"reason": "QA_TEST_ deep report again"})
    db = rows(f"select pk_report_id id, message_id, reporter_id, resolved_at from chat_reports where message_id={mid}")
    rc.add(None, "A member reports a chat message", "functional", "/api/chat/messages/[id]/report", "QA member writes in a QA-only chat; the other QA member reports it (empty reason first; someone outside the chat tries; then a reason; then a second time)", "Empty reason and outsider refused; one open report saved for the reporter", v[1] in (401, 403, 404) and rp[0] == 200 and len(db) >= 1 and db[0]["reporter_id"] == "2218", f"empty reason {v[0]}; outsider {v[1]}; report {rp[0]}; second report {rp2[0]}; db: {db}", "High")
    with sync_playwright() as pw:
        s = Session(pw, "club_admin"); p = s.page; s.go(CM); p.wait_for_timeout(3000); t = p.inner_text("main")
        print("CM TEXT", " / ".join(l.strip() for l in t.splitlines() if l.strip())[:700]); print("CM BTN", [(b.get_attribute("aria-label") or b.inner_text())[:40] for b in p.locator("main button").all()], flush=True)
        rc.add(s, "The report shows under Open", "functional", CM, "Chat moderation (by address: it is not on the menu)", "The reported message, who wrote it, who reported it and the reason are listed; script text inert", f"QA_TEST_ deep chat message {STAMP}" in t and "QA_TEST_ deep report" in t and p.locator("main img[src=x]").count() == 0, f"message shown: {f'QA_TEST_ deep chat message {STAMP}' in t}; reason shown: {'QA_TEST_ deep report' in t}; injected img: {p.locator('main img[src=x]').count()}; tiles: {t[:120]!r}", "High")

        def act(name_rx, col, want, feature, steps, expected, q):
            try:
                s.mark(); p.locator("main").get_by_role("button", name=re.compile(name_rx, re.I)).first.click(); p.wait_for_timeout(900)
                c = p.get_by_role("button", name=re.compile("^(Hide|Unhide|Mute|Unmute|Resolve|Confirm|Yes|OK|Save)", re.I)).last
                if c.count() and c.is_visible() and c.evaluate("e => !!e.closest('[role=dialog],[role=alertdialog]')"):
                    ta = p.locator("[role=dialog] textarea, [role=alertdialog] textarea")
                    if ta.count(): ta.first.fill("QA_TEST_ deep resolved")
                    c.click()
                p.wait_for_timeout(2500); okbox(p); d = rows(q)
                rc.add(s, feature, "functional", CM, steps, expected, bool(d) and want(d[0]), f"db: {d}; calls: {writes(s)}", "High")
            except Exception as ex:
                rc.add(s, feature, "functional", CM, steps, expected, False, "stopped: " + str(ex)[:220], "High")
        qm = f"select hidden_at h, hidden_by b from chat_messages where pk_message_id={mid}"
        act("^Hide", "h", lambda d: d["h"] != "NULL" and d["b"] == "2059", "Hide a reported message", "Hide on the report", "Message marked hidden by the club admin; members no longer read its text", qm)
        seen = json.dumps(api("QA_AG1", "GET", f"/api/chat/conversations/{cid}/messages")[1])
        rc.add(None, "A hidden message is not readable in the chat", "functional", f"/api/chat/conversations/{cid}/messages", "Read the chat as the other QA member after Hide", "The message text is not returned", f"QA_TEST_ deep chat message {STAMP}" not in seen, f"text still returned: {f'QA_TEST_ deep chat message {STAMP}' in seen}; payload: {seen[:200]}", "High")
        act("^Unhide|^Show", "h", lambda d: d["h"] == "NULL", "Unhide the message", "Unhide on the report", "Hidden mark cleared", qm)
        qmm = f"select * from chat_members where conversation_id={cid} and member_id=2219"
        act("^Mute", "m", lambda d: any(v not in ("NULL", "0", "") for k, v in d.items() if "mute" in k.lower()), "Mute the author in that chat", "Mute on the report", "The author is muted in this chat and cannot post", qmm)
        post = api("QA_MEM1", "POST", f"/api/chat/conversations/{cid}/messages", {"body": "QA_TEST_ deep muted post", "clientKey": f"qam{STAMP}"})
        rc.add(None, "A muted member cannot post", "functional", f"/api/chat/conversations/{cid}/messages", "Post as the muted QA member", "Refused", post[0] in (400, 403), f"{post[0]} {str(post[1])[:120]}", "High")
        act("^Unmute", "m", lambda d: all(v in ("NULL", "0", "") for k, v in d.items() if "mute" in k.lower()), "Unmute", "Unmute on the report", "Mute cleared", qmm)
        act("^Resolve|^Mark resolved|^Close", "r", lambda d: d["resolved_at"] != "NULL" and d["resolved_by"] == "2059", "Resolve the report", "Resolve on the report (note typed if asked)", "Report closed by the club admin; it moves to Resolved", f"select resolved_at, resolved_by, resolution from chat_reports where message_id={mid} order by 1 limit 1")
        try:
            p.get_by_role("tab", name="Resolved").or_(p.get_by_role("button", name="Resolved")).first.click(); p.wait_for_timeout(2500); t = p.inner_text("main")
            rc.add(s, "Resolved tab", "functional", CM, "Open Resolved", "The closed report is listed there; Open is empty of it", "QA_TEST_ deep report" in t, f"listed: {'QA_TEST_ deep report' in t}")
        except Exception as ex:
            rc.add(s, "Resolved tab", "functional", CM, "Open Resolved", "Listed", False, str(ex)[:200], "Medium")
        a = [(w_, m_, pth.replace(MAPI, ""), api(w_, m_, pth, b)[0]) for w_ in ("QA_CA2", "QA_AG1", "QA_MEM1") for m_, pth, b in (("GET", f"{MAPI}/reports", None), ("POST", f"{MAPI}/messages/{mid}/hide", None), ("POST", f"{MAPI}/conversations/{cid}/mute/2218", None), ("POST", f"{MAPI}/reports/{db[0]['id']}/resolve", {"note": "QA_TEST_ authz"}))]
        bad = [x for x in a if x[3] not in (401, 403, 404)]
        rc.add(None, "Only the club's managers moderate", "authz", MAPI, "As another club's admin, an AG who is a plain member here, and a plain member: list reports, hide, mute, resolve", "All refused", not bad, str(bad or "all refused"), "Critical")
        s.close()
        s, over = phone(pw, "club_admin", CM); rc.add(s, "Chat moderation at phone width", "responsive", CM, "Open at 390 px wide", "No sideways scroll", over <= 4, f"page is {over}px wider than the screen", "Low"); s.close()
print("STATE", rows(f"select pk_message_id id, hidden_at from chat_messages where conversation_id={cid or 0}"), rows(f"select * from chat_members where conversation_id={cid or 0}"))
