# 安全政策 · Security Policy

## 回報漏洞 · Reporting a vulnerability

請透過 GitHub 的 **Security → Report a vulnerability** 私下回報。
Please report privately via GitHub **Security → Report a vulnerability**.

- 請勿開公開 Issue 或 Pull Request 回報安全問題。
- 請勿附上真實或敏感資料；需要重現時，請使用虛構的合成資料。
- 請描述重現步驟、影響範圍，以及您建議的修正方向（如果有）。

## 安全設計 · Security by design

純前端、靜態部署，沒有後端、資料庫或帳號。主要考量與對策：

- **本機處理**：檔案不上傳。正式 build 的 Content-Security-Policy：`default-src 'self'; script-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'`。
- **輸入呈現**：欄名、品項、通路等使用者內容一律透過 React 的文字轉義輸出，不使用 `dangerouslySetInnerHTML`。
- **公式不執行**：XLSX 以 `cellFormula: false` 讀取，只取已計算的值；公式不會被執行。
- **CSV 公式注入防護**：匯出 CSV 時，以 `=`、`+`、`-`、`@`、Tab、CR 開頭的文字會加上 `'` 前綴（參考 OWASP CSV Injection 建議）。
- **資源上限**：檔案 20 MB、20 萬列、200 欄、32 張工作表；超過即拒絕並顯示訊息。XLSX 先檢查 ZIP 檔頭，避免改副檔名的檔案進入解析器。
- **錯誤處理**：損壞、空白、超大、格式不支援的檔案都會顯示對應訊息，原本的報表保持不變。

## 相依套件 · Dependencies

正式執行時（打包進網站）的相依：React、PapaParse、SheetJS Community Edition、IBM Plex Sans Condensed 字型（`@fontsource`，OFL-1.1）。

### SheetJS 來源 · SheetJS provenance

npm registry 上的 `xlsx` 停在 0.18.5，且有已知公告。本專案改從 **SheetJS 官方 CDN tarball** 安裝，並由 lockfile 的完整性雜湊驗證：

- 套件：`xlsx@0.20.3`（Apache-2.0）
- 來源：`https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz`
- 完整性（`package-lock.json`）：
  ```
  sha512-oLDq3jw7AcLqKWH2AhCpVTZl8mf6X2YReP+Neh0SJUzV/BdZYjth94tG5toiMB1PPrYtxOCfaoUCkvtuH+3AJA==
  ```

如果下載內容被竄改，`npm ci` 會因雜湊不符而失敗。

### 稽核 · Auditing

CI 在每次 push、PR 與手動部署前執行完整的 `npm audit`，**不設嚴重度門檻**：任何公告（包含開發工具）都會讓 CI 失敗，部署也不會執行。公告會隨時間新增，請以當次 CI 結果為準。

## 支援範圍 · Supported versions

採持續交付，安全修正只針對 `main` 的最新狀態。
