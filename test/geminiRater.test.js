import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { rateStockWithGemini, resetSearchCircuitBreaker } from '../src/services/geminiRater.js';

const sampleStock = {
  ticker: '2330',
  name: '台積電',
  market: 'TW',
  closePrice: 1080,
  peRatio: 22.5,
  pbRatio: 6.8,
  dividendYieldPct: 1.5,
  impliedTtmEps: 48,
  priceDate: '2026-12-28',
};

const validAiPayload = {
  industry: '半導體晶圓代工',
  dimensions: {
    d1_position: { score: 20, evidence: '全球先進製程龍頭' },
    d2_growth: { score: 15, evidence: 'AI 需求帶動高速成長' },
    d3_moat: { score: 20, evidence: '生態與製程高度鎖定' },
    d4_financial: { score: 18, evidence: '高毛利與強勁現金流' },
    d5_risk: { score: 13, evidence: '地緣政治與折舊風險可控' },
  },
  eps: {
    forwardCurrent: null,
    forwardNext: null,
    forwardLow: null,
    forwardHigh: null,
    ttm: 48,
    periodLabel: 'TTM',
    source: 'TWSE/TPEx 公開資訊 + AI 基本面評估（未聯網搜尋）',
    consensusTargetPrice: null,
  },
  kpis: {
    financialPeriod: '2026 Q3',
    revenueYoYPct: 25,
    grossMarginPct: 54,
    operatingMarginPct: 43,
    roePct: 28,
    debtRatioPct: 33,
    freeCashFlow: '充沛',
    capexNote: '持續擴充先進製程',
  },
  moatSummary: '先進製程與封裝領先',
  structuralDiscountNote: '',
  keyRisks: ['地緣政治風險'],
  verdict: '具長期核心競爭力',
  investmentFit: '核心長抱',
};

function okInteractionResponse(obj) {
  return {
    id: 'int-mock-1',
    status: 'completed',
    steps: [
      {
        type: 'model_output',
        content: [{ type: 'text', text: JSON.stringify(obj) }],
      },
    ],
  };
}

async function startMockServer(handler) {
  const requests = [];
  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (chunk) => { raw += chunk; });
    req.on('end', () => {
      const body = raw ? JSON.parse(raw) : {};
      requests.push({ method: req.method, url: req.url, headers: req.headers, body });
      handler(req, res, body, requests.length);
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    requests,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

test('Free Tier 429 on google_search trips circuit breaker and falls back to no-search', async () => {
  resetSearchCircuitBreaker();
  const mock = await startMockServer((_req, res, body) => {
    if (Array.isArray(body.tools) && body.tools.length > 0) {
      res.writeHead(429, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        error: { code: 429, message: 'You exceeded your current quota, please check your plan and billing details.' },
      }));
      return;
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(okInteractionResponse(validAiPayload)));
  });

  try {
    const first = await rateStockWithGemini(sampleStock, {
      apiKey: 'AQ.TEST_FREE_TIER',
      model: 'gemini-4-hydrogen',
      searchMode: 'auto',
      baseUrl: mock.baseUrl,
    });
    assert.equal(first.searchGrounded, false);
    assert.equal(first.modelUsed, 'gemini-4-hydrogen');
    assert.equal(mock.requests.length, 2);
    assert.ok(Array.isArray(mock.requests[0].body.tools));
    assert.equal(mock.requests[1].body.tools, undefined);

    // Subsequent call must skip google_search completely (1 request only)
    const countBefore = mock.requests.length;
    const second = await rateStockWithGemini(sampleStock, {
      apiKey: 'AQ.TEST_FREE_TIER',
      model: 'gemini-4-hydrogen',
      searchMode: 'auto',
      baseUrl: mock.baseUrl,
    });
    assert.equal(second.searchGrounded, false);
    assert.equal(mock.requests.length - countBefore, 1);
    assert.equal(mock.requests[countBefore].body.tools, undefined);
  } finally {
    await mock.close();
    resetSearchCircuitBreaker();
  }
});

test('primary model 429 falls back automatically to gemini-4-hydrogen', async () => {
  resetSearchCircuitBreaker();
  const mock = await startMockServer((_req, res, body) => {
    if (body.model === 'gemini-helium') {
      res.writeHead(429, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: { code: 429, message: 'Quota exceeded for gemini-helium' } }));
      return;
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(okInteractionResponse(validAiPayload)));
  });

  try {
    const res = await rateStockWithGemini(sampleStock, {
      apiKey: 'AQ.TEST_KEY',
      model: 'gemini-helium',
      searchMode: 'false',
      baseUrl: mock.baseUrl,
    });
    assert.equal(res.modelUsed, 'gemini-4-hydrogen');
    assert.equal(res.searchGrounded, false);
    assert.equal(mock.requests[0].body.model, 'gemini-helium');
    assert.equal(mock.requests[1].body.model, 'gemini-4-hydrogen');
  } finally {
    await mock.close();
    resetSearchCircuitBreaker();
  }
});

test('searchMode false never sends tools', async () => {
  resetSearchCircuitBreaker();
  const mock = await startMockServer((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(okInteractionResponse(validAiPayload)));
  });

  try {
    const res = await rateStockWithGemini(sampleStock, {
      apiKey: 'AQ.TEST_KEY',
      model: 'gemini-4-hydrogen',
      searchMode: 'false',
      baseUrl: mock.baseUrl,
    });
    assert.equal(res.searchGrounded, false);
    assert.equal(mock.requests.length, 1);
    assert.equal(mock.requests[0].body.tools, undefined);
  } finally {
    await mock.close();
    resetSearchCircuitBreaker();
  }
});

test('401 auth error fails fast with GEMINI_AUTH_ERROR without retrying all models', async () => {
  resetSearchCircuitBreaker();
  const mock = await startMockServer((_req, res) => {
    res.writeHead(401, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: { code: 401, message: 'API key not valid' } }));
  });

  try {
    await assert.rejects(
      () => rateStockWithGemini(sampleStock, {
        apiKey: 'AQ.BAD_KEY',
        model: 'gemini-4-hydrogen',
        searchMode: 'auto',
        baseUrl: mock.baseUrl,
      }),
      (err) => err.code === 'GEMINI_AUTH_ERROR',
    );
    assert.equal(mock.requests.length, 1);
  } finally {
    await mock.close();
    resetSearchCircuitBreaker();
  }
});
