"""Record a local, synthetic judge walkthrough and verify the encoded runtime."""
import os
import re
import subprocess
import sys
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

out = Path(sys.argv[1]).resolve()
ffmpeg = Path(sys.argv[2]).resolve()
out.mkdir(parents=True, exist_ok=True)

with subprocess.Popen(
    ["node", "server.mjs"], env={**os.environ, "PORT": "0"},
    stdout=subprocess.PIPE, text=True
) as server, sync_playwright() as playwright:
    try:
        url = server.stdout.readline().strip()
        browser = playwright.chromium.launch()
        context = browser.new_context(
            viewport={"width": 1120, "height": 850},
            record_video_dir=out, record_video_size={"width": 1120, "height": 850}
        )
        page = context.new_page()
        page.goto(url + "/workspace")
        page.wait_for_timeout(2200)
        page.locator("#start-btn").click()
        page.locator("#det-sbi-death summary").click()
        page.locator("#det-sbi-death").scroll_into_view_if_needed()
        page.wait_for_timeout(2700)
        page.locator("#det-sbi-form summary").click()
        page.locator("#det-sbi-authority summary").click()
        page.locator("#det-sbi-authority").scroll_into_view_if_needed()
        page.screenshot(path=out / "sbi-evidence.png", full_page=True)
        page.wait_for_timeout(3000)
        for id_ in ["death", "form", "authority", "identity"]:
            page.locator(f"#cb-sbi-{id_}").check()
        page.locator("#prepare-btn").click()
        page.locator("#reply-preview-sbi-s").press("Enter")
        expect(page.locator("#reply-preview-sbi")).to_have_attribute("open", "")
        page.locator("#reply-preview-sbi").evaluate("(el) => el.scrollIntoView({block: 'center'})")
        page.wait_for_timeout(3500)
        with page.expect_download() as event:
            page.locator("#download-link").click()
        event.value.save_as(out / "synthetic-reply.txt")
        expect(page.locator("#reviewed-sbi")).to_be_visible()
        page.locator("#reviewed-sbi").check()
        page.locator("#record-btn").click()
        page.wait_for_function("document.querySelector('#version-label').textContent.includes('2')")
        page.wait_for_timeout(2400)
        page.locator("#ack-btn").click()
        page.wait_for_function("document.querySelector('#version-label').textContent.includes('3')")
        page.locator("#timeline-title").scroll_into_view_if_needed()
        page.wait_for_timeout(3200)
        page.locator("#tab-1").click()
        page.locator("#det-lic-death summary").click()
        page.locator("#det-lic-death").scroll_into_view_if_needed()
        page.wait_for_timeout(3200)
        page.locator("#det-lic-form summary").click()
        page.locator("#det-lic-bond summary").click()
        page.locator("#det-lic-authority summary").click()
        page.locator("#det-lic-bond").evaluate("(el) => el.scrollIntoView({block:'center'})")
        page.wait_for_timeout(3000)
        page.set_viewport_size({"width": 390, "height": 844})
        page.screenshot(path=out / "lic-phone.png", full_page=True)
        recording = page.video
        context.close()
        video = out / "haqdaar-local-demo.webm"
        recording.save_as(video)
        original = Path(recording.path())
        if original != video:
            original.unlink()
        browser.close()
    finally:
        server.terminate()

probe = subprocess.run([str(ffmpeg), "-i", str(video)], capture_output=True, text=True)
duration = re.search(r"Duration: (\d+):(\d+):(\d+\.\d+)", probe.stderr)
assert duration and "Video: vp8" in probe.stderr, probe.stderr
hours, minutes, seconds = map(float, duration.groups())
runtime = hours * 3600 + minutes * 60 + seconds
assert 5 < runtime < 180
# Decode a real frame close to the end to verify the stream can be played.
frame = out / "verified-final-frame.png"
subprocess.run([str(ffmpeg), "-y", "-ss", str(runtime - 3), "-i", str(video), "-frames:v", "1", "-c:v", "png", str(frame)],
               check=True, capture_output=True)
assert frame.stat().st_size > 500
print(f"Verified VP8 WebM, {runtime:.2f} seconds, decoded final frame.")
