import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { runSeed } from "./seed-core.ts";

let dbInstance: DatabaseSync | null = null;

export function getDbPath(): string {
  const configured = process.env.DATABASE_PATH;
  if (configured) {
    return path.isAbsolute(configured) ? configured : path.join(process.cwd(), configured);
  }
  if (process.env.VERCEL === "1" || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    return "/tmp/pbl_intelligence.db";
  }
  return path.join(process.cwd(), "data", "pbl_intelligence.db");
}

export function initSchema(db: DatabaseSync): void {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = NORMAL;

    CREATE TABLE IF NOT EXISTS school_responses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reporting_month TEXT NOT NULL,
      submitted_at TEXT NOT NULL,
      school_name TEXT NOT NULL,
      school_code TEXT NOT NULL,
      district TEXT NOT NULL,
      block TEXT NOT NULL,
      pbl_conducted INTEGER NOT NULL,
      evidence_submitted INTEGER NOT NULL,
      classes_conducted_raw TEXT NOT NULL,
      conducted_class_6 INTEGER NOT NULL,
      conducted_class_7 INTEGER NOT NULL,
      conducted_class_8 INTEGER NOT NULL,
      subject_taught TEXT NOT NULL,
      c6_enrollment INTEGER NOT NULL,
      c6_sci_attendance INTEGER NOT NULL,
      c6_math_attendance INTEGER NOT NULL,
      c7_enrollment INTEGER NOT NULL,
      c7_sci_attendance INTEGER NOT NULL,
      c7_math_attendance INTEGER NOT NULL,
      c8_enrollment INTEGER NOT NULL,
      c8_sci_attendance INTEGER NOT NULL,
      c8_math_attendance INTEGER NOT NULL,
      total_enrollment INTEGER NOT NULL,
      total_attendance INTEGER NOT NULL,
      attendance_rate REAL NOT NULL,
      csv_risk_status TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_school_month_dist_block
      ON school_responses (reporting_month, district, block);

    CREATE INDEX IF NOT EXISTS idx_school_code_month
      ON school_responses (school_code, reporting_month);

    CREATE TABLE IF NOT EXISTS grant_finance_lines (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      grant_id TEXT NOT NULL,
      donor TEXT NOT NULL,
      grant_name TEXT NOT NULL,
      period_start TEXT NOT NULL,
      period_end TEXT NOT NULL,
      covered_districts TEXT NOT NULL,
      reporting_month TEXT NOT NULL,
      budget_line TEXT NOT NULL,
      approved_budget_units REAL NOT NULL,
      monthly_utilized_units REAL NOT NULL,
      cumulative_utilized_units REAL NOT NULL,
      cumulative_utilization_rate REAL NOT NULL,
      finance_note TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_grant_finance_lookup
      ON grant_finance_lines (grant_id, reporting_month);

    CREATE TABLE IF NOT EXISTS grant_performance (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      grant_id TEXT NOT NULL,
      donor TEXT NOT NULL,
      grant_name TEXT NOT NULL,
      reporting_month TEXT NOT NULL,
      period_end_date TEXT NOT NULL,
      report_due_date TEXT NOT NULL,
      report_status TEXT NOT NULL,
      covered_districts TEXT NOT NULL,
      sampled_school_records INTEGER NOT NULL,
      schools_completed_pbl INTEGER NOT NULL,
      pbl_completion_rate REAL NOT NULL,
      schools_with_evidence INTEGER NOT NULL,
      evidence_submission_rate REAL NOT NULL,
      total_enrollment INTEGER NOT NULL,
      total_attendance INTEGER NOT NULL,
      attendance_rate REAL NOT NULL,
      risk_status TEXT NOT NULL,
      milestone_summary TEXT NOT NULL,
      draft_report_text TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_grant_perf_lookup
      ON grant_performance (grant_id, reporting_month);

    CREATE TABLE IF NOT EXISTS evidence_media (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      record_id TEXT NOT NULL UNIQUE,
      record_type TEXT NOT NULL,
      grant_id TEXT NOT NULL,
      donor TEXT NOT NULL,
      reporting_month TEXT NOT NULL,
      district TEXT NOT NULL,
      title TEXT NOT NULL,
      summary_or_caption TEXT NOT NULL,
      file_name TEXT NOT NULL,
      relative_path TEXT NOT NULL,
      public_url TEXT NOT NULL,
      usage_note TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS recommended_actions (
      id TEXT PRIMARY KEY,
      reporting_month TEXT NOT NULL,
      scope_type TEXT NOT NULL,
      scope_label TEXT NOT NULL,
      title TEXT NOT NULL,
      rationale TEXT NOT NULL,
      owner TEXT NOT NULL,
      priority TEXT NOT NULL,
      due_date TEXT NOT NULL,
      status TEXT NOT NULL,
      linked_metric TEXT NOT NULL,
      linked_value REAL NOT NULL
    );
  `);
}

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;
  const dbPath = getDbPath();
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  initSchema(db);
  dbInstance = db;
  return db;
}

export function ensureSeeded(): DatabaseSync {
  const db = getDb();
  const row = db.prepare("SELECT COUNT(*) as cnt FROM school_responses").get() as { cnt: number };
  if (row.cnt === 0) {
    // Auto-seed on cold start so cloning + `pnpm dev` works even before running `pnpm seed`
    runSeed();
  }
  return db;
}
