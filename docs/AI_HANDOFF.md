# AI 交接 · yolab-sales-dashboard

更新：2026-12-08（Claude Code）

## 目標
瀏覽器端中小企業營運報表儀表板，與 yolab-excel-auditor 組成「資料健檢 → 報表」。提案與 UI 都已獲使用者確認。

## 狀態：已 push、CI 通過、Pages 已上線
- Repo：https://github.com/Yakitori197/yolab-sales-dashboard （public，使用者建立；經授權 push `main` `e29726e`）
- 第一次 CI（run 48000271330）：Ubuntu／Windows × Node 22／24 四個 job 全部 success。
- Pages：https://yakitori197.github.io/yolab-sales-dashboard/（Source = GitHub Actions；deploy run 48001280442 全部 success，線上已用瀏覽器確認示範資料可載入、只有同網域請求、console 無錯誤）
- **之後每次 push、部署都要先問使用者。** 本機沒有 gh CLI。
- 驗證報告：`D:\case\GITHUB DOCS\yolab-sales-dashboard-驗證報告-2026-12-08.md`（只記錄實際執行的指令；未驗證項目列在報告中）。

## 已完成
- M0 骨架（Vite 8、React 18、TS strict、SheetJS CDN 0.20.3、build 時注入 CSP）
- M1–M2 計算核心 `src/core/`（日期、金額、解析、欄位對應、彙總、比較、報表、CSV 匯出）
- M3 示範資料 `samples/generate-samples.mjs` → `public/samples/`
- M4–M5 UI `src/ui/`（使用者已確認）
- M6 Playwright E2E `e2e/`、README 截圖 `docs/screenshots/`
- M7 `.github/workflows/ci.yml`（Ubuntu／Windows × Node 22／24）、`deploy.yml`（只能手動、需 CI 全部通過）、README（中／英）、CHANGELOG、SECURITY、PRIVACY、LICENSE

## 已知未驗證
- CI log／artifact 未逐行檢查；線上網站沒有跑完整 E2E
- npm 12 的 `--allow-remote=root` 行為

## 下一步（需使用者授權）
- 目前無待辦；後續修改照 CI → 手動 deploy 流程。
