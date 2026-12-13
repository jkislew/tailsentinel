import assert from 'node:assert';
import { assessToken } from '../risk.js';
import { FIXTURES } from '../fixtures.js';

const byId = (id) => FIXTURES.find((f) => f.id === id).data;

// Healthy at $1k -> PASS
let r = assessToken(byId('sample-healthy'), 1000);
assert.equal(r.verdict, 'PASS', JSON.stringify(r));

// Exit trap at $20k: deepest pool only $60k despite $900k headline -> impact flagged
r = assessToken(byId('sample-exit-trap'), 20000);
assert.ok(r.exit.impactPct > 25, `impact ${r.exit.impactPct}`);
assert.notEqual(r.verdict, 'PASS');
assert.ok(r.lines.some((l) => /Exit trap/.test(l.text)));

// Live mint authority -> hard AVOID regardless of size
r = assessToken(byId('sample-rug'), 100);
assert.equal(r.verdict, 'AVOID');
assert.equal(r.hardAvoid, true);

// Missing data is explicit, never silently safe
r = assessToken({ name: 'X' }, 1000);
assert.ok(r.lines.filter((l) => l.level === 'unknown').length >= 3);
assert.notEqual(r.verdict, 'PASS');

// Max 5%-impact size math: pool $310k -> half $155k -> ~$8.16k
r = assessToken(byId('sample-healthy'), 1000);
assert.ok(Math.abs(r.exit.maxPos5 - 155000 * (0.05 / 0.95)) < 1);

console.log('risk.test.mjs: all assertions passed');
