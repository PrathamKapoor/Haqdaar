import assert from 'node:assert/strict';
import {reconcile} from './domain.mjs';

const version='rao-india-fixtures-v2';
const claimant='tara';
const deceased='mira';
const extract={id:'death-india-v1',type:'death',subject:deceased,review:'reviewed',documentKind:'certified-death-register-extract'};
const identity={id:'identity-v1',type:'identity',subject:claimant,review:'reviewed'};
const initialSbi=[{kind:'submission',revisions:[extract.id]}];
const death={type:'death',subject:deceased};
const certified={...death,requiredKind:'certified-death-register-extract'};
const rows=[
  ['sbi','Earlier identical extract',death,[extract],initialSbi,'supplied'],
  ['sbi','Missing Annex I-A signed application',{type:'form',subject:claimant},[extract],initialSbi,'missing'],
  ['sbi','Unclear capacity',{},[extract],initialSbi,'clarify'],
  ['sbi','Claimant identity',{type:'identity',subject:claimant},[identity],initialSbi,'ready'],
  ['lic','Same certified extract, no LIC submission',certified,[extract],[],'ready'],
  ['lic','Missing eligible Form 3783A',{type:'lic-form',subject:claimant},[extract],[],'missing'],
  ['lic','Missing original policy document',{type:'lic-policy',subject:deceased},[extract],[],'missing'],
  ['lic','Claimant authority unresolved',{},[identity],[],'clarify'],
  ['lic','Certification unclear',certified,[{...extract,documentKind:undefined}],[],'clarify'],
  ['lic','Extract refers to another person',certified,[{...extract,subject:'another-subject'}],[],'missing'],
  ['lic','Same revision in prior LIC submission',certified,[extract],[{kind:'submission',revisions:[extract.id]}],'supplied'],
  ['lic','Receipt alone has no evidence manifest',certified,[extract],[{kind:'receipt',revisions:[extract.id]}],'ready']
];
const cases=rows.map(([institution,wording,criteria,documents,recipientEvents],index)=>(
  {institution,request:{id:'IN'+String(index+1).padStart(2,'0'),wording,...criteria},documents,recipientEvents}
));
if(process.argv.includes('--blind')){
  console.log(JSON.stringify({version,cases},null,2));
}else{
  let exact=0;
  let checklist=0;
  for(const [index,entry] of cases.entries()){
    const expected=rows[index][5];
    const actual=reconcile(entry.request,entry.documents,entry.recipientEvents).status;
    const comparison=entry.documents.some(document=>document.type===entry.request.type)?'ready':'missing';
    exact+=Number(actual===expected);
    checklist+=Number(comparison===expected);
    console.log([entry.request.id,entry.institution,expected,actual,comparison].join('\t'));
  }
  console.log(version+' authored: '+exact+'/'+cases.length+'; type-only checklist: '+checklist+'/'+cases.length);
  assert.equal(exact,cases.length);
}
