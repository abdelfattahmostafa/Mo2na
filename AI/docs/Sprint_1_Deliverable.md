# Mou'na AI Microservice — Sprint 1 Deliverable

- **Platform:** Mou'na Restaurant Management Platform (Monorepo: `Frontend/` React · `Backend/` Spring Boot · `AI/` FastAPI)
- **Sprint:** Sprint 1 — Service Foundation, Contract Discovery, Assistant Architecture & Dataset Audit
- **Ground Truth Alignment:** Logical ERD v4.2 + Software Requirements Specification (SRS)
- **Date:** December 2026

---

## Table of Contents

1. [Executive Summary & Sprint 1 Verification Status](#executive-summary--sprint-1-verification-status)
2. [Section 1 (D1): Forecast Contract-Discovery Pack & ADR-001](#section-1-d1-forecast-contract-discovery-pack--adr-001)
3. [Section 2 (D2): AI Assistant Architecture & ADR-002](#section-2-d2-ai-assistant-architecture--adr-002)
4. [Section 3 (D3): Data Dictionary & Real Dataset Audit Findings](#section-3-d3-data-dictionary--real-dataset-audit-findings)
5. [Section 4 (D4): FastAPI Service Skeleton & CI Overview](#section-4-d4-fastapi-service-skeleton--ci-overview)

---

## Executive Summary & Sprint 1 Verification Status

Sprint 1 establishes the stateless FastAPI AI microservice (`AI/`), its scoped monorepo CI pipeline, cross-team architectural contracts for demand forecasting and the V1 read-only operational assistant, and an executed empirical audit of the 1.37M-row benchmark QSR demand dataset (`AI/data/raw/qsr_demand_dataset.csv`).

### Sprint 1 Verification Scorecard

| Verification Gate | Scope / Command | Result | Verified Details |
| --- | --- | :---: | --- |
| **SC-005 Database Isolation** | `AI/app/`, `AI/tests/`, `AI/requirements.txt`, `AI/.env.example` | **PASS** | Zero database drivers (`psycopg2`, `asyncpg`, `sqlalchemy`, etc.) and zero `DATABASE_URL` fields anywhere in `AI/`. |
| **Static Linting (`ruff`)** | `ruff check .` (inside `AI/`) | **PASS** | `All checks passed!` (0 errors, 0 warnings across `app/`, `tests/`, and `notebooks/01_dataset_audit_template.ipynb`). |
| **Automated Test Suite (`pytest`)** | `pytest -v` (inside `AI/`) | **PASS** | `7 passed` in ~0.6s with **0 warnings** (`/health`, `/ready` 503, UUID4 & custom `X-Correlation-ID`, 404/422/500 error envelopes, JSON logs). |
| **Monorepo CI Workflow** | `.github/workflows/ai-ci.yml` | **PASS** | Valid YAML; triggers exclusively on `AI/**` and `.github/workflows/ai-ci.yml`; runs Python 3.11 with `working-directory: AI`. |
| **Dataset Placement & Git Hygiene** | `AI/data/raw/qsr_demand_dataset.csv` + `AI/.gitignore` | **PASS** | Raw CSV (184.6 MB) moved to `AI/data/raw/qsr_demand_dataset.csv`; `.gitkeep` tracked; `data/raw/*.csv` ignored in Git. |
| **End-to-End Dataset Audit** | `AI/notebooks/01_dataset_audit_template.ipynb` | **PASS** | Executed end-to-end with `nbclient` (`0` runtime warnings/errors); audited `1,369,500` rows × `23` columns (`2021-01-01` to `2025-12-31`). |

---

## Section 1 (D1): Forecast Contract-Discovery Pack & ADR-001

> **IMPORTANT — Contract Status:** This section is a Sprint 1 discovery pack for Backend alignment. Request and response JSON schemas are **intentionally NOT frozen in Sprint 1**; formal schema freeze is targeted for **Sprints 4–5** after offline modeling and resolution of the Open Decisions below.

### 1.1 Architectural & Domain Ground Truth

| Constraint / Rule | Specification |
| --- | --- |
| **Service Isolation (SC-005)** | FastAPI (`AI/`) has **zero database connectivity**. Spring Boot owns all PostgreSQL reads/writes and sends raw/aggregated inputs to FastAPI over HTTP. |
| **Restaurant Scope (V1)** | Single restaurant instance in V1. |
| **Operating Hours** | `12:00 PM – 12:00 AM` daily. |
| **Calendar & Timezone** | Business week runs **Saturday – Friday** (Friday–Saturday weekend); proposed timezone: `Africa/Cairo`. |
| **Order Semantics** | Persisted rows in `Order` / `OrderItem` are guaranteed **confirmed and paid**. |
| **Modeling Approach** | **CatBoost** with `MultiQuantile` loss (prediction intervals: lower / median / upper) and **Native Categoricals** (no manual target/mean encoding). |
| **Feature Ownership** | FastAPI computes all time-series features (lags, rolling statistics, calendar derivations) from raw daily series per **ADR-001**. |

### 1.2 End-to-End Forecasting Data Flow (`DAILY` & `WEEKLY`)

Both `DAILY` (next operating day) and `WEEKLY` (next business week, Saturday–Friday, `Africa/Cairo`) forecasts follow a stateless backend-orchestrated pipeline:

```text
+--------------------+          +--------------------+          +------------------------+
|  PostgreSQL (v4.2) |          |    Spring Boot     |          |   FastAPI AI Service   |
|  Order, OrderItem  |          |     (Backend)      |          |     (Stateless ML)     |
+--------------------+          +--------------------+          +------------------------+
          |                               |                                 |
          |  1. Read daily item sales,    |                                 |
          |<------------------------------|                                 |
          |     MenuItem & DailyAIContext |                                 |
          |------------------------------>|                                 |
          |                               |  2. POST forecast request       |
          |                               |     (DAILY | WEEKLY, raw daily  |
          |                               |      history, menu, context,    |
          |                               |      X-Correlation-ID)          |
          |                               |-------------------------------->|
          |                               |                                 |-- 3. Validate series &
          |                               |                                 |      28d warm-up check
          |                               |                                 |-- 4. Engineer causal lags,
          |                               |                                 |      rolling & calendar
          |                               |                                 |-- 5. CatBoost MultiQuantile
          |                               |  6. Return median + intervals   |      inference (lower/p50/upper)
          |                               |     + item status + model_ver   |
          |                               |<--------------------------------|
          |  7. Persist Forecast header   |                                 |
          |<------------------------------|                                 |
          |     & ForecastResult rows     |                                 |
```

1. **Trigger & Horizon Resolution (Spring Boot):**
   - **`DAILY`:** Triggered for the next operating day (`TargetStartDate = TargetEndDate = tomorrow` in `Africa/Cairo`).
   - **`WEEKLY`:** Triggered for the next 7-day business week (`Saturday – Friday` in `Africa/Cairo`; rolling vs. calendar boundary tracked in Open Decision #4).
2. **Data Extraction (Spring Boot → PostgreSQL):** Aggregates confirmed/paid `Order` + `OrderItem` quantities by business date and `MenuItemID`, and fetches `MenuItem` metadata plus `DailyAIContext` rows for both the historical lookback window and target horizon.
3. **Inference Call (Spring Boot → FastAPI):** Sends the raw payload with `X-Correlation-ID`.
4. **Feature Engineering & Inference (FastAPI):** Reindexes onto a daily calendar grid, computes causal lags/rolling features, flags items below the warm-up threshold as `insufficient_history`, and executes CatBoost `MultiQuantile` inference.
5. **Persistence (Spring Boot → PostgreSQL):** Writes `Forecast` (`ForecastID`, `CreatedBy`, `ForecastType`, `Status`, `TargetStartDate`, `TargetEndDate`, `ExecutedAt`, plus proposed `ModelVersion`) and `ForecastResult` (`ForecastResultID`, `ForecastID`, `MenuItemID`, `PredictedQuantity`, plus proposed `LowerBound`, `UpperBound`, `Status`).

### 1.3 Source-to-Input Mapping (ERD v4.2 → FastAPI)

| ERD v4.2 Entity | ERD v4.2 Columns | Spring Boot Aggregation / Transform | Draft FastAPI Input Field | Notes |
| --- | --- | --- | --- | --- |
| `Order` + `OrderItem` | `OrderDateTime`, `MenuItemID`, `Quantity`, `UnitPriceSnapshot` | Group by `Africa/Cairo` business date & `MenuItemID`; sum `Quantity` | `sales_history[]`: `{ date, menu_item_id, quantity_sold, avg_unit_price }` | Persisted rows are confirmed + paid. |
| `MenuItem` (`MenuCategory`) | `MenuItemID`, `CategoryID`, `SellingPrice`, `IsPromotion` | Current catalog snapshot for active menu items | `menu_items[]`: `{ menu_item_id, category_id, selling_price, is_promotion }` | `CategoryID` used as CatBoost Native Categorical. `IsPromotion` is current-state boolean only. |
| `DailyAIContext` | `FeatureDate`, `DayOfWeek`, `DayOfWeekNum`, `IsWeekend`, `Month`, `Year`, `IsHoliday`, `HolidayName`, `WeatherCondition`, `AvgTempF`, `IsSpecialEvent`, `SpecialEventName` | Rows covering lookback window + target forecast dates | `daily_context[]` (1:1 field mapping) | `WeatherCondition` ∈ `{RAIN, SNOW, NONE}`. `AvgTempF` is nullable. **No `precip_inches` column exists.** |
| Request Metadata | Job / API trigger context | Set by scheduler or user action | `forecast_type` (`DAILY` \| `WEEKLY`), `target_start_date`, `target_end_date`, `timezone` | Traced via `X-Correlation-ID` header. |

### 1.4 Open Decisions for Backend Alignment

| # | Decision Topic | Options / Proposed Change | Impact | Owner | Status |
| :---: | --- | --- | --- | --- | :---: |
| **1** | **History Lookback Window** | **91 days** (~13 weeks; lightweight payload, captures weekly/monthly seasonality) vs. **365 days** (captures annual/Ramadan/holiday seasonality, larger payload). | Determines SQL query window, HTTP payload size, and availability of long-horizon seasonal features. | AI + Backend | `OPEN` / `TBD` |
| **2** | **ERD v4.2 Schema Additions** | Add `ModelVersion` on `Forecast`; add `LowerBound`, `UpperBound`, and `Status` (`ok` \| `insufficient_history`) on `ForecastResult`. | Required to store CatBoost `MultiQuantile` intervals, model lineage, and cold-start item statuses. | Backend + AI | `OPEN` / `TBD` |
| **3** | **Handling `AvgTempF = NULL`** | Pass `null` through to FastAPI (CatBoost handles `NaN` floats natively) vs. deterministic seasonal/forward imputation. | Note: Benchmark CSV has `0%` nulls in `avg_temp_f`, whereas ERD v4.2 `AvgTempF` is nullable in production. | AI + Backend | `OPEN` / `TBD` |
| **4** | **`WEEKLY` Target Window Definition** | **Next 7 rolling days** (`tomorrow .. +7d`) vs. **Next Saturday–Friday calendar week** (`Africa/Cairo`). | Governs scheduler timing, `TargetStartDate`/`TargetEndDate` semantics, and UI presentation. | Product + Backend + AI | `OPEN` / `TBD` |
| **5** | **Historical Promotion Limitation** | `MenuItem.IsPromotion` is a current-state boolean with no daily historical promo table. Exclude `IsPromotion` from V1 historical features vs. add promo history log later. | Joining current `IsPromotion` onto historical sales dates causes train–serving leakage/mismatch. | AI + Backend | `OPEN` / `TBD` |

### 1.5 ADR-001: Feature Engineering Ownership in the AI Microservice

- **Status:** Accepted · **Date:** Sprint 1 · **Deciders:** AI Engineering, Backend Engineering

#### Context
Spring Boot owns PostgreSQL (**SC-005**), while CatBoost `MultiQuantile` forecasting requires causal time-series transformations (`lag_1..lag_28`, trailing rolling means/standard deviations, same-day-of-week rolling averages, and `Africa/Cairo` calendar derivations). Computing window functions in Backend SQL/Java versus Python in `AI/` would duplicate logic across training and serving.

#### Decision
**FastAPI (`AI/`) owns 100% of time-series feature engineering** from raw daily item history, `MenuItem` metadata, and `DailyAIContext` payloads sent by Spring Boot. Spring Boot executes simple daily `GROUP BY` aggregations and persists returned predictions.

#### Consequences
- **Positive:** Guarantees **zero train–serving skew** (offline training and online inference share one Python pipeline); decouples ML feature iterations from Spring Boot releases; keeps backend SQL queries simple; preserves native categorical handling in CatBoost.
- **Trade-offs:** Slightly larger HTTP payloads (91–365 days of daily item totals, tens to hundreds of KB for a single restaurant in V1); FastAPI assumes responsibility for calendar grid reindexing and `insufficient_history` detection.

---

## Section 2 (D2): AI Assistant Architecture & ADR-002

### 2.1 V1 Architecture & Hard Boundaries

The Mou'na V1 Operational Assistant enables staff to query live restaurant metrics and forecasts in natural language within strict security boundaries:

- **End-to-End Path:** `React Frontend -> Spring Boot Backend -> FastAPI AI Service -> LLM Provider`
- **Strictly Read-Only (V1):** Zero write/mutation tools (cannot create/modify orders, adjust stock, or mutate settings).
- **Zero Database Access (SC-005):** FastAPI never connects to PostgreSQL.
- **No RAG / Vector DB in V1:** All domain context comes from deterministic, structured read-only SQL queries mediated by Spring Boot.
- **Deterministic RBAC in Spring Boot:** Authentication and role authorization are enforced exclusively by Spring Boot—never delegated to LLM prompts or FastAPI.

```text
+--------+          +-------------------------+          +--------------------+          +--------------+
| React  |          |       Spring Boot       |          | FastAPI AI Service |          | LLM Provider |
|   UI   |          |   (JWT + RBAC + DB)     |          | (Stateless Orch.)  |          |   (External) |
+--------+          +-------------------------+          +--------------------+          +--------------+
    |  1. Chat + JWT             |                                 |                             |
    |--------------------------->|                                 |                             |
    |                            |-- 2. Auth & filter allowed      |                             |
    |                            |      read-only tool schemas     |                             |
    |                            |  3. POST /assistant/chat        |                             |
    |                            |-------------------------------->|  4. Prompt + tool schemas   |
    |                            |                                 |---------------------------->|
    |                            |                                 |  5. tool_call(name, args)   |
    |                            |  6. Return tool_call intent     |<----------------------------|
    |                            |<--------------------------------|                             |
    |                            |-- 7. Re-verify RBAC & args      |                             |
    |                            |-- 8. Run read-only SQL query    |                             |
    |                            |  9. Send sanitized tool output  |                             |
    |                            |-------------------------------->| 10. Synthesize final reply  |
    |                            |                                 |---------------------------->|
    |                            | 12. Final natural-language text | 11. Assistant answer        |
    | 13. Render response        |<--------------------------------|<----------------------------|
    |<---------------------------|                                 |                             |
```

### 2.2 Draft Role-to-Tool Matrix (V1 Read-Only Candidates)

> All candidate tools are **Read-only** and **`TBD`** pending Backend/Product schema sign-off.

| Candidate Tool | Mode | Status | Owner | Manager | Cashier | Storekeeper | Draft Capability |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | --- |
| `get_sales_summary` | Read-only | `TBD` | Allow | Allow | Deny | Deny | Aggregated revenue, order counts, and top-selling items over a date window. |
| `get_low_stock_items` | Read-only | `TBD` | Allow | Allow | Deny | Allow | Inventory ingredients/items at or below reorder threshold. |
| `get_expiring_batches` | Read-only | `TBD` | Allow | Allow | Deny | Allow | Stock batches expiring within a requested horizon (days). |
| `get_latest_forecast` | Read-only | `TBD` | Allow | Allow | Deny | Allow | Latest persisted `DAILY` or `WEEKLY` item demand forecast (`ForecastResult`). |
| `get_order_history` | Read-only | `TBD` | **CONFLICT** | Allow | Allow (scope `TBD`) | Deny | Individual confirmed/paid `Order` and `OrderItem` records. |

> **WARNING — Unresolved Specification Conflict (SRS vs. ERD v4.2):**
> The SRS and Logical ERD v4.2 conflict on whether the **`Owner`** role has permission to view individual **`Order History`** records (`get_order_history`) or is restricted to aggregated financial/sales summaries (`get_sales_summary`). **Backend and Product must resolve and sign off on this RBAC rule before `get_order_history` is enabled.**

### 2.3 ADR-002: Backend-Mediated Tool Calling for the AI Assistant

- **Status:** Accepted · **Date:** Sprint 1 · **Deciders:** AI Engineering, Backend Engineering

#### Context
Answering live operational questions across four staff roles (`Owner`, `Manager`, `Cashier`, `Storekeeper`) requires querying PostgreSQL while upholding **SC-005** (zero DB connectivity in `AI/`) and defending against prompt-injection attacks attempting unauthorized data access.

#### Decision
Adopt **Backend-mediated tool calling**: FastAPI/LLM returns structured tool-call intents (`tool_name`, `arguments`) to Spring Boot without executing any data queries. Spring Boot re-validates the authenticated user's RBAC permissions against `tool_name`, validates `arguments`, executes the read-only PostgreSQL query, and returns sanitized JSON results to FastAPI for final natural-language synthesis.

#### Consequences
- **Positive:** Preserves strict SC-005 database isolation; prevents prompt-injection privilege escalation at the Spring Boot security boundary; centralizes audit logging, row limits, and query timeouts in Backend; structurally guarantees read-only behavior in V1.
- **Trade-offs:** Adds an HTTP round-trip between Spring Boot and FastAPI per tool invocation, mitigated by enforcing a bounded maximum tool-call iteration limit (e.g., max 3–5 steps) and strict request timeouts.

### 2.4 Preliminary LLM Provider Comparison (Non-Final)

> **NOTE — Subject to Sprint 4 Benchmarking:** Provider choice is **non-final** in Sprint 1 and will be selected in Sprint 4 based on empirical tool-calling accuracy, Arabic/English bilingual quality, latency, and cost benchmarks.

| Dimension | Google Gemini (e.g., Gemini 2.5 Flash) | Groq (Hosted Llama / Open-Weights) | OpenAI (e.g., GPT-4o mini / GPT-4.1 mini) |
| --- | --- | --- | --- |
| **Cost** | Very low token cost; generous dev/academic tier for prototyping. | Ultra-low token cost; economical for short operational turns. | Moderate, predictable mini-tier token pricing. |
| **Latency** | Low–moderate TTFT; fast token throughput on Flash models. | Lowest latency (ultra-fast LPU token generation). | Low–moderate latency; consistent global SLA. |
| **Tool-Calling Reliability** | Strong native function-calling and strict JSON schema adherence. | Good on 70B+ models; requires validation on nested/multi-arg schemas. | High reliability for multi-step structured tool calls. |
| **Privacy & Data Handling** | Paid tier excludes prompts from training; configurable retention. | API prompts not used for training by default; verify ZDR policy. | API prompts excluded from training by default; ZDR eligible. |
| **Sprint 4 Benchmark Focus** | Arabic/English bilingual quality + schema fidelity. | Edge-case tool argument accuracy + Arabic fluency. | Accuracy-per-dollar baseline vs. Gemini and Groq. |

---

## Section 3 (D3): Data Dictionary & Real Dataset Audit Findings

### 3.1 Raw Column Mapping Table (`qsr_demand_dataset.csv` → Logical ERD v4.2)

All **23 columns** inspected in `AI/data/raw/qsr_demand_dataset.csv` map to Mou'na Logical ERD v4.2 as follows:

| # | Dataset Column | Observed Dtype | ERD v4.2 Source | V1 Status | Production Parity & Modeling Notes |
| :---: | --- | --- | --- | :---: | --- |
| 1 | `date` | `datetime64` (`YYYY-MM-DD`) | `DailyAIContext.FeatureDate` / `DATE(Order.OrderDateTime)` | `Included` | Primary daily index (`Africa/Cairo`, operating hours 12:00 PM–12:00 AM). |
| 2 | `restaurant_id` | `string` (`R01`–`R15`) | `None` (V1 is single restaurant) | `Derived/Internal` | Series grouping key during multi-store offline training; constant/omitted in V1 serving. |
| 3 | `restaurant_name` | `string` (15 names) | `None` | `Excluded` | Descriptive US benchmark store name; not used in training or V1 serving. |
| 4 | `city` | `string` (14 US cities) | `None` | `Excluded` | Multi-store benchmark geography; V1 serves a single restaurant. |
| 5 | `state` | `string` (9 US states) | `None` | `Excluded` | Multi-store benchmark geography; V1 serves a single restaurant. |
| 6 | `menu_item_id` | `string` (`M01`–`M50`) | `MenuItem.MenuItemID` / `OrderItem.MenuItemID` | `Included` | Item identifier; passed to CatBoost as a **Native Categorical**. |
| 7 | `menu_item_name` | `string` (50 names) | `MenuItem.ItemName` | `Excluded` | Redundant human label (`menu_item_id` uniquely identifies items). |
| 8 | `category` | `string` (8 categories) | `MenuItem.CategoryID` (`MenuCategory`) | `Included` | Menu category; passed to CatBoost as a **Native Categorical**. |
| 9 | `unit_price` | `float64` (`$1.49–$12.49`) | `OrderItem.UnitPriceSnapshot` / `MenuItem.SellingPrice` | `Included` | Historical orders use `UnitPriceSnapshot`; future horizon uses `MenuItem.SellingPrice`. |
| 10 | `quantity` | `float64` (`0–1,050`, 0.40% `NaN`) | `SUM(OrderItem.Quantity)` | `Included` | **Target variable.** Integer-valued where present; `float64` due to `5,475` `NaN` rows. |
| 11 | `day_of_week` | `string` (`Monday`–`Sunday`) | `DailyAIContext.DayOfWeek` | `Derived/Internal` | Recomputed deterministically from `date` in FastAPI. |
| 12 | `day_of_week_num` | `int64` (`0=Mon .. 6=Sun` in CSV) | `DailyAIContext.DayOfWeekNum` | `Included` | **Must remap** from ISO `Mon=0..Sun=6` to Mou'na **Saturday–Friday** week (`Africa/Cairo`). |
| 13 | `is_weekend` | `int64` (`1` on Sat/Sun in CSV) | `DailyAIContext.IsWeekend` | `Included` | **Must remap** from Western Sat/Sun (`5,6`) to Egypt **Friday–Saturday** weekend. |
| 14 | `month` | `int64` (`1–12`) | `DailyAIContext.Month` | `Included` | Calendar month (`1–12`); also supports cyclical sin/cos transforms. |
| 15 | `year` | `int64` (`2021–2025`) | `DailyAIContext.Year` | `Excluded` | Excluded as a raw tree feature to prevent out-of-range extrapolation on future years. |
| 16 | `avg_temp_f` | `float64` (`0.5–84.8`, 0% `NaN` in CSV) | `DailyAIContext.AvgTempF` | `Included` | **Nullable in ERD v4.2**, though `0%` null in CSV; test `NaN` resilience explicitly. |
| 17 | `precip_inches` | `float64` | `None` | `Excluded` | **Strictly excluded.** No `precip_inches` column exists in ERD v4.2 `DailyAIContext`. |
| 18 | `precip_type` | `string` (`None`, `Rain`, `Snow`) | `DailyAIContext.WeatherCondition` | `Included` | Normalize `.upper()` → `{NONE, RAIN, SNOW}`. Must load with `keep_default_na=False` so `"None"` is not misread as `NaN`. |
| 19 | `is_holiday` | `int64` (`0`/`1`) | `DailyAIContext.IsHoliday` | `Included` | Binary holiday flag (`47,250` holiday rows = `3.45%`). |
| 20 | `holiday_name` | `string` (96.55% `<NA>`, 16 values) | `DailyAIContext.HolidayName` | `Derived/Internal` | Sparse nullable string; load with explicit `"string"` dtype to prevent `DtypeWarning`. |
| 21 | `is_special_event` | `int64` (`0`/`1`) | `DailyAIContext.IsSpecialEvent` | `Included` | Binary special event flag (`47,250` event rows = `3.45%`). |
| 22 | `special_event_name` | `string` (96.55% `<NA>`, 58 values) | `DailyAIContext.SpecialEventName` | `Derived/Internal` | Sparse nullable string; load with explicit `"string"` dtype to prevent `DtypeWarning`. |
| 23 | `is_promotion` | `int64` (`0`/`1`, `1.14%` `1`s) | `MenuItem.IsPromotion` | `Excluded` (V1 `TBD`) | Dynamic daily flag in CSV (`15,582` rows), but static current-state boolean in ERD v4.2 (Open Decision #5). |

### 3.2 Real Dataset Audit Results (`AI/data/raw/qsr_demand_dataset.csv`)

Executed via `AI/notebooks/01_dataset_audit_template.ipynb` against the full `184,592,447`-byte dataset:

| Audit Dimension | Verified Metric / Output | Status & Engineering Action |
| --- | --- | --- |
| **Dataset Dimensions** | **1,369,500 rows × 23 columns** (`15` restaurants `R01–R15` × `50` items `M01–M50` = `750` series × `1,826` days) | **PASS** — Complete dense panel across 8 categories (`Burgers`, `Sides`, `Drinks`, `Breakfast`, `Chicken`, `Desserts`, `Combos`, `Specials`). |
| **Date Range & Continuity** | **`2021-01-01` → `2025-12-31`** (`1,826` expected = `1,826` observed days; `0` global or per-series date gaps; `0` series `< 28` days) | **PASS** — Benchmark grid is contiguous; FastAPI must still reindex production SQL payloads onto `freq="D"` before `.shift()`. |
| **Primary Key Uniqueness** | **`0` duplicate keys** on `(restaurant_id, menu_item_id, date)` | **PASS** — Strict composite key integrity confirmed. |
| **Missing Values (`NaN` / `<NA>`)** | `quantity`: **`5,475` nulls (`0.40%`)** (`365` per restaurant across `1,746` dates)<br>`holiday_name`: **`1,322,250` `<NA>` (`96.55%`)**<br>`special_event_name`: **`1,322,250` `<NA>` (`96.55%`)**<br>All other 20 columns: **`0` nulls (`0.00%`)** | **WARN** — `quantity` nulls represent missing observations (distinct from the `29,043` true zeros) and must **never** be filled via `bfill()` or blind `0`-fill. Also note default `pd.read_csv()` without `keep_default_na=False` falsely turns `904,350` `"None"` strings in `precip_type` into `NaN`. |
| **Target (`quantity`) Sanity** | Negatives: **`0`** · Non-integers: **`0`** · Non-finite: **`0`**<br>Zero-sales (`quantity == 0`): **`29,043` rows (`2.12%`)**<br>Mean / Std: **`25.38` / `17.36`**<br>Quantiles: `p01=0`, `p05=8`, `p25=15`, **`p50=21`**, `p75=32`, `p95=56`, `p99=86`, `p99.9=149`, **`max=1,050`**<br>Extreme upper outliers (`> 83.0`): **`15,718` rows (`1.15%`)** | **PASS / INFO** — Right-skewed demand with holiday/summer beverage spikes (peak `1,050` on `Soft Drink Regular`). Zero-sales concentrated in `Breakfast` (`8,932`) and `Sides` (`6,697`). Validates choice of quantile loss (`MultiQuantile`) over MSE. |
| **Price Stability & Promotions** | `unit_price` range: **`$1.49` – `$12.49`** (`25` unique prices, `0` non-positive rows)<br>Series changing price (2021–2025): **`0 / 750` (`0.00%`)**<br>`is_promotion == 1`: **`15,582` rows (`1.14%`)** | **WARN (Parity)** — Prices are static per item in the CSV; promotions occur dynamically (`1.14%`), whereas ERD v4.2 `MenuItem.IsPromotion` has no historical log. |
| **ERD v4.2 Parity Gaps** | 1. Excluded columns present: `precip_inches`, `restaurant_name`, `city`, `state`, `menu_item_name`, `year`<br>2. `precip_type` counts: `None=904,350` (`66.0%`), `Rain=348,700` (`25.5%`), `Snow=116,450` (`8.5%`)<br>3. CSV weekend = `Sat/Sun` (`Mon=0..Sun=6`) vs. Mou'na `Fri/Sat` (`Sat–Fri` week)<br>4. `avg_temp_f` has `0` nulls (`0.5°F–84.8°F`) vs. nullable `AvgTempF` in ERD v4.2 | **ACTION (Sprint 2)** — Drop the 6 excluded columns; map `precip_type.upper()` → `WeatherCondition`; recompute `day_of_week_num` & `is_weekend` from `date` per calendar locale; inject synthetic `avg_temp_f` `NaN` tests during validation. |

### 3.3 Planned Engineered Features (Sprint 2–3 Scope)

1. **Native Categoricals (No Manual Target/Mean Encoding):** `menu_item_id`, `category`, and normalized `weather_condition` (`NONE`/`RAIN`/`SNOW`) passed directly to CatBoost's ordered target statistics.
2. **Calendar Features (No Raw `year`):** Recomputed `day_of_week_num`, `is_weekend` (aligned to `Africa/Cairo` Sat–Fri week in production), `month`, `day_of_month`, `is_holiday`, `is_special_event`, and cyclical encodings (`dow_sin`/`cos`, `month_sin`/`cos`).
3. **Causal Lags & SDOW Lags (No Duplicate Aliases):** Per-series daily lags `lag_1`, `lag_2`, `lag_3`, `lag_7`, `lag_14`, `lag_21`, `lag_28` (where `7/14/21/28` directly capture 1–4 week Same-Day-of-Week demand without duplicate column aliases).
4. **Causal Rolling Statistics (Strictly Inside `groupby` After `shift(1)`):** Trailing `rmean_7`, `rmean_14`, `rmean_28`, `rstd_7`, `rstd_14`, `rstd_28`, and 4-week same-day-of-week rolling mean `sdow_rmean_4` computed exclusively on `quantity.shift(1)` per series.
5. **Prediction Intervals (`MultiQuantile`) & Warm-up Period Policy:** CatBoost trained with `MultiQuantile:alpha=0.1,0.5,0.9` (lower / median / upper). The initial `W = 28` warm-up days per series are dropped during training (never backfilled), and items with `< 28` days of history at serving time return `status = "insufficient_history"`.

### 3.4 Data Quality & Leakage Guardrails

- **Zero `bfill()` Policy:** Backward filling (`bfill()`) and centered windows (`center=True`) are strictly prohibited on target and lag features.
- **Missing (`NaN`) vs. Zero (`0`) Separation:** Keep the `5,475` missing `quantity` observations (`NaN`) distinct from the `29,043` true zero-sales observations (`0.0`); drop rows with `NaN` targets from supervised loss calculation while using `min_periods` on shifted rolling statistics so single missing days do not poison an entire 28-day window.
- **Contiguous Daily Grid Reindexing:** Always reindex incoming production `(menu_item_id, date)` series onto a contiguous daily `DatetimeIndex` (`freq="D"`) prior to `.shift()` or `.rolling()`.
- **Chronological Validation Only:** Use expanding/rolling-origin time splits (e.g., 2021–2024 train, 2025 validation/test folds); random shuffling is forbidden.
- **Automated Zero-Leakage Unit Test:** Sprint 2 `pytest` suite must mutate `quantity` at `t..t+k` and verify bit-for-bit equality of all features at dates `<= t`.

---

## Section 4 (D4): FastAPI Service Skeleton & CI Overview

### 4.1 Directory Layout (`AI/`)

```text
AI/
├── app/
│   ├── main.py                  # create_app() factory & ASGI entrypoint
│   ├── api/routes_health.py     # GET /health (200) and GET /ready (503)
│   ├── core/
│   │   ├── config.py            # pydantic-settings (zero DB fields, SC-005)
│   │   ├── logging.py           # UTC JSON formatter with correlation_id
│   │   └── errors.py            # Unified 422 / HTTPException / 500 error envelope
│   ├── middleware/
│   │   └── correlation.py       # Pure ASGI X-Correlation-ID propagation
│   └── ml/                      # Forecasting & inference package (Sprint 2-3)
├── data/raw/                    # .gitkeep tracked; *.csv gitignored (qsr_demand_dataset.csv)
├── docs/                        # Sprint_1_Deliverable.md & Sprint_1_Deliverable.pdf
├── notebooks/                   # 01_dataset_audit_template.ipynb (executed)
├── tests/test_health.py         # 7 pytest integration & unit tests
├── .env.example                 # Non-secret runtime config template
├── .gitignore                   # Ignores .venv/, caches, .env, data/raw/*.csv
├── pyproject.toml               # ruff (py311, line-length 100) & pytest config
├── requirements.txt             # Pinned FastAPI, Uvicorn, Pydantic, Pytest, HTTPX, Ruff
└── README.md                    # Local setup, run, lint, and test guide
```

### 4.2 Core Service Components & Endpoints

| Component | Implementation Summary |
| --- | --- |
| **Configuration (`app/core/config.py`)** | `pydantic-settings` `Settings` with `APP_NAME="Mou'na AI Service"`, `APP_ENV="development"`, `LOG_LEVEL="INFO"`, `MODEL_ARTIFACT_PATH=""`. Zero database settings (**SC-005**). |
| **Correlation Middleware (`app/middleware/correlation.py`)** | Pure ASGI middleware reading incoming `X-Correlation-ID` or generating a UUID4; binds `request.state.correlation_id` and `correlation_id_ctx` (`ContextVar`), and injects `X-Correlation-ID` into every HTTP response. |
| **Structured Logging (`app/core/logging.py`)** | `JsonFormatter` outputting single-line UTC JSON records with `timestamp`, `level`, `message`, and `correlation_id` (plus `exception` stack trace on errors). |
| **Unified Error Envelope (`app/core/errors.py`)** | Registers handlers for `RequestValidationError` (`422`), `StarletteHTTPException` (`4xx`/`5xx`), and unhandled `Exception` (`500`), returning `{"error_code", "message", "correlation_id", "details"}` with `X-Correlation-ID` header guaranteed even on `500` crashes. |
| **Liveness Probe (`GET /health`)** | Returns `200 OK` with `{"status": "ok", "service": "mouna-ai"}`. |
| **Readiness Probe (`GET /ready`)** | Returns `503 Service Unavailable` with `{"status": "not_ready", "reason": "forecast_model_not_loaded"}` until the CatBoost model artifact is wired in Sprint 3. |
| **Scoped Monorepo CI (`.github/workflows/ai-ci.yml`)** | Runs on Ubuntu (`python-version: "3.11"`, `working-directory: AI`) strictly when `AI/**` or `.github/workflows/ai-ci.yml` changes; executes `pip install -r requirements.txt`, `ruff check .`, and `pytest -v`. |
