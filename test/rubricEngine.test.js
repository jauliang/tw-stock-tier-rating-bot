import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampScore,
  mapTotalToTier,
  buildRatingResult,
  encodeReportPayload,
  decodeReportPayload,
  DISCLAIMER,
} from '../src/services/rubricEngine.js';

test('clampScore bounds integers to [0, 20]', () => {
  assert.equal(clampScore(-5), 0);
  assert.equal(clampScore(25), 20);
  assert.equal(clampScore(14.6), 15);
  assert.equal(clampScore('invalid'), 10);
});

test('mapTotalToTier matches exact rubric boundaries', () => {
  assert.equal(mapTotalToTier(100).tier, 'S');
  assert.equal(mapTotalToTier(85).tier, 'S');
  assert.equal(mapTotalToTier(84).tier, 'A');
  assert.equal(mapTotalToTier(70).tier, 'A');
  assert.equal(mapTotalToTier(69).tier, 'B');
  assert.equal(mapTotalToTier(55).tier, 'B');
  assert.equal(mapTotalToTier(54).tier, 'C');
  assert.equal(mapTotalToTier(40).tier, 'C');
  assert.equal(mapTotalToTier(39).tier, 'D');
  assert.equal(mapTotalToTier(0).tier, 'D');
});

test('buildRatingResult recomputes total score and uses Forward EPS when present', () => {
  const result = buildRatingResult({
    stock: {
      ticker: '2330',
      name: '台積電',
      market: 'TW',
      closePrice: 1000,
      peRatio: 20,
      impliedTtmEps: 50,
    },
    aiResult: {
      dimensions: {
        d1_position: { score: 25, evidence: '全球龍頭' }, // clamped to 20
        d2_growth: { score: 16, evidence: 'AI 成長' },
        d3_moat: { score: 20, evidence: '生態鎖定' },
        d4_financial: { score: 18, evidence: '高毛利' },
        d5_risk: { score: 13, evidence: '地緣風險可控' },
      },
      eps: {
        forwardCurrent: 60,
        forwardNext: 70,
        ttm: 50,
        periodLabel: '2026E',
      },
    },
  });

  assert.equal(result.totalScore, 87);
  assert.equal(result.tier.code, 'S');
  assert.equal(result.tier.peLow, 35);
  assert.equal(result.tier.peHigh, 40);
  assert.equal(result.valuation.epsType, 'forward');
  assert.equal(result.valuation.fairValueLow, 2100);
  assert.equal(result.valuation.fairValueHigh, 2400);
  assert.equal(result.valuation.upsideLowPct, 110);
  assert.equal(result.valuation.upsideHighPct, 140);
  assert.equal(result.valuation.marketDivergence?.type, 'discount');
  assert.equal(result.disclaimer, DISCLAIMER);
});

test('buildRatingResult falls back to implied TTM EPS when Forward EPS unavailable', () => {
  const result = buildRatingResult({
    stock: {
      ticker: '1101',
      name: '台泥',
      market: 'TW',
      closePrice: 30,
      peRatio: 15,
      impliedTtmEps: 2,
    },
    aiResult: {
      dimensions: {
        d1_position: { score: 10, evidence: '要角' },
        d2_growth: { score: 6, evidence: '溫和' },
        d3_moat: { score: 9, evidence: '中等' },
        d4_financial: { score: 8, evidence: '循環' },
        d5_risk: { score: 10, evidence: '可控' },
      },
      eps: { forwardCurrent: null, forwardNext: null, ttm: null },
    },
  });

  assert.equal(result.totalScore, 43);
  assert.equal(result.tier.code, 'C');
  assert.equal(result.valuation.epsType, 'ttm_fallback');
  assert.equal(result.valuation.eps, 2);
  assert.equal(result.valuation.fairValueLow, 20);
  assert.equal(result.valuation.fairValueHigh, 30);
});

test('encodeReportPayload and decodeReportPayload round-trip single and PK within 950 chars', () => {
  const baseUrl = 'https://tw-stock-tier-rating-bot.onrender.com';
  const stockA = buildRatingResult({
    stock: { ticker: '6274', name: '台燿', market: 'TWO', closePrice: 195, peRatio: 21, impliedTtmEps: 9.29 },
    aiResult: {
      dimensions: {
        d1_position: { score: 14, evidence: '高階 CCL 關鍵寡佔供應商，市佔持續提升。' },
        d2_growth: { score: 16, evidence: '800G 交換器與 AI 伺服器帶動營收成長逾 30%。' },
        d3_moat: { score: 14, evidence: 'M8 材料認證週期長，技術門檻顯著高於同業。' },
        d4_financial: { score: 13, evidence: '產品組合優化帶動毛利率與 ROE 穩健向上。' },
        d5_risk: { score: 11, evidence: '須留意單一客戶拉貨波動與銅價成本影響。' },
      },
      eps: { forwardCurrent: 12.5, forwardNext: 15.8, ttm: 9.29 },
      verdict: 'AI 高階銅箔基板核心受惠者，評價取決於 800G 放量進度。',
    },
  });
  const stockB = buildRatingResult({
    stock: { ticker: '6213', name: '聯茂', market: 'TW', closePrice: 82, peRatio: 19.5, impliedTtmEps: 4.21 },
    aiResult: {
      dimensions: {
        d1_position: { score: 12, evidence: '一般與高階 CCL 重要供應商，車用與網通布局廣。' },
        d2_growth: { score: 12, evidence: '隨一般伺服器復甦與 AI 訂單導入穩步回升。' },
        d3_moat: { score: 11, evidence: '具規模與客戶關係，但高階市佔仍追趕領先者。' },
        d4_financial: { score: 10, evidence: '中低階占比影響整體毛利，處於復甦階段。' },
        d5_risk: { score: 11, evidence: '中國產能占比與同業競爭價格壓力需追蹤。' },
      },
      eps: { forwardCurrent: 5.5, forwardNext: 7.2, ttm: 4.21 },
      verdict: '轉機題材具彈性，但獲利率與高階市佔落後領先群。',
    },
  });

  const encSingle = encodeReportPayload({ type: 'single', ...stockA }, baseUrl, 950);
  assert.ok(encSingle.url.length <= 950, `Single URL too long: ${encSingle.url.length}`);
  if (encSingle.token) {
    const decSingle = decodeReportPayload(encSingle.token);
    assert.equal(decSingle.type, 'single');
    assert.equal(decSingle.stock.ticker, '6274');
    assert.equal(decSingle.totalScore, stockA.totalScore);
  }

  const encPk = encodeReportPayload({ type: 'pk', stockA, stockB, summary: '台燿高階優勢領先。' }, baseUrl, 950);
  assert.ok(encPk.url.length <= 950, `PK URL too long: ${encPk.url.length}`);
  if (encPk.token) {
    const decPk = decodeReportPayload(encPk.token);
    assert.equal(decPk.type, 'pk');
    assert.equal(decPk.stockA.stock.ticker, '6274');
    assert.equal(decPk.stockB.stock.ticker, '6213');
    assert.equal(decPk.stockA.totalScore, stockA.totalScore);
    assert.equal(decPk.stockB.totalScore, stockB.totalScore);
  }
});
