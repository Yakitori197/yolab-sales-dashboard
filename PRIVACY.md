# 隱私說明 · Privacy

**YoLab 營運報表的設計原則：您的銷售資料不會離開您的裝置。**
The design principle of YoLab Sales Dashboard: **your sales data never leaves your device.**

## 資料如何處理 · How data is handled

- **只在瀏覽器內計算**：CSV／XLSX 的解析、欄位對應、彙總與比較都在瀏覽器分頁內以 JavaScript 完成，檔案內容不會上傳、傳送或複製到任何伺服器。
  Parsing, mapping, aggregation and comparison all run in the browser tab. File contents are never uploaded or sent anywhere.
- **不呼叫外部 API**：頁面只會向自己的網站載入程式、字型，以及您主動點選的示範資料。正式 build 的 Content-Security-Policy 限制 `connect-src 'self'`，頁面無法連線到其他網域。
  The page only loads its own code, fonts and, when you ask for it, the bundled demo files. The production Content-Security-Policy (`connect-src 'self'`) blocks connections to other hosts.
- **不保存資料**：資料只存在記憶體中，重新整理或關閉頁面後就會清除。「清除資料」按鈕會立即清空畫面上的報表，但不會動到您電腦上的原始檔。
  Data lives in memory only and disappears on reload or when the tab closes. "Clear data" empties the report immediately; it never touches your original file.
- **只保存介面偏好**：`localStorage` 只有 `yolab-dash-lang`（介面語言）與 `yolab-dash-theme`（主題）兩個鍵，不含任何檔案內容或計算結果。不使用 Cookie、`sessionStorage` 或 `IndexedDB`。
  `localStorage` holds only `yolab-dash-lang` and `yolab-dash-theme`. No file contents or results are stored; no cookies, `sessionStorage` or `IndexedDB`.
- **無追蹤**：沒有 Analytics、遙測、追蹤像素、廣告或第三方腳本；沒有帳號、後端或資料庫。
  No analytics, telemetry, tracking pixels, ads or third-party scripts; no accounts, back end or database.

## 匯出內容 · What exports contain

匯出檔由瀏覽器在本機產生，是否分享由您決定。內容**只有彙總值**：

| 匯出 | 內容 |
| --- | --- |
| 彙總 CSV | 報表期間、比較期間、篩選條件、時區、產生時間；KPI 本期／比較期／變化；各期合計；各品項、通路、地區的合計與占比 |
| 圖表 PNG | 畫面上的圖表（趨勢、排行、分布），即各期與各類別的合計 |
| 列印／PDF | 報表頁面本身，不含左側欄的欄位與篩選控制項 |

匯出**不含**原始明細列、訂單編號、列號或電腦上的檔案路徑。品項、通路、地區名稱會出現在匯出中，因為它們是彙總的分類。如果名稱本身含有敏感資訊（例如以客戶姓名當作品項），分享前請先確認。

Exports contain **aggregates only**: no source rows, order IDs, row numbers or file paths. Item, channel and region names do appear because they are the grouping keys; if those names are sensitive, review the file before sharing it.

## 第三方 · Third parties

- 開源套件（React、SheetJS、PapaParse、IBM Plex Sans Condensed 字型）在建置時打包進靜態網站，執行時不向第三方發出請求。
- 若透過 GitHub Pages 造訪，網站的存取紀錄受 GitHub 的隱私政策規範；本工具本身不蒐集任何資料。線上版本：<https://yakitori197.github.io/yolab-sales-dashboard/>。

## 聯絡 · Contact

隱私相關問題請在 GitHub Issues 提出。請勿在 Issue 中附上真實的銷售資料。
