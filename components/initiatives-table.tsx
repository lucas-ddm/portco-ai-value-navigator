import Link from "next/link";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CATEGORY_LABEL, STAGE_LABEL, STATUS_LABEL, meur } from "@/lib/format";
import type { InitiativeRow } from "@/lib/portfolio";
import { cn } from "@/lib/utils";

const STATUS_DOT: Record<string, string> = {
  on_track: "bg-good",
  done: "bg-good",
  at_risk: "bg-warning",
  off_track: "bg-critical",
};

/** Registre : une ligne par initiative, de la cible à la preuve, et ce qui manque. */
export function InitiativesTable({ rows, showPortco = true }: { rows: InitiativeRow[]; showPortco?: boolean }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="pl-5">Initiative</TableHead>
          {showPortco ? <TableHead>Participation</TableHead> : null}
          <TableHead>Stade</TableHead>
          <TableHead>Statut</TableHead>
          <TableHead className="text-right">Cible</TableHead>
          <TableHead className="text-right">Prévision</TableHead>
          <TableHead className="text-right">Prouvé</TableHead>
          <TableHead className="pr-5">Prochaine étape</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((r) => {
          const i = r.initiative;
          const anomaly = r.evidence.applicable && !r.evidence.conforming;
          return (
            <TableRow key={i.id}>
              <TableCell className="min-w-[240px] whitespace-normal pl-5">
                <Link href={`/initiatives/${i.id}`} className="font-medium text-accent hover:underline">
                  {i.name}
                </Link>
                <div className="text-xs text-subtle">
                  {i.id} · {CATEGORY_LABEL[i.category] ?? i.category}
                  {i.is_ai ? " · IA" : ""}
                </div>
              </TableCell>
              {showPortco ? <TableCell className="whitespace-normal">{r.portcoName}</TableCell> : null}
              <TableCell className={cn(r.proven ? "font-medium text-good-text" : "text-muted-foreground")}>
                {STAGE_LABEL[i.stage]}
              </TableCell>
              <TableCell>
                <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                  <span className={cn("size-2 rounded-full", STATUS_DOT[i.status])} aria-hidden />
                  {STATUS_LABEL[i.status]}
                </span>
              </TableCell>
              <TableCell className="text-right">{meur(i.ebitda_target_keur)}</TableCell>
              <TableCell className="text-right text-muted-foreground">{meur(i.ebitda_forecast_keur)}</TableCell>
              <TableCell className={cn("text-right font-semibold", r.proven ? "text-good-text" : "text-subtle")}>
                {r.proven ? meur(r.proven) : "–"}
                {anomaly ? <div className="text-[11px] font-normal text-critical">{meur(r.quarantined)} écartés</div> : null}
              </TableCell>
              <TableCell className={cn("min-w-[200px] whitespace-normal pr-5", anomaly && "text-critical")}>{r.nextStep}</TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
