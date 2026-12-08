# 示範資料 · Demo data

所有示範檔都是**完全虛構的合成資料**（虛構茶舖「霧山茶事 Misty Hill Tea」），由 `generate-samples.mjs` 以固定亂數種子產生，不含任何真實公司、人名、地址、電話、Email 或統編。

```bash
npm run generate:samples   # 重新產生到 public/samples/
```

| 檔案 | 內容 |
| --- | --- |
| `public/samples/demo-sales.xlsx` | 2025-01 至 2026-11 的訂單明細（約 8,200 列），含所有欄位與退貨（負數） |
| `public/samples/demo-missing-columns.csv` | 只有日期、金額、品項；日期混用西元／民國／中文格式，金額混用 NT$／千分位／括號負數，並刻意放入 3 列無法讀取的資料 |
