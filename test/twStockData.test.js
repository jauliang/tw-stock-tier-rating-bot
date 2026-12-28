import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeText,
  parseRocDate,
  parseNumber,
  pickBestMatch,
  searchStocksInMap,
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

test('searchStocksInMap ranks exact, prefix, and normalized matches with limit', () => {
  const map = new Map([
    ['006208', { ticker: '006208', name: '富邦台50', market: 'TW', closePrice: 120, peRatio: null, priceDate: '2026-12-28' }],
    ['2330', { ticker: '2330', name: '台積電', market: 'TW', closePrice: 2120, peRatio: 21.5, priceDate: '2026-12-28' }],
    ['2330P', { ticker: '2330P', name: '台積電特', market: 'TW', closePrice: 200, peRatio: null, priceDate: '2026-12-28' }],
    ['2331', { ticker: '2331', name: '精英', market: 'TW', closePrice: 30, peRatio: 12, priceDate: '2026-12-28' }],
    ['2337', { ticker: '2337', name: '旺宏', market: 'TW', closePrice: 25, peRatio: null, priceDate: '2026-12-28' }],
    ['6274', { ticker: '6274', name: '臺燿', market: 'TWO', closePrice: 195, peRatio: 21, priceDate: '2026-12-28' }],
  ]);

  assert.deepEqual(searchStocksInMap(map, '   '), []);

  const exactTicker = searchStocksInMap(map, '2330');
  assert.equal(exactTicker[0].ticker, '2330');
  assert.equal(exactTicker[0].marketLabel, '上市');
  assert.equal(exactTicker[1].ticker, '2330P');

  const prefixTicker = searchStocksInMap(map, '233', 2);
  assert.equal(prefixTicker.length, 2);
  assert.equal(prefixTicker[0].ticker, '2330');

  const taiName = searchStocksInMap(map, '台燿');
  assert.equal(taiName[0].ticker, '6274');
  assert.equal(taiName[0].marketLabel, '上櫃');

  const substr = searchStocksInMap(map, '台積');
  assert.equal(substr[0].ticker, '2330');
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
