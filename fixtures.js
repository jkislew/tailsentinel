// Labelled SAMPLE fixtures — illustrative shapes only, NOT live data.
// Used so the demo works before a CoinGecko key is entered. The UI badges
// every fixture result "SAMPLE DATA — not live".
export const FIXTURES = [
  {
    id: 'sample-healthy', label: 'Sample: healthy long-tail token',
    data: { name: 'Sample Healthy', symbol: 'SHEALTH', mintAuthority: false, freezeAuthority: false, honeypot: false, top10SharePct: 18.4, totalLiquidityUsd: 420000, deepestPoolUsd: 310000, volume24hUsd: 260000, gtScore: 78, priceUsd: 0.042, fdvUsd: 4200000 },
  },
  {
    id: 'sample-exit-trap', label: 'Sample: exit trap (headline liquidity lies)',
    data: { name: 'Sample Exit Trap', symbol: 'STRAP', mintAuthority: false, freezeAuthority: false, honeypot: false, top10SharePct: 34.0, totalLiquidityUsd: 900000, deepestPoolUsd: 60000, volume24hUsd: 24000000, gtScore: 52, priceUsd: 1.20, fdvUsd: 48000000 },
  },
  {
    id: 'sample-rug', label: 'Sample: live authorities + concentration',
    data: { name: 'Sample Rug Risk', symbol: 'SRUG', mintAuthority: true, freezeAuthority: true, honeypot: false, top10SharePct: 67.0, totalLiquidityUsd: 45000, deepestPoolUsd: 40000, volume24hUsd: 900000, gtScore: 21, priceUsd: 0.001, fdvUsd: 900000 },
  },
];
