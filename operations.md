# Local and cloud verification
The local candidate serves synthetic fixtures only. Its in-memory store is process-scoped. Only one Node process may own a session. Scaling the server across workers requires shared storage and a different session design.

## Judge walkthrough
Open the local URL in README.md, start the Rao fixture, and open the first SBI request. Read its wording, linked death record, prior submission reference and official guidance. Compare the missing signed application, unresolved authority and available identification. Select reply items, inspect the exact text, download it, confirm review, and record the simulated submission and receipt. Switch to California and inspect the death record again. It belongs to the same person but has a separate submission history.

## Reproduction
Run node --test contract.test.mjs, node benchmark.mjs and node ocr.mjs. The browser check uses Python Playwright 1.62.0 and its Chromium runtime. Install that exact test dependency and run playwright install chromium, then python checks/browser.py from the project root. It launches a separate ephemeral-port server, checks download contents and removes its temporary screenshots when finished.

## Private AWS processing probe
infra/probe.yaml describes a private Lambda function, one log group with three-day retention and a role scoped to writing that group. infra/handler.mjs runs the same fixture reconciliation as the local service. Its only accepted input is {"fixture":"rao-v1"}. It cannot serve the browser or share sessions.

Validate locally with cfn-lint infra/probe.yaml. For a future authorized deployment, package infra/handler.mjs and domain.mjs with those relative paths at the zip root. Specify an approved versioned artifact bucket in the same region, the object key and immutable version as template parameters. Confirm account identity, quota for reserved concurrency, pricing/credits and resource cleanup ownership. Review a CloudFormation change set before execution. Invoke the private function and compare both recipient outputs against the candidate fixture. Roll back by restoring the previously verified artifact version and template. At scheduled cleanup remove the approved probe stack and its explicitly identified artifact version. No AWS resources were provisioned during local verification.

## Operations
For a failed download, prepare again at current case version. For an uncertain simulated submission retry its original pending operation. If the case changed, inspect the latest recipient timeline before preparing another reply. When OCR is unavailable inspect the original synthetic image manually. Never load a real document into the demo. Restarting the process clears all cases. No production backup or restore is implemented. If unexpected information appears in a local case, close the process, restrict access to exported files and investigate without copying content into logs.
