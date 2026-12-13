// TailSentinel Watch Agent — the monitoring loop around the deterministic
// risk engine. The agent researches (CoinGecko fetch), monitors (periodic
// re-scan of a watchlist), decides (assessToken verdict per position size)
// and acts by writing a change memo whenever a verdict moves. It never
// trades, signs, or connects a wallet: the action is the alert memo, and
// every number in it traces to a CoinGecko response or the labelled snapshot.
import { assessToken, fmt } from './risk.js';

export function parseWatchlist(text) {
  const mints = String(text || '')
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter((s) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s));
  return [...new Set(mints)];
}

// One agent pass over the watchlist. fetchToken(mint) -> parsed token data
// (live CoinGecko, or snapshot lookup). previous: {mint: {verdict, score}}.
// Returns {results, changes, next} — changes are verdict moves with a memo.
export async function scanWatchlist(fetchToken, mints, positionUsd, previous = {}) {
  const results = [];
  const changes = [];
  const next = { ...previous };
  for (const mint of mints) {
    let data;
    try {
      data = await fetchToken(mint);
    } catch (e) {
      results.push({ mint, error: e.message });
      continue;
    }
    if (!data) { results.push({ mint, error: 'no data returned' }); continue; }
    const r = assessToken(data, positionUsd);
    const entry = { mint, name: data.name, symbol: data.symbol, verdict: r.verdict, score: r.score, exit: r.exit, lines: r.lines };
    results.push(entry);
    const prev = previous[mint];
    if (prev && prev.verdict !== r.verdict) {
      changes.push({ mint, name: data.name, symbol: data.symbol, from: prev.verdict, to: r.verdict,
        scoreFrom: prev.score, scoreTo: r.score, memo: changeMemo(entry, prev, positionUsd) });
    }
    next[mint] = { verdict: r.verdict, score: r.score };
  }
  return { results, changes, next };
}

export function changeMemo(entry, prev, positionUsd) {
  const worst = entry.lines.filter((l) => l.level === 'bad' || l.level === 'warn').slice(0, 2);
  const exitBit = entry.exit
    ? ` At $${fmt(Number(positionUsd) || 0)} your est. exit impact is ${entry.exit.impactPct.toFixed(1)}% (deepest pool $${fmt(entry.exit.deepestPoolUsd)}, 5%-impact capacity ≈ $${fmt(entry.exit.maxPos5)}).`
    : ' Exit depth could not be verified from pool reserves.';
  const why = worst.length ? ` Drivers: ${worst.map((l) => l.text).join(' ')}` : '';
  return `${entry.name} (${entry.symbol || entry.mint.slice(0, 6) + '…'}) moved ${prev.verdict} → ${entry.verdict} ` +
    `(score ${prev.score} → ${entry.score}/100).${exitBit}${why} [CoinGecko onchain: token/info, token, pools]`;
}

export function verdictRank(v) { return { PASS: 0, WATCH: 1, AVOID: 2 }[v] ?? 1; }
