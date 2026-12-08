# YoLab Sales Dashboard

[![CI](https://github.com/Yakitori197/yolab-sales-dashboard/actions/workflows/ci.yml/badge.svg)](https://github.com/Yakitori197/yolab-sales-dashboard/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

[中文](README.md) | **English**

Turn sales or order lines (CSV/XLSX) into a one-page operating report. **Files are parsed and calculated inside your browser. Nothing is uploaded and no external API is called.**

**Try it online: <https://yakitori197.github.io/yolab-sales-dashboard/>**

Built and maintained by [YoLab Software Studio](https://yakitori197.github.io/YoLab/), MIT licensed. Pairs with [YoLab Excel Auditor](https://github.com/Yakitori197/yolab-excel-auditor): check data quality there first, then build the report here.

![Operating report (light)](docs/screenshots/report-light.png)

## What it does

For small businesses without a BI system. From order lines exported by a POS, an online store or Excel, you get:

- **KPIs**: revenue (net of returns), gross profit (only with a cost column), orders and average order value, each with its change against a comparison period;
- **Trend**: daily, weekly or monthly revenue, compared with the previous period or the same period last year;
- **Item ranking**: top 10, the rest rolled up as "Others";
- **Channel / region mix**;
- **Filters**: period, channel, region, item;
- **Exports**: summary CSV, chart PNGs, print or save as PDF.

Columns are guessed automatically and can be changed one by one. Charts that need a missing column are switched off with the reason shown (no cost column, no gross profit).

Out of scope: sign-in, back end, database, AI analysis, collaboration.

## Privacy

- Files are parsed and aggregated in the browser tab and **never sent to a server**. Production builds ship a Content-Security-Policy that blocks connections to other hosts.
- No accounts, back end, database, analytics, trackers or ads.
- Data lives in memory only and **is gone after a reload**. `localStorage` holds just two UI preferences: language and theme.
- **Exports contain aggregates only**: period, filters, KPIs, per-period totals and per-item/channel/region totals. No source rows, order IDs or row numbers. Text cells starting with `=`, `+`, `-` or `@` are prefixed with `'` so spreadsheets do not run them as formulas.

See [PRIVACY.md](PRIVACY.md) and [SECURITY.md](SECURITY.md).

## Supported formats and limits

| Item | Details |
| --- | --- |
| File types | `.csv` (also `.txt`) and `.xlsx`. Not `.xls`, macro `.xlsm` or password-protected workbooks |
| Limits | 20 MB, 200,000 rows, 200 columns, 32 sheets. Larger files are refused with a message, never silently truncated |
| CSV encoding and delimiter | UTF-8 (with or without BOM), UTF-16; anything that is not valid UTF-8 is decoded as Big5. Delimiter auto-detected (`,` `;` tab `\|`) |
| Header row | The first row in the first 20 with at least two filled cells |
| Required | A date, and an amount (or quantity × unit price) |
| Optional | Quantity, item, channel, region, cost (line total or unit cost), order ID |
| Dates | `2026-12-08`, `2026/12/8`, `20261208`, `2026年12月8日`, ROC `115/12/08` and `民國115年12月8日`, `12/08/2026` (M/D vs D/M detected per column), English month names, Excel date cells and serials (1900 and 1904 systems) |
| Time zones | Timestamps with an offset (e.g. `2026-12-31T18:00:00Z`) are converted to the report time zone (default Asia/Taipei, configurable) before taking the day. Timestamps without an offset are local wall-clock times and are not shifted |
| Amounts | Thousands separators, `NT$`, `$`, `¥`, `€`, `£`, `TWD`, `元` and other symbols, full-width digits, negatives as `(1,200)` or `1200-`, European decimals `1.234,56`. No currency conversion: use one currency per file |
| Returns | Lines with a negative amount are returns; revenue is net. Their quantity and cost take the same sign |
| Orders | Distinct order IDs among positive lines when an order ID column is mapped, otherwise one per line |
| Average order value | Net revenue ÷ orders |
| Gross profit | Lines with a known cost only; when some lines lack cost, the KPI shows the covered share |

Rows with an unreadable date or amount are skipped. The "Data check" panel lists how many, why, and the first row numbers.

## Quick start

Requirements: Node.js 22.13+ on the 22.x line, or Node.js 24+; npm 10 or 11.

SheetJS is installed from the **official SheetJS CDN tarball** (`xlsx@0.20.3`, integrity hash recorded in the lockfile), not the outdated `xlsx` on the npm registry. With npm 12, the first install needs `npm ci --allow-remote=root`.

```bash
git clone https://github.com/Yakitori197/yolab-sales-dashboard.git
cd yolab-sales-dashboard
npm ci
npm run dev
```

Open the URL printed in the terminal (default `http://localhost:5173/`) and choose "Load demo data". Add `?lang=en` to the URL or use the language button for English.

```bash
npm run build      # type-check and build the static site into dist/
npm run preview    # serve dist/ locally
```

## Testing

```bash
npm run lint
npm run typecheck
npm run test:coverage   # Vitest; fails if src/core coverage drops below 90 %
npx playwright install chromium   # once, before the first E2E run (add --with-deps on Linux)
npm run build
npm run test:e2e        # Playwright, desktop 1440 px and mobile 390 px, against the production build
npm audit
```

- **Unit tests** (`src/core/__tests__/`): date parsing (time zones, DST, month/year boundaries, ROC years, Excel serials), amount normalisation (separators, currency symbols, negative returns, full-width digits), column guessing, aggregation, period comparison, CSV export (no line data, formula-injection guard), plus integration tests that run both demo files end to end.
- **E2E** (`e2e/`): demo data → KPIs checked against the same core run independently in Node; missing-column upload; period/channel/item filters; CSV, PNG and print exports; no off-origin requests and nothing kept after reload; bad-file errors; dark mode; English UI; keyboard use; no horizontal scrolling on a phone.
- `npm run screenshots` regenerates `docs/screenshots/` from the production build using demo data only.

CI ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) runs all of the above on Ubuntu and Windows with Node 22 and 24. `npm audit` has no threshold: any advisory fails CI.

## Screenshots

| Start page | File with missing columns |
| --- | --- |
| ![Start page](docs/screenshots/home.png) | ![Missing columns: gross profit and mix disabled with reasons](docs/screenshots/missing-columns.png) |

| Dark mode | Phone |
| --- | --- |
| ![Dark mode](docs/screenshots/report-dark.png) | ![Phone layout](docs/screenshots/mobile.png) |

Screenshots are captured from the production build by [`e2e/screenshots.spec.ts`](e2e/screenshots.spec.ts) using synthetic data.

## Demo data

Files in `public/samples/` are **synthetic data** for a fictional tea shop, with no real company, people or contact details. They are generated with a fixed seed by [`samples/generate-samples.mjs`](samples/generate-samples.mjs) (`npm run generate:samples`); see [samples/README.md](samples/README.md).

- `demo-sales.xlsx`: January 2025 to November 2026, every field, including returns.
- `demo-missing-columns.csv`: date, amount and item only, with mixed date and amount formats and three deliberately unreadable rows.

## Deployment

A static site; `base: './'` in `vite.config.ts` keeps asset paths relative so it works from any sub-path.

[`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) is **manual only** and runs only on `main`: it calls the full CI matrix and deploys the same verified `dist/` only after every leg passes. Live site: <https://yakitori197.github.io/yolab-sales-dashboard/>. To update it, run Actions → Deploy to GitHub Pages by hand.

## Architecture

```
src/
  core/              # Calculation core: pure functions, no React or DOM
    date/civil.ts    #   Time-zone-free calendar arithmetic
    normalize/       #   Date parsing, amount normalisation
    parse/           #   CSV/XLSX parsing (PapaParse, SheetJS; lazy-loaded by the UI)
    mapping/         #   Column guessing and feature availability
    records.ts       #   Source rows → normalised records
    aggregate.ts     #   KPIs, trend, ranking, mix
    compare.ts       #   Previous period / same period last year
    report.ts        #   Aggregate-only report
    export/csv.ts    #   Summary CSV
  ui/                # React UI, SVG charts, zh/en dictionaries, themes
e2e/                 # Playwright
samples/             # Demo data generator
public/samples/      # Demo data
```

Charts are hand-written SVG with no chart library. Every chart has a text summary (`aria-label`) and a table view, and the trend chart can be stepped with the arrow keys.

## More

[CHANGELOG.md](CHANGELOG.md), [SECURITY.md](SECURITY.md), [PRIVACY.md](PRIVACY.md), [LICENSE](LICENSE)

## License

[MIT](LICENSE) © 2026 YoLab Software Studio
