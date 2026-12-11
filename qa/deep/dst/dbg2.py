from common import *
C = "31753"; U = f"/clubs/{C}/ocv-gov/v2/static_documents?yearId=47"
with sync_playwright() as pw:
    s = Session(pw, "club_admin"); p = s.page
    tsel = lambda: p.locator("main select").filter(has=p.locator("option", has_text="Select type")).first
    f = TMP / f"QA_TEST_ deep ocv {STAMP}.docx"; f.write_bytes(b"PK\x03\x04QA" + b"0" * 200)
    up = p.get_by_role("button", name="Upload", exact=True)
    try:
        s.go(U); tsel().select_option(label="Club Bylaws"); p.locator("input[type=file]").set_input_files(str(f)); p.wait_for_timeout(500); print("1 disabled", up.is_disabled())
        up.click(); p.wait_for_timeout(3500); print("msg", dismiss(s))
        s.go(U); p.wait_for_timeout(1000); print("selects", p.locator("main select").count(), [x[:60] for x in p.locator("main select").all_inner_texts()])
        tsel().select_option(label="Club Bylaws"); p.wait_for_timeout(300); print("sel value", tsel().input_value())
        p.locator("input[type=file]").set_input_files(str(f)); p.wait_for_timeout(800); print("2 same type disabled", up.is_disabled(), "| form text:", p.locator("main").inner_text().split("Upload a document")[1][:300].replace("\n", " / "))
        p.screenshot(path=str(TMP / "dst_ocv_second.png"))
        tsel().select_option(label="Club Constitution"); p.wait_for_timeout(500); print("3 other type disabled", up.is_disabled())
        print("file inputs", p.locator("input[type=file]").count(), p.locator("input[type=file]").evaluate_all("els => els.map(e => e.files.length + ':' + (e.closest('[role=dialog]') ? 'dlg' : 'main'))"))
    finally:
        for r in sql(f"select pk_document_id id from ocv_documents where fk_club_id={C} and isdeleted=0 and OriginalFileName like 'QA_TEST_ deep%'"):
            print("cleanup", A.call("DELETE", f"/api/clubs/{C}/ocv-gov/documents/{r['id']}", role="club_admin")[:2])
    s.close()
