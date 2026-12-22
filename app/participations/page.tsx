import { connection } from "next/server";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { date, meur, multiple, pct } from "@/lib/format";
import { growthRate, scaleMax, share, sparkPoints } from "@/lib/metrics";
import { getFundOverview } from "@/lib/portfolio";
import { cn } from "@/lib/utils";

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter((w) => /^[A-ZÀ-Ý]/.test(w))
    .slice(0, 2)
    .map((w) => w[0])
    .join("");

export default async function ParticipationsPage() {
  await connection();
  const { portcos } = getFundOverview();
  const max = scaleMax(portcos.map((p) => p.moic));

  return (
    <>
      <PageHeader
        en="Portfolio companies: pick one to see its value bridge and initiatives."
        kicker="Portefeuille"
        title="Participations"
        subtitle="Choisissez une participation pour voir son pont de valeur, son EBITDA et ses initiatives."
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {portcos.map((p) => {
          const basis = p.valuationMethod === "ev_revenue" ? "CA" : "EBITDA";
          const growth = growthRate(p.basisEntry, p.basisNow);
          const below = p.moic < 1;
          const realized = p.status === "realized";
          return (
            <Link
              key={p.id}
              href={`/participations/${p.id}`}
              className="panel group flex min-w-0 flex-col gap-4 p-5 transition hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-md"
            >
              <div className="flex items-start gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary text-sm font-semibold text-white">
                  {initials(p.name)}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <h2 className="truncate text-[15px] font-semibold text-primary">{p.name}</h2>
                    {realized ? (
                      <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-medium text-muted-foreground">Cédée</span>
                    ) : null}
                  </div>
                  <p className="truncate text-xs text-muted-foreground">
                    {p.sector} · entrée {date(p.entryDate).slice(3)}
                  </p>
                </div>
                <ArrowUpRight className="size-4 text-subtle transition group-hover:text-accent" aria-hidden />
              </div>

              <div>
                <div className="flex items-baseline justify-between">
                  <span className="label-caps">MOIC brut</span>
                  <span className={cn("text-[22px] font-semibold tabular", below && "text-critical")}>{multiple(p.moic)}</span>
                </div>
                <div className="relative mt-1.5 h-2 rounded-full bg-surface-2">
                  <div
                    className={cn("h-2 rounded-full", below ? "bg-critical" : "bg-accent")}
                    style={{ width: `${share(p.moic, max) * 100}%` }}
                  />
                  <div className="absolute -inset-y-1 w-px bg-foreground/50" style={{ left: `${share(1, max) * 100}%` }} title="1,0x" />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 text-sm tabular">
                <Metric label="Investi" value={meur(p.invested)} />
                <Metric label={realized ? "Distribué" : "Valeur + distrib."} value={meur(p.totalValue)} />
                <Metric label="TRI brut" value={pct(p.irr)} tone={p.irr < 0 ? "bad" : undefined} />
              </div>

              <div className="mt-auto flex items-end justify-between gap-3 border-t border-border pt-3">
                <div className="text-xs text-muted-foreground">
                  {basis} {realized ? "à la sortie" : "LTM"} <strong className="text-foreground tabular">{meur(p.basisNow)}</strong>
                  {growth !== null ? (
                    <span className={cn("ml-1 tabular", growth < 0 ? "text-critical" : "text-good-text")}>
                      ({growth >= 0 ? "+" : ""}
                      {pct(growth, 0)} depuis l&apos;entrée)
                    </span>
                  ) : null}
                </div>
                {p.trend.length > 1 ? (
                  <svg viewBox="0 0 96 28" className="h-7 w-24 shrink-0" role="img" aria-label={`${basis} mensuel sur 24 mois`}>
                    <polyline
                      points={sparkPoints(p.trend, 96, 28)}
                      fill="none"
                      stroke={below ? "var(--critical)" : "var(--accent)"}
                      strokeWidth="1.75"
                      strokeLinejoin="round"
                    />
                  </svg>
                ) : null}
              </div>
            </Link>
          );
        })}
      </div>
      <p className="mt-4 text-[11px] text-subtle">
        Montants en M€, part du fonds. Mini-courbe : EBITDA mensuel réel des 24 derniers mois (chiffre d&apos;affaires pour une
        société valorisée sur son CA). Trait vertical : MOIC de 1,0x.
      </p>
    </>
  );
}

function Metric({ label, value, tone }: { label: string; value: string; tone?: "bad" }) {
  return (
    <div>
      <div className="text-[11px] text-subtle">{label}</div>
      <div className={cn("font-medium", tone === "bad" && "text-critical")}>{value}</div>
    </div>
  );
}
