import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDashboardPayload } from "@/lib/analytics";
import { getGrantReportPayload } from "@/lib/grant";
import { generateGrantNarrative, generateProgramNarrative } from "@/lib/narrative";

const narrativeBodySchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("grant"),
    grantId: z.string(),
    month: z.string(),
    disableAi: z.boolean().optional(),
    selectedEvidenceIds: z.array(z.string()).optional(),
  }),
  z.object({
    type: z.literal("program"),
    month: z.string().optional(),
    district: z.string().optional(),
    block: z.string().optional(),
    grade: z.enum(["all", "6", "7", "8"]).optional(),
    subject: z.enum(["all", "Science", "Math"]).optional(),
    disableAi: z.boolean().optional(),
  }),
]);

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = narrativeBodySchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid narrative payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    if (parsed.data.type === "grant") {
      const grantPayload = await getGrantReportPayload(parsed.data.grantId, parsed.data.month);
      const result = await generateGrantNarrative(grantPayload, {
        disableAi: parsed.data.disableAi,
        selectedEvidenceIds: parsed.data.selectedEvidenceIds,
      });
      return NextResponse.json(result);
    }

    const dashboardPayload = await getDashboardPayload({
      month: parsed.data.month,
      district: parsed.data.district,
      block: parsed.data.block,
      grade: parsed.data.grade,
      subject: parsed.data.subject,
    });
    const result = await generateProgramNarrative(dashboardPayload, {
      disableAi: parsed.data.disableAi,
    });
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to generate narrative" },
      { status: 500 }
    );
  }
}
