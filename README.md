# 台股五大維度競爭力評級：網頁版 × LINE Bot (`tw-stock-tier-rating-bot`)

把 `tw-stock-tier-rating` 評級框架同時做成可分享給朋友的 **公開網頁版** 與可部署到 **Render** / **Vercel** 的 **LINE Bot**。

- **免登入、免自選股、免資料庫**：每次查詢即時計算，並以壓縮網址參數產生互動報告頁。
- **即時公開行情**：直接串接免費免金鑰的 **TWSE 上市** 與 **TPEx 上櫃** OpenAPI（收盤價、本益比、股價淨值比、殖利率、月營收 YoY、累計 EPS 與營益率）。
- **AI 質化與法人預估**：使用官方 `@google/genai` **Interactions API**（預設 `gemini-4-hydrogen`）搭配 `GEMINI_ENABLE_SEARCH=auto` 與 Structured Output 查詢最新法說會、毛利率、ROE、自由現金流、負債比與法人共識 Forward EPS；查無預估時自動退回 TTM EPS 並清楚標註。
- **雙模式輸出**：支援 **單股評級** 與 **雙雄 PK**，內建 SVG 雷達圖、**EPS × P/E 目標價試算滑桿**、**五維 What-If 微調** 與一鍵複製 / 分享到 LINE。

## 主要頁面與端點

| 路徑 | 用途 |
| :--- | :--- |
| `/` | **公開網頁版**（可直接分享給朋友；支援 `/?q=2330` 與 `/?pk=6274,6213` 深度連結、即時股票自動完成） |
| `/report` | **互動分享報告頁**（支援 LINE 卡片壓縮參數 `?d=...`，朋友點開免重跑 AI 配額） |
| `/webhook` | **LINE Messaging API Webhook**（`POST` 驗簽與事件處理、`GET` 狀態提示） |
| `/admin` | **LINE Bot 管理後台**（部署環境檢查、Webhook 複製、聊天室模擬器、近期診斷紀錄） |
| `/api/stocks/search?q=` | **上市櫃股票自動完成 API**（支援代號前綴與 `臺`/`台` 名稱模糊搜尋） |

---

## 支援的 LINE 指令

| 指令 | 說明 | 範例 |
| :--- | :--- | :--- |
| 單股評級 | 輸入代號或公司簡稱 | `2330`、`台積電`、`評級 6669` |
| 強制重算 | 略過 6 小時記憶體快取重跑 AI | `2330 重算` |
| 雙雄 PK | 並排對比兩檔並輸出疊加雷達圖 | `台燿 vs 聯茂`、`2330 vs 2454`、`PK 6274 6213` |
| 評分標準 | 顯示五大維度與 Tier S/A/B/C/D 本益比表 | `評分標準`、`rubric` |
| 使用說明 | 顯示操作教學與快捷選單 | `說明`、`help` |

> 在 **群組 / 聊天室** 中會自動忽略一般閒聊，只回應明確指令（如股票代號、`評級 2330`、`A vs B`、`評分標準`）。

---

## 五大維度與目標本益比評級表

| 總分 | 評級定義 | 目標本益比區間 |
| :--- | :--- | :--- |
| `85 ~ 100` | **Tier S 夢幻企業** | `35x ~ 40x` |
| `70 ~ 84` | **Tier A 頂級成長** | `25x ~ 30x` |
| `55 ~ 69` | **Tier B 穩健優質** | `15x ~ 20x` |
| `40 ~ 54` | **Tier C 一般企業** | `10x ~ 15x` |
| `< 40` | **Tier D 價值陷阱** | `5x ~ 10x` |

五大維度（各 `0–20` 分，總分 `0–100` 分）：
1. **產業鏈地位**（統治者 / 關鍵寡佔 / 供應鏈要角 / 價格接受者）
2. **產業成長性**（爆發 >30% / 高速 20–30% / 溫和 10–20% / 停滯衰退 <10%）
3. **企業護城河**（無法替代 / 高門檻 / 中等門檻 / 無護城河）
4. **財務商業模式**（印鈔機模式 / 優質製造 / 辛苦錢代工 / 體質脆弱）
5. **風險因子** *（反向計分：分數越高代表風險越低、越安全）*

---

## 環境變數說明

| 變數名稱 | 必填 | 預設值 | 說明 |
| :--- | :---: | :--- | :--- |
| `LINE_CHANNEL_SECRET` | 是 | — | LINE Developers Console 的 Channel secret（用於驗證 `x-line-signature`） |
| `LINE_CHANNEL_ACCESS_TOKEN` | 是 | — | LINE Messaging API 的長效 Channel access token |
| `GEMINI_API_KEY` | 是 | — | Google AI Studio 申請的 Gemini API Key |
| `GEMINI_MODEL` | 否 | `gemini-4-hydrogen` | Gemini 模型名稱（遇額度限制會自動退回備援模型） |
| `GEMINI_ENABLE_SEARCH` | 否 | `auto` | `auto`（Free Tier 遇 429 自動關閉聯網搜尋改搭 TWSE/TPEx 數據，Paid Tier 啟用 Google Search）/ `true` / `false` |
| `PUBLIC_BASE_URL` | 否 | 自動偵測 | 互動報告與 Webhook 網址基底（Render/Vercel 會自動帶入） |
| `ALLOW_DEMO_MODE` | 否 | `true` | 未填 `GEMINI_API_KEY` 時，允許 `/` 模擬台使用明確標註的展示資料預覽 UI |

---

## 部署步驟

### 1. 準備兩組金鑰
1. **Gemini API Key**：前往 [Google AI Studio](https://aistudio.google.com/apikey) 建立 API Key。
2. **LINE Messaging API**：
   - 前往 [LINE Developers Console](https://developers.line.biz/console/) 建立 Provider 與 **Messaging API Channel**。
   - 在 **Basic settings** 取得 `Channel secret`。
   - 在 **Messaging API** 發行 `Channel access token`。
   - 關閉 **Auto-reply messages（自動回應訊息）**。

### 2. 部署到 Render（免費方案）
1. 登入 [Render](https://render.com/) → **New +** → **Blueprint**。
2. 連結 GitHub 並選擇 `jauliang/tw-stock-tier-rating-bot`。
3. Render 會自動讀取專案內的 `render.yaml` 建立 Node.js Web Service（健康檢查 `/health`）。
4. 在服務設定的 **Environment** 填入 `LINE_CHANNEL_SECRET`、`LINE_CHANNEL_ACCESS_TOKEN`、`GEMINI_API_KEY`。
5. 部署完成後，取得網址 `https://<your-app>.onrender.com/webhook`。

### 3. 部署到 Vercel（免費方案）
1. 登入 [Vercel](https://vercel.com/) → **Add New → Project**。
2. 匯入 `jauliang/tw-stock-tier-rating-bot`。
3. 專案已內建 `vercel.json`（含 `maxDuration: 60` 與 rewrite）與 `api/index.js`，並使用 `@vercel/functions` 的 `waitUntil` 確保 HTTP 200 回應後背景評分仍可順利完成。
4. 在 **Settings → Environment Variables** 填入 `LINE_CHANNEL_SECRET`、`LINE_CHANNEL_ACCESS_TOKEN`、`GEMINI_API_KEY`，按下 Deploy。
5. 部署完成後，取得網址 `https://<your-app>.vercel.app/webhook`。

### 4. 回填 LINE Webhook URL
1. 回到 LINE Developers Console → **Messaging API** → **Webhook settings**。
2. 貼上你的 `.../webhook` 網址，開啟 **Use webhook**，並點擊 **Verify**（回傳 `200 OK` 即連線成功）。

---

## 本機開發與測試

```bash
npm install
cp .env.example .env   # 填入你的金鑰（未填 Gemini Key 仍可在瀏覽器用展示模式預覽）
npm run dev            # 啟動於 http://localhost:3000
npm test               # 執行單元測試與 API 煙霧測試
```

---

## 免責聲明

以上數據彙整自公開財報與法人共識，僅供研究參考，不構成買賣建議。
