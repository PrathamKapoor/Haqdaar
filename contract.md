# Haqdaar v1 synthetic demonstration contract
Node 24, standard library, no install. Loopback only. Backend owns every reconciliation and manifest. Static assets under public/. All JSON endpoints same-origin, no real inputs.
POST /api/start with {} creates an isolated cookie session or replaces it. GET /api/case returns {synthetic:true,family,people:[{id,name,role}],claims:[{id,institution,role,source,locator,policy,items:[{id,wording,status,reason,revision}],events:[{kind,reference,revisions}]}],evidence:[{id,title,subject,text}],version}. All IDs strings. status is supplied, missing, clarify or ready. revision string or null. source is official URL. policy is version ID. GET /api/case before start returns 401. POST /api/reply with {claim,version,items:[item IDs]} returns itemized downloadable text, creates no event. POST /api/record with {claim,version,items,key} records a synthetic manual submission, increments version. POST /api/ack with {claim,version,key} records synthetic receipt only after a submission. Errors {error}, 400 invalid, 401 session, 409 stale/conflict. Never collect identifiers. Display all sources as external official guidance. No live submission. Use case API for all statuses.
Fixture v1: fictitious Mira Rao (deceased), Tara Rao (claimant). SBI single deposit registered nominee route: death revision already supplied, signed claim form missing, unspecified authority needs clarification, claimant identity reviewed and ready. California Controller heir claim: same death revision ready, no prior submission. Pack review date 2026-11-29, applicability limited to examples, effective dates unknown.
SBI https://sbi.bank.in/en/web/personal-banking/information-services/deceased-settlement
California https://sco.ca.gov/upd_claim_filinginstr_heirs.html

The submission event stores the exact itemized reply, its policy, reviewed revisions, timestamp and synthetic actor. Replaying an identical mutation key within the same session returns current state without appending an event. Reusing it with changed input conflicts. Clarification and missing items can be included as text without any attachments. The synthetic receipt explicitly names its submission. Only the training image has an original binary in this slice.

## Local synthetic workspace v2 contract
Existing demo paths and selectors remain compatible. POST /api/start accepts {} for a guest or {"mode":"workspace"} for an isolated synthetic owner. No arbitrary uploads, real identities or live delivery. GET /api/workspace returns {role,version,caseId,leads,invites,disclosures,decisions,notices}. Owner-only mutations use POST /api/workspace with action and current version. Identical mutation key replay returns current view. Conflicting reuse returns 409. Action names and payload fields are below.

- invite: {role:"helper"|"partner"|"admin",claim?}. Partner is scoped to one claim. Return a one-time join code, expires in 15 minutes. Result also includes ongoing member id.
- join: {code}. Unauthenticated one-time redemption changes cookie. Guests cannot inherit workspace access. revoke: {member}; immediately invalidates join credentials and redeemed session access.
- lead: {route:"sbi"|"california"|"unknown"}. Add exactly one fixed synthetic manual lead for each route; outside-coverage lead displays manual review and no inferred ownership.
- extract: {fixture:"death-v1"|"low-quality"}. Run local OCR on fixed fixture or expose its manual review route. Store page/boxes/digest with provider output, awaiting review.
- correct: {fixture:"death-v1",subject:"person-mira"|"person-tara"}. Create an immutable revision from the fixture after review. Mark disputed attribution for clarification; never alter the old manifest.
- amend: {claim:"sbi",item:"authority"}. Add a fixed synthetic request clarification with version history. Preserve the original exact line separately.
- disclose: {claim,submission}. Owner approves an exact historical submission manifest for a sandbox reviewer; withdraw: {claim,submission}. Reviewer sees only approved claim summaries and scoped manifest IDs. No file or export access. Receipt is independent of reviewer decision.
- review: {claim,submission,outcome:"follow-up"|"reviewed"}. Scoped partner records a labeled sandbox decision against an active disclosure. No entitlement decision.
- retire: {claim}. Case-scoped synthetic policy review administrator disables new reply/record actions for that route; historical manifests remain readable.
- export: owner reads GET /api/workspace/export. Emits synthetic case records without session tokens, invite codes or retry keys. delete: owner deletes active case, revokes related sessions and derivatives, with external downloads under operator control.

All writes other than join carry {version,key}. Workspaces are bound to opaque cookie tokens. API version increments on accepted changes. Cross-case and scope checks apply to reads, exports, files and mutations. Inbox entries are local and synthetic. A standalone route-specific case view is selected from the existing claims tabs. The judge journey remains independent of optional synthetic workspace setup.

Direct claim view: GET /api/claims/sbi or /api/claims/california returns one visible claim and case version. It denies inaccessible roles or a claim outside the helper's assigned scope. The original source link and role-controlled briefing remain separate from a claim submission.

The owner can record a lead inferred from the approved SBI notice using the lead action with route sbi and origin notice. The lead includes a notice locator and remains unconfirmed. A second lead from a different origin is retained with a possible duplicate marker. No registry access is implied.

## India judge release
New Rao cases use the india-v1 fixture with SBI and LIC. SBI begins with a synthetic prior submission of death-india-v1. The same file represents a fictitious certified extract from the death register and may be considered separately by LIC. The LIC fixture represents a regular life policy in force without revival and over three years from risk. Form 3783A may be used. The original policy document is missing and claimant capacity remains unresolved. Real questions belong at the LIC servicing branch.

The death-v1 OCR selector is an alias for the current case original. Source routes expose the exact revision. Saved legacy cases keep their fixture, case and route IDs, receipts and policy snapshots. Restoring a prior policy stamp advances the case version.

HAQDAAR_PUBLIC_ORIGIN enables only one exact HTTPS origin. HAQDAAR_PUBLIC_PATH optionally scopes the session cookie and UI to a trailing-slash ingress path. The proxy strips the path prefix on upstream requests and preserves Host and Origin. In public mode mutations require Origin. Forwarded headers are ignored. Session cookies use Secure, HttpOnly and SameSite=Strict. HAQDAAR_RELEASE_SHA exposes the executable build identifier in the response header.
