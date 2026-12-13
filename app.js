import { assessToken, fmt } from './risk.js';
import { FIXTURES } from './fixtures.js';
import { SNAPSHOT, SNAPSHOT_CAPTURED_AT } from './snapshot.js';
import { parseWatchlist, scanWatchlist } from './watch.js';

const $ = (id) => document.getElementById(id);
const num = (v) => (v === null || v === undefined || v === '' ? null : Number(v));

// ---- CoinGecko client (key stays in sessionStorage only, never committed) ----
function cgBase(tier) {
  return tier === 'pro' ? 'https://pro-api.coingecko.com/api/v3' : 'https://api.coingecko.com/api/v3';
}
async function cgGet(path) {
  const key = sessionStorage.getItem('cg_key') || '';
  const tier = sessionStorage.getItem('cg_tier') || 'demo';
  const headers = { accept: 'application/json' };
  if (key) headers[tier === 'pro' ? 'x-cg-pro-api-key' : 'x-cg-demo-api-key'] = key;
  const r = await fetch(cgBase(tier) + path, { headers });
  if (!r.ok) throw new Error(`CoinGecko ${path.split('?')[0]} -> HTTP ${r.status}`);
  return r.json();
}

// Parse defensively: field names per docs.coingecko.com onchain reference.
export function parseToken(info, token, pools) {
  const ia = info?.data?.attributes || {};
  const ta = token?.data?.attributes || {};
  const sec = ia.security || ia.gt_score_details || {};
  const holders = ia.holders || {};
  const dist = holders.distribution_percentage || {};
  const poolList = pools?.data || token?.included?.filter((x) => x.type === 'pool') || [];
  const reserves = poolList.map((p) => num(p.attributes?.reserve_in_usd)).filter((x) => x !== null);
  const boolOrNull = (v) => {
    if (v === true || v === false) return v;
    if (typeof v === 'string') {
      const s = v.trim().toLowerCase();
      if (s === 'yes' || s === 'true') return true;
      if (s === 'no' || s === 'false') return false;
    }
    return null;
  };
  return {
    name: ia.name || ta.name || 'Unknown token',
    symbol: ia.symbol || ta.symbol || '',
    mintAuthority: boolOrNull(ia.mint_authority ?? sec.mint_authority),
    freezeAuthority: boolOrNull(ia.freeze_authority ?? sec.freeze_authority),
    honeypot: boolOrNull(ia.is_honeypot ?? sec.is_honeypot),
    top10SharePct: num(dist.top_10),
    holderCount: num(holders.count),
    gtScore: num(ia.gt_score),
    priceUsd: num(ta.price_usd),
    fdvUsd: num(ta.fdv_usd),
    volume24hUsd: num(ta.volume_usd?.h24),
    totalLiquidityUsd: num(ta.total_reserve_in_usd) ?? (reserves.length ? reserves.reduce((a, b) => a + b, 0) : null),
    deepestPoolUsd: reserves.length ? Math.max(...reserves) : null,
    poolCount: poolList.length || null,
  };
}

async function fetchLive(mint) {
  const [info, token, pools] = await Promise.all([
    cgGet(`/onchain/networks/solana/tokens/${mint}/info`),
    cgGet(`/onchain/networks/solana/tokens/${mint}?include=top_pools`),
    cgGet(`/onchain/networks/solana/tokens/${mint}/pools`).catch(() => null),
  ]);
  return parseToken(info, token, pools);
}

// ---- Render ----
function render(data, positionUsd, sample, snapshotAt) {
  const r = assessToken(data, positionUsd);
  const color = { PASS: '#1a9e54', WATCH: '#d9930d', AVOID: '#d33' }[r.verdict];
  $('result').innerHTML = `
    ${snapshotAt ? `<div class="badge-snap">REAL SNAPSHOT — CoinGecko data captured ${snapshotAt}. Live scan refreshes it.</div>` : sample ? '<div class="badge-sample">SAMPLE DATA — labelled fixture, not live. Enter a CoinGecko key + mint for live data.</div>' : '<div class="badge-live">LIVE — data by CoinGecko API</div>'}
    <h2>${escapeHtml(data.name)} <span class="sym">${escapeHtml(data.symbol || '')}</span></h2>
    <div class="verdict" style="border-color:${color};color:${color}">${r.verdict} · score ${r.score}/100</div>
    ${r.exit ? `<div class="exitbox"><strong>Exit-liquidity sizing</strong><br>
      Deepest pool $${fmt(r.exit.deepestPoolUsd)} · total liquidity $${fmt(r.exit.totalLiquidityUsd)}<br>
      Your position $${fmt(r.exit.positionUsd)} → est. exit impact <strong>${r.exit.impactPct.toFixed(1)}%</strong> ·
      max size for ~5% impact ≈ <strong>$${fmt(r.exit.maxPos5)}</strong></div>` : ''}
    <ul class="lines">${r.lines.map((l) => `<li class="${l.level}">${escapeHtml(l.text)} <span class="src">[${escapeHtml(l.source)}]</span></li>`).join('')}</ul>
    <p class="attr">Data by <a href="https://www.coingecko.com" target="_blank" rel="noopener">CoinGecko</a> · Solana network · Not financial advice.</p>`;
}
const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

$('samples').innerHTML = FIXTURES.map((f) => `<button data-fx="${f.id}">${f.label}</button>`).join(' ');
document.querySelectorAll('[data-fx]').forEach((b) => b.addEventListener('click', () => {
  const f = FIXTURES.find((x) => x.id === b.dataset.fx);
  render(f.data, $('position').value, true);
}));

$('saveKey').addEventListener('click', () => {
  sessionStorage.setItem('cg_key', $('apikey').value.trim());
  sessionStorage.setItem('cg_tier', $('tier').value);
  $('apikey').value = '';
  $('status').textContent = 'Key saved for this browser session only (never committed, never sent anywhere except CoinGecko).';
});

$('scan').addEventListener('click', async () => {
  const mint = $('mint').value.trim();
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(mint)) { $('status').textContent = 'Enter a valid Solana mint address (base58, 32–44 chars).'; return; }
  $('status').textContent = 'Querying CoinGecko…';
  try {
    const data = await fetchLive(mint);
    $('status').textContent = '';
    render(data, $('position').value, false);
  } catch (e) {
    $('status').textContent = 'Live fetch failed: ' + e.message + ' — check key/tier, or try a sample below.';
  }
});


// ---- Real snapshot (no key needed) ----
$('snapshot').innerHTML = `<p class="attr">Captured ${SNAPSHOT_CAPTURED_AT} · data by CoinGecko</p>` +
  SNAPSHOT.map((t) => `<button data-snap="${t.mint}">${escapeHtml(t.data.symbol || t.data.name)}</button>`).join(' ');
document.querySelectorAll('[data-snap]').forEach((b) => b.addEventListener('click', () => {
  const t = SNAPSHOT.find((x) => x.mint === b.dataset.snap);
  $('mint').value = t.mint;
  render(t.data, $('position').value, false, SNAPSHOT_CAPTURED_AT);
}));

// ---- Watch Agent ----
$('watchlist').value = SNAPSHOT.map((t) => t.mint).join('\n');
let watchPrev = {};
let watchTimer = null;
async function agentPass() {
  const mints = parseWatchlist($('watchlist').value);
  if (!mints.length) { $('watchStatus').textContent = 'Add at least one valid Solana mint.'; return; }
  const hasKey = !!sessionStorage.getItem('cg_key');
  const snapByMint = Object.fromEntries(SNAPSHOT.map((t) => [t.mint, t.data]));
  $('watchStatus').textContent = `Agent pass running (${hasKey ? 'live CoinGecko' : 'snapshot data — add a key for live'})…`;
  const { results, changes, next } = await scanWatchlist(
    async (mint) => (hasKey ? fetchLive(mint) : snapByMint[mint] || (() => { throw new Error('not in snapshot; add a CoinGecko key for live fetch'); })()),
    mints, $('position').value, watchPrev);
  watchPrev = next;
  const now = new Date().toISOString().slice(11, 19) + ' UTC';
  const rows = results.map((r) => r.error
    ? `<li>${r.mint.slice(0, 8)}… — fetch failed: ${escapeHtml(r.error)}</li>`
    : `<li><strong>${escapeHtml(r.symbol || r.name)}</strong> ${r.verdict} · ${r.score}/100${r.exit ? ` · exit impact ${r.exit.impactPct.toFixed(1)}% at your size` : ''}</li>`).join('');
  const memos = changes.map((c) => `<li class="chg">⚠️ ${escapeHtml(c.memo)}</li>`).join('');
  $('watchLog').innerHTML = `<li><em>${now} pass</em><ul>${rows}${memos || '<li>No verdict changes since last pass.</li>'}</ul></li>` + $('watchLog').innerHTML;
  $('watchStatus').textContent = `Last pass ${now}. ${changes.length} verdict change(s).`;
}
$('watchOnce').addEventListener('click', agentPass);
$('watchStart').addEventListener('click', () => {
  agentPass();
  watchTimer = setInterval(agentPass, Number($('watchInterval').value) * 1000);
  $('watchStart').disabled = true; $('watchStop').disabled = false;
});
$('watchStop').addEventListener('click', () => {
  clearInterval(watchTimer); watchTimer = null;
  $('watchStart').disabled = false; $('watchStop').disabled = true;
  $('watchStatus').textContent = 'Monitoring stopped.';
});
