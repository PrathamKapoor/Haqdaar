D-001: Establish a local synthetic contract baseline
Date / phase / commit: 2026-11-29, contract, 86a348a
Context: Workspace initially empty. F01-F14 accepted as overall scope.
Decision: Pin v1 API shapes and two example routes before assigning isolated work.
Why: A repeated request to SBI and a California claim with no submission exercise recipient scoping.
Alternatives considered: Bank of Canada comparison. California publishes heir-specific filing instructions.
Consequences: Effective dates and full route coverage require further review. Keep worker evidence private.
Files: contract.md, decisions.md, flow.md, handoff.md, .gitignore
D-002: Run synthetic claim reconciliation on loopback with isolated sessions
Date / phase / commit: 2026-11-29, vertical slice, 8c3d3184e55cadbf7fc2ff4c1703ee6d9068cc4d
Context: First browser journey requires recipient-specific provenance and a reviewable export.
Decision: Add domain.mjs createCase, snapshot and act with exact revision IDs, subject/type matching, recipient manifests, version guards and replay keys. Add server.mjs local JSON service, 8 KiB body limit, expiring cookie sessions and fixed static file allowlist. Add the dedicated client and tests.
Why: Static documents alone cannot exercise retries, isolation or stale versions. Four Node tests passed before the session expiration addition.
Alternatives considered: Persistent database deferred until membership and restoration are implemented.
Consequences: Demo state expires and process restarts discard it. Local synthetic use only.
Files: domain.mjs, server.mjs, public/index.html, public/app.js, public/style.css, contract.test.mjs, README.md, decisions.md, flow.md, handoff.md
D-003: Exercise conflict and provenance with a deterministic research fixture
Date / phase / commit: 2026-11-29, vertical slice, 8c3d3184e55cadbf7fc2ff4c1703ee6d9068cc4d
Context: Literature review prioritizes correct next actions and appropriate abstention.
Decision: Factor reconcile() and add benchmark.mjs with 16 authored cases. Expose a single original training image behind the demo session and use bounded local OCR in ocr.mjs.
Why: Actual English OCR yielded the expected fictitious name. A missing provider yielded manual review. Labels exercise old revisions, wrong subjects, ambiguous and disputed assertions.
Alternatives considered: Live cloud OCR requires account and service verification. Local fixed image bounds input and supports repeatable measurement.
Consequences: Fixture-only extraction cannot establish accuracy on claimant uploads. Provider output never creates a reviewed fact.
Files: fixtures/death-v1.png, ocr.mjs, domain.mjs, benchmark.mjs, server.mjs, README.md, decisions.md, flow.md, handoff.md
D-004: Record exact reply text and prepare a private AWS fixture probe
Date / phase / commit: 2026-11-29, local integration, 8c3d3184e55cadbf7fc2ff4c1703ee6d9068cc4d
Context: The review found that a refreshed client could lose its original retry payload and UI language encouraged live handoff of synthetic documents.
Decision: Integrate the reviewed reply client with persistent retry inputs, row-level evidence and explicit simulation language. Record item answers and prior references. Provide an isolated private processing template, operational notes and repeatable browser check.
Why: The AWS session is expired. Processing behavior can be verified locally without exposing a public service or collecting real data.
Alternatives considered: A public endpoint with an in-memory multi-instance store could lose visitor state. Public infrastructure remains pending.
Consequences: Synthetic probe and demo URL have distinct release gates. Benchmark labels await independent adjudication.
Symptom: Pending retry became unavailable after reload when prepared reply state disappeared.
Root cause: Original client enabled the retry button only when ephemeral reply state existed.
Regression test: checks/browser.py covers normal review and receipt; lost-response reload also verified without duplicate submission.
Files: infra/probe.yaml, infra/handler.mjs, operations.md, checks/browser.py, contract.md, domain.mjs, contract.test.mjs, public/app.js, public/index.html, decisions.md, flow.md, handoff.md
D-005: Freeze local vertical-slice evidence and release coverage
Date / phase / commit: 2026-11-29, handoff, e08da4af07d36b1542bb792c06fd29e2500d1fb2
Context: Exact integration SHA was available after the implementation commit.
Decision: Record clean-clone replay and separate every feature's local evidence from the remaining acceptance work in delivery.md.
Why: A deterministic fixture score cannot establish user or institution outcomes.
Alternatives considered: none
Consequences: Later reviews must name a candidate SHA and independent checks.
Files: decisions.md, flow.md, handoff.md, delivery.md
D-006: Reject unknown domain actions and normalize receipt retries
Date / phase / commit: 2026-11-29, candidate review, e08da4af07d36b1542bb792c06fd29e2500d1fb2
Context: Independent inspection found direct domain misuse could create a submission, and an ignored receipt field could make a retry conflict.
Decision: Validate action names and make acknowledgment idempotency signatures bind only claim and action.
Why: HTTP routes were guarded, but domain.mjs is also a public internal API. Regression added for both defects.
Alternatives considered: none
Consequences: Receipt retries may vary by version but cannot create duplicate events for a single key.
Symptom: Unknown action could record a submission. Receipt retry with extra ignored items could conflict.
Root cause: Missing action allowlist and retry signature bound to an unused property.
Regression test: contract.test.mjs, unknown domain actions and replayed receipts remain idempotent.
Files: domain.mjs, contract.test.mjs, public/app.js, README.md, decisions.md, flow.md, handoff.md
D-007: Add scoped local synthetic workspace and isolated recovery
Date / phase / commit: 2026-11-30, non-AWS local work, d2f0ecf8a0fba294cee93a0a078cec1375e6be9e
Context: The guest journey had isolated sessions but no case memberships, mutable follow-up or reproducible recovery.
Decision: Keep guest flow stable and add a workspace with narrow role capabilities, approved fixtures, revision lineage, manual leads, sandbox consent and review. Offer optional authenticated encryption for bounded local state and a checkpoint for low-risk annotations.
Why: The case revision and recipient manifests must remain consistent through retries, access changes and restore. Node regression tests exercise access, lost replies, version changes, receipt isolation and copied storage.
Alternatives considered: Shared unrestricted uploads and a general claim intake were outside the synthetic bounds. Guest remains ephemeral.
Consequences: Real evidence, institution credentials and production retention need separate engineering and validation.
Files: workspace.mjs, state-store.mjs, server.mjs, domain.mjs, ocr.mjs, fixtures/death-low-quality.png, workspace.test.mjs, contract.md, .gitignore, README.md, operations.md, delivery.md, handoff.md, flow.md
D-008: Bind evidence decisions to dated institution passages
Date / phase / commit: 2026-11-30, non-AWS local work, d2f0ecf8a0fba294cee93a0a078cec1375e6be9e
Context: The prior source cards used one general link per institution and no effective date.
Decision: Store two narrow versioned policy packs with exact passage locators. Preserve old synthetic submission policy snapshots and separate section applicability, institution revision and PDF revision.
Why: RBI section E paragraphs 282–286 establish 1 April 2026 and Annex V. SBI's settlement page gives 16 December 2025 and its form says Annex I-A. California's instructions show revision on 5 May 2022.
Alternatives considered: Inferring a California legal effective date from the PDF would be unsupported.
Consequences: Known fixture routes remain separate from real entitlement or filing decisions.
Files: policies.mjs, policies.test.mjs, domain.mjs, delivery.md, judge.md, decisions.md, flow.md, handoff.md
D-009: Repair mobile claim tabs and add local judge evidence
Date / phase / commit: 2026-11-30, non-AWS local work, d2f0ecf8a0fba294cee93a0a078cec1375e6be9e
Context: The California tab label clipped at a 390 px viewport. The baseline had no local recording or blind fixture export.
Decision: Stack tabs on phones, preserve role, focus and orientation, and supply role-aware browser controls. Record the exact judge flow through Chromium. Freeze stable IDs on the original 16 authored scenarios and export input-only fixtures for blind review.
Why: Chromium checks cover tab widths and keyboard navigation. Independent labeling must occur before a reviewer sees expected outcomes.
Alternatives considered: Scrolling the single-row tab left the full label outside the initial viewport.
Consequences: Automated accessibility checks have separate scope from manual screen-reader use.
Symptom: Long institution name was cropped at the right edge of the phone tab strip.
Root cause: Tab minimum widths and nonshrinking content overflowed the horizontal scroll container.
Regression test: checks/accessibility.py checks the tab bounds, accessible orientation and selection at three widths.
Files: public/app.js, public/index.html, public/style.css, checks/accessibility.py, checks/workspace_browser.py, checks/record_demo.py, benchmark.mjs, benchmark-data/, judge.md, delivery.md, decisions.md, flow.md, handoff.md
D-010: Preserve notice lead provenance and check live accessibility feedback
Date / phase / commit: 2026-11-30, local candidate follow-up, bacd7a5b819d8d98f3bb29b48c6cc06819068046
Context: Manual lead creation did not record the approved notice as a separate clue. The source-date note and runtime announcements needed exact checks.
Decision: Add an approved notice lead with unconfirmed status and an explicit possible duplicate marker. Pin the enriched source metadata as policy v3. Test reviewed printing, contrast and live messages.
Why: A lead must remain reviewable without implying identity or registry confirmation. Source dates have different meanings. Browser checks now assert those controlled feedback paths and selected contrast ratios.
Alternatives considered: Auto-merging duplicate leads would remove source provenance.
Consequences: Live registry references and screen-reader speech remain separate gates.
Files: workspace.mjs, workspace.test.mjs, domain.mjs, policies.mjs, public/app.js, checks/workspace_browser.py, checks/accessibility_feedback.py, contract.md, delivery.md, operations.md, decisions.md, flow.md, handoff.md
D-011: Treat stored drafts as stale when an active policy changes
Date / phase / commit: 2026-11-30, local restore verification, 11f3e5a9b0774972a0cab4be217c4fea6e368557
Context: A restorable workspace could retain the same case version after installing a different active policy set.
Decision: Store a policy stamp beside each case version. Reopening an earlier stamp advances the case version and atomically persists the new stamp. Earlier submissions keep their exact policy snapshots.
Why: An isolated encrypted backup with an old stamp returned version 2 when the restore test expected version 3. The regression now proves the old reply is rejected and the case survives a fresh restart.
Alternatives considered: Reject all backups from earlier policy packs. That would prevent safe review of immutable earlier records.
Consequences: Owners review fresh drafts after a policy update. Receipt and prior submission history remain intact.
Symptom: Old case version survived policy rollout.
Root cause: Stored case versions were independent of the loaded policy set.
Regression test: workspace.test.mjs, encrypted local state survives restart and deletion survives restore of service.
Files: domain.mjs, server.mjs, workspace.test.mjs, decisions.md, flow.md, handoff.md
D-012: Publish local evidence in the judge package
Date / phase / commit: 2026-11-30, local verification, documentation checkpoint
Context: The release needed a verifiable local package and exact observed results.
Decision: Record the executable SHA, Node and browser results, primary citation passages, video and remaining external gates. Keep raw verification logs and runner material outside the package.
Why: The final clone passed eleven tests and a 22.76-second recording played to completion. The blind review returned zero labels, leaving all sixteen authored cases open for adjudication.
Alternatives considered: Reporting confirmation based on review launches would overstate the evidence.
Consequences: New commits are available for local release review under the project publication gate.
Files: verification.md, delivery.md, judge.md, operations.md, decisions.md, flow.md, handoff.md
D-013: Add an India judge fixture and preserve legacy claims
Date / phase / commit: 2026-11-30, India release, 38d74d86fd8923ab1d34d55fabb5a44d266f8774
Context: The judge experience required SBI and LIC with separately tracked submissions.
Decision: Add a certified-extract synthetic source and a narrow LIC regular-life policy. Keep prior California data, IDs and receipts separate.
Why: The setup has no revival and ran over three years, so LIC permits Form 3783A. Tests cover immutable history, restored legacy state, scoped evidence and receiver-specific retries.
Alternatives considered: Reusing California IDs or the separate client-side simulator would break existing records or bypass backend verification.
Consequences: Live policy eligibility and acceptance remain with LIC.
Files: domain.mjs, policies.mjs, workspace.mjs, server.mjs, ocr.mjs, fixtures/death-india-v1.png, infra/handler.mjs, public/, checks/, india.test.mjs, contract.test.mjs, policies.test.mjs, workspace.test.mjs, benchmark-india.mjs, benchmark-data/, contract.md, README.md, operations.md, judge.md, delivery.md, handoff.md, flow.md
D-014: Keep an exact optional HTTPS request boundary
Date / phase / commit: 2026-11-30, India release, 38d74d86fd8923ab1d34d55fabb5a44d266f8774
Context: A reverse proxy would otherwise violate the local Host and Origin contract.
Decision: Require exact public Host and mutation Origin when configured. Use a Secure path-scoped cookie and keep the listener on loopback.
Why: Raw HTTP tests cover foreign Host, missing or wrong Origin, and valid Secure-cookie responses.
Alternatives considered: Trusting forwarded headers or disabling checks would weaken isolation.
Consequences: Public routing requires a trusted and validated ingress. Loopback defaults continue to work.
Files: server.mjs, public/app.js, public/index.html, india.test.mjs, contract.md, operations.md, flow.md, handoff.md
D-015: Stage the verified artifact and stop at the host readiness gates
Date / phase / commit: 2026-11-30, existing host staging, documentation checkpoint
Context: The host had an existing managed service stack and no verified public route for the judge release.
Decision: Reuse the existing instance and stage the verified bundle under a separate non-login service account. Correct only the installed runtime directory ownership and permissions. Leave the managed unit inactive while its runtime filesystem has no free space.
Why: Systemd rejected reload with zero available bytes against its 16 MiB buffer. The staged HTTP assertions passed in a short-lived dedicated process, which stopped. Trusted public ingress and managed rollback still require host recovery.
Alternatives considered: Changing the existing proxy, firewall, or container runtime storage would have exceeded the verified safe scope.
Consequences: No public URL is established. The existing workloads and cloud resources are preserved.
Symptoms: Runtime permission denied and systemd daemon reload refused.
Root cause: The dedicated runtime bin directory had mode 0700 for root. Separately, containerd occupied most of the full runtime tmpfs.
Regression test: Remote staged process verified as the dedicated account, with complete loopback API smoke and a closed listener after shutdown. The remote wrapper returned a cleanup error after those checks.
Files: verification.md, handoff.md, decisions.md, flow.md, delivery.md, judge.md
D-016: Add a landing page in front of the claims workspace
Date / phase / commit: 2026-11-30, landing redesign, uncommitted working tree
Context: The root page went straight to the workspace intro. A landing page was needed to explain the sample case and its four steps before entering it.
Decision: Serve a static landing at / and move the unchanged workspace page to /workspace, keeping /index.html. Add no build step or dependency. The landing CTA uses ?sample=1, which resumes an existing session and starts the sample only after a 401. &claim selects SBI or LIC and &guide=1 shows a walkthrough panel whose steps complete from real case state.
Why: The documented Node-only startup keeps working. The workspace page has no trailing slash, so its relative app.js and API paths still resolve under the root or an ingress prefix.
Alternatives considered: Bundling a separate frontend framework would require package installation and a second build. Starting a fresh session on every landing visit would discard simulated submissions.
Consequences: Browser checks open /workspace. Landing assets are explicit allowlisted routes. Geist is bundled with its OFL text. Landing previews use the fixture's actual request wording, statuses, revision and submission reference.
Regression test: checks/landing_browser.py covers the landing story, previews, Grainient fallbacks, widths and the guided workbench flow. landing.test.mjs ties the chart to benchmark-india.mjs --summary. The existing browser, accessibility, feedback and workspace checks pass against /workspace.
Files: server.mjs, public/landing.html, public/landing.css, public/landing.js, public/assets/, public/index.html, public/app.js, public/style.css, checks/, README.md, judge.md, delivery.md, decisions.md, flow.md
D-017: Guide each claim through four steps and vendor Grainient without a build
Date / phase / commit: 2026-11-30, workbench and landing refinement, uncommitted working tree
Context: Visitors could not tell which claim they were viewing or what to do next, preview panes were oversized, and the landing did not explain the problem or show measured evidence.
Decision: The workbench uses a sidebar and top bar, a claim switcher, and four steps per claim (Choose a claim, Check what’s needed, Review and download the reply, Log the simulated submission and receipt) with one primary next action derived from that claim’s state. All step sections stay rendered so existing selectors, keyboard paths and print output keep working. The landing tells the problem, the SBI/LIC moment, the four steps and the reproduced benchmark. React Bits Grainient is vendored verbatim from revision 8252a56, with only the React wrapper replaced, behind a static fallback.
Why: Haqdaar has no React runtime or build step, and the documented startup must stay node server.mjs. Reusing the component's own shaders and effect keeps it the actual component while adding no dependency.
Alternatives considered: Adding React and a bundler would change the launch path. A hand-written gradient would not be the requested component.
Consequences: Grainient is licensed MIT + Commons Clause and may be used only as part of this site. The chart values must change with the benchmark, which landing.test.mjs enforces.
Regression test: checks/landing_browser.py, landing.test.mjs and the existing browser checks.
Files: public/index.html, public/app.js, public/style.css, public/landing.html, public/landing.css, public/landing.js, public/grainient.js, public/assets/REACT-BITS-LICENSE.md, server.mjs, benchmark-india.mjs, landing.test.mjs, checks/landing_browser.py, README.md, judge.md, delivery.md, decisions.md, flow.md
