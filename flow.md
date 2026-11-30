# Execution flow
1. Contract baseline. See contract.md for planned inputs and outputs. No runtime at baseline.
## Changes in this session (contract)
|Area|Change|Files|Commit|Decision|
|---|---|---|---|---|
|Baseline|Freeze first synthetic journey|contract.md, .gitignore, decisions.md, flow.md, handoff.md|86a348a|D-001|
## 2. Local synthetic request handling
    http.createServer callback                server.mjs   validate host, route, origin, body and session
    ├─ createCase()                           domain.mjs   start private synthetic history
    ├─ snapshot()                             domain.mjs   reconcile reviewed subject/type against recipient submissions
    └─ act()                                  domain.mjs   validate selections, idempotency and version
       └─ snapshot()                          domain.mjs   return current case after successful mutation

public/app.js calls the API from the browser. Reply text downloads without mutating the case. Record appends a submission with exact selected items and ready revisions. Acknowledgment links to the latest submission. Unknown inputs and stale or conflicting mutations return errors. Server restart drops all case state.

## Changes in this session (vertical slice)
|Area|Change|Files|Commit|Decision|
|---|---|---|---|---|
|Local demo|Add HTTP service, recipient reconciliation, reviewed reply client and verification|server.mjs, domain.mjs, public/, contract.test.mjs, README.md, handoff.md|8c3d3184e55cadbf7fc2ff4c1703ee6d9068cc4d|D-002|
## 3. Fixture extraction and evaluation
    extractFixture()                     ocr.mjs       open fixtures/death-v1.png and hash original bytes
    └─ execFile()                        node:child_process   bounded English OCR, returning words and rectangles or manual fallback
    snapshot()                           domain.mjs    scope event inputs to the chosen recipient
    └─ reconcile()                       domain.mjs    inspect reviewed subject, type, dispute, revision and prior manifest
    benchmark.mjs                        evaluate 16 synthetic cases through reconcile() and a type-only baseline
GET /api/source/death-v1 checks the current session before serving the image. Original bytes remain separate from the OCR result.

## Changes in this session (research fixture)
|Area|Change|Files|Commit|Decision|
|---|---|---|---|---|
|Evidence and evaluation|Add fixed OCR path and deterministic comparison|fixtures/death-v1.png, ocr.mjs, domain.mjs, benchmark.mjs, server.mjs, README.md|8c3d3184e55cadbf7fc2ff4c1703ee6d9068cc4d|D-003|
## 4. Synthetic deployment probe
    handler()                          infra/handler.mjs     guard fixture selector
    ├─ createCase()                    domain.mjs            allocate isolated case
    └─ snapshot()                      domain.mjs            emit recipient-specific reconciliation

## Changes in this session (integration)
|Area|Change|Files|Commit|Decision|
|---|---|---|---|---|
|Integration|Record replies, review source at item level, prepare private fixture probe and repeat browser checks|infra/, operations.md, checks/browser.py, domain.mjs, public/, contract.md, contract.test.mjs|8c3d3184e55cadbf7fc2ff4c1703ee6d9068cc4d|D-004|
## Changes in this session (local verification)
|Area|Change|Files|Commit|Decision|
|---|---|---|---|---|
|Handoff|Record exact candidate, clean-clone verification and remaining acceptance by feature|delivery.md, decisions.md, handoff.md, flow.md|documentation checkpoint|D-005|
## Changes in this session (review repairs)
|Area|Change|Files|Commit|Decision|
|---|---|---|---|---|
|Review repairs|Filter absent DOM nodes, link source image and make domain retries strict|public/app.js, domain.mjs, contract.test.mjs|e08da4af07d36b1542bb792c06fd29e2500d1fb2|D-006|

## 5. Optional synthetic workspace
    http.createServer callback       server.mjs       match loopback, origin, path and body size
    ├─ accessWorkspace()             workspace.mjs    resolve case and scoped session
    ├─ joinWorkspace()               workspace.mjs    consume an unexpired invite once
    ├─ scopedCase()                  workspace.mjs    remove evidence and private events from helper views
    ├─ workspaceAction()             workspace.mjs    verify role, case version and replay key
    │  └─ extractFixture()           ocr.mjs          run bounded English OCR on allowlisted assets
    ├─ act()                         domain.mjs       store or export exact reply and versioned policy
    └─ save()                        server.mjs       persist optional encrypted workspace state
       └─ write()                    state-store.mjs  authenticate and replace the isolated local state file

On a rejected action the route returns a structured error. A storage write fault closes API access until restart. Low-quality or unavailable OCR remains manual review. Restoring workspace annotations preserves recipient history, memberships and disclosure withdrawal.

## Changes in this session (non-AWS)
|Area|Change|Files|Commit|Decision|
|---|---|---|---|---|
|Workspace|Add synthetic roles, evidence review, sandbox decisions and isolated storage|workspace.mjs, state-store.mjs, server.mjs, domain.mjs, ocr.mjs, workspace.test.mjs|d2f0ecf8a0fba294cee93a0a078cec1375e6be9e|D-007|
|Sources|Pin narrow passages and policy versions to case history|policies.mjs, policies.test.mjs, domain.mjs|d2f0ecf8a0fba294cee93a0a078cec1375e6be9e|D-008|
|Judge journey|Repair tab layout, add role controls, benchmark export and local recording checks|public/, checks/, benchmark.mjs, benchmark-data/, judge.md, delivery.md|d2f0ecf8a0fba294cee93a0a078cec1375e6be9e|D-009|
|Notice provenance and feedback|Keep notice and manual leads distinct, update dated passages and verify browser feedback|workspace.mjs, domain.mjs, public/app.js, policies.mjs, checks/|bacd7a5b819d8d98f3bb29b48c6cc06819068046|D-010|
|Restore|Invalidate restored draft versions when the active policy changes|server.mjs, domain.mjs, workspace.test.mjs|11f3e5a9b0774972a0cab4be217c4fea6e368557|D-011|
|Local release evidence|Record exact tested candidate, output artifacts and open external gates|verification.md, judge.md, delivery.md, operations.md, handoff.md|documentation checkpoint|D-012|

## 6. India fixture and HTTPS boundary
    http.createServer callback       server.mjs        validate Host and mutation Origin
    ├─ createCase()                   domain.mjs        select India fixture for a fresh session
    ├─ originalEvidenceId()           domain.mjs        restrict original to the selected case
    ├─ snapshot()                     domain.mjs        use India routes or unchanged legacy routes
    │  └─ reconcile()                 domain.mjs        compare exact revision, certification and recipient
    └─ setToken()                     server.mjs        set the scoped session cookie

## Changes in this session (India release)
|Area|Change|Files|Commit|Decision|
|---|---|---|---|---|
|India fixture|SBI and LIC journey with separate legacy data|domain.mjs, policies.mjs, workspace.mjs, fixtures/, public/, checks/, benchmark-data/|38d74d86fd8923ab1d34d55fabb5a44d266f8774|D-013|
|Ingress|Exact optional HTTPS origin and scoped cookie|server.mjs, public/, india.test.mjs, contract.md, operations.md|38d74d86fd8923ab1d34d55fabb5a44d266f8774|D-014|
|Host staging|Record verified artifact, temporary smoke and managed service prerequisites|verification.md, handoff.md|documentation checkpoint|D-015|
|Landing|Landing page, /workspace route and guided walkthrough|server.mjs, public/, checks/landing_browser.py, README.md, judge.md|uncommitted working tree|D-016|
|Workbench and landing refinement|Guided four-step flow, SAT-SA-style shell, compact previews with Grainient, reproduced benchmark chart|public/, server.mjs, benchmark-india.mjs, landing.test.mjs, checks/landing_browser.py|uncommitted working tree|D-017|
