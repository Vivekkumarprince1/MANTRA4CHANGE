import { NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/db";

export async function GET() {
  try {
    const db = ensureSeeded();
    const row = db
      .prepare("SELECT COUNT(*) as schoolRows FROM school_responses")
      .get() as { schoolRows: number };
    return NextResponse.json({
      status: "ok",
      schoolRows: row.schoolRows,
      aiConfigured: Boolean(process.env.OPENAI_API_KEY?.trim()),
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
