# Mantra4Change — PBL Program Intelligence & Grant Reporting Assistant

A full-stack Next.js (App Router) + TypeScript + SQLite application built for the Mantra4Change Lead Full-Stack Product Developer Assessment. It converts three months of synthetic Project-Based Learning (PBL) school implementation CSVs and grant reporting evidence into deterministic program intelligence, leadership review preparation, actionable follow-up items, and grounded grant report sections.

> **Synthetic Data Notice:** All school names, synthetic school codes (`SYN-*`), geography labels (`District *`, `Block *`), finance units, writeups, and media assets in this repository are synthetic assessment data and must not be treated as real monitoring, donor, or field records.

---

## 1. Quick Setup & Running Locally

### Prerequisites
- **Node.js ≥ 22.5** (uses Node's built-in `node:sqlite` `DatabaseSync` — tested on Node `v26.7.0`, zero native addon build issues)
- **pnpm** (or npm)

### Installation & Database Seed
```bash
# 1. Install dependencies
pnpm install

# 2. (Optional) Configure environment variables
cp .env.example .env

# 3. Import & normalize all PBL + Grant CSVs into SQLite (./data/pbl_intelligence.db)
pnpm seed

# 4. Run unit & data-reconciliation tests
pnpm test

# 5. Start development server
pnpm dev
```
Open [http://localhost:3000](http://localhost:3000).

### Production Build Check
```bash
pnpm typecheck && pnpm build && pnpm start
```

---

## 2. Architecture & Data Flow

The application follows the strict separation principle required for trustworthy program analytics:

```text
Raw Monthly CSVs (6,900 rows) + Grant CSVs (Finance, Performance, Media Index)
  │
  ▼  scripts/seed.ts (normalized ingestion + derived validation)
SQLite Database (./data/pbl_intelligence.db)
  │  ├── school_responses
  │  ├── grant_finance_lines
  │  ├── grant_performance
  │  ├── evidence_media
  │  └── recommended_actions
  │
  ▼  src/lib/analytics.ts · src/lib/risk.ts · src/lib/grant.ts
Deterministic Program Intelligence Layer (100% code, zero AI dependency)
  │  ├── Filtered KPI aggregations + MoM movements
  │  ├── Code-based Risk & Gap Engine + human-readable explanations
  │  ├── District/Block rankings & Grade/Subject slices
  │  ├── Live Grant-to-Primary CSV reconciliation
  │  └── Gap-linked Recommended Actions (Tier 3)
  │
  ▼  src/lib/narrative.ts (structured insights -> narrative)
Narrative & Traceability Layer
  ├── Optional Gemini LLM mode (GEMINI_API_KEY, receives ONLY structured JSON facts)
  ├── Grounding & citation validator
  └── Zero-hallucination Deterministic Fallback (works with AI disabled)
```

---

## 3. Data Model

Normalized into 5 SQLite tables via [`src/lib/db.ts`](src/lib/db.ts) and [`scripts/seed.ts`](scripts/seed.ts):

1. **`school_responses`** (6,900 rows: 2,300 schools × 3 months `2025-07`, `2025-08`, `2025-09`):
   - Identity & geography: `reporting_month`, `school_name`, `school_code`, `district`, `block`
   - Implementation flags: `pbl_conducted`, `evidence_submitted`, `classes_conducted_raw`, `conducted_class_6`, `conducted_class_7`, `conducted_class_8`, `subject_taught`
   - Class/subject attendance: `c{6,7,8}_enrollment`, `c{6,7,8}_sci_attendance`, `c{6,7,8}_math_attendance`
   - Derived totals: `total_enrollment`, `total_attendance`, `attendance_rate`, `csv_risk_status`
2. **`grant_finance_lines`** (45 rows across `GRANT_AA_2025`, `GRANT_BB_2025`, `GRANT_CC_2025`):
   - Monthly & cumulative unit utilization across 5 budget lines per grant/month.
3. **`grant_performance`** (9 rows):
   - Grant completion, evidence, attendance, report due dates/status, milestones, and baseline draft text.
4. **`evidence_media`** (9 rows):
   - Linked synthetic project photos, student recognition illustrations, and synthetic news clippings served from `public/evidence/`.
5. **`recommended_actions`**:
   - Persisted gap-linked action items whose status (`Open`, `In Progress`, `Resolved`) updates via `PATCH /api/actions`.

---

## 4. Metric Calculations, Risk Rules & Documented Assumptions

### Core Calculations
- **Participation %**: `participating_schools / total_schools`
- **Evidence Submission %**: `schools_with_evidence_and_pbl / total_schools`
- **Attendance % (Science & Math combined)**: `total_attendance / (2 × total_enrollment)` — because each enrolled student has two expected PBL sessions (Science and Math). When filtering to a single subject (`Science` or `Math`), the denominator cleanly adjusts to `1 × total_enrollment`.
- **Month-over-Month (MoM) Movement**: `current_month_rate - previous_month_rate` in percentage points (`pp`). When `All 3 Months` is selected, MoM compares `2025-09` vs `2025-07` baseline.

### Deterministic Risk Thresholds (`src/lib/risk.ts`)
| Risk Band | Threshold |
| :--- | :--- |
| **On Track** | `>= 75.0%` |
| **Behind** | `60.0% to < 75.0%` |
| **At Risk** | `35.0% to < 60.0%` |
| **Critical** | `< 35.0%` |

### Documented Assumptions (Ambiguous Survey Fields)
1. **Composite Geography & Grant Risk**: Computed as the **worst tier** across `Participation %`, `Evidence Submission %`, and `Attendance %`. This aligns with `02_Grant_Performance_and_Report_Material.csv` (for example, `GRANT_AA_2025` in `2025-09` has `93.5%` completion and `78.8%` evidence, but `59.5%` attendance, producing `At Risk`).
2. **School-Level Risk**: Matches the CSV's `Derived: Risk status` column based on each school's overall attendance rate (`0` mismatches across all 6,900 rows).
3. **Cross-Class/Subject Survey Noise**: Some school survey rows report teaching only `Science` or only `Classes 7 and 8` while still containing non-zero attendance numbers in Math or Class 6 columns. When a user filters by `Grade` or `Subject`, both participation flags (`conducted_class_*`, `subject_taught`) and enrollment/attendance columns are scoped to that exact slice so KPIs remain internally consistent.
4. **Priority Follow-Up Ranking**: Geographies are ranked by a deterministic composite priority score combining risk severity tier (`Critical > At Risk > Behind > On Track`) and weighted deficits across attendance, evidence, and participation.

---

## 5. AI Integration & Guardrails

- **Runtime Flow**: `Deterministic SQLite Queries → Structured Facts JSON → Narrative Generator → Citation Validator`
- **No Raw CSVs to LLM**: If `GEMINI_API_KEY` is configured, only the summarized structured facts JSON and selected evidence metadata are sent to Google Gemini (`GEMINI_MODEL`, default `gemini-4-hydrogen`).
- **AI-Disabled Guardrail**: Setting `DISABLE_AI_NARRATIVE=true` (or clicking the **AI Disabled / 100% Deterministic** toggle in the app header) forces the rule-based narrative engine. All dashboard KPIs, MoM trends, risk classifications, grant fact panels, primary CSV reconciliations, and report narratives continue to function without external AI calls.
- **Traceability**: Every generated narrative includes a **Source Facts & Citation Traceability** panel showing the exact computed metrics, data sources, and cited evidence IDs.

---

## 6. Features Implemented Across Tiers

- **Tier 1 (All 5 Must-Haves)**:
  - Interactive Program Review Filters (`Month`, `District`, `Block`, `Grade`, `Subject`)
  - Monthly Review Dashboard (KPI cards, MoM deltas, 3-month SVG trend chart with threshold lines)
  - District & Block Performance Explorer (top performers vs priority follow-up + click-to-drill-down)
  - Deterministic Risk & Gap Engine with plain-English explanations & school band distribution
  - Grant Reporting Assistant (grant/month selector, finance utilization, milestones, primary CSV reconciliation, interactive synthetic media gallery with lightbox, grounded report section)
- **Tier 2 (All 3 Enhancements)**:
  - Structured Monthly Review Summary (achievements, MoM changes, risks, priority geographies, discussion prompts)
  - Program Reporting Assistant (concise slice narrative + source facts panel)
  - Report Export (Copy Markdown, Download `.md`, and Print/Save PDF)
- **Tier 3 (Bonus)**:
  - Gap-linked Recommended Actions with Owner, Priority, Due Date, Linked Metric, and persistent SQLite status tracking.

---

## 7. Limitations & Production-Readiness Notes

- **Database**: Uses local file-backed SQLite (`node:sqlite`) for zero-friction assessment setup. For multi-user production concurrency, swap `src/lib/db.ts` to PostgreSQL/Supabase using the same normalized schema.
- **Authentication & RBAC**: No auth layer is included for the assessment demo; production deployment should enforce district/donor-scoped role access.
- **Ingestion Validation**: `scripts/seed.ts` runs synchronously in a transaction for 6,900 rows; production pipelines should add an admin CSV upload endpoint with Zod row-level validation, deduplication keys (`school_code + reporting_month`), and audit logs.
- **Future Improvements**: Cohort tracking across academic years, automated Slack/email alerts for blocks slipping into `Critical`, and server-side DOCX/PDF export templates.
