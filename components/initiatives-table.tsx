import Link from "next/link";
import { Sparkles } from "lucide-react";
import { AlertBadges, EvidenceBadge, StageBadge, StatusBadge } from "@/components/badges";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CATEGORY_LABEL, MECHANISM_LABEL, PNL_LABEL, meur, pct } from "@/lib/format";
import type { InitiativeRow } from "@/lib/portfolio";

export function InitiativesTable({ rows, showPortco = true }: { rows: InitiativeRow[]; showPortco?: boolean }) {
  return (
    <Table className="tabular">
      <TableHeader>
        <TableRow>
          <TableHead>Initiative</TableHead>
          {showPortco ? <TableHead>Participation</TableHead> : null}
          <TableHead>Stade</TableHead>
          <TableHead>Statut</TableHead>
          <TableHead>Levier P&amp;L</TableHead>
          <TableHead className="text-right">Cible</TableHead>
          <TableHead className="text-right">Prévision</TableHead>
          <TableHead className="text-right">Prouvé (L5)</TableHead>
          <TableHead className="text-right">Avancement KPI</TableHead>
          <TableHead>Vigilance</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map(({ initiative: i, portcoName, proven, alerts, progress, evidence }) => (
          <TableRow key={i.id}>
            <TableCell className="whitespace-normal">
              <div className="flex items-center gap-1.5 font-medium">
                {i.is_ai ? <Sparkles className="size-3.5 shrink-0 text-primary" aria-label="Initiative IA" /> : null}
                <Link href={`/initiatives/${i.id}`} className="hover:underline">
                  <span className="text-subtle">{i.id}</span> {i.name}
                </Link>
              </div>
              <div className="text-xs text-muted-foreground">
                {CATEGORY_LABEL[i.category] ?? i.category} · {i.owner}
              </div>
            </TableCell>
            {showPortco ? (
              <TableCell>
                <Link href={`/participations/${i.portco_id}`} className="hover:underline">
                  {portcoName}
                </Link>
              </TableCell>
            ) : null}
            <TableCell>
              <StageBadge stage={i.stage} proven={proven !== 0} />
            </TableCell>
            <TableCell>
              <StatusBadge status={i.status} />
            </TableCell>
            <TableCell className="text-xs">
              {PNL_LABEL[i.pnl_line] ?? i.pnl_line}
              <div className="text-muted-foreground">{MECHANISM_LABEL[i.conversion_mechanism] ?? i.conversion_mechanism}</div>
            </TableCell>
            <TableCell className="text-right">{meur(i.ebitda_target_keur)}</TableCell>
            <TableCell className="text-right text-muted-foreground">{meur(i.ebitda_forecast_keur)}</TableCell>
            <TableCell className={`text-right font-medium ${proven ? "text-good-text" : "text-subtle"}`}>
              {proven ? meur(proven) : "–"}
            </TableCell>
            <TableCell className="text-right">{progress === null ? "–" : pct(progress, 0)}</TableCell>
            <TableCell className="whitespace-normal">
              <div className="flex flex-col gap-1">
                {evidence.conforming ? null : <EvidenceBadge evidence={evidence} />}
                <AlertBadges alerts={alerts} />
              </div>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
