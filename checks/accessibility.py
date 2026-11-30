"""Keyboard, accessibility semantics and responsive checks using Chromium."""
import os
import subprocess
from playwright.sync_api import expect, sync_playwright

with subprocess.Popen(
    ["node", "server.mjs"], env={**os.environ, "PORT": "0"},
    stdout=subprocess.PIPE, text=True
) as server, sync_playwright() as playwright:
    try:
        url = server.stdout.readline().strip()
        browser = playwright.chromium.launch()
        page = browser.new_page(viewport={"width": 390, "height": 844})
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(url + "/workspace")
        for _ in range(20):
            page.keyboard.press("Tab")
            if page.locator("#start-btn").evaluate("(el) => document.activeElement === el"):
                break
        expect(page.locator("#start-btn")).to_be_focused()
        page.keyboard.press("Enter")
        tabs = page.get_by_role("tablist", name="Claims")
        sbi = tabs.get_by_role("tab", name="State Bank of India", exact=False)
        lic = tabs.get_by_role("tab", name="Life Insurance Corporation of India (LIC)", exact=False)
        expect(sbi).to_have_attribute("aria-selected", "true")
        for width, expected in [(320, "vertical"), (390, "vertical"), (1280, "horizontal")]:
            page.set_viewport_size({"width": width, "height": 880})
            expect(tabs).to_have_attribute("aria-orientation", expected)
            assert tabs.evaluate("(e) => e.scrollWidth <= e.clientWidth")
            assert lic.evaluate("(e) => e.getBoundingClientRect().right <= innerWidth")
        for _ in range(20):
            page.keyboard.press("Tab")
            if sbi.evaluate("(el) => document.activeElement === el"):
                break
        expect(sbi).to_be_focused()
        page.keyboard.press("End")
        expect(lic).to_be_focused()
        expect(lic).to_have_attribute("aria-selected", "true")
        expect(page.get_by_role("tabpanel", name="Life Insurance Corporation of India (LIC)", exact=False)).to_be_visible()
        page.keyboard.press("Home")
        expect(sbi).to_be_focused()
        expect(sbi).to_have_attribute("aria-selected", "true")
        page.locator("#det-sbi-death summary").press("Enter")
        expect(page.locator("#det-sbi-death")).to_have_attribute("open", "")
        expect(page.get_by_role("link", name="Open protected original (PNG)", exact=False)).to_be_visible()
        tree = tabs.aria_snapshot()
        assert "State Bank of India" in tree and "Life Insurance Corporation of India (LIC)" in tree
        assert not errors, errors
        print("Chromium keyboard tabs, focus, accessible names, evidence link and layout passed at 320, 390 and 1280 px.")
        browser.close()
    finally:
        server.terminate()
