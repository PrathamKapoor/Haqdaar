"""Exercise the synthetic workspace through independent Chromium contexts."""
import json
import os
import subprocess
from playwright.sync_api import expect, sync_playwright

with subprocess.Popen(
    ["node", "server.mjs"],
    env={**os.environ, "PORT": "0", "TESSERACT_BIN": "missing-haqdaar-browser-ocr"},
    stdout=subprocess.PIPE, text=True
) as server, sync_playwright() as playwright:
    try:
        url = server.stdout.readline().strip()
        browser = playwright.chromium.launch()
        owner = browser.new_page(accept_downloads=True)
        helper = browser.new_page()
        owner.on("dialog", lambda dialog: dialog.accept())
        owner.goto(url + "/workspace")
        helper.goto(url + "/workspace")
        owner.locator("#ws-start-btn").click()
        expect(owner.locator("#ws-panel")).to_be_visible()
        expect(owner.locator("#record-btn")).to_be_visible()
        owner.get_by_role("button", name="Suggest and record SBI lead from notice").click()
        expect(owner.locator("#ws-body").get_by_text("SYN-SBI-FOLLOWUP-001", exact=False).first).to_be_visible()
        owner.locator("#ws-invite-btn").click()
        expect(owner.locator("#ws-invite-code")).to_be_visible()
        code = owner.locator("#ws-invite-code").inner_text()
        helper.locator("#join-code").fill(code)
        helper.locator("#join-btn").click()
        expect(helper.locator("#ws-panel")).to_be_visible()
        expect(helper.locator("#claim-panel")).to_be_visible()
        expect(helper.locator("#prepare-btn")).to_have_count(0)
        assert helper.request.get(url + "/api/source/death-india-v1").status == 403
        owner.locator("#ws-extract-btn").click()
        expect(owner.locator("#ws-body").get_by_text("Manual review required.", exact=False).first).to_be_visible()
        owner.locator("#ws-correct-subject").select_option("person-tara")
        owner.locator("#ws-correct-btn").click()
        expect(owner.locator("#ws-body").get_by_text("Correction recorded", exact=False)).to_be_visible()
        after_correction=owner.request.get(url+"/api/case").json()
        assert [next(item for item in claim["items"] if item["id"]=="death")["status"] for claim in after_correction["claims"]]==["clarify","clarify"]
        assert after_correction["claims"][1]["events"] == []
        owner.locator("#ws-revoke-0").click()
        expect(owner.locator("#ws-body").get_by_text("Member revoked.", exact=True)).to_be_visible()
        assert helper.request.get(url + "/api/case").status == 401
        with owner.expect_download() as item:
            owner.locator("#ws-export-link").click()
        data = json.loads(item.value.path().read_text())
        assert data["format"] == "haqdaar-local-synthetic-v1"
        assert data["history"]["sbi"][0]["revisions"] == ["death-india-v1"]
        assert data["evidenceRevisions"][0]["supersedes"] == "death-india-v1"
        assert code not in json.dumps(data)
        owner.locator("#ws-delete-btn").click()
        expect(owner.locator("#ws-start-btn")).to_be_visible()
        assert owner.request.get(url + "/api/case").status == 401
        print("Chromium owner onboarding, helper invite, original denial, manual OCR, correction, revocation, export and deletion passed.")
        browser.close()
    finally:
        server.terminate()
