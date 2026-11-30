# Haqdaar local judge package

## Idea brief
Families handling assets after a death often receive repeated requests without a reliable record of what each institution already received. Haqdaar links each follow-up item to the exact request wording, evidence revision, previous submission and applicable source. The synthetic Rao case lets judges see this decision in one SBI follow-up, then check the LIC claim for the same family separately.

## Launch
Install Node.js 24.19.0. Run `node server.mjs` and open http://127.0.0.1:4173. Choose **Open sample case** on the landing page, or **Start guided walkthrough**. The workspace shows one claim at a time with four guided steps and a single next action. The workspace itself is at http://127.0.0.1:4173/workspace, where **Start synthetic demo** remains available. No keys or network access are needed for the application walkthrough. See [README](README.md) for verification commands and [delivery board](delivery.md) for feature evidence.

Optional **Start synthetic workspace (owner)** opens leads, invite management, fixture OCR review, corrections, sandbox disclosure and local recovery. Use another browser context for a helper, partner or administrator. Keep the judge on the default guest journey.

## Walkthrough
1. Expand the first SBI request. It cites the death record revision and the previous exact submission.
2. Compare the missing signed form and the authority item that needs clarification. Open their citations. RBI Annex V and SBI Annex I-A are separately labeled.
3. Select items, prepare the itemized draft and preview it. Download the local text, confirm review and record the simulated submission and receipt.
4. Switch to LIC. The corresponding death record is ready for review there because SBI's submission does not populate the LIC timeline.

## Architecture
The loopback HTTP server checks session and case scope before file access or mutation. The domain layer classifies immutable evidence revisions against one recipient's manifest and pins policy versions. The workspace layer owns synthetic membership, corrections, disclosure and retention. Local OCR runs only on two bundled fixtures. Optional persistent state uses authenticated encryption and atomic replacement. Installed browser tools run locally and build the visual evidence package.

## Measured scope
The automated benchmark is a synthetic regression set, with IDs R01–R16 and a category-only comparator. It tests action-label agreement. It does not measure family effort, successful claims, elapsed institution time or changes in payments. See [benchmark method](benchmark-data/README.md).

The AWS URL field is pending. This package contains a local build and no institutional filing or external notification. Live partners, real documents, production identity and institutional approvals require separate work and authorization.

The [verification report](verification.md) records the exact runnable candidate and the observed 27.72-second video. The local judge archive packages the source, recording, a synthetic reply, desktop and phone screenshots, and checksums.

## India source and form basis
The fixture represents a fictitious regular-life LIC policy in force, with risk starting on 2 April 2020 and death on 19 November 2026. There was no revival or reinstatement. LIC permits the optional 3783A form for the example. LIC independently checks entitlement and may request more documents. The servicing branch, rather than the bank, reviews the insurance claim.

The shared source is a fictitious certified death-register extract. It appears in an earlier SBI submission and remains available to consider for LIC. The original policy document and any assignment are separate items. Open the source, form citation, and independent timeline in the demonstration. [LIC download forms](https://www.licindia.in/en/web/guest/download-forms) · [LIC official Form 3783A](https://www.licindia.in/documents/d/guest/3783-a-) · [LIC claim requirements](https://www.licindia.in/en/web/guest/claims-settlement-requirements)
