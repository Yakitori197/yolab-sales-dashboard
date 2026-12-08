# AI 交接 · yolab-sales-dashboard

更新：2026-12-08（Claude Code）

## 目標
瀏覽器端中小企業營運報表儀表板，與 yolab-excel-auditor 組成「資料健檢 → 報表」。提案已獲使用者確認；**UI 完成後須先給使用者確認，再做 E2E／CI／文件**。

## 已完成（本機 commit，未建立 GitHub repo、未 push）
- M0 骨架（Vite 8、React 18、TS strict、SheetJS CDN 0.20.3、build 時注入 CSP）
- M1 `src/core/date/civil.ts`、`src/core/normalize/{date,money}.ts`
- M2 `src/core/{parse,mapping,records,aggregate,compare,report,export}`
- M3 `samples/generate-samples.mjs` → `public/samples/`；整合測試

驗證：`npx vitest run --coverage` → 76 passed；statements 98.48%、branches 95%（M2 時量測）；`tsc --noEmit`、`eslint src` 通過；`npm install` 0 vulnerabilities。

## 下一步
1. M4–M5 UI（先載入 frontend-design skill）：匯入、欄位對應、KPI、趨勢 SVG、排行、分布、篩選、中英、主題、匯出 PNG／CSV／列印 → 交給使用者確認
2. M6 Playwright E2E 與截圖；M7 CI（Windows／Linux 矩陣、`npm audit` 不加門檻）、手動觸發 deploy、README／CHANGELOG／SECURITY／PRIVACY
3. M8 在 `D:\case\GITHUB DOCS` 寫驗證報告
- 建立 GitHub repo、push、Pages 都要先問使用者。
