# 變更紀錄 · Changelog

本專案的重要變更都記錄在這裡。格式參考 [Keep a Changelog](https://keepachangelog.com/)，版本遵循 [Semantic Versioning](https://semver.org/)。

## [Unreleased]

尚未發布正式版本，也尚未建立 tag。`package.json` 的版本為 `0.1.0`。

### Added

- 匯入 `.csv`／`.xlsx`，全部在瀏覽器內解析與計算；CSV 自動判斷分隔符號，非 UTF-8 時改用 Big5 解碼；多工作表可切換。
- 自動猜測欄位（日期、金額、單價、數量、品項、通路、地區、成本、訂單編號），可逐欄修改；成本可指定為「該列總成本」或「單位成本」。
- 缺少欄位時停用相關 KPI 與圖表並說明原因；缺日期或金額時說明無法產生報表的原因。
- 「資料檢查」列出略過的列數、原因與列號，以及退貨列數。
- KPI：營收（扣除退貨）、毛利與毛利率、訂單數（依訂單編號去重）、客單價，並與比較期比較。
- 日／週（ISO 週）／月趨勢，比較前一期或去年同期；比較期資料不足時提示。
- 品項排行（前 10 名加「其他」）、通路／地區分布。
- 篩選：期間（含快捷選項）、通路、地區、品項（可搜尋）。
- 匯出：彙總 CSV（含 BOM、公式注入防護）、單張或全部圖表 PNG、列印／另存 PDF 版面。
- SheetJS／PapaParse 在開檔時才載入，首次載入的 JavaScript 較小。
- 中英雙語介面、淺色／深色／跟隨系統主題、手機版版面。
- 無障礙：跳到主要內容連結、可見 focus、圖表文字摘要與表格檢視、趨勢圖方向鍵操作、尊重 reduced motion 與 forced colors。
- 計算核心（`src/core`）為純函式，Vitest 單元測試與整合測試，核心覆蓋率門檻 90%。
- Playwright E2E（桌面與手機），以正式 build 與 GitHub Pages 子路徑執行。
- 虛構的合成示範資料（完整檔與缺欄檔）及產生腳本。
- GitHub Actions：Ubuntu／Windows × Node 22／24 執行 lint、typecheck、coverage、build、`npm audit`（不設門檻）、E2E；只能手動觸發、需等全部驗證成功的 Pages 部署 workflow；GitHub Pages 已啟用：<https://yakitori197.github.io/yolab-sales-dashboard/>。

### Security

- SheetJS 從官方 CDN tarball 安裝並以 lockfile 雜湊驗證；不使用 npm registry 上停更的 `xlsx`。
- 正式 build 加入 Content-Security-Policy，頁面不能連線到其他網域。
