import test from 'node:test';
import assert from 'node:assert/strict';
import { parseUserMessage } from '../src/services/messageParser.js';

test('parseUserMessage handles single stock queries and force refresh', () => {
  assert.deepEqual(parseUserMessage('2330'), { type: 'single', query: '2330', forceRefresh: false });
  assert.deepEqual(parseUserMessage('台積電'), { type: 'single', query: '台積電', forceRefresh: false });
  assert.deepEqual(parseUserMessage('評級 6669'), { type: 'single', query: '6669', forceRefresh: false });
  assert.deepEqual(parseUserMessage('2330 重算'), { type: 'single', query: '2330', forceRefresh: true });
});

test('parseUserMessage handles 雙雄 PK formats', () => {
  assert.deepEqual(parseUserMessage('台燿 vs 聯茂'), {
    type: 'pk',
    queryA: '台燿',
    queryB: '聯茂',
    forceRefresh: false,
  });
  assert.deepEqual(parseUserMessage('2330 VS. 2454'), {
    type: 'pk',
    queryA: '2330',
    queryB: '2454',
    forceRefresh: false,
  });
  assert.deepEqual(parseUserMessage('台燿, 聯茂 雙雄PK'), {
    type: 'pk',
    queryA: '台燿',
    queryB: '聯茂',
    forceRefresh: false,
  });
  assert.deepEqual(parseUserMessage('PK 6274 6213'), {
    type: 'pk',
    queryA: '6274',
    queryB: '6213',
    forceRefresh: false,
  });
});

test('parseUserMessage handles help, rubric, and group chat filtering', () => {
  assert.deepEqual(parseUserMessage('說明'), { type: 'help' });
  assert.deepEqual(parseUserMessage('評分標準'), { type: 'rubric' });
  assert.deepEqual(parseUserMessage('謝謝', { isGroup: true }), { type: 'ignore' });
  assert.deepEqual(parseUserMessage('今天吃什麼呢', { isGroup: true }), { type: 'ignore' });
  assert.deepEqual(parseUserMessage('2330', { isGroup: true }), { type: 'single', query: '2330', forceRefresh: false });
  assert.deepEqual(parseUserMessage('台燿 vs 聯茂', { isGroup: true }), {
    type: 'pk',
    queryA: '台燿',
    queryB: '聯茂',
    forceRefresh: false,
  });
});
