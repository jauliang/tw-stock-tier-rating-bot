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
import { lookupStockSnapshot, searchStocks } from './services/twStockData.js';
import { analyzeSingleStock, analyzePkComparison } from './services/analyzer.js';
import {
  buildSingleStockFlexMessage,
  buildPkCarouselFlexMessage,
  buildHelpFlexMessage,
  buildRubricFlexMessage,
  buildPlainTextSummary,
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

const MAX_DIAG_EVENTS = 20;
const recentDiagnostics = [];

function recordDiag(stage, ok, detail = '') {
  const safeDetail = String(detail || '').replace(/\s+/g, ' ').trim().slice(0, 180);
  recentDiagnostics.unshift({
    time: new Date().toISOString(),
    stage,
    ok: Boolean(ok),
    detail: safeDetail,
  });
  if (recentDiagnostics.length > MAX_DIAG_EVENTS) {
    recentDiagnostics.length = MAX_DIAG_EVENTS;
  }
}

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
    recordDiag('webhook_bg_error', false, err?.message || 'unknown error');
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

async function sendLineMessages({ replyToken, userId, accessToken, messages, fallbackText, label = 'reply' }) {
  try {
    await replyWithPushFallback({ replyToken, userId, accessToken, messages });
    recordDiag('line_reply_ok', true, label);
  } catch (err) {
    const errMsg = String(err?.message || 'unknown error');
    console.error(`[webhook] LINE send failed (${label}):`, errMsg);
    recordDiag('line_reply_error', false, `${label}: ${errMsg}`);
    if (fallbackText) {
      try {
        await replyWithPushFallback({
          replyToken,
          userId,
          accessToken,
          messages: [{ type: 'text', text: fallbackText }],
        });
        recordDiag('flex_fallback_text', true, label);
      } catch (fallbackErr) {
        const fbMsg = String(fallbackErr?.message || 'unknown error');
        console.error(`[webhook] fallback text reply failed (${label}):`, fbMsg);
        recordDiag('line_reply_error', false, `fallback ${label}: ${fbMsg}`);
      }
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
  const rawText = String(event.message.text || '').trim();
  const parsed = parseUserMessage(rawText, { isGroup });

  recordDiag('webhook_event', true, `type=${parsed.type} group=${isGroup}`);

  if (parsed.type === 'ignore') return;

  if (!accessToken) {
    recordDiag('line_reply_error', false, 'LINE_CHANNEL_ACCESS_TOKEN is not configured');
    return;
  }

  if (parsed.type === 'help') {
    await sendLineMessages({
      replyToken,
      userId,
      accessToken,
      messages: [buildHelpFlexMessage()],
      fallbackText: '台股競爭力評級 Bot 指令：\n• 單股評級：2330 或 台積電\n• 強制重算：2330 重算\n• 雙雄 PK：台燿 vs 聯茂\n• 評分標準：評分標準',
      label: 'help',
    });
    return;
  }

  if (parsed.type === 'rubric') {
    await sendLineMessages({
      replyToken,
      userId,
      accessToken,
      messages: [buildRubricFlexMessage()],
      fallbackText: '五大維度（各 0–20，滿分 100）：產業鏈地位、產業成長性、企業護城河、財務商業模式、風險因子（分數越高越安全）。\n目標本益比：85–100 S(35-40x) / 70–84 A(25-30x) / 55–69 B(15-20x) / 40–54 C(10-15x) / <40 D(5-10x)',
      label: 'rubric',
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
      const fallbackText = buildPlainTextSummary({ type: 'single', ...rating }, baseUrl);
      await sendLineMessages({
        replyToken,
        userId,
        accessToken,
        messages: [flex],
        fallbackText,
        label: `single:${rating.stock.ticker}`,
      });
      return;
    }

    if (parsed.type === 'pk') {
      const pk = await analyzePkComparison(parsed.queryA, parsed.queryB, {
        forceRefresh: parsed.forceRefresh,
        allowDemo: false,
      });
      const flex = buildPkCarouselFlexMessage(pk, baseUrl);
      const fallbackText = buildPlainTextSummary({ type: 'pk', ...pk }, baseUrl);
      await sendLineMessages({
        replyToken,
        userId,
        accessToken,
        messages: [flex],
        fallbackText,
        label: `pk:${pk.stockA.stock.ticker}_${pk.stockB.stock.ticker}`,
      });
    }
  } catch (err) {
    const errMsg = String(err?.message || 'unknown error');
    console.error('[webhook] analysis error:', errMsg);
    recordDiag('gemini_error', false, `${parsed.type}: ${errMsg}`);
    let userText = '系統暫時忙碌或查詢失敗，請稍後再試一次。';
    const lowerErr = errMsg.toLowerCase();
    if (err.code === 'STOCK_NOT_FOUND') {
      userText = `${err.message}\n\n範例：2330、台積電、台燿 vs 聯茂`;
    } else if (err.code === 'MISSING_GEMINI_API_KEY') {
      userText = '尚未設定 GEMINI_API_KEY 環境變數，請部署者至 Render / Vercel 後台填入後重試。';
    } else if (err.code === 'GEMINI_QUOTA_EXCEEDED' || lowerErr.includes('429') || lowerErr.includes('quota')) {
      userText = 'Gemini API 目前達到免費額度上限（429），請稍候 1 分鐘再試，或至 Google AI Studio 檢查額度：https://aistudio.google.com/rate-limit';
    } else if (err.code === 'GEMINI_AUTH_ERROR' || lowerErr.includes('401') || lowerErr.includes('api_key_invalid')) {
      userText = 'Gemini API Key 驗證失敗（可能已停用或填錯），請檢查並更新 GEMINI_API_KEY 環境變數。';
    }
    await sendLineMessages({
      replyToken,
      userId,
      accessToken,
      messages: [{ type: 'text', text: userText }],
      label: 'error_notice',
    });
  }
}

export function createApp({ eventHandler = handleLineEvent } = {}) {
  const app = express();
  app.set('trust proxy', 1);

  app.get('/webhook', (_req, res) => {
    res.status(200).json({
      ok: true,
      message: 'LINE Webhook 端點運作正常，請將此網址貼至 LINE Developers Console（LINE 會以 POST 呼叫）。',
      dashboardUrl: '/admin',
      webAppUrl: '/',
    });
  });

  // Mount raw body parser strictly on /webhook BEFORE global express.json()
  // so LINE x-line-signature HMAC-SHA256 verification sees exact bytes.
  app.post('/webhook', express.raw({ type: '*/*', limit: '2mb' }), async (req, res) => {
    const channelSecret = process.env.LINE_CHANNEL_SECRET;
    if (!channelSecret) {
      recordDiag('webhook_config_missing', false, 'LINE_CHANNEL_SECRET is not configured');
      return res.status(503).json({ error: 'LINE_CHANNEL_SECRET is not configured' });
    }

    const rawBody = Buffer.isBuffer(req.body)
      ? req.body
      : Buffer.from(typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {}), 'utf8');

    const signature = req.get('x-line-signature');
    if (!verifyLineSignature(rawBody, signature, channelSecret)) {
      recordDiag('webhook_sig_invalid', false, signature ? 'signature mismatch' : 'missing x-line-signature header');
      return res.status(401).json({ error: 'Invalid LINE signature' });
    }

    let payload;
    try {
      payload = JSON.parse(rawBody.toString('utf8') || '{}');
    } catch {
      recordDiag('webhook_bad_json', false, 'invalid JSON payload');
      return res.status(400).json({ error: 'Invalid JSON payload' });
    }

    const events = Array.isArray(payload.events) ? payload.events : [];
    const baseUrl = resolveBaseUrl(req);

    if (events.length === 0) {
      recordDiag('webhook_verify', true, 'empty events verified (200 OK)');
    }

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

  app.get('/api/diagnostics', (_req, res) => {
    res.status(200).json({ events: recentDiagnostics });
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
      geminiModel: process.env.GEMINI_MODEL || 'gemini-4-hydrogen',
      searchMode: process.env.GEMINI_ENABLE_SEARCH || 'auto',
      demoModeAvailable: !hasGemini && demoModeEnabled,
      webhookUrl: baseUrl ? `${baseUrl}/webhook` : '/webhook',
      baseUrl,
      rubric: { dimensions: DIMENSIONS, tiers: TIER_TABLE, disclaimer: DISCLAIMER },
    });
  });

  app.get('/api/stocks/search', async (req, res) => {
    const q = String(req.query.q || '').trim();
    if (!q) {
      return res.json({ items: [] });
    }
    const limit = Math.max(1, Math.min(15, Number(req.query.limit) || 8));
    try {
      const items = await searchStocks(q, { limit });
      return res.json({ items });
    } catch {
      return res.status(200).json({ items: [], degraded: true });
    }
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
            : err.code === 'GEMINI_QUOTA_EXCEEDED' ? 429
              : err.code === 'GEMINI_AUTH_ERROR' ? 401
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
            : err.code === 'GEMINI_QUOTA_EXCEEDED' ? 429
              : err.code === 'GEMINI_AUTH_ERROR' ? 401
                : 500;
      return res.status(status).json({ error: err.message, code: err.code || 'INTERNAL_ERROR' });
    }
  });

  app.get('/admin', (_req, res) => {
    res.sendFile(path.join(PUBLIC_DIR, 'admin.html'));
  });

  app.get('/report', (_req, res) => {
    res.sendFile(path.join(PUBLIC_DIR, 'report.html'));
  });

  app.use(express.static(PUBLIC_DIR));

  return app;
}

const app = createApp();
export default app;
