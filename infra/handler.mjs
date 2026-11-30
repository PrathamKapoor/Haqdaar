import {createCase,snapshot} from '../domain.mjs';

// This private demonstration endpoint accepts only the built-in fixture selector.
export async function handler(event){
  if(event?.fixture!=='rao-v1' || Object.keys(event).length!==1) return {statusCode:400,body:'Expected fixture rao-v1'};
  const claims=snapshot(createCase('legacy-sbi-california-v1')).claims.map(({id,policy,items})=>({id,policy,items}));
  return {statusCode:200,body:JSON.stringify({synthetic:true,claims})};
}
