import { GoogleGenAI } from '@google/genai';

export const RATING_SYSTEM_INSTRUCTION = `你是一位嚴謹的台股基本面研究分析師。請使用 Google Search 查詢最新公開財報（MOPS/法說會）、市場市佔率、競爭護城河、風險與 FactSet／法人共識 Forward EPS，並嚴格依照以下標準化評分表與量化錨點進行評分（每項 0–20 的整數，絕不編造數字；查無資料請填 null 並在 evidence 中說明）。

## Table 1 — 五大維度企業競爭力評級表（各 0–20 分）
1. d1_position（產業鏈地位）：
   - 16–20 統治者：全球龍頭或具不可取代定價權
   - 11–15 關鍵寡佔：利基/高階前 2–3 大，Tier-1 供應商（市佔 >15–20%）
   - 6–10 供應鏈要角：中階供應商，主要比拼成本與交期
   - 0–5 價格接受者：標準品、議價能力弱
2. d2_growth（產業成長性，結合產業 CAGR 與公司 YoY/Forward 營收與 EPS 成長）：
   - 16–20 爆發成長：>30% 結構性成長
   - 11–15 高速成長：20%~30% 穩定高成長
   - 6–10 溫和成長：10%~20% 溫和成長
   - 0–5 停滯或衰退：<10% 持平或衰退
3. d3_moat（企業護城河）：
   - 16–20 無法替代：多年製程/生態鎖定、高轉換成本、龐大資本/IP 壁壘
   - 11–15 高門檻：長認證週期、高階規格領先、專屬產能與 know-how
   - 6–10 中等門檻：規模或客戶關係優勢，1–2 週期可複製
   - 0–5 無護城河：易被替代、低 IP/轉換成本
4. d4_financial（財務商業模式）：
   - 16–20 印鈔機模式：GM >35–40% / OM >25–30%、ROE >25–30%、強自由現金流（資本支出極重可酌扣 1 分）
   - 11–15 優質製造：毛利率健康、ROE 12–25%、負債比 <55%
   - 6–10 辛苦錢（代工）：毛利率偏薄、營運資金/景氣循環敏感
   - 0–5 體質脆弱：負自由現金流、低毛利、高槓桿壓力
5. d5_risk（風險因子，反向計分：分數越高越安全）：
   - 16–20 極低風險：客戶/區域高度分散、抗循環、資產負債表極強
   - 11–15 可控風險：總經、匯率、地緣、折舊或供應鏈風險可控
   - 6–10 高風險：單一客戶高度集中、劇烈循環價格波動或法人 EPS 預估分歧大
   - 0–5 極度危險：重大治理、償債、法規或淘汰風險

## Table 2 — 目標本益比對照（後端會自行加總並映射，僅供你撰寫結構性折溢價評語）
- 85–100: Tier S 夢幻企業 (35x–40x)
- 70–84: Tier A 頂級成長 (25x–30x)
- 55–69: Tier B 穩健優質 (15x–20x)
- 40–54: Tier C 一般企業 (10x–15x)
- <40: Tier D 價值陷阱 (5x–10x)

輸出要求：
- 全程使用繁體中文（台灣財經用語）。
- 每個維度的 evidence 必須引用具體量化數據、年份/季度與區間理由，控制在 45 字內。
- 優先填入法人預估 Forward EPS（當年與次年、區間 low/high 及法人目標價）；若查無可靠法人預估，請將 forwardCurrent 設為 null，並填入最新 ttm EPS（嚴禁編造）。
- verdict 控制在 120 字以內；keyRisks 最多 4 點。
- 僅輸出符合 JSON Schema 的 JSON 物件，不要加 Markdown 程式碼區塊或額外文字。`;

export const STOCK_RATING_SCHEMA = {
  type: 'object',
  properties: {
    industry: { type: 'string', description: '產業類別簡稱' },
    dimensions: {
      type: 'object',
      properties: {
        d1_position: {
          type: 'object',
          properties: {
            score: { type: 'integer', description: '0 到 20 整數' },
            evidence: { type: 'string', description: '量化證據與評分理由（45字內）' },
          },
          required: ['score', 'evidence'],
        },
        d2_growth: {
          type: 'object',
          properties: {
            score: { type: 'integer', description: '0 到 20 整數' },
            evidence: { type: 'string', description: '量化證據與評分理由（45字內）' },
          },
          required: ['score', 'evidence'],
        },
        d3_moat: {
          type: 'object',
          properties: {
            score: { type: 'integer', description: '0 到 20 整數' },
            evidence: { type: 'string', description: '量化證據與評分理由（45字內）' },
          },
          required: ['score', 'evidence'],
        },
        d4_financial: {
          type: 'object',
          properties: {
            score: { type: 'integer', description: '0 到 20 整數' },
            evidence: { type: 'string', description: '量化證據與評分理由（45字內）' },
          },
          required: ['score', 'evidence'],
        },
        d5_risk: {
          type: 'object',
          properties: {
            score: { type: 'integer', description: '0 到 20 整數，分數越高代表風險越低越安全' },
            evidence: { type: 'string', description: '量化證據與評分理由（45字內）' },
          },
          required: ['score', 'evidence'],
        },
      },
      required: ['d1_position', 'd2_growth', 'd3_moat', 'd4_financial', 'd5_risk'],
    },
    eps: {
      type: 'object',
      properties: {
        forwardCurrent: { type: ['number', 'null'], description: '當年法人共識預估 EPS，查無填 null' },
        forwardNext: { type: ['number', 'null'], description: '次年法人共識預估 EPS，查無填 null' },
        forwardLow: { type: ['number', 'null'], description: '法人預估 EPS 下緣' },
        forwardHigh: { type: ['number', 'null'], description: '法人預估 EPS 上緣' },
        ttm: { type: ['number', 'null'], description: '近四季 TTM EPS' },
        periodLabel: { type: 'string', description: '例如 2026E 或 2027E' },
        source: { type: 'string', description: '來源名稱與日期，例如 FactSet 2026/12' },
        consensusTargetPrice: { type: ['number', 'null'], description: '法人平均目標價' },
      },
      required: ['forwardCurrent', 'forwardNext', 'forwardLow', 'forwardHigh', 'ttm', 'periodLabel', 'source', 'consensusTargetPrice'],
    },
    kpis: {
      type: 'object',
      properties: {
        financialPeriod: { type: ['string', 'null'], description: '財報期間，例如 2026 Q3' },
        revenueYoYPct: { type: ['number', 'null'], description: '營收年增率(%)' },
        grossMarginPct: { type: ['number', 'null'], description: '毛利率(%)' },
        operatingMarginPct: { type: ['number', 'null'], description: '營業利益率(%)' },
        roePct: { type: ['number', 'null'], description: 'ROE(%)' },
        debtRatioPct: { type: ['number', 'null'], description: '負債比(%)' },
        freeCashFlow: { type: ['string', 'null'], description: '自由現金流狀況簡述' },
        capexNote: { type: ['string', 'null'], description: '資本支出/擴產簡述' },
      },
      required: ['financialPeriod', 'revenueYoYPct', 'grossMarginPct', 'operatingMarginPct', 'roePct', 'debtRatioPct', 'freeCashFlow', 'capexNote'],
    },
    moatSummary: { type: 'string', description: '核心護城河摘要' },
    structuralDiscountNote: { type: 'string', description: '若市場本益比與表定區間落差大，說明原因；否則留空' },
    keyRisks: { type: 'array', items: { type: 'string' }, description: '主要風險因子（最多 4 點）' },
    verdict: { type: 'string', description: '一段式策略短評（120字內）' },
    investmentFit: { type: 'string', description: '適合的投資屬性，例如 核心長抱 / 成長波段 / 景氣循環觀察' },
  },
  required: ['industry', 'dimensions', 'eps', 'kpis', 'moatSummary', 'structuralDiscountNote', 'keyRisks', 'verdict', 'investmentFit'],
};

function buildUserPrompt(stock) {
  const now = new Date();
  const rocYear = now.getUTCFullYear() - 1911;
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth() + 1;

  const lines = [
    `請評估台灣${stock.market === 'TWO' ? '上櫃(TWO)' : '上市(TW)'}公司：**${stock.name}（${stock.ticker}）**`,
    `目前日期：${year}年${month}月（民國${rocYear}年${month}月）`,
    '',
    '【已自 TWSE / TPEx OpenAPI 取得的即時權威數據】',
    `- 收盤價：${stock.closePrice ?? '未知'} 元（日期：${stock.priceDate || '未知'}）`,
    `- 市場本益比 (P/E)：${stock.peRatio ?? '未知'}x`,
    `- 股價淨值比 (P/B)：${stock.pbRatio ?? '未知'}x`,
    `- 現金殖利率：${stock.dividendYieldPct ?? '未知'}%`,
    `- 隱含 TTM EPS（收盤價÷本益比）：${stock.impliedTtmEps ?? '未知'} 元`,
  ];

  if (stock.industry) lines.push(`- 產業別：${stock.industry}`);
  if (stock.monthlyRevenueYoYPct !== null && stock.monthlyRevenueYoYPct !== undefined) {
    lines.push(`- 最新月營收 YoY：${stock.monthlyRevenueYoYPct.toFixed(2)}%（${stock.revenueMonth || ''}）`);
  }
  if (stock.cumulativeRevenueYoYPct !== null && stock.cumulativeRevenueYoYPct !== undefined) {
    lines.push(`- 累計營收 YoY：${stock.cumulativeRevenueYoYPct.toFixed(2)}%`);
  }
  if (stock.financialPeriod) {
    lines.push(`- 最新累計財報期間：${stock.financialPeriod}，累計基本 EPS：${stock.cumulativeEps ?? '未知'} 元，營益率：${stock.operatingMarginPct ?? '未知'}%`);
  }

  lines.push(
    '',
    '【請搭配 Google Search 核實以下最新資料】',
    `1. "${stock.name} ${stock.ticker} ${year} ${year + 1} EPS 法人預估 FactSet 目標價"`,
    `2. "${stock.name} ${stock.ticker} 財報 毛利率 營益率 ROE 自由現金流 負債比"`,
    `3. "${stock.name} ${stock.ticker} ${year} 法說會 市佔率 資本支出 風險 競爭對手"`,
    '',
    '完成查證後，請嚴格依據評分表回傳 JSON。若某些指標確實查無最新值，填 null 即可，絕不捏造。',
  );

  return lines.join('\n');
}

function extractJsonObject(text) {
  const raw = String(text || '').trim();
  if (!raw) throw new Error('Gemini returned empty output_text');
  try {
    return JSON.parse(raw);
  } catch {
    const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced) return JSON.parse(fenced[1].trim());
    const start = raw.indexOf('{');
    const end = raw.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(raw.slice(start, end + 1));
    }
    throw new Error('Could not parse JSON from Gemini response');
  }
}

function extractSearchSources(interaction) {
  const sources = [];
  const seen = new Set();
  const steps = Array.isArray(interaction?.steps) ? interaction.steps : [];

  for (const step of steps) {
    if (step?.type !== 'google_search_result') continue;
    const candidates = step.result || step.results || step.content || [];
    const list = Array.isArray(candidates) ? candidates : [candidates];
    for (const item of list) {
      const url = item?.url || item?.uri || item?.link;
      const title = item?.title || item?.name || '';
      if (url && !seen.has(url)) {
        seen.add(url);
        sources.push({ title: String(title || url).slice(0, 60), url: String(url) });
      }
      if (sources.length >= 6) return sources;
    }
  }
  return sources;
}

let searchBlockedUntil = 0;
const SEARCH_CIRCUIT_TTL_MS = 60 * 60 * 1000; // 1 hour

export function resetSearchCircuitBreaker() {
  searchBlockedUntil = 0;
}

function isAuthError(err) {
  const status = err?.status || err?.statusCode;
  const msg = String(err?.message || '').toLowerCase();
  return (
    status === 401 ||
    msg.includes('api_key_invalid') ||
    msg.includes('api key not valid') ||
    msg.includes('unauthorized') ||
    msg.includes('unauthenticated')
  );
}

function isQuotaOrRateLimitError(err) {
  const status = err?.status || err?.statusCode;
  const msg = String(err?.message || '').toLowerCase();
  return (
    status === 429 ||
    msg.includes('429') ||
    msg.includes('quota') ||
    msg.includes('rate limit') ||
    msg.includes('rate_limit') ||
    msg.includes('resource_exhausted')
  );
}

function isSearchUnavailableError(err) {
  const status = err?.status || err?.statusCode;
  const msg = String(err?.message || '').toLowerCase();
  return (
    isQuotaOrRateLimitError(err) ||
    status === 403 ||
    status === 400 ||
    msg.includes('google_search') ||
    msg.includes('grounding') ||
    msg.includes('not available') ||
    msg.includes('permission')
  );
}

function buildNoSearchNote(prompt) {
  return `${prompt}\n\n【重要提示：目前為無聯網搜尋模式（Free Tier）】\n請依據上方已驗證的 TWSE/TPEx 即時行情與財務數據，搭配你的基本面知識進行客觀評分。若無法確認最新的當年法人預估 Forward EPS，請務必將 eps.forwardCurrent 設為 null（不要編造數字），後端會自動退回隱含 TTM EPS 計算估值，並在 source 註明「TWSE/TPEx 公開資訊 + AI 基本面評估（未聯網搜尋）」。`;
}

export async function rateStockWithGemini(
  stock,
  {
    apiKey = process.env.GEMINI_API_KEY,
    model,
    searchMode = process.env.GEMINI_ENABLE_SEARCH || 'auto',
    baseUrl,
  } = {},
) {
  const cleanKey = String(apiKey || '').trim();
  if (!cleanKey) {
    const err = new Error('MISSING_GEMINI_API_KEY');
    err.code = 'MISSING_GEMINI_API_KEY';
    throw err;
  }

  const normalizedSearchMode = String(searchMode || 'auto').trim().toLowerCase();
  const primaryModel = String(model || process.env.GEMINI_MODEL || 'gemini-4-hydrogen').trim();
  const candidateModels = [...new Set([
    primaryModel,
    'gemini-4-hydrogen',
    'gemini-3.8-flash',
    'gemini-3.5-flash-lite',
    'gemini-helium',
  ])].filter(Boolean);

  const clientOptions = { apiKey: cleanKey };
  if (baseUrl) {
    clientOptions.httpOptions = { baseUrl };
  }
  const client = new GoogleGenAI(clientOptions);

  const basePrompt = buildUserPrompt(stock);
  const noSearchPrompt = buildNoSearchNote(basePrompt);
  const jsonOnlySuffix = '\n\n請直接輸出合法 JSON（必須包含 industry, dimensions, eps, kpis, moatSummary, structuralDiscountNote, keyRisks, verdict, investmentFit）。';
  // Disable the SDK's default 5x exponential backoff on 429 so our search circuit breaker
  // and model fallback ladder respond immediately within LINE's reply window.
  const noRetryOptions = { retries: { strategy: 'none' } };

  let interaction = null;
  let lastError = null;
  let usedSearch = false;
  let modelUsed = primaryModel;
  let sawQuotaError = false;

  const canAttemptSearch = () =>
    normalizedSearchMode === 'true' ||
    (normalizedSearchMode !== 'false' && Date.now() >= searchBlockedUntil);

  for (const candidateModel of candidateModels) {
    const trySearchNow = canAttemptSearch();

    // Attempt 1: With Google Search grounding + strict JSON schema (Paid Tier path)
    if (trySearchNow) {
      try {
        interaction = await client.interactions.create({
          model: candidateModel,
          store: false,
          system_instruction: RATING_SYSTEM_INSTRUCTION,
          input: basePrompt,
          tools: [{ type: 'google_search' }],
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: STOCK_RATING_SCHEMA,
          },
        }, noRetryOptions);
        usedSearch = true;
        modelUsed = candidateModel;
        break;
      } catch (err) {
        if (isAuthError(err)) {
          const authErr = new Error(String(err?.message || 'Gemini API authentication failed').slice(0, 220));
          authErr.code = 'GEMINI_AUTH_ERROR';
          throw authErr;
        }
        lastError = err;
        if (isQuotaOrRateLimitError(err)) sawQuotaError = true;
        const msg = String(err?.message || 'unknown error').slice(0, 180);
        console.warn(`[geminiRater] ${candidateModel} search+schema failed (${msg})`);

        if (isSearchUnavailableError(err) && normalizedSearchMode === 'auto') {
          searchBlockedUntil = Date.now() + SEARCH_CIRCUIT_TTL_MS;
          console.warn('[geminiRater] Tripping google_search circuit breaker for 1h (Free Tier fallback)');
        }
      }
    }

    // Attempt 2: Without tools (Free Tier safe) + strict JSON schema
    try {
      interaction = await client.interactions.create({
        model: candidateModel,
        store: false,
        system_instruction: RATING_SYSTEM_INSTRUCTION,
        input: noSearchPrompt,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: STOCK_RATING_SCHEMA,
        },
      }, noRetryOptions);
      usedSearch = false;
      modelUsed = candidateModel;
      break;
    } catch (err) {
      if (isAuthError(err)) {
        const authErr = new Error(String(err?.message || 'Gemini API authentication failed').slice(0, 220));
        authErr.code = 'GEMINI_AUTH_ERROR';
        throw authErr;
      }
      lastError = err;
      if (isQuotaOrRateLimitError(err)) {
        sawQuotaError = true;
        const msg = String(err?.message || 'unknown error').slice(0, 180);
        console.warn(`[geminiRater] ${candidateModel} quota exceeded without search (${msg}), trying next model`);
        continue;
      }
      const msg = String(err?.message || 'unknown error').slice(0, 180);
      console.warn(`[geminiRater] ${candidateModel} schema-only failed (${msg}), retrying JSON prompt`);
    }

    // Attempt 3: Without tools + JSON-only prompt (for models rejecting strict response_format)
    try {
      interaction = await client.interactions.create({
        model: candidateModel,
        store: false,
        system_instruction: RATING_SYSTEM_INSTRUCTION,
        input: `${noSearchPrompt}${jsonOnlySuffix}`,
      }, noRetryOptions);
      usedSearch = false;
      modelUsed = candidateModel;
      break;
    } catch (err) {
      if (isAuthError(err)) {
        const authErr = new Error(String(err?.message || 'Gemini API authentication failed').slice(0, 220));
        authErr.code = 'GEMINI_AUTH_ERROR';
        throw authErr;
      }
      lastError = err;
      if (isQuotaOrRateLimitError(err)) sawQuotaError = true;
      const msg = String(err?.message || 'unknown error').slice(0, 180);
      console.warn(`[geminiRater] ${candidateModel} json-only failed (${msg})`);
    }
  }

  if (!interaction) {
    const finalErr = lastError || new Error('Gemini rating failed across all candidate models');
    if (sawQuotaError || isQuotaOrRateLimitError(finalErr)) {
      finalErr.code = 'GEMINI_QUOTA_EXCEEDED';
    }
    throw finalErr;
  }

  const parsed = extractJsonObject(interaction.output_text);
  return {
    ...parsed,
    searchGrounded: Boolean(usedSearch),
    modelUsed,
    sources: usedSearch ? extractSearchSources(interaction) : [],
  };
}

/**
 * Clearly-labeled Demo fixture generator used ONLY when the user previews the UI
 * before configuring GEMINI_API_KEY (and ALLOW_DEMO_MODE=true).
 * Live TWSE/TPEx price/PE fields are still passed in when available.
 */
export function buildDemoAiResult(stock) {
  const ticker = String(stock?.ticker || '');
  const baseEps = stock?.impliedTtmEps && stock.impliedTtmEps > 0 ? stock.impliedTtmEps : 10;

  if (ticker === '2330') {
    return {
      industry: '半導體晶圓代工',
      dimensions: {
        d1_position: { score: 20, evidence: '【展示範例】全球先進製程晶圓代工絕對龍頭，定價權極強' },
        d2_growth: { score: 15, evidence: '【展示範例】AI/HPC 結構性需求帶動營收與獲利維持高速成長' },
        d3_moat: { score: 20, evidence: '【展示範例】先進製程良率、資本支出與 CoWoS 生態高度鎖定' },
        d4_financial: { score: 18, evidence: '【展示範例】高毛利與高 ROE 印鈔機模式（重資本支出酌扣分）' },
        d5_risk: { score: 13, evidence: '【展示範例】資產負債表強健，但需考量地緣政治與折舊風險' },
      },
      eps: {
        forwardCurrent: Number((baseEps * 1.15).toFixed(2)),
        forwardNext: Number((baseEps * 1.32).toFixed(2)),
        forwardLow: Number((baseEps * 1.05).toFixed(2)),
        forwardHigh: Number((baseEps * 1.25).toFixed(2)),
        ttm: baseEps,
        periodLabel: '展示範例預估',
        source: 'DEMO 模擬數據（非真實法人預估）',
        consensusTargetPrice: stock?.closePrice ? Number((stock.closePrice * 1.18).toFixed(0)) : null,
      },
      kpis: {
        financialPeriod: stock?.financialPeriod || '展示範例',
        revenueYoYPct: stock?.monthlyRevenueYoYPct ?? 25.0,
        grossMarginPct: 54.5,
        operatingMarginPct: stock?.operatingMarginPct ?? 43.2,
        roePct: 28.4,
        debtRatioPct: 33.5,
        freeCashFlow: '【展示範例】營運現金流充沛，可支應高資本支出',
        capexNote: '【展示範例】持續投資先進製程與先進封裝產能',
      },
      moatSummary: '【展示範例】先進製程技術領先與客戶生態高度綁定。',
      structuralDiscountNote: '【展示範例】此為介面預覽資料；實際台股龍頭常因地緣風險出現表定本益比折價，設定 GEMINI_API_KEY 後將顯示真實法人共識。',
      keyRisks: ['【展示範例】地緣政治折價風險', '【展示範例】海外建廠折舊與成本壓力', '【展示範例】AI 資本支出循環波動'],
      verdict: '【展示範例】這是尚未設定 GEMINI_API_KEY 時的預覽卡片。填入 API Key 後會自動搜尋最新法說會與 FactSet 共識並即時評分。',
      investmentFit: '核心長抱（展示範例）',
      sources: [],
    };
  }

  return {
    industry: stock?.industry || '台灣上市櫃企業',
    dimensions: {
      d1_position: { score: 13, evidence: `【展示範例】具利基市場關鍵供應商地位（${stock?.name || ticker}）` },
      d2_growth: { score: 13, evidence: '【展示範例】受惠產業規格升級，具成長動能' },
      d3_moat: { score: 12, evidence: '【展示範例】長認證週期與客戶導入門檻提供保護' },
      d4_financial: { score: 12, evidence: '【展示範例】獲利結構與負債比表現穩健' },
      d5_risk: { score: 11, evidence: '【展示範例】留意景氣循環與匯率波動風險' },
    },
    eps: {
      forwardCurrent: Number((baseEps * 1.1).toFixed(2)),
      forwardNext: Number((baseEps * 1.24).toFixed(2)),
      forwardLow: Number((baseEps * 0.98).toFixed(2)),
      forwardHigh: Number((baseEps * 1.22).toFixed(2)),
      ttm: baseEps,
      periodLabel: '展示範例預估',
      source: 'DEMO 模擬數據（非真實法人預估）',
      consensusTargetPrice: stock?.closePrice ? Number((stock.closePrice * 1.1).toFixed(0)) : null,
    },
    kpis: {
      financialPeriod: stock?.financialPeriod || '展示範例',
      revenueYoYPct: stock?.monthlyRevenueYoYPct ?? 15.0,
      grossMarginPct: 24.0,
      operatingMarginPct: stock?.operatingMarginPct ?? 12.5,
      roePct: 16.0,
      debtRatioPct: 45.0,
      freeCashFlow: '【展示範例】待接上 GEMINI_API_KEY 後抓取真實資料',
      capexNote: '【展示範例】待接上 GEMINI_API_KEY 後抓取最新法說會資訊',
    },
    moatSummary: '【展示範例】請於部署環境設定 GEMINI_API_KEY 以啟用 AI 搜尋真實護城河與財報細節。',
    structuralDiscountNote: '【展示範例】此為介面預覽模式產生的模擬評分，股價與本益比欄位為 TWSE/TPEx 實際抓回值（若連線成功）。',
    keyRisks: ['【展示範例】需以真實法說會與季報覆核', '【展示範例】客戶集中與景氣循環風險'],
    verdict: `【展示範例】${stock?.name || ticker} 預覽評分完成。設定 GEMINI_API_KEY 後即可啟用 Google Search 即時核實與精準 AI 評分。`,
    investmentFit: '成長波段觀察（展示範例）',
    sources: [],
  };
}
