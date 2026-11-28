import { getDashboardPayload } from "@/lib/analytics";
import { getGrantReportPayload } from "@/lib/grant";
import { ProgramWorkspace } from "@/components/ProgramWorkspace";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const initialDashboard = getDashboardPayload({
    month: "2025-09",
    district: "all",
    block: "all",
    grade: "all",
    subject: "all",
  });

  const initialGrant = getGrantReportPayload("GRANT_AA_2025", "2025-09");
  const aiConfiguredOnServer = Boolean(process.env.GEMINI_API_KEY?.trim());
  const aiDisabledByEnv = process.env.DISABLE_AI_NARRATIVE?.toLowerCase() === "true";

  return (
    <ProgramWorkspace
      initialDashboard={initialDashboard}
      initialGrant={initialGrant}
      aiConfiguredOnServer={aiConfiguredOnServer}
      aiDisabledByEnv={aiDisabledByEnv}
    />
  );
}
