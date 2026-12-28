const HELP_KEYWORDS = new Set(['HELP', '說明', '使用說明', '指令', 'MENU', '選單', 'HI', 'HELLO', '你好', '哈囉']);
const RUBRIC_KEYWORDS = new Set(['評分標準', 'RUBRIC', '標準', '評級表', 'TIER', '本益比表', '規則']);

const STOCK_TOKEN_RE = /^(?:\d{4,6}[A-Za-z]?|[\u4e00-\u9fffA-Za-z0-9\-&*]{2,12})$/;
const STOP_CHAT_WORDS = new Set([
  '謝謝', '感謝', '好的', '收到', '了解', 'OK', 'YES', 'NO', '哈哈', '晚安', '早安', '午安', '掰掰',
  '請問', '怎麼', '為什麼', '可以嗎', '測試', 'TEST', 'DEMO',
]);

function cleanQuery(text) {
  return String(text || '')
    .trim()
    .replace(/^[／/]/, '')
    .replace(/\s+/g, ' ');
}

function stripForceFlag(text) {
  const re = /(?:^|\s)(重算|強制重算|更新|refresh)$/i;
  const forceRefresh = re.test(text);
  const cleaned = text.replace(re, '').trim();
  return { cleaned, forceRefresh };
}

function normalizePairToken(token) {
  return String(token || '')
    .trim()
    .replace(/^(評級|分析|評價|評分|查詢|查)\s*/i, '')
    .trim();
}

export function isPlausibleStockToken(token) {
  const t = normalizePairToken(token);
  if (!t) return false;
  if (/^\d{4,6}[A-Za-z]?$/.test(t)) return true;
  if (STOP_CHAT_WORDS.has(t.toUpperCase())) return false;
  if (/[？?！!。；;：:（）()]/.test(t)) return false;
  return STOCK_TOKEN_RE.test(t) && t.length <= 10;
}

/**
 * Parse incoming LINE text into structured commands:
 * - { type: 'help' }
 * - { type: 'rubric' }
 * - { type: 'pk', queryA, queryB, forceRefresh }
 * - { type: 'single', query, forceRefresh }
 * - { type: 'ignore' }
 */
export function parseUserMessage(rawText, { isGroup = false } = {}) {
  const original = cleanQuery(rawText);
  if (!original) return { type: 'ignore' };

  const upper = original.toUpperCase();
  if (HELP_KEYWORDS.has(upper)) {
    return isGroup ? { type: 'ignore' } : { type: 'help' };
  }
  if (RUBRIC_KEYWORDS.has(upper)) {
    return { type: 'rubric' };
  }

  const { cleaned, forceRefresh } = stripForceFlag(original);
  if (!cleaned) return { type: 'ignore' };

  // Strip explicit command prefixes for single or PK queries
  const explicitPrefixMatch = cleaned.match(/^(?:雙雄\s*)?(?:PK|評級|評價|評分|分析|查)\s+(.+)$/i);
  const isExplicitCommand = Boolean(explicitPrefixMatch) || /^\/?(?:pk|rate)\s+/i.test(cleaned);
  const body = explicitPrefixMatch ? explicitPrefixMatch[1].trim() : cleaned;

  // PK comparison patterns:
  // 1) "台燿 vs 聯茂", "2330 VS. 2454", "台燿 對決 聯茂", "台燿 對比 聯茂", "台燿/聯茂"
  const pkSeparatorMatch = body.match(/^(.+?)\s*(?:vs\.?|VS\.?|對決|對比|比較|雙雄\s*pk|,|，|、)\s*(.+?)(?:\s*雙雄\s*pk|\s*pk)?$/i);
  if (pkSeparatorMatch) {
    const queryA = normalizePairToken(pkSeparatorMatch[1]);
    const queryB = normalizePairToken(pkSeparatorMatch[2]);
    if (isPlausibleStockToken(queryA) && isPlausibleStockToken(queryB) && queryA !== queryB) {
      return { type: 'pk', queryA, queryB, forceRefresh };
    }
  }

  // 2) "PK 6274 6213" or "台燿 聯茂 雙雄PK"
  const trailingPkMatch = body.match(/^(.+?)\s+(.+?)\s*雙雄\s*pk$/i);
  if (trailingPkMatch) {
    const queryA = normalizePairToken(trailingPkMatch[1]);
    const queryB = normalizePairToken(trailingPkMatch[2]);
    if (isPlausibleStockToken(queryA) && isPlausibleStockToken(queryB) && queryA !== queryB) {
      return { type: 'pk', queryA, queryB, forceRefresh };
    }
  }

  if (/^(?:雙雄\s*)?PK\s+/i.test(cleaned)) {
    const parts = body.split(/\s+/).map(normalizePairToken).filter(Boolean);
    if (parts.length === 2 && isPlausibleStockToken(parts[0]) && isPlausibleStockToken(parts[1])) {
      return { type: 'pk', queryA: parts[0], queryB: parts[1], forceRefresh };
    }
  }

  // Single-stock query
  const candidate = normalizePairToken(body);
  if (/^\d{4,6}[A-Za-z]?$/.test(candidate)) {
    return { type: 'single', query: candidate.toUpperCase(), forceRefresh };
  }

  if (isExplicitCommand && isPlausibleStockToken(candidate)) {
    return { type: 'single', query: candidate, forceRefresh };
  }

  if (isGroup) {
    // In group/room chats, ignore casual conversation without explicit command or stock ticker.
    return { type: 'ignore' };
  }

  if (isPlausibleStockToken(candidate)) {
    return { type: 'single', query: candidate, forceRefresh };
  }

  return { type: 'help' };
}
