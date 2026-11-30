import {readFileSync} from 'node:fs';
import {reconcile} from './domain.mjs';
import assert from 'node:assert/strict';

// The reference answers are authored synthetic labels. No human validation has been conducted.
const base={id:'1',wording:'Supply the owner death record.',type:'death',subject:'owner'};
const doc={id:'rev1',type:'death',subject:'owner',review:'reviewed'};
const event={kind:'submission',revisions:['rev1']};
const rows=[
 ['prior exact revision',{},[doc],[event],'supplied'],
 ['available',{},[doc],[],'ready'],
 ['no evidence',{},[],[],'missing'],
 ['wrong person',{},[{...doc,subject:'other'}],[event],'missing'],
 ['other category',{},[{...doc,type:'address'}],[event],'missing'],
 ['unreviewed extraction',{},[{...doc,review:'pending'}],[],'clarify'],
 ['disputed assertion',{},[{...doc,review:'disputed'}],[event],'clarify'],
 ['subject unspecified',{subject:null},[doc],[],'clarify'],
 ['request unspecified',{type:null},[doc],[],'clarify'],
 ['disputed authority',{disputed:true},[doc],[event],'clarify'],
 ['old revision only',{},[{...doc,id:'rev2'}],[event],'ready'],
 ['receipt without manifest',{},[doc],[{...event,kind:'receipt'}],'ready'],
 ['multiple alternatives',{},[doc,{...doc,id:'alternative'}],[],'clarify'],
 ['sent alternative',{},[doc,{...doc,id:'alternative'}],[event],'supplied'],
 ['different attachment',{},[doc],[{...event,revisions:['other']}],'ready'],
 ['review conflict',{},[doc,{...doc,id:'alternative',review:'disputed'}],[event],'clarify']
];
const version='reconciliation-fixtures-v1';
const cases=rows.map(([name,overrides,documents,recipientEvents],index)=>({
 id:'R'+String(index+1).padStart(2,'0'),request:{...base,...overrides},documents,recipientEvents
}));
if(process.argv[2]==='--blind'){
 console.log(JSON.stringify({version,states:['supplied','ready','missing','clarify'],cases},null,2));
 process.exit(0);
}
let exact=0,checklist=0;
for(const [name,overrides,docs,events,label] of rows){
 const req={...base,...overrides};
 const actual=reconcile(req,docs,events).status;
 const baseline=docs.some(d=>d.type===req.type)?'ready':'missing';
 exact+=Number(actual===label);checklist+=Number(baseline===label);
 console.log([name,label,actual,baseline].join('\t'));
}
console.log('Correct next-action label: reconciliation '+exact+'/'+rows.length+', type-only checklist '+checklist+'/'+rows.length);
assert.equal(exact,rows.length);
if(process.argv[2]==='--adjudicated'){
 const {version:reviewVersion,labels}=JSON.parse(readFileSync(process.argv[3],'utf8'));
 assert.equal(reviewVersion,version);
 const validLabels=['supplied','ready','missing','clarify','ambiguous'];
 const ids=new Set(cases.map(entry=>entry.id));
 assert.ok(Object.entries(labels).every(([id,label])=>ids.has(id)&&validLabels.includes(label)));
 let reviewed=0,agreement=0,unresolved=0;
 for(const [index,entry] of cases.entries()){
   const label=labels[entry.id];
   if(!label){unresolved++;continue;}
   reviewed++;
   if(label==='ambiguous'){unresolved++;continue;}
   if(label===rows[index][4]) agreement++;
   else{
     unresolved++;
     console.log(entry.id+' disagreement: authored '+rows[index][4]+', independent '+label);
   }
 }
 console.log('Authored '+cases.length+', independently labeled '+reviewed+', agreed '+agreement+', unresolved '+unresolved);
}
