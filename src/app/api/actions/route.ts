import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { updateRecommendedActionStatus } from "@/lib/analytics";

const patchSchema = z.object({
  id: z.string().min(1),
  status: z.enum(["Open", "In Progress", "Resolved"]),
});

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid action update", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const updated = await updateRecommendedActionStatus(parsed.data.id, parsed.data.status);
    if (!updated) {
      return NextResponse.json({ error: "Action not found" }, { status: 404 });
    }
    return NextResponse.json({ action: updated });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to update action" },
      { status: 500 }
    );
  }
}
