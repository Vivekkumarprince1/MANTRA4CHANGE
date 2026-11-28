import fs from "node:fs";
import path from "node:path";
import { parse } from "csv-parse/sync";
import { getDbClient, initSchema, type DbClient } from "./db.ts";

function parseBoolYesNo(value: string): number {
  return value.trim().toLowerCase() === "yes" ? 1 : 0;
}

function parseIntSafe(value: string): number {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) ? n : 0;
}

function parseFloatSafe(value: string): number {
  const n = Number.parseFloat(value);
  return Number.isFinite(n) ? n : 0;
}

function parseClassFlags(raw: string): { c6: number; c7: number; c8: number } {
  const normalized = raw.toLowerCase();
  return {
    c6: normalized.includes("6") ? 1 : 0,
    c7: normalized.includes("7") ? 1 : 0,
    c8: normalized.includes("8") ? 1 : 0,
  };
}

function readCsvRecords(filePath: string): Array<Record<string, string>> {
  const content = fs.readFileSync(filePath, "utf-8");
  return parse(content, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
  }) as Array<Record<string, string>>;
}

async function batchInsert(
  tx: DbClient,
  table: string,
  columns: string[],
  rows: Array<Array<string | number>>,
  chunkSize = 200
): Promise<void> {
  if (rows.length === 0) return;
  const colList = columns.join(", ");
  const rowPlaceholder = `(${columns.map(() => "?").join(", ")})`;

  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    const valuesSql = chunk.map(() => rowPlaceholder).join(", ");
    const flatParams = chunk.flat();
    await tx.execute(`INSERT INTO ${table} (${colList}) VALUES ${valuesSql}`, flatParams);
  }
}

export async function runSeed(): Promise<{
  dialect: string;
  schoolRows: number;
  financeRows: number;
  performanceRows: number;
  mediaRows: number;
}> {
  const client = getDbClient();
  await initSchema(client);

  const rootDir = process.cwd();
  const pblDir = path.join(rootDir, "data", "pbl_csv");
  const grantDir = path.join(rootDir, "data", "grant_csv");

  if (!fs.existsSync(pblDir) || !fs.existsSync(grantDir)) {
    throw new Error(
      `CSV source folders missing (${pblDir} or ${grantDir}). Cannot seed database.`
    );
  }

  const pblFiles = fs
    .readdirSync(pblDir)
    .filter((f) => f.endsWith(".csv"))
    .sort();

  const schoolRowsToInsert: Array<Array<string | number>> = [];
  for (const file of pblFiles) {
    const records = readCsvRecords(path.join(pblDir, file));
    for (const r of records) {
      const classesRaw =
        r["In which class/classes did you conduct the PBL project?"] ?? "Not conducted";
      const flags = parseClassFlags(classesRaw);

      const c6Enroll = parseIntSafe(
        r["Total number of students enrolled in Class 6, including all sections"]
      );
      const c6Sci = parseIntSafe(
        r[
          "Average student attendance during the Class 6 PBL Science session. If you did not teach Science in Class 6, enter 0."
        ]
      );
      const c6Math = parseIntSafe(
        r[
          "Average student attendance during the Class 6 PBL Math session. If you did not teach Math in Class 6, enter 0."
        ]
      );

      const c7Enroll = parseIntSafe(
        r["Total number of students enrolled in Class 7, including all sections"]
      );
      const c7Sci = parseIntSafe(
        r[
          "Average student attendance during the Class 7 PBL Science session. If you did not teach Science in Class 7, enter 0."
        ]
      );
      const c7Math = parseIntSafe(
        r[
          "Average student attendance during the Class 7 PBL Math session. If you did not teach Math in Class 7, enter 0."
        ]
      );

      const c8Enroll = parseIntSafe(
        r["Total number of students enrolled in Class 8, including all sections"]
      );
      const c8Sci = parseIntSafe(
        r[
          "Average student attendance during the Class 8 PBL Science session. If you did not teach Science in Class 8, enter 0."
        ]
      );
      const c8Math = parseIntSafe(
        r[
          "Average student attendance during the Class 8 PBL Math session. If you did not teach Math in Class 8, enter 0."
        ]
      );

      const totalEnrollment = c6Enroll + c7Enroll + c8Enroll;
      const totalAttendance = c6Sci + c6Math + c7Sci + c7Math + c8Sci + c8Math;
      const attendanceRate =
        totalEnrollment > 0 ? totalAttendance / (2 * totalEnrollment) : 0;

      schoolRowsToInsert.push([
        r["Reporting Month"],
        r["Timestamp"],
        r["What is the name of your school?"],
        r["What is your school's synthetic school code?"],
        r["What is the name of your district?"],
        r["Block Details"],
        parseBoolYesNo(r["Was the PBL project conducted in your school this month?"]),
        parseBoolYesNo(r["Was evidence submitted for the completed PBL project?"]),
        classesRaw,
        flags.c6,
        flags.c7,
        flags.c8,
        r["Which subject do you teach?"],
        c6Enroll,
        c6Sci,
        c6Math,
        c7Enroll,
        c7Sci,
        c7Math,
        c8Enroll,
        c8Sci,
        c8Math,
        totalEnrollment,
        totalAttendance,
        attendanceRate,
        r["Derived: Risk status"],
      ]);
    }
  }

  const financeRecords = readCsvRecords(
    path.join(grantDir, "01_Grant_Profile_and_Finance.csv")
  );
  const financeRowsToInsert = financeRecords.map((r) => [
    r.grant_id,
    r.donor,
    r.grant_name,
    r.period_start,
    r.period_end,
    r.covered_districts,
    r.reporting_month,
    r.budget_line,
    parseFloatSafe(r.approved_budget_units),
    parseFloatSafe(r.monthly_utilized_units),
    parseFloatSafe(r.cumulative_utilized_units),
    parseFloatSafe(r.cumulative_utilization_rate),
    r.finance_note,
  ]);

  const perfRecords = readCsvRecords(
    path.join(grantDir, "02_Grant_Performance_and_Report_Material.csv")
  );
  const perfRowsToInsert = perfRecords.map((r) => [
    r.grant_id,
    r.donor,
    r.grant_name,
    r.reporting_month,
    r.period_end_date,
    r.report_due_date,
    r.report_status,
    r.covered_districts,
    parseIntSafe(r.sampled_school_records),
    parseIntSafe(r.schools_completed_pbl),
    parseFloatSafe(r.pbl_completion_rate),
    parseIntSafe(r.schools_with_evidence),
    parseFloatSafe(r.evidence_submission_rate),
    parseIntSafe(r.total_enrollment),
    parseIntSafe(r.total_attendance),
    parseFloatSafe(r.attendance_rate),
    r.risk_status,
    r.milestone_summary,
    r.draft_report_text,
  ]);

  const mediaRecords = readCsvRecords(
    path.join(grantDir, "03_Evidence_and_Media_Index.csv")
  );
  const mediaRowsToInsert = mediaRecords.map((r) => [
    r.record_id,
    r.record_type,
    r.grant_id,
    r.donor,
    r.reporting_month,
    r.district,
    r.title,
    r.summary_or_caption,
    r.file_name,
    r.relative_path,
    `/evidence/${r.file_name}`,
    r.usage_note,
  ]);

  await client.withTransaction(async (tx) => {
    await tx.execScript(`
      DELETE FROM school_responses;
      DELETE FROM grant_finance_lines;
      DELETE FROM grant_performance;
      DELETE FROM evidence_media;
    `);

    await batchInsert(
      tx,
      "school_responses",
      [
        "reporting_month",
        "submitted_at",
        "school_name",
        "school_code",
        "district",
        "block",
        "pbl_conducted",
        "evidence_submitted",
        "classes_conducted_raw",
        "conducted_class_6",
        "conducted_class_7",
        "conducted_class_8",
        "subject_taught",
        "c6_enrollment",
        "c6_sci_attendance",
        "c6_math_attendance",
        "c7_enrollment",
        "c7_sci_attendance",
        "c7_math_attendance",
        "c8_enrollment",
        "c8_sci_attendance",
        "c8_math_attendance",
        "total_enrollment",
        "total_attendance",
        "attendance_rate",
        "csv_risk_status",
      ],
      schoolRowsToInsert,
      200
    );

    await batchInsert(
      tx,
      "grant_finance_lines",
      [
        "grant_id",
        "donor",
        "grant_name",
        "period_start",
        "period_end",
        "covered_districts",
        "reporting_month",
        "budget_line",
        "approved_budget_units",
        "monthly_utilized_units",
        "cumulative_utilized_units",
        "cumulative_utilization_rate",
        "finance_note",
      ],
      financeRowsToInsert,
      50
    );

    await batchInsert(
      tx,
      "grant_performance",
      [
        "grant_id",
        "donor",
        "grant_name",
        "reporting_month",
        "period_end_date",
        "report_due_date",
        "report_status",
        "covered_districts",
        "sampled_school_records",
        "schools_completed_pbl",
        "pbl_completion_rate",
        "schools_with_evidence",
        "evidence_submission_rate",
        "total_enrollment",
        "total_attendance",
        "attendance_rate",
        "risk_status",
        "milestone_summary",
        "draft_report_text",
      ],
      perfRowsToInsert,
      50
    );

    await batchInsert(
      tx,
      "evidence_media",
      [
        "record_id",
        "record_type",
        "grant_id",
        "donor",
        "reporting_month",
        "district",
        "title",
        "summary_or_caption",
        "file_name",
        "relative_path",
        "public_url",
        "usage_note",
      ],
      mediaRowsToInsert,
      50
    );
  });

  return {
    dialect: client.dialect,
    schoolRows: schoolRowsToInsert.length,
    financeRows: financeRowsToInsert.length,
    performanceRows: perfRowsToInsert.length,
    mediaRows: mediaRowsToInsert.length,
  };
}
