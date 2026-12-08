# YoLab 營運報表 · Sales Dashboard

[![CI](https://github.com/Yakitori197/yolab-sales-dashboard/actions/workflows/ci.yml/badge.svg)](https://github.com/Yakitori197/yolab-sales-dashboard/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

**中文** | [English](README.en.md)

把銷售或訂單明細（CSV／XLSX）變成一頁看得懂的營運報表。**檔案只在您的瀏覽器內解析與計算，不會上傳，也不會呼叫任何外部 API。**

**線上試用：<https://yakitori197.github.io/yolab-sales-dashboard/>**

由 [YoLab 軟體開發工作室](https://yakitori197.github.io/YoLab/) 製作與維護，MIT License。和 [YoLab Excel Auditor](https://github.com/Yakitori197/yolab-excel-auditor) 搭配使用：先用 Auditor 檢查資料品質，再用本工具產生報表。

![營運報表（淺色）](docs/screenshots/report-light.png)

## 用途

給沒有 BI 系統的中小企業：從 POS、電商後台或 Excel 匯出的訂單明細，直接得到：

- **KPI**：營收（已扣退貨）、毛利（有成本欄才計算）、訂單數、客單價，以及和比較期的增減；
- **趨勢**：日／週／月營收，可與前一期或去年同期比較；
- **品項排行**：前 10 名，其餘併為「其他」；
- **通路／地區分布**；
- **篩選**：期間、通路、地區、品項；
- **匯出**：彙總 CSV、圖表 PNG、列印或另存 PDF。

欄位會自動猜測，猜錯可以逐欄修改。缺少的欄位會讓相關圖表停用，並說明原因（例如沒有成本欄就不計算毛利）。

不做：登入、後端、資料庫、AI 分析、多人協作。

## 隱私說明

- 檔案在瀏覽器分頁內解析與計算，**不會傳送到任何伺服器**。正式 build 帶有 Content-Security-Policy，頁面無法連線到其他網域。
- 沒有帳號、後端、資料庫、Analytics、追蹤碼或廣告。
- 資料只存在記憶體，**重新整理頁面後就會清除**。`localStorage` 只保存介面語言與主題兩個偏好設定。
- **匯出只含彙總值**：期間、篩選條件、KPI、各期合計、各品項／通路／地區合計。不含原始明細列、訂單編號或列號。CSV 中以 `=`、`+`、`-`、`@` 開頭的文字會加上 `'`，避免被試算表當成公式執行。

詳見 [PRIVACY.md](PRIVACY.md)、[SECURITY.md](SECURITY.md)。

## 支援格式與限制

| 項目 | 說明 |
| --- | --- |
| 檔案格式 | `.csv`（也接受 `.txt`）、`.xlsx`。不支援 `.xls`、`.xlsm` 巨集、受密碼保護的活頁簿 |
| 大小上限 | 20 MB、20 萬列、200 欄、32 張工作表。超過會拒絕並說明，不會靜默截斷 |
| CSV 編碼與分隔 | UTF-8（含 BOM）、UTF-16；非 UTF-8 時改用 Big5 解碼。分隔符號自動判斷（`,` `;` Tab `\|`） |
| 標題列 | 前 20 列中，第一個有兩格以上文字的列 |
| 必要欄位 | 日期，以及金額（或「數量 × 單價」） |
| 選用欄位 | 數量、品項、通路、地區、成本（該列總成本或單位成本）、訂單編號 |
| 日期 | `2026-12-08`、`2026/12/8`、`20261208`、`2026年12月8日`、民國 `115/12/08`、`民國115年12月8日`、`12/08/2026`（依整欄自動判斷 M/D 或 D/M）、英文月份、Excel 日期儲存格與序號（含 1904 日期系統） |
| 時區 | 帶時區的時間戳記（如 `2026-12-31T18:00:00Z`）會換算到報表時區（預設 Asia/Taipei，可修改）再決定日期。沒有時區的時間視為當地時間，不換算 |
| 金額 | 千分位、`NT$`、`$`、`¥`、`€`、`£`、`TWD`、`元`等貨幣符號、全形數字、`(1,200)` 與 `1200-` 等負數寫法、歐式小數 `1.234,56`。不做匯率換算，請使用單一幣別 |
| 退貨 | 金額為負的列視為退貨；營收為淨額。數量與成本會跟著金額變成負數 |
| 訂單數 | 有訂單編號時以正金額列的編號去重；沒有時每列算一筆 |
| 客單價 | 營收（淨額）÷ 訂單數 |
| 毛利 | 只計算有成本的列；部分列缺成本時，KPI 會標示涵蓋比例 |

無法讀取日期或金額的列會略過，「資料檢查」會列出略過的數量、原因與前幾個列號。

## 快速開始

需求：Node.js 22.13 以上的 22.x，或 Node.js 24 以上；npm 10 或 11。

SheetJS 是從**官方 CDN tarball** 安裝的（`xlsx@0.20.3`，lockfile 記錄完整性雜湊），不是 npm registry 上停更的舊版 `xlsx`。如果使用 npm 12，第一次安裝需要改成 `npm ci --allow-remote=root`。

```bash
git clone https://github.com/Yakitori197/yolab-sales-dashboard.git
cd yolab-sales-dashboard
npm ci
npm run dev
```

開啟終端機顯示的網址（預設 `http://localhost:5173/`），按「載入示範資料」。

其他指令：

```bash
npm run build      # 型別檢查 + 產生 dist/ 靜態網站
npm run preview    # 本機預覽 dist/
```

## 測試方式

```bash
npm run lint
npm run typecheck
npm run test:coverage   # Vitest 單元測試；src/core 覆蓋率低於 90% 會失敗
npx playwright install chromium   # 第一次執行 E2E 前安裝測試瀏覽器（Linux 加 --with-deps）
npm run build
npm run test:e2e        # Playwright：桌面 1440px 與手機 390px，測正式 build
npm audit
```

- **單元測試**（`src/core/__tests__/`）：日期解析（時區、日光節約、跨月跨年、民國年、Excel 序號）、金額正規化（千分位、貨幣符號、負數退貨、全形）、欄位猜測、彙總、期間比較、CSV 匯出（不含明細、公式注入防護），以及用兩份示範檔跑完整流程的整合測試。
- **E2E**（`e2e/`）：載入示範資料後，KPI 和用同一個核心在 Node 端獨立算出的值比對；上傳缺欄檔；篩選期間、通路、品項；匯出 CSV、PNG 與列印版面；沒有連到其他網域的請求，重新整理後資料清除；壞檔錯誤訊息；深色模式；英文介面；鍵盤操作；手機寬度無水平捲動。
- `npm run screenshots` 會從正式 build 重新產生 `docs/screenshots/` 的圖片（只用示範資料）。

CI（[`.github/workflows/ci.yml`](.github/workflows/ci.yml)）在 Ubuntu 與 Windows、Node 22 與 24 上執行上述全部步驟。`npm audit` 不設門檻，任何公告都會讓 CI 失敗。

## 截圖

| 首頁 | 缺欄檔案 |
| --- | --- |
| ![首頁](docs/screenshots/home.png) | ![缺欄檔案：毛利與分布停用並說明原因](docs/screenshots/missing-columns.png) |

| 深色模式 | 手機 |
| --- | --- |
| ![深色模式](docs/screenshots/report-dark.png) | ![手機版](docs/screenshots/mobile.png) |

所有截圖都由 [`e2e/screenshots.spec.ts`](e2e/screenshots.spec.ts) 從正式 build 擷取，資料為虛構示範資料。

## 示範資料

`public/samples/` 內的檔案是虛構茶舖「霧山茶事」的**合成資料**，不含任何真實公司、人名或聯絡資料。由 [`samples/generate-samples.mjs`](samples/generate-samples.mjs) 以固定亂數種子產生（`npm run generate:samples`），說明見 [samples/README.md](samples/README.md)。

- `demo-sales.xlsx`：2025-01 至 2026-11，所有欄位齊全，含退貨。
- `demo-missing-columns.csv`：只有日期、金額、品項，混用多種日期與金額寫法，並故意放入 3 列無法讀取的資料。

## 部署

純靜態網站，`vite.config.ts` 使用相對路徑 `base: './'`，可放在任何子路徑。

[`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) **只能手動觸發**，而且只在 `main` 執行：先呼叫完整 CI 矩陣，全部成功後才部署同一份已驗證的 `dist/`。線上版本：<https://yakitori197.github.io/yolab-sales-dashboard/>。更新網站時，到 Actions → Deploy to GitHub Pages 手動執行。

## 架構

```
src/
  core/              # 計算核心：純函式，不依賴 React 或 DOM
    date/civil.ts    #   不帶時區的日曆日期運算
    normalize/       #   日期解析、金額正規化
    parse/           #   CSV／XLSX 解析（PapaParse、SheetJS；UI 端延遲載入）
    mapping/         #   欄位猜測與功能可用性
    records.ts       #   明細列 → 正規化紀錄
    aggregate.ts     #   KPI、趨勢、排行、分布
    compare.ts       #   前一期／去年同期
    report.ts        #   只含彙總值的報表
    export/csv.ts    #   彙總 CSV
  ui/                # React 介面、SVG 圖表、中英字典、主題
e2e/                 # Playwright
samples/             # 示範資料產生腳本
public/samples/      # 示範資料
```

圖表是手寫 SVG，不使用圖表套件：每張圖都有文字摘要（`aria-label`）與表格檢視，趨勢圖可用方向鍵逐期查看。

## 相關文件

[CHANGELOG.md](CHANGELOG.md)、[SECURITY.md](SECURITY.md)、[PRIVACY.md](PRIVACY.md)、[LICENSE](LICENSE)

## 授權

[MIT](LICENSE) © 2026 YoLab 軟體開發工作室
