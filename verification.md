# Local verification

## Candidate
The executable candidate is 11f3e5a9b0774972a0cab4be217c4fea6e368557. Checks below ran in a fresh local clone of that commit. The package may include a later documentation checkpoint with identical executable code. The published private main remained c64737ddb6fa765c28c07dd6ab11d779859889fd.

## Observed checks

|Command|Result|
|---|---|
|node --test contract.test.mjs policies.test.mjs workspace.test.mjs|11 passed, zero failures. Includes scope denial and revocation, wrong-subject and duplicate evidence, request amendment, disclosure withdrawal, retirement, isolated encrypted backup restore and stale-policy draft rejection.|
|node benchmark.mjs|16/16 on authored labels, compared with 6/16 using the document-type checklist. The earlier baseline reproduced the same 16-case denominator.|
|python checks/browser.py|Passed exact synthetic reply download, lost-response replay, a single extra submission, receipt, separate California history and phone layout.|
|python checks/accessibility.py|Passed keyboard-start, tab selection and focus, accessible names, protected evidence navigation and layout at 320, 390 and 1280 px.|
|python checks/accessibility_feedback.py|Passed reviewed print gating and error, amendment, submission and receipt feedback. Sampled light-theme tab and status badge contrast ranged from 7.09 to 15.90.|
|python checks/workspace_browser.py|Passed owner onboarding, notice lead, helper invite, direct original denial, manual OCR, correction, revocation, export and deletion.|
|node ocr.mjs and extractFixture adapter probes|The approved English image returned words and source rectangles for review. The blurred image and a missing executable returned manual review.|
|python checks/record_demo.py OUTPUT FFMPEG|Encoded a 22.76-second 1120 × 850 VP8 WebM. FFmpeg decoded a late frame and Chromium played it to completion.|

The storage test copied an authenticated encrypted state file to an isolated second path and opened it in a fresh process. A wrong key failed authentication. Restoring an earlier policy stamp advanced the case version, preserving the submission history and rejecting a stale draft. Deletion persisted on restart. This test models local synthetic recovery.

## Source evidence
RBI commercial-bank directions section E paragraphs 282–286 establish the April 2026 section applicability and the registered-nominee conditions. These include identity and death verification, known court restraints, written trustee disclosure, and the signed Annex V form, death certificate and officially valid identity/address document. The special rule excludes government savings schemes. [RBI primary directions](https://www.rbi.org.in/Scripts/BS_ViewMasDirections.aspx?id=13140)

SBI's own settlement page gives 16 December 2025 for its revised procedure. Its listed nominee form is Annex I-A. Different labels are preserved in the approved example. Disputed authority or conflicting instructions require manual review. [SBI deceased settlement](https://sbi.bank.in/web/personal-banking/information-services/deceased-settlement)

California's heir instructions identify the signatory on page 1 and the death certificate on page 3. Authority documentation depends on estate circumstances. The footer's date, 5 May 2022, is a revision date. The example pack has an unknown legal effective date. [California State Controller heir instructions](https://www.sco.ca.gov/Files-UPD/02fClaimFilingHeirInstructions.pdf)

## Review scope
Eleven runtime tests and the browser observations establish behavior on the local synthetic candidate. The date and scope distinctions were also reviewed against supplied source extracts. Separate primary-source signoff remains pending. All 16 labels are authored. The independent blind review returned no usable labels, leaving 0 independently labeled and 16 unadjudicated. This is a fixture regression benchmark. User effort, false submissions and claim outcomes need a separate study.

Automated browser checks are separate from screen-reader speech validation. The current environment exposed a headless Chromium runner. A real assistive technology walkthrough with verified speech output, reviewed translations, and broader document quality and format fixtures remain open.

A production service requires approved identity, retention and authority controls. Live registry, issuer and institution adapters require authorized access and acceptance tests. The local judge package leaves the AWS URL pending.
