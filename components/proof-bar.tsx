import { meur, pct } from "@/lib/format";
import { share, type ProofSplit } from "@/lib/metrics";

/** Barre « de l'objectif à la preuve » : une seule barre, trois segments étiquetés. */
export function ProofBar({ split }: { split: ProofSplit }) {
  const segs = [
    { key: "proven", label: "Prouvé (validé par le DAF)", value: split.proven, color: "var(--proof-1)", text: "#fff" },
    { key: "forecast", label: "En prévision, non prouvé", value: split.forecastNotProven, color: "var(--proof-2)", text: "var(--foreground)" },
    { key: "gap", label: "Objectif sans prévision", value: split.notCovered, color: "var(--proof-3)", text: "var(--muted-foreground)" },
  ];
  return (
    <div>
      <div className="flex h-11 w-full overflow-hidden rounded-md border border-border" role="img" aria-label="Répartition de l'objectif EBITDA IA">
        {segs.map((s) => {
          const w = share(s.value, split.target);
          return w > 0 ? (
            <div
              key={s.key}
              className="flex items-center justify-center border-r-2 border-surface text-xs font-semibold tabular last:border-r-0"
              style={{ width: `${w * 100}%`, background: s.color, color: s.text }}
              title={`${s.label} : ${meur(s.value)}`}
            >
              {w > 0.08 ? meur(s.value) : ""}
            </div>
          ) : null;
        })}
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-subtle tabular">
        <span>0</span>
        <span>Objectif {meur(split.target)}</span>
      </div>
      <dl className="mt-3 grid gap-x-8 gap-y-2 text-sm sm:grid-cols-3">
        {segs.map((s) => (
          <div key={s.key} className="flex items-start gap-2">
            <span className="mt-1 size-3 shrink-0 border border-border" style={{ background: s.color }} aria-hidden />
            <div>
              <dt className="text-muted-foreground">{s.label}</dt>
              <dd className="font-semibold tabular">
                {meur(s.value)} <span className="font-normal text-subtle">· {pct(share(s.value, split.target), 0)} de l&apos;objectif</span>
              </dd>
            </div>
          </div>
        ))}
      </dl>
    </div>
  );
}
