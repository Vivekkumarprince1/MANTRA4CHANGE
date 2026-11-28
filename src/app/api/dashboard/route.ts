import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDashboardPayload } from "@/lib/analytics";

const querySchema = z.object({
  month: z.string().optional(),
  district: z.string().optional(),
  block: z.string().optional(),
  grade: z.enum(["all", "6", "7", "8"]).optional(),
  subject: z.enum(["all", "Science", "Math"]).optional(),
});

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams;
    const parsed = querySchema.safeParse({
      month: sp.get("month") ?? undefined,
      district: sp.get("district") ?? undefined,
      block: sp.get("block") ?? undefined,
      grade: sp.get("grade") ?? undefined,
      subject: sp.get("subject") ?? undefined,
    });

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid filter parameters", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const payload = await getDashboardPayload(parsed.data);
    return NextResponse.json(payload);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to load dashboard" },
      { status: 500 }
    );
  }
}
