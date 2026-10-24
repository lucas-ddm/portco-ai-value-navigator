import { AlertTriangle, CheckCircle2, Clock, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ALERT_LABEL, STAGE_LABEL, STATUS_LABEL } from "@/lib/format";
import type { InitiativeAlert } from "@/lib/metrics";

export function StageBadge({ stage, proven }: { stage: string; proven?: boolean }) {
  if (stage === "L5" && proven)
    return (
      <Badge variant="good" title="EBITDA validé par le DAF">
        <ShieldCheck className="size-3" aria-hidden />
        {STAGE_LABEL[stage]}
      </Badge>
    );
  return <Badge variant="muted">{STAGE_LABEL[stage] ?? stage}</Badge>;
}

export function StatusBadge({ status }: { status: string }) {
  const label = STATUS_LABEL[status] ?? status;
  if (status === "done" || status === "on_track")
    return (
      <Badge variant="outline">
        <CheckCircle2 className="size-3 text-good" aria-hidden />
        {label}
      </Badge>
    );
  if (status === "at_risk")
    return (
      <Badge variant="warning">
        <Clock className="size-3" aria-hidden />
        {label}
      </Badge>
    );
  return (
    <Badge variant="critical">
      <AlertTriangle className="size-3" aria-hidden />
      {label}
    </Badge>
  );
}

export function AlertBadges({ alerts }: { alerts: InitiativeAlert[] }) {
  const shown = alerts.filter((a) => a !== "off_track");
  if (!shown.length) return null;
  return (
    <div className="flex flex-wrap gap-1">
      {shown.map((a) => (
        <Badge key={a} variant={a === "hours_without_pnl" ? "muted" : "warning"}>
          <AlertTriangle className="size-3" aria-hidden />
          {ALERT_LABEL[a]}
        </Badge>
      ))}
    </div>
  );
}
