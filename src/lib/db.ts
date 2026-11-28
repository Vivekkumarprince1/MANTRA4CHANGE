import fs from "node:fs";
import path from "node:path";
import { Pool, type PoolClient } from "pg";
import { DatabaseSync } from "node:sqlite";

export type DbDialect = "postgres" | "sqlite";

export interface DbClient {
  dialect: DbDialect;
  queryAll<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  queryOne<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T | undefined>;
  execute(sql: string, params?: unknown[]): Promise<void>;
  execScript(sql: string): Promise<void>;
  withTransaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T>;
}

const globalForDb = globalThis as unknown as {
  __m4cPgPool?: Pool;
  __m4cSqlite?: DatabaseSync;
  __m4cSchemaReady?: boolean;
  __m4cSeedPromise?: Promise<void> | null;
};

export function isPostgresConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}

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

function toPgSql(sql: string): string {
  let idx = 0;
  return sql.replace(/\?/g, () => `$${++idx}`);
}

function makePgClient(runner: Pool | PoolClient, poolForTx?: Pool): DbClient {
  return {
    dialect: "postgres",
    async queryAll<T>(sql: string, params: unknown[] = []): Promise<T[]> {
      const res = await runner.query(toPgSql(sql), params);
      return res.rows as T[];
    },
    async queryOne<T>(sql: string, params: unknown[] = []): Promise<T | undefined> {
      const res = await runner.query(toPgSql(sql), params);
      return res.rows[0] as T | undefined;
    },
    async execute(sql: string, params: unknown[] = []): Promise<void> {
      await runner.query(toPgSql(sql), params);
    },
    async execScript(sql: string): Promise<void> {
      await runner.query(sql);
    },
    async withTransaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T> {
      if (!poolForTx) {
        return fn(this);
      }
      const client = await poolForTx.connect();
      try {
        await client.query("BEGIN");
        const txClient = makePgClient(client);
        const result = await fn(txClient);
        await client.query("COMMIT");
        return result;
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      } finally {
        client.release();
      }
    },
  };
}

function getSqliteInstance(): DatabaseSync {
  if (globalForDb.__m4cSqlite) return globalForDb.__m4cSqlite;
  const dbPath = getDbPath();
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  globalForDb.__m4cSqlite = db;
  return db;
}

function makeSqliteClient(db: DatabaseSync): DbClient {
  return {
    dialect: "sqlite",
    async queryAll<T>(sql: string, params: unknown[] = []): Promise<T[]> {
      const rows = db.prepare(sql).all(...(params as Array<string | number | null>));
      return rows.map((r) => ({ ...(r as Record<string, unknown>) })) as T[];
    },
    async queryOne<T>(sql: string, params: unknown[] = []): Promise<T | undefined> {
      const row = db.prepare(sql).get(...(params as Array<string | number | null>));
      return row ? ({ ...(row as Record<string, unknown>) } as T) : undefined;
    },
    async execute(sql: string, params: unknown[] = []): Promise<void> {
      db.prepare(sql).run(...(params as Array<string | number | null>));
    },
    async execScript(sql: string): Promise<void> {
      db.exec(sql);
    },
    async withTransaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T> {
      db.exec("BEGIN TRANSACTION");
      try {
        const res = await fn(this);
        db.exec("COMMIT");
        return res;
      } catch (err) {
        db.exec("ROLLBACK");
        throw err;
      }
    },
  };
}

export function getDbClient(): DbClient {
  if (isPostgresConfigured()) {
    if (!globalForDb.__m4cPgPool) {
      globalForDb.__m4cPgPool = new Pool({
        connectionString: process.env.DATABASE_URL!.trim(),
        max: 5,
      });
    }
    return makePgClient(globalForDb.__m4cPgPool, globalForDb.__m4cPgPool);
  }
  return makeSqliteClient(getSqliteInstance());
}

export async function initSchema(client: DbClient): Promise<void> {
  const idCol =
    client.dialect === "postgres"
      ? "SERIAL PRIMARY KEY"
      : "INTEGER PRIMARY KEY AUTOINCREMENT";
  const floatType = client.dialect === "postgres" ? "DOUBLE PRECISION" : "REAL";
  const pragma =
    client.dialect === "sqlite" ? "PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;" : "";

  await client.execScript(`
    ${pragma}

    CREATE TABLE IF NOT EXISTS school_responses (
      id ${idCol},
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
      attendance_rate ${floatType} NOT NULL,
      csv_risk_status TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_school_month_dist_block
      ON school_responses (reporting_month, district, block);

    CREATE INDEX IF NOT EXISTS idx_school_code_month
      ON school_responses (school_code, reporting_month);

    CREATE TABLE IF NOT EXISTS grant_finance_lines (
      id ${idCol},
      grant_id TEXT NOT NULL,
      donor TEXT NOT NULL,
      grant_name TEXT NOT NULL,
      period_start TEXT NOT NULL,
      period_end TEXT NOT NULL,
      covered_districts TEXT NOT NULL,
      reporting_month TEXT NOT NULL,
      budget_line TEXT NOT NULL,
      approved_budget_units ${floatType} NOT NULL,
      monthly_utilized_units ${floatType} NOT NULL,
      cumulative_utilized_units ${floatType} NOT NULL,
      cumulative_utilization_rate ${floatType} NOT NULL,
      finance_note TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_grant_finance_lookup
      ON grant_finance_lines (grant_id, reporting_month);

    CREATE TABLE IF NOT EXISTS grant_performance (
      id ${idCol},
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
      pbl_completion_rate ${floatType} NOT NULL,
      schools_with_evidence INTEGER NOT NULL,
      evidence_submission_rate ${floatType} NOT NULL,
      total_enrollment INTEGER NOT NULL,
      total_attendance INTEGER NOT NULL,
      attendance_rate ${floatType} NOT NULL,
      risk_status TEXT NOT NULL,
      milestone_summary TEXT NOT NULL,
      draft_report_text TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_grant_perf_lookup
      ON grant_performance (grant_id, reporting_month);

    CREATE TABLE IF NOT EXISTS evidence_media (
      id ${idCol},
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
      linked_value ${floatType} NOT NULL
    );
  `);
}

export async function ensureSeeded(): Promise<DbClient> {
  const client = getDbClient();
  if (!globalForDb.__m4cSchemaReady) {
    await initSchema(client);
    globalForDb.__m4cSchemaReady = true;
  }

  const row = await client.queryOne<{ cnt: number | string }>(
    "SELECT COUNT(*) as cnt FROM school_responses"
  );
  const count = Number(row?.cnt ?? 0);

  if (count === 0) {
    if (!globalForDb.__m4cSeedPromise) {
      globalForDb.__m4cSeedPromise = (async () => {
        const { runSeed } = await import("./seed-core.ts");
        await runSeed();
      })().finally(() => {
        globalForDb.__m4cSeedPromise = null;
      });
    }
    await globalForDb.__m4cSeedPromise;
  }

  return client;
}

export async function closeDbPool(): Promise<void> {
  if (globalForDb.__m4cPgPool) {
    await globalForDb.__m4cPgPool.end();
    globalForDb.__m4cPgPool = undefined;
  }
}
