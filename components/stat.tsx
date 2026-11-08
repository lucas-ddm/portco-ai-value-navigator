import { cn } from "@/lib/utils";

/** Indicateur clé : libellé en petites capitales, valeur, note. */
export function Stat({
  label,
  value,
  hint,
  tone,
  className,
}: {
  label: string;
  value: string;
  hint?: React.ReactNode;
  tone?: "proven" | "activity";
  className?: string;
}) {
  return (
    <div className={cn("min-w-0 border-l-2 border-border bg-surface px-4 py-3", tone === "proven" && "border-good", className)}>
      <div className="label-caps">{label}</div>
      <div className={cn("mt-1 text-[22px] font-semibold leading-tight tabular", tone === "activity" && "text-muted-foreground")}>
        {value}
      </div>
      {hint ? <div className="mt-0.5 text-xs text-muted-foreground">{hint}</div> : null}
    </div>
  );
}

/** Bandeau d'indicateurs sur une ligne ; le filet gauche de chaque indicateur sert de séparateur. */
export function KpiStrip({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-wrap gap-y-2 border border-l-0 border-border bg-surface py-1 [&>*]:min-w-[150px] [&>*]:flex-1", className)}>
      {children}
    </div>
  );
}
