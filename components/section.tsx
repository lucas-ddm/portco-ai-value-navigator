import { cn } from "@/lib/utils";

/** Bloc de rapport : titre numéroté, unité, contenu, note de bas de bloc. */
export function Section({
  title,
  number,
  unit,
  description,
  footnote,
  actions,
  children,
  className,
  flush,
}: {
  title: string;
  number?: string;
  unit?: string;
  description?: React.ReactNode;
  footnote?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  flush?: boolean; // contenu pleine largeur (tableaux)
}) {
  return (
    <section className={cn("border border-border bg-surface", className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border px-5 py-3">
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold text-primary">
            {number ? <span className="mr-2 text-subtle">{number}</span> : null}
            {title}
          </h2>
          {description ? <p className="mt-0.5 text-xs text-muted-foreground">{description}</p> : null}
        </div>
        <div className="flex items-center gap-3">
          {unit ? <span className="label-caps">{unit}</span> : null}
          {actions}
        </div>
      </div>
      <div className={flush ? "" : "px-5 py-4"}>{children}</div>
      {footnote ? <div className="border-t border-border px-5 py-2.5 text-[11px] leading-relaxed text-subtle">{footnote}</div> : null}
    </section>
  );
}
