# TailSentinel — can you actually exit this Solana token?

Paste a Solana token mint and your intended position size. TailSentinel returns a
grounded **PASS / WATCH / AVOID** due-diligence memo where every figure traces to a
CoinGecko response — and answers the question most dashboards skip:

> **Exit-liquidity sizing:** at *your* size, can the deepest pool actually absorb
> your exit, or does headline liquidity lie? It estimates exit price impact
> (constant-product approximation on the deepest pool's reserve) and the maximum
> position that keeps impact ≈5%, and flags fragmented liquidity where total
> liquidity overstates exit depth.

Built during the CoinGecko **Long Tail** hackathon (AI Agents track, Superteam Earn).

## How CoinGecko API is used

CoinGecko is the sole data source. Each memo line cites its endpoint; missing data
is stated as unverified, never filled in.

| Endpoint | Powers |
|---|---|
| `GET /onchain/networks/solana/tokens/{address}/info` | Mint/freeze authority, honeypot flag, GT Score, holder count + top-10 distribution |
| `GET /onchain/networks/solana/tokens/{address}?include=top_pools` | Price, FDV, 24h volume, total reserve (liquidity) |
| `GET /onchain/networks/solana/tokens/{address}/pools` | Per-pool reserves → deepest pool, fragmentation, exit-impact math |

Base URL / header by key tier: Demo/Analyst → `https://api.coingecko.com/api/v3`
with `x-cg-demo-api-key`; Pro → `https://pro-api.coingecko.com/api/v3` with
`x-cg-pro-api-key`. The key is entered in the UI and kept in `sessionStorage`
only — never committed, never sent anywhere except CoinGecko.

Data by [CoinGecko](https://www.coingecko.com). Attribution is shown wherever data appears.

## How Solana is used

Solana is the chain under analysis: inputs are Solana mint addresses (base58
validated), all CoinGecko onchain queries use network id `solana`, and the risk
rules target Solana-specific failure modes — live mint/freeze authority,
holder concentration, and DEX pool exit depth on Solana venues. TailSentinel is
read-only: it never connects a wallet, signs, or trades.

## Risk rules (deterministic, explainable)

- Live mint or freeze authority, or honeypot flag → hard **AVOID**.
- Top-10 holder share ≥50% / ≥30% → concentration penalty.
- Exit impact at your size ≥25% / ≥10% / ≥5% → exit-trap penalties (the twist).
- Deepest pool <40% of total liquidity → fragmentation warning.
- 24h volume >20x / >8x liquidity → wash-trading suspicion.
- GT Score <40 → weak-trust penalty. Unknown fields cost points and are labelled.

## Run it

No build step, no dependencies (plain HTML/ES modules):

```bash
cd tailsentinel
python3 -m http.server 8000   # or any static server
# open http://localhost:8000
```

Try the three labelled **sample fixtures** first (healthy / exit trap / rug risk —
clearly badged "SAMPLE DATA, not live"), then paste a CoinGecko key + a real mint
for live data. See `.env.example` for the key variables if you wire a backend.

## Tests

```bash
node test/risk.test.mjs
```

Covers verdict thresholds, exit-trap detection, hard-AVOID authorities,
missing-data honesty, and the 5%-impact sizing math.

## Screenshots

Labelled sample fixtures (not live data):

![Healthy sample — PASS](screenshots/01-healthy-pass.png)
![Exit trap sample](screenshots/02-exit-trap.png)
![Rug risk sample — AVOID](screenshots/03-rug-avoid.png)

## Demo video

63-second demo: [`demo.mp4`](demo.mp4) (also at https://jkislew.github.io/tailsentinel/demo.mp4)

Not financial advice.
