(function attachTwRatingUI(global) {
  'use strict';

  const DISCLAIMER = '以上數據彙整自公開財報與法人共識，僅供研究參考，不構成買賣建議。';

  const TIER_TABLE = [
    { code: 'S', label: 'Tier S 夢幻企業', min: 85, max: 100, peLow: 35, peHigh: 40, color: '#0f766e', bg: '#e6f7f4' },
    { code: 'A', label: 'Tier A 頂級成長', min: 70, max: 84, peLow: 25, peHigh: 30, color: '#1d4ed8', bg: '#eff6ff' },
    { code: 'B', label: 'Tier B 穩健優質', min: 55, max: 69, peLow: 15, peHigh: 20, color: '#4338ca', bg: '#eef2ff' },
    { code: 'C', label: 'Tier C 一般企業', min: 40, max: 54, peLow: 10, peHigh: 15, color: '#b45309', bg: '#fef3c7' },
    { code: 'D', label: 'Tier D 價值陷阱', min: 0, max: 39, peLow: 5, peHigh: 10, color: '#b91c1c', bg: '#fef2f2' },
  ];

  const DIMENSIONS = [
    {
      key: 'd1_position',
      shortLabel: '地位',
      label: '產業鏈地位',
      inverse: false,
      brackets: [
        { min: 16, max: 20, label: '統治者', desc: '全球龍頭或具不可取代定價權' },
        { min: 11, max: 15, label: '關鍵寡佔', desc: '利基/高階前2–3大，Tier-1 供應商' },
        { min: 6, max: 10, label: '供應鏈要角', desc: '中階供應商，主要比拼成本與交期' },
        { min: 0, max: 5, label: '價格接受者', desc: '標準品、議價能力弱' },
      ],
    },
    {
      key: 'd2_growth',
      shortLabel: '成長',
      label: '產業成長性',
      inverse: false,
      brackets: [
        { min: 16, max: 20, label: '爆發成長', desc: '>30% 結構性營收/獲利成長' },
        { min: 11, max: 15, label: '高速成長', desc: '20%~30% 穩定高速成長' },
        { min: 6, max: 10, label: '溫和成長', desc: '10%~20% 溫和成長' },
        { min: 0, max: 5, label: '停滯或衰退', desc: '<10% 成熟持平或衰退' },
      ],
    },
    {
      key: 'd3_moat',
      shortLabel: '護城河',
      label: '企業護城河',
      inverse: false,
      brackets: [
        { min: 16, max: 20, label: '無法替代', desc: '多年製程/生態鎖定、高轉換成本與專利壁壘' },
        { min: 11, max: 15, label: '高門檻', desc: '長認證週期、高階規格領先、專屬產能' },
        { min: 6, max: 10, label: '中等門檻', desc: '規模或關係優勢，1–2 週期可複製' },
        { min: 0, max: 5, label: '無護城河', desc: '易被替代、低技術/IP 門檻' },
      ],
    },
    {
      key: 'd4_financial',
      shortLabel: '財務',
      label: '財務商業模式',
      inverse: false,
      brackets: [
        { min: 16, max: 20, label: '印鈔機模式', desc: 'GM>35–40% / OM>25–30%、ROE>25–30%、強自由現金流' },
        { min: 11, max: 15, label: '優質製造', desc: '毛利與 ROE(12–25%) 穩健，負債比<55%' },
        { min: 6, max: 10, label: '辛苦錢（代工）', desc: '毛利偏薄、景氣循環敏感' },
        { min: 0, max: 5, label: '體質脆弱', desc: '自由現金流負、高槓桿壓力' },
      ],
    },
    {
      key: 'd5_risk',
      shortLabel: '風險',
      label: '風險因子',
      inverse: true,
      note: '分數越高代表風險越低、越安全',
      brackets: [
        { min: 16, max: 20, label: '極低風險', desc: '客戶/區域高度分散、抗循環、資產負債表極強' },
        { min: 11, max: 15, label: '可控風險', desc: '總經/匯率/地緣/折舊/供應鏈風險可控' },
        { min: 6, max: 10, label: '高風險', desc: '單一客戶集中、高度景氣循環或 EPS 預估分歧大' },
        { min: 0, max: 5, label: '極度危險', desc: '重大治理、償債、法規或淘汰風險' },
      ],
    },
  ];

  const ICONS = {
    copy: '<svg class="btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
    share: '<svg class="btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>',
    refresh: '<svg class="btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M23 4v6h-6"/><path d="M1 20v-6h6"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></svg>',
  };

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
  }

  function fmt(v, suffix = '') {
    if (v === null || v === undefined || v === '' || Number.isNaN(Number(v))) return '—';
    return `${Number(v).toLocaleString('zh-TW', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}${suffix}`;
  }

  function fmtPct(v) {
    if (v === null || v === undefined || v === '' || Number.isNaN(Number(v))) return '—';
    const n = Number(v);
    return `${n >= 0 ? '+' : ''}${n.toFixed(1)}%`;
  }

  function clampScore(value) {
    const num = Number(value);
    if (!Number.isFinite(num)) return 10;
    return Math.max(0, Math.min(20, Math.round(num)));
  }

  function mapTier(total) {
    const s = Math.max(0, Math.min(100, Math.round(Number(total) || 0)));
    return TIER_TABLE.find((t) => s >= t.min && s <= t.max) || TIER_TABLE[TIER_TABLE.length - 1];
  }

  function getDimensionBracket(dimKey, score) {
    const dim = DIMENSIONS.find((d) => d.key === dimKey);
    if (!dim) return { label: '—', desc: '' };
    const s = clampScore(score);
    return dim.brackets.find((b) => s >= b.min && s <= b.max) || dim.brackets[dim.brackets.length - 1];
  }

  let toastTimer = null;
  function showToast(message) {
    let el = document.getElementById('toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'toast';
      el.className = 'toast';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      document.body.appendChild(el);
    }
    el.textContent = String(message || '');
    el.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2400);
  }

  async function copyToClipboard(text) {
    const str = String(text || '');
    if (!str) return false;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(str);
        return true;
      }
    } catch {
      // Fallback below
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = str;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }

  function buildLineShareUrl({ url, text }) {
    const shareText = text ? `${text}\n${url}` : url;
    return `https://line.me/R/msg/text/?${encodeURIComponent(shareText)}`;
  }

  function buildRadarSvg(series, labels) {
    const size = 296;
    const cx = size / 2;
    const cy = size / 2 + 4;
    const maxR = 100;
    const count = labels.length;
    const angleOf = (i) => -Math.PI / 2 + (i * 2 * Math.PI) / count;
    const pt = (r, i) => [cx + r * Math.cos(angleOf(i)), cy + r * Math.sin(angleOf(i))];

    let grid = '';
    for (const frac of [0.25, 0.5, 0.75, 1]) {
      const pts = labels.map((_, i) => pt(maxR * frac, i).map((n) => n.toFixed(1)).join(',')).join(' ');
      grid += `<polygon points="${pts}" fill="${frac === 1 ? '#f9f8f5' : 'none'}" stroke="#d8d5cc" stroke-width="${frac === 1 ? 1.4 : 0.9}" />`;
    }

    const axes = labels.map((label, i) => {
      const [x, y] = pt(maxR, i);
      const [lx, ly] = pt(maxR + 24, i);
      return `
        <line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="#e5e3dc" stroke-width="1" />
        <text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="middle" dominant-baseline="middle" font-size="12.5" font-weight="700" fill="#334155">${esc(label)}</text>`;
    }).join('');

    const scaleTicks = [5, 10, 15, 20].map((val) => {
      const [, ty] = pt((val / 20) * maxR, 0);
      return `<text x="${(cx + 5).toFixed(1)}" y="${(ty + 3).toFixed(1)}" font-size="10" fill="#7b8494">${val}</text>`;
    }).join('');

    const polys = series.map((s) => {
      const pts = s.scores.map((val, i) => pt((clampScore(val) / 20) * maxR, i).map((n) => n.toFixed(1)).join(',')).join(' ');
      const dots = s.scores.map((val, i) => {
        const [x, y] = pt((clampScore(val) / 20) * maxR, i);
        return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4" fill="${s.stroke}" stroke="#ffffff" stroke-width="1.5" />`;
      }).join('');
      return `<polygon points="${pts}" fill="${s.fill}" stroke="${s.stroke}" stroke-width="2.4" stroke-linejoin="round" />${dots}`;
    }).join('');

    return `<svg viewBox="0 0 ${size} ${size}" width="100%" style="max-width:316px;height:auto;" role="img" aria-label="五大維度競爭力雷達圖">${grid}${axes}${scaleTicks}${polys}</svg>`;
  }

  function renderHeroCard(rating, { scoreOverride, accentOverride, compact = false } = {}) {
    const total = scoreOverride !== undefined ? scoreOverride : rating.totalScore;
    const tier = mapTier(total);
    const bg = accentOverride || tier.color;
    const eps = rating.valuation?.eps;
    const close = rating.stock?.closePrice;
    const fairLow = eps && eps > 0 ? eps * tier.peLow : null;
    const fairHigh = eps && eps > 0 ? eps * tier.peHigh : null;
    const upsideMid = (fairLow !== null && fairHigh !== null && close && close > 0)
      ? `${fmtPct(((fairLow - close) / close) * 100)} ~ ${fmtPct(((fairHigh - close) / close) * 100)}`
      : '—';

    return `
      <div class="tier-hero" style="background:${bg}">
        <div class="tier-hero-top">
          <span>${esc(rating.stock.marketLabel)} <span class="mono">${esc(rating.stock.ticker)}</span>${rating.stock.industry ? ' · ' + esc(rating.stock.industry) : ''}</span>
          <span class="tier-hero-badge">Tier ${esc(tier.code)}</span>
        </div>
        <div class="tier-hero-main">
          <div class="tier-hero-name">${esc(rating.stock.name)}</div>
          <div class="tier-hero-score num">${total}<small>/100</small></div>
        </div>
        <div class="tier-hero-sub">${esc(tier.label)} · 表定目標本益比 <span class="num">${tier.peLow}x ~ ${tier.peHigh}x</span></div>
        <div class="tier-hero-stats ${compact ? 'compact' : ''}">
          <div>
            <div class="tier-stat-label">收盤價</div>
            <div class="tier-stat-val num">${fmt(close, ' 元')}</div>
          </div>
          <div>
            <div class="tier-stat-label">目前本益比</div>
            <div class="tier-stat-val num">${fmt(rating.stock.peRatio, 'x')}</div>
          </div>
          <div>
            <div class="tier-stat-label">表定合理價</div>
            <div class="tier-stat-val num">${fairLow !== null ? `${fmt(fairLow)}~${fmt(fairHigh)}` : '—'}</div>
          </div>
          ${compact ? '' : `
          <div>
            <div class="tier-stat-label">潛在空間</div>
            <div class="tier-stat-val num">${esc(upsideMid)}</div>
          </div>`}
        </div>
      </div>`;
  }

  function formatMetaTime(data) {
    const parts = [];
    if (data.stock?.priceDate) parts.push(`股價日期：${data.stock.priceDate}`);
    else if (data.stockA?.stock?.priceDate) parts.push(`股價日期：${data.stockA.stock.priceDate}`);
    if (data.cached) parts.push('快取結果（6 小時內）');
    if (data.modelUsed) parts.push(`AI：${data.modelUsed}`);
    if (data.isDemo) parts.push('展示範例模式');
    return parts.join(' · ');
  }

  function buildToolbarHtml({ metaText, showForceRefresh }) {
    return `
      <div class="report-toolbar">
        <div class="report-meta">${esc(metaText || '即時台股公開行情與 AI 五大維度評級')}</div>
        <div class="toolbar-actions">
          <button type="button" class="btn btn-secondary btn-sm" data-action="copy-share">${ICONS.copy}複製分享連結</button>
          <a class="btn btn-line btn-sm" data-action="line-share" target="_blank" rel="noopener noreferrer">${ICONS.share}分享到 LINE</a>
          ${showForceRefresh ? `<button type="button" class="btn btn-ghost btn-sm" data-action="force-refresh">${ICONS.refresh}強制重算</button>` : ''}
        </div>
      </div>`;
  }

  function bindToolbar(root, { shareUrl, shareText, onForceRefresh }) {
    const copyBtn = root.querySelector('[data-action="copy-share"]');
    const lineBtn = root.querySelector('[data-action="line-share"]');
    const refreshBtn = root.querySelector('[data-action="force-refresh"]');

    if (lineBtn) {
      lineBtn.href = buildLineShareUrl({ url: shareUrl, text: shareText });
    }
    if (copyBtn) {
      copyBtn.addEventListener('click', async () => {
        const ok = await copyToClipboard(shareUrl);
        if (ok) {
          showToast('已複製報告分享連結');
        } else {
          showToast('複製失敗，請手動複製網址列');
        }
      });
    }
    if (refreshBtn && typeof onForceRefresh === 'function') {
      refreshBtn.addEventListener('click', () => onForceRefresh());
    }
  }

  function createSimulator(container, rating, accentColor, idPrefix) {
    const close = Number(rating.stock?.closePrice || 0);
    const val = rating.valuation || {};
    const baseEps = val.eps && val.eps > 0 ? Number(val.eps) : (val.ttmEps && val.ttmEps > 0 ? Number(val.ttmEps) : 10);
    const epsMin = Math.max(0.5, Number((baseEps * 0.5).toFixed(2)));
    const epsMax = Number(Math.max(baseEps * 1.8, (val.forwardEpsNext || baseEps) * 1.4, epsMin + 5).toFixed(2));
    const basePe = Math.round((rating.tier.peLow + rating.tier.peHigh) / 2);

    const presets = [
      { label: `保守 (${Math.max(5, rating.tier.peLow - 5)}x)`, eps: baseEps, pe: Math.max(5, rating.tier.peLow - 5) },
      { label: `表定低緣 (${rating.tier.peLow}x)`, eps: baseEps, pe: rating.tier.peLow },
      { label: `表定高緣 (${rating.tier.peHigh}x)`, eps: baseEps, pe: rating.tier.peHigh },
    ];
    if (val.forwardEpsNext && val.forwardEpsNext > 0) {
      presets.push({ label: `次年 EPS (${fmt(val.forwardEpsNext)})`, eps: Number(val.forwardEpsNext), pe: basePe });
    }
    if (rating.stock?.peRatio && rating.stock.peRatio > 0) {
      presets.push({ label: `目前 P/E (${fmt(rating.stock.peRatio)}x)`, eps: baseEps, pe: Number(rating.stock.peRatio) });
    }

    const panel = document.createElement('div');
    panel.className = 'sim-panel';
    panel.style.setProperty('--slider-accent', accentColor);
    panel.innerHTML = `
      <div class="sim-readout">
        <div>
          <span class="sim-price-label">${esc(rating.stock.name)}（${esc(rating.stock.ticker)}）模擬目標價</span>
          <div class="sim-price num" id="${idPrefix}_price">—</div>
        </div>
        <div class="sim-upside num flat" id="${idPrefix}_upside">—</div>
      </div>

      <div class="slider-block">
        <div class="slider-label-row">
          <label for="${idPrefix}_eps">假設 EPS（${val.epsType === 'forward' ? '法人預估' : val.epsType === 'ttm_fallback' ? 'TTM 退回值' : '基準值'}）</label>
          <strong class="num" id="${idPrefix}_epsVal">${fmt(baseEps)} 元</strong>
        </div>
        <input class="range-slider" id="${idPrefix}_eps" type="range" min="${epsMin}" max="${epsMax}" step="0.1" value="${baseEps}" />
      </div>

      <div class="slider-block">
        <div class="slider-label-row">
          <label for="${idPrefix}_pe">假設目標本益比 (P/E)</label>
          <strong class="num" id="${idPrefix}_peVal">${fmt(basePe)}x</strong>
        </div>
        <input class="range-slider" id="${idPrefix}_pe" type="range" min="5" max="50" step="0.5" value="${basePe}" />
      </div>

      <div class="preset-row">
        ${presets.map((p, idx) => `<button type="button" class="preset-btn" data-idx="${idx}">${esc(p.label)}</button>`).join('')}
      </div>

      ${val.consensusTargetPrice ? `<p class="sim-note">參考：法人共識目標價約 <strong class="num">${fmt(val.consensusTargetPrice, ' 元')}</strong></p>` : ''}
      ${val.structuralDiscountNote ? `<div class="divergence-note">⚠ ${esc(val.structuralDiscountNote)}</div>` : ''}
    `;

    container.appendChild(panel);

    const epsInput = panel.querySelector(`#${idPrefix}_eps`);
    const peInput = panel.querySelector(`#${idPrefix}_pe`);
    const epsVal = panel.querySelector(`#${idPrefix}_epsVal`);
    const peVal = panel.querySelector(`#${idPrefix}_peVal`);
    const priceEl = panel.querySelector(`#${idPrefix}_price`);
    const upEl = panel.querySelector(`#${idPrefix}_upside`);

    function update() {
      const eps = Number(epsInput.value);
      const pe = Number(peInput.value);
      const target = eps * pe;
      epsVal.textContent = `${fmt(eps)} 元`;
      peVal.textContent = `${fmt(pe)}x`;
      priceEl.textContent = `${fmt(target)} 元`;
      if (close > 0) {
        const pct = ((target - close) / close) * 100;
        upEl.textContent = `${fmtPct(pct)}（vs ${fmt(close)} 元）`;
        upEl.className = `sim-upside num ${pct >= 0 ? 'pos' : 'neg'}`;
      } else {
        upEl.textContent = '無收盤價基準';
        upEl.className = 'sim-upside num flat';
      }
    }

    epsInput.addEventListener('input', update);
    peInput.addEventListener('input', update);
    panel.querySelectorAll('.preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = presets[Number(btn.dataset.idx)];
        epsInput.value = p.eps;
        peInput.value = Math.min(50, Math.max(5, p.pe));
        update();
      });
    });

    update();
  }

  function renderSingleReport(container, data, options = {}) {
    const showToolbar = options.showToolbar !== false;
    const showDisclaimer = options.showDisclaimer !== false;
    const shareUrl = options.shareUrl || options.reportUrl || window.location.href;
    const initialScores = data.dimensions.map((d) => d.score);
    let currentScores = [...initialScores];
    const labels = data.dimensions.map((d) => d.shortLabel);
    const shareText = `${data.stock.name}（${data.stock.ticker}）台股競爭力評級：${data.totalScore}/100（${data.tier.label}）`;

    container.innerHTML = `
      ${showToolbar ? buildToolbarHtml({ metaText: formatMetaTime(data), showForceRefresh: typeof options.onForceRefresh === 'function' }) : ''}
      ${data.isDemo ? '<div class="demo-banner">目前為尚未設定 <code>GEMINI_API_KEY</code> 時產生的<strong>展示範例資料</strong>，僅供互動介面預覽，非真實投資研究報告。</div>' : ''}
      <div id="heroContainer" style="margin-bottom:16px;"></div>

      <div class="analytics-grid">
        <section class="surface-card">
          <div class="section-head">
            <h2>五大維度雷達圖</h2>
            <span class="meta">各維度 0–20 分</span>
          </div>
          <div class="radar-wrap">
            <div id="radarBox" style="width:100%;display:flex;justify-content:center;"></div>
            <div class="radar-legend">
              <span><i id="radarDot" style="background:${data.tier.color}"></i>${esc(data.stock.name)}（即時隨滑桿更新）</span>
            </div>
          </div>
        </section>

        <section class="surface-card">
          <div class="section-head">
            <h2>EPS × P/E 目標價試算</h2>
            <span class="meta">${esc(data.valuation?.epsLabel || '基準 EPS')}</span>
          </div>
          <div id="simContainer"></div>
        </section>
      </div>

      <section class="surface-card">
        <div class="section-head">
          <h2>五大維度評分明細（What-If 微調）</h2>
          <button type="button" class="btn btn-secondary btn-sm" id="resetScoresBtn">重設回 AI 初評</button>
        </div>
        <div class="whatif-list" id="whatIfContainer"></div>
      </section>

      <section class="surface-card">
        <div class="section-head">
          <h2>關鍵財務 KPI</h2>
          <span class="meta">${esc(data.kpis?.financialPeriod || data.stock?.priceDate || '公開財報與市場資訊')}</span>
        </div>
        <div class="kpi-strip">
          <div class="kpi-cell"><span>月營收 YoY</span><strong class="num">${fmt(data.kpis?.revenueYoYPct, '%')}</strong></div>
          <div class="kpi-cell"><span>毛利率</span><strong class="num">${fmt(data.kpis?.grossMarginPct, '%')}</strong></div>
          <div class="kpi-cell"><span>營業利益率</span><strong class="num">${fmt(data.kpis?.operatingMarginPct, '%')}</strong></div>
          <div class="kpi-cell"><span>ROE</span><strong class="num">${fmt(data.kpis?.roePct, '%')}</strong></div>
          <div class="kpi-cell"><span>負債比</span><strong class="num">${fmt(data.kpis?.debtRatioPct, '%')}</strong></div>
          <div class="kpi-cell"><span>股價淨值比</span><strong class="num">${fmt(data.kpis?.pbRatio, 'x')}</strong></div>
          <div class="kpi-cell"><span>現金殖利率</span><strong class="num">${fmt(data.kpis?.dividendYieldPct, '%')}</strong></div>
          <div class="kpi-cell"><span>基準 EPS</span><strong class="num">${fmt(data.valuation?.eps, ' 元')}</strong></div>
        </div>
      </section>

      <section class="surface-card">
        <div class="section-head">
          <h2>策略短評與主要風險</h2>
        </div>
        <p class="verdict-text">${esc(data.verdict || '—')}</p>
        ${data.investmentFit ? `<p class="fit-line"><strong>投資屬性：</strong>${esc(data.investmentFit)}</p>` : ''}
        ${data.keyRisks?.length ? `<ul class="risk-list">${data.keyRisks.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>` : ''}
        ${data.sources?.length ? `<div class="sources-row"><span>參考來源：</span>${data.sources.map((s) => `<a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.title)}</a>`).join('')}</div>` : ''}
      </section>

      ${showDisclaimer ? `<p class="report-disclaimer">${esc(data.disclaimer || DISCLAIMER)}</p>` : ''}
    `;

    bindToolbar(container, {
      shareUrl,
      shareText,
      onForceRefresh: options.onForceRefresh,
    });

    createSimulator(container.querySelector('#simContainer'), data, data.tier.color, 'single');

    const whatIfContainer = container.querySelector('#whatIfContainer');
    whatIfContainer.innerHTML = data.dimensions.map((d, i) => `
      <div class="whatif-row">
        <div class="whatif-head">
          <span class="whatif-title">
            ${esc(d.label)}
            ${d.inverse ? '<span class="whatif-inv-hint">（分數越高越安全）</span>' : ''}
          </span>
          <span class="whatif-score-group">
            <span class="bracket-pill" id="bracket_${i}">${esc(d.bracketLabel)}</span>
            <span class="whatif-score num" id="scoreLabel_${i}" style="color:${data.tier.color}">${d.score}/20</span>
          </span>
        </div>
        <input class="range-slider" id="dimSlider_${i}" type="range" min="0" max="20" step="1" value="${d.score}" data-dim-idx="${i}" aria-label="${esc(d.label)}分數" />
        <div class="whatif-ev">${esc(d.evidence)}</div>
      </div>
    `).join('');

    function refreshVisuals() {
      const total = currentScores.reduce((sum, sc) => sum + sc, 0);
      const tier = mapTier(total);
      container.querySelector('#heroContainer').innerHTML = renderHeroCard(data, {
        scoreOverride: total,
        accentOverride: tier.color,
      });
      container.querySelector('#radarBox').innerHTML = buildRadarSvg(
        [{ scores: currentScores, stroke: tier.color, fill: `${tier.color}30` }],
        labels,
      );
      const dot = container.querySelector('#radarDot');
      if (dot) dot.style.background = tier.color;

      data.dimensions.forEach((d, i) => {
        const sc = currentScores[i];
        const bracket = getDimensionBracket(d.key, sc);
        const scoreEl = container.querySelector(`#scoreLabel_${i}`);
        const bracketEl = container.querySelector(`#bracket_${i}`);
        const sliderEl = container.querySelector(`#dimSlider_${i}`);
        if (scoreEl) {
          scoreEl.style.color = tier.color;
          scoreEl.textContent = `${sc}/20`;
        }
        if (bracketEl) {
          bracketEl.textContent = bracket.label;
        }
        if (sliderEl) {
          sliderEl.style.setProperty('--slider-accent', tier.color);
        }
      });
    }

    whatIfContainer.querySelectorAll('input[type="range"]').forEach((inp) => {
      inp.addEventListener('input', () => {
        currentScores[Number(inp.dataset.dimIdx)] = Number(inp.value);
        refreshVisuals();
      });
    });

    container.querySelector('#resetScoresBtn').addEventListener('click', () => {
      currentScores = [...initialScores];
      whatIfContainer.querySelectorAll('input[type="range"]').forEach((inp, i) => {
        inp.value = initialScores[i];
      });
      refreshVisuals();
    });

    refreshVisuals();
  }

  function renderPkReport(container, data, options = {}) {
    const showToolbar = options.showToolbar !== false;
    const showDisclaimer = options.showDisclaimer !== false;
    const shareUrl = options.shareUrl || options.reportUrl || window.location.href;
    const a = data.stockA;
    const b = data.stockB;
    const labels = a.dimensions.map((d) => d.shortLabel);
    const shareText = `台股雙雄 PK：${a.stock.name}（${a.totalScore}分）vs ${b.stock.name}（${b.totalScore}分）`;

    container.innerHTML = `
      ${showToolbar ? buildToolbarHtml({ metaText: formatMetaTime(data), showForceRefresh: typeof options.onForceRefresh === 'function' }) : ''}
      ${data.isDemo ? '<div class="demo-banner">目前雙雄 PK 包含尚未設定 <code>GEMINI_API_KEY</code> 時產生的<strong>展示範例資料</strong>，僅供互動介面預覽。</div>' : ''}

      <div class="hero-grid">
        ${renderHeroCard(a, { scoreOverride: a.totalScore, accentOverride: '#0f766e', compact: true })}
        ${renderHeroCard(b, { scoreOverride: b.totalScore, accentOverride: '#1d4ed8', compact: true })}
      </div>

      ${data.summary ? `<div class="pk-summary-bar"><strong>綜合對比結論：</strong>${esc(data.summary)}</div>` : ''}

      <div class="analytics-grid">
        <section class="surface-card">
          <div class="section-head">
            <h2>雙雄疊加雷達圖</h2>
            <span class="meta">各維度 0–20 分</span>
          </div>
          <div class="radar-wrap">
            ${buildRadarSvg([
              { scores: a.dimensions.map((d) => d.score), stroke: '#0f766e', fill: 'rgba(15, 118, 110, 0.22)' },
              { scores: b.dimensions.map((d) => d.score), stroke: '#1d4ed8', fill: 'rgba(29, 78, 216, 0.16)' },
            ], labels)}
            <div class="radar-legend">
              <span><i style="background:#0f766e"></i>${esc(a.stock.name)}（<span class="num">${a.totalScore}</span>）</span>
              <span><i style="background:#1d4ed8"></i>${esc(b.stock.name)}（<span class="num">${b.totalScore}</span>）</span>
            </div>
          </div>
        </section>

        <section class="surface-card">
          <div class="section-head">
            <h2>雙雄目標價試算</h2>
          </div>
          <div class="sim-tabs" role="tablist">
            <button type="button" class="sim-tab-btn active" role="tab" aria-selected="true" data-sim-tab="a">${esc(a.stock.name)}（${esc(a.stock.ticker)}）</button>
            <button type="button" class="sim-tab-btn" role="tab" aria-selected="false" data-sim-tab="b">${esc(b.stock.name)}（${esc(b.stock.ticker)}）</button>
          </div>
          <div class="sim-pane" id="pkSimPaneA"></div>
          <div class="sim-pane hidden" id="pkSimPaneB"></div>
        </section>
      </div>

      <section class="surface-card">
        <div class="section-head">
          <h2>五大維度正面對決</h2>
          <span class="meta">綠/藍粗體標示該項領先</span>
        </div>
        <div class="table-wrap">
          <table class="compare-table">
            <thead>
              <tr>
                <th style="width:18%;">維度</th>
                <th style="width:41%;">${esc(a.stock.name)}（${esc(a.stock.ticker)}）</th>
                <th style="width:41%;">${esc(b.stock.name)}（${esc(b.stock.ticker)}）</th>
              </tr>
            </thead>
            <tbody>
              ${a.dimensions.map((d, i) => {
                const db = b.dimensions[i];
                const aWin = d.score > db.score;
                const bWin = db.score > d.score;
                return `
                  <tr>
                    <td>
                      <strong>${esc(d.label)}</strong>
                      ${d.inverse ? '<div class="compare-ev">高 = 較安全</div>' : ''}
                    </td>
                    <td>
                      <span class="num ${aWin ? 'compare-win-a' : ''}">${d.score}/20</span>
                      <span class="bracket-pill" style="margin-left:6px;">${esc(d.bracketLabel)}</span>
                      <div class="compare-ev">${esc(d.evidence)}</div>
                    </td>
                    <td>
                      <span class="num ${bWin ? 'compare-win-b' : ''}">${db.score}/20</span>
                      <span class="bracket-pill" style="margin-left:6px;">${esc(db.bracketLabel)}</span>
                      <div class="compare-ev">${esc(db.evidence)}</div>
                    </td>
                  </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
      </section>

      <section class="surface-card">
        <div class="section-head">
          <h2>關鍵財務與估值對照</h2>
        </div>
        <div class="table-wrap">
          <table class="compare-table">
            <thead>
              <tr>
                <th>指標</th>
                <th>${esc(a.stock.name)}（${esc(a.stock.ticker)}）</th>
                <th>${esc(b.stock.name)}（${esc(b.stock.ticker)}）</th>
              </tr>
            </thead>
            <tbody>
              <tr><td>總分 / 評級</td><td class="num"><strong>${a.totalScore}</strong> · ${esc(a.tier.label)}</td><td class="num"><strong>${b.totalScore}</strong> · ${esc(b.tier.label)}</td></tr>
              <tr><td>收盤價</td><td class="num">${fmt(a.stock.closePrice, ' 元')}</td><td class="num">${fmt(b.stock.closePrice, ' 元')}</td></tr>
              <tr><td>目前本益比</td><td class="num">${fmt(a.stock.peRatio, 'x')}</td><td class="num">${fmt(b.stock.peRatio, 'x')}</td></tr>
              <tr><td>表定目標本益比</td><td class="num">${a.tier.peLow}x ~ ${a.tier.peHigh}x</td><td class="num">${b.tier.peLow}x ~ ${b.tier.peHigh}x</td></tr>
              <tr><td>基準 EPS</td><td class="num">${fmt(a.valuation?.eps, ' 元')}</td><td class="num">${fmt(b.valuation?.eps, ' 元')}</td></tr>
              <tr><td>月營收 YoY</td><td class="num">${fmt(a.kpis?.revenueYoYPct, '%')}</td><td class="num">${fmt(b.kpis?.revenueYoYPct, '%')}</td></tr>
              <tr><td>毛利率</td><td class="num">${fmt(a.kpis?.grossMarginPct, '%')}</td><td class="num">${fmt(b.kpis?.grossMarginPct, '%')}</td></tr>
              <tr><td>營業利益率</td><td class="num">${fmt(a.kpis?.operatingMarginPct, '%')}</td><td class="num">${fmt(b.kpis?.operatingMarginPct, '%')}</td></tr>
              <tr><td>ROE</td><td class="num">${fmt(a.kpis?.roePct, '%')}</td><td class="num">${fmt(b.kpis?.roePct, '%')}</td></tr>
              <tr><td>負債比</td><td class="num">${fmt(a.kpis?.debtRatioPct, '%')}</td><td class="num">${fmt(b.kpis?.debtRatioPct, '%')}</td></tr>
              <tr><td>現金殖利率</td><td class="num">${fmt(a.kpis?.dividendYieldPct, '%')}</td><td class="num">${fmt(b.kpis?.dividendYieldPct, '%')}</td></tr>
            </tbody>
          </table>
        </div>
      </section>

      ${showDisclaimer ? `<p class="report-disclaimer">${esc(data.disclaimer || DISCLAIMER)}</p>` : ''}
    `;

    bindToolbar(container, {
      shareUrl,
      shareText,
      onForceRefresh: options.onForceRefresh,
    });

    const paneA = container.querySelector('#pkSimPaneA');
    const paneB = container.querySelector('#pkSimPaneB');
    createSimulator(paneA, a, '#0f766e', 'pka');
    createSimulator(paneB, b, '#1d4ed8', 'pkb');

    const tabBtns = container.querySelectorAll('[data-sim-tab]');
    tabBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.simTab;
        tabBtns.forEach((bEl) => {
          const active = bEl === btn;
          bEl.classList.toggle('active', active);
          bEl.setAttribute('aria-selected', String(active));
        });
        paneA.classList.toggle('hidden', target !== 'a');
        paneB.classList.toggle('hidden', target !== 'b');
      });
    });
  }

  function renderRubricReference(container) {
    container.innerHTML = `
      <div class="table-wrap">
        <table class="tier-matrix">
          <thead>
            <tr>
              <th>評級</th>
              <th>總分區間</th>
              <th>目標本益比</th>
              <th>企業定價定位</th>
            </tr>
          </thead>
          <tbody>
            ${TIER_TABLE.map((t) => `
              <tr>
                <td><span class="tier-chip" style="background:${t.bg};color:${t.color}">${esc(t.label)}</span></td>
                <td class="num">${t.min} ~ ${t.max} 分</td>
                <td class="num"><strong>${t.peLow}x ~ ${t.peHigh}x</strong></td>
                <td>${
                  t.code === 'S' ? '結構性龍頭與高護城河溢價'
                    : t.code === 'A' ? '高階成長明確、產業前段班'
                      : t.code === 'B' ? '體質穩健、合理估值佈局'
                        : t.code === 'C' ? '循環波動或成長動能偏平'
                          : '基本面惡化或高風險折價'
                }</td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>
      <div class="rubric-dim-grid">
        ${DIMENSIONS.map((d, idx) => `
          <div class="rubric-dim-item">
            <h4>
              <span>${idx + 1}. ${esc(d.label)}（0–20 分）</span>
              ${d.inverse ? '<span class="bracket-pill">反向計分：越高越安全</span>' : ''}
            </h4>
            <div class="rubric-brackets">
              ${d.brackets.map((b) => `<div><strong class="num">${b.min}–${b.max}</strong> ${esc(b.label)}：${esc(b.desc)}</div>`).join('')}
            </div>
          </div>`).join('')}
      </div>
      <p style="margin:14px 0 0;font-size:12.5px;color:#525d6d;">估值公式：<strong>表定合理價 = 法人預估 Forward EPS × Tier 目標本益比區間</strong>（若查無法人預估則退回 TTM EPS 並標註）。${esc(DISCLAIMER)}</p>
    `;
  }

  global.TwRatingUI = {
    DISCLAIMER,
    TIER_TABLE,
    DIMENSIONS,
    esc,
    fmt,
    fmtPct,
    mapTier,
    getDimensionBracket,
    buildRadarSvg,
    copyToClipboard,
    showToast,
    buildLineShareUrl,
    renderSingleReport,
    renderPkReport,
    renderRubricReference,
  };
}(window));
