D-001: Establish a local synthetic contract baseline
Date / phase / commit: 2026-11-29, contract, 86a348a
Context: Workspace initially empty. F01-F14 accepted as overall scope.
Decision: Pin v1 API shapes and two example routes before assigning isolated work.
Why: A repeated request to SBI and a California claim with no submission exercise recipient scoping.
Alternatives considered: Bank of Canada comparison. California publishes heir-specific filing instructions.
Consequences: Effective dates and full route coverage require further review. Keep worker evidence private.
Files: contract.md, decisions.md, flow.md, handoff.md, .gitignore
D-002: Run synthetic claim reconciliation on loopback with isolated sessions
Date / phase / commit: 2026-11-29, vertical slice, uncommitted
Context: First browser journey requires recipient-specific provenance and a reviewable export.
Decision: Add domain.mjs createCase, snapshot and act with exact revision IDs, subject/type matching, recipient manifests, version guards and replay keys. Add server.mjs local JSON service, 8 KiB body limit, expiring cookie sessions and fixed static file allowlist. Add the dedicated client and tests.
Why: Static documents alone cannot exercise retries, isolation or stale versions. Four Node tests passed before the session expiration addition.
Alternatives considered: Persistent database deferred until membership and restoration are implemented.
Consequences: Demo state expires and process restarts discard it. Local synthetic use only.
Files: domain.mjs, server.mjs, public/index.html, public/app.js, public/style.css, contract.test.mjs, README.md, decisions.md, flow.md, handoff.md
D-003: Exercise conflict and provenance with a deterministic research fixture
Date / phase / commit: 2026-11-29, vertical slice, uncommitted
Context: Literature review prioritizes correct next actions and appropriate abstention.
Decision: Factor reconcile() and add benchmark.mjs with 16 authored cases. Expose a single original training image behind the demo session and use bounded local OCR in ocr.mjs.
Why: Actual English OCR yielded the expected fictitious name. A missing provider yielded manual review. Labels exercise old revisions, wrong subjects, ambiguous and disputed assertions.
Alternatives considered: Live cloud OCR requires account and service verification. Local fixed image bounds input and supports repeatable measurement.
Consequences: Fixture-only extraction cannot establish accuracy on claimant uploads. Provider output never creates a reviewed fact.
Files: fixtures/death-v1.png, ocr.mjs, domain.mjs, benchmark.mjs, server.mjs, README.md, decisions.md, flow.md, handoff.md
D-004: Record exact reply text and prepare a private AWS fixture probe
Date / phase / commit: 2026-11-29, local integration, uncommitted
Context: The review found that a refreshed client could lose its original retry payload and UI language encouraged live handoff of synthetic documents.
Decision: Integrate the reviewed reply client with persistent retry inputs, row-level evidence and explicit simulation language. Record item answers and prior references. Provide an isolated private processing template, operational notes and repeatable browser check.
Why: The AWS session is expired. Processing behavior can be verified locally without exposing a public service or collecting real data.
Alternatives considered: A public endpoint with an in-memory multi-instance store could lose visitor state. Public infrastructure remains pending.
Consequences: Synthetic probe and demo URL have distinct release gates. Benchmark labels await independent adjudication.
Symptom: Pending retry became unavailable after reload when prepared reply state disappeared.
Root cause: Original client enabled the retry button only when ephemeral reply state existed.
Regression test: checks/browser.py covers normal review and receipt; lost-response reload also verified without duplicate submission.
Files: infra/probe.yaml, infra/handler.mjs, operations.md, checks/browser.py, contract.md, domain.mjs, contract.test.mjs, public/app.js, public/index.html, decisions.md, flow.md, handoff.md
