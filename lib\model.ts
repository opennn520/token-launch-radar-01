export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

export interface ValuationFactors {
  base_multiple: number;
  multiple_source: string;
  size_factor: number;
  momentum_factor: number;
  maturity_factor: number;
  chain_factor: number;
  effective_multiple: number;
  age_days: number | null;
}

export interface PeerBenchmark {
  slug: string;
  name: string;
  symbol: string | null;
  tvl_usd: number;
  mcap_usd: number;
  ratio: number;
}

export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  tier: 'watchlist' | 'early';
  implied_value_usd: number;
  implied_low_usd: number;
  implied_high_usd: number;
  farm_cost_label: string;
  farm_time_label: string;
  farm_difficulty: 'Low' | 'Medium' | 'High';
  factors: ValuationFactors;
  peers: PeerBenchmark[];
  farm_steps: string[];
}

export interface CategoryBenchmark {
  category: string;
  live_count: number;
  median_ratio: number;
  p25_ratio: number;
  p75_ratio: number;
}

export interface LiveProtocolSummary {
  slug: string;
  name: string;
  symbol: string | null;
  category: string;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number;
  ratio: number;
}

export interface RadarPayload {
  as_of: string;
  source: string;
  floor_usd: number;
  total_protocols: number;
  watchlist_size: number;
  early_size: number;
  live_size: number;
  global_median_ratio: number;
  total_implied_usd: number;
  total_tvl_usd: number;
  category_benchmarks: CategoryBenchmark[];
  rows: BoardRow[];
  live_benchmarks: LiveProtocolSummary[];
}

const EXCLUDED_EARLY_CATEGORIES = new Set([
  'Bridge',
  'Canonical Bridge',
  'Liquid Staking',
  'Liquid Restaking',
  'Restaked BTC',
  'CEX',
]);

const EXCHANGE_PREFIXES = [
  'Binance',
  'Coinbase',
  'Bybit',
  'Kraken',
  'Bitget',
  'OKX',
  'Bitfinex',
  'Gemini',
];

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0.25;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  if (lo === hi) return sorted[lo]!;
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (pos - lo);
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

function daysBetween(asOf: string, listedAt: string | null): number | null {
  if (!listedAt) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / 86_400_000));
}

function isDerivedOrExchange(p: SnapshotProtocol): boolean {
  const cat = p.category ?? '';
  if (EXCLUDED_EARLY_CATEGORIES.has(cat)) return true;
  if (/\b(wrapped|staked|staking)\b/i.test(p.name)) return true;
  if (/\s(v\d+|\d+\.\d+)$/i.test(p.name)) return true;
  for (const ex of EXCHANGE_PREFIXES) {
    if (p.name.startsWith(ex)) return true;
  }
  return false;
}

function chainGasProfile(chains: string[]): { primary: string; gasText: string; isHighGas: boolean } {
  const list = chains.length > 0 ? chains : ['Ethereum'];
  const lowGasChains = ['Solana', 'Base', 'Arbitrum', 'Optimism', 'Sui', 'Aptos', 'Hyperliquid', 'Berachain', 'Ink', 'Sonic', 'Monad', 'Tron', 'Stellar', 'BSC', 'Binance', 'Polygon', 'Avalanche', 'Mantle', 'Linea', 'Scroll'];
  const preferred = list.find((c) => lowGasChains.includes(c)) ?? list[0]!;
  const isHighGas = preferred === 'Ethereum';
  const gasText = isHighGas ? '$8-$25 gas per tx on Ethereum' : '$0.01-$0.40 gas per tx on ' + preferred;
  return { primary: preferred, gasText, isHighGas };
}

function buildFarmPlan(
  p: SnapshotProtocol,
  tier: 'watchlist' | 'early',
): { steps: string[]; costLabel: string; timeLabel: string; difficulty: 'Low' | 'Medium' | 'High' } {
  const cat = p.category ?? 'DeFi';
  const { primary, gasText, isHighGas } = chainGasProfile(p.chains);
  const minDeposit = p.tvl_usd >= 500_000_000 ? '$500-$2,500' : p.tvl_usd >= 50_000_000 ? '$250-$1,000' : '$100-$500';
  const highMomentum = (p.change_7d ?? 0) >= 5;
  const multiChain = p.chains.length >= 2;

  const steps: string[] = [];

  // Step 1: Wallet & funding on lowest-friction chain
  steps.push(
    `Fund a dedicated farming wallet on ${primary} with ${minDeposit} in native gas and stablecoins/blue-chip collateral (Cost: ${gasText}; Time: 5-10 min).`,
  );

  // Step 2: Category-specific core protocol interaction
  if (/Risk Curators|Capital Allocator|Yield|Vault/i.test(cat)) {
    steps.push(
      `Deposit ${minDeposit} into ${p.name}'s highest-liquidity curated vault on ${primary} and hold receipt tokens to accrue points or loyalty weight (Cost: ${gasText} + 0% deposit fee; Time: 10 min setup, hold 4-8 weeks).`,
    );
  } else if (/Dexs|Derivatives|Perps|Options/i.test(cat)) {
    steps.push(
      `Execute 3-5 organic spot swaps or perp positions totaling $2,000+ notional volume on ${p.name} (${primary}) and add small LP liquidity (Cost: $4-$15 swap fees + ${gasText}; Time: 15-20 min/week).`,
    );
  } else if (/Lending|CDP|Collateral/i.test(cat)) {
    steps.push(
      `Supply ${minDeposit} collateral on ${p.name} (${primary}) and borrow 30%-45% LTV in stablecoins to qualify for both lender and borrower tiers safely (Cost: ${gasText} + net borrow spread ~1-3% APR; Time: 15 min setup).`,
    );
  } else if (/RWA/i.test(cat)) {
    steps.push(
      `Complete lightweight onboarding if required and mint or hold ${minDeposit} of ${p.name}'s yield-bearing RWA token on ${primary} to stay eligible for holder snapshots (Cost: ${gasText}; Time: 15-25 min).`,
    );
  } else {
    steps.push(
      `Interact with ${p.name}'s core smart contracts on ${primary} using ${minDeposit} principal across deposit, stake, or governance actions (Cost: ${gasText}; Time: 10-15 min).`,
    );
  }

  // Step 3: Cadence / retention / multi-chain depth
  if (multiChain) {
    const second = p.chains.find((c) => c !== primary) ?? p.chains[0]!;
    steps.push(
      `Maintain bi-weekly activity and mirror a secondary position on ${second} to qualify for multi-chain multiplier tiers without sybil patterns (Cost: $2-$10 bridge/gas; Time: 10 min every 2 weeks).`,
    );
  } else {
    steps.push(
      `Repeat a small rebalance, claim, or top-up transaction every 10-14 days across at least 4 distinct weeks to satisfy active-epoch snapshot filters (Cost: ${isHighGas ? '$10-$20' : '<$1'} per cycle; Time: 5 min/cycle).`,
    );
  }

  // Step 4: Risk & snapshot monitoring
  steps.push(
    highMomentum
      ? `Track ${p.name}'s rapid TVL inflow (+${p.change_7d!.toFixed(1)}% 7d) and cap exposure to <10% of portfolio while watching for points-season cutoff announcements (Cost: $0; Time: 5 min/week).`
      : `Verify ${p.name} still records no live token before each epoch, log wallet tx hashes, and keep positions above dust thresholds until TGE claim opens (Cost: $0; Time: 5 min/week).`,
  );

  const difficulty: 'Low' | 'Medium' | 'High' = isHighGas
    ? 'High'
    : /Derivatives|Perps|CDP|Collateral/i.test(cat)
      ? 'Medium'
      : 'Low';

  const costLabel = isHighGas ? `${minDeposit} + ~$25-$60 gas` : `${minDeposit} + <$3 gas`;
  const timeLabel = tier === 'watchlist' ? '20 min setup · 5 min/wk' : '15 min setup · 5 min/wk';

  return { steps, costLabel, timeLabel, difficulty };
}

export function parseSnapshot(raw: string): Snapshot {
  const data = JSON.parse(raw) as Snapshot;
  if (!data || !Array.isArray(data.protocols) || !Array.isArray(data.watchlist)) {
    throw new Error('Invalid snapshot JSON structure');
  }
  return data;
}

export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: RadarPayload } {
  const watchlistSet = new Set(snapshot.watchlist);

  // 1. Empirical benchmarks from live protocols with both mcap_usd and tvl_usd
  const liveProtocols = snapshot.protocols.filter(
    (p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0,
  );

  const globalRatios = liveProtocols
    .map((p) => clamp(p.mcap_usd! / p.tvl_usd, 0.02, 2.5))
    .sort((a, b) => a - b);

  const globalMedian = quantile(globalRatios, 0.5);
  const globalP25 = quantile(globalRatios, 0.25);
  const globalP75 = quantile(globalRatios, 0.75);

  const catMap = new Map<string, SnapshotProtocol[]>();
  for (const p of liveProtocols) {
    const c = p.category ?? 'Other';
    const arr = catMap.get(c);
    if (arr) arr.push(p);
    else catMap.set(c, [p]);
  }

  const categoryBenchmarks: CategoryBenchmark[] = [];
  const catStats = new Map<string, { count: number; median: number; p25: number; p75: number; protos: SnapshotProtocol[] }>();

  for (const [category, protos] of catMap.entries()) {
    const ratios = protos
      .map((p) => clamp(p.mcap_usd! / p.tvl_usd, 0.02, 2.5))
      .sort((a, b) => a - b);
    const stat = {
      count: protos.length,
      median: quantile(ratios, 0.5),
      p25: quantile(ratios, 0.25),
      p75: quantile(ratios, 0.75),
      protos,
    };
    catStats.set(category, stat);
    categoryBenchmarks.push({
      category,
      live_count: stat.count,
      median_ratio: round4(stat.median),
      p25_ratio: round4(stat.p25),
      p75_ratio: round4(stat.p75),
    });
  }
  categoryBenchmarks.sort((a, b) => b.live_count - a.live_count || a.category.localeCompare(b.category));

  // 2. Select candidates: all watchlist + top 160 non-derived pre-token protocols
  const preTokenCandidates: { p: SnapshotProtocol; tier: 'watchlist' | 'early' }[] = [];
  for (const p of snapshot.protocols) {
    if (watchlistSet.has(p.slug)) {
      preTokenCandidates.push({ p, tier: 'watchlist' });
    } else if (p.gecko_id === null && p.symbol === null && !isDerivedOrExchange(p)) {
      preTokenCandidates.push({ p, tier: 'early' });
    }
  }

  const SHRINKAGE_K = 4;

  const scored = preTokenCandidates.map(({ p, tier }) => {
    const cat = p.category ?? 'Other';
    const cStat = catStats.get(cat);
    const n = cStat ? cStat.count : 0;

    // Empirical Bayes shrinkage of category multiple toward global median
    const baseMultiple = cStat
      ? (n * cStat.median + SHRINKAGE_K * globalMedian) / (n + SHRINKAGE_K)
      : globalMedian;
    const lowMultiple = cStat
      ? (n * cStat.p25 + SHRINKAGE_K * globalP25) / (n + SHRINKAGE_K)
      : globalP25;
    const highMultiple = cStat
      ? (n * cStat.p75 + SHRINKAGE_K * globalP75) / (n + SHRINKAGE_K)
      : globalP75;

    // Factor 1: Scale / liquidity network effect (log10 relative to $50M floor)
    const logRatio = Math.log10(Math.max(p.tvl_usd, 1_000_000) / snapshot.floor_usd);
    const sizeFactor = clamp(1.0 + 0.11 * logRatio, 0.82, 1.25);

    // Factor 2: 7-day TVL momentum
    const ch7 = p.change_7d === null ? 0 : clamp(p.change_7d, -30, 60);
    const momentumFactor = clamp(1.0 + ch7 * 0.005, 0.85, 1.30);

    // Factor 3: Operational maturity without a token
    const ageDays = daysBetween(snapshot.as_of, p.listed_at);
    const maturityFactor =
      ageDays === null ? 1.0 : clamp(0.88 + 0.052 * Math.log1p(ageDays / 30), 0.88, 1.22);

    // Factor 4: Multi-chain footprint
    const chainCount = Math.max(1, p.chains.length);
    const chainFactor = clamp(1.0 + 0.035 * Math.log2(chainCount), 1.0, 1.15);

    const combinedFactor = sizeFactor * momentumFactor * maturityFactor * chainFactor;
    const effectiveMultiple = baseMultiple * combinedFactor;

    const implied = Math.max(1_000_000, Math.round(p.tvl_usd * effectiveMultiple));
    const impliedLow = Math.max(500_000, Math.round(p.tvl_usd * lowMultiple * combinedFactor));
    const impliedHigh = Math.max(implied, Math.round(p.tvl_usd * highMultiple * combinedFactor));

    // Comparable live peers (closest TVL in same category, else global)
    const peerPool = cStat && cStat.protos.length >= 2 ? cStat.protos : liveProtocols;
    const peers: PeerBenchmark[] = [...peerPool]
      .sort((a, b) => Math.abs(Math.log10(a.tvl_usd / Math.max(p.tvl_usd, 1))) - Math.abs(Math.log10(b.tvl_usd / Math.max(p.tvl_usd, 1))) || a.slug.localeCompare(b.slug))
      .slice(0, 3)
      .map((peer) => ({
        slug: peer.slug,
        name: peer.name,
        symbol: peer.symbol,
        tvl_usd: peer.tvl_usd,
        mcap_usd: peer.mcap_usd!,
        ratio: round4(peer.mcap_usd! / peer.tvl_usd),
      }));

    const farm = buildFarmPlan(p, tier);

    return {
      slug: p.slug,
      name: p.name,
      category: cat,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      change_7d: p.change_7d,
      listed_at: p.listed_at,
      tier,
      implied_value_usd: implied,
      implied_low_usd: impliedLow,
      implied_high_usd: impliedHigh,
      farm_cost_label: farm.costLabel,
      farm_time_label: farm.timeLabel,
      farm_difficulty: farm.difficulty,
      factors: {
        base_multiple: round4(baseMultiple),
        multiple_source: cStat ? `${cat} (${n} live peers, shrunk to global)` : 'Global live median',
        size_factor: round4(sizeFactor),
        momentum_factor: round4(momentumFactor),
        maturity_factor: round4(maturityFactor),
        chain_factor: round4(chainFactor),
        effective_multiple: round4(effectiveMultiple),
        age_days: ageDays,
      },
      peers,
      farm_steps: farm.steps,
    };
  });

  // Keep all watchlist + top 160 early by implied value
  const watchlistRows = scored.filter((r) => r.tier === 'watchlist');
  const earlyRows = scored
    .filter((r) => r.tier === 'early')
    .sort((a, b) => b.implied_value_usd - a.implied_value_usd || b.tvl_usd - a.tvl_usd || a.slug.localeCompare(b.slug))
    .slice(0, 160);

  const combined = [...watchlistRows, ...earlyRows].sort(
    (a, b) => b.implied_value_usd - a.implied_value_usd || b.tvl_usd - a.tvl_usd || a.slug.localeCompare(b.slug),
  );

  const board: BoardRow[] = combined.map((row, idx) => ({
    rank: idx + 1,
    ...row,
  }));

  const liveBenchmarks: LiveProtocolSummary[] = [...liveProtocols]
    .sort((a, b) => b.mcap_usd! - a.mcap_usd! || a.slug.localeCompare(b.slug))
    .slice(0, 30)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      symbol: p.symbol,
      category: p.category ?? 'Other',
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd!,
      ratio: round4(p.mcap_usd! / p.tvl_usd),
    }));

  const radar: RadarPayload = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    total_protocols: snapshot.protocols.length,
    watchlist_size: watchlistRows.length,
    early_size: earlyRows.length,
    live_size: liveProtocols.length,
    global_median_ratio: round4(globalMedian),
    total_implied_usd: board.reduce((s, r) => s + r.implied_value_usd, 0),
    total_tvl_usd: board.reduce((s, r) => s + r.tvl_usd, 0),
    category_benchmarks: categoryBenchmarks,
    rows: board,
    live_benchmarks: liveBenchmarks,
  };

  return { board, radar };
}

export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  if (board.length < 100 || board.length > 4000) {
    return `board has ${board.length} rows (expected 100..4000)`;
  }
  const snapSlugs = new Set(snapshot.protocols.map((p) => p.slug));
  const seen = new Set<string>();
  let prevVal = Infinity;
  const distinctVals = new Set<number>();

  for (let i = 0; i < board.length; i++) {
    const r = board[i]!;
    if (!snapSlugs.has(r.slug)) return `unknown slug ${r.slug}`;
    if (seen.has(r.slug)) return `duplicate slug ${r.slug}`;
    seen.add(r.slug);
    if (r.rank !== i + 1) return `rank mismatch at index ${i}: ${r.rank}`;
    if (!Number.isInteger(r.implied_value_usd) || r.implied_value_usd <= 0) {
      return `invalid implied_value_usd on ${r.slug}`;
    }
    if (r.implied_value_usd > prevVal) return `implied_value_usd rose at rank ${r.rank}`;
    prevVal = r.implied_value_usd;
    distinctVals.add(r.implied_value_usd);
    if (!Array.isArray(r.farm_steps) || r.farm_steps.length < 3 || r.farm_steps.length > 12) {
      return `invalid farm_steps count on ${r.slug}`;
    }
    for (const s of r.farm_steps) {
      const t = s.trim();
      if (t.length < 20 || t.length > 600) return `farm_step length out of bounds on ${r.slug}`;
    }
  }
  if (distinctVals.size < 2) return 'all implied values are identical';
  for (const w of snapshot.watchlist) {
    if (!seen.has(w)) return `missing watchlist slug ${w}`;
  }
  return null;
}

export function dataScript(radar: RadarPayload): string {
  return `window.TOKEN_RADAR_DATA = ${JSON.stringify(radar)};\n`;
}
