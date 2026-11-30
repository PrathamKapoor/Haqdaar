import { createHash, randomUUID } from 'node:crypto';
import { caseRoutes, createCase, originalEvidenceId, snapshot } from './domain.mjs';
import { extractFixture } from './ocr.mjs';

export const workspaces = new Map();
export const workspaceSessions = new Map();
const duration = 60 * 60 * 1000;
const inviteDuration = 15 * 60 * 1000;
const memberRoles = ['helper', 'partner', 'admin'];
const ownerActions = ['invite','revoke','lead','extract','correct','amend','disclose','withdraw','delete','checkpoint','restore'];

function fail(status, message) {
  throw Object.assign(new Error(message), {status});
}

export function pruneWorkspaces(now = Date.now()) {
  for (const [id, state] of workspaces) if (state.expires <= now) removeWorkspace(id);
  for (const [token, session] of workspaceSessions) if (session.expires <= now) workspaceSessions.delete(token);
}

function removeWorkspace(id) {
  workspaces.delete(id);
  for (const [token, session] of workspaceSessions) if (session.caseId === id) workspaceSessions.delete(token);
}

function issueSession(state, role, member, claim) {
  if (workspaceSessions.size >= 512) fail(429, 'Session capacity reached');
  const token = randomUUID();
  workspaceSessions.set(token, {caseId:state.id,role,member,claim,expires:state.expires});
  return token;
}

export function createWorkspace() {
  if (workspaces.size >= 128) fail(429, 'Workspace capacity reached');
  const state = {
    ...createCase(), id:randomUUID(), expires:Date.now()+duration,
    members:[], leads:[], disclosures:[], decisions:[], notices:[],
    observations:{}, retired:[], amendments:[], evidenceRevisions:[], operations:new Map(), checkpoint:null
  };
  const token = issueSession(state,'owner',randomUUID());
  workspaces.set(state.id,state);
  return {state,token};
}

export function joinWorkspace(code) {
  if (typeof code !== 'string' || code.length !== 36) fail(404, 'Invitation unavailable');
  for (const state of workspaces.values()) {
    const member = state.members.find(entry => entry.code === code && entry.expires > Date.now());
    if (!member) continue;
    const token = issueSession(state,member.role,member.id,member.claim);
    delete member.code;
    for (const operation of state.operations.values()) if (operation.result.member===member.id) delete operation.result.code;
    return {token, view:workspaceView(state,workspaceSessions.get(token))};
  }
  fail(404, 'Invitation unavailable');
}

export function accessWorkspace(token) {
  const session = workspaceSessions.get(token);
  const state = session && workspaces.get(session.caseId);
  return state ? {state,session} : null;
}

function manifest(state, claim, submission) {
  const event = caseRoutes(state).includes(claim) && state.history[claim].find(entry => entry.kind === 'submission' && entry.reference === submission);
  if (!event) fail(404, 'Submission unavailable');
  return event;
}

function disclosureView(state, role) {
  return state.disclosures.filter(entry => role.role === 'owner' || (role.role === 'partner' && entry.active && entry.claim === role.claim));
}

export function workspaceView(state, session) {
  const {role, claim} = session;
  const disclosures = disclosureView(state, session).map(entry => {
    const {reference, policy, revisions} = manifest(state, entry.claim, entry.submission);
    return {...entry, reference, policy:policy??null, revisions};
  });
  const owner = role === 'owner';
  return {
    role, caseId:state.id, version:state.version, claim:claim??null, claimIds:claim?[claim]:caseRoutes(state),
    leads:owner || role === 'helper' ? state.leads : [],
    invites:owner ? state.members.map(({code,...member})=>({...member,pending:!!code && member.expires>Date.now()})) : [],
    disclosures, decisions:owner ? state.decisions : state.decisions.filter(item=>disclosures.some(entry=>entry.claim===item.claim && entry.submission===item.submission)),
    notices:owner ? state.notices : [], observations:owner ? state.observations : {},
    retired:owner || role === 'admin' ? state.retired : [], checkpoint:owner && !!state.checkpoint
  };
}

export function scopedCase(state, session) {
  const view = snapshot(state);
  if (session.role === 'owner') return view;
  const claims = session.role === 'helper'
    ? view.claims.filter(claim=>!session.claim || session.claim===claim.id).map(({events,...claim})=>({...claim,events:[],items:claim.items.map(({revision,...item})=>({...item,revision:null}))}))
    : [];
  return {...view,people:[],claims,evidence:[]};
}

function caseRecords(state) {
  return structuredClone({
    version:state.version, history:state.history, observations:state.observations,
    evidenceRevisions:state.evidenceRevisions, amendments:state.amendments, retired:state.retired, leads:state.leads,
    disclosures:state.disclosures, decisions:state.decisions, notices:state.notices
  });
}

function recordDigest(records) {
  return createHash('sha256').update(JSON.stringify(records)).digest('hex');
}

export function exportWorkspace(state) {
  const records=caseRecords(state);
  return {format:'haqdaar-local-synthetic-v1',caseId:state.id,...records,sha256:recordDigest(records),case:snapshot(state)};
}

function invite(state, input) {
  if (!memberRoles.includes(input.role) || ((input.role === 'partner' || input.claim !== undefined) && !caseRoutes(state).includes(input.claim))) fail(400, 'Invalid invitation scope');
  if (state.members.length >= 24) fail(429, 'Membership capacity reached');
  const member = {id:randomUUID(),code:randomUUID(),role:input.role,expires:Date.now()+inviteDuration};
  if (input.claim) member.claim=input.claim;
  state.members.push(member);
  return {code:member.code,member:member.id};
}

function revoke(state, input) {
  const index = state.members.findIndex(member=>member.id === input.member);
  if (index < 0) fail(404, 'Membership unavailable');
  state.members.splice(index,1);
  for (const [token, session] of workspaceSessions) {
    if (session.caseId===state.id && session.member===input.member) workspaceSessions.delete(token);
  }
  for (const operation of state.operations.values()) if (operation.result.member === input.member) operation.result={};
}

function setDisclosure(state,input,active) {
  manifest(state,input.claim,input.submission);
  const entry = state.disclosures.find(value=>value.claim===input.claim && value.submission===input.submission);
  if (entry?.active === active || (!entry && !active)) fail(409, 'Disclosure already in requested state');
  if (entry) entry.active=active;
  else state.disclosures.push({claim:input.claim,submission:input.submission,active});
  state.notices.push({type:active?'synthetic-share':'synthetic-withdrawal',claim:input.claim,submission:input.submission});
}

function review(state,session,input) {
  if (input.claim !== session.claim || !['follow-up','reviewed'].includes(input.outcome) ||
    !state.disclosures.some(entry=>entry.active && entry.claim===input.claim && entry.submission===input.submission)) fail(403, 'Sandbox review scope denied');
  if (state.decisions.some(entry=>entry.claim===input.claim && entry.submission===input.submission && entry.reviewer===session.member)) fail(409, 'Sandbox review already recorded');
  state.decisions.push({claim:input.claim,submission:input.submission,reviewer:session.member,outcome:input.outcome,reason:input.outcome==='follow-up'?'Reviewer requests synthetic follow-up':'Reviewer finished reviewing the synthetic manifest',authority:'synthetic-sandbox'});
  state.notices.push({type:'synthetic-review',claim:input.claim,submission:input.submission});
}

function requestFingerprint(input) {
  const {key,version,...payload} = input;
  return JSON.stringify(Object.entries(payload).sort(([a],[b])=>a.localeCompare(b)));
}

export async function workspaceAction(state,session,input) {
  const {action,key,version} = input;
  const permitted = (session.role==='owner' && ownerActions.includes(action)) ||
    (session.role==='partner' && action==='review') || (session.role==='admin' && action==='retire');
  if (!permitted) fail(403, 'Workspace action denied');
  if (typeof key!=='string' || !key.length || key.length>100) fail(400, 'Retry key required');
  const scopedKey = session.member+':'+key;
  const fingerprint = requestFingerprint(input);
  const prior = state.operations.get(scopedKey);
  if (prior) {
    if (prior.fingerprint!==fingerprint) fail(409, 'Retry key already used');
    if (prior.pending) fail(409, 'Action in progress. Retry the same request.');
    return {...workspaceView(state,session),...prior.result};
  }
  if (version!==state.version) fail(409, 'Case changed. Review again.');
  if (state.operations.size>=256) fail(429, 'Case operation capacity reached');
  const operation = {fingerprint, pending:true, result:{}};
  state.operations.set(scopedKey,operation);
  try {
    switch (action) {
      case 'invite': operation.result=invite(state,input); break;
      case 'revoke': revoke(state,input); break;
      case 'lead': {
        const origin=input.origin??'manual';
        if (!['manual','notice'].includes(origin) || ![...caseRoutes(state),'unknown'].includes(input.route) ||
          (origin==='notice' && input.route!=='sbi')) fail(400, 'Unknown synthetic lead source');
        const existing=state.leads.filter(lead=>lead.route===input.route);
        const provenance=origin==='notice'?'approved synthetic notice':'synthetic manual lead';
        if (existing.some(lead=>lead.provenance===provenance)) fail(409, 'Lead already recorded');
        const source=origin==='notice'?{claim:'sbi',id:'SYN-SBI-FOLLOWUP-001',locator:'SBI sender in the approved request fixture'}:null;
        state.leads.push({
          route:input.route,provenance,status:'unconfirmed',
          ...(source?{origin:'notice',sourceNotice:source}:{}),...(existing.length?{possibleDuplicate:true}:{})
        });
        break;
      }
      case 'extract': {
        if (!['death-v1','low-quality'].includes(input.fixture)) fail(400, 'Unsupported synthetic input');
        if (state.observations[input.fixture]) fail(409, 'Observation already recorded');
        const fixture=input.fixture==='death-v1'?originalEvidenceId(state):input.fixture;
        const observation=await extractFixture(undefined,fixture);
        if (workspaces.get(state.id)!==state || state.expires<=Date.now()) fail(401, 'Workspace no longer available');
        if (state.version!==version) fail(409, 'Case changed during extraction. Retry review.');
        state.observations[input.fixture]=observation;
        operation.result={observation};
        break;
      }
      case 'correct': {
        if (input.fixture!=='death-v1' || !['person-mira','person-tara'].includes(input.subject)) fail(400, 'Unknown synthetic source or subject');
        if (!state.observations[input.fixture]) fail(409, 'Review the source first');
        if (state.evidenceRevisions.at(-1)?.subject===input.subject) fail(409, 'Same subject already reviewed');
        const original = snapshot(state).evidence.find(doc=>doc.id===originalEvidenceId(state));
        const observation=state.observations[input.fixture];
        state.evidenceRevisions.push({
          ...original,id:original.id.replace(/1$/,'')+(state.evidenceRevisions.length+2),subject:input.subject,
          review:input.subject===original.subject?'reviewed':'disputed',supersedes:state.evidenceRevisions.at(-1)?.id??original.id,
          provenance:{revision:original.id,sha256:observation.sha256,page:observation.page,region:observation.words.map(word=>word.box),method:'synthetic subject review'}
        });
        break;
      }
      case 'amend':
        if (input.claim!=='sbi' || input.item!=='authority') fail(400, 'Unsupported synthetic amendment');
        if (state.amendments.length) fail(409, 'Amendment already recorded');
        state.amendments.push({claim:'sbi',item:'authority',revision:2,wording:'Please specify the registered nomination record you want us to check.'});
        break;
      case 'disclose': setDisclosure(state,input,true); break;
      case 'withdraw': setDisclosure(state,input,false); break;
      case 'review': review(state,session,input); break;
      case 'retire':
        if (!caseRoutes(state).includes(input.claim)) fail(400, 'Unknown route');
        if (session.claim && session.claim!==input.claim) fail(403, 'Policy administration scope denied');
        if (state.retired.includes(input.claim)) fail(409, 'Route already retired');
        state.retired.push(input.claim);
        break;
      case 'checkpoint': {
        const records=caseRecords(state);
        state.checkpoint={records,sha256:recordDigest(records)};
        break;
      }
      case 'restore': {
        if (!state.checkpoint) fail(409, 'No local checkpoint');
        const {records,sha256}=state.checkpoint;
        if (recordDigest(records)!==sha256 || records.version>state.version) fail(409, 'Checkpoint integrity failed');
        // Restore workspace annotations while preserving filing history and access decisions.
        const {leads,observations}=structuredClone(records);
        state.leads=leads;
        state.observations={...observations,...state.observations};
        operation.result={restoredFrom:records.version,checkpointSha256:sha256};
        break;
      }
      case 'delete':
        removeWorkspace(state.id);
        return {deleted:true};
    }
    operation.pending=false;
    state.version++;
    return {...workspaceView(state,session),...operation.result};
  } catch(error) {
    state.operations.delete(scopedKey);
    throw error;
  }
}
