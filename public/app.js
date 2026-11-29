'use strict';
// Feature labels used in this file and in data-feature attributes:
//   F08 reconcile items · F09 reply (prepare, review, simulated record/receipt) · F12 accessibility
(() => {
  const $ = (sel) => document.querySelector(sel);
  const byId = (id) => document.getElementById(id);

  // Status labels describe the demo service's reconciliation, never an institution's confirmation.
  const STATUS = {
    supplied: { label: 'Already supplied', hint: 'Demo reconciliation: a revision is already on file', cls: 's-supplied' },
    missing: { label: 'Missing', hint: 'Demo reconciliation: not yet supplied', cls: 's-missing' },
    clarify: { label: 'Needs clarification', hint: 'Demo reconciliation: the requirement is unclear in the source', cls: 's-clarify' },
    ready: { label: 'Ready', hint: 'Reviewed and ready — included only if you tick it', cls: 's-ready' }
  };
  const ACTIONABLE = new Set(['missing', 'clarify']);
  const STORE_KEY = 'haqdaar-pending-v2';
  const LEGACY_STORE_KEY = 'haqdaar-pending-v1';
  const SOURCE_CAVEAT = 'External official guidance, reviewed 2026-11-29. Effective dates are unknown and applicability is limited to this fictitious example.';
  const NO_SEND = 'This text is fictitious. Do not send it to any bank, office or person.';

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
    lastFocus: null  // F12: id of the last focused element, restored if a re-render drops focus
  };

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
      res = await fetch(path, {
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
    savePending();
  }

  function handleSessionLoss() {
    state.data = null;
    resetLocal();
    $('#workspace').hidden = true;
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

  // F09: prepare the itemised reply text (backend-owned; creates no event).
  async function prepareReply(claim) {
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
    if (state.busy) return;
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
    if (state.busy) return;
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
    if (!d) return;

    // F12: keep keyboard focus stable across full re-renders.
    const ae = document.activeElement;
    const lost = !ae || ae === document.body;
    const activeId = !lost && ae.id ? ae.id : null;

    $('#version-label').textContent = `Case version ${d.version}${d.synthetic ? ' · synthetic' : ''}`;
    $('#restart-btn').disabled = state.busy;
    renderOverview(d);
    renderTabs(d);
    renderPanel(d);
    renderEvidence(d);
    renderSources(d);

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
    $('#family-name').textContent = `${d.family || 'Fictitious family'} — fictitious example case`;
    const ul = $('#people');
    ul.replaceChildren(...(d.people || []).map((p) =>
      el('li', { class: 'person' },
        el('span', { class: 'avatar', 'aria-hidden': 'true' }, (p.name || '?').trim().charAt(0)),
        el('span', null, el('strong', null, p.name), el('span', { class: 'role' }, p.role)))));

    const counts = { supplied: 0, missing: 0, clarify: 0, ready: 0 };
    for (const c of d.claims) for (const i of c.items) if (i.status in counts) counts[i.status]++;
    $('#summary').replaceChildren(...Object.entries(counts).map(([k, n]) =>
      el('div', { class: `stat ${STATUS[k].cls}` },
        el('span', { class: 'stat-n' }, String(n)),
        el('span', { class: 'stat-l' }, STATUS[k].label))));
  }

  function renderTabs(d) {
    const wrap = $('#claim-tabs');
    wrap.replaceChildren(...d.claims.map((c, idx) => {
      const open = c.items.filter((i) => ACTIONABLE.has(i.status)).length;
      const f = claimFlags(c);
      const parts = [];
      if (state.pending[`record:${c.id}`] || state.pending[`ack:${c.id}`]) parts.push('Retry pending');
      if (open) parts.push(`${open} open`);
      if (f.submitted && !f.acknowledged) parts.push('Awaiting simulated receipt');
      else if (f.acknowledged) parts.push('Receipt recorded');
      if (!parts.length) parts.push('No open items');
      const selected = c.id === state.active;
      return el('button', {
        type: 'button', role: 'tab', id: `tab-${idx}`, class: 'tab',
        'aria-selected': selected ? 'true' : 'false', 'aria-controls': 'claim-panel',
        tabindex: selected ? '0' : '-1', 'data-claim': c.id,
        onclick: () => { state.active = c.id; render(); },
        onkeydown: (e) => tabKeys(e, idx)
      }, el('span', { class: 'tab-title' }, c.institution), el('span', { class: 'tab-sub' }, parts.join(' · ')));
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

    panel.replaceChildren(...[
      el('header', { class: 'claim-head' },
        el('h3', null, claim.institution),
        el('p', { class: 'claim-role' }, claim.role),
        el('dl', { class: 'facts' },
          el('div', null, el('dt', null, 'Route'), el('dd', null, claim.locator || '—')),
          el('div', null, el('dt', null, 'Policy pack'), el('dd', { class: 'mono' }, claim.policy || 'unknown')),
          el('div', null, el('dt', null, 'Official guidance'), el('dd', null, sourceLink(claim.source)))),
        el('p', { class: 'small' }, el('strong', null, 'Source uncertainty: '), SOURCE_CAVEAT,
          ' Statuses below are this demo’s reconciliation, not a confirmation from the institution.')),
      renderSteps(claim, flags, sel, replyCurrent),
      stale ? el('p', { class: 'notice error' }, stale) : null,
      notice ? el('p', { class: `notice ${notice.type}` }, notice.text) : null,
      renderRationale(claim, flags),
      renderItems(claim, sel),
      renderReview(claim, sel, reply, replyCurrent),
      renderRecord(claim, flags, reply, replyCurrent),
      renderTimeline(claim, flags),
      renderRelatedEvidence(claim)
    ].filter((c) => c !== null && c !== undefined && c !== false));
  }

  function renderSteps(claim, flags, sel, replyCurrent) {
    const open = claim.items.some((i) => ACTIONABLE.has(i.status));
    const cycleRecorded = flags.submitted && !open && !state.pending[`record:${claim.id}`];
    const steps = [
      ['Review', true],
      ['Select', sel.size > 0 || cycleRecorded],
      ['Prepare & review', (replyCurrent && !!state.reviewed[claim.id]) || cycleRecorded],
      ['Record (simulated)', cycleRecorded],
      ['Receipt (simulated)', cycleRecorded && flags.acknowledged]
    ];
    const current = steps.findIndex((s) => !s[1]);
    return el('ol', { class: 'steps', 'aria-label': 'Progress for this claim' },
      steps.map(([name, done], i) => el('li', {
        class: `step ${done ? 'done' : ''} ${i === current ? 'current' : ''}`,
        'aria-current': i === current ? 'step' : null
      }, el('span', { class: 'step-dot', 'aria-hidden': 'true' }, done ? '✓' : String(i + 1)),
      el('span', null, name, el('span', { class: 'sr-only' }, done ? ' (done)' : i === current ? ' (current step)' : ' (not started)')))));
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
    return el('section', { class: 'rationale', 'aria-labelledby': `why-${claim.id}`, 'data-feature': 'F08' },
      el('h4', { id: `why-${claim.id}` }, 'Suggested next step and why'),
      el('p', null, why),
      el('p', { class: 'alt' }, el('strong', null, 'Alternative (for a real matter): '),
        'skip the prepared reply, read the institution’s ', sourceLink(claim.source, 'official guidance'),
        ' yourself, or consult a qualified adviser. Slower, but it does not rely on this demo’s reconciliation. Do not contact any institution about this fictitious case.'));
  }

  // F08: reconcile items — one row per requirement with expandable exact evidence, manifest references and source.
  function renderItems(claim, sel) {
    const locked = state.busy;
    const fs = el('fieldset', { class: 'items', 'data-feature': 'F08' },
      el('legend', null, el('span', { class: 'h4' }, 'Requirements'),
        el('span', { class: 'small' }, ` · ${sel.size} of ${claim.items.length} selected for reply`)));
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
      list.append(el('li', { class: `item ${checked ? 'checked' : ''}` },
        el('input', { type: 'checkbox', id: cbId, checked, disabled: locked, 'aria-describedby': `${cbId}-d`,
          onchange: (e) => {
            const s = new Set(state.selection[claim.id] || []);
            if (e.target.checked) s.add(item.id); else s.delete(item.id);
            changeSelection(claim, s);
            render();
          } }),
        el('div', { class: 'item-body' },
          el('label', { for: cbId, class: 'item-wording' }, item.wording),
          el('div', { id: `${cbId}-d`, class: 'item-meta' },
            el('span', { class: `badge ${st.cls}` }, st.label),
            el('span', { class: 'small' }, item.revision ? `Revision on file: ${item.revision}` : 'No revision on file'),
            el('span', { class: 'small' }, st.hint),
            item.reason ? el('p', { class: 'reason' }, item.reason) : null,
            checked && item.status === 'supplied' ? el('p', { class: 'reason' }, `Already supplied (revision ${item.revision || 'unknown'}). Including it again could create duplicate or conflicting copies.`) : null,
            checked && item.status === 'ready' ? el('p', { class: 'reason' }, 'Included as an attachment because you ticked it.') : null),
          el('details', { class: 'preview', id: detId, open: state.open.has(detId), ontoggle: (e) => toggleOpen(detId, e.currentTarget.open) },
            el('summary', { id: `${detId}-s` }, 'Exact evidence, manifest references and source',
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
      el('p', { class: 'h4' }, 'Source'),
      el('p', { class: 'small' }, sourceLink(claim.source, 'Official guidance for this route'), ' — ', SOURCE_CAVEAT,
        ' The status shown is this demo’s reconciliation, not a confirmation from the institution.'));
  }

  // F09: review exactly what the reply covers and which attachments it references.
  function renderReview(claim, sel, reply, replyCurrent) {
    const items = claim.items.filter((i) => sel.has(i.id));
    const pendingRecord = state.pending[`record:${claim.id}`];
    const box = el('section', { class: 'review', 'aria-labelledby': `rev-${claim.id}`, 'data-feature': 'F09' },
      el('h4', { id: `rev-${claim.id}` }, 'Review your reply'));
    if (pendingRecord) {
      box.append(el('p', { class: 'small' }, 'A simulated submission for this claim is still awaiting confirmation. Retry it in “Simulated record” below before preparing a new reply.'));
    }
    if (!items.length) {
      box.append(el('p', { class: 'small' }, 'No items selected. Tick the requirements you want this reply to cover — only ticked items are ever included.'));
    } else {
      box.append(el('p', null, `The reply will cover exactly ${plural(items.length, 'item', 'items')}:`),
        el('ol', { class: 'review-list' }, items.map((i) => el('li', null, i.wording, ' ',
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
      disabled: state.busy || !items.length || !!pendingRecord, onclick: () => prepareReply(claim) },
    state.busy ? 'Working…' : replyCurrent ? 'Prepare again' : 'Prepare reply text'));

    if (replyCurrent) {
      const prevId = `reply-preview-${claim.id}`;
      const opened = state.open.has(prevId);
      const reviewId = `reviewed-${claim.id}`;
      box.append(el('div', { class: 'download' },
        el('p', { class: 'small' }, el('strong', null, 'Fictitious demo text. '), 'Downloading is for review only. ', NO_SEND),
        el('a', { href: reply.url, download: reply.filename, class: 'btn secondary', id: 'download-link' },
          'Download synthetic reply (.txt)', el('span', { class: 'sr-only' }, ` — ${reply.filename}`)),
        el('details', { class: 'preview', id: prevId, open: opened,
          ontoggle: (e) => { const was = state.open.has(prevId); toggleOpen(prevId, e.currentTarget.open); if (was !== e.currentTarget.open) render(); } },
        el('summary', { id: `${prevId}-s` }, 'Preview exact reply text'),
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
              opened ? 'This confirmation applies only to this prepared text; changing the selection or the case clears it.' : 'Open “Preview exact reply text” first to enable this confirmation.')))));
    }
    return box;
  }

  // F09: simulated record and receipt. Nothing is ever sent from this page.
  function renderRecord(claim, flags, reply, replyCurrent) {
    const recSlot = state.pending[`record:${claim.id}`];
    const ackSlot = state.pending[`ack:${claim.id}`];
    const box = el('section', { class: 'record', 'aria-labelledby': `recd-${claim.id}`, 'data-feature': 'F09' },
      el('h4', { id: `recd-${claim.id}` }, 'Simulated record'),
      el('p', { class: 'small' }, 'Haqdaar never sends anything. Recording only logs a simulated submission inside this demo. The reply is fictitious — do not send it to any bank, office or person.'));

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
          'Record simulated submission (demo only)'),
        !replyCurrent ? el('p', { class: 'small' }, 'Prepare reply text for the current case version and selection first.')
          : !reviewed ? el('p', { class: 'small' }, 'Confirm above that you reviewed the exact reply text and attachments.') : null));
    }

    const latestRef = flags.latest ? (flags.latest.reference ?? flags.latest.submission) : null;
    if (ackSlot) {
      box.append(el('div', { class: 'action' },
        el('button', { type: 'button', class: 'btn secondary', id: 'ack-btn', disabled: state.busy, onclick: () => acknowledge(claim) },
          'Retry simulated receipt'),
        el('p', { class: 'small' }, `An earlier receipt attempt${ackSlot.submission ? ` for submission Ref ${ackSlot.submission}` : ''} did not confirm. Retrying reuses the same request key.`)));
    } else {
      const canAck = flags.submitted && !flags.acknowledged;
      box.append(el('div', { class: 'action' },
        el('button', { type: 'button', class: 'btn secondary', id: 'ack-btn', disabled: state.busy || !canAck, onclick: () => acknowledge(claim) },
          `Record simulated receipt for latest submission${latestRef !== null && latestRef !== undefined ? ` (Ref ${latestRef})` : ''}`),
        !flags.submitted ? el('p', { class: 'small' }, 'Available after a simulated submission is recorded.')
          : flags.acknowledged ? el('p', { class: 'small' }, 'A receipt is already recorded for the latest submission.') : null));
    }
    return box;
  }

  function renderTimeline(claim, flags) {
    const events = claim.events || [];
    return el('section', { class: 'timeline', 'data-feature': 'F09' },
      el('h4', { id: 'timeline-title', tabindex: '-1' }, 'Activity'),
      events.length
        ? el('ol', { class: 'events' }, events.map((e) => {
          if (isAck(e)) {
            const target = receiptTarget(claim, e);
            const linked = e.submission !== null && e.submission !== undefined;
            return el('li', { class: 'ev ack' },
              el('strong', null, `${String(e.kind)} (simulated receipt)`),
              el('span', { class: 'small mono' }, `Ref ${e.reference}`),
              el('span', { class: 'small' }, linked
                ? `For submission Ref ${e.submission}${target === flags.latest ? ' — the latest submission' : target ? ' — an earlier submission' : ' — submission not found in this claim'}`
                : 'Not linked to a specific submission by the case service'));
          }
          const isLatest = e === flags.latest;
          const hasReceipt = events.some((a) => isAck(a) && receiptTarget(claim, a) === e) || (isLatest && flags.acknowledged);
          return el('li', { class: 'ev' },
            el('strong', null, `${String(e.kind)} (simulated submission)`, isLatest ? ' · latest' : ''),
            el('span', { class: 'small mono' }, `Ref ${e.reference}`),
            revisionsText(e.revisions) ? el('span', { class: 'small' }, `Revisions: ${revisionsText(e.revisions)}`) : null,
            el('span', { class: 'small' }, hasReceipt ? 'Receipt recorded' : 'No receipt recorded'));
        }))
        : el('p', { class: 'small' }, 'No prior submission for this claim.'));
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

  function renderEvidence(d) {
    const ev = d.evidence || [];
    $('#evidence').replaceChildren(...(ev.length ? ev.map((e) =>
      el('article', { class: 'doc', id: `ev-${e.id}`, tabindex: '-1', 'aria-labelledby': `evt-${e.id}` },
        el('h3', { id: `evt-${e.id}` }, e.title),
        el('p', { class: 'small' }, 'Subject: ', subjectLabel(e.subject), ' · Evidence ID ', mono(e.id)),
        el('blockquote', null, e.text),
        e.sourcePath === '/api/source/death-v1'
          ? el('p', { class: 'small' }, el('a', { href: '/api/source/death-v1', target: '_blank', rel: 'noopener noreferrer' }, 'Open protected original (PNG)'))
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
        el('span', { class: 'small' }, `Policy pack `, mono(c.policy || 'unknown'), `. ${SOURCE_CAVEAT}`))));
  }

  // ---------- boot ----------
  document.addEventListener('focusin', (e) => { state.lastFocus = (e.target && e.target.id) || null; });

  document.addEventListener('DOMContentLoaded', async () => {
    $('#start-btn').addEventListener('click', start);
    $('#restart-btn').addEventListener('click', () => {
      if (window.confirm('Restart the synthetic demo? All demo records in this session will be reset, including any unconfirmed attempts.')) start();
    });
    // Resume an existing session if one is present; 401 simply shows the intro.
    try {
      await loadCase();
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
      }
    } catch (err) {
      if (err.status === 401) handleSessionLoss();
      else showAlert(errorText(err));
    }
  });
})();
