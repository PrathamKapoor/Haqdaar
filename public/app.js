'use strict';
// Feature labels used in this file and in data-feature attributes:
//   F08 reconcile items · F09 reply (prepare, review, simulated record/receipt) · F12 accessibility
(() => {
  const $ = (sel) => document.querySelector(sel);
  const byId = (id) => document.getElementById(id);

  // Ingress prefix: the directory this script was loaded from, e.g. "/haqdaar/" behind a reverse proxy
  // that strips the prefix, or "/" when served standalone. Captured synchronously while this script runs.
  const BASE_PATH = (() => {
    const s = document.currentScript || document.querySelector('script[src$="app.js"]');
    try {
      const u = new URL(s && s.getAttribute('src') ? s.src : './', location.href);
      if (u.origin !== location.origin) return '/';
      const dir = u.pathname.replace(/[^/]*$/, '');
      return dir.startsWith('/') ? dir : '/';
    } catch { return '/'; }
  })();
  // Prefixes app-root paths ("/api/...") only. Fragments, relative and absolute/off-site URLs are unchanged.
  function appUrl(path) {
    const p = String(path);
    if (!p.startsWith('/') || p.startsWith('//')) return p;
    return BASE_PATH + p.slice(1);
  }

  // Status labels describe the demo service's reconciliation, never an institution's confirmation.
  const STATUS = {
    supplied: { label: 'Already supplied', hint: 'Evidence recorded for this institution', cls: 's-supplied' },
    missing: { label: 'Missing', hint: 'Nothing on file for this request yet', cls: 's-missing' },
    clarify: { label: 'Needs clarification', hint: 'The request is unclear; the reply asks what is needed', cls: 's-clarify' },
    ready: { label: 'Ready', hint: 'Evidence available to include — only if you tick it', cls: 's-ready' }
  };
  const STATUS_ORDER = ['supplied', 'ready', 'missing', 'clarify'];
  // One line each, so a first-time visitor can tell the two sample claims apart.
  const CLAIM_BLURB = {
    sbi: 'Sample bank claim: deposit accounts where Tara Rao is the registered nominee.',
    lic: 'Sample insurance claim: a life policy death claim; Tara Rao’s capacity is still to be confirmed.',
    california: 'Historical sample claim kept for existing workspaces.'
  };
  // Plain-language titles for the request rows; the institution's exact wording stays beside them.
  const ITEM_TITLES = {
    sbi: { death: 'Death certificate', form: 'Signed claim application', authority: 'Authority you hold', identity: 'Identification for Tara Rao' },
    lic: { death: 'Certified death-register extract', form: 'Claimant statement (Form 3783A)', bond: 'Original policy document', authority: 'Capacity of the claim' },
    california: { death: 'Death certificate', affirmation: 'Signed Claim Affirmation Form' }
  };
  function shortName(claim) {
    const m = /\(([^)]+)\)\s*$/.exec(claim.institution || '');
    if (m) return m[1];
    return String(claim.id).toUpperCase().length <= 4 ? String(claim.id).toUpperCase() : claim.institution;
  }
  function itemTitle(claim, item) {
    return (ITEM_TITLES[claim.id] && ITEM_TITLES[claim.id][item.id]) || item.wording;
  }
  function fmtDate(v) {
    const t = Date.parse(v);
    if (!Number.isFinite(t)) return 'date not recorded';
    return new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  }
  const ACTIONABLE = new Set(['missing', 'clarify']);
  const CHOSEN_KEY = 'haqdaar-chosen-v1';
  const STORE_KEY = 'haqdaar-pending-v2';
  const LEGACY_STORE_KEY = 'haqdaar-pending-v1';
  // Source caveats are built per claim from claim.effectiveDate and claim.scope (see sourceCaveat).
  const DATE_KINDS_NOTE = 'Check the dated passages in “Rule sources” and each item’s citations. A regulator applicability date, a bank revision date and a document revision date are different things; none of them is by itself the legal effective date.';
  const NO_SEND = 'This text is fictitious. Do not send it to any bank, insurer, office or person.';

  const state = {
    data: null,
    active: null,
    selection: {},   // claimId -> Set(itemId)
    fingerprint: {}, // claimId -> "id:status:revision|..." the selection was made against
    stale: {},       // claimId -> message when a selection was reset because requirements changed
    reply: {},       // claimId -> {version, items, sig, text, filename, url, manifest}
    reviewed: {},    // claimId -> true once the user explicitly confirmed review of the current reply
    pending: loadPending(), // "record:<claim>" / "ack:<claim>" -> immutable request {key, claim, version, items?, submission?}
    open: new Set(), // ids of <details> the user has expanded (kept across re-renders)
    busy: false,
    notice: {},      // claimId -> {type, text}
    lastFocus: null, // F12: id of the last focused element, restored if a re-render drops focus
    // Optional synthetic workspace
    ws: null,        // latest GET /api/workspace view, or null when not in a workspace
    wsNotice: null,  // {type, text}
    wsPending: null, // immutable unconfirmed mutation body, resent verbatim on retry
    lastInvite: null, // {code, member, role, claim} from the latest invite
    caseBlocked: null, // message when the role has no case view
    leftRole: null,  // role whose workspace view was hidden with "Back to start options" (cookie still held)
    chosen: false,      // guided flow step 1: the user explicitly chose a claim in this tab
    viewStep: {},       // claimId -> guided-flow step index (0–3) the user navigated to
    wsForm: { inviteRole: 'helper', inviteClaim: '', leadRoute: '', extractFixture: 'death-v1', correctSubject: 'person-mira', discloseClaim: '', discloseSubmission: '', retireClaim: '' }
  };

  const WS_ROLES = { owner: 'Owner', helper: 'Helper (read-only case)', partner: 'Partner (disclosed submissions only)', admin: 'Admin' };
  // "death-v1" is the approved fixture alias for this case's original death record, whichever
  // synthetic original the case service holds.
  const FIXTURES = [['death-v1', 'Approved synthetic death record — case original (death-v1)'], ['low-quality', 'Approved synthetic low-quality scan (low-quality)']];
  const SUBJECTS = [['person-mira', 'Mira Rao (fictitious, deceased)'], ['person-tara', 'Tara Rao (fictitious, claimant)']];
  // Used only when the case itself is not loaded (e.g. partner/admin) and the workspace view supplies no
  // claimIds. Any other claim, such as a legacy "california" claim, is listed only when the service returns it.
  const FALLBACK_CLAIMS = ['sbi', 'lic'];
  const FALLBACK_LABELS = { sbi: 'State Bank of India', lic: 'Life Insurance Corporation of India (LIC)' };
  // Protected originals: only these exact service paths are ever linked.
  const ORIGINAL_PATHS = new Set(['/api/source/death-v1', '/api/source/death-india-v1']);
  // Neutral, claim-scoped context for the LIC claim only. It explains scope; it decides nothing.
  const LIC_CLAIM_NOTE = 'This fictitious LIC policy claim is reconciled on its own. The SBI nomination in this case says nothing about who is entitled under the LIC policy, and the LIC servicing branch is a separate office from any SBI branch. This demo does not decide entitlement or any claim outcome, and nothing is sent to LIC.';
  const LIC_ITEM_NOTES = {
    death: 'A copy included in the SBI submission is not treated as supplied to LIC; each institution’s history is kept separately.',
    form: 'Form 3783A is referenced only because this synthetic regular policy has run for more than three years since risk commenced and was never revived. A different policy history may call for a different form — check LIC’s official guidance.',
    bond: 'Refers to the original policy document and any assignments, if there are any.',
    authority: 'Left unresolved in this demo. Authority to receive the policy money is not decided here and is not inferred from the SBI nomination.'
  };
  function claimNote(claim) { return claim && String(claim.id) === 'lic' ? LIC_CLAIM_NOTE : null; }
  function itemNote(claim, item) {
    return claim && String(claim.id) === 'lic' && Object.hasOwn(LIC_ITEM_NOTES, String(item.id)) ? LIC_ITEM_NOTES[String(item.id)] : null;
  }
  const LEAD_UNKNOWN = 'unknown';
  const LEAD_UNKNOWN_LABEL = 'Outside supported routes / manual review';
  const OCR_STATES = {
    manual: 'Manual review required',
    'needs-review': 'Needs review'
  };

  function wsRole() { return state.ws ? String(state.ws.role || '') : null; }
  // Outside a workspace the original single-user demo keeps every action. Inside one, only the owner acts.
  function canAct() { return !state.ws || wsRole() === 'owner'; }
  function roleCanReadCase() { return !state.ws || wsRole() === 'owner' || wsRole() === 'helper'; }
  function retiredClaims() {
    const r = state.ws && state.ws.retired;
    if (!r) return new Set();
    return new Set((Array.isArray(r) ? r : Object.keys(r)).map((x) => String(x && typeof x === 'object' ? (x.claim ?? x.id) : x)));
  }

  // ---------- helpers ----------
  function el(tag, attrs, ...children) {
    const node = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v === null || v === undefined || v === false) continue;
        if (k === 'class') node.className = v;
        else if (k === 'text') node.textContent = v;
        else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
        else if (v === true) node.setAttribute(k, '');
        else node.setAttribute(k, String(v));
      }
    }
    for (const c of children.flat(Infinity)) {
      if (c === null || c === undefined || c === false) continue;
      node.append(c instanceof Node ? c : document.createTextNode(String(c)));
    }
    return node;
  }

  function mono(v) { return el('span', { class: 'mono' }, String(v)); }
  function joinNodes(nodes, sep) { return nodes.flatMap((n, i) => (i ? [sep, n] : [n])); }
  function plural(n, one, many) { return `${n} ${n === 1 ? one : many}`; }

  function announce(msg) {
    const a = $('#announcer');
    a.textContent = '';
    setTimeout(() => { a.textContent = msg; }, 30);
  }

  function showAlert(msg) {
    const box = $('#alert');
    if (!msg) { box.hidden = true; box.textContent = ''; return; }
    box.textContent = msg;
    box.hidden = false;
  }

  function newKey() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    const b = new Uint8Array(16);
    crypto.getRandomValues(b);
    return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  }

  // Pending requests are immutable: once created, a retry resends exactly the same body and key,
  // even after a reload. The server replays an identical key before checking the version.
  function validPending(p) {
    return p && typeof p === 'object' && typeof p.key === 'string' && p.key && typeof p.claim === 'string' && p.version !== undefined;
  }
  function loadPending() {
    const out = {};
    try {
      const raw = JSON.parse(sessionStorage.getItem(STORE_KEY)) || {};
      for (const [slot, p] of Object.entries(raw)) if (validPending(p)) out[slot] = p;
    } catch { /* ignore */ }
    try {
      const legacy = JSON.parse(sessionStorage.getItem(LEGACY_STORE_KEY));
      if (legacy && typeof legacy === 'object') {
        for (const [slot, p] of Object.entries(legacy)) {
          const claim = slot.split(':').slice(1).join(':');
          const migrated = p && { ...p, claim };
          if (!out[slot] && validPending(migrated)) out[slot] = migrated;
        }
      }
      sessionStorage.removeItem(LEGACY_STORE_KEY);
    } catch { /* ignore */ }
    return out;
  }
  function savePending() {
    try { sessionStorage.setItem(STORE_KEY, JSON.stringify(state.pending)); } catch { /* ignore */ }
  }

  function safeUrl(u) {
    try {
      const url = new URL(u);
      return url.protocol === 'https:' ? url.href : null;
    } catch { return null; }
  }

  function hostOf(u) {
    try { return new URL(u).hostname; } catch { return u; }
  }

  function sourceLink(url, text) {
    const href = safeUrl(url);
    if (!href) {
      return el('span', null, 'Source link unavailable or not HTTPS — treat as unverified: ', mono(url || 'none supplied'));
    }
    return el('a', { href, target: '_blank', rel: 'noopener noreferrer external', class: 'ext' },
      text || hostOf(href),
      el('span', { class: 'sr-only' }, ' (external official guidance, opens in a new tab)'),
      el('span', { 'aria-hidden': 'true', class: 'ext-icon' }, ' ↗'));
  }

  function focusEl(id) {
    const n = byId(id);
    if (n) n.focus();
  }

  // F12: in-page evidence links move keyboard focus to the target, not just the scroll position.
  function evidenceLink(ev, text) {
    return el('a', { href: `#ev-${ev.id}`, onclick: () => setTimeout(() => focusEl(`ev-${ev.id}`), 0) }, text || ev.title);
  }

  function toggleOpen(id, isOpen) {
    if (isOpen) state.open.add(id); else state.open.delete(id);
  }

  // ---------- events: submissions and receipts ----------
  function isAck(e) { return /ack|receipt|receiv/i.test(String((e && e.kind) || '')); }

  function submissionIds(e) {
    return [e.reference, e.submission].filter((v) => v !== null && v !== undefined).map(String);
  }

  // A receipt belongs to the submission named in event.submission. Only a receipt linked to the
  // latest submission counts as acknowledging the current cycle. Receipts without a link fall back to
  // event order (a receipt after the latest submission).
  function claimFlags(claim) {
    const events = claim.events || [];
    const subs = events.filter((e) => !isAck(e));
    const latest = subs.length ? subs[subs.length - 1] : null;
    let receipt = null;
    if (latest) {
      const latestIds = submissionIds(latest);
      const latestIdx = events.lastIndexOf(latest);
      receipt = events.find((e, idx) => {
        if (!isAck(e)) return false;
        if (e.submission !== null && e.submission !== undefined) return latestIds.includes(String(e.submission));
        return idx > latestIdx;
      }) || null;
    }
    return { latest, receipt, submitted: !!latest, acknowledged: !!receipt, submissions: subs };
  }

  function receiptTarget(claim, ack) {
    if (ack.submission === null || ack.submission === undefined) return null;
    return (claim.events || []).find((e) => !isAck(e) && submissionIds(e).includes(String(ack.submission))) || null;
  }

  function revisionsText(r) {
    if (r === null || r === undefined) return '';
    if (Array.isArray(r)) return r.length ? r.map((v) => (v && typeof v === 'object' ? JSON.stringify(v) : String(v))).join(', ') : '';
    if (typeof r === 'object') return Object.entries(r).map(([k, v]) => `${k}: ${v}`).join(', ');
    return String(r);
  }

  function revisionsContain(r, item) {
    if (r === null || r === undefined) return false;
    const rev = item.revision === null || item.revision === undefined ? null : String(item.revision);
    if (Array.isArray(r)) {
      return r.some((v) => (v && typeof v === 'object')
        ? Object.entries(v).some(([k, x]) => k === String(item.id) || (rev !== null && String(x) === rev))
        : rev !== null && String(v) === rev);
    }
    if (typeof r === 'object') return Object.entries(r).some(([k, v]) => k === String(item.id) || (rev !== null && String(v) === rev));
    return rev !== null && String(r) === rev;
  }

  function submissionsIncluding(claim, item) {
    return (claim.events || []).filter((e) => !isAck(e) && revisionsContain(e.revisions, item));
  }

  function evidenceFor(item) {
    const rev = item.revision === null || item.revision === undefined ? '' : String(item.revision);
    const out = [];
    for (const ev of state.data.evidence || []) {
      if (String(ev.subject) === String(item.id)) out.push({ ev, via: 'linked by subject' });
      else if (rev && (rev === String(ev.id) || rev.split(/[@#:/]/)[0] === String(ev.id))) out.push({ ev, via: 'linked by revision' });
    }
    return out;
  }

  // ---------- API ----------
  async function api(method, path, body) {
    let res;
    try {
      res = await fetch(appUrl(path), {
        method,
        credentials: 'same-origin',
        cache: 'no-store',
        headers: body ? { 'Content-Type': 'application/json', Accept: 'application/json, text/plain' } : { Accept: 'application/json' },
        body: body ? JSON.stringify(body) : undefined
      });
    } catch {
      const err = new Error('Could not reach the demo service. The request may or may not have arrived.');
      err.status = 0;
      throw err;
    }
    const ct = res.headers.get('content-type') || '';
    let data;
    if (ct.includes('application/json')) data = await res.json().catch(() => null);
    else data = await res.text().catch(() => '');
    if (!res.ok) {
      const msg = data && typeof data === 'object' && data.error ? data.error : `Request failed (${res.status}).`;
      const err = new Error(msg);
      err.status = res.status;
      throw err;
    }
    return { data, res };
  }

  function errorText(err) {
    switch (err.status) {
      case 401: return 'Your demo session has expired or was not started. Start the demo again to continue.';
      case 409: return `The case changed since you last loaded it (${err.message}). The latest version has been loaded — please review it and try again.`;
      case 400: return `The demo service rejected this request: ${err.message}`;
      case 0: return err.message;
      default: return `Something went wrong: ${err.message}`;
    }
  }

  function fingerprint(claim) {
    return claim.items.map((i) => `${i.id}:${i.status}:${i.revision}`).join('|');
  }

  async function loadCase() {
    const { data } = await api('GET', '/api/case');
    if (!data || typeof data !== 'object' || !Array.isArray(data.claims)) throw Object.assign(new Error('Unexpected case format.'), { status: 500 });
    state.data = data;
    // Prepared replies belong to one case version; drop any that no longer match.
    for (const id of Object.keys(state.reply)) {
      if (state.reply[id].version !== data.version) clearReply(id);
    }
    let resetCount = 0;
    for (const c of data.claims) {
      const fp = fingerprint(c);
      const prev = state.selection[c.id];
      if (!prev) {
        state.selection[c.id] = autoSelection(c);
      } else if (state.fingerprint[c.id] !== fp) {
        // Stale selection: the requirements behind it changed. Never carry it over silently.
        const hadAny = prev.size > 0;
        state.selection[c.id] = autoSelection(c);
        clearReply(c.id);
        if (hadAny) {
          state.stale[c.id] = `Requirements for this claim changed (case version ${data.version}). Your earlier selection was cleared and reset to the open items only — review it again before preparing a reply.`;
          resetCount++;
        }
      }
      state.fingerprint[c.id] = fp;
    }
    for (const slot of Object.keys(state.pending)) {
      if (!data.claims.some((c) => c.id === state.pending[slot].claim)) delete state.pending[slot];
    }
    savePending();
    if (!state.active || !data.claims.some((c) => c.id === state.active)) state.active = data.claims[0] && data.claims[0].id;
    if (resetCount) announce(`The case changed. ${plural(resetCount, 'selection was', 'selections were')} reset — please review again.`);
    render();
  }

  // Automatic selection only ever includes open items (missing / needs clarification).
  // Ready and already-supplied items are attachments and are included only when ticked explicitly.
  function autoSelection(claim) {
    return new Set(claim.items.filter((i) => ACTIONABLE.has(i.status)).map((i) => i.id));
  }

  // "Select suggested" is an explicit user action; with no open items and no prior submission it
  // suggests the ready items.
  function suggestedSelection(claim) {
    const open = autoSelection(claim);
    if (open.size) return open;
    if (!claimFlags(claim).submitted) return new Set(claim.items.filter((i) => i.status === 'ready').map((i) => i.id));
    return new Set();
  }

  function clearReply(claimId) {
    const r = state.reply[claimId];
    if (r && r.url) URL.revokeObjectURL(r.url);
    delete state.reply[claimId];
    delete state.reviewed[claimId];
    state.open.delete(`reply-preview-${claimId}`);
  }

  function resetLocal() {
    for (const id of Object.keys(state.reply)) clearReply(id);
    state.selection = {};
    state.fingerprint = {};
    state.stale = {};
    state.reviewed = {};
    state.pending = {};
    state.notice = {};
    state.open = new Set();
    state.viewStep = {};
    savePending();
  }

  function handleSessionLoss() {
    state.data = null;
    state.ws = null;
    state.wsPending = null;
    state.lastInvite = null;
    state.caseBlocked = null;
    resetLocal();
    $('#workspace').hidden = true;
    $('#ws-panel').hidden = true;
    $('#intro').hidden = false;
    $('#version-label').textContent = '';
  }

  async function guarded(fn) {
    if (state.busy) return;
    state.busy = true;
    document.body.setAttribute('aria-busy', 'true');
    render();
    try {
      await fn();
    } finally {
      state.busy = false;
      document.body.removeAttribute('aria-busy');
      render();
    }
  }

  // ---------- actions ----------
  async function start() {
    await guarded(async () => {
      showAlert('');
      try {
        await api('POST', '/api/start', {});
        resetLocal();
        state.data = null;
        state.ws = null;
        state.wsPending = null;
        state.lastInvite = null;
        state.caseBlocked = null;
        state.leftRole = null;
        state.active = null;
        await loadCase();
        $('#intro').hidden = true;
        $('#workspace').hidden = false;
        announce('Synthetic demo started. Case overview loaded.');
        $('#family-title').setAttribute('tabindex', '-1');
        queueFocus('family-title');
      } catch (err) {
        showAlert(errorText(err));
      }
    });
  }

  async function resync() {
    try { await loadCase(); } catch (e) { if (e.status === 401) { handleSessionLoss(); showAlert(errorText(e)); } }
  }

  // ---------- optional synthetic workspace ----------
  // Returns the view, or null when this session has no workspace (401/404/405 from a plain demo or older service).
  async function loadWorkspace() {
    try {
      const { data } = await api('GET', '/api/workspace');
      if (!data || typeof data !== 'object' || !data.role) throw Object.assign(new Error('Unexpected workspace format.'), { status: 500 });
      state.ws = data;
      return data;
    } catch (err) {
      if ([401, 403, 404, 405].includes(err.status)) { state.ws = null; return null; }
      throw err;
    }
  }

  // Every workspace change can alter what the case shows (leads, extraction, corrections, amendments,
  // retirement, restore), so the case is always reloaded afterwards. loadCase() drops any prepared
  // reply whose case version no longer matches, and resets selections whose requirements changed.
  async function refreshAll() {
    const ws = await loadWorkspace();
    if (!ws) {
      const had = !!(state.data);
      if (had) await resync();
      return;
    }
    if (roleCanReadCase()) {
      try {
        await loadCase();
        state.caseBlocked = null;
      } catch (err) {
        if (err.status === 401) throw err;
        state.data = null;
        state.caseBlocked = err.status === 403 ? `The case view is not available to the ${wsRole()} role.` : errorText(err);
      }
    } else {
      // Partners and admins never load the case: drop any case data and drafts from a previous context.
      if (state.data) { resetLocal(); state.data = null; }
      state.caseBlocked = `The ${wsRole()} role works from the workspace view only; the case and its originals are not shown.`;
    }
    render();
  }

  function setWsNotice(type, text) {
    state.wsNotice = { type, text };
    announce(text);
  }

  async function startWorkspace() {
    await guarded(async () => {
      showAlert('');
      try {
        await api('POST', '/api/start', { mode: 'workspace' });
        handleSessionLoss();
        state.leftRole = null;
        await refreshAll();
        if (!state.ws) throw Object.assign(new Error('The service did not open a workspace.'), { status: 500 });
        setWsNotice('ok', 'Synthetic workspace started. You are the owner.');
        queueFocus('ws-title');
      } catch (err) {
        if (err.status === 401) handleSessionLoss();
        showAlert(errorText(err));
      }
    });
  }

  // Joining always starts from a fresh local context: no case, selection, draft or pending retry
  // from a previous role can leak into the joined member's view.
  async function joinWorkspace(code) {
    const c = String(code || '').trim();
    if (!c) { showAlert('Enter the invite code you were given.'); focusEl('join-code'); return; }
    await guarded(async () => {
      showAlert('');
      try {
        await api('POST', '/api/workspace', { action: 'join', code: c });
        handleSessionLoss();
        state.leftRole = null;
        await refreshAll();
        if (!state.ws) throw Object.assign(new Error('The service did not return a workspace view.'), { status: 500 });
        const jc = byId('join-code'); if (jc) jc.value = '';
        setWsNotice('ok', `Joined the synthetic workspace as ${roleLabel(wsRole())}. This membership replaced any guest demo session in this browser.`);
        queueFocus('ws-title');
      } catch (err) {
        // A browser that is still joined as a non-owner member cannot join again until its cookie is cleared.
        const stillMember = state.leftRole && state.leftRole !== 'owner'
          ? ` This browser is still joined as ${roleLabel(state.leftRole)}; it can join again only after this site’s cookie is cleared. Reload the page to return to that workspace.`
          : '';
        if (err.status === 401) { handleSessionLoss(); showAlert('That invite code was not accepted or has been revoked. Ask the owner for a new code.'); return; }
        showAlert((err.status === 400 || err.status === 403 || err.status === 404 || err.status === 409
          ? `That invite code was not accepted: ${err.message}`
          : errorText(err)) + stillMember);
        queueFocus('join-code');
      }
    });
  }

  const ACTION_DONE = {
    invite: 'Invite created. Share the code only with the intended synthetic participant.',
    revoke: 'Member revoked.',
    lead: 'Lead route recorded.',
    extract: 'Synthetic OCR extraction recorded. Check the observations and any manual review flags.',
    correct: 'Correction recorded against the approved fixture.',
    amend: 'Amendment recorded. The case was reloaded; any draft for an older case version was cleared.',
    disclose: 'Submission disclosed to partners.',
    withdraw: 'Disclosure withdrawn.',
    review: 'Partner review recorded.',
    retire: 'Claim retired.',
    checkpoint: 'Checkpoint saved.',
    restore: 'Checkpoint restored: lead routes are back to their saved state. Filing history, member access and disclosures were kept. The case was reloaded; drafts for older versions were cleared.',
    delete: 'Workspace deleted.'
  };
  const LEAD_NOTICE_DONE = 'SBI lead suggested from the approved synthetic notice and recorded as unconfirmed. It cites the source notice reference only; it is not a registry match.';

  // Mutations are frozen before sending. A network/5xx failure keeps the identical body (same key)
  // for "Retry"; 400/409 means it was not applied and the latest view is reloaded.
  async function wsAct(action, payload, focusAfter) {
    if (state.busy || !state.ws) return;
    const body = state.wsPending && state.wsPending.action === action && !payload
      ? state.wsPending
      : { action, key: newKey(), version: state.ws.version, ...(payload || {}) };
    state.wsPending = body;
    await guarded(async () => {
      let data;
      try {
        ({ data } = await api('POST', '/api/workspace', body));
      } catch (err) {
        if (err.status === 401) { handleSessionLoss(); showAlert(errorText(err)); return; }
        if (err.status === 400 || err.status === 403 || err.status === 409) {
          state.wsPending = null;
          setWsNotice('error', err.status === 409
            ? `Not applied: the workspace changed (${err.message}). The latest view is loaded — review it and try again.`
            : `Not applied: ${err.message}`);
          try { await refreshAll(); } catch (e) { if (e.status === 401) { handleSessionLoss(); showAlert(errorText(e)); } }
          return;
        }
        setWsNotice('error', `${errorText(err)} Use “Retry ${action}” — it resends the identical request with the same key.`);
        queueFocus('ws-retry-btn');
        return;
      }
      state.wsPending = null;
      if (action === 'invite' && data && typeof data === 'object') {
        state.lastInvite = { code: data.code, member: data.member, role: body.role, claim: body.claim };
      }
      if (action === 'delete') {
        handleSessionLoss();
        announce(ACTION_DONE.delete);
        showAlert('The synthetic workspace was deleted. Start again to continue.');
        queueFocus('start-btn');
        return;
      }
      setWsNotice('ok', action === 'lead' && body.origin === 'notice' ? LEAD_NOTICE_DONE : ACTION_DONE[action] || 'Done.');
      try { await refreshAll(); } catch (e) { if (e.status === 401) { handleSessionLoss(); showAlert(errorText(e)); return; } setWsNotice('error', errorText(e)); }
      if (focusAfter) queueFocus(focusAfter);
    });
  }

  // F09: prepare the itemised reply text (backend-owned; creates no event).
  async function prepareReply(claim) {
    if (!canAct() || retiredClaims().has(claim.id)) return;
    if (state.pending[`record:${claim.id}`]) return;
    const items = orderedSelection(claim);
    if (!items.length) {
      setNotice(claim.id, 'error', 'Select at least one item before preparing a reply.');
      render();
      return;
    }
    const version = state.data.version;
    await guarded(async () => {
      try {
        const { data, res } = await api('POST', '/api/reply', { claim: claim.id, version, items });
        let text = '';
        let filename = '';
        let manifest = null;
        if (typeof data === 'string') text = data;
        else if (data && typeof data === 'object') {
          text = data.text ?? data.reply ?? data.content ?? data.body ?? '';
          filename = data.filename || data.name || '';
          manifest = data.manifest ?? null;
          if (typeof text !== 'string') text = JSON.stringify(text, null, 2);
        }
        const cd = res.headers.get('content-disposition') || '';
        const m = /filename="?([^";]+)"?/i.exec(cd);
        if (!filename && m) filename = m[1];
        filename = (filename || `haqdaar-reply-${claim.id}-v${version}.txt`).replace(/[^\w.-]+/g, '_');
        if (!/synthetic/i.test(filename)) filename = `SYNTHETIC-${filename}`;
        if (!/\.txt$/i.test(filename)) filename += '.txt';
        clearReply(claim.id);
        const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
        state.reply[claim.id] = { version, items, sig: items.join('|'), text, filename, url, manifest };
        delete state.stale[claim.id];
        setNotice(claim.id, 'ok', `Reply text prepared for ${plural(items.length, 'item', 'items')}. Open the preview, check the exact text and the listed attachments, then confirm your review. ${NO_SEND}`);
        queueFocus(`reply-preview-${claim.id}-s`);
      } catch (err) {
        handleActionError(claim, err);
      }
    });
  }

  // F09: record a simulated submission. The request is frozen in sessionStorage before sending.
  async function record(claim) {
    if (state.busy || !canAct()) return;
    const slot = `record:${claim.id}`;
    let p = state.pending[slot];
    if (!p) {
      const reply = state.reply[claim.id];
      if (!reply || reply.version !== state.data.version || !state.reviewed[claim.id]) return;
      if (reply.sig !== orderedSelection(claim).join('|')) return;
      p = { key: newKey(), claim: claim.id, version: reply.version, items: reply.items.slice() };
      state.pending[slot] = p;
      savePending();
    }
    const body = { claim: p.claim, version: p.version, items: p.items, key: p.key };
    await guarded(async () => {
      try {
        await api('POST', '/api/record', body);
      } catch (err) {
        await settleFailure(claim, slot, err, 'simulated submission');
        return;
      }
      delete state.pending[slot];
      savePending();
      clearReply(claim.id);
      delete state.selection[claim.id]; // our own change: re-derive without a stale warning
      delete state.stale[claim.id];
      setNotice(claim.id, 'ok', 'Simulated submission recorded in the demo. Nothing was sent anywhere. You can now record a simulated receipt for it.');
      queueFocus('ack-btn');
      await resync();
    });
  }

  // F09: record a simulated receipt for the latest submission.
  async function acknowledge(claim) {
    if (state.busy || !canAct()) return;
    const slot = `ack:${claim.id}`;
    let p = state.pending[slot];
    if (!p) {
      const f = claimFlags(claim);
      if (!f.latest || f.receipt) return;
      const ref = f.latest.reference ?? f.latest.submission;
      p = { key: newKey(), claim: claim.id, version: state.data.version, submission: ref === null || ref === undefined ? null : String(ref) };
      state.pending[slot] = p;
      savePending();
    }
    const body = { claim: p.claim, version: p.version, key: p.key };
    await guarded(async () => {
      try {
        await api('POST', '/api/ack', body);
      } catch (err) {
        await settleFailure(claim, slot, err, 'simulated receipt');
        return;
      }
      delete state.pending[slot];
      savePending();
      setNotice(claim.id, 'ok', 'Simulated receipt recorded for the latest submission. This claim’s demo cycle is complete.');
      queueFocus('timeline-title');
      await resync();
    });
  }

  function eventMatchesKey(claim, key, wantAck) {
    return (claim.events || []).some((e) => isAck(e) === wantAck &&
      [e.reference, e.key].some((v) => v !== null && v !== undefined && String(v) === key));
  }

  // The server replays an identical key before its version check, so retrying a pending request is
  // always safe. A 400/409 therefore means this request was not recorded; network/5xx keeps it pending.
  async function settleFailure(claim, slot, err, label) {
    const p = state.pending[slot];
    if (err.status === 401) {
      handleSessionLoss();
      showAlert(errorText(err));
      return;
    }
    if (err.status === 409 || err.status === 400) {
      await resync();
      const fresh = state.data && state.data.claims.find((c) => c.id === claim.id);
      const landed = p && fresh && eventMatchesKey(fresh, p.key, slot.startsWith('ack:'));
      delete state.pending[slot];
      savePending();
      if (landed) {
        if (slot.startsWith('record:')) clearReply(claim.id);
        setNotice(claim.id, 'ok', `Your earlier ${label} had already been recorded — no duplicate was created.`);
        return;
      }
      if (slot.startsWith('record:')) clearReply(claim.id);
      const msg = err.status === 409
        ? `This ${label} was not recorded because the case changed (${err.message}). The latest version is loaded — review it and start again.`
        : `The demo service rejected this ${label}: ${err.message} Nothing was recorded.`;
      setNotice(claim.id, 'error', msg);
      return;
    }
    setNotice(claim.id, 'error', `${errorText(err)} Use “Retry ${label}” — it resends the identical request with the same key, so it cannot be recorded twice, even after reloading this page.`);
    queueFocus(slot.startsWith('ack:') ? 'ack-btn' : 'record-btn');
  }

  function handleActionError(claim, err) {
    if (err.status === 401) {
      handleSessionLoss();
      showAlert(errorText(err));
      return;
    }
    if (err.status === 409) {
      clearReply(claim.id);
      resync();
    }
    setNotice(claim.id, 'error', errorText(err) + (err.status === 0 || err.status >= 500 ? ' Preparing reply text records nothing, so trying again is safe.' : ''));
  }

  // Notices are shown inline and announced once through the live region (F12) rather than
  // re-announced on every re-render.
  function setNotice(claimId, type, text) {
    state.notice[claimId] = { type, text };
    announce(text);
  }

  function orderedSelection(claim) {
    const sel = state.selection[claim.id] || new Set();
    return claim.items.filter((i) => sel.has(i.id)).map((i) => i.id);
  }

  function changeSelection(claim, next, message) {
    state.selection[claim.id] = next;
    delete state.stale[claim.id];
    clearReply(claim.id);
    if (message) announce(message);
  }

  let focusTarget = null;
  function queueFocus(id) { focusTarget = id; }

  // ---------- rendering ----------
  function render() {
    const d = state.data;
    $('#start-btn').disabled = state.busy;
    $('#start-btn').textContent = state.busy && !d ? 'Starting…' : 'Start synthetic demo';
    for (const id of ['ws-start-btn', 'join-btn', 'join-code']) { const n = byId(id); if (n) n.disabled = state.busy; }
    const joinNote = byId('join-note');
    if (joinNote) {
      joinNote.textContent = leftNote(state.leftRole);
      joinNote.hidden = !state.leftRole || !!state.ws;
    }

    // F12: keep keyboard focus stable across full re-renders.
    const ae = document.activeElement;
    const lost = !ae || ae === document.body;
    const activeId = !lost && ae.id ? ae.id : null;

    if (state.ws || d) $('#intro').hidden = true;
    const caseNav = byId('case-nav');
    if (caseNav) caseNav.hidden = !d;
    $('#ws-panel').hidden = !state.ws;
    if (state.ws) renderWorkspace(state.ws);
    if (!d) {
      if (state.ws) {
        $('#workspace').hidden = true;
        $('#version-label').textContent = `Workspace version ${state.ws.version ?? '—'} · ${WS_ROLES[wsRole()] || wsRole()} · synthetic`;
        restoreFocus(activeId, lost);
      }
      return;
    }
    $('#workspace').hidden = false;

    $('#version-label').textContent = `Case version ${d.version}${d.synthetic ? ' · synthetic' : ''}` +
      (state.ws ? ` · workspace v${state.ws.version ?? '—'} · ${WS_ROLES[wsRole()] || wsRole()}` : '');
    $('#restart-btn').disabled = state.busy;
    $('#restart-btn').hidden = !canAct();
    renderOverview(d);
    renderTabs(d);
    renderPanel(d);
    renderEvidence(d);
    renderSources(d);
    renderSidebarCounts(d);
    restoreFocus(activeId, lost);
  }

  function renderSidebarCounts(d) {
    const n = byId('sb-open-count');
    if (!n) return;
    const open = d.claims.reduce((sum, c) => sum + c.items.filter((i) => ACTIONABLE.has(i.status)).length, 0);
    n.textContent = open ? String(open) : '';
    n.setAttribute('aria-label', `${plural(open, 'open request', 'open requests')} across both claims`);
  }

  function restoreFocus(activeId, lost) {
    const target = focusTarget || activeId || (lost ? state.lastFocus : null);
    if (target) {
      const n = byId(target);
      if (n && n !== document.activeElement && !n.disabled && !n.closest('[hidden]')) n.focus({ preventScroll: false });
    }
    // A queued target that is disabled during a busy render is retried on the final (idle) render.
    const applied = focusTarget && document.activeElement && document.activeElement.id === focusTarget;
    if (applied || !state.busy) focusTarget = null;
  }

  function personName(id) {
    const p = (state.data.people || []).find((x) => x.id === id);
    return p ? p.name : null;
  }

  function subjectLabel(subject) {
    const d = state.data;
    const pn = personName(subject);
    if (pn) return pn;
    for (const c of d.claims) {
      if (c.id === subject) return c.institution;
      const it = c.items.find((i) => i.id === subject);
      if (it) return `${c.institution}: ${it.wording}`;
    }
    return subject;
  }

  function renderOverview(d) {
    $('#family-name').textContent = `${d.family || 'Fictitious family'} — fictitious example case. Two separate claims share some evidence but keep their own submission history.`;
    const ul = $('#people');
    ul.replaceChildren(...(d.people || []).map((p) =>
      el('li', { class: 'person' },
        el('span', { class: 'avatar', 'aria-hidden': 'true' }, (p.name || '?').trim().charAt(0)),
        el('span', null, el('strong', null, p.name), el('span', { class: 'role' }, p.role)))));
    const counts = { supplied: 0, missing: 0, clarify: 0, ready: 0 };
    let total = 0;
    for (const c of d.claims) for (const i of c.items) if (i.status in counts) { counts[i.status]++; total++; }
    $('#summary').replaceChildren(
      el('p', { class: 'metric-caption' }, `Case-wide · ${plural(total, 'requested item', 'requested items')} across ${d.claims.map((c) => shortName(c)).join(' and ')}`),
      el('dl', { class: 'metric-row' }, ...STATUS_ORDER.map((k) =>
        el('div', { class: `metric m-${k}` },
          el('dt', null, STATUS[k].label),
          el('dd', null, String(counts[k]))))));
  }

  // F12: tabs stack vertically below 640px (see style.css); expose the matching orientation.
  // Arrow keys in both axes move between tabs regardless.
  const wideTabs = window.matchMedia ? window.matchMedia('(min-width: 640px)') : null;
  function syncTabOrientation() {
    const wrap = $('#claim-tabs');
    if (wrap) wrap.setAttribute('aria-orientation', !wideTabs || wideTabs.matches ? 'horizontal' : 'vertical');
  }
  if (wideTabs) {
    if (wideTabs.addEventListener) wideTabs.addEventListener('change', syncTabOrientation);
    else if (wideTabs.addListener) wideTabs.addListener(syncTabOrientation);
  }

  function renderTabs(d) {
    syncTabOrientation();
    const wrap = $('#claim-tabs');
    wrap.replaceChildren(...d.claims.map((c, idx) => {
      const open = c.items.filter((i) => ACTIONABLE.has(i.status)).length;
      const f = claimFlags(c);
      const recorded = f.latest && f.latest.reply;
      const parts = [];
      if (state.pending[`record:${c.id}`] || state.pending[`ack:${c.id}`]) parts.push('Retry pending');
      parts.push(open ? `${open} open` : 'No open items');
      if (recorded && !f.acknowledged) parts.push('Receipt pending');
      else if (recorded && f.acknowledged) parts.push('Receipt recorded');
      else if (f.submitted) parts.push(`Last sent ${fmtDate(f.latest.at)}`);
      const selected = c.id === state.active;
      return el('button', {
        type: 'button', role: 'tab', id: `tab-${idx}`, class: 'tab',
        'aria-selected': selected ? 'true' : 'false', 'aria-controls': 'claim-panel',
        tabindex: selected ? '0' : '-1', 'data-claim': c.id,
        onclick: () => { state.active = c.id; setChosen(true); render(); },
        onkeydown: (e) => tabKeys(e, idx)
      },
      el('span', { class: 'tab-title' }, c.institution),
      CLAIM_BLURB[c.id] ? el('span', { class: 'tab-blurb' }, CLAIM_BLURB[c.id]) : null,
      el('span', { class: 'tab-sub' }, parts.join(' · ')));
    }));
    const activeIdx = d.claims.findIndex((c) => c.id === state.active);
    $('#claim-panel').setAttribute('aria-labelledby', `tab-${activeIdx}`);
  }

  function tabKeys(e, idx) {
    const n = state.data.claims.length;
    let next = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (idx + 1) % n;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (idx - 1 + n) % n;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = n - 1;
    if (next === null) return;
    e.preventDefault();
    state.active = state.data.claims[next].id;
    queueFocus(`tab-${next}`);
    render();
  }

  function renderPanel(d) {
    const claim = d.claims.find((c) => c.id === state.active);
    const panel = $('#claim-panel');
    if (!claim) { panel.replaceChildren(el('p', null, 'No claims in this case.')); return; }
    const flags = claimFlags(claim);
    const sel = state.selection[claim.id] || new Set();
    const reply = state.reply[claim.id];
    const replyCurrent = !!(reply && reply.version === d.version && reply.sig === orderedSelection(claim).join('|'));
    const notice = state.notice[claim.id];
    const stale = state.stale[claim.id];
    const retired = retiredClaims().has(String(claim.id));

    panel.replaceChildren(...[
      canAct() ? renderFlow(claim) : null,
      el('header', { class: 'claim-head' },
        el('div', { class: 'claim-head-row' },
          el('div', null,
            el('h3', null, claim.institution),
            el('p', { class: 'claim-role' }, `${claim.role} · ${claim.locator || 'route not stated'}`)),
          el('span', { class: 'tag tag-synthetic' }, 'Synthetic')),
        claimNote(claim) ? el('p', { class: 'notice warn claim-note' }, el('strong', null, 'Separate claim. '), claimNote(claim)) : null,
        el('details', { class: 'disclosure', id: `policy-${claim.id}`, open: state.open.has(`policy-${claim.id}`),
          ontoggle: (e) => toggleOpen(`policy-${claim.id}`, e.currentTarget.open) },
        el('summary', { id: `policy-${claim.id}-s` }, 'Policy pack, route and official sources'),
        el('div', { class: 'disclosure-body' },
          el('dl', { class: 'facts' },
            el('div', null, el('dt', null, 'Route'), el('dd', null, claim.locator || '—')),
            el('div', null, el('dt', null, 'Policy pack'), el('dd', { class: 'mono' }, claim.policy || 'unknown')),
            el('div', null, el('dt', null, 'Official guidance'), el('dd', null, sourceLink(claim.source)))),
          el('p', { class: 'small' }, el('strong', null, 'Source dates and scope: '), sourceCaveat(claim),
            ' Statuses below are this demo’s reconciliation, not a confirmation from the institution.'),
          sectionApplicabilityText(claim)
            ? el('p', { class: 'small' }, el('strong', null, 'Dated statement (separate from the general effective date): '), sectionApplicabilityText(claim))
            : null,
          renderRuleSources(claim)))),
      retired ? el('p', { class: 'notice error' }, 'This claim was retired in the synthetic workspace. No new reply can be prepared for it.') : null,
      ...(canAct() ? [
        el('section', { class: 'flow-step', id: `step-2-${claim.id}`, 'aria-labelledby': `step-h-2-${claim.id}` },
          stepHeading(claim, 2, 'Check what’s needed', `What ${shortName(claim)} asked for, what is on file for ${shortName(claim)}, and what the reply will say about each item.`),
          renderGlance(claim),
          stale ? el('p', { class: 'notice error' }, stale) : null,
          notice ? el('p', { class: `notice ${notice.type}` }, notice.text) : null,
          renderItems(claim, sel),
          renderRationale(claim, flags)),
        el('section', { class: 'flow-step', id: `step-3-${claim.id}`, 'aria-labelledby': `step-h-3-${claim.id}` },
          stepHeading(claim, 3, 'Review and download the reply', `Prepare the exact reply text to ${claim.institution}, read it, then save a copy if you want one.`),
          renderReview(claim, sel, reply, replyCurrent)),
        el('section', { class: 'flow-step', id: `step-4-${claim.id}`, 'aria-labelledby': `step-h-4-${claim.id}` },
          stepHeading(claim, 4, 'Log the simulated submission and receipt', 'Downloading the reply only saves a file on this device. Recording logs a simulated event inside this demo. Nothing is sent to any institution.'),
          renderRecord(claim, flags, reply, replyCurrent),
          renderTimeline(claim, flags))
      ] : [
        el('p', { class: 'notice ok' }, `Read-only view for the ${WS_ROLES[wsRole()] || wsRole()} role. Only the workspace owner can select items, prepare replies or record simulated events.`),
        renderGlance(claim),
        renderItemsReadOnly(claim),
        renderTimeline(claim, flags)
      ]),
      renderRelatedEvidence(claim)
    ].filter((c) => c !== null && c !== undefined && c !== false));
  }

  function stepHeading(claim, n, title, text) {
    const current = canAct() && flowState(claim).view === n - 1;
    return el('div', { class: `step-head ${current ? 'is-current' : ''}` },
      el('p', { class: 'step-kicker' }, `Step ${n} of 4`, current ? ' · current step' : ''),
      el('h4', { id: `step-h-${n}-${claim.id}`, tabindex: '-1', class: 'step-title' }, title),
      el('p', { class: 'step-text' }, text));
  }

  // Status breakdown for the selected claim only, from the same items the list shows.
  function renderGlance(claim) {
    const counts = STATUS_ORDER.map((k) => [k, claim.items.filter((i) => i.status === k).length]).filter(([, n]) => n);
    const total = claim.items.length;
    return el('figure', { class: 'glance', 'aria-labelledby': `glance-${claim.id}` },
      el('figcaption', { id: `glance-${claim.id}`, class: 'glance-title' },
        `${shortName(claim)} at a glance · ${plural(total, 'requested item', 'requested items')}`),
      el('div', { class: 'glance-bar', 'aria-hidden': 'true' }, counts.map(([k, n]) =>
        el('span', { class: `seg m-${k}`, style: `flex-grow:${n}` }))),
      el('ul', { class: 'glance-legend' }, counts.map(([k, n]) =>
        el('li', null, el('span', { class: `key m-${k}`, 'aria-hidden': 'true' }), `${STATUS[k].label}: `, el('strong', null, String(n)), ` of ${total}`))));
  }

  function dateLine(rec) {
    if (!rec || (!rec.date && !rec.dateKind)) return null;
    const kind = String(rec.dateKind || 'date').replace(/[-_]/g, ' ');
    return `${kind}: ${rec.date || 'unknown'}`;
  }

  function isUnknownValue(v) {
    return v === null || v === undefined || v === '' || (typeof v === 'string' && /^\s*unknown\s*$/i.test(v));
  }

  // claim.effectiveDate: a date string, "unknown"/null, or an object such as {date, kind, note}.
  // Only a stated value is shown as the legal effective date; anything else is reported as unknown.
  function effectiveDateText(claim) {
    const v = claim && claim.effectiveDate;
    if (hasDateKind(v)) {
      // A kinded date (e.g. section applicability) is shown separately by sectionApplicabilityText;
      // it is never presented as the generic legal effective date.
      const general = v.general ?? v.generic;
      if (isUnknownValue(general) || typeof general === 'object') return 'Legal effective date (general): unknown — the dated statement for this claim is shown separately below and applies only as described there.';
      return `Legal effective date (general): ${general}.`;
    }
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      const date = v.date ?? v.value;
      const note = v.note ?? v.detail ?? v.reason;
      if (isUnknownValue(date)) return `Legal effective date: unknown${note ? ` (${note})` : ''}.`;
      return `Legal effective date: ${date}${note ? ` (${note})` : ''}.`;
    }
    if (isUnknownValue(v)) return 'Legal effective date: unknown — the sources here do not state when these rules took legal effect.';
    return `Legal effective date: ${typeof v === 'object' ? describe(v) : String(v)}.`;
  }

  // claim.scope: free text or an object describing where the guidance applies.
  function applicabilityText(claim) {
    const v = claim && claim.scope;
    const text = isUnknownValue(v) ? null : (typeof v === 'object' ? describe(v) : String(v));
    return text && text !== '—'
      ? `Applicability: ${text}. Shown here for this fictitious example only.`
      : 'Applicability: not stated; shown here for this fictitious example only.';
  }

  function hasDateKind(v) {
    return !!(v && typeof v === 'object' && !Array.isArray(v) && !isUnknownValue(v.kind));
  }

  // claim.effectiveDate = {kind, date?, section?, text?/note?}: e.g. kind "section-applicability".
  // Returns null unless a kind is supplied.
  function sectionApplicabilityText(claim) {
    const v = claim && claim.effectiveDate;
    if (!hasDateKind(v)) return null;
    const raw = String(v.kind).replace(/[-_]+/g, ' ').trim();
    const label = raw.charAt(0).toUpperCase() + raw.slice(1);
    const section = v.section ?? v.provision;
    const date = v.date ?? v.value;
    const note = v.text ?? v.note ?? v.detail ?? v.reason;
    const parts = [];
    if (!isUnknownValue(section)) parts.push(typeof section === 'object' ? describe(section) : String(section));
    parts.push(`date ${isUnknownValue(date) ? 'not stated' : (typeof date === 'object' ? describe(date) : String(date))}`);
    if (!isUnknownValue(note)) parts.push(typeof note === 'object' ? describe(note) : String(note));
    return `${label}: ${parts.join(' — ')}. This applies only as stated and is not a general legal effective date.`;
  }

  // claim.reviewedOn: when the external guidance was last reviewed. Omitted when not supplied.
  function reviewedText(claim) {
    const r = claim && claim.reviewedOn;
    if (isUnknownValue(r) || typeof r === 'object') return 'External official guidance.';
    return `External official guidance, reviewed ${r}.`;
  }

  function sourceCaveat(claim) {
    return `${reviewedText(claim)} ${DATE_KINDS_NOTE} ${effectiveDateText(claim)} ${applicabilityText(claim)}`;
  }

  // Claim-level rule sources: [{id,title,url,locator,detail,dateKind,date}]. dateKind distinguishes
  // e.g. a review date from an effective date; the UI never treats one as the other.
  function renderRuleSources(claim) {
    const rs = Array.isArray(claim.ruleSources) ? claim.ruleSources : [];
    if (!rs.length) return null;
    return el('section', { class: 'rule-sources', 'aria-labelledby': `rs-${claim.id}` },
      el('h4', { id: `rs-${claim.id}` }, 'Rule sources for this claim'),
      el('ul', { class: 'cite-list' }, rs.map((s) => el('li', { id: `rs-${claim.id}-${s.id}` },
        sourceLink(s.url, s.title || s.id),
        el('span', { class: 'small' }, ' · ID ', mono(s.id)),
        s.locator ? el('span', { class: 'small cite-line' }, `Locator: ${s.locator}`) : null,
        s.detail ? el('span', { class: 'small cite-line' }, s.detail) : null,
        dateLine(s) ? el('span', { class: 'small cite-line' }, dateLine(s)) : null))),
      el('p', { class: 'small' }, `${DATE_KINDS_NOTE} ${effectiveDateText(claim)}`),
      sectionApplicabilityText(claim) ? el('p', { class: 'small' }, sectionApplicabilityText(claim)) : null);
  }

  // Item citations are citation records. A record may be a source ID string, or an object that names
  // its source (source / sourceId / ruleSource / id) and may add its own locator, detail or date.
  function citationRecords(claim, item) {
    const list = Array.isArray(item.citations) ? item.citations : [];
    const rs = Array.isArray(claim.ruleSources) ? claim.ruleSources : [];
    return list.map((c) => {
      if (typeof c === 'string') return { ...(rs.find((s) => s.id === c) || { id: c, unresolved: true }) };
      if (!c || typeof c !== 'object') return { id: String(c), unresolved: true };
      const ref = c.source ?? c.sourceId ?? c.ruleSource ?? c.id;
      const base = rs.find((s) => s.id === ref);
      return { ...(base || {}), ...c, id: ref ?? c.id, unresolved: !base && !c.url };
    });
  }

  function renderCitations(claim, item) {
    const recs = citationRecords(claim, item);
    if (!recs.length) return el('p', { class: 'small' }, 'No citation records for this item.');
    return el('ul', { class: 'cite-list small' }, recs.map((r) => el('li', null,
      r.url ? sourceLink(r.url, r.title || r.id) : el('span', null, r.title || 'Citation ', mono(r.id || 'unknown')),
      r.unresolved ? el('span', null, ' — not found among this claim’s rule sources; treat as unverified') : null,
      r.locator ? el('span', { class: 'cite-line' }, `Locator: ${r.locator}`) : null,
      r.detail ? el('span', { class: 'cite-line' }, r.detail) : null,
      dateLine(r) ? el('span', { class: 'cite-line' }, dateLine(r)) : null)));
  }

  function renderItemsReadOnly(claim) {
    return el('section', { class: 'items', 'aria-labelledby': `ro-${claim.id}` },
      el('h4', { id: `ro-${claim.id}` }, 'Requirements (read-only)'),
      el('ul', { class: 'item-list' }, claim.items.map((item) => {
        const st = STATUS[item.status] || { label: String(item.status), hint: 'Unrecognised status from the case service', cls: '' };
        const detId = `det-${claim.id}-${item.id}`;
        return el('li', { class: 'item' },
          el('div', { class: 'item-body' },
            el('p', { class: 'item-wording' }, item.wording),
            el('div', { class: 'item-meta' },
              el('span', { class: `badge ${st.cls}` }, st.label),
              el('span', { class: 'small' }, item.revision ? `Revision on file: ${item.revision}` : 'No revision on file'),
              item.reason ? el('p', { class: 'reason' }, item.reason) : null,
              itemNote(claim, item) ? el('p', { class: 'reason small' }, itemNote(claim, item)) : null),
            el('details', { class: 'preview', id: detId, open: state.open.has(detId), ontoggle: (e) => toggleOpen(detId, e.currentTarget.open) },
              el('summary', { id: `${detId}-s` }, 'Exact evidence, manifest references and source',
                el('span', { class: 'sr-only' }, ` for “${item.wording}”`)),
              renderRowDetail(claim, item))));
      })));
  }

  // Guided flow: progress comes from the selected claim's real state; the viewed step is the user's.
  function flowState(claim) {
    const d = state.data;
    const flags = claimFlags(claim);
    const reply = state.reply[claim.id];
    const replyCurrent = !!(reply && reply.version === d.version && reply.sig === orderedSelection(claim).join('|'));
    const recorded = !!(flags.latest && flags.latest.reply) && !state.pending[`record:${claim.id}`];
    const done = [
      state.chosen,
      replyCurrent || recorded,
      (replyCurrent && !!state.reviewed[claim.id]) || recorded,
      recorded && flags.acknowledged && !state.pending[`ack:${claim.id}`]
    ];
    const first = done.findIndex((x) => !x);
    const auto = first === -1 ? 3 : first;
    const view = Number.isInteger(state.viewStep[claim.id]) ? state.viewStep[claim.id] : auto;
    return { done, auto, view, flags, replyCurrent, recorded };
  }

  const FLOW_LABELS = ['Choose a claim', 'Check what’s needed', 'Review and download the reply', 'Log the simulated submission and receipt'];

  function goStep(claim, n) {
    state.viewStep[claim.id] = n;
    render();
    focusFlowHeading();
  }

  function focusFlowHeading() {
    const claim = state.data && state.data.claims.find((c) => c.id === state.active);
    if (!claim) return;
    const view = flowState(claim).view;
    const target = view === 0 ? byId('flow-title') : byId(`step-h-${view + 1}-${claim.id}`);
    if (!target) return;
    target.setAttribute('tabindex', '-1');
    (target.closest('.step-head, .flow') || target).scrollIntoView({ block: 'start' });
    target.focus({ preventScroll: true });
  }

  function nextAction(claim, fs, sel) {
    const short = shortName(claim);
    const reviewed = !!state.reviewed[claim.id];
    const recSlot = state.pending[`record:${claim.id}`];
    const ackSlot = state.pending[`ack:${claim.id}`];
    switch (fs.view) {
      case 0: return { label: `Review ${short} request`, text: `Opens ${short}’s requested items. ${CLAIM_BLURB[claim.id] || ''}`,
        run: () => { setChosen(true); goStep(claim, 1); } };
      case 1: return sel.size
        ? { label: 'Review reply', text: `Moves to the reply for the ${plural(sel.size, 'ticked item', 'ticked items')}. Nothing is prepared or sent yet.`, run: () => goStep(claim, 2) }
        : { label: 'Review reply', text: 'Tick at least one requested item first. Only ticked items go into the reply.', disabled: true };
      case 2:
        if (recSlot) return { label: 'Go to retry', text: 'An earlier simulated submission did not confirm. Retry it in step 4.', run: () => goStep(claim, 3) };
        if (!sel.size) return { label: 'Back to requested items', text: 'No items are ticked, so there is no reply to prepare.', run: () => goStep(claim, 1) };
        if (!fs.replyCurrent) return { label: 'Prepare reply', text: `Builds the exact reply text to ${claim.institution} for ${plural(sel.size, 'ticked item', 'ticked items')}.`,
          run: async () => { await prepareReply(claim); state.open.add(`reply-preview-${claim.id}`); render(); focusEl(`reply-preview-${claim.id}-s`); } };
        if (!reviewed) return { label: 'Read the reply text', text: 'Read the preview below and confirm you reviewed it. Download reply saves a copy on this device.',
          run: () => { state.open.add(`reply-preview-${claim.id}`); render(); focusEl(`reply-preview-${claim.id}-s`); } };
        return { label: 'Continue to logging', text: 'The reviewed reply is ready to log as a simulated submission.', run: () => goStep(claim, 3) };
      default:
        if (recSlot) return { label: 'Retry simulated submission', text: 'Resends the identical request with the same key. It cannot be recorded twice.', run: () => record(claim) };
        if (ackSlot) return { label: 'Retry simulated receipt', text: 'Resends the identical receipt request with the same key.', run: () => acknowledge(claim) };
        if (fs.replyCurrent && reviewed) return { label: 'Record simulated submission', text: `Logs that the reviewed reply was submitted to ${short}. Nothing is sent.`, run: () => record(claim) };
        if (fs.recorded && !fs.flags.acknowledged) return { label: 'Record simulated receipt', text: `Logs a simulated receipt from ${short} for submission ${fs.flags.latest.reference}.`, run: () => acknowledge(claim) };
        if (fs.recorded && fs.flags.acknowledged) {
          const other = state.data.claims.find((c) => c.id !== claim.id);
          return other
            ? { label: `Switch to ${shortName(other)}`, text: `${short} has a recorded submission and receipt. ${shortName(other)} keeps its own separate history.`,
              run: () => { state.active = other.id; render(); focusFlowHeading(); } }
            : { label: 'Done', text: 'A simulated receipt is recorded for the latest submission.', disabled: true };
        }
        return { label: 'Back to reply review', text: 'Prepare and review the reply first; recording needs a reviewed reply.', run: () => goStep(claim, 2) };
    }
  }

  function renderFlow(claim) {
    const fs = flowState(claim);
    const sel = state.selection[claim.id] || new Set();
    const act = nextAction(claim, fs, sel);
    return el('section', { class: 'flow', 'aria-labelledby': 'flow-title' },
      el('nav', { class: 'flow-nav', 'aria-label': `Steps for ${claim.institution}` },
        el('ol', null, FLOW_LABELS.map((label, i) => el('li', {
          class: `${fs.done[i] ? 'done' : ''} ${i === fs.view ? 'current' : ''}`
        }, el('button', {
          type: 'button', id: `flow-step-${i + 1}`, class: 'flow-step-btn', 'aria-current': i === fs.view ? 'step' : null,
          disabled: state.busy, onclick: () => goStep(claim, i)
        },
        el('span', { class: 'flow-n', 'aria-hidden': 'true' }, fs.done[i] && i !== fs.view ? '✓' : String(i + 1)),
        el('span', { class: 'flow-label' }, label),
        el('span', { class: 'sr-only' }, fs.done[i] ? ' (done)' : ' (not done)')))))),
      el('div', { class: 'flow-current' },
        el('p', { class: 'flow-kicker' }, `Step ${fs.view + 1} of 4 · ${claim.institution}`),
        el('h3', { id: 'flow-title', tabindex: '-1' }, FLOW_LABELS[fs.view]),
        el('p', { class: 'flow-text' }, act.text),
        el('div', { class: 'flow-actions' },
          el('button', { type: 'button', class: 'btn primary', id: 'flow-next', disabled: state.busy || !!act.disabled, onclick: act.run }, act.label),
          el('button', { type: 'button', class: 'btn ghost', id: 'flow-back', disabled: state.busy || fs.view === 0,
            onclick: () => goStep(claim, Math.max(0, fs.view - 1)) }, 'Back'))));
  }

  function renderRationale(claim, flags) {
    const by = (s) => claim.items.filter((i) => i.status === s);
    const open = claim.items.filter((i) => ACTIONABLE.has(i.status));
    const supplied = by('supplied');
    const ready = by('ready');
    let why;
    if (open.length) {
      why = `The demo reconciliation found ${plural(open.length, 'open item', 'open items')} (${open.map((i) => STATUS[i.status].label.toLowerCase()).join(', ')}), so a reply covering only those is suggested and pre-selected. ` +
        (supplied.length ? `${supplied.length === 1 ? '1 item is' : `${supplied.length} items are`} already supplied with a recorded revision; in a real case including them again could create duplicate or conflicting copies. ` : '') +
        (ready.length ? 'Ready items are attachments: they are included only if you tick them yourself.' : '');
    } else if (!flags.submitted) {
      why = 'No submission is recorded for this claim and every item is ready or already supplied. Nothing is pre-selected: to try the reply flow, tick the ready items you want to include as attachments.';
    } else if (!flags.acknowledged) {
      why = 'A simulated submission is recorded. The next demo step is to record a simulated receipt for that latest submission.';
    } else {
      why = 'A simulated receipt is recorded for the latest submission. Nothing further is suggested in this demo.';
    }
    return el('details', { class: 'rationale disclosure', id: `why-d-${claim.id}`, open: state.open.has(`why-d-${claim.id}`),
      ontoggle: (e) => toggleOpen(`why-d-${claim.id}`, e.currentTarget.open), 'data-feature': 'F08' },
      el('summary', { id: `why-${claim.id}` }, 'Why these items are ticked'),
      el('p', null, why),
      el('p', { class: 'alt' }, el('strong', null, 'Alternative (for a real matter): '),
        'skip the prepared reply, read the institution’s ', sourceLink(claim.source, 'official guidance'),
        ' yourself, or consult a qualified adviser. Slower, but it does not rely on this demo’s reconciliation. Do not contact any institution about this fictitious case.'));
  }

  // F08: reconcile items — one row per requirement with expandable exact evidence, manifest references and source.
  // F08: reconcile items — one row per requirement: what was asked, what is on file, what happens next.
  function renderItems(claim, sel) {
    const locked = state.busy;
    const short = shortName(claim);
    const fs = el('fieldset', { class: 'items', 'data-feature': 'F08' },
      el('legend', null, el('span', { class: 'list-title' }, 'Requested items'),
        el('span', { class: 'list-count' }, ` · ${sel.size} of ${claim.items.length} ticked for the reply`)));
    const tools = el('div', { class: 'item-tools' },
      el('button', { type: 'button', class: 'btn ghost small-btn', id: `sel-open-${claim.id}`, disabled: locked,
        onclick: () => {
          const next = suggestedSelection(claim);
          changeSelection(claim, next, `${plural(next.size, 'suggested item', 'suggested items')} selected.`);
          render();
        } }, 'Select suggested'),
      el('button', { type: 'button', class: 'btn ghost small-btn', id: `sel-clear-${claim.id}`, disabled: locked || sel.size === 0,
        onclick: () => { changeSelection(claim, new Set(), 'Selection cleared.'); queueFocus(`sel-open-${claim.id}`); render(); } }, 'Clear selection'));
    fs.append(tools);
    const list = el('ul', { class: 'item-list' });
    for (const item of claim.items) {
      const st = STATUS[item.status] || { label: String(item.status), hint: 'Unrecognised status from the case service', cls: '' };
      const cbId = `cb-${claim.id}-${item.id}`;
      const detId = `det-${claim.id}-${item.id}`;
      const checked = sel.has(item.id);
      const prior = item.status === 'supplied' ? submissionsIncluding(claim, item).at(-1) : null;
      const elsewhere = item.revision ? state.data.claims.filter((c) => c.id !== claim.id)
        .map((c) => [c, submissionsIncluding(c, item).at(-1)]).filter(([, e]) => e) : [];
      const next = {
        supplied: `Recorded for ${short}${prior ? ` in ${prior.reference} (${fmtDate(prior.at)})` : ''}. Include again only if ${short} asks for another copy.`,
        ready: `Revision ${item.revision} is available to include. Tick it to attach it to this reply.`,
        missing: `Nothing on file yet. The reply tells ${short} this item is still open.`,
        clarify: `The reply asks ${short} to say exactly what it needs.`
      }[item.status] || st.hint;
      list.append(el('li', { class: `item ${checked ? 'checked' : ''}` },
        el('input', { type: 'checkbox', id: cbId, checked, disabled: locked, 'aria-describedby': `${cbId}-d`,
          onchange: (e) => {
            const s = new Set(state.selection[claim.id] || []);
            if (e.target.checked) s.add(item.id); else s.delete(item.id);
            changeSelection(claim, s);
            render();
          } }),
        el('div', { class: 'item-body' },
          el('div', { class: 'item-top' },
            el('label', { for: cbId, class: 'item-wording' }, itemTitle(claim, item)),
            el('span', { class: `badge ${st.cls}` }, st.label)),
          el('div', { id: `${cbId}-d`, class: 'item-meta' },
            el('p', { class: 'item-asked' }, el('span', { class: 'asked-label' }, `${short} asked: `), `“${item.wording}”`),
            el('p', { class: 'item-next' }, el('strong', null, 'Next: '), next),
            elsewhere.length ? el('p', { class: 'item-cross' }, elsewhere.map(([c, e]) =>
              `The same revision was sent to ${shortName(c)} in ${e.reference}; that does not count as sent to ${short}.`)) : null,
            itemNote(claim, item) ? el('p', { class: 'reason small' }, itemNote(claim, item)) : null,
            checked && item.status === 'supplied' ? el('p', { class: 'reason' }, `Ticked although already supplied (revision ${item.revision || 'unknown'}). Including it again could create duplicate or conflicting copies.`) : null,
            el('p', { class: 'sr-only' }, `${st.hint}. ${item.reason || ''}`)),
          el('details', { class: 'preview', id: detId, open: state.open.has(detId), ontoggle: (e) => toggleOpen(detId, e.currentTarget.open) },
            el('summary', { id: `${detId}-s` }, 'Evidence, prior submissions and source',
              el('span', { class: 'sr-only' }, ` for “${item.wording}”`)),
            renderRowDetail(claim, item)))));
    }
    fs.append(list);
    return fs;
  }

  function renderRowDetail(claim, item) {
    const evs = evidenceFor(item);
    const subs = submissionsIncluding(claim, item);
    return el('div', null,
      el('p', { class: 'h4' }, 'Exact evidence text'),
      evs.length
        ? evs.map(({ ev, via }) => el('div', null,
          el('p', { class: 'small' }, el('strong', null, ev.title), ` · ${via} · `, evidenceLink(ev, 'Show in “Evidence on file”')),
          el('pre', { tabindex: '0', 'aria-label': `Exact text of ${ev.title}` }, ev.text)))
        : el('p', { class: 'small' }, 'No evidence document is linked to this requirement by the case service.'),
      el('p', { class: 'h4' }, 'Manifest references'),
      el('ul', { class: 'small' },
        el('li', null, 'Claim: ', mono(claim.id)),
        el('li', null, 'Item: ', mono(item.id)),
        el('li', null, 'Revision: ', item.revision ? mono(item.revision) : 'none on file'),
        el('li', null, 'Policy pack: ', mono(claim.policy || 'unknown')),
        el('li', null, 'Evidence: ', evs.length ? joinNodes(evs.map(({ ev }) => mono(ev.id)), ', ') : 'none'),
        el('li', null, 'Recorded submissions containing this item: ',
          subs.length ? joinNodes(subs.map((e) => mono(e.reference)), ', ') : 'none')),
      Array.isArray(item.citations) ? [el('p', { class: 'h4' }, 'Citations'), renderCitations(claim, item)] : null,
      el('p', { class: 'h4' }, 'Source'),
      el('p', { class: 'small' }, sourceLink(claim.source, 'Official guidance for this route'), ' — ', sourceCaveat(claim),
        ' The status shown is this demo’s reconciliation, not a confirmation from the institution.'));
  }

  // F09: review exactly what the reply covers and which attachments it references.
  function renderReview(claim, sel, reply, replyCurrent) {
    const items = claim.items.filter((i) => sel.has(i.id));
    const pendingRecord = state.pending[`record:${claim.id}`];
    const box = el('section', { class: 'review', 'aria-labelledby': `rev-${claim.id}`, 'data-feature': 'F09' },
      el('h5', { id: `rev-${claim.id}`, class: 'sub-title' }, 'Your reply'),
      el('p', { class: 'small' }, 'Addressed to ', el('strong', null, claim.institution), '. Fictitious text for review only.'));
    if (pendingRecord) {
      box.append(el('p', { class: 'small' }, 'A simulated submission for this claim is still awaiting confirmation. Retry it in “Simulated record” below before preparing a new reply.'));
    }
    if (!items.length) {
      box.append(el('p', { class: 'small' }, 'No items selected. Tick the requirements you want this reply to cover — only ticked items are ever included.'));
    } else {
      const openQs = items.filter((i) => ACTIONABLE.has(i.status));
      box.append(el('p', null, `The reply covers exactly ${plural(items.length, 'item', 'items')}${openQs.length ? `, ${openQs.length} of them still open` : ''}:`),
        el('ol', { class: 'review-list' }, items.map((i) => el('li', null, itemTitle(claim, i), ' ',
          el('span', { class: `badge ${(STATUS[i.status] || {}).cls || ''}` }, (STATUS[i.status] || { label: i.status }).label),
          el('span', { class: 'small' }, i.revision ? ` · revision ${i.revision}` : ' · no revision on file')))),
        el('p', { class: 'h4' }, 'Attachments referenced'),
        el('ul', { class: 'review-list' }, items.map((i) => {
          const evs = evidenceFor(i);
          return el('li', null, el('span', { class: 'small' }, `${i.wording}: `),
            evs.length ? joinNodes(evs.map(({ ev }) => evidenceLink(ev)), ', ') : el('span', { class: 'small' }, 'no document on file — addressed in the reply text only'));
        })),
        el('p', { class: 'small' }, 'Ready and already-supplied items are never added automatically; each attachment above is here because it is ticked.'));
    }
    box.append(el('button', { type: 'button', class: 'btn primary', id: 'prepare-btn',
      disabled: state.busy || !items.length || !!pendingRecord || retiredClaims().has(String(claim.id)), onclick: () => prepareReply(claim) },
    state.busy ? 'Working…' : replyCurrent ? 'Prepare again' : 'Prepare reply'));

    if (replyCurrent) {
      const prevId = `reply-preview-${claim.id}`;
      const opened = state.open.has(prevId);
      const reviewId = `reviewed-${claim.id}`;
      box.append(el('div', { class: 'download' },
        el('p', { class: 'small' }, el('strong', null, 'Fictitious demo text. '), 'Downloading is for review only. ', NO_SEND),
        el('a', { href: reply.url, download: reply.filename, class: 'btn secondary', id: 'download-link' },
          'Download reply (.txt)', el('span', { class: 'sr-only' }, ` — ${reply.filename}`)),
        el('details', { class: 'preview', id: prevId, open: opened,
          ontoggle: (e) => { const was = state.open.has(prevId); toggleOpen(prevId, e.currentTarget.open); if (was !== e.currentTarget.open) render(); } },
        el('summary', { id: `${prevId}-s` }, 'Review reply text'),
        el('pre', { tabindex: '0', 'aria-label': 'Exact reply text' }, reply.text || '(empty reply)')),
        reply.manifest !== null && reply.manifest !== undefined
          ? el('details', { class: 'preview', id: `reply-manifest-${claim.id}`, open: state.open.has(`reply-manifest-${claim.id}`),
            ontoggle: (e) => toggleOpen(`reply-manifest-${claim.id}`, e.currentTarget.open) },
          el('summary', { id: `reply-manifest-${claim.id}-s` }, 'Manifest returned with this reply'),
          el('pre', { tabindex: '0', 'aria-label': 'Reply manifest' }, typeof reply.manifest === 'string' ? reply.manifest : JSON.stringify(reply.manifest, null, 2)))
          : null,
        el('div', { class: 'item' },
          el('input', { type: 'checkbox', id: reviewId, checked: !!state.reviewed[claim.id], disabled: state.busy || !opened,
            'aria-describedby': `${reviewId}-d`,
            onchange: (e) => { state.reviewed[claim.id] = e.target.checked; if (!e.target.checked) delete state.reviewed[claim.id]; render(); } }),
          el('div', { class: 'item-body' },
            el('label', { for: reviewId, class: 'item-wording' },
              `I reviewed the exact reply text and each of the ${plural(items.length, 'item', 'items')} and attachments listed above.`),
            el('p', { id: `${reviewId}-d`, class: 'small' },
              opened ? 'This confirmation applies only to this prepared text; changing the selection or the case clears it.' : 'Open “Review reply text” first to enable this confirmation.'))),
        el('div', { class: 'action' },
          el('button', { type: 'button', class: 'btn ghost small-btn', id: `print-${claim.id}`,
            disabled: state.busy || !state.reviewed[claim.id], 'aria-describedby': `print-${claim.id}-d`,
            onclick: () => printDraft() }, 'Print reviewed draft'),
          el('p', { id: `print-${claim.id}-d`, class: 'small' }, state.reviewed[claim.id]
            ? 'Prints only the fictitious reply text with a SYNTHETIC — DO NOT SEND header.'
            : 'Available after you confirm the review above.')),
        state.reviewed[claim.id]
          ? el('div', { class: 'print-only', 'aria-hidden': 'true' },
            el('p', { class: 'print-head' }, 'SYNTHETIC DEMONSTRATION — FICTITIOUS — DO NOT SEND'),
            el('p', null, `${claim.institution} · case version ${reply.version} · ${plural(items.length, 'item', 'items')} · reviewed in the demo`),
            el('pre', null, reply.text || '(empty reply)'),
            el('p', null, NO_SEND))
          : null));
    }
    return box;
  }

  function printDraft() {
    document.body.classList.add('printing-draft');
    const done = () => { document.body.classList.remove('printing-draft'); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    try { window.print(); } finally { setTimeout(done, 1000); }
    announce('Print dialog opened for the reviewed synthetic draft.');
  }

  // F09: simulated record and receipt. Nothing is ever sent from this page.
  function renderRecord(claim, flags, reply, replyCurrent) {
    const recSlot = state.pending[`record:${claim.id}`];
    const ackSlot = state.pending[`ack:${claim.id}`];
    const latestRef = flags.latest ? (flags.latest.reference ?? flags.latest.submission) : null;
    const recorded = !!(flags.latest && flags.latest.reply);
    const status = recSlot ? 'A simulated submission is waiting for retry.'
      : !recorded ? `No simulated submission recorded for ${shortName(claim)} in this session.`
        : flags.acknowledged ? `Submission ${latestRef} and its simulated receipt are recorded for ${shortName(claim)}.`
          : `Submission ${latestRef} is recorded for ${shortName(claim)}. Receipt pending.`;
    const box = el('section', { class: 'record', 'aria-labelledby': `recd-${claim.id}`, 'data-feature': 'F09' },
      el('h5', { id: `recd-${claim.id}`, class: 'sub-title' }, 'Simulated record'),
      el('p', { class: `record-status ${recorded && flags.acknowledged ? 'is-done' : recorded ? 'is-pending' : ''}`, role: 'status' }, status),
      el('p', { class: 'small' }, 'Synthetic demonstration: recording only logs a simulated event inside this demo. The reply is fictitious — do not send it to any bank, insurer, office or person.'));

    if (recSlot) {
      const wording = recSlot.items.map((id) => (claim.items.find((i) => i.id === id) || { wording: id }).wording);
      box.append(el('div', { class: 'action' },
        el('button', { type: 'button', class: 'btn primary', id: 'record-btn', disabled: state.busy, onclick: () => record(claim) },
          'Retry simulated submission'),
        el('p', { class: 'small' }, `An earlier attempt (case version ${recSlot.version}, ${plural(recSlot.items.length, 'item', 'items')}: ${wording.join('; ')}) did not confirm. Retrying resends the identical request with the same key — safe even after reloading, and it cannot be recorded twice.`)));
    } else {
      const reviewed = !!state.reviewed[claim.id];
      const canRecord = replyCurrent && reviewed;
      box.append(el('div', { class: 'action' },
        el('button', { type: 'button', class: 'btn primary', id: 'record-btn', disabled: state.busy || !canRecord, onclick: () => record(claim) },
          'Record simulated submission'),
        !replyCurrent ? el('p', { class: 'small' }, 'Prepare the reply in step 3 for the current selection first.')
          : !reviewed ? el('p', { class: 'small' }, 'Confirm above that you reviewed the exact reply text and attachments.') : null));
    }

    if (ackSlot) {
      box.append(el('div', { class: 'action' },
        el('button', { type: 'button', class: 'btn secondary', id: 'ack-btn', disabled: state.busy, onclick: () => acknowledge(claim) },
          'Retry simulated receipt'),
        el('p', { class: 'small' }, `An earlier receipt attempt${ackSlot.submission ? ` for submission Ref ${ackSlot.submission}` : ''} did not confirm. Retrying reuses the same request key.`)));
    } else {
      const canAck = flags.submitted && !flags.acknowledged;
      box.append(el('div', { class: 'action' },
        el('button', { type: 'button', class: 'btn secondary', id: 'ack-btn', disabled: state.busy || !canAck, onclick: () => acknowledge(claim) },
          `Record simulated receipt${latestRef !== null && latestRef !== undefined ? ` for ${latestRef}` : ''}`),
        !flags.submitted ? el('p', { class: 'small' }, 'Available after a simulated submission is recorded.')
          : flags.acknowledged ? el('p', { class: 'small' }, 'A receipt is already recorded for the latest submission.') : null));
    }
    return box;
  }

  function renderTimeline(claim, flags) {
    const events = claim.events || [];
    const short = shortName(claim);
    return el('section', { class: 'timeline', 'data-feature': 'F09' },
      el('h5', { id: 'timeline-title', tabindex: '-1', class: 'sub-title' }, `${short} history`),
      el('p', { class: 'small' }, `Only events recorded for ${claim.institution}. Each institution keeps its own history.`),
      events.length
        ? el('ol', { class: 'events' }, events.map((e) => {
          if (isAck(e)) {
            const target = receiptTarget(claim, e);
            const linked = e.submission !== null && e.submission !== undefined;
            return el('li', { class: 'ev ack' },
              el('span', { class: 'ev-date' }, fmtDate(e.at)),
              el('span', { class: 'ev-body' },
                el('strong', null, `Simulated receipt from ${short}`),
                el('span', { class: 'small' }, 'Ref ', mono(e.reference)),
                el('span', { class: 'small' }, linked
                  ? `For submission Ref ${e.submission}${target === flags.latest ? ' — the latest submission' : target ? ' — an earlier submission' : ' — submission not found in this claim'}`
                  : 'Not linked to a specific submission by the case service')));
          }
          const isLatest = e === flags.latest;
          const hasReceipt = events.some((a) => isAck(a) && receiptTarget(claim, a) === e) || (isLatest && flags.acknowledged);
          return el('li', { class: 'ev' },
            el('span', { class: 'ev-date' }, fmtDate(e.at)),
            el('span', { class: 'ev-body' },
              el('strong', null, `Submission to ${claim.institution}`, isLatest ? ' · latest' : ''),
              el('span', { class: 'small' }, 'Ref ', mono(e.reference), e.channel ? ` · ${e.channel}` : ''),
              revisionsText(e.revisions) ? el('span', { class: 'small' }, `Revisions: ${revisionsText(e.revisions)}`) : null,
              el('span', { class: 'small' }, hasReceipt ? 'Receipt recorded' : 'No receipt recorded')));
        }))
        : el('p', { class: 'small' }, `No submission recorded for ${short} yet.`));
  }

  function renderRelatedEvidence(claim) {
    const ids = new Set([claim.id, ...claim.items.map((i) => i.id)].map(String));
    const ev = (state.data.evidence || []).filter((e) => ids.has(String(e.subject)) ||
      claim.items.some((i) => evidenceFor(i).some((x) => x.ev === e)));
    if (!ev.length) return null;
    return el('section', { class: 'related' },
      el('h4', null, 'Evidence linked to this claim'),
      el('ul', null, ev.map((e) => el('li', null, evidenceLink(e)))));
  }

  // ---------- workspace panel ----------
  function asList(v) {
    if (v === null || v === undefined) return [];
    if (Array.isArray(v)) return v;
    if (typeof v === 'object') return Object.entries(v).map(([k, x]) => (x && typeof x === 'object' && !Array.isArray(x) ? { id: k, ...x } : { id: k, value: x }));
    return [v];
  }

  function describe(v) {
    if (v === null || v === undefined || v === '') return '—';
    if (typeof v !== 'object') return String(v);
    if (Array.isArray(v)) return v.map(describe).join(', ') || '—';
    return Object.entries(v).filter(([, x]) => x !== null && x !== undefined && x !== '')
      .map(([k, x]) => `${k}: ${typeof x === 'object' ? describe(x) : x}`).join(' · ') || '—';
  }

  function memberOf(rec) {
    if (!rec || typeof rec !== 'object') return rec === null || rec === undefined ? null : String(rec);
    const m = rec.member ?? rec.memberId ?? rec.id;
    return m && typeof m === 'object' ? String(m.id ?? '') || null : m === null || m === undefined ? null : String(m);
  }

  function isInactive(rec) {
    return !!(rec && typeof rec === 'object' && (rec.revoked || rec.withdrawn || rec.retired || /revoked|withdrawn/i.test(String(rec.status || ''))));
  }

  function roleLabel(r) { return WS_ROLES[r] || (r ? String(r) : 'role not stated'); }

  function idOf(v) { return v && typeof v === 'object' ? (v.id ?? v.claim ?? null) : v; }

  function claimLabel(id) {
    const v = idOf(id);
    if (v === null || v === undefined || v === '') return null;
    const s = String(v);
    if (s === LEAD_UNKNOWN) return LEAD_UNKNOWN_LABEL;
    const c = state.data && state.data.claims.find((x) => String(x.id) === s);
    if (c) return `${c.institution} (${s})`;
    return Object.hasOwn(FALLBACK_LABELS, s) ? `${FALLBACK_LABELS[s]} (${s})` : s;
  }

  function scopeText(claim) {
    const l = claimLabel(claim);
    return l ? `claim ${l} only` : 'all claims (no claim restriction)';
  }

  // "Back to start options" is a local view toggle: the session cookie stays, so the server still
  // treats this browser as the same member.
  function leftNote(role) {
    if (!role) return '';
    if (role === 'owner') {
      return 'The workspace is only hidden in this tab. This browser keeps its session cookie and is still the workspace owner: reload the page to return to it. Starting a demo or workspace here replaces that session.';
    }
    return `The workspace is only hidden in this tab. This browser keeps its session cookie and is still joined as ${roleLabel(role)}: reload the page to return to it. Joining again in this browser — with this or any other invite code — works only after this site’s cookie is cleared (or from a separate browser profile).`;
  }

  // Formats a workspace record: known fields are labelled, any remaining fields are listed compactly so
  // nothing the service returns is hidden. fields: [{keys, label, fmt, always}]
  const HIDDEN_KEYS = new Set(['key']);
  function recordLine(rec, fields) {
    if (!rec || typeof rec !== 'object') return el('span', null, describe(rec));
    const used = new Set(fields.flatMap((f) => f.keys));
    const parts = [];
    for (const f of fields) {
      const k = f.keys.find((key) => rec[key] !== undefined && rec[key] !== null && rec[key] !== '');
      if (k === undefined && !f.always) continue;
      const v = k === undefined ? undefined : rec[k];
      const shown = f.fmt ? f.fmt(v, rec) : (typeof v === 'object' ? describe(v) : String(v));
      if (shown === null || shown === undefined || shown === '') continue;
      parts.push(el('span', null, f.label ? `${f.label}: ` : '', shown));
    }
    const rest = Object.entries(rec).filter(([k, v]) => !used.has(k) && !HIDDEN_KEYS.has(k) && v !== null && v !== undefined && v !== '' && v !== false);
    if (rest.length) parts.push(el('span', { class: 'small' }, describe(Object.fromEntries(rest))));
    return el('span', { class: 'rec' }, joinNodes(parts, ' · '));
  }

  const F_MEMBER = { keys: ['member', 'memberId', 'by', 'actor'], label: 'Member', fmt: (v) => mono(idOf(v) ?? describe(v)) };
  const F_AT = { keys: ['at', 'time', 'createdAt', 'recordedAt'], label: 'At' };
  const F_SUB = { keys: ['submission', 'reference'], label: 'Submission Ref', fmt: (v) => mono(idOf(v)) };

  function fmtInvite(inv) {
    return recordLine(inv, [
      { keys: ['role'], fmt: (v) => roleLabel(v) },
      { keys: ['member', 'memberId'], label: 'Member', fmt: (v) => mono(idOf(v) ?? describe(v)) },
      { keys: ['claim'], label: 'Scope', always: true, fmt: (v) => scopeText(v) },
      { keys: ['status', 'revoked'], label: 'Status', always: true, fmt: (v, r) => (isInactive(r) ? 'revoked' : typeof v === 'string' ? v : 'active') },
      { keys: ['code'], label: 'Code', fmt: (v) => mono(v) },
      F_AT
    ]);
  }

  // Notice-suggested leads cite the source notice reference only. Any registry/match fields the
  // service may attach are consumed (not displayed) so the lead is never presented as a registry match.
  const NOTICE_REF_KEYS = ['noticeRef', 'notice', 'sourceNotice', 'sourceRef', 'reference', 'ref'];
  const REGISTRY_KEYS = ['match', 'matched', 'registry', 'registryMatch', 'registryRef', 'matchedRecord'];
  function noticeRefText(v) {
    if (v && typeof v === 'object') return String(v.reference ?? v.ref ?? v.id ?? describe(v));
    return String(v);
  }

  function fmtLead(x) {
    if (!x || typeof x !== 'object') return el('span', null, 'Route: ', claimLabel(x) || '—');
    if (String(x.origin || '') === 'notice') {
      return recordLine(x, [
        { keys: ['route', 'claim'], label: 'Route', fmt: (v) => claimLabel(v) },
        { keys: ['origin'], label: 'Origin', fmt: () => 'suggested from the approved synthetic notice' },
        { keys: NOTICE_REF_KEYS, label: 'Source notice ref', always: true, fmt: (v) => (v === undefined ? 'not supplied' : mono(noticeRefText(v))) },
        { keys: ['confirmed', 'status'], label: 'Status', always: true,
          fmt: (v, r) => (r.confirmed === true ? 'confirmed' : 'unconfirmed — a person must review it; not a registry match') },
        { keys: REGISTRY_KEYS, fmt: () => null },
        F_MEMBER, F_AT
      ]);
    }
    return recordLine(x, [
      { keys: ['route', 'claim'], label: 'Route', fmt: (v) => claimLabel(v) },
      F_MEMBER, F_AT
    ]);
  }

  function fmtDisclosure(x) {
    return recordLine(x, [
      { keys: ['claim'], label: 'Claim', fmt: (v) => claimLabel(v) },
      F_SUB,
      { keys: ['status', 'withdrawn'], label: 'Status', always: true, fmt: (v, r) => (isInactive(r) ? 'withdrawn — partners no longer see it' : typeof v === 'string' ? v : 'disclosed to partners') },
      F_AT
    ]);
  }

  const OUTCOMES = { 'follow-up': 'Needs follow-up', reviewed: 'Reviewed' };
  function fmtDecision(x) {
    return recordLine(x, [
      { keys: ['outcome', 'decision'], label: 'Outcome', fmt: (v) => OUTCOMES[v] || String(v) },
      { keys: ['claim'], label: 'Claim', fmt: (v) => claimLabel(v) },
      F_SUB, F_MEMBER, F_AT
    ]);
  }

  function fmtNotice(x) {
    if (!x || typeof x !== 'object') return el('span', null, describe(x));
    return recordLine(x, [
      { keys: ['text', 'message', 'notice'] },
      { keys: ['kind', 'type'], label: 'Type' },
      { keys: ['claim'], label: 'Claim', fmt: (v) => claimLabel(v) },
      F_SUB, F_AT
    ]);
  }

  function fmtRetired(x) {
    if (!x || typeof x !== 'object') return el('span', null, 'Claim: ', claimLabel(x) || '—');
    return recordLine(x, [
      { keys: ['claim', 'id'], label: 'Claim', fmt: (v) => claimLabel(v) },
      { keys: ['value'], fmt: (v) => (v === true ? null : describe(v)) },
      F_MEMBER, F_AT
    ]);
  }

  function fmtCheckpoint(cp) {
    if (!cp) return 'None saved';
    if (typeof cp !== 'object') return 'Saved';
    return recordLine(cp, [
      { keys: ['version', 'workspaceVersion'], label: 'Saved at workspace version' },
      F_AT,
      { keys: ['leads'], label: 'Saved leads', fmt: (v) => (Array.isArray(v) || typeof v === 'object' ? String(asList(v).length) : String(v)) }
    ]);
  }

  function claimOptions() {
    const ids = [];
    const add = (x) => { if (x !== null && x !== undefined && x !== '' && String(x) !== LEAD_UNKNOWN && !ids.includes(String(x))) ids.push(String(x)); };
    if (state.data) state.data.claims.forEach((c) => add(c.id));
    const ws = state.ws || {};
    add(ws.claim && typeof ws.claim === 'object' ? ws.claim.id : ws.claim);
    asList(ws.leads).forEach((l) => add(l && (l.route ?? l.claim)));
    asList(ws.disclosures).forEach((x) => add(x && x.claim));
    asList(ws.retired).forEach((x) => add(x && typeof x === 'object' ? (x.claim ?? x.id) : x));
    // With a loaded case its own claims are authoritative; fallbacks apply only without one. The
    // workspace's own claimIds (which include legacy persisted claims) are preferred over the fixed list.
    if (!state.data) {
      const wsIds = Array.isArray(ws.claimIds) ? ws.claimIds.map(idOf).filter((x) => x !== null && x !== undefined && x !== '') : [];
      (wsIds.length ? wsIds : FALLBACK_CLAIMS).forEach(add);
    }
    return ids.map((id) => [id, claimLabel(id)]);
  }

  function submissionOptions(claimId) {
    const c = state.data && state.data.claims.find((x) => x.id === claimId);
    if (!c) return [];
    return (c.events || []).filter((e) => !isAck(e) && e.reference).map((e) => [String(e.reference), `${e.reference}${e.at ? ` · ${e.at}` : ''}`]);
  }

  function selectField(id, label, options, key, hint) {
    if (options.length && !options.some(([v]) => v === state.wsForm[key])) state.wsForm[key] = options[0][0];
    return el('div', { class: 'field' },
      el('label', { for: id }, label),
      el('select', { id, disabled: state.busy || !options.length, 'aria-describedby': hint ? `${id}-h` : null,
        onchange: (e) => { state.wsForm[key] = e.target.value; render(); } },
      options.map(([v, l]) => el('option', { value: v, selected: v === state.wsForm[key] }, l))),
      hint ? el('p', { id: `${id}-h`, class: 'small' }, hint) : null);
  }

  function wsForm(id, title, fields, submitLabel, onSubmit, opts) {
    const o = opts || {};
    return el('form', { class: 'ws-form', id, 'aria-labelledby': `${id}-t`, novalidate: true,
      onsubmit: (e) => { e.preventDefault(); if (!state.busy && !o.disabled) onSubmit(); } },
    el('h4', { id: `${id}-t` }, title),
    o.help ? el('p', { class: 'small' }, o.help) : null,
    fields,
    el('button', { type: 'submit', class: `btn ${o.danger ? 'ghost danger' : 'secondary'} small-btn`, id: `${id}-btn`, disabled: state.busy || !!o.disabled }, submitLabel));
  }

  function wsList(title, id, items, renderItem, empty) {
    return el('section', { class: 'ws-list', 'aria-labelledby': id },
      el('h4', { id }, title, el('span', { class: 'small' }, ` (${items.length})`)),
      items.length ? el('ul', null, items.map((x, i) => el('li', null, renderItem(x, i)))) : el('p', { class: 'small' }, empty || 'None.'));
  }

  function confidenceText(c) {
    if (c === null || c === undefined || c === '') return 'not reported';
    const n = Number(c);
    if (!Number.isFinite(n)) return String(c);
    return n <= 1 ? `${Math.round(n * 1000) / 10}%` : `${Math.round(n * 10) / 10}%`;
  }

  // Word region exactly as reported by the synthetic provider; the coordinate convention is not assumed.
  function boxText(b) {
    if (b === null || b === undefined || b === '') return 'not reported';
    if (Array.isArray(b)) return `[${b.map((v) => (v && typeof v === 'object' ? describe(v) : String(v))).join(', ')}]`;
    if (typeof b === 'object') return Object.entries(b).map(([k, v]) => `${k} ${typeof v === 'object' ? describe(v) : v}`).join(', ') || 'not reported';
    return String(b);
  }

  function fixtureLabel(f) {
    const hit = FIXTURES.find(([v]) => v === String(f));
    return hit ? hit[1] : String(f);
  }

  // OCR observations, keyed by approved fixture name: {revision, state: "manual"|"needs-review", words:[{text, box, confidence}], page}.
  // Provider confidence is not verification; the review state is shown prominently.
  function renderObservation(o, i) {
    if (!o || typeof o !== 'object') return el('span', null, describe(o));
    const words = Array.isArray(o.words) ? o.words : [];
    const st = String(o.state ?? o.status ?? o.review ?? '');
    const manual = st === 'manual' || !!(o.manualReview || o.manual) || /manual/i.test(st);
    const needsReview = !manual && st === 'needs-review';
    const fixture = o.fixture ?? o.id;
    const capId = `obs-${i}-cap`;
    const title = o.revision !== undefined && o.revision !== null && o.revision !== ''
      ? `Revision ${o.revision}`
      : `Observation ${fixture ?? i + 1}`;
    return el('div', { class: 'obs' },
      el('p', null, el('strong', { class: 'obs-title' }, title),
        fixture !== undefined && fixture !== null ? el('span', { class: 'small' }, ' · fixture ', mono(fixture), fixtureLabel(fixture) !== String(fixture) ? ` (${fixtureLabel(fixture)})` : '') : null,
        o.page !== undefined && o.page !== null ? el('span', { class: 'small' }, ` · page ${o.page}`) : null,
        o.confidence !== undefined ? el('span', { class: 'small' }, ` · overall confidence ${confidenceText(o.confidence)}`) : null,
        o.provider ? el('span', { class: 'small' }, ` · provider ${o.provider}`) : null),
      manual
        ? el('p', { class: 'notice error' }, el('strong', null, `${OCR_STATES.manual}. `), o.reason || o.reviewReason || 'This extraction is not usable as-is; a person must read the approved synthetic original directly.')
        : needsReview
          ? el('p', { class: 'notice warn' }, el('strong', null, `${OCR_STATES['needs-review']}. `), 'A person must check each word and its region against the approved synthetic original before relying on it. Provider confidence is not a verification.')
          : el('p', { class: 'small' }, 'State: ', st || 'not reported', '. Provider confidence is not a verification.'),
      words.length
        ? el('div', { class: 'table-wrap', tabindex: '0', role: 'region', 'aria-labelledby': capId },
          el('table', { class: 'ocr' },
            el('caption', { id: capId }, `OCR words for ${title} (${words.length})`),
            el('thead', null, el('tr', null,
              el('th', { scope: 'col' }, 'Word'),
              el('th', { scope: 'col' }, 'Page'),
              el('th', { scope: 'col' }, 'Region (box, as reported)'),
              el('th', { scope: 'col' }, 'Confidence'),
              el('th', { scope: 'col' }, 'Review'))),
            el('tbody', null, words.map((w) => {
              const word = typeof w === 'object' && w ? w : { text: w };
              const flagged = !!(word.manualReview || /manual/i.test(String(word.review || '')));
              const low = flagged || manual;
              return el('tr', { class: low ? 'low' : null },
                el('td', { class: 'mono' }, String(word.text ?? word.word ?? '')),
                el('td', null, String(word.page ?? o.page ?? '—')),
                el('td', { class: 'mono' }, boxText(word.box ?? word.region ?? word.bbox)),
                el('td', null, confidenceText(word.confidence)),
                el('td', null, low ? 'Manual review' : needsReview ? 'Check against original' : String(word.review || '—')));
            }))))
        : el('p', { class: 'small' }, manual ? 'No usable words reported.' : 'No words reported.'),
      el('p', { class: 'small' }, 'Approved synthetic inputs only — this workspace has no upload.'));
  }

  function renderWorkspace(ws) {
    const role = wsRole();
    const busy = state.busy;
    const out = [];
    const scope = claimLabel(ws.claim);
    out.push(el('dl', { class: 'facts ws-facts' },
      el('div', null, el('dt', null, 'Your role'), el('dd', null, roleLabel(role))),
      el('div', null, el('dt', null, 'Workspace version'), el('dd', { class: 'mono' }, String(ws.version ?? '—'))),
      el('div', null, el('dt', null, 'Case ID'), el('dd', { class: 'mono' }, String(ws.caseId ?? '—'))),
      el('div', null, el('dt', null, 'Claim scope'), el('dd', null, scope ? `${scope} only` : 'All claims')),
      el('div', null, el('dt', null, 'Checkpoint'), el('dd', null, fmtCheckpoint(ws.checkpoint)))));
    out.push(el('p', { class: 'small' }, 'Every participant and record here is fictitious. Nothing is sent to any institution.'));
    if (state.wsNotice) out.push(el('p', { class: `notice ${state.wsNotice.type}` }, state.wsNotice.text));
    if (state.wsPending) {
      out.push(el('div', { class: 'action' },
        el('button', { type: 'button', class: 'btn primary small-btn', id: 'ws-retry-btn', disabled: busy, onclick: () => wsAct(state.wsPending.action, null) },
          `Retry ${state.wsPending.action}`),
        el('button', { type: 'button', class: 'btn ghost small-btn', id: 'ws-discard-btn', disabled: busy,
          onclick: () => {
            state.wsPending = null;
            announce('Unconfirmed workspace request discarded. Reloading the latest view.');
            guarded(async () => {
              try { await refreshAll(); } catch (e) { if (e.status === 401) handleSessionLoss(); showAlert(errorText(e)); }
            });
          } }, 'Discard and reload'),
        el('p', { class: 'small' }, `An earlier “${state.wsPending.action}” did not confirm. Retrying resends the identical request and key.`)));
    }
    if (state.caseBlocked) out.push(el('p', { class: 'small' }, state.caseBlocked));

    const disclosures = asList(ws.disclosures);
    const controls = el('div', { class: 'ws-controls' });

    if (role === 'owner') {
      const claims = claimOptions();
      // Partner invites must name one claim; helper and admin invites may optionally be scoped to one claim.
      const partnerInvite = state.wsForm.inviteRole === 'partner';
      const inviteRoleLabel = roleLabel(state.wsForm.inviteRole).replace(/\s*\(.*\)$/, '').toLowerCase();
      const invite = wsForm('ws-invite', 'Invite a participant', [
        selectField('ws-invite-role', 'Role', [
          ['helper', 'Helper — read-only case (claim scope optional)'],
          ['partner', 'Partner — disclosed submissions for one claim (claim required)'],
          ['admin', 'Admin — retire claims (claim scope optional)']
        ], 'inviteRole'),
        selectField('ws-invite-claim', partnerInvite ? 'Claim (required for partners)' : 'Claim scope (optional)',
          partnerInvite ? claims : [['', 'All claims (no claim restriction)'], ...claims], 'inviteClaim',
          partnerInvite
            ? 'A partner invite must name one claim. The partner sees only the submissions you disclose for that claim.'
            : `Leave as “All claims”, or limit this ${inviteRoleLabel} invite to one claim.`)
      ], 'Create invite code', () => {
        if (partnerInvite && !state.wsForm.inviteClaim) { setWsNotice('error', 'Choose a claim: partner invites require one.'); render(); return; }
        wsAct('invite', { role: state.wsForm.inviteRole, ...(state.wsForm.inviteClaim ? { claim: state.wsForm.inviteClaim } : {}) }, 'ws-invite-code');
      }, { disabled: partnerInvite && !claims.length });
      controls.append(invite);
      if (state.lastInvite && state.lastInvite.code) {
        const code = String(state.lastInvite.code);
        controls.append(el('div', { class: 'invite-out', role: 'group', 'aria-labelledby': 'ws-invite-code-l' },
          el('p', { id: 'ws-invite-code-l', class: 'h4' }, `Latest invite (${state.lastInvite.role ? roleLabel(state.lastInvite.role) : 'role unknown'} · ${scopeText(state.lastInvite.claim)})`),
          el('output', { id: 'ws-invite-code', class: 'mono code', tabindex: '-1', 'aria-label': `Invite code ${code}` }, code),
          el('p', { class: 'small' }, 'Member: ', mono(describe(state.lastInvite.member))),
          el('button', { type: 'button', class: 'btn ghost small-btn', id: 'ws-copy-btn', onclick: async () => {
            try { await navigator.clipboard.writeText(code); announce('Invite code copied.'); } catch { announce('Copy failed — select the code and copy it manually.'); }
          } }, 'Copy code')));
      }
      controls.append(
        wsForm('ws-lead', 'Set lead route', [selectField('ws-lead-route', 'Route', [...claims, [LEAD_UNKNOWN, LEAD_UNKNOWN_LABEL]], 'leadRoute',
          `Choose “${LEAD_UNKNOWN_LABEL}” when no supported route fits; the lead is then left for a person to review.`),
        el('div', { class: 'field', role: 'group', 'aria-labelledby': 'ws-lead-notice-l', 'aria-describedby': 'ws-lead-notice-h' },
          el('p', { id: 'ws-lead-notice-l', class: 'small' }, el('strong', null, 'Optional: '), 'suggest from the approved synthetic notice'),
          el('button', { type: 'button', class: 'btn ghost small-btn', id: 'ws-lead-notice-btn', disabled: busy,
            onclick: () => wsAct('lead', { route: 'sbi', origin: 'notice' }) }, 'Suggest and record SBI lead from notice'),
          el('p', { id: 'ws-lead-notice-h', class: 'small' }, 'Records an SBI lead as unconfirmed, citing the source notice reference. It is not a registry match. The manual route above is unaffected.'))],
        'Record lead',
          () => wsAct('lead', { route: state.wsForm.leadRoute })),
        wsForm('ws-extract', 'Run synthetic OCR extraction', [selectField('ws-extract-fixture', 'Approved fixture', FIXTURES, 'extractFixture', 'Only the approved synthetic fixtures can be extracted. There is no upload.')],
          'Extract', () => wsAct('extract', { fixture: state.wsForm.extractFixture })),
        wsForm('ws-correct', 'Correct the death record subject', [selectField('ws-correct-subject', 'Subject', SUBJECTS, 'correctSubject')],
          'Record correction', () => wsAct('correct', { fixture: 'death-v1', subject: state.wsForm.correctSubject }), { help: 'Applies to the approved fixture death-v1 only (the alias for this case’s original death record).' }),
        wsForm('ws-amend', 'Amend SBI authority item', [], 'Record amendment',
          () => wsAct('amend', { claim: 'sbi', item: 'authority' }), { help: 'Amends the “authority” requirement on the SBI claim. Any prepared draft for an older case version is cleared.' }));

      const subs = submissionOptions(state.wsForm.discloseClaim || (claims[0] && claims[0][0]));
      controls.append(wsForm('ws-disclose', 'Disclose a submission to partners', [
        selectField('ws-disclose-claim', 'Claim', claims, 'discloseClaim'),
        subs.length
          ? selectField('ws-disclose-sub', 'Submission', subs, 'discloseSubmission')
          : el('p', { class: 'small' }, 'No recorded submission for this claim yet.')
      ], 'Disclose', () => wsAct('disclose', { claim: state.wsForm.discloseClaim, submission: state.wsForm.discloseSubmission }), { disabled: !subs.length }));

      controls.append(el('div', { class: 'ws-form', role: 'group', 'aria-labelledby': 'ws-life-t' },
        el('h4', { id: 'ws-life-t' }, 'Checkpoint, restore, export and delete'),
        el('div', { class: 'item-tools' },
          el('button', { type: 'button', class: 'btn secondary small-btn', id: 'ws-checkpoint-btn', disabled: busy, onclick: () => wsAct('checkpoint', {}) }, 'Save checkpoint'),
          el('button', { type: 'button', class: 'btn ghost small-btn', id: 'ws-restore-btn', disabled: busy || !ws.checkpoint,
            onclick: () => { if (window.confirm('Restore the saved checkpoint? Lead routes return to their saved state. Filing history (simulated submissions and receipts), member access and disclosures are kept as they are now. Any prepared draft for an older case version is cleared.')) wsAct('restore', {}); } }, 'Restore checkpoint'),
          el('a', { class: 'btn ghost small-btn', id: 'ws-export-link', href: appUrl('/api/workspace/export'), download: 'SYNTHETIC-haqdaar-workspace-export.json' }, 'Export (synthetic JSON)'),
          el('button', { type: 'button', class: 'btn ghost small-btn danger', id: 'ws-delete-btn', disabled: busy,
            onclick: () => { if (window.confirm('Delete this synthetic workspace for every participant? This cannot be undone.')) wsAct('delete', {}); } }, 'Delete workspace')),
        el('p', { class: 'small' }, 'A checkpoint saves the current lead routes. Restoring brings back those saved leads only; filing history (simulated submissions and receipts), member access and disclosures are preserved.'),
        el('p', { class: 'small' }, 'The export contains only fictitious data. Do not send it to any institution.')));
    } else if (role === 'partner') {
      controls.append(el('p', { class: 'small' }, 'Review each disclosed simulated submission. You do not see the case, its originals or undisclosed submissions.'));
    } else if (role === 'admin') {
      controls.append(wsForm('ws-retire', 'Retire a claim', [selectField('ws-retire-claim', 'Claim', claimOptions(), 'retireClaim')], 'Retire claim',
        () => { if (window.confirm(`Retire claim ${state.wsForm.retireClaim}? The owner can no longer prepare replies for it.`)) wsAct('retire', { claim: state.wsForm.retireClaim }); },
        { danger: true }));
    } else if (role === 'helper') {
      controls.append(el('p', { class: 'small' }, 'You can read the case below. Only the owner can change it.'));
    }
    out.push(controls);

    // Lists
    if (role === 'owner') {
      out.push(wsList('Invites and members', 'ws-invites-t', asList(ws.invites), (inv, i) => {
        const m = memberOf(inv);
        const inactive = isInactive(inv);
        return el('div', { class: 'ws-row' },
          fmtInvite(inv),
          m && !inactive ? el('button', { type: 'button', class: 'btn ghost small-btn', id: `ws-revoke-${i}`, disabled: busy,
            onclick: () => { if (window.confirm(`Revoke member ${m}? Their invite code stops working.`)) wsAct('revoke', { member: m }); } },
          'Revoke', el('span', { class: 'sr-only' }, ` member ${m}`)) : null);
      }, 'No invites yet.'));
    }
    out.push(wsList('Leads', 'ws-leads-t', asList(ws.leads), fmtLead, 'No lead recorded.'));
    out.push(wsList('Disclosures', 'ws-disc-t', disclosures, (x, i) => {
      const inactive = isInactive(x);
      const row = el('div', { class: 'ws-row' }, fmtDisclosure(x));
      if (role === 'owner' && !inactive && x && x.claim && x.submission) {
        row.append(el('button', { type: 'button', class: 'btn ghost small-btn', id: `ws-withdraw-${i}`, disabled: busy,
          onclick: () => wsAct('withdraw', { claim: x.claim, submission: x.submission }) },
        'Withdraw', el('span', { class: 'sr-only' }, ` disclosure of ${x.submission}`)));
      }
      if (role === 'partner' && !inactive && x && x.claim && x.submission) {
        row.append(el('span', { class: 'item-tools', role: 'group', 'aria-label': `Review submission ${x.submission}` },
          el('button', { type: 'button', class: 'btn secondary small-btn', id: `ws-rev-fu-${i}`, disabled: busy,
            onclick: () => wsAct('review', { claim: x.claim, submission: x.submission, outcome: 'follow-up' }) }, 'Needs follow-up'),
          el('button', { type: 'button', class: 'btn secondary small-btn', id: `ws-rev-ok-${i}`, disabled: busy,
            onclick: () => wsAct('review', { claim: x.claim, submission: x.submission, outcome: 'reviewed' }) }, 'Mark reviewed')));
      }
      return row;
    }, 'Nothing disclosed.'));
    out.push(wsList('Decisions', 'ws-dec-t', asList(ws.decisions), fmtDecision, 'No partner decisions yet.'));
    out.push(wsList('Notices', 'ws-not-t', asList(ws.notices), fmtNotice, 'No notices.'));
    out.push(wsList('OCR observations', 'ws-obs-t', asList(ws.observations), renderObservation, 'No extraction yet.'));
    out.push(wsList('Retired claims', 'ws-ret-t', asList(ws.retired), fmtRetired, 'No retired claims.'));

    $('#ws-body').replaceChildren(...out);
    $('#ws-leave-btn').disabled = busy;
    const leaveHint = byId('ws-leave-hint');
    if (leaveHint) {
      leaveHint.textContent = role === 'owner'
        ? '“Back to start options” only hides this workspace in this tab. The session cookie is kept, so this browser stays the owner and reloading the page reopens the workspace.'
        : `“Back to start options” only hides this workspace in this tab. The session cookie is kept, so this browser stays joined as ${roleLabel(role)} and reloading reopens it. This browser can join again (with any invite code) only after this site’s cookie is cleared.`;
    }
  }

  function renderEvidence(d) {
    const ev = d.evidence || [];
    $('#evidence').replaceChildren(...(ev.length ? ev.map((e) =>
      el('article', { class: 'doc', id: `ev-${e.id}`, tabindex: '-1', 'aria-labelledby': `evt-${e.id}` },
        el('h3', { id: `evt-${e.id}` }, e.title),
        el('p', { class: 'small' }, 'Subject: ', subjectLabel(e.subject), ' · Evidence ID ', mono(e.id)),
        el('blockquote', null, e.text),
        typeof e.sourcePath === 'string' && ORIGINAL_PATHS.has(e.sourcePath) && canAct()
          ? el('p', { class: 'small' }, el('a', { href: appUrl(e.sourcePath), target: '_blank', rel: 'noopener noreferrer' }, 'Open protected original (PNG)',
            el('span', { class: 'sr-only' }, ` for ${e.title}`)))
          : null,
        el('p', { class: 'small' }, el('a', { href: '#claim-panel', onclick: () => setTimeout(() => focusEl('claim-panel'), 0) }, 'Back to claims')),
        el('p', { class: 'stamp', 'aria-hidden': 'true' }, 'SPECIMEN · FICTITIOUS')))
      : [el('p', { class: 'small' }, 'No evidence in this case.')]));
  }

  function renderSources(d) {
    const seen = new Map();
    for (const c of d.claims) if (!seen.has(c.source)) seen.set(c.source, c);
    $('#sources').replaceChildren(...[...seen.values()].map((c) =>
      el('li', null, el('strong', null, c.institution), el('span', { class: 'small' }, ` — ${c.locator || c.role}`), el('br'),
        sourceLink(c.source, safeUrl(c.source) || c.source), el('br'),
        el('span', { class: 'small' }, `Policy pack `, mono(c.policy || 'unknown'), `. ${sourceCaveat(c)}`),
        sectionApplicabilityText(c) ? [el('br'), el('span', { class: 'small' }, sectionApplicabilityText(c))] : null)));
  }

  // ---------- boot ----------
  document.addEventListener('focusin', (e) => { state.lastFocus = (e.target && e.target.id) || null; });

  // Landing entry: ?sample=1 opens the sample case (resuming an existing session rather than
  // resetting it), &claim=sbi|lic picks the claim, &guide=1 shows the guided walkthrough.
  const entry = (() => {
    const params = new URLSearchParams(location.search);
    const claim = params.get('claim');
    const out = { sample: params.get('sample') === '1', claim: /^[a-z]{2,20}$/.test(claim || '') ? claim : null, guide: params.get('guide') === '1' };
    if (location.search && window.history && history.replaceState) history.replaceState(null, '', location.pathname + location.hash);
    return out;
  })();

  function applyEntry() {
    const d = state.data;
    if (!d) return;
    if (entry.claim && d.claims.some((c) => c.id === entry.claim)) {
      state.active = entry.claim;
      setChosen(true);
    }
    entry.claim = null;
    render();
    if (entry.guide && canAct()) {
      entry.guide = false;
      focusFlowHeading();
    }
  }

  function setChosen(on) {
    state.chosen = on;
    try { if (on) sessionStorage.setItem(CHOSEN_KEY, '1'); else sessionStorage.removeItem(CHOSEN_KEY); } catch { /* ignore */ }
  }

  // Mobile navigation drawer (the sidebar is fixed beside the content from 1024px up).
  function initDrawer() {
    const side = byId('sidebar');
    const openBtn = byId('sb-open');
    const closeBtn = byId('sb-close');
    const backdrop = byId('sb-backdrop');
    if (!side || !openBtn) return;
    const set = (open) => {
      side.classList.toggle('is-open', open);
      backdrop.hidden = !open;
      openBtn.setAttribute('aria-expanded', String(open));
      if (open) closeBtn.focus(); else openBtn.focus();
    };
    openBtn.addEventListener('click', () => set(true));
    closeBtn.addEventListener('click', () => set(false));
    backdrop.addEventListener('click', () => set(false));
    side.addEventListener('click', (e) => { if (e.target.closest('a') && side.classList.contains('is-open')) set(false); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && side.classList.contains('is-open')) set(false); });
  }

  document.addEventListener('DOMContentLoaded', async () => {
    try { state.chosen = sessionStorage.getItem(CHOSEN_KEY) === '1'; } catch { /* ignore */ }
    initDrawer();
    const accessHint = byId('access-hint');
    if (accessHint) {
      accessHint.replaceChildren('Access: this copy is served at ', mono(BASE_PATH),
        BASE_PATH === '/' ? ' (the site root).' : ' (an ingress path).',
        ' Open it only at the address you were given; its session, API, protected originals and export stay under that path. All data is synthetic — do not enter any real personal data.');
    }
    $('#start-btn').addEventListener('click', start);
    $('#restart-btn').addEventListener('click', () => {
      const msg = state.ws
        ? 'Restart as a plain synthetic demo? This browser leaves the shared workspace and its demo records here are reset, including any unconfirmed attempts.'
        : 'Restart the synthetic demo? All demo records in this session will be reset, including any unconfirmed attempts.';
      if (window.confirm(msg)) start();
    });
    $('#ws-start-btn').addEventListener('click', () => {
      if (!state.data && !state.ws || window.confirm('Start a new synthetic workspace? This replaces the current demo session in this browser.')) startWorkspace();
    });
    $('#join-form').addEventListener('submit', (e) => { e.preventDefault(); joinWorkspace($('#join-code').value); });
    $('#ws-leave-btn').addEventListener('click', () => {
      if ((Object.keys(state.pending).length || state.wsPending) &&
        !window.confirm('An unconfirmed action is waiting for retry. Leaving discards its retry in this tab. Continue?')) return;
      // Local view toggle only: no request is sent and the session cookie is kept.
      const leftRole = wsRole();
      handleSessionLoss();
      state.wsNotice = null;
      state.leftRole = leftRole;
      render();
      announce(`Back to the start options. ${leftNote(leftRole)}`);
      focusEl('ws-start-btn');
    });
    // Resume an existing workspace (if any), then the case. 401 simply shows the intro.
    try {
      if (await loadWorkspace()) {
        await refreshAll();
        $('#intro').hidden = true;
        render();
        if (!roleCanReadCase() || !state.data) return;
      }
    } catch (err) {
      if (err.status !== 401) showAlert(errorText(err));
    }
    if (state.ws && !state.data) return;
    try {
      if (!state.data) await loadCase();
      $('#intro').hidden = true;
      $('#workspace').hidden = false;
      const slots = Object.keys(state.pending);
      for (const slot of slots) {
        const p = state.pending[slot];
        state.notice[p.claim] = { type: 'error', text: `A previous ${slot.startsWith('ack:') ? 'simulated receipt' : 'simulated submission'} did not confirm before the page reloaded. Use “Retry” in “Simulated record” — it resends the identical request, so it cannot be recorded twice.` };
      }
      if (slots.length) {
        state.active = state.pending[slots[0]].claim;
        render();
        announce('A previous action did not confirm. You can retry it safely; the identical request will be resent.');
      } else {
        applyEntry();
        if (entry.sample) announce('Sample case resumed. Your existing synthetic session was kept.');
      }
    } catch (err) {
      if (err.status === 401) {
        handleSessionLoss();
        if (entry.sample) {
          await start();
          applyEntry();
        }
      } else showAlert(errorText(err));
    }
  });
})();
