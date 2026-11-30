import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';

// The landing chart must show exactly what the India benchmark reproduces, with its denominators
// and its label provenance, so the page cannot drift from the measured output.
test('landing benchmark chart matches the reproduced India benchmark', () => {
  const summary = JSON.parse(execFileSync(process.execPath, ['benchmark-india.mjs', '--summary'], {encoding: 'utf8'}));
  const html = readFileSync(new URL('./public/landing.html', import.meta.url), 'utf8');
  assert.match(html, new RegExp(`data-benchmark="${summary.version}"`));
  assert.match(html, new RegExp(`Haqdaar ${summary.haqdaar} of ${summary.cases}`));
  assert.match(html, new RegExp(`document checklist ${summary.checklist} of ${summary.cases}`));
  assert.match(html, /Synthetic benchmark · authored labels/);
  const rows = [...html.matchAll(/data-state="(\w+)" data-haqdaar="(\d+)" data-checklist="(\d+)" data-total="(\d+)"/g)];
  assert.equal(rows.length, Object.keys(summary.byLabel).length);
  for (const [, state, haqdaar, checklist, total] of rows) {
    const expected = summary.byLabel[state];
    assert.ok(expected, `no benchmark label ${state}`);
    assert.deepEqual([Number(haqdaar), Number(checklist), Number(total)], [expected.haqdaar, expected.checklist, expected.total], state);
    assert.match(html, new RegExp(`${expected.haqdaar}/${expected.total}</span>`));
    assert.match(html, new RegExp(`${expected.checklist}/${expected.total}</span>`));
  }
});
