#!/usr/bin/env node
/* Runs the acceptance cases against the engine and store: node tests/run.js */
'use strict';
const TestCases = require('./cases.js');

const results = TestCases.runAll();
let failed = 0;
for (const r of results) {
  console.log((r.pass ? 'PASS' : 'FAIL') + '  ' + r.name);
  for (const c of r.checks) {
    if (!c.ok) failed++;
    console.log('      ' + (c.ok ? '✓' : '✗') + ' ' + c.label + (c.ok ? '' : '  (got: ' + c.actual + ')'));
  }
}
const passed = results.filter((r) => r.pass).length;
console.log('\n' + passed + '/' + results.length + ' cases passed' + (failed ? ', ' + failed + ' check(s) failed' : ''));
process.exit(passed === results.length ? 0 : 1);
