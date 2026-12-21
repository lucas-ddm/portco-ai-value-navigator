import { STAGE_LABEL, stageStep } from "@/lib/format";
import { STAGES } from "@/lib/metrics";
import { cn } from "@/lib/utils";

/** Avancement en clair : six segments, puis le nom de l'étape (« Déployée »). */
export function StageSteps({ stage, proven }: { stage: string; proven?: boolean }) {
  const idx = STAGES.indexOf(stage as (typeof STAGES)[number]);
  return (
    <span className="inline-flex items-center gap-2" title={stageStep(stage)}>
      <span className="inline-flex gap-0.5" aria-hidden>
        {STAGES.map((s, k) => (
          <span key={s} className={cn("h-1.5 w-2.5", k <= idx ? (proven ? "bg-good" : "bg-accent") : "bg-surface-2 ring-1 ring-inset ring-border")} />
        ))}
      </span>
      <span className={cn("whitespace-nowrap", proven ? "font-medium text-good-text" : "text-muted-foreground")}>
        {STAGE_LABEL[stage] ?? stage}
        <span className="sr-only"> ({stageStep(stage)})</span>
      </span>
    </span>
  );
}
