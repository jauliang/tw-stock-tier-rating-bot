import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRatingResult } from '../src/services/rubricEngine.js';
import {
  buildSingleStockFlexMessage,
  buildPkCarouselFlexMessage,
  buildHelpFlexMessage,
  buildRubricFlexMessage,
} from '../src/services/flexBuilder.js';

function collectUris(node, out = []) {
  if (!node || typeof node !== 'object') return out;
  if (node.type === 'uri' && typeof node.uri === 'string') {
    out.push(node.uri);
  }
  for (const val of Object.values(node)) {
    if (Array.isArray(val)) val.forEach((item) => collectUris(item, out));
    else if (val && typeof val === 'object') collectUris(val, out);
  }
  return out;
}

const sampleA = buildRatingResult({
  stock: { ticker: '2330', name: '台積電', market: 'TW', closePrice: 1080, peRatio: 22.5, impliedTtmEps: 48, priceDate: '2026-12-28' },
  aiResult: {
    dimensions: {
      d1_position: { score: 20, evidence: '全球先進製程晶圓代工龍頭，具極強定價能力與高市佔率。' },
      d2_growth: { score: 15, evidence: 'AI 與 HPC 需求強勁，支撐營收維持 20%~30% 高速成長。' },
      d3_moat: { score: 20, evidence: '先進製程與 CoWoS 生態系高度鎖定，對手短期難以替代。' },
      d4_financial: { score: 18, evidence: '毛利率逾 50%、ROE 高且現金流充沛（高 Capex 酌扣）。' },
      d5_risk: { score: 13, evidence: '資產負債表穩健，惟需留意地緣風險與海外建廠折舊壓力。' },
    },
    eps: { forwardCurrent: 56, forwardNext: 65, ttm: 48, periodLabel: '2026E' },
    verdict: 'AI 時代核心基礎設施霸主，長線競爭力與獲利能見度俱佳。',
  },
});

const sampleB = buildRatingResult({
  stock: { ticker: '2454', name: '聯發科', market: 'TW', closePrice: 1380, peRatio: 20.1, impliedTtmEps: 68.6, priceDate: '2026-12-28' },
  aiResult: {
    dimensions: {
      d1_position: { score: 15, evidence: '行動晶片市佔全球領先，旗艦與邊緣 AI 晶片穩步推進。' },
      d2_growth: { score: 13, evidence: '受惠換機週期與 ASIC 切入雲端 AI，成長具延續性。' },
      d3_moat: { score: 15, evidence: '通訊協定 IP 累積深厚，晶片設計整合門檻高。' },
      d4_financial: { score: 15, evidence: '輕資產 IC 設計模式毛利率穩健、ROE 維持健康水準。' },
      d5_risk: { score: 12, evidence: '需關注高通競爭與消費性電子需求景氣變化。' },
    },
    eps: { forwardCurrent: 72, forwardNext: 84, ttm: 68.6, periodLabel: '2026E' },
    verdict: '台灣 IC 設計指標龍頭，兼具現金流與邊緣 AI 成長題材。',
  },
});

test('Flex messages keep every URI action strictly <= 1000 chars', () => {
  const baseUrl = 'https://my-tw-stock-rating-bot-demo.vercel.app';
  const single = buildSingleStockFlexMessage(sampleA, baseUrl);
  assert.equal(single.type, 'flex');
  const singleUris = collectUris(single);
  assert.ok(singleUris.length >= 1, 'Single flex should contain report URI');
  for (const uri of singleUris) {
    assert.ok(uri.length <= 1000, `URI exceeds LINE 1000-char limit: ${uri.length}`);
  }

  const pk = buildPkCarouselFlexMessage({ type: 'pk', stockA: sampleA, stockB: sampleB, summary: '台積電領先 16 分。' }, baseUrl);
  assert.equal(pk.contents.type, 'carousel');
  assert.equal(pk.contents.contents.length, 3);
  const pkUris = collectUris(pk);
  assert.ok(pkUris.length >= 1, 'PK flex should contain report URI');
  for (const uri of pkUris) {
    assert.ok(uri.length <= 1000, `PK URI exceeds LINE 1000-char limit: ${uri.length}`);
  }

  assert.equal(buildHelpFlexMessage().type, 'flex');
  assert.equal(buildRubricFlexMessage().type, 'flex');
});
