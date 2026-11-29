(function () {
  const data = window.TOKEN_RADAR_DATA;
  if (!data || !Array.isArray(data.rows)) return;

  const state = {
    view: 'radar',
    search: '',
    tier: 'all',
    category: 'all',
    chain: 'all',
    sort: 'rank',
    selectedSlug: data.rows[0] ? data.rows[0].slug : null,
  };

  function fmtUsd(n) {
    if (n === null || n === undefined || !Number.isFinite(n)) return '--';
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return '$' + (n / 1e3).toFixed(0) + 'K';
    return '$' + Math.round(n);
  }

  function fmtPct(n) {
    if (n === null || n === undefined || !Number.isFinite(n)) return 'n/a';
    const sign = n > 0 ? '+' : '';
    return sign + n.toFixed(1) + '%';
  }

  function esc(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function initHeaderAndKpis() {
    document.getElementById('meta-asof').textContent = 'Snapshot ' + data.as_of + ' · ' + data.total_protocols + ' protocols';
    document.getElementById('kpi-watchlist').textContent = data.watchlist_size + ' / ' + data.watchlist_size + ' (100%)';
    document.getElementById('kpi-watchlist-sub').textContent =
      'Floor >= ' + fmtUsd(data.floor_usd) + ' TVL + ' + data.early_size + ' early finds';
    document.getElementById('kpi-implied').textContent = fmtUsd(data.total_implied_usd);
    document.getElementById('kpi-implied-sub').textContent = 'Across ' + data.rows.length + ' ranked pre-token protocols';
    document.getElementById('kpi-tvl').textContent = fmtUsd(data.total_tvl_usd);
    document.getElementById('kpi-anchor').textContent = data.global_median_ratio.toFixed(2) + 'x';
    document.getElementById('kpi-anchor-sub').textContent = 'Median MCAP/TVL across ' + data.live_size + ' live tokens';
  }

  function populateSelects() {
    const cats = [...new Set(data.rows.map((r) => r.category))].sort();
    const chains = [...new Set(data.rows.flatMap((r) => r.chains))].sort();

    const catSel = document.getElementById('category-select');
    for (const c of cats) {
      const opt = document.createElement('option');
      opt.value = c;
      opt.textContent = c;
      catSel.appendChild(opt);
    }

    const chainSel = document.getElementById('chain-select');
    for (const ch of chains) {
      const opt = document.createElement('option');
      opt.value = ch;
      opt.textContent = ch;
      chainSel.appendChild(opt);
    }
  }

  function getFilteredRows() {
    const q = state.search.trim().toLowerCase();
    const list = data.rows.filter((r) => {
      if (state.tier !== 'all' && r.tier !== state.tier) return false;
      if (state.category !== 'all' && r.category !== state.category) return false;
      if (state.chain !== 'all' && !r.chains.includes(state.chain)) return false;
      if (q) {
        const hay = (r.name + ' ' + r.slug + ' ' + r.category + ' ' + r.chains.join(' ')).toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...list];
    if (state.sort === 'rank') sorted.sort((a, b) => a.rank - b.rank);
    else if (state.sort === 'tvl') sorted.sort((a, b) => b.tvl_usd - a.tvl_usd);
    else if (state.sort === 'change_7d') sorted.sort((a, b) => (b.change_7d ?? -999) - (a.change_7d ?? -999));
    else if (state.sort === 'multiple') sorted.sort((a, b) => b.factors.effective_multiple - a.factors.effective_multiple);
    else if (state.sort === 'age') sorted.sort((a, b) => (b.factors.age_days ?? -1) - (a.factors.age_days ?? -1));
    return sorted;
  }

  function renderBoard() {
    const rows = getFilteredRows();
    const tbody = document.getElementById('board-tbody');
    document.getElementById('result-count').textContent = 'Showing ' + rows.length + ' of ' + data.rows.length + ' protocols';

    if (rows.length > 0 && !rows.some((r) => r.slug === state.selectedSlug)) {
      state.selectedSlug = rows[0].slug;
    }

    tbody.innerHTML = rows
      .map((r) => {
        const isSel = r.slug === state.selectedSlug;
        const chClass = r.change_7d === null ? 'muted' : r.change_7d >= 0 ? 'pos' : 'neg';
        const chainBadges = r.chains
          .slice(0, 3)
          .map((c) => '<span class="badge badge-chain">' + esc(c) + '</span>')
          .join('');
        const extraChains = r.chains.length > 3 ? '<span class="badge badge-chain">+' + (r.chains.length - 3) + '</span>' : '';
        return (
          '<tr data-slug="' + esc(r.slug) + '" class="' + (isSel ? 'selected' : '') + '">' +
          '<td class="col-rank mono">' + r.rank + '</td>' +
          '<td><div class="proto-cell">' +
          '<div class="proto-name-row"><span class="proto-name">' + esc(r.name) + '</span>' +
          '<span class="badge ' + (r.tier === 'watchlist' ? 'badge-watchlist' : 'badge-early') + '">' + esc(r.tier) + '</span></div>' +
          '<div class="chains-row">' + chainBadges + extraChains + '</div>' +
          '</div></td>' +
          '<td class="muted">' + esc(r.category) + '</td>' +
          '<td class="col-num mono">' + fmtUsd(r.tvl_usd) + '</td>' +
          '<td class="col-num mono ' + chClass + '">' + fmtPct(r.change_7d) + '</td>' +
          '<td class="col-num mono">' + r.factors.effective_multiple.toFixed(2) + 'x</td>' +
          '<td class="col-num mono accent-blue"><strong>' + fmtUsd(r.implied_value_usd) + '</strong></td>' +
          '<td><div class="farm-mini">' + esc(r.farm_cost_label) + '</div><div class="farm-mini muted">' + esc(r.farm_time_label) + '</div></td>' +
          '</tr>'
        );
      })
      .join('');

    renderDetail();
  }

  function renderDetail() {
    const container = document.getElementById('detail-content');
    const row = data.rows.find((r) => r.slug === state.selectedSlug);
    if (!row) {
      container.innerHTML = '<p class="muted">Select a protocol from the board to inspect its valuation model and farm plan.</p>';
      return;
    }

    const f = row.factors;
    const span = Math.max(1, row.implied_high_usd - row.implied_low_usd);
    const pctPos = Math.max(8, Math.min(95, ((row.implied_value_usd - row.implied_low_usd) / span) * 100));
    const chClass = row.change_7d === null ? 'muted' : row.change_7d >= 0 ? 'pos' : 'neg';

    const peersHtml = row.peers
      .map(
        (p) =>
          '<div class="peer-row">' +
          '<div><strong>' + esc(p.name) + '</strong> <span class="muted">' + esc(p.symbol || '') + '</span></div>' +
          '<div class="mono muted">TVL ' + fmtUsd(p.tvl_usd) + ' · MCAP ' + fmtUsd(p.mcap_usd) + ' · <strong class="accent-green">' + p.ratio.toFixed(2) + 'x</strong></div>' +
          '</div>',
      )
      .join('');

    const stepsHtml = row.farm_steps
      .map(
        (s, idx) =>
          '<li class="step-item"><span class="step-num">' + (idx + 1) + '</span><span>' + esc(s) + '</span></li>',
      )
      .join('');

    container.innerHTML =
      '<div class="detail-header">' +
      '<div>' +
      '<div class="detail-title">' + esc(row.name) + ' <span class="badge ' + (row.tier === 'watchlist' ? 'badge-watchlist' : 'badge-early') + '">' + esc(row.tier) + '</span></div>' +
      '<div class="detail-meta">' + esc(row.category) + ' · TVL ' + fmtUsd(row.tvl_usd) + ' · 7d <span class="' + chClass + '">' + fmtPct(row.change_7d) + '</span>' + (f.age_days !== null ? ' · ' + f.age_days + 'd live' : '') + '</div>' +
      '</div>' +
      '<div class="detail-rank-box mono"><span>Rank</span><strong>#' + row.rank + '</strong></div>' +
      '</div>' +
      '<div class="val-card">' +
      '<div class="val-top"><span class="kpi-label">Implied Launch Value</span><strong class="val-main mono">' + fmtUsd(row.implied_value_usd) + '</strong></div>' +
      '<div class="val-range-bar"><div class="val-range-fill" style="width:' + pctPos.toFixed(0) + '%"></div></div>' +
      '<div class="val-range-labels mono"><span>P25 Bear: ' + fmtUsd(row.implied_low_usd) + '</span><span>Effective: ' + f.effective_multiple.toFixed(2) + 'x TVL</span><span>P75 Bull: ' + fmtUsd(row.implied_high_usd) + '</span></div>' +
      '</div>' +
      '<div>' +
      '<div class="section-title">Valuation Factor Breakdown</div>' +
      '<div class="factor-list">' +
      '<div class="factor-item"><span class="factor-name">Base Multiple</span><span class="factor-val mono">' + f.base_multiple.toFixed(2) + 'x</span></div>' +
      '<div class="factor-item"><span class="factor-name">Scale Factor</span><span class="factor-val mono">' + f.size_factor.toFixed(2) + 'x</span></div>' +
      '<div class="factor-item"><span class="factor-name">7d Momentum</span><span class="factor-val mono">' + f.momentum_factor.toFixed(2) + 'x</span></div>' +
      '<div class="factor-item"><span class="factor-name">Maturity &times; Chains</span><span class="factor-val mono">' + (f.maturity_factor * f.chain_factor).toFixed(2) + 'x</span></div>' +
      '</div>' +
      '</div>' +
      '<div>' +
      '<div class="section-title">Comparable Live Token Peers (' + esc(f.multiple_source) + ')</div>' +
      '<div class="peer-list">' + peersHtml + '</div>' +
      '</div>' +
      '<div>' +
      '<div class="section-title">Actionable Farm Plan</div>' +
      '<div class="farm-summary-bar">' +
      '<span class="farm-chip">Cost: <strong>' + esc(row.farm_cost_label) + '</strong></span>' +
      '<span class="farm-chip">Time: <strong>' + esc(row.farm_time_label) + '</strong></span>' +
      '<span class="farm-chip">Effort: <strong>' + esc(row.farm_difficulty) + '</strong></span>' +
      '</div>' +
      '<ol class="steps-list">' + stepsHtml + '</ol>' +
      '</div>';
  }

  function renderLiveView() {
    document.getElementById('cat-bench-tbody').innerHTML = data.category_benchmarks
      .slice(0, 18)
      .map(
        (c) =>
          '<tr><td>' + esc(c.category) + '</td>' +
          '<td class="col-num mono">' + c.live_count + '</td>' +
          '<td class="col-num mono muted">' + c.p25_ratio.toFixed(2) + 'x</td>' +
          '<td class="col-num mono accent-green"><strong>' + c.median_ratio.toFixed(2) + 'x</strong></td>' +
          '<td class="col-num mono muted">' + c.p75_ratio.toFixed(2) + 'x</td></tr>',
      )
      .join('');

    document.getElementById('live-proto-tbody').innerHTML = data.live_benchmarks
      .map(
        (p) =>
          '<tr><td><strong>' + esc(p.name) + '</strong></td>' +
          '<td class="mono muted">' + esc(p.symbol || '--') + '</td>' +
          '<td class="muted">' + esc(p.category) + '</td>' +
          '<td class="col-num mono">' + fmtUsd(p.tvl_usd) + '</td>' +
          '<td class="col-num mono">' + fmtUsd(p.mcap_usd) + '</td>' +
          '<td class="col-num mono accent-green">' + p.ratio.toFixed(2) + 'x</td></tr>',
      )
      .join('');
  }

  function bindEvents() {
    document.getElementById('board-tbody').addEventListener('click', (e) => {
      const tr = e.target.closest('tr[data-slug]');
      if (!tr) return;
      state.selectedSlug = tr.getAttribute('data-slug');
      renderBoard();
    });

    document.getElementById('search-input').addEventListener('input', (e) => {
      state.search = e.target.value;
      renderBoard();
    });

    document.querySelectorAll('.pill[data-tier]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.pill[data-tier]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        state.tier = btn.getAttribute('data-tier');
        renderBoard();
      });
    });

    document.getElementById('category-select').addEventListener('change', (e) => {
      state.category = e.target.value;
      renderBoard();
    });

    document.getElementById('chain-select').addEventListener('change', (e) => {
      state.chain = e.target.value;
      renderBoard();
    });

    document.getElementById('sort-select').addEventListener('change', (e) => {
      state.sort = e.target.value;
      renderBoard();
    });

    document.getElementById('reset-btn').addEventListener('click', () => {
      state.search = '';
      state.tier = 'all';
      state.category = 'all';
      state.chain = 'all';
      state.sort = 'rank';
      document.getElementById('search-input').value = '';
      document.getElementById('category-select').value = 'all';
      document.getElementById('chain-select').value = 'all';
      document.getElementById('sort-select').value = 'rank';
      document.querySelectorAll('.pill[data-tier]').forEach((b) => b.classList.toggle('active', b.getAttribute('data-tier') === 'all'));
      renderBoard();
    });

    const tabRadar = document.getElementById('tab-radar');
    const tabLive = document.getElementById('tab-live');
    tabRadar.addEventListener('click', () => {
      tabRadar.classList.add('active');
      tabLive.classList.remove('active');
      document.getElementById('radar-toolbar').classList.remove('hidden');
      document.getElementById('radar-view').classList.remove('hidden');
      document.getElementById('live-view').classList.add('hidden');
    });
    tabLive.addEventListener('click', () => {
      tabLive.classList.add('active');
      tabRadar.classList.remove('active');
      document.getElementById('radar-toolbar').classList.add('hidden');
      document.getElementById('radar-view').classList.add('hidden');
      document.getElementById('live-view').classList.remove('hidden');
    });
  }

  function applyHashState() {
    const hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    const params = new URLSearchParams(hash);
    if (params.get('tier')) {
      state.tier = params.get('tier');
      document.querySelectorAll('.pill[data-tier]').forEach((b) => b.classList.toggle('active', b.getAttribute('data-tier') === state.tier));
    }
    if (params.get('category')) {
      state.category = params.get('category');
      document.getElementById('category-select').value = state.category;
    }
    if (params.get('chain')) {
      state.chain = params.get('chain');
      document.getElementById('chain-select').value = state.chain;
    }
    if (params.get('sort')) {
      state.sort = params.get('sort');
      document.getElementById('sort-select').value = state.sort;
    }
    if (params.get('select')) {
      state.selectedSlug = params.get('select');
    }
  }

  initHeaderAndKpis();
  populateSelects();
  applyHashState();
  renderLiveView();
  bindEvents();
  renderBoard();
})();
