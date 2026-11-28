import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getGrantReportPayload } from "@/lib/grant";

const grantQuerySchema = z.object({
  grantId: z.string().optional(),
  month: z.string().optional(),
});

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams;
    const parsed = grantQuerySchema.safeParse({
      grantId: sp.get("grantId") ?? undefined,
      month: sp.get("month") ?? undefined,
    });

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid grant query parameters", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const payload = await getGrantReportPayload(parsed.data.grantId, parsed.data.month);
    return NextResponse.json(payload);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to load grant report" },
      { status: 500 }
    );
  }
}
