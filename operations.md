# Local and cloud verification
The local candidate serves synthetic fixtures only. Its in-memory store is process-scoped. Only one Node process may own a session. Scaling the server across workers requires shared storage and a different session design.

## Judge walkthrough
Open the local URL in README.md, start the Rao fixture, and open the first SBI request. Read its wording, linked death record, prior submission reference and official guidance. Compare the missing signed application, unresolved authority and available identification. Select reply items, inspect the exact text, download it, confirm review, and record the simulated submission and receipt. Switch to LIC and inspect the death record again. It belongs to the same person but has a separate submission history.

## Reproduction
Run node --test contract.test.mjs, node benchmark.mjs and node ocr.mjs. The browser check uses Python Playwright 1.62.0 and its Chromium runtime. Install that exact test dependency and run playwright install chromium, then python checks/browser.py from the project root. It launches a separate ephemeral-port server, checks download contents and removes its temporary screenshots when finished.

## Private AWS processing probe
infra/probe.yaml describes a private Lambda function, one log group with three-day retention and a role scoped to writing that group. infra/handler.mjs runs the same fixture reconciliation as the local service. Its only accepted input is {"fixture":"rao-v1"}. It cannot serve the browser or share sessions.

Validate locally with cfn-lint infra/probe.yaml. For a future authorized deployment, package infra/handler.mjs and its domain.mjs and policies.mjs imports with those relative paths at the zip root. Specify an approved versioned artifact bucket in the same region, the object key and immutable version as template parameters. Confirm account identity, quota for reserved concurrency, pricing/credits and resource cleanup ownership. Review a CloudFormation change set before execution. Invoke the private function and compare both recipient outputs against the candidate fixture. Roll back by restoring the previously verified artifact version and template. At scheduled cleanup remove the approved probe stack and its explicitly identified artifact version. No AWS resources were provisioned during local verification.

## Operations
For a failed download, prepare again at current case version. For an uncertain simulated submission retry its original pending operation. If the case changed, inspect the latest recipient timeline before preparing another reply. When OCR is unavailable inspect the original synthetic image manually. Never load a real document into the demo. Restarting the process clears all cases. No production backup or restore is implemented. If unexpected information appears in a local case, close the process, restrict access to exported files and investigate without copying content into logs.

## Optional encrypted synthetic state
Create a local folder outside the public tree. Set HAQDAAR_STATE_FILE to an absolute filename ending in .hqd in that folder and set HAQDAAR_STATE_KEY to a private 32-byte random key encoded as 64 hex characters. Keep the key in the launching process or a local secret store. Start a single server with node server.mjs. Guest sessions stay in memory. Synthetic workspace records and session bindings are encrypted and authenticated in the file. The process fails closed if writes fail. Do not share one state file among processes.

For a test restore, create an isolated private folder, stop its local server, copy the encrypted state to a second isolated test path, and keep the matching key separate. Start a separate test server against that copy on an unused port. Verify the case ID, expected scoped data and recorded events. Destroy the isolated copy and stop the test process when done. A copied file contains a point-in-time set of synthetic sessions. Never replace an active store with an older copy after revocation or deletion. Encrypted historical copies and downloaded exports are operator-controlled and must be deleted separately.

The owner can checkpoint and restore the case's workspace annotations through POST /api/workspace. Restore verifies the checkpoint digest and preserves membership, recipient histories, decisions, and withdrawn disclosures. The active workspace and its case-specific evidence derivatives are deleted together. The two immutable training fixtures are application assets. Active cases and sessions expire after one hour and are pruned by the server on request. There is no real-data retention or cloud restore certification.

## Additional local commands
- node --test contract.test.mjs policies.test.mjs workspace.test.mjs india.test.mjs
- node benchmark.mjs
- python checks/browser.py
- python checks/accessibility.py
- python checks/accessibility_feedback.py
- python checks/workspace_browser.py
- python checks/record_demo.py OUTPUT_DIRECTORY FFMPEG_EXECUTABLE

The recording check uses Python Playwright 1.62.0, Chromium and the FFmpeg bundled by the Playwright browser installation. It verifies the recorded duration and decodes a late frame. Use a clean output directory. Full screen-reader speech validation needs a manual Windows desktop walkthrough.

For a local rollback drill use git worktree add --detach .worktrees/local-baseline c64737ddb6fa765c28c07dd6ab11d779859889fd and run node --test contract.test.mjs in that isolated worktree. Use a separate port and a fresh state path if you start the earlier server. Preserve the current encrypted state and its key separately. Never run an earlier server against active workspace state. The baseline guest flow uses its own ephemeral sessions.

## Existing-host rollout
Run server.mjs from a versioned release under a dedicated non-login service user. Bind only 127.0.0.1. Keep public synthetic sessions ephemeral and independent from private workspace stores. The SSL proxy may strip a dedicated path prefix while preserving Host and mutation Origin. HAQDAAR_PUBLIC_ORIGIN and HAQDAAR_PUBLIC_PATH set the exact allowed HTTPS origin and cookie scope. Browser API and asset URLs follow the script path. Bound ingress and do not cache sessions, evidence or mutations.

Validate TLS and record existing proxy state before any change. A first installation rollback stops the staged service and removes its new route if one was enabled. Check unrelated routes and listeners, then restart the verified candidate and run the same smoke checks.
