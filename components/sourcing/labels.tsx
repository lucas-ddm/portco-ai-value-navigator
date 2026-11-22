import { AlertTriangle, Ban, Lock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { FLAG_LABEL, type Flag } from "@/lib/sourcing/scoring";
import type { PipelineStatus } from "@/lib/sourcing/types";

export const PIPELINE_LABEL: Record<PipelineStatus, string> = {
  a_qualifier: "À qualifier",
  a_contacter: "À contacter",
  contacte: "Contacté",
  en_discussion: "En discussion",
  ecarte: "Écarté",
};

export function PipelineBadge({ status }: { status: PipelineStatus | null }) {
  if (!status) return <span className="text-xs text-subtle">–</span>;
  const variant = status === "en_discussion" ? "good" : status === "ecarte" ? "muted" : "outline";
  return <Badge variant={variant}>{PIPELINE_LABEL[status]}</Badge>;
}

export function FlagBadge({ flag }: { flag: Flag }) {
  if (flag === "procedure_collective")
    return (
      <Badge variant="critical">
        <AlertTriangle className="size-3" aria-hidden /> {FLAG_LABEL[flag]}
      </Badge>
    );
  if (flag === "opposition_prospection")
    return (
      <Badge variant="warning" title="Données Sirene non utilisables pour de la prospection commerciale">
        <Ban className="size-3" aria-hidden /> {FLAG_LABEL[flag]}
      </Badge>
    );
  if (flag === "comptes_confidentiels")
    return (
      <Badge variant="muted">
        <Lock className="size-3" aria-hidden /> {FLAG_LABEL[flag]}
      </Badge>
    );
  return <Badge variant="outline">{FLAG_LABEL[flag]}</Badge>;
}

/** Note sur 100 avec barre ; null = donnée insuffisante. */
export function ScoreCell({ value, strong }: { value: number | null; strong?: boolean }) {
  if (value === null) return <span className="text-xs text-subtle" title="Donnée insuffisante">n.d.</span>;
  return (
    <span className="inline-flex items-center gap-2 tabular">
      <span className="relative h-1.5 w-12 overflow-hidden rounded-full bg-surface-2" aria-hidden>
        <span
          className="absolute inset-y-0 left-0"
          style={{ width: `${value}%`, background: strong ? "var(--primary)" : "var(--neutral-bar)" }}
        />
      </span>
      <span className={strong ? "font-semibold" : ""}>{value}</span>
    </span>
  );
}
