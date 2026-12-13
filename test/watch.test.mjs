import assert from 'node:assert';
import { parseWatchlist, scanWatchlist } from '../watch.js';
import { SNAPSHOT, SNAPSHOT_CAPTURED_AT } from '../snapshot.js';
import { assessToken } from '../risk.js';

// Watchlist parsing: dedupe, drop junk
const m = SNAPSHOT[0].mint;
assert.deepEqual(parseWatchlist(`${m}, ${m}\nnot-a-mint xyz`), [m]);

// Snapshot is real-shaped: 5 tokens, timestamped, every entry assessable
assert.equal(SNAPSHOT.length, 5);
assert.ok(/^\d{4}-\d{2}-\d{2}T/.test(SNAPSHOT_CAPTURED_AT));
for (const s of SNAPSHOT) {
  assert.ok(s.data.name && typeof s.data.priceUsd === 'number', s.mint);
  const r = assessToken(s.data, 1000);
  assert.ok(['PASS', 'WATCH', 'AVOID'].includes(r.verdict));
}
// The small trending token must not PASS at $1k (thin exit / wash volume)
const small = SNAPSHOT[SNAPSHOT.length - 1];
assert.notEqual(assessToken(small.data, 1000).verdict, 'PASS');

// Agent pass over snapshot: no changes on first scan, memo on verdict move
const byMint = Object.fromEntries(SNAPSHOT.map((s) => [s.mint, s.data]));
const fetchSnap = async (mint) => byMint[mint];
let pass = await scanWatchlist(fetchSnap, SNAPSHOT.map((s) => s.mint), 1000, {});
assert.equal(pass.results.length, 5);
assert.equal(pass.changes.length, 0);

// Simulate liquidity draining on token 0 -> verdict should worsen + memo written
const drained = { ...byMint, [m]: { ...byMint[m], deepestPoolUsd: 2000, totalLiquidityUsd: 3000, mintAuthority: true } };
pass = await scanWatchlist(async (mint) => drained[mint], [m], 1000, pass.next);
assert.equal(pass.changes.length, 1);
assert.equal(pass.changes[0].to, 'AVOID');
assert.ok(/moved .* → AVOID/.test(pass.changes[0].memo));
assert.ok(/CoinGecko/.test(pass.changes[0].memo));

// Fetch failure is reported per-token, never crashes the pass
pass = await scanWatchlist(async () => { throw new Error('HTTP 429'); }, [m], 1000, {});
assert.equal(pass.results[0].error, 'HTTP 429');

console.log('watch.test.mjs: all assertions passed');
