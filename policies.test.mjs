import test from 'node:test';
import assert from 'node:assert/strict';
import { createCase, snapshot } from './domain.mjs';

test('policy separates regulator applicability, institution revision and historical submission',()=>{
  const [sbi,ca]=snapshot(createCase('legacy-sbi-california-v1')).claims;
  assert.equal(sbi.ruleSources.find(source=>source.id==='rbi-e').date,'2026-04-01');
  assert.equal(sbi.ruleSources.find(source=>source.id==='sbi-procedure').date,'2025-12-16');
  assert.match(sbi.items.find(item=>item.id==='form').citations.map(source=>source.locator).join(' '),/Annex V.*Annex I-A/);
  assert.equal(ca.ruleSources[0].dateKind,'document revision');
  assert.equal(ca.effectiveDate,null);
  assert.notEqual(sbi.events[0].policy,sbi.policy);
  assert.ok(sbi.events[0].policyVersion);
});
