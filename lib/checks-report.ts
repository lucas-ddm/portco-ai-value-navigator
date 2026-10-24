// Rendu texte des contrôles, au caractère près comme data/checks.py.
// Sert de test de non-régression : la sortie doit égaler data/checks_output.txt.
// Aucun calcul ici, uniquement de la mise en forme de résultats de lib/metrics.ts.
import { aiRecurringCost, aiTotals, buildAiRows, buildPortcoViews, fundTotals, provenEbitda } from "./metrics";
import type { Dataset } from "./types";

// Équivalents des spécificateurs de format Python utilisés par checks.py.
const fixed = (x: number, digits: number, width = 0) => x.toFixed(digits).padStart(width);
/** str() Python d'un float : 900.0 -> "900.0". */
const pyFloat = (x: number) => (Number.isInteger(x) ? x.toFixed(1) : String(x));
const left = (s: string, width: number) => s.padEnd(width);
const right = (s: string, width: number) => s.padStart(width);
const thousands = (x: number) => Math.round(x).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");

export function renderChecksReport(data: Dataset): string {
  const out: string[] = [];
  const { fund } = data;
  out.push(`${fund.name}  |  taille ${fixed(fund.size_keur / 1000, 0)} M€  |  valorisation au ${fund.as_of_date}`, "");
  out.push(
    `${left("Participation", 28)}${right("Investi", 9)}${right("Valeur", 9)}${right("Distrib", 9)}${right("MOIC", 7)}${right("TRI", 8)}   Pont (M€, à 100 %) : orga | add-ons | multiple | dette | distrib - réinj`,
  );

  const views = buildPortcoViews(data);
  for (const { portco, performance: p, bridge: b } of views) {
    out.push(
      `${left(portco.name.slice(0, 27), 28)}${fixed(p.invested / 1000, 1, 9)}${fixed(p.value / 1000, 1, 9)}${fixed(p.distributed / 1000, 1, 9)}` +
        `${fixed(p.moic, 2, 7)}${fixed(p.irr * 100, 1, 7)}%   ` +
        `${fixed(b.organic / 1000, 1, 6)} | ${fixed(b.addOns / 1000, 1, 6)} | ${fixed(b.multiple / 1000, 1, 6)} | ${fixed(b.debt / 1000, 1, 6)} | ` +
        `${fixed(b.distributions100 / 1000, 1, 5)} - ${fixed(b.reinjected100 / 1000, 1, 4)}`,
    );
  }

  const t = fundTotals(views.map((v) => v.performance));
  out.push(
    "",
    `Fonds : investi ${fixed(t.invested / 1000, 1)} M€ | valeur résiduelle ${fixed(t.value / 1000, 1)} M€ | distribué ${fixed(t.distributed / 1000, 1)} M€ ` +
      `| MOIC brut ${fixed(t.moic, 2)}x | TRI brut ${fixed(t.irr * 100, 1)} % | DPI ${fixed(t.dpi, 2)}x`,
  );

  out.push("", "Initiatives IA");
  const rows = buildAiRows(data);
  for (const { initiative: i, ai, portco } of rows) {
    const proven = provenEbitda(i, portco);
    out.push(
      ` ${i.id} ${left(portco.name.slice(0, 14), 15)}${left(i.name.slice(0, 42), 43)}${i.stage} ${left(ai.measurement_status, 13)} ` +
        `cible ${right(pyFloat(i.ebitda_target_keur ?? 0), 5)} | validé ${right(proven ? pyFloat(proven) : "0", 5)} | ` +
        `run+tokens ${right(pyFloat(aiRecurringCost(ai)), 4)} k€/an | adoption ${ai.users_active}/${ai.users_target}`,
    );
  }
  const a = aiTotals(rows);
  out.push(
    "",
    ` Dépense IA récurrente ${pyFloat(a.recurringCost)} k€/an + build cumulé ${pyFloat(a.buildCost)} k€`,
    ` EBITDA IA validé L5 ${pyFloat(a.provenEbitda)} k€ | en prévision ${pyFloat(a.forecastEbitda)} k€ | heures 'gagnées' sans conversion P&L : ${thousands(a.hoursWithoutPnl)} h/an`,
    ` Initiatives IA sans baseline : ${a.noBaseline} | décision managériale non signée : ${a.unsignedDecision}`,
  );
  return out.join("\n") + "\n";
}
