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
    <div className={cn("min-w-0 border-l border-border px-5 py-3.5 first:border-l-0", tone === "proven" && "relative before:absolute before:inset-y-3 before:left-0 before:w-[3px] before:rounded-full before:bg-good", className)}>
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
    <div className={cn("panel flex flex-wrap gap-y-2 py-1 [&>*]:min-w-[150px] [&>*]:flex-1", className)}>
      {children}
    </div>
  );
}
