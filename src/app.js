import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { waitUntil as vercelWaitUntil } from '@vercel/functions';

import {
  verifyLineSignature,
  startLoadingAnimation,
  replyWithPushFallback,
} from './services/lineClient.js';
import { parseUserMessage } from './services/messageParser.js';
import { lookupStockSnapshot } from './services/twStockData.js';
import { analyzeSingleStock, analyzePkComparison } from './services/analyzer.js';
import {
  buildSingleStockFlexMessage,
  buildPkCarouselFlexMessage,
  buildHelpFlexMessage,
  buildRubricFlexMessage,
} from './services/flexBuilder.js';
import {
  decodeReportPayload,
  encodeReportPayload,
  DIMENSIONS,
  TIER_TABLE,
  DISCLAIMER,
} from './services/rubricEngine.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.resolve(__dirname, '../public');

const seenEventIds = new Map();
const MAX_SEEN_EVENTS = 500;
const SEEN_TTL_MS = 10 * 60 * 1000;

function isDuplicateEvent(event) {
  const id = event?.webhookEventId;
  if (!id) return false;
  const now = Date.now();

  if (seenEventIds.size > MAX_SEEN_EVENTS) {
    for (const [key, exp] of seenEventIds.entries()) {
      if (exp < now) seenEventIds.delete(key);
    }
    if (seenEventIds.size > MAX_SEEN_EVENTS) {
      const oldest = seenEventIds.keys().next().value;
      if (oldest) seenEventIds.delete(oldest);
    }
  }

  const prevExp = seenEventIds.get(id);
  if (prevExp && prevExp > now) {
    return true;
  }
  seenEventIds.set(id, now + SEEN_TTL_MS);
  return false;
}

export function resolveBaseUrl(req) {
  if (process.env.PUBLIC_BASE_URL) {
    return process.env.PUBLIC_BASE_URL.replace(/\/+$/, '');
  }
  if (process.env.RENDER_EXTERNAL_URL) {
    return process.env.RENDER_EXTERNAL_URL.replace(/\/+$/, '');
  }
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL.replace(/^https?:\/\//, '').replace(/\/+$/, '')}`;
  }
  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL.replace(/^https?:\/\//, '').replace(/\/+$/, '')}`;
  }
  if (req) {
    const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'http').split(',')[0].trim();
    const host = String(req.headers['x-forwarded-host'] || req.get('host') || '').split(',')[0].trim();
    if (host) return `${proto}://${host}`;
  }
  return '';
}

function scheduleBackground(taskPromise) {
  const safeTask = Promise.resolve(taskPromise).catch((err) => {
    console.error('[webhook] background task error:', err);
  });
  if (process.env.VERCEL && typeof vercelWaitUntil === 'function') {
    try {
      vercelWaitUntil(safeTask);
      return;
    } catch {
      // Fall through if executed outside Vercel runtime context.
    }
  }
}

async function handleLineEvent(event, baseUrl) {
  if (event?.type !== 'message' || event?.message?.type !== 'text') return;
  if (isDuplicateEvent(event)) return;

  const accessToken = process.env.LINE_CHANNEL_ACCESS_TOKEN;
  const replyToken = event.replyToken;
  const sourceType = event.source?.type;
  const userId = event.source?.userId;
  const isGroup = sourceType === 'group' || sourceType === 'room';
  const parsed = parseUserMessage(event.message.text, { isGroup });

  if (parsed.type === 'ignore') return;

  if (parsed.type === 'help') {
    await replyWithPushFallback({
      replyToken,
      userId,
      accessToken,
      messages: [buildHelpFlexMessage()],
    });
    return;
  }

  if (parsed.type === 'rubric') {
    await replyWithPushFallback({
      replyToken,
      userId,
      accessToken,
      messages: [buildRubricFlexMessage()],
    });
    return;
  }

  if (!isGroup && userId && accessToken) {
    await startLoadingAnimation(userId, accessToken, 20);
  }

  try {
    if (parsed.type === 'single') {
      const rating = await analyzeSingleStock(parsed.query, {
        forceRefresh: parsed.forceRefresh,
        allowDemo: false,
      });
      const flex = buildSingleStockFlexMessage(rating, baseUrl);
      await replyWithPushFallback({ replyToken, userId, accessToken, messages: [flex] });
      return;
    }

    if (parsed.type === 'pk') {
      const pk = await analyzePkComparison(parsed.queryA, parsed.queryB, {
        forceRefresh: parsed.forceRefresh,
        allowDemo: false,
      });
      const flex = buildPkCarouselFlexMessage(pk, baseUrl);
      await replyWithPushFallback({ replyToken, userId, accessToken, messages: [flex] });
    }
  } catch (err) {
    console.error('[webhook] analysis error:', err.message);
    let userText = '系統暫時忙碌或查詢失敗，請稍後再試一次。';
    if (err.code === 'STOCK_NOT_FOUND') {
      userText = `${err.message}\n\n範例：2330、台積電、台燿 vs 聯茂`;
    } else if (err.code === 'MISSING_GEMINI_API_KEY') {
      userText = '尚未設定 GEMINI_API_KEY 環境變數，請部署者至 Render / Vercel 後台填入後重試。';
    }
    await replyWithPushFallback({
      replyToken,
      userId,
      accessToken,
      messages: [{ type: 'text', text: userText }],
    });
  }
}

export function createApp({ eventHandler = handleLineEvent } = {}) {
  const app = express();
  app.set('trust proxy', 1);

  // Mount raw body parser strictly on /webhook BEFORE global express.json()
  // so LINE x-line-signature HMAC-SHA256 verification sees exact bytes.
  app.post('/webhook', express.raw({ type: '*/*', limit: '2mb' }), async (req, res) => {
    const channelSecret = process.env.LINE_CHANNEL_SECRET;
    if (!channelSecret) {
      return res.status(503).json({ error: 'LINE_CHANNEL_SECRET is not configured' });
    }

    const rawBody = Buffer.isBuffer(req.body)
      ? req.body
      : Buffer.from(typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {}), 'utf8');

    const signature = req.get('x-line-signature');
    if (!verifyLineSignature(rawBody, signature, channelSecret)) {
      return res.status(401).json({ error: 'Invalid LINE signature' });
    }

    let payload;
    try {
      payload = JSON.parse(rawBody.toString('utf8') || '{}');
    } catch {
      return res.status(400).json({ error: 'Invalid JSON payload' });
    }

    const events = Array.isArray(payload.events) ? payload.events : [];
    const baseUrl = resolveBaseUrl(req);

    // Reply 200 OK immediately (satisfies LINE Verify button and avoids webhook timeouts).
    res.status(200).json({ ok: true, received: events.length });

    if (events.length > 0) {
      scheduleBackground(Promise.allSettled(events.map((ev) => eventHandler(ev, baseUrl))));
    }
  });

  app.use(express.json({ limit: '1mb' }));

  app.get('/health', (_req, res) => {
    res.status(200).json({
      ok: true,
      status: 'healthy',
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/status', (req, res) => {
    const baseUrl = resolveBaseUrl(req);
    const hasGemini = Boolean(process.env.GEMINI_API_KEY);
    const hasLineSecret = Boolean(process.env.LINE_CHANNEL_SECRET);
    const hasLineToken = Boolean(process.env.LINE_CHANNEL_ACCESS_TOKEN);
    const demoModeEnabled = String(process.env.ALLOW_DEMO_MODE || 'true').toLowerCase() !== 'false';

    res.json({
      lineConfigured: hasLineSecret && hasLineToken,
      lineSecretSet: hasLineSecret,
      lineTokenSet: hasLineToken,
      geminiConfigured: hasGemini,
      geminiModel: process.env.GEMINI_MODEL || 'gemini-helium',
      demoModeAvailable: !hasGemini && demoModeEnabled,
      webhookUrl: baseUrl ? `${baseUrl}/webhook` : '/webhook',
      baseUrl,
      rubric: { dimensions: DIMENSIONS, tiers: TIER_TABLE, disclaimer: DISCLAIMER },
    });
  });

  app.get('/api/stock/:query', async (req, res) => {
    try {
      const snapshot = await lookupStockSnapshot(req.params.query, {
        forceRefresh: req.query.refresh === '1',
      });
      if (!snapshot) {
        return res.status(404).json({ error: `找不到股票：${req.params.query}` });
      }
      return res.json(snapshot);
    } catch (err) {
      return res.status(502).json({ error: err.message });
    }
  });

  app.get('/api/report/decode', (req, res) => {
    const decoded = decodeReportPayload(String(req.query.d || ''));
    if (!decoded) {
      return res.status(400).json({ error: '無效或已損毀的報告資料參數' });
    }
    return res.json(decoded);
  });

  app.post('/api/analyze', async (req, res) => {
    try {
      const query = String(req.body?.query || req.body?.text || '').trim();
      const forceRefresh = Boolean(req.body?.forceRefresh);
      const allowDemo = req.body?.allowDemo !== false;
      if (!query) {
        return res.status(400).json({ error: '請輸入股票代號或名稱（例如 2330 或 台燿 vs 聯茂）' });
      }

      const parsed = parseUserMessage(query, { isGroup: false });
      const baseUrl = resolveBaseUrl(req);

      if (parsed.type === 'help') {
        return res.json({ type: 'help', flex: buildHelpFlexMessage() });
      }
      if (parsed.type === 'rubric') {
        return res.json({ type: 'rubric', flex: buildRubricFlexMessage() });
      }
      if (parsed.type === 'pk') {
        const pk = await analyzePkComparison(parsed.queryA, parsed.queryB, {
          forceRefresh: forceRefresh || parsed.forceRefresh,
          allowDemo,
        });
        const encoded = encodeReportPayload({ type: 'pk', ...pk }, baseUrl, 950);
        return res.json({
          ...pk,
          reportUrl: encoded.url,
          flex: buildPkCarouselFlexMessage(pk, baseUrl),
        });
      }

      const rating = await analyzeSingleStock(parsed.query || query, {
        forceRefresh: forceRefresh || parsed.forceRefresh,
        allowDemo,
      });
      const encoded = encodeReportPayload({ type: 'single', ...rating }, baseUrl, 950);
      return res.json({
        type: 'single',
        ...rating,
        reportUrl: encoded.url,
        flex: buildSingleStockFlexMessage(rating, baseUrl),
      });
    } catch (err) {
      const status =
        err.code === 'STOCK_NOT_FOUND' ? 404
          : err.code === 'MISSING_GEMINI_API_KEY' ? 503
            : 500;
      return res.status(status).json({ error: err.message, code: err.code || 'INTERNAL_ERROR' });
    }
  });

  app.post('/api/pk', async (req, res) => {
    try {
      const queryA = String(req.body?.queryA || '').trim();
      const queryB = String(req.body?.queryB || '').trim();
      const forceRefresh = Boolean(req.body?.forceRefresh);
      const allowDemo = req.body?.allowDemo !== false;
      if (!queryA || !queryB) {
        return res.status(400).json({ error: '請提供兩檔股票代號或名稱（queryA 與 queryB）' });
      }
      const pk = await analyzePkComparison(queryA, queryB, { forceRefresh, allowDemo });
      const baseUrl = resolveBaseUrl(req);
      const encoded = encodeReportPayload({ type: 'pk', ...pk }, baseUrl, 950);
      return res.json({
        ...pk,
        reportUrl: encoded.url,
        flex: buildPkCarouselFlexMessage(pk, baseUrl),
      });
    } catch (err) {
      const status =
        err.code === 'STOCK_NOT_FOUND' ? 404
          : err.code === 'MISSING_GEMINI_API_KEY' ? 503
            : 500;
      return res.status(status).json({ error: err.message, code: err.code || 'INTERNAL_ERROR' });
    }
  });

  app.get('/report', (_req, res) => {
    res.sendFile(path.join(PUBLIC_DIR, 'report.html'));
  });

  app.use(express.static(PUBLIC_DIR));

  return app;
}

const app = createApp();
export default app;
