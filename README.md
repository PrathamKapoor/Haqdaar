# Haqdaar
Run the synthetic Rao family case locally with Node.js 24.19.0. No application package installation or credentials are required.

    node --test contract.test.mjs
    node server.mjs

Open http://127.0.0.1:4173 and start the synthetic demo. Review each line of the SBI notice, compare its evidence revision with the prior submission and select the items to include. Prepare and download the text reply. Record a simulated submission and receipt. Switch to LIC to see the same family evidence against a different recipient history.

## Execution and retention
The local server keeps up to 128 independent cookie sessions in memory. A session expires after one hour. Expired entries are pruned on API access. Guest state clears on restart. Optional encrypted synthetic workspace storage is explained in operations.md. Reset invalidates the prior session cookie. The service accepts bounded JSON up to 8192 bytes. The bundled source texts and events are fictional. The browser may retain downloaded copies after a reset. Delete downloads directly. The server has no document upload or transfer facility.

## Coverage
The guest walkthrough demonstrates F01 session start/reset, F05 limited source references, F06 two distinct claim plans, F07 destination-specific manifests, F08 structured follow-up reconciliation and F09 selected reply export. Keyboard and phone checks contribute to F12. See contract.md for endpoints and fixture version. Eligibility, official acceptance, payment and adjudication remain with institutions. Source review date and legal effective date are distinct. English fixture only.

The optional synthetic workspace exercises scoped invitations, manual leads, fixture OCR and corrections, receipt-independent sandbox review, recipient disclosure, and local recovery. See delivery.md for remaining acceptance. The current built-in requirements are excerpts in scope, with manual verification needed for a new route, amended policy or disputed authority. This prototype cannot store a real estate case.

## Release gates
The program binds to IPv4 loopback. PORT overrides 4173. Close the process to clear its runtime. There is no production profile, restore guarantee, AWS deployment or live institutional endpoint. Before public demonstration, verify hosting authority, account eligibility, TLS, quotas, cold entry and rollback on the candidate SHA. Institutional agreements, access controls, retention/restore and independent review precede any real-data operation.

Techfest lists an AWS Free Tier prototype, idea brief, build summary, code repository and video under three minutes. The local application and walkthrough are development evidence. The team leader controls publication and submission. [Official competition page](https://techfest.org/competitions/aws)

## Synthetic research checks
Run `node benchmark.mjs` for the 16 labeled regression scenarios. The output shows exact expected state, reconciliation output and a document-type checklist comparator. These are authored software checks. Independent label adjudication, human performance against official instructions, measured duplicate work and timed preparation remain pending.

Run `node ocr.mjs` to inspect the bundled original English training image. If Tesseract is installed outside PATH, set TESSERACT_BIN to its executable path. A successful read returns page, SHA-256, literal words, pixel rectangles and provider confidence awaiting review. A missing executable returns manual review. The adapter takes only the approved local fixture. The server exposes that fixture to demo sessions at /api/source/death-v1. No provider binary, language pack, dependency code or government form is redistributed. Tested locally with Tesseract 5.4.0.20240606 and eng. [Tesseract project and license](https://github.com/tesseract-ocr/tesseract)


The [local judge brief](judge.md), [acceptance matrix](delivery.md), and [operations guide](operations.md) list launch and verification commands.

The default India judge case uses SBI and LIC. The older California case is kept separate for existing persisted workspaces. Run node benchmark-india.mjs for the India v2 benchmark and node benchmark.mjs for the preserved historical v1 benchmark.
