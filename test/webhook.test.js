import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import { createApp } from '../src/app.js';

function sign(rawBody, secret) {
  return crypto.createHmac('sha256', secret).update(rawBody).digest('base64');
}

async function startTestServer(app) {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

test('health, status, GET /webhook, diagnostics, report page, and webhook HMAC verification', async () => {
  const prevSecret = process.env.LINE_CHANNEL_SECRET;
  const prevGemini = process.env.GEMINI_API_KEY;
  process.env.LINE_CHANNEL_SECRET = 'test_channel_secret_123';
  delete process.env.GEMINI_API_KEY;

  const receivedEvents = [];
  const app = createApp({
    eventHandler: async (ev) => {
      receivedEvents.push(ev);
    },
  });
  const srv = await startTestServer(app);

  try {
    // 1. Health endpoint
    const healthRes = await fetch(`${srv.baseUrl}/health`);
    assert.equal(healthRes.status, 200);
    const healthJson = await healthRes.json();
    assert.equal(healthJson.ok, true);

    // 2. Status endpoint never exposes secrets
    const statusRes = await fetch(`${srv.baseUrl}/api/status`);
    assert.equal(statusRes.status, 200);
    const statusText = await statusRes.text();
    assert.ok(!statusText.includes('test_channel_secret_123'));

    // 3. GET /webhook returns helpful 200 JSON instead of Cannot GET
    const getWebhookRes = await fetch(`${srv.baseUrl}/webhook`);
    assert.equal(getWebhookRes.status, 200);
    const getWebhookJson = await getWebhookRes.json();
    assert.equal(getWebhookJson.ok, true);
    assert.equal(getWebhookJson.dashboardUrl, '/admin');
    assert.equal(getWebhookJson.webAppUrl, '/');
    assert.ok(getWebhookJson.message.includes('LINE'));

    // 4. Public web app, admin, report, and shared static assets served cleanly
    const indexRes = await fetch(`${srv.baseUrl}/`);
    assert.equal(indexRes.status, 200);
    const indexHtml = await indexRes.text();
    assert.ok(indexHtml.includes('台股五大維度競爭力評級'));
    assert.ok(indexHtml.includes('/js/reportRenderer.js'));

    const adminRes = await fetch(`${srv.baseUrl}/admin`);
    assert.equal(adminRes.status, 200);
    const adminHtml = await adminRes.text();
    assert.ok(adminHtml.includes('近期 Webhook 診斷紀錄'));

    const reportRes = await fetch(`${srv.baseUrl}/report`);
    assert.equal(reportRes.status, 200);

    const cssRes = await fetch(`${srv.baseUrl}/styles.css`);
    assert.equal(cssRes.status, 200);

    const jsRes = await fetch(`${srv.baseUrl}/js/reportRenderer.js`);
    assert.equal(jsRes.status, 200);

    // 4b. Autocomplete search endpoint
    const emptySearchRes = await fetch(`${srv.baseUrl}/api/stocks/search?q=`);
    assert.equal(emptySearchRes.status, 200);
    const emptySearchJson = await emptySearchRes.json();
    assert.deepEqual(emptySearchJson.items, []);

    const searchRes = await fetch(`${srv.baseUrl}/api/stocks/search?q=2330`);
    assert.equal(searchRes.status, 200);
    const searchJson = await searchRes.json();
    assert.ok(Array.isArray(searchJson.items));

    // 5. Invalid signature rejected with 401
    const bodyStr = JSON.stringify({ events: [] });
    const badRes = await fetch(`${srv.baseUrl}/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-line-signature': 'invalid-sig',
      },
      body: bodyStr,
    });
    assert.equal(badRes.status, 401);

    // 6. Valid empty Verify webhook returns 200
    const verifyRes = await fetch(`${srv.baseUrl}/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-line-signature': sign(bodyStr, process.env.LINE_CHANNEL_SECRET),
      },
      body: bodyStr,
    });
    assert.equal(verifyRes.status, 200);
    const verifyJson = await verifyRes.json();
    assert.equal(verifyJson.received, 0);

    // 7. Diagnostics records webhook_sig_invalid and webhook_verify without leaking secret
    const diagRes = await fetch(`${srv.baseUrl}/api/diagnostics`);
    assert.equal(diagRes.status, 200);
    const diagText = await diagRes.text();
    assert.ok(!diagText.includes('test_channel_secret_123'));
    const diagJson = JSON.parse(diagText);
    const stages = diagJson.events.map((e) => e.stage);
    assert.ok(stages.includes('webhook_sig_invalid'), 'Expected webhook_sig_invalid in diagnostics');
    assert.ok(stages.includes('webhook_verify'), 'Expected webhook_verify in diagnostics');

    // 8. Valid message webhook with non-canonical whitespace verifies exact raw bytes
    const rawEventBody = '{  "events": [ { "type": "message", "webhookEventId": "ev-1", "message": { "type": "text", "text": "2330" } } ] }';
    const msgRes = await fetch(`${srv.baseUrl}/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-line-signature': sign(rawEventBody, process.env.LINE_CHANNEL_SECRET),
      },
      body: rawEventBody,
    });
    assert.equal(msgRes.status, 200);
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(receivedEvents.length, 1);
    assert.equal(receivedEvents[0].message.text, '2330');

    // 9. /api/analyze demo mode returns single result + decodable report URL
    const analyzeRes = await fetch(`${srv.baseUrl}/api/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: '2330', allowDemo: true }),
    });
    assert.equal(analyzeRes.status, 200);
    const analyzeJson = await analyzeRes.json();
    assert.equal(analyzeJson.type, 'single');
    assert.equal(analyzeJson.isDemo, true);
    assert.equal(analyzeJson.stock.ticker, '2330');
    assert.ok(analyzeJson.reportUrl.includes('/report?'));

    // 10. /api/pk demo mode returns pk result + decodable report URL
    const pkRes = await fetch(`${srv.baseUrl}/api/pk`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ queryA: '6274', queryB: '6213', allowDemo: true }),
    });
    assert.equal(pkRes.status, 200);
    const pkJson = await pkRes.json();
    assert.equal(pkJson.type, 'pk');
    assert.ok(pkJson.reportUrl.includes('/report?'));
  } finally {
    await srv.close();
    if (prevSecret === undefined) delete process.env.LINE_CHANNEL_SECRET;
    else process.env.LINE_CHANNEL_SECRET = prevSecret;
    if (prevGemini === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevGemini;
  }
});
