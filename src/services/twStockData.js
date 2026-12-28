const TWSE_BASE = 'https://openapi.twse.com.tw/v1';
const TPEX_BASE = 'https://www.tpex.org.tw/openapi/v1';

const QUOTE_TTL_MS = 15 * 60 * 1000; // 15 minutes
const FINANCIAL_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

const cache = {
  quotes: { data: null, expiresAt: 0 },
  financials: { data: null, expiresAt: 0 },
};

export function normalizeText(text) {
  return String(text || '')
    .trim()
    .replace(/臺/g, '台')
    .replace(/\s+/g, '')
    .toUpperCase();
}

export function parseRocDate(raw) {
  const s = String(raw || '').trim().replace(/\D/g, '');
  if (s.length === 7) {
    const year = Number(s.slice(0, 3)) + 1911;
    return `${year}-${s.slice(3, 5)}-${s.slice(5, 7)}`;
  }
  if (s.length === 5) {
    const year = Number(s.slice(0, 3)) + 1911;
    return `${year}-${s.slice(3, 5)}`;
  }
  return String(raw || '').trim();
}

export function parseNumber(raw) {
  if (raw === null || raw === undefined) return null;
  const cleaned = String(raw).replace(/,/g, '').replace(/%/g, '').trim();
  if (!cleaned || cleaned === '-' || cleaned === 'N/A' || cleaned === '--') return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

async function fetchJson(url, timeoutMs = 8000) {
  const res = await fetch(url, {
    headers: {
      Accept: 'application/json',
      'User-Agent': 'tw-stock-tier-rating-bot/1.0',
    },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} from ${url}`);
  }
  return res.json();
}

function buildQuoteRecord(raw, market) {
  if (market === 'TW') {
    const ticker = String(raw.Code || '').trim();
    const name = String(raw.Name || '').trim();
    if (!ticker || !name) return null;
    return {
      ticker,
      name,
      market: 'TW',
      closePrice: parseNumber(raw.ClosingPrice),
      change: String(raw.Change || '').trim(),
      openPrice: parseNumber(raw.OpeningPrice),
      highPrice: parseNumber(raw.HighestPrice),
      lowPrice: parseNumber(raw.LowestPrice),
      tradeVolume: parseNumber(raw.TradeVolume),
      priceDate: parseRocDate(raw.Date),
      peRatio: null,
      pbRatio: null,
      dividendYieldPct: null,
    };
  }

  const ticker = String(raw.SecuritiesCompanyCode || '').trim();
  const name = String(raw.CompanyName || '').trim();
  if (!ticker || !name) return null;
  return {
    ticker,
    name,
    market: 'TWO',
    closePrice: parseNumber(raw.Close),
    change: String(raw.Change || '').trim(),
    openPrice: parseNumber(raw.Open),
    highPrice: parseNumber(raw.High),
    lowPrice: parseNumber(raw.Low),
    tradeVolume: parseNumber(raw.TradingShares),
    priceDate: parseRocDate(raw.Date),
    peRatio: null,
    pbRatio: null,
    dividendYieldPct: null,
  };
}

export async function loadQuotesMap(forceRefresh = false) {
  if (!forceRefresh && cache.quotes.data && Date.now() < cache.quotes.expiresAt) {
    return cache.quotes.data;
  }

  const [twQuotesRes, twPeRes, tpexQuotesRes, tpexPeRes] = await Promise.allSettled([
    fetchJson(`${TWSE_BASE}/exchangeReport/STOCK_DAY_ALL`, 9000),
    fetchJson(`${TWSE_BASE}/exchangeReport/BWIBBU_ALL`, 9000),
    fetchJson(`${TPEX_BASE}/tpex_mainboard_quotes`, 9000),
    fetchJson(`${TPEX_BASE}/tpex_mainboard_peratio_analysis`, 9000),
  ]);

  const map = new Map();

  if (twQuotesRes.status === 'fulfilled' && Array.isArray(twQuotesRes.value)) {
    for (const row of twQuotesRes.value) {
      const rec = buildQuoteRecord(row, 'TW');
      if (rec) map.set(rec.ticker, rec);
    }
  }

  if (twPeRes.status === 'fulfilled' && Array.isArray(twPeRes.value)) {
    for (const row of twPeRes.value) {
      const ticker = String(row.Code || '').trim();
      if (!ticker) continue;
      const existing = map.get(ticker) || {
        ticker,
        name: String(row.Name || '').trim(),
        market: 'TW',
        closePrice: null,
        change: '',
        priceDate: parseRocDate(row.Date),
      };
      existing.peRatio = parseNumber(row.PEratio);
      existing.pbRatio = parseNumber(row.PBratio);
      existing.dividendYieldPct = parseNumber(row.DividendYield);
      map.set(ticker, existing);
    }
  }

  if (tpexQuotesRes.status === 'fulfilled' && Array.isArray(tpexQuotesRes.value)) {
    for (const row of tpexQuotesRes.value) {
      const rec = buildQuoteRecord(row, 'TWO');
      if (rec) map.set(rec.ticker, rec);
    }
  }

  if (tpexPeRes.status === 'fulfilled' && Array.isArray(tpexPeRes.value)) {
    for (const row of tpexPeRes.value) {
      const ticker = String(row.SecuritiesCompanyCode || '').trim();
      if (!ticker) continue;
      const existing = map.get(ticker) || {
        ticker,
        name: String(row.CompanyName || '').trim(),
        market: 'TWO',
        closePrice: null,
        change: '',
        priceDate: parseRocDate(row.Date),
      };
      existing.peRatio = parseNumber(row.PriceEarningRatio);
      existing.pbRatio = parseNumber(row.PriceBookRatio);
      existing.dividendYieldPct = parseNumber(row.YieldRatio);
      map.set(ticker, existing);
    }
  }

  if (map.size === 0) {
    if (cache.quotes.data) return cache.quotes.data;
    throw new Error('暫時無法連線至 TWSE / TPEx 公開行情 API，請稍後再試。');
  }

  cache.quotes = {
    data: map,
    expiresAt: Date.now() + QUOTE_TTL_MS,
  };
  return map;
}

export async function loadFinancialsMap(forceRefresh = false) {
  if (!forceRefresh && cache.financials.data && Date.now() < cache.financials.expiresAt) {
    return cache.financials.data;
  }

  // TPEx MOPS OpenAPI endpoints can be slow; use shorter 6s timeout with Promise.allSettled.
  const [twRevRes, twIncRes, tpexRevRes, tpexIncRes] = await Promise.allSettled([
    fetchJson(`${TWSE_BASE}/opendata/t187ap05_L`, 8000),
    fetchJson(`${TWSE_BASE}/opendata/t187ap14_L`, 8000),
    fetchJson(`${TPEX_BASE}/mopsfin_t187ap05_O`, 6000),
    fetchJson(`${TPEX_BASE}/mopsfin_t187ap14_O`, 6000),
  ]);

  const map = new Map();
  const upsert = (ticker, patch) => {
    if (!ticker) return;
    map.set(ticker, { ...(map.get(ticker) || {}), ...patch });
  };

  const applyRevenue = (rows) => {
    for (const row of rows) {
      const ticker = String(row['公司代號'] || '').trim();
      if (!ticker) continue;
      upsert(ticker, {
        industry: String(row['產業別'] || '').trim(),
        revenueMonth: parseRocDate(row['資料年月']),
        monthlyRevenueK: parseNumber(row['營業收入-當月營收']),
        monthlyRevenueYoYPct: parseNumber(row['營業收入-去年同月增減(%)']),
        monthlyRevenueMoMPct: parseNumber(row['營業收入-上月比較增減(%)']),
        cumulativeRevenueYoYPct: parseNumber(row['累計營業收入-前期比較增減(%)']),
      });
    }
  };

  const applyIncome = (rows) => {
    for (const row of rows) {
      const ticker = String(row['公司代號'] || '').trim();
      if (!ticker) continue;
      const year = parseNumber(row['年度']);
      const quarter = String(row['季別'] || '').trim();
      const revenue = parseNumber(row['營業收入']);
      const opIncome = parseNumber(row['營業利益']);
      const netIncome = parseNumber(row['稅後淨利']);
      const opMargin = revenue && opIncome !== null && revenue !== 0
        ? Math.round((opIncome / revenue) * 10000) / 100
        : null;
      upsert(ticker, {
        industry: String(row['產業別'] || '').trim() || undefined,
        financialPeriod: year && quarter ? `${year + 1911} Q${quarter}` : '',
        cumulativeEps: parseNumber(row['基本每股盈餘(元)']),
        operatingMarginPct: opMargin,
        cumulativeRevenueK: revenue,
        cumulativeNetIncomeK: netIncome,
      });
    }
  };

  if (twRevRes.status === 'fulfilled' && Array.isArray(twRevRes.value)) applyRevenue(twRevRes.value);
  if (twIncRes.status === 'fulfilled' && Array.isArray(twIncRes.value)) applyIncome(twIncRes.value);
  if (tpexRevRes.status === 'fulfilled' && Array.isArray(tpexRevRes.value)) applyRevenue(tpexRevRes.value);
  if (tpexIncRes.status === 'fulfilled' && Array.isArray(tpexIncRes.value)) applyIncome(tpexIncRes.value);

  if (map.size > 0) {
    cache.financials = {
      data: map,
      expiresAt: Date.now() + FINANCIAL_TTL_MS,
    };
  }

  return map.size > 0 ? map : (cache.financials.data || new Map());
}

export function pickBestMatch(quotesMap, rawQuery) {
  const query = normalizeText(rawQuery);
  if (!query) return null;

  // 1. Exact ticker match
  if (quotesMap.has(query)) {
    return quotesMap.get(query);
  }

  const all = Array.from(quotesMap.values());
  const isFourDigitStock = (rec) => /^\d{4}$/.test(rec.ticker);

  // 2. Exact normalized name match (prefer 4-digit common stock)
  const exactNames = all.filter((rec) => normalizeText(rec.name) === query);
  if (exactNames.length > 0) {
    return exactNames.find(isFourDigitStock) || exactNames[0];
  }

  // 3. Prefix match (prefer 4-digit common stock, shortest name)
  const prefixMatches = all
    .filter((rec) => normalizeText(rec.name).startsWith(query))
    .sort((a, b) => Number(isFourDigitStock(b)) - Number(isFourDigitStock(a)) || a.name.length - b.name.length);
  if (prefixMatches.length > 0) {
    return prefixMatches[0];
  }

  // 4. Substring match (avoid noisy single-character hits)
  if (query.length >= 2) {
    const partialMatches = all
      .filter((rec) => normalizeText(rec.name).includes(query))
      .sort((a, b) => Number(isFourDigitStock(b)) - Number(isFourDigitStock(a)) || a.name.length - b.name.length);
    if (partialMatches.length > 0) {
      return partialMatches[0];
    }
  }

  return null;
}

export function searchStocksInMap(quotesMap, rawQuery, limit = 8) {
  const query = normalizeText(rawQuery);
  if (!query || !quotesMap) return [];

  const maxLimit = Math.max(1, Math.min(15, Math.floor(Number(limit) || 8)));
  const isFourDigitStock = (rec) => /^\d{4}$/.test(rec.ticker);
  const scored = [];

  for (const rec of quotesMap.values()) {
    const ticker = String(rec.ticker || '').toUpperCase();
    const normName = normalizeText(rec.name);
    let rank = -1;

    if (ticker === query) {
      rank = 0;
    } else if (normName === query) {
      rank = 1;
    } else if (ticker.startsWith(query)) {
      rank = 2;
    } else if (normName.startsWith(query)) {
      rank = 3;
    } else if (normName.includes(query)) {
      rank = 4;
    }

    if (rank !== -1) {
      scored.push({ rec, rank, isFour: isFourDigitStock(rec) });
    }
  }

  scored.sort((a, b) => (
    a.rank - b.rank
    || Number(b.isFour) - Number(a.isFour)
    || (a.rank === 2 ? 0 : a.rec.name.length - b.rec.name.length)
    || a.rec.ticker.localeCompare(b.rec.ticker)
  ));

  return scored.slice(0, maxLimit).map(({ rec }) => ({
    ticker: rec.ticker,
    name: rec.name,
    market: rec.market,
    marketLabel: rec.market === 'TWO' ? '上櫃' : '上市',
    closePrice: rec.closePrice,
    peRatio: rec.peRatio,
    priceDate: rec.priceDate,
  }));
}

export async function searchStocks(rawQuery, { limit = 8 } = {}) {
  if (!normalizeText(rawQuery)) return [];
  const quotesMap = await loadQuotesMap(false);
  return searchStocksInMap(quotesMap, rawQuery, limit);
}

export async function lookupStockSnapshot(rawQuery, { forceRefresh = false } = {}) {
  const quotesMap = await loadQuotesMap(forceRefresh);
  const quote = pickBestMatch(quotesMap, rawQuery);
  if (!quote) {
    return null;
  }

  let fin = {};
  try {
    const finMap = await loadFinancialsMap(forceRefresh);
    fin = finMap.get(quote.ticker) || {};
  } catch {
    fin = {};
  }

  const impliedTtmEps =
    quote.closePrice && quote.peRatio && quote.peRatio > 0
      ? Math.round((quote.closePrice / quote.peRatio) * 100) / 100
      : null;

  return {
    ...quote,
    industry: fin.industry || '',
    revenueMonth: fin.revenueMonth || '',
    monthlyRevenueK: fin.monthlyRevenueK ?? null,
    monthlyRevenueYoYPct: fin.monthlyRevenueYoYPct ?? null,
    monthlyRevenueMoMPct: fin.monthlyRevenueMoMPct ?? null,
    cumulativeRevenueYoYPct: fin.cumulativeRevenueYoYPct ?? null,
    financialPeriod: fin.financialPeriod || '',
    cumulativeEps: fin.cumulativeEps ?? null,
    operatingMarginPct: fin.operatingMarginPct ?? null,
    impliedTtmEps,
  };
}

export function clearStockCaches() {
  cache.quotes = { data: null, expiresAt: 0 };
  cache.financials = { data: null, expiresAt: 0 };
}
