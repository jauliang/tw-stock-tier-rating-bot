import { lookupStockSnapshot } from './twStockData.js';
import { rateStockWithGemini, buildDemoAiResult } from './geminiRater.js';
import { buildRatingResult, DISCLAIMER } from './rubricEngine.js';

const RATING_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const ratingCache = new Map();
const inFlightRequests = new Map();

function canUseDemoMode() {
  return String(process.env.ALLOW_DEMO_MODE || 'true').toLowerCase() !== 'false';
}

function getDemoFallbackStock(query) {
  const clean = String(query || '').trim();
  if (clean === '2330' || clean.includes('台積電')) {
    return { ticker: '2330', name: '台積電', market: 'TW', industry: '半導體業', closePrice: 1080, peRatio: 22.5, pbRatio: 6.8, dividendYieldPct: 1.5, impliedTtmEps: 48, priceDate: '展示資料' };
  }
  if (clean === '6274' || clean.includes('台燿')) {
    return { ticker: '6274', name: '台燿', market: 'TWO', industry: '電子零組件業', closePrice: 195, peRatio: 21.0, pbRatio: 3.9, dividendYieldPct: 2.1, impliedTtmEps: 9.29, priceDate: '展示資料' };
  }
  if (clean === '6213' || clean.includes('聯茂')) {
    return { ticker: '6213', name: '聯茂', market: 'TW', industry: '電子零組件業', closePrice: 82, peRatio: 19.5, pbRatio: 1.9, dividendYieldPct: 1.8, impliedTtmEps: 4.21, priceDate: '展示資料' };
  }
  if (clean === '6669' || clean.includes('緯穎')) {
    return { ticker: '6669', name: '緯穎', market: 'TW', industry: '電腦及週邊設備業', closePrice: 2350, peRatio: 18.0, pbRatio: 5.5, dividendYieldPct: 2.4, impliedTtmEps: 130.5, priceDate: '展示資料' };
  }
  return {
    ticker: /^\d{4,6}[A-Z]?$/i.test(clean) ? clean.toUpperCase() : '0000',
    name: clean || '範例公司',
    market: 'TW',
    industry: '電子零組件業',
    closePrice: 150,
    peRatio: 18,
    pbRatio: 2.5,
    dividendYieldPct: 2.5,
    impliedTtmEps: 8.33,
    priceDate: '展示資料',
  };
}

export async function analyzeSingleStock(query, { forceRefresh = false, allowDemo = false } = {}) {
  const hasGeminiKey = Boolean(process.env.GEMINI_API_KEY);
  const useDemo = !hasGeminiKey && allowDemo && canUseDemoMode();

  if (!hasGeminiKey && !useDemo) {
    const err = new Error('尚未設定 GEMINI_API_KEY，無法執行即時 AI 評分。');
    err.code = 'MISSING_GEMINI_API_KEY';
    throw err;
  }

  let stock;
  try {
    stock = await lookupStockSnapshot(query, { forceRefresh });
  } catch (err) {
    if (useDemo) {
      stock = getDemoFallbackStock(query);
    } else {
      throw err;
    }
  }

  if (!stock) {
    const err = new Error(`找不到符合「${query}」的上市櫃股票，請確認代號或公司簡稱。`);
    err.code = 'STOCK_NOT_FOUND';
    throw err;
  }

  const cacheKey = `${stock.ticker}:${useDemo ? 'demo' : 'live'}`;
  const cached = ratingCache.get(cacheKey);
  if (!forceRefresh && cached && Date.now() < cached.expiresAt) {
    return { ...cached.result, cached: true };
  }

  if (!forceRefresh && inFlightRequests.has(cacheKey)) {
    const shared = await inFlightRequests.get(cacheKey);
    return { ...shared, cached: false };
  }

  const computePromise = (async () => {
    const aiResult = useDemo
      ? buildDemoAiResult(stock)
      : await rateStockWithGemini(stock);

    const result = buildRatingResult({ stock, aiResult, isDemo: useDemo });
    ratingCache.set(cacheKey, {
      result,
      expiresAt: Date.now() + RATING_CACHE_TTL_MS,
    });
    return result;
  })();

  if (!forceRefresh) {
    inFlightRequests.set(cacheKey, computePromise);
  }

  try {
    const result = await computePromise;
    return { ...result, cached: false };
  } finally {
    if (!forceRefresh && inFlightRequests.get(cacheKey) === computePromise) {
      inFlightRequests.delete(cacheKey);
    }
  }
}

function buildPkSummary(stockA, stockB) {
  const diff = stockA.totalScore - stockB.totalScore;
  const leadsA = [];
  const leadsB = [];
  for (let i = 0; i < stockA.dimensions.length; i++) {
    const a = stockA.dimensions[i];
    const b = stockB.dimensions[i];
    if (a.score > b.score) leadsA.push(a.shortLabel);
    else if (b.score > a.score) leadsB.push(b.shortLabel);
  }

  if (diff === 0) {
    return `${stockA.stock.name}與${stockB.stock.name}同獲 ${stockA.totalScore} 分（${stockA.tier.label}），建議依估值折溢價與風險偏好取捨。`;
  }
  const winner = diff > 0 ? stockA : stockB;
  const loser = diff > 0 ? stockB : stockA;
  const winDims = diff > 0 ? leadsA : leadsB;
  const leadText = winDims.length > 0 ? `主要領先維度：${winDims.join('、')}` : '整體體質更均衡';
  return `${winner.stock.name}（${winner.totalScore}分，Tier ${winner.tier.code}）領先 ${loser.stock.name}（${loser.totalScore}分，Tier ${loser.tier.code}）共 ${Math.abs(diff)} 分，${leadText}。`;
}

export async function analyzePkComparison(queryA, queryB, { forceRefresh = false, allowDemo = false } = {}) {
  const [stockA, stockB] = await Promise.all([
    analyzeSingleStock(queryA, { forceRefresh, allowDemo }),
    analyzeSingleStock(queryB, { forceRefresh, allowDemo }),
  ]);

  return {
    type: 'pk',
    isDemo: Boolean(stockA.isDemo || stockB.isDemo),
    generatedAt: new Date().toISOString(),
    stockA,
    stockB,
    summary: buildPkSummary(stockA, stockB),
    disclaimer: DISCLAIMER,
  };
}

export function clearRatingCache() {
  ratingCache.clear();
  inFlightRequests.clear();
}
