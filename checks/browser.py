import os, subprocess, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright
with tempfile.TemporaryDirectory() as tmp, subprocess.Popen(['node','server.mjs'],env={**os.environ,'PORT':'0'},stdout=subprocess.PIPE,text=True) as server, sync_playwright() as p:
    url=server.stdout.readline().strip()
    try:
        browser=p.chromium.launch(headless=True)
        page=browser.new_page(viewport={"width":1280,"height":900})
        page.on("dialog",lambda d:d.accept())
        page.set_default_timeout(8000); page.goto(url)
        page.locator("#start-btn").click()
        page.locator("#cb-sbi-death").wait_for()
        page.screenshot(path=str(Path(tmp)/"desktop.png"),full_page=True)
        for cb in page.get_by_role("checkbox").all(): cb.check()
        page.locator("#prepare-btn").click()
        with page.expect_download() as download: page.locator("#download-link").click()
        download.value.save_as(str(Path(tmp)/"reply.txt"))
        assert "Revision: identity-v1" in Path(str(Path(tmp)/"reply.txt")).read_text()
        page.locator("#reply-preview-sbi-s").press("Enter")
        page.locator("#reviewed-sbi").check()
        def lose_response(route):
            assert route.fetch().status == 200
            route.abort()
        page.route("**/api/record", lose_response, times=1)
        page.locator("#record-btn").click()
        page.get_by_role("button", name="Retry", exact=False).first.wait_for()
        page.reload()
        page.locator("#record-btn").click()
        page.wait_for_function("document.querySelector('#version-label').textContent.includes('2')")
        observed=page.request.get(url+"/api/case").json()
        assert len(observed["claims"][0]["events"]) == 2
        page.locator("#ack-btn").click()
        page.wait_for_function("document.querySelector('#version-label').textContent.includes('3')")
        page.locator("#tab-1").click()
        page.locator("#cb-california-death").wait_for()
        page.set_viewport_size({"width":390,"height":844})
        page.screenshot(path=str(Path(tmp)/"mobile.png"),full_page=True)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        print("Desktop download, record, receipt, alternate claim, phone width passed")
        browser.close()
    finally:
        server.terminate()
