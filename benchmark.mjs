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
