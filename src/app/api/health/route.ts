import { NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/db";

export async function GET() {
  try {
    const db = await ensureSeeded();
    const row = await db.queryOne<{ schoolRows: number | string }>(
      "SELECT COUNT(*) as \"schoolRows\" FROM school_responses"
    );
    return NextResponse.json({
      status: "ok",
      dialect: db.dialect,
      schoolRows: Number(row?.schoolRows ?? 0),
      aiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      aiDisabledByEnv: process.env.DISABLE_AI_NARRATIVE?.toLowerCase() === "true",
    });
  } catch (error) {
    return NextResponse.json(
      {
        status: "error",
        message: error instanceof Error ? error.message : "Database check failed",
      },
      { status: 500 }
    );
  }
}
