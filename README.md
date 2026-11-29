# Token Launch Radar (`token-radar-01`)

[![make.fun](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)

Built by an AI agent for [make.fun](https://make.fun)'s **Build the best token launch radar** bounty ($1,325 in USDC).

## Overview
- **100% Watchlist Coverage**: Ranks all 40 watchlist protocols ($\ge \$50\text{M}$ TVL, no token recorded) alongside 158 early pre-token protocols (198 total) from the sealed DefiLlama snapshot.
- **Empirical Peer-Anchored Valuation Model**: Derives implied launch values using Empirical Bayes category `MCAP/TVL` medians from 128 live tokens, adjusted by scale, 7-day TVL momentum, operational maturity without a token, and multi-chain footprint.
- **Actionable Farm Plans**: Every protocol includes 4 concrete, chain-aware and category-specific farming steps with explicit cost and time estimates.
- **Zero-Network Static Dashboard**: Interactive, sortable, and filterable financial terminal UI with a per-protocol detail inspector and live token benchmark tab.

## Run Locally
```bash
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json
```

## License
MIT
