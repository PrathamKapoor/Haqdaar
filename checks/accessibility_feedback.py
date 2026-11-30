import os
import subprocess
from playwright.sync_api import expect, sync_playwright

with subprocess.Popen(["node","server.mjs"],env={**os.environ,"PORT":"0"},stdout=subprocess.PIPE,text=True) as server, sync_playwright() as p:
    try:
        url=server.stdout.readline().strip()
        browser=p.chromium.launch()
        page=browser.new_page(viewport={"width":320,"height":844})
        page.add_init_script("window.print = () => { window.__printed = document.querySelector('.print-only')?.innerText; };")
        page.goto(url + "/workspace")
        page.locator("#join-code").fill("invalid")
        page.locator("#join-btn").click()
        expect(page.get_by_role("alert").first).to_contain_text("not accepted")
        page.locator("#start-btn").click()
        expect(page.locator("#claim-panel")).to_be_visible()
        contrast=page.locator("#tab-0, #tab-1, #claim-panel .badge").evaluate_all(r"""elements => elements.map(el => {
            const colors = x => x.match(/[\d.]+/g).slice(0,3).map(Number);
            const luminance = rgb => rgb.map(x=>x/255).map(x=>x<=0.04045?x/12.92:((x+0.055)/1.055)**2.4)
                .reduce((sum,v,i)=>sum+v*[0.2126,0.7152,0.0722][i],0);
            const color = getComputedStyle(el).color;
            let bg = getComputedStyle(el).backgroundColor;
            let parent = el.parentElement;
            while(bg === 'rgba(0, 0, 0, 0)' && parent) {
                bg=getComputedStyle(parent).backgroundColor;
                parent=parent.parentElement;
            }
            const values=[luminance(colors(color)),luminance(colors(bg))].sort((a,b)=>a-b);
            return [el.innerText,(values[1]+.05)/(values[0]+.05)];
        })""")
        assert contrast and all(ratio >= 4.5 for _,ratio in contrast), contrast
        print("320 px selected tab and badge contrast ratios:", [round(ratio,2) for _,ratio in contrast])
        page.locator("#prepare-btn").click()
        page.locator("#reply-preview-sbi-s").press("Enter")
        expect(page.locator("#print-sbi")).to_be_disabled()
        page.locator("#reviewed-sbi").check()
        page.locator("#print-sbi").click()
        assert "FICTITIOUS" in page.evaluate("window.__printed")
        assert "State Bank of India" in page.evaluate("window.__printed")
        page.locator("#record-btn").click()
        expect(page.locator("#announcer")).to_contain_text("submission", ignore_case=True)
        page.locator("#ack-btn").click()
        expect(page.locator("#announcer")).to_contain_text("receipt", ignore_case=True)
        workspace=browser.new_page()
        workspace.goto(url + "/workspace")
        workspace.locator("#ws-start-btn").click()
        workspace.locator("#ws-amend-btn").click()
        expect(workspace.locator("#announcer")).to_contain_text("amendment recorded", ignore_case=True)
        print("Chromium reviewed print, invite error and live request, submission and receipt messages passed.")
        browser.close()
    finally:
        server.terminate()
