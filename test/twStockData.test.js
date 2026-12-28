import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeText,
  parseRocDate,
  parseNumber,
  pickBestMatch,
  lookupStockSnapshot,
} from '../src/services/twStockData.js';

test('helpers normalize ROC dates, numbers, and 台/臺', () => {
  assert.equal(normalizeText('臺積電'), '台積電');
  assert.equal(parseRocDate('1151228'), '2026-12-28');
  assert.equal(parseRocDate('11511'), '2026-11');
  assert.equal(parseNumber('1,234.50'), 1234.5);
  assert.equal(parseNumber('-'), null);
});

test('pickBestMatch prefers exact 4-digit stock over warrants/ETFs', () => {
  const map = new Map([
    ['006208', { ticker: '006208', name: '富邦台50', market: 'TW' }],
    ['2330', { ticker: '2330', name: '台積電', market: 'TW' }],
    ['2330P', { ticker: '2330P', name: '台積電特', market: 'TW' }],
  ]);
  assert.equal(pickBestMatch(map, '2330').ticker, '2330');
  assert.equal(pickBestMatch(map, '臺積電').ticker, '2330');
  assert.equal(pickBestMatch(map, '台積').ticker, '2330');
});

test('live smoke test: TWSE (2330) and TPEx (6274) lookup', async () => {
  const tsmc = await lookupStockSnapshot('2330');
  assert.ok(tsmc, '2330 should be found in TWSE OpenAPI');
  assert.equal(tsmc.market, 'TW');
  assert.equal(tsmc.ticker, '2330');
  assert.ok(tsmc.closePrice > 0, `2330 closePrice should be > 0, got ${tsmc.closePrice}`);

  const tuc = await lookupStockSnapshot('6274');
  assert.ok(tuc, '6274 should be found in TPEx OpenAPI');
  assert.equal(tuc.market, 'TWO');
  assert.equal(tuc.ticker, '6274');
  assert.ok(tuc.closePrice > 0, `6274 closePrice should be > 0, got ${tuc.closePrice}`);
});
