import { policies } from './policies.mjs';
import { randomUUID } from 'node:crypto';

const deceased = 'person-mira';
const claimant = 'person-tara';
const evidence = [
  {id:'death-v1', title:'Death record', sourcePath:'/api/source/death-v1', subject:deceased, type:'death', review:'reviewed', text:'SYNTHETIC TRAINING RECORD\nName: Mira Rao\nDocument: death record'},
  {id:'identity-v1', title:'Claimant identity record', subject:claimant, type:'identity', review:'reviewed', text:'SYNTHETIC TRAINING RECORD\nTara Rao. Demonstration of an identity record. Page 1.'}
];
const death = ['death','Please provide the death certificate of Mira Rao.','death',deceased];
const routes = [
  {id:'sbi', institution:'State Bank of India', role:'Registered nominee', source:'https://sbi.bank.in/en/web/personal-banking/information-services/deceased-settlement', locator:'Deposit accounts with nomination', policy:'sbi-nominee-2026-11-30.v3', requests:[death,['form','Please send the signed claim application.','form',claimant],['authority','Please clarify the authority held.'],['identity','Please provide identification for Tara Rao.','identity',claimant]]},
  {id:'california', institution:'California State Controller', role:'Heir', source:'https://sco.ca.gov/upd_claim_filinginstr_heirs.html', locator:'Filing Instructions for Heir Filing a Deceased Owner Claim', policy:'ca-heir-2026-11-30.v3', requests:[death,['affirmation','Please provide the signed Claim Affirmation Form.','affirmation',claimant]]}
];
export const policyStamp=routes.map(route=>route.policy).join('|');
export function createCase(){
  return {version:1,policyStamp,history:{sbi:[{kind:'submission',reference:'SYN-SBI-001',at:'2026-11-20T10:00:00Z',channel:'synthetic branch record',policy:'sbi-nominee-2026-11-29.v1',policyVersion:policies['sbi-nominee-2026-11-29.v1'],revisions:['death-v1']}],california:[]},keys:new Map()};
}
export function reconcile(request,documents,events){
  const {id,wording,type,subject}=request;
  const relevant=documents.filter(doc=>doc.type===type && doc.subject===subject);
  const candidates=relevant.filter(doc=>doc.review==='reviewed');
  const supplied=candidates.filter(doc=>events.some(event=>event.kind==='submission' && event.revisions.includes(doc.id)));
  let status,reason,revision=null;
  if(!type || !subject || request.disputed || relevant.some(doc=>doc.review!=='reviewed')){
    status='clarify';reason='Confirm the person, scope or disputed evidence before replying.';
  }else if(supplied.length){
    status='supplied';reason='This exact reviewed revision appears in a submission to this recipient.';revision=supplied[0].id;
  }else if(candidates.length===1){
    status='ready';reason='A reviewed revision matches this subject and request.';revision=candidates[0].id;
  }else if(candidates.length){
    status='clarify';reason='Choose between multiple candidate revisions.';
  }else{
    status='missing';reason='The case has no reviewed revision for this subject and document type.';
  }
  return {id,wording,status,reason,revision};
}
export function snapshot(state){
  const revisions=state.evidenceRevisions??[];
  const current=revisions.at(-1);
  const relevantEvidence=current?[...evidence.filter(document=>document.type!=='death'),current]:evidence;
  const claims=routes.map(({requests,...route})=>{
    const events=state.history[route.id];
    const {effectiveDate,reviewedOn,ruleSources,scope,references}=policies[route.policy];
    const items=requests.map(([id,wording,type,subject])=>{
      const amendment=state.amendments?.find(entry=>entry.claim===route.id && entry.item===id);
      const result=reconcile({id,wording:amendment?.wording??wording,type,subject,disputed:type==='death' && current?.review==='disputed'},relevantEvidence,events);
      const citations=ruleSources.filter(source=>references[id]?.includes(source.id));
      return {...result,citations,...(amendment?{originalWording:wording,requestRevision:amendment.revision}:{})};
    });
    return {...route,effectiveDate,reviewedOn,ruleSources,scope,items,events};
  });
  return {version:state.version,synthetic:true,family:'Rao family',people:[{id:deceased,name:'Mira Rao',role:'Deceased'},{id:claimant,name:'Tara Rao',role:'Claimant'}],claims,evidence:[...evidence,...revisions]};
}
function fail(status,message){throw Object.assign(new Error(message),{status});}
export function act(state,action,input){
  if(!['reply','record','ack'].includes(action)) fail(400,'Unknown action');
  const claim=snapshot(state).claims.find(c=>c.id===input.claim);
  if(!claim) fail(400,'Unknown claim');
  if(action!=='ack' && state.retired?.includes(claim.id)) fail(409,'Route retired. Check official guidance.');
  const write=action!=='reply';
  const signature=action==='ack'?JSON.stringify([action,input.claim]):JSON.stringify([action,input.claim,input.items]);
  if(write){
    if(state.keys.size>=256 && !state.keys.has(input.key)) fail(429,'Claim operation capacity reached');
    if(typeof input.key!=='string'||!input.key.length||input.key.length>100) fail(400,'Retry key required');
    const previous=state.keys.get(input.key);
    if(previous){
      if(previous!==signature) fail(409,'Retry key already used');
      return snapshot(state);
    }
  }
  if(state.version!==input.version) fail(409,'Case changed. Review again.');
  if(action==='ack'){
    const submission=claim.events.filter(e=>e.kind==='submission').at(-1);
    if(!submission||claim.events.some(e=>e.kind==='receipt'&&e.submission===submission.reference)) fail(409,'No outstanding submission');
    claim.events.push({kind:'receipt',submission:submission.reference,reference:'SYN-'+randomUUID(),at:new Date().toISOString(),revisions:[]});
  }else{
    if(!Array.isArray(input.items)||!input.items.length||input.items.length>claim.items.length||new Set(input.items).size!==input.items.length) fail(400,'Select distinct request items');
    const selected=input.items.map(id=>claim.items.find(i=>i.id===id)??fail(400,'Unknown request item'));
    const answers=selected.map(item=>{
      const prior=claim.events.find(event=>event.kind==='submission' && event.revisions.includes(item.revision));
      const answer={
        supplied:'Our record shows revision '+item.revision+' in prior submission '+(prior?.reference??'unknown')+'. Please clarify whether you require another copy or a different document.',
        ready:'We have selected the reviewed synthetic revision '+item.revision+' for this item.',
        missing:'We do not yet have the requested document. This item remains open.',
        clarify:'Please specify the person and the document or authority you need so that we can respond.'
      }[item.status];
      return {...item,answer,priorReference:prior?.reference??null};
    });
    const reply=['HAQDAAR | SYNTHETIC REVIEWED REPLY',claim.institution,claim.policy,claim.source,...answers.flatMap(i=>['',i.wording,i.answer,'Revision: '+(i.revision??'none')])].join('\n');
    if(action==='reply') return reply;
    claim.events.push({kind:'submission',reference:'SYN-'+randomUUID(),revisions:selected.filter(i=>i.status==='ready').map(i=>i.revision),items:answers,reply,policy:claim.policy,policyVersion:policies[claim.policy],actor:claimant,channel:'synthetic manual handoff',at:new Date().toISOString()});
  }
  state.keys.set(input.key,signature);
  state.version++;
  return snapshot(state);
}
