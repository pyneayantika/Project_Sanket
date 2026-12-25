import { EarlyWarningPreview } from "@/components/alerts/early-warning-preview";

// M7 Early Warning is V1 (RELEASE-PLAN.md); until then the page previews it (ADR-097).
export default function AlertsPage() {
  return <EarlyWarningPreview />;
}
