import crypto from 'node:crypto';

const LINE_API_BASE = 'https://api.line.me/v2/bot';

export function verifyLineSignature(rawBody, signature, channelSecret) {
  if (!channelSecret || !signature) return false;
  const bodyBuf = Buffer.isBuffer(rawBody)
    ? rawBody
    : Buffer.from(typeof rawBody === 'string' ? rawBody : JSON.stringify(rawBody), 'utf8');
  const expected = crypto
    .createHmac('sha256', channelSecret)
    .update(bodyBuf)
    .digest('base64');
  const sigBuf = Buffer.from(String(signature), 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

async function callLineApi(path, body, accessToken) {
  if (!accessToken) {
    throw new Error('LINE_CHANNEL_ACCESS_TOKEN is not configured');
  }
  const res = await fetch(`${LINE_API_BASE}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    const err = new Error(`LINE API ${path} failed (${res.status}): ${errText}`);
    err.status = res.status;
    throw err;
  }
  return res.json().catch(() => ({}));
}

export async function startLoadingAnimation(chatId, accessToken, loadingSeconds = 20) {
  if (!chatId || !accessToken) return;
  try {
    await callLineApi(
      '/chat/loading/start',
      { chatId, loadingSeconds: Math.min(60, Math.max(5, loadingSeconds)) },
      accessToken,
    );
  } catch (err) {
    // Loading animation is optional UX enhancement (unsupported in groups/rooms).
    console.warn('[lineClient] loading animation skipped:', err.message);
  }
}

export async function replyMessage(replyToken, messages, accessToken) {
  return callLineApi('/message/reply', { replyToken, messages }, accessToken);
}

export async function pushMessage(to, messages, accessToken) {
  return callLineApi('/message/push', { to, messages }, accessToken);
}

export async function replyWithPushFallback({ replyToken, userId, messages, accessToken }) {
  try {
    return await replyMessage(replyToken, messages, accessToken);
  } catch (err) {
    if (userId) {
      console.warn('[lineClient] replyMessage failed, falling back to pushMessage:', err.message);
      return pushMessage(userId, messages, accessToken);
    }
    throw err;
  }
}
