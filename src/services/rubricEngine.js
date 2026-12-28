import zlib from 'node:zlib';

export const DISCLAIMER = '以上數據彙整自公開財報與法人共識，僅供研究參考，不構成買賣建議。';

export const DIMENSIONS = [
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

export const TIER_TABLE = [
  { tier: 'S', label: 'Tier S 夢幻企業', minScore: 85, maxScore: 100, peLow: 35, peHigh: 40, color: '#0F766E', bg: '#CCFBF1' },
  { tier: 'A', label: 'Tier A 頂級成長', minScore: 70, maxScore: 84, peLow: 25, peHigh: 30, color: '#1D4ED8', bg: '#DBEAFE' },
  { tier: 'B', label: 'Tier B 穩健優質', minScore: 55, maxScore: 69, peLow: 15, peHigh: 20, color: '#4338CA', bg: '#E0E7FF' },
  { tier: 'C', label: 'Tier C 一般企業', minScore: 40, maxScore: 54, peLow: 10, peHigh: 15, color: '#B45309', bg: '#FEF3C7' },
  { tier: 'D', label: 'Tier D 價值陷阱', minScore: 0, maxScore: 39, peLow: 5, peHigh: 10, color: '#B91C1C', bg: '#FEE2E2' },
];

export function clampScore(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 10;
  return Math.max(0, Math.min(20, Math.round(num)));
}

export function getDimensionBracket(dimKey, score) {
  const dim = DIMENSIONS.find((d) => d.key === dimKey);
  if (!dim) return { label: '—', desc: '' };
  const s = clampScore(score);
  const found = dim.brackets.find((b) => s >= b.min && s <= b.max) || dim.brackets[dim.brackets.length - 1];
  return found;
}

export function mapTotalToTier(totalScore) {
  const score = Math.max(0, Math.min(100, Math.round(Number(totalScore) || 0)));
  return TIER_TABLE.find((t) => score >= t.minScore && score <= t.maxScore) || TIER_TABLE[TIER_TABLE.length - 1];
}

function toFiniteNumber(val) {
  if (val === null || val === undefined || val === '') return null;
  const num = Number(val);
  return Number.isFinite(num) ? num : null;
}

function round2(val) {
  return Math.round(val * 100) / 100;
}

/**
 * Deterministic scoring, tier mapping, and valuation computation.
 * Always recomputes totalScore = sum(d1..d5) and clamps every dimension to [0, 20].
 */
export function buildRatingResult({ stock, aiResult, isDemo = false }) {
  const rawDims = aiResult?.dimensions || {};
  const dimensions = DIMENSIONS.map((meta) => {
    const entry = rawDims[meta.key] || {};
    const score = clampScore(entry.score);
    const bracket = getDimensionBracket(meta.key, score);
    return {
      key: meta.key,
      label: meta.label,
      shortLabel: meta.shortLabel,
      inverse: meta.inverse,
      score,
      bracketLabel: bracket.label,
      evidence: String(entry.evidence || '公開資料有限，請參考最新季報與法說會內容。').trim(),
    };
  });

  const totalScore = dimensions.reduce((sum, d) => sum + d.score, 0);
  const tierInfo = mapTotalToTier(totalScore);

  const closePrice = toFiniteNumber(stock?.closePrice);
  const marketPe = toFiniteNumber(stock?.peRatio);

  const forwardEpsCurrent = toFiniteNumber(aiResult?.eps?.forwardCurrent);
  const forwardEpsNext = toFiniteNumber(aiResult?.eps?.forwardNext);
  const forwardEpsLow = toFiniteNumber(aiResult?.eps?.forwardLow);
  const forwardEpsHigh = toFiniteNumber(aiResult?.eps?.forwardHigh);
  const ttmEpsFromAi = toFiniteNumber(aiResult?.eps?.ttm);
  const ttmEpsImplied = toFiniteNumber(stock?.impliedTtmEps);
  const epsSource = String(aiResult?.eps?.source || '').trim();
  const epsPeriodLabel = String(aiResult?.eps?.periodLabel || '').trim();
  const consensusTargetPrice = toFiniteNumber(aiResult?.eps?.consensusTargetPrice);

  let valuationEps = null;
  let valuationEpsType = 'unavailable';
  let valuationEpsLabel = '無可用 EPS';

  if (forwardEpsCurrent !== null && forwardEpsCurrent > 0) {
    valuationEps = round2(forwardEpsCurrent);
    valuationEpsType = 'forward';
    valuationEpsLabel = epsPeriodLabel ? `預估 EPS (${epsPeriodLabel})` : '法人預估 Forward EPS';
  } else if (forwardEpsNext !== null && forwardEpsNext > 0) {
    valuationEps = round2(forwardEpsNext);
    valuationEpsType = 'forward';
    valuationEpsLabel = '次年預估 Forward EPS';
  } else if (ttmEpsFromAi !== null && ttmEpsFromAi > 0) {
    valuationEps = round2(ttmEpsFromAi);
    valuationEpsType = 'ttm_fallback';
    valuationEpsLabel = 'TTM EPS（查無法人預估，採退回值）';
  } else if (ttmEpsImplied !== null && ttmEpsImplied > 0) {
    valuationEps = round2(ttmEpsImplied);
    valuationEpsType = 'ttm_fallback';
    valuationEpsLabel = '隱含 TTM EPS（收盤價 ÷ 本益比，退回值）';
  }

  let fairValueLow = null;
  let fairValueHigh = null;
  let upsideLowPct = null;
  let upsideHighPct = null;

  if (valuationEps !== null && valuationEps > 0) {
    fairValueLow = round2(valuationEps * tierInfo.peLow);
    fairValueHigh = round2(valuationEps * tierInfo.peHigh);
    if (closePrice !== null && closePrice > 0) {
      upsideLowPct = round2(((fairValueLow - closePrice) / closePrice) * 100);
      upsideHighPct = round2(((fairValueHigh - closePrice) / closePrice) * 100);
    }
  }

  let marketDivergence = null;
  if (marketPe !== null && marketPe > 0) {
    if (marketPe < tierInfo.peLow * 0.75) {
      marketDivergence = {
        type: 'discount',
        label: '市場給予顯著折價',
        detail: `目前本益比 ${marketPe.toFixed(1)}x 低於表定 ${tierInfo.peLow}x~${tierInfo.peHigh}x 逾 25%，可能反映地緣折價、景氣循環高點疑慮或籌碼因素。`,
      };
    } else if (marketPe > tierInfo.peHigh * 1.25) {
      marketDivergence = {
        type: 'premium',
        label: '市場給予顯著溢價',
        detail: `目前本益比 ${marketPe.toFixed(1)}x 高於表定 ${tierInfo.peLow}x~${tierInfo.peHigh}x 逾 25%，可能已提前定價未來成長或具題材溢價。`,
      };
    }
  }

  const aiDiscountNote = String(aiResult?.structuralDiscountNote || '').trim();
  const effectiveDiscountNote = aiDiscountNote || (marketDivergence ? marketDivergence.detail : '');

  const kpis = {
    revenueYoYPct: toFiniteNumber(stock?.monthlyRevenueYoYPct ?? aiResult?.kpis?.revenueYoYPct),
    cumulativeRevenueYoYPct: toFiniteNumber(stock?.cumulativeRevenueYoYPct),
    grossMarginPct: toFiniteNumber(aiResult?.kpis?.grossMarginPct),
    operatingMarginPct: toFiniteNumber(stock?.operatingMarginPct ?? aiResult?.kpis?.operatingMarginPct),
    roePct: toFiniteNumber(aiResult?.kpis?.roePct),
    debtRatioPct: toFiniteNumber(aiResult?.kpis?.debtRatioPct),
    freeCashFlow: aiResult?.kpis?.freeCashFlow ? String(aiResult.kpis.freeCashFlow).trim() : null,
    capexNote: aiResult?.kpis?.capexNote ? String(aiResult.kpis.capexNote).trim() : null,
    dividendYieldPct: toFiniteNumber(stock?.dividendYieldPct),
    pbRatio: toFiniteNumber(stock?.pbRatio),
    financialPeriod: String(stock?.financialPeriod || aiResult?.kpis?.financialPeriod || '').trim() || null,
  };

  return {
    isDemo: Boolean(isDemo),
    generatedAt: new Date().toISOString(),
    stock: {
      ticker: stock.ticker,
      name: stock.name,
      market: stock.market,
      marketLabel: stock.market === 'TWO' ? '上櫃' : '上市',
      industry: stock.industry || aiResult?.industry || '',
      closePrice,
      change: stock.change || '',
      priceDate: stock.priceDate || '',
      peRatio: marketPe,
      pbRatio: toFiniteNumber(stock.pbRatio),
      dividendYieldPct: toFiniteNumber(stock.dividendYieldPct),
    },
    dimensions,
    totalScore,
    tier: {
      code: tierInfo.tier,
      label: tierInfo.label,
      peLow: tierInfo.peLow,
      peHigh: tierInfo.peHigh,
      color: tierInfo.color,
      bg: tierInfo.bg,
    },
    valuation: {
      eps: valuationEps,
      epsType: valuationEpsType,
      epsLabel: valuationEpsLabel,
      forwardEpsCurrent,
      forwardEpsNext,
      forwardEpsLow,
      forwardEpsHigh,
      ttmEps: ttmEpsFromAi ?? ttmEpsImplied,
      epsSource: epsSource || (valuationEpsType === 'ttm_fallback' ? 'TWSE/TPEx 公開資訊' : ''),
      consensusTargetPrice,
      fairValueLow,
      fairValueHigh,
      upsideLowPct,
      upsideHighPct,
      marketDivergence,
      structuralDiscountNote: effectiveDiscountNote,
    },
    kpis,
    moatSummary: String(aiResult?.moatSummary || '').trim(),
    keyRisks: Array.isArray(aiResult?.keyRisks)
      ? aiResult.keyRisks.map((r) => String(r).trim()).filter(Boolean).slice(0, 4)
      : [],
    verdict: String(aiResult?.verdict || '').trim(),
    investmentFit: String(aiResult?.investmentFit || '').trim(),
    sources: Array.isArray(aiResult?.sources) ? aiResult.sources.slice(0, 6) : [],
    searchGrounded: aiResult?.searchGrounded !== false,
    modelUsed: aiResult?.modelUsed ? String(aiResult.modelUsed).trim() : null,
    disclaimer: DISCLAIMER,
  };
}

function truncateText(text, maxLen) {
  const s = String(text || '').trim();
  if (s.length <= maxLen) return s;
  return `${s.slice(0, Math.max(0, maxLen - 1))}…`;
}

function toCompactSingle(rating, level = 0) {
  if (level >= 2) {
    return {
      t: 's',
      d: rating.isDemo ? 1 : 0,
      tk: rating.stock.ticker,
      n: rating.stock.name,
      m: rating.stock.market,
      p: rating.stock.closePrice,
      pd: rating.stock.priceDate,
      pe: rating.stock.peRatio,
      sc: rating.dimensions.map((x) => x.score),
      e: rating.valuation.eps,
      et: rating.valuation.epsType === 'forward' ? 'f' : rating.valuation.epsType === 'ttm_fallback' ? 't' : 'u',
      fn: rating.valuation.forwardEpsNext,
      tp: rating.valuation.consensusTargetPrice,
      k: [
        rating.kpis.revenueYoYPct,
        rating.kpis.grossMarginPct,
        rating.kpis.operatingMarginPct,
        rating.kpis.roePct,
        rating.kpis.debtRatioPct,
      ],
    };
  }

  const maxEv = level === 0 ? 48 : 24;
  const maxSummary = level === 0 ? 90 : 40;
  return {
    t: 's',
    d: rating.isDemo ? 1 : 0,
    tk: rating.stock.ticker,
    n: rating.stock.name,
    m: rating.stock.market,
    ind: truncateText(rating.stock.industry, 16),
    p: rating.stock.closePrice,
    pd: rating.stock.priceDate,
    pe: rating.stock.peRatio,
    pb: rating.stock.pbRatio,
    dy: rating.stock.dividendYieldPct,
    sc: rating.dimensions.map((x) => x.score),
    ev: rating.dimensions.map((x) => truncateText(x.evidence, maxEv)),
    e: rating.valuation.eps,
    et: rating.valuation.epsType === 'forward' ? 'f' : rating.valuation.epsType === 'ttm_fallback' ? 't' : 'u',
    el: truncateText(rating.valuation.epsLabel, 24),
    fn: rating.valuation.forwardEpsNext,
    fl: rating.valuation.forwardEpsLow,
    fh: rating.valuation.forwardEpsHigh,
    ttm: rating.valuation.ttmEps,
    tp: rating.valuation.consensusTargetPrice,
    sd: truncateText(rating.valuation.structuralDiscountNote, maxSummary),
    k: [
      rating.kpis.revenueYoYPct,
      rating.kpis.grossMarginPct,
      rating.kpis.operatingMarginPct,
      rating.kpis.roePct,
      rating.kpis.debtRatioPct,
    ],
    fp: rating.kpis.financialPeriod || '',
    v: truncateText(rating.verdict, maxSummary),
    rk: rating.keyRisks.slice(0, level === 0 ? 3 : 2).map((r) => truncateText(r, 36)),
  };
}

function toCompactPk(pkResult, level = 0) {
  if (level >= 2) {
    return {
      t: 'p',
      d: pkResult.isDemo ? 1 : 0,
      a: toCompactSingle(pkResult.stockA, 2),
      b: toCompactSingle(pkResult.stockB, 2),
    };
  }
  return {
    t: 'p',
    d: pkResult.isDemo ? 1 : 0,
    a: toCompactSingle(pkResult.stockA, level === 0 ? 1 : 2),
    b: toCompactSingle(pkResult.stockB, level === 0 ? 1 : 2),
    sum: truncateText(pkResult.summary, level === 0 ? 60 : 30),
  };
}

function deflateToBase64Url(obj) {
  const json = JSON.stringify(obj);
  const compressed = zlib.deflateRawSync(Buffer.from(json, 'utf8'), { level: 9 });
  return compressed.toString('base64url');
}

function expandSingle(c) {
  const scores = Array.isArray(c.sc) ? c.sc : [10, 10, 10, 10, 10];
  const ev = Array.isArray(c.ev) ? c.ev : [];
  const k = Array.isArray(c.k) ? c.k : [];
  const rawDims = {};
  DIMENSIONS.forEach((d, idx) => {
    rawDims[d.key] = { score: scores[idx] ?? 10, evidence: ev[idx] || '' };
  });

  const isForward = c.et === 'f';
  return buildRatingResult({
    isDemo: c.d === 1,
    stock: {
      ticker: c.tk,
      name: c.n,
      market: c.m || 'TW',
      industry: c.ind || '',
      closePrice: c.p,
      priceDate: c.pd || '',
      peRatio: c.pe,
      pbRatio: c.pb ?? null,
      dividendYieldPct: c.dy ?? null,
      monthlyRevenueYoYPct: k[0] ?? null,
      operatingMarginPct: k[2] ?? null,
      financialPeriod: c.fp || null,
    },
    aiResult: {
      dimensions: rawDims,
      eps: {
        forwardCurrent: isForward ? c.e : null,
        forwardNext: c.fn ?? null,
        forwardLow: c.fl ?? null,
        forwardHigh: c.fh ?? null,
        ttm: !isForward ? c.e : c.ttm ?? null,
        periodLabel: c.el || '',
        consensusTargetPrice: c.tp ?? null,
      },
      kpis: {
        revenueYoYPct: k[0] ?? null,
        grossMarginPct: k[1] ?? null,
        operatingMarginPct: k[2] ?? null,
        roePct: k[3] ?? null,
        debtRatioPct: k[4] ?? null,
      },
      structuralDiscountNote: c.sd || '',
      verdict: c.v || '',
      keyRisks: c.rk || [],
    },
  });
}

export function encodeReportPayload(payload, baseUrl = '', maxUrlLength = 950) {
  const cleanBase = String(baseUrl || '').replace(/\/+$/, '');
  const prefix = cleanBase ? `${cleanBase}/report` : '/report';
  const isPk = payload?.type === 'pk';

  for (const level of [0, 1, 2]) {
    const compact = isPk ? toCompactPk(payload, level) : toCompactSingle(payload, level);
    const token = deflateToBase64Url(compact);
    const url = `${prefix}?d=${token}`;
    if (url.length <= maxUrlLength) {
      return { token, url, level };
    }
  }

  // Absolute fallback if baseUrl is unusually long: keep only ticker query so LINE <= 1000 chars.
  if (isPk) {
    const fallbackUrl = `${prefix}?pk=${encodeURIComponent(`${payload.stockA.stock.ticker},${payload.stockB.stock.ticker}`)}${payload.isDemo ? '&demo=1' : ''}`;
    return { token: '', url: fallbackUrl.slice(0, 1000), level: 3 };
  }
  const fallbackUrl = `${prefix}?ticker=${encodeURIComponent(payload.stock.ticker)}${payload.isDemo ? '&demo=1' : ''}`;
  return { token: '', url: fallbackUrl.slice(0, 1000), level: 3 };
}

export function decodeReportPayload(token) {
  if (!token || typeof token !== 'string') return null;
  try {
    const buf = Buffer.from(token, 'base64url');
    const json = zlib.inflateRawSync(buf).toString('utf8');
    const parsed = JSON.parse(json);
    if (parsed.t === 'p' && parsed.a && parsed.b) {
      return {
        type: 'pk',
        isDemo: parsed.d === 1,
        stockA: expandSingle(parsed.a),
        stockB: expandSingle(parsed.b),
        summary: parsed.sum || '',
        disclaimer: DISCLAIMER,
      };
    }
    if (parsed.t === 's' && parsed.tk) {
      return {
        type: 'single',
        ...expandSingle(parsed),
      };
    }
    return null;
  } catch {
    return null;
  }
}
