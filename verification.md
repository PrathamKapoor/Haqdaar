# India release verification

## Candidate
The exact executable candidate is 38d74d86fd8923ab1d34d55fabb5a44d266f8774. Its runtime artifact SHA-256 is 4ca9ba1bf39413bd7b5520b1c0f4b54bd8ef8128f3991558e6498c8be9981f5b. The artifact contains the Node entry point, its local modules, browser assets and three approved fixture images. The existing GitHub main remains ab34c64c78485ce86fd9410c4f3f778d0243a0c6.

## Observed checks on a clean checkout
|Command|Observed result|
|---|---|
|node --test contract.test.mjs policies.test.mjs workspace.test.mjs india.test.mjs|16 passed. Includes older encrypted state, exact legacy receipt preservation, certified-source eligibility, stale drafts and the public Host, Origin and Secure-cookie boundary.|
|node benchmark-india.mjs|12/12 authored reconciliation labels and 6/12 for a type-only checklist.|
|node benchmark.mjs|Historical v1 16/16 and 6/16 reproduced with the preserved inputs and labels.|
|python checks/browser.py|SBI and LIC both passed independent reviewed downloads, response-loss retries and simulated receipts, with two independently scoped browser sessions.|
|python checks/accessibility.py|The full LIC tab label, keyboard focus, roles and navigation passed at 320, 390 and 1280 pixels.|
|python checks/accessibility_feedback.py|Reviewed printing and live feedback passed. Sampled tab and badge contrast was 7.09–15.90.|
|python checks/workspace_browser.py|Passed approved source access denial, manual OCR review, wrong-subject correction, revocation, export and deletion.|
|node ocr.mjs|The certified-extract fixture produced 22 words for review with local Tesseract. A genuinely missing executable returned manual review.|
|python checks/record_demo.py OUTPUT FFMPEG|27.72-second VP8 video at 1120 × 850. FFmpeg decoded a late frame and Chromium completed playback.|

The optional public Origin configuration was verified as a protocol regression. No claim is made about passing those checks through a public proxy. Independent benchmark adjudication remains pending. The benchmark tests synthetic reconciliation decisions and does not measure field claims or outcomes.

## Sources and scope
SBI's nominee-deposit case retains the bank's Annex I-A label and the separate RBI Annex V requirement. Section E of the commercial-bank directions applies from 1 April 2026. SBI describes its revised bank procedure as effective 16 December 2025. Government savings schemes and disputed cases need separate review. [SBI deceased settlement](https://sbi.bank.in/web/personal-banking/information-services/deceased-settlement) · [RBI commercial-bank directions](https://www.rbi.org.in/Scripts/BS_ViewMasDirections.aspx?id=13140)

The LIC example is a synthetic regular-life policy in force, running from 2 April 2020 to 19 November 2026 with no revival. LIC lists Claim Form A 3783 and permits Form 3783A after at least three years from risk. The certified death-register extract and the missing original policy document are separate items. The LIC servicing branch checks capacity, requirements and entitlement independently. LIC's source establishes no legal effective date for the pack. [LIC instructions](https://www.licindia.in/en/web/guest/download-forms) · [LIC Claim Form 3783A](https://www.licindia.in/documents/d/guest/3783-a-) · [LIC claims requirements](https://www.licindia.in/en/web/guest/claims-settlement-requirements)

California remains identifiable in stored legacy fixtures and tests. A previous receipt or submission is never transferred to LIC. The public demonstration collects no real records and sends no claims.

## Existing host readiness
The checksum-verified artifact and Node 24.19.0 were staged in dedicated directories on the existing EC2 instance. No additional AWS infrastructure was created. The systemd unit was installed on disk. The daemon refused to reload because its runtime tmpfs had zero free bytes and requires a 16 MiB safety buffer. Read-only inspection showed the container runtime directory used roughly 381 MiB. The existing web and API containers already reported unhealthy. Their configuration and lifecycle were outside this rollout.

The hostname that resolved to the instance did not respond to the outside HTTPS test. The other discovered hostname resolved elsewhere and presented an untrusted certificate. There was no verified public route to use. The proxy and firewall were preserved, and no alternate public tunnel was created. Future ingress requires a reachable trusted TLS endpoint, a validated proxy change path and a private upstream. The judge URL is pending.

A separate reviewer checked the exact candidate. Three contract cases passed, but its sandbox denied loopback connections, which prevented two protocol cases and the browser pass from running in that lane. The main verification above exercised those checks locally.

The original runtime unpack left its bin directory inaccessible to the service account. Only the dedicated runtime permissions were corrected. A short-lived process running as the dedicated user passed both staged HTTP claim flows, the exact build header, original asset, recipient isolation, retry and receipt linkage, foreign Origin denial, and the host manual OCR fallback. It stopped and the listener closed. The remote wrapper returned a nonzero status after those markers, with a no-such-process error, so this is staged smoke evidence. The managed systemd deployment and rollback drill remain open.
