// TailSentinel risk engine — deterministic, explainable, no invented numbers.
// Every input is a value traced to a CoinGecko response (or a labelled fixture).
// Missing data produces an explicit "unknown" line, never a filled-in guess.

export function assessToken(d, positionUsd) {
  const lines = []; // {level: 'ok'|'warn'|'bad'|'unknown', text, source}
  let score = 100;
  let hardAvoid = false;
  const pos = Number(positionUsd) > 0 ? Number(positionUsd) : 0;

  // 1. Mint / freeze authority — hard AVOID
  for (const [key, label] of [['mintAuthority', 'Mint authority'], ['freezeAuthority', 'Freeze authority']]) {
    const v = d[key];
    if (v === true) { hardAvoid = true; score -= 60; lines.push({ level: 'bad', text: `${label} is still live — supply can be inflated / wallets frozen. Hard AVOID.`, source: 'token/info' }); }
    else if (v === false) lines.push({ level: 'ok', text: `${label} revoked.`, source: 'token/info' });
    else { score -= 8; lines.push({ level: 'unknown', text: `${label}: not reported by CoinGecko for this token — treated as unverified, not as safe.`, source: 'token/info' }); }
  }

  // 2. Honeypot flag
  if (d.honeypot === true) { hardAvoid = true; score -= 60; lines.push({ level: 'bad', text: 'Honeypot flag set — sells may be blocked. Hard AVOID.', source: 'token/info' }); }
  else if (d.honeypot === false) lines.push({ level: 'ok', text: 'No honeypot flag.', source: 'token/info' });

  // 3. Holder concentration (top-10 share, %)
  if (typeof d.top10SharePct === 'number') {
    const s = d.top10SharePct;
    if (s >= 50) { score -= 30; lines.push({ level: 'bad', text: `Top 10 holders control ${s.toFixed(1)}% of supply — a few wallets can dump the book.`, source: 'token/info holders' }); }
    else if (s >= 30) { score -= 15; lines.push({ level: 'warn', text: `Top 10 holders control ${s.toFixed(1)}% of supply — elevated concentration.`, source: 'token/info holders' }); }
    else lines.push({ level: 'ok', text: `Top 10 holders control ${s.toFixed(1)}% of supply.`, source: 'token/info holders' });
  } else { score -= 8; lines.push({ level: 'unknown', text: 'Holder distribution not reported — concentration unverified.', source: 'token/info holders' }); }

  // 4. EXIT-LIQUIDITY SIZING (the twist): can the deepest pool absorb your exit?
  // Constant-product approximation: selling `pos` USD into a pool with reserve R
  // (USD, both sides) moves price by roughly pos / (R/2 + pos). We report the
  // estimated impact and the max position that keeps impact <= 5%.
  const liq = typeof d.totalLiquidityUsd === 'number' ? d.totalLiquidityUsd : null;
  const deep = typeof d.deepestPoolUsd === 'number' ? d.deepestPoolUsd : null;
  let exit = null;
  if (deep !== null && deep > 0) {
    const half = deep / 2;
    const impactPct = pos > 0 ? (pos / (half + pos)) * 100 : 0;
    const maxPos5 = half * (0.05 / 0.95); // pos where impact = 5%
    exit = { deepestPoolUsd: deep, totalLiquidityUsd: liq, positionUsd: pos, impactPct, maxPos5 };
    if (pos > 0) {
      if (impactPct >= 25) { score -= 35; lines.push({ level: 'bad', text: `Exit trap: selling $${fmt(pos)} into the deepest pool ($${fmt(deep)}) implies ~${impactPct.toFixed(1)}% price impact. Headline liquidity cannot let you out at size.`, source: 'token pools (reserve)' }); }
      else if (impactPct >= 10) { score -= 18; lines.push({ level: 'warn', text: `Thin exit: $${fmt(pos)} vs deepest pool $${fmt(deep)} implies ~${impactPct.toFixed(1)}% impact. Max size for ~5% impact ≈ $${fmt(maxPos5)}.`, source: 'token pools (reserve)' }); }
      else if (impactPct >= 5) { score -= 8; lines.push({ level: 'warn', text: `Exit impact for $${fmt(pos)} ≈ ${impactPct.toFixed(1)}%. Max size for ~5% impact ≈ $${fmt(maxPos5)}.`, source: 'token pools (reserve)' }); }
      else lines.push({ level: 'ok', text: `Exit looks absorbable: $${fmt(pos)} into deepest pool $${fmt(deep)} ≈ ${impactPct.toFixed(1)}% impact (5%-impact capacity ≈ $${fmt(maxPos5)}).`, source: 'token pools (reserve)' });
    }
    if (liq !== null && liq > 0 && deep / liq < 0.4) { score -= 6; lines.push({ level: 'warn', text: `Liquidity is fragmented: deepest pool is only ${((deep / liq) * 100).toFixed(0)}% of total $${fmt(liq)} — total liquidity overstates exit depth.`, source: 'token pools' }); }
  } else { score -= 12; lines.push({ level: 'unknown', text: 'No pool reserve data — exit depth cannot be verified. Do not size up blind.', source: 'token pools' }); }

  // 5. Volume / liquidity — wash suspicion
  if (typeof d.volume24hUsd === 'number' && liq) {
    const r = d.volume24hUsd / liq;
    if (r > 20) { score -= 15; lines.push({ level: 'warn', text: `24h volume is ${r.toFixed(1)}x total liquidity — wash-trading suspicion; volume is not exit depth.`, source: 'token data' }); }
    else if (r > 8) { score -= 7; lines.push({ level: 'warn', text: `24h volume is ${r.toFixed(1)}x liquidity — hot churn, verify before trusting the tape.`, source: 'token data' }); }
    else lines.push({ level: 'ok', text: `24h volume / liquidity = ${r.toFixed(2)}x.`, source: 'token data' });
  }

  // 6. GT Score context
  if (typeof d.gtScore === 'number') {
    if (d.gtScore < 40) { score -= 12; lines.push({ level: 'warn', text: `GeckoTerminal GT Score ${d.gtScore.toFixed(0)}/100 — weak trust signals.`, source: 'token/info gt_score' }); }
    else lines.push({ level: 'ok', text: `GeckoTerminal GT Score ${d.gtScore.toFixed(0)}/100.`, source: 'token/info gt_score' });
  }

  score = Math.max(0, Math.min(100, Math.round(score)));
  const verdict = hardAvoid || score < 45 ? 'AVOID' : score < 75 ? 'WATCH' : 'PASS';
  return { verdict, score, hardAvoid, lines, exit };
}

export function fmt(n) {
  if (n === null || n === undefined || Number.isNaN(n)) return '—';
  if (Math.abs(n) >= 1e6) return (n / 1e6).toFixed(2) + 'M';
  if (Math.abs(n) >= 1e3) return (n / 1e3).toFixed(1) + 'K';
  return n.toFixed(n < 10 ? 2 : 0);
}
