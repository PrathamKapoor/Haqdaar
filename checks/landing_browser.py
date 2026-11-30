"""Landing story, previews, Grainient fallbacks, benchmark labels and the four-step workbench flow,
against the real local server: pointer and keyboard, 320/390/1440 px and a 200% zoom width."""
import os
import subprocess
import tempfile
from pathlib import Path
from playwright.sync_api import expect, sync_playwright


def no_overflow(page):
    return page.evaluate("document.documentElement.scrollWidth <= document.documentElement.clientWidth")


def step_title(page):
    return page.locator("#flow-title").inner_text()


with subprocess.Popen(
    ["node", "server.mjs"], env={**os.environ, "PORT": "0"}, stdout=subprocess.PIPE, text=True
) as server, sync_playwright() as playwright, tempfile.TemporaryDirectory() as tmp:
    try:
        url = server.stdout.readline().strip()
        browser = playwright.chromium.launch()
        errors = []

        # Landing: story order, CTA, benchmark labels, previews and Grainient.
        page = browser.new_page(viewport={"width": 1440, "height": 900})
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(url + "/")
        expect(page.get_by_role("heading", level=1)).to_have_text("Know what to send next.")
        order = page.evaluate("[...document.querySelectorAll('main > section')].map(s => s.id)")
        assert order == ["why", "problem", "moment", "how-it-works", "proof", "start"], order
        expect(page.locator("#why .stat-row")).to_contain_text("₹1.84 lakh cr")
        assert page.locator("#why .sources li").count() == 5
        for link in page.locator("#why sup a").all():
            assert page.locator(link.get_attribute("href")).count() == 1
        expect(page.locator("#proof .chart")).to_contain_text("Synthetic benchmark · authored labels")
        expect(page.locator("#proof .chart")).to_contain_text("Haqdaar 12 of 12")
        assert no_overflow(page)

        page.locator("#previews").scroll_into_view_if_needed()
        expect(page.locator(".pv-pos")).to_have_text("2 of 3 · Evidence preview")
        nxt = page.get_by_role("button", name="Next: LIC request")
        nxt.click()
        expect(page.locator(".pv-pos")).to_have_text("3 of 3 · LIC request")
        expect(page.locator("#pv-lic")).to_be_visible()
        expect(page.locator("#pv-evidence")).to_be_hidden()
        page.get_by_role("button", name="Previous: Evidence preview").focus()
        page.keyboard.press("ArrowLeft")
        expect(page.locator(".pv-pos")).to_have_text("2 of 3 · Evidence preview")
        page.keyboard.press("ArrowLeft")
        expect(page.locator(".pv-pos")).to_have_text("1 of 3 · SBI request")
        stage = page.locator("#previews").bounding_box()
        assert 380 <= stage["height"] <= 560, stage
        page.wait_for_function("document.querySelector('[data-grainient]').dataset.renderer === 'webgl'", timeout=8000)

        page.evaluate("window.scrollTo(0, 0)")
        expect(page.locator(".hero-collapse")).to_have_attribute("data-open", "true")
        page.wait_for_timeout(700)
        page.locator(".hero-actions").get_by_role("link", name="Open sample case").click()
        expect(page).to_have_url(url + "/workspace")
        page.locator("#cb-sbi-death").wait_for()
        page.get_by_role("navigation", name="Workspace").get_by_role("link", name="Haqdaar home").click()
        expect(page).to_have_url(url + "/")
        page.close()

        # Fallbacks: reduced motion and missing WebGL2 keep the static background and working previews.
        calm = browser.new_context(viewport={"width": 1280, "height": 900}, reduced_motion="reduce").new_page()
        calm.goto(url + "/")
        calm.locator("#previews").scroll_into_view_if_needed()
        calm.wait_for_timeout(1500)
        assert calm.evaluate("!document.querySelector('[data-grainient] canvas')")
        assert calm.evaluate("getComputedStyle(document.querySelector('.stage-bg')).backgroundImage.includes('gradient')")
        calm.get_by_role("button", name="Next: LIC request").click()
        expect(calm.locator(".pv-pos")).to_have_text("3 of 3 · LIC request")
        nogl = browser.new_page(viewport={"width": 1280, "height": 900})
        nogl.add_init_script("const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, o) { return t === 'webgl2' ? null : g.call(this, t, o); };")
        nogl.on("pageerror", lambda e: errors.append(str(e)))
        nogl.goto(url + "/")
        nogl.locator("#previews").scroll_into_view_if_needed()
        nogl.wait_for_timeout(1500)
        assert nogl.evaluate("!document.querySelector('[data-grainient] canvas') && !document.querySelector('[data-grainient]').dataset.renderer")
        expect(nogl.locator(".pv-pos")).to_have_text("2 of 3 · Evidence preview")

        # Widths, including 720 px (1440 at 200% zoom).
        for width in (320, 390, 720):
            phone = browser.new_page(viewport={"width": width, "height": 844})
            phone.on("pageerror", lambda e: errors.append(str(e)))
            phone.goto(url + "/")
            phone.evaluate("window.scrollTo(0, document.body.scrollHeight)")
            phone.wait_for_timeout(500)
            assert no_overflow(phone), ("landing", width)
            box = phone.locator(".pv-viewport").bounding_box()
            assert box["x"] >= 0 and box["x"] + box["width"] <= width, ("preview", width, box)
            for n in range(1, 5):
                expect(phone.locator(f"#step-{n} h3")).to_be_visible()
            phone.goto(url + "/workspace?sample=1&claim=lic")
            phone.locator("#cb-lic-death").wait_for()
            assert no_overflow(phone), ("workspace", width)
            lic = phone.get_by_role("tab", name="Life Insurance Corporation of India (LIC)", exact=False)
            assert lic.evaluate("(el) => el.getBoundingClientRect().right <= innerWidth && el.scrollWidth <= el.clientWidth")
            label = phone.locator("label[for='cb-lic-death']")
            assert label.evaluate("(el) => el.getBoundingClientRect().right <= innerWidth && parseFloat(getComputedStyle(el).fontSize) >= 16")
            phone.close()

        # Four-step flow from a fresh session, pointer first.
        ctx = browser.new_context(viewport={"width": 1280, "height": 900}, accept_downloads=True)
        flow = ctx.new_page()
        flow.on("pageerror", lambda e: errors.append(str(e)))
        flow.goto(url + "/workspace?sample=1")
        flow.locator("#cb-sbi-death").wait_for()
        assert step_title(flow) == "Choose a claim"
        expect(flow.locator("#flow-next")).to_have_text("Review SBI request")
        flow.locator("#flow-next").click()
        assert step_title(flow) == "Check what’s needed"
        expect(flow.locator("#step-h-2-sbi")).to_be_focused()
        expect(flow.locator('#flow-step-2')).to_have_attribute("aria-current", "step")
        flow.locator("#flow-next").click()
        assert step_title(flow) == "Review and download the reply"
        expect(flow.locator("#step-h-3-sbi")).to_be_focused()
        flow.locator("#flow-next").click()  # Prepare reply
        expect(flow.locator("#download-link")).to_be_visible()
        with flow.expect_download() as download:
            flow.locator("#download-link").click()
        saved = Path(tmp) / "sbi.txt"
        download.value.save_as(saved)
        assert "State Bank of India" in saved.read_text(encoding="utf-8")
        flow.locator("#reviewed-sbi").check()
        expect(flow.locator("#flow-next")).to_have_text("Continue to logging")
        flow.locator("#flow-next").click()
        assert step_title(flow) == "Log the simulated submission and receipt"
        expect(flow.locator("#flow-next")).to_have_text("Record simulated submission")
        flow.locator("#flow-next").click()
        expect(flow.locator(".record-status")).to_contain_text("Receipt pending")
        flow.locator("#flow-next").click()
        expect(flow.locator(".record-status")).to_contain_text("receipt are recorded")
        expect(flow.locator("#flow-next")).to_have_text("Switch to LIC")
        expect(flow.locator(".timeline")).to_contain_text("Simulated receipt from SBI")

        # Switching institutions updates progress; LIC history stays empty.
        flow.locator("#flow-next").click()
        expect(flow.get_by_role("tab", name="Life Insurance Corporation of India (LIC)", exact=False)).to_have_attribute("aria-selected", "true")
        assert step_title(flow) == "Check what’s needed"
        expect(flow.locator(".timeline")).to_contain_text("No submission recorded for LIC yet")
        expect(flow.locator("#det-lic-death")).to_be_attached()
        flow.locator("#det-lic-death summary").click()
        expect(flow.locator("#det-lic-death")).to_contain_text("Recorded submissions containing this item: none")
        expect(flow.locator("label[for='cb-lic-death']").locator("xpath=../..")).to_contain_text("sent to SBI")

        # Keyboard: Back restores the previous step with focus on its heading.
        flow.locator("#flow-back").focus()
        flow.keyboard.press("Enter")
        assert step_title(flow) == "Choose a claim"
        flow.locator("#flow-next").focus()
        flow.keyboard.press("Enter")
        expect(flow.locator("#step-h-2-lic")).to_be_focused()
        flow.keyboard.press("Shift+Tab")
        assert flow.evaluate("document.activeElement !== document.body")

        assert not errors, errors
        print("Landing story, preview controls, Grainient render and fallbacks, benchmark labels, 320/390/720/1440 px, four-step flow by pointer and keyboard, download and SBI/LIC history isolation passed.")
        browser.close()
    finally:
        server.terminate()
