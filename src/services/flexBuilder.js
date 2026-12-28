import { DIMENSIONS, TIER_TABLE, DISCLAIMER, encodeReportPayload } from './rubricEngine.js';

function fmtNum(val, suffix = '') {
  if (val === null || val === undefined || !Number.isFinite(Number(val))) return '—';
  return `${Number(val).toFixed(2).replace(/\.00$/, '')}${suffix}`;
}

function fmtSignedPct(val) {
  if (val === null || val === undefined || !Number.isFinite(Number(val))) return '—';
  const num = Number(val);
  return `${num >= 0 ? '+' : ''}${num.toFixed(1)}%`;
}

function truncate(text, max) {
  const s = String(text || '').trim();
  if (!s) return '—';
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

function ensureSafeUri(url) {
  const s = String(url || '').trim();
  if (!/^https?:\/\//i.test(s)) return null;
  return s.length <= 1000 ? s : s.slice(0, 1000);
}

function buildQuickReply() {
  return {
    items: [
      { type: 'action', action: { type: 'message', label: '2330 台積電', text: '2330' } },
      { type: 'action', action: { type: 'message', label: '6669 緯穎', text: '6669' } },
      { type: 'action', action: { type: 'message', label: '台燿 vs 聯茂', text: '台燿 vs 聯茂' } },
      { type: 'action', action: { type: 'message', label: '評分標準', text: '評分標準' } },
    ],
  };
}

function buildScoreBarRow(dim, barColor) {
  const pct = Math.max(4, Math.round((dim.score / 20) * 100));
  return {
    type: 'box',
    layout: 'vertical',
    margin: 'sm',
    contents: [
      {
        type: 'box',
        layout: 'horizontal',
        contents: [
          {
            type: 'text',
            text: `${dim.label || '指標'}${dim.inverse ? '（高=安全）' : ''}`,
            size: 'xs',
            color: '#334155',
            flex: 5,
            wrap: true,
          },
          {
            type: 'text',
            text: `${dim.score}/20`,
            size: 'xs',
            weight: 'bold',
            color: '#0F172A',
            align: 'end',
            flex: 2,
          },
        ],
      },
      {
        type: 'box',
        layout: 'horizontal',
        backgroundColor: '#E2E8F0',
        height: '6px',
        cornerRadius: '3px',
        margin: 'xs',
        contents: [
          {
            type: 'box',
            layout: 'vertical',
            width: `${pct}%`,
            height: '6px',
            backgroundColor: barColor,
            cornerRadius: '3px',
            contents: [],
          },
        ],
      },
      {
        type: 'text',
        text: `${dim.bracketLabel}｜${truncate(dim.evidence, 42)}`,
        size: 'xxs',
        color: '#64748B',
        wrap: true,
        margin: 'xs',
      },
    ],
  };
}

function buildSingleBubble(rating, baseUrl = '', compactForCarousel = false) {
  const { stock, tier, valuation, dimensions, kpis } = rating;
  const headerBg = tier.color || '#0F172A';
  const safeBase = String(baseUrl || '').replace(/\/+$/, '');
  const reportUrl = safeBase
    ? ensureSafeUri(encodeReportPayload({ type: 'single', ...rating }, safeBase, 950).url)
    : null;

  const fairRange =
    valuation.fairValueLow !== null && valuation.fairValueHigh !== null
      ? `${fmtNum(valuation.fairValueLow)} ~ ${fmtNum(valuation.fairValueHigh)} 元`
      : '資料不足';
  const upsideText =
    valuation.upsideLowPct !== null && valuation.upsideHighPct !== null
      ? `${fmtSignedPct(valuation.upsideLowPct)} ~ ${fmtSignedPct(valuation.upsideHighPct)}`
      : '—';

  const upsideColor =
    valuation.upsideHighPct === null
      ? '#64748B'
      : valuation.upsideLowPct >= 0
        ? '#047857'
        : valuation.upsideHighPct < 0
          ? '#B91C1C'
          : '#B45309';

  const bodyContents = [
    {
      type: 'box',
      layout: 'horizontal',
      backgroundColor: '#F8FAFC',
      cornerRadius: 'md',
      paddingAll: 'md',
      contents: [
        {
          type: 'box',
          layout: 'vertical',
          flex: 1,
          contents: [
            { type: 'text', text: '最新收盤價', size: 'xxs', color: '#64748B' },
            { type: 'text', text: stock.closePrice !== null ? `${fmtNum(stock.closePrice)} 元` : '—', size: 'sm', weight: 'bold', color: '#0F172A' },
            { type: 'text', text: stock.priceDate || 'TWSE/TPEx', size: 'xxs', color: '#94A3B8' },
          ],
        },
        {
          type: 'box',
          layout: 'vertical',
          flex: 1,
          contents: [
            { type: 'text', text: '目前本益比', size: 'xxs', color: '#64748B' },
            { type: 'text', text: stock.peRatio !== null ? `${fmtNum(stock.peRatio)}x` : '—', size: 'sm', weight: 'bold', color: '#0F172A' },
            { type: 'text', text: `目標 ${tier.peLow}x~${tier.peHigh}x`, size: 'xxs', color: headerBg },
          ],
        },
      ],
    },
    {
      type: 'box',
      layout: 'vertical',
      backgroundColor: tier.bg || '#F1F5F9',
      cornerRadius: 'md',
      paddingAll: 'md',
      margin: 'md',
      contents: [
        {
          type: 'box',
          layout: 'horizontal',
          contents: [
            { type: 'text', text: '表定合理價區間', size: 'xxs', color: '#334155', flex: 3 },
            { type: 'text', text: upsideText, size: 'xs', weight: 'bold', color: upsideColor, align: 'end', flex: 2 },
          ],
        },
        {
          type: 'text',
          text: fairRange,
          size: 'md',
          weight: 'bold',
          color: '#0F172A',
          margin: 'xs',
        },
        {
          type: 'text',
          text: `${valuation.eps !== null ? `基準 EPS: ${fmtNum(valuation.eps)} 元` : '查無可用 EPS'}（${valuation.epsType === 'forward' ? '法人預估' : valuation.epsType === 'ttm_fallback' ? 'TTM 退回值' : '無'}）`,
          size: 'xxs',
          color: '#475569',
          wrap: true,
          margin: 'xs',
        },
      ],
    },
    { type: 'separator', margin: 'md', color: '#E2E8F0' },
    {
      type: 'text',
      text: '五大維度評分',
      size: 'xs',
      weight: 'bold',
      color: '#0F172A',
      margin: 'md',
    },
    ...dimensions.map((d) => buildScoreBarRow(d, headerBg)),
  ];

  if (!compactForCarousel) {
    bodyContents.push(
      { type: 'separator', margin: 'md', color: '#E2E8F0' },
      {
        type: 'box',
        layout: 'horizontal',
        margin: 'md',
        contents: [
          { type: 'text', text: `毛利 ${fmtNum(kpis.grossMarginPct, '%')}`, size: 'xxs', color: '#475569', flex: 1 },
          { type: 'text', text: `營益 ${fmtNum(kpis.operatingMarginPct, '%')}`, size: 'xxs', color: '#475569', flex: 1, align: 'center' },
          { type: 'text', text: `ROE ${fmtNum(kpis.roePct, '%')}`, size: 'xxs', color: '#475569', flex: 1, align: 'end' },
        ],
      },
    );
  }

  if (rating.verdict) {
    bodyContents.push({
      type: 'text',
      text: `短評：${truncate(rating.verdict, compactForCarousel ? 80 : 120)}`,
      size: 'xs',
      color: '#1E293B',
      wrap: true,
      margin: 'md',
    });
  }

  if (valuation.structuralDiscountNote) {
    bodyContents.push({
      type: 'text',
      text: `⚠ ${truncate(valuation.structuralDiscountNote, 80)}`,
      size: 'xxs',
      color: '#92400E',
      wrap: true,
      margin: 'sm',
    });
  }

  const footerContents = [];
  if (reportUrl) {
    footerContents.push({
      type: 'button',
      style: 'primary',
      color: headerBg,
      height: 'sm',
      action: {
        type: 'uri',
        label: '開啟雷達圖與 EPS×P/E 試算',
        uri: reportUrl,
      },
    });
  }
  footerContents.push({
    type: 'text',
    text: rating.isDemo ? `【展示模式範例】${DISCLAIMER}` : DISCLAIMER,
    size: 'xxs',
    color: '#94A3B8',
    wrap: true,
    margin: footerContents.length > 0 ? 'sm' : 'none',
  });

  return {
    type: 'bubble',
    size: 'mega',
    header: {
      type: 'box',
      layout: 'vertical',
      backgroundColor: headerBg,
      paddingAll: 'lg',
      contents: [
        {
          type: 'box',
          layout: 'horizontal',
          alignItems: 'center',
          contents: [
            {
              type: 'text',
              text: `${stock.marketLabel || '台股'} ${stock.ticker || '—'}`,
              size: 'xs',
              color: '#E2E8F0',
              flex: 3,
            },
            {
              type: 'text',
              text: `${tier.code || '—'} 級`,
              size: 'xs',
              weight: 'bold',
              color: '#FFFFFF',
              align: 'end',
              flex: 2,
            },
          ],
        },
        {
          type: 'box',
          layout: 'horizontal',
          alignItems: 'flex-end',
          margin: 'sm',
          contents: [
            {
              type: 'text',
              text: stock.name || stock.ticker || '—',
              size: 'xl',
              weight: 'bold',
              color: '#FFFFFF',
              flex: 4,
              wrap: true,
            },
            {
              type: 'text',
              text: `${rating.totalScore ?? 0}`,
              size: '3xl',
              weight: 'bold',
              color: '#FFFFFF',
              align: 'end',
              flex: 2,
            },
            {
              type: 'text',
              text: '/100',
              size: 'xs',
              color: '#CBD5E1',
              flex: 0,
              margin: 'xs',
            },
          ],
        },
        {
          type: 'text',
          text: `${tier.label}｜目標本益比 ${tier.peLow}x ~ ${tier.peHigh}x`,
          size: 'xs',
          color: '#F1F5F9',
          margin: 'xs',
          wrap: true,
        },
      ],
    },
    body: {
      type: 'box',
      layout: 'vertical',
      paddingAll: 'lg',
      contents: bodyContents,
    },
    footer: {
      type: 'box',
      layout: 'vertical',
      paddingAll: 'md',
      backgroundColor: '#F8FAFC',
      contents: footerContents,
    },
  };
}

export function buildSingleStockFlexMessage(rating, baseUrl = '') {
  return {
    type: 'flex',
    altText: `${rating.stock.name}(${rating.stock.ticker}) 競爭力評級：${rating.totalScore}/100（${rating.tier.label}）`,
    contents: buildSingleBubble(rating, baseUrl, false),
    quickReply: buildQuickReply(),
  };
}

export function buildPkCarouselFlexMessage(pkResult, baseUrl = '') {
  const { stockA, stockB, summary } = pkResult;
  const safeBase = String(baseUrl || '').replace(/\/+$/, '');
  const pkUrl = safeBase
    ? ensureSafeUri(encodeReportPayload({ type: 'pk', ...pkResult }, safeBase, 950).url)
    : null;

  const winner =
    stockA.totalScore > stockB.totalScore
      ? stockA
      : stockB.totalScore > stockA.totalScore
        ? stockB
        : null;

  const compareRows = DIMENSIONS.map((dim, idx) => {
    const scoreA = stockA.dimensions[idx]?.score ?? 0;
    const scoreB = stockB.dimensions[idx]?.score ?? 0;
    return {
      type: 'box',
      layout: 'horizontal',
      margin: 'sm',
      contents: [
        {
          type: 'text',
          text: `${scoreA}`,
          size: 'sm',
          weight: scoreA >= scoreB ? 'bold' : 'regular',
          color: scoreA > scoreB ? '#0F766E' : '#334155',
          flex: 2,
          align: 'start',
        },
        {
          type: 'text',
          text: dim.shortLabel || '—',
          size: 'xs',
          color: '#64748B',
          flex: 3,
          align: 'center',
        },
        {
          type: 'text',
          text: `${scoreB}`,
          size: 'sm',
          weight: scoreB >= scoreA ? 'bold' : 'regular',
          color: scoreB > scoreA ? '#1D4ED8' : '#334155',
          flex: 2,
          align: 'end',
        },
      ],
    };
  });

  const overviewFooter = [];
  if (pkUrl) {
    overviewFooter.push({
      type: 'button',
      style: 'primary',
      color: '#0F172A',
      height: 'sm',
      action: {
        type: 'uri',
        label: '開啟雙雄疊加雷達圖與試算',
        uri: pkUrl,
      },
    });
  }
  overviewFooter.push({
    type: 'text',
    text: pkResult.isDemo ? `【展示模式範例】${DISCLAIMER}` : DISCLAIMER,
    size: 'xxs',
    color: '#94A3B8',
    wrap: true,
    margin: overviewFooter.length > 0 ? 'sm' : 'none',
  });

  const nameA = stockA.stock.name || stockA.stock.ticker || '—';
  const nameB = stockB.stock.name || stockB.stock.ticker || '—';

  const overviewBubble = {
    type: 'bubble',
    size: 'mega',
    header: {
      type: 'box',
      layout: 'vertical',
      backgroundColor: '#0F172A',
      paddingAll: 'lg',
      contents: [
        { type: 'text', text: '台股雙雄 PK 評級對決', size: 'xs', color: '#94A3B8' },
        {
          type: 'text',
          text: `${nameA} vs ${nameB}`,
          size: 'lg',
          weight: 'bold',
          color: '#FFFFFF',
          wrap: true,
          margin: 'xs',
        },
        {
          type: 'text',
          text: winner
            ? `總分領先：${winner.stock.name || winner.stock.ticker || '—'}（+${Math.abs(stockA.totalScore - stockB.totalScore)} 分）`
            : '兩檔總分平手',
          size: 'xs',
          color: '#38BDF8',
          margin: 'xs',
        },
      ],
    },
    body: {
      type: 'box',
      layout: 'vertical',
      paddingAll: 'lg',
      contents: [
        {
          type: 'box',
          layout: 'horizontal',
          contents: [
            {
              type: 'box',
              layout: 'vertical',
              flex: 1,
              backgroundColor: '#F0FDFA',
              cornerRadius: 'md',
              paddingAll: 'sm',
              contents: [
                { type: 'text', text: stockA.stock.ticker || '—', size: 'xxs', color: '#0F766E', align: 'center' },
                { type: 'text', text: `${stockA.totalScore ?? 0} 分`, size: 'xl', weight: 'bold', color: '#0F766E', align: 'center' },
                { type: 'text', text: `Tier ${stockA.tier.code || '—'}`, size: 'xxs', color: '#334155', align: 'center' },
              ],
            },
            {
              type: 'box',
              layout: 'vertical',
              flex: 1,
              backgroundColor: '#EFF6FF',
              cornerRadius: 'md',
              paddingAll: 'sm',
              margin: 'sm',
              contents: [
                { type: 'text', text: stockB.stock.ticker || '—', size: 'xxs', color: '#1D4ED8', align: 'center' },
                { type: 'text', text: `${stockB.totalScore ?? 0} 分`, size: 'xl', weight: 'bold', color: '#1D4ED8', align: 'center' },
                { type: 'text', text: `Tier ${stockB.tier.code || '—'}`, size: 'xxs', color: '#334155', align: 'center' },
              ],
            },
          ],
        },
        { type: 'separator', margin: 'md', color: '#E2E8F0' },
        ...compareRows,
        { type: 'separator', margin: 'md', color: '#E2E8F0' },
        {
          type: 'text',
          text: truncate(summary, 110),
          size: 'xs',
          color: '#334155',
          wrap: true,
          margin: 'md',
        },
        {
          type: 'text',
          text: '往左滑動查看兩檔完整評分細節 →',
          size: 'xxs',
          color: '#94A3B8',
          margin: 'sm',
        },
      ],
    },
    footer: {
      type: 'box',
      layout: 'vertical',
      paddingAll: 'md',
      backgroundColor: '#F8FAFC',
      contents: overviewFooter,
    },
  };

  return {
    type: 'flex',
    altText: `雙雄 PK：${nameA}(${stockA.totalScore}分) vs ${nameB}(${stockB.totalScore}分)`,
    contents: {
      type: 'carousel',
      contents: [
        overviewBubble,
        buildSingleBubble(stockA, baseUrl, true),
        buildSingleBubble(stockB, baseUrl, true),
      ],
    },
    quickReply: buildQuickReply(),
  };
}

export function buildHelpFlexMessage() {
  return {
    type: 'flex',
    altText: '台股競爭力評級機器人使用說明',
    contents: {
      type: 'bubble',
      header: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#0F172A',
        paddingAll: 'lg',
        contents: [
          { type: 'text', text: '台股競爭力評級 Bot', size: 'lg', weight: 'bold', color: '#FFFFFF' },
          { type: 'text', text: '五大維度 × 目標本益比定價（免登入）', size: 'xs', color: '#CBD5E1', margin: 'xs' },
        ],
      },
      body: {
        type: 'box',
        layout: 'vertical',
        paddingAll: 'lg',
        spacing: 'sm',
        contents: [
          { type: 'text', text: '直接輸入指令即可查詢：', size: 'sm', weight: 'bold', color: '#0F172A' },
          { type: 'text', text: '• 單股評級：2330 或 台積電', size: 'xs', color: '#334155', wrap: true },
          { type: 'text', text: '• 強制重算：2330 重算', size: 'xs', color: '#334155', wrap: true },
          { type: 'text', text: '• 雙雄 PK：台燿 vs 聯茂（或 2330 vs 2454）', size: 'xs', color: '#334155', wrap: true },
          { type: 'text', text: '• 評分表：評分標準', size: 'xs', color: '#334155', wrap: true },
          { type: 'separator', margin: 'md', color: '#E2E8F0' },
          {
            type: 'text',
            text: '數據結合 TWSE/TPEx 即時行情與 AI 搜尋最新法說會、法人共識 EPS，並可一鍵開啟互動雷達圖與本益比試算滑桿。',
            size: 'xxs',
            color: '#64748B',
            wrap: true,
            margin: 'sm',
          },
        ],
      },
    },
    quickReply: buildQuickReply(),
  };
}

export function buildRubricFlexMessage() {
  return {
    type: 'flex',
    altText: '五大維度與目標本益比 Tier 評分標準',
    contents: {
      type: 'bubble',
      header: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#1E293B',
        paddingAll: 'lg',
        contents: [
          { type: 'text', text: '標準評分表（滿分 100）', size: 'lg', weight: 'bold', color: '#FFFFFF' },
          { type: 'text', text: '每項 0–20 分｜風險因子分數越高越安全', size: 'xs', color: '#CBD5E1', margin: 'xs' },
        ],
      },
      body: {
        type: 'box',
        layout: 'vertical',
        paddingAll: 'lg',
        spacing: 'xs',
        contents: [
          ...DIMENSIONS.map((d) => ({
            type: 'text',
            text: `• ${d.label}${d.inverse ? '（反向計分）' : ''}：${d.brackets.map((b) => `${b.label}`).join(' / ')}`,
            size: 'xxs',
            color: '#334155',
            wrap: true,
          })),
          { type: 'separator', margin: 'md', color: '#E2E8F0' },
          { type: 'text', text: '目標本益比區間', size: 'xs', weight: 'bold', color: '#0F172A', margin: 'sm' },
          ...TIER_TABLE.map((t) => ({
            type: 'box',
            layout: 'horizontal',
            contents: [
              { type: 'text', text: `${t.minScore}–${t.maxScore} 分`, size: 'xxs', color: '#64748B', flex: 2 },
              { type: 'text', text: t.label, size: 'xxs', weight: 'bold', color: t.color, flex: 4 },
              { type: 'text', text: `${t.peLow}x~${t.peHigh}x`, size: 'xxs', color: '#0F172A', align: 'end', flex: 2 },
            ],
          })),
        ],
      },
    },
    quickReply: buildQuickReply(),
  };
}

/**
 * Plain-text fallback summary for LINE if a Flex Message is ever rejected.
 * Supports both single-stock rating objects and PK comparison payloads.
 */
export function buildPlainTextSummary(payload, baseUrl = '') {
  const safeBase = String(baseUrl || '').replace(/\/+$/, '');
  if (payload?.type === 'pk' && payload.stockA && payload.stockB) {
    const a = payload.stockA;
    const b = payload.stockB;
    const pkUrl = safeBase ? ensureSafeUri(encodeReportPayload({ type: 'pk', ...payload }, safeBase, 950).url) : null;
    const lines = [
      `【台股雙雄 PK】${a.stock.name}(${a.stock.ticker}) vs ${b.stock.name}(${b.stock.ticker})`,
      `• ${a.stock.name}：${a.totalScore}/100（${a.tier.label}，目標 ${a.tier.peLow}x~${a.tier.peHigh}x）`,
      `• ${b.stock.name}：${b.totalScore}/100（${b.tier.label}，目標 ${b.tier.peLow}x~${b.tier.peHigh}x）`,
      '',
      ...DIMENSIONS.map((d, idx) => `• ${d.shortLabel}：${a.dimensions[idx]?.score ?? 0} vs ${b.dimensions[idx]?.score ?? 0}`),
    ];
    if (payload.summary) lines.push('', payload.summary);
    if (pkUrl) lines.push('', `互動雷達圖與試算：${pkUrl}`);
    lines.push('', DISCLAIMER);
    return lines.join('\n').slice(0, 4900);
  }

  const r = payload;
  if (!r?.stock) return DISCLAIMER;
  const reportUrl = safeBase ? ensureSafeUri(encodeReportPayload({ type: 'single', ...r }, safeBase, 950).url) : null;
  const fairRange =
    r.valuation?.fairValueLow !== null && r.valuation?.fairValueHigh !== null
      ? `${fmtNum(r.valuation.fairValueLow)} ~ ${fmtNum(r.valuation.fairValueHigh)} 元（${fmtSignedPct(r.valuation.upsideLowPct)} ~ ${fmtSignedPct(r.valuation.upsideHighPct)}）`
      : '資料不足';
  const lines = [
    `【${r.stock.marketLabel || '台股'} ${r.stock.ticker} ${r.stock.name}】${r.totalScore}/100（${r.tier.label}）`,
    `收盤價：${fmtNum(r.stock.closePrice, ' 元')}｜目前 P/E：${fmtNum(r.stock.peRatio, 'x')}｜目標：${r.tier.peLow}x~${r.tier.peHigh}x`,
    `表定合理價：${fairRange}`,
    `基準 EPS：${fmtNum(r.valuation?.eps, ' 元')}（${r.valuation?.epsType === 'forward' ? '法人預估' : r.valuation?.epsType === 'ttm_fallback' ? 'TTM 退回值' : '無'}）`,
    '',
    ...(r.dimensions || []).map((d) => `• ${d.label}：${d.score}/20（${d.bracketLabel}）${truncate(d.evidence, 40)}`),
  ];
  if (r.verdict) lines.push('', `短評：${truncate(r.verdict, 160)}`);
  if (r.valuation?.structuralDiscountNote) lines.push(`⚠ ${truncate(r.valuation.structuralDiscountNote, 120)}`);
  if (reportUrl) lines.push('', `互動雷達圖與試算：${reportUrl}`);
  lines.push('', DISCLAIMER);
  return lines.join('\n').slice(0, 4900);
}

