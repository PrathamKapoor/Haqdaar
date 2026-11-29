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
