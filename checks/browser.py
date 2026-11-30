"""Run the synthetic SBI and LIC journey locally or over an authorized URL."""
import os
import subprocess
import tempfile
from contextlib import ExitStack
from pathlib import Path
from playwright.sync_api import expect, sync_playwright


def case_at(page, url):
    response = page.request.get(url + "/api/case")
    assert response.ok, response.status
    return response.json()


def review_and_submit(page, base, route, item_ids, before, tmp, text):
    for item_id in item_ids:
        page.locator(f"#cb-{route}-{item_id}").check()
    page.locator("#prepare-btn").click()
    with page.expect_download() as download:
        page.locator("#download-link").click()
    output = Path(tmp) / f"{route}-reply.txt"
    download.value.save_as(output)
    assert text in output.read_text(encoding="utf-8")
    page.locator(f"#reply-preview-{route}-s").press("Enter")
    page.locator(f"#reviewed-{route}").check()

    def lose_response(intercept):
        assert intercept.fetch().status == 200
        intercept.abort()

    page.route("**/api/record", lose_response, times=1)
    page.locator("#record-btn").click()
    page.get_by_role("button", name="Retry", exact=False).first.wait_for()
    page.reload()
    if route == "lic":
        page.locator("#tab-1").click()
    page.locator("#record-btn").click()
    expect(page.locator("#version-label")).to_contain_text(str(before["version"] + 1))
    changed = case_at(page, base)
    prior = next(claim for claim in before["claims"] if claim["id"] == route)
    current = next(claim for claim in changed["claims"] if claim["id"] == route)
    assert len(current["events"]) == len(prior["events"]) + 1
    assert current["events"][-1]["reply"] == output.read_text(encoding="utf-8")
    page.locator("#ack-btn").click()
    expect(page.locator("#version-label")).to_contain_text(str(before["version"] + 2))
    after = case_at(page, base)
    filed = next(claim for claim in after["claims"] if claim["id"] == route)
    assert filed["events"][-1]["kind"] == "receipt"
    assert filed["events"][-1]["submission"] == filed["events"][-2]["reference"]
    other_before = next(claim for claim in before["claims"] if claim["id"] != route)
    other_after = next(claim for claim in after["claims"] if claim["id"] != route)
    assert other_after["events"] == other_before["events"]
    return after


with ExitStack() as stack:
    tmp = stack.enter_context(tempfile.TemporaryDirectory())
    playwright = stack.enter_context(sync_playwright())
    external = os.environ.get("HAQDAAR_TEST_URL")
    if external:
        url = external.rstrip("/")
    else:
        server = stack.enter_context(subprocess.Popen(
            ["node", "server.mjs"], env={**os.environ, "PORT": "0"},
            stdout=subprocess.PIPE, text=True
        ))
        stack.callback(server.terminate)
        url = server.stdout.readline().strip()
    browser = playwright.chromium.launch(headless=True)
    stack.callback(browser.close)

    page = browser.new_page(viewport={"width": 1280, "height": 900})
    page.set_default_timeout(12000)
    landed = page.goto(url + "/workspace")
    assert landed.ok
    if external:
        assert landed.headers["x-haqdaar-release"] == os.environ["HAQDAAR_EXPECTED_SHA"]
    page.locator("#start-btn").click()
    page.locator("#cb-sbi-death").wait_for()
    initial = case_at(page, url)
    sbi, lic = initial["claims"]
    assert [sbi["id"], lic["id"]] == ["sbi", "lic"]
    assert [item["status"] for item in sbi["items"]] == ["supplied", "missing", "clarify", "ready"]
    assert [item["status"] for item in lic["items"]] == ["ready", "missing", "missing", "clarify"]
    assert lic["events"] == []
    assert sbi["items"][0]["revision"] == lic["items"][0]["revision"] == "death-india-v1"
    assert page.request.get(url + "/api/source/death-india-v1").ok
    assert page.locator('input[type="file"]').count() == 0

    independent = browser.new_page()
    independent.goto(url + "/workspace")
    independent.locator("#start-btn").click()
    independent.locator("#cb-sbi-death").wait_for()
    independent_original = case_at(independent, url)

    after_sbi = review_and_submit(
        page, url, "sbi", ["death", "form", "authority", "identity"], initial, tmp, "Revision: identity-v1"
    )
    page.locator("#tab-1").click()
    page.locator("#cb-lic-death").wait_for()
    expect(page.locator("#claim-panel")).to_contain_text("Form 3783A may be used")
    assert after_sbi["claims"][1]["events"] == []
    review_and_submit(page, url, "lic", ["death", "form", "bond", "authority"], after_sbi, tmp, "Form 3783A")
    assert case_at(independent, url) == independent_original

    lic_tab = page.get_by_role("tab",name="Life Insurance Corporation of India (LIC)",exact=False)
    for width in [320, 390]:
        page.set_viewport_size({"width": width, "height": 844})
        assert lic_tab.evaluate("(el) => el.getBoundingClientRect().right <= innerWidth && el.scrollWidth <= el.clientWidth")
    lic_tab.focus()
    page.keyboard.press("Home")
    expect(page.locator("#tab-0")).to_be_focused()
    page.keyboard.press("End")
    expect(lic_tab).to_be_focused()

    if external:
        jar = page.context.cookies()
        session = next(cookie for cookie in jar if cookie["name"]=="__Secure-haqdaar")
        assert session["secure"] and session["httpOnly"] and session["sameSite"]=="Strict"
        bad = page.request.post(url + "/api/start", headers={"Origin":"https://foreign.example.invalid"}, data={})
        assert bad.status == 403
    print("SBI and LIC: exact downloads, lost-response retries, linked receipts, two-session isolation and phone/keyboard checks passed.")
