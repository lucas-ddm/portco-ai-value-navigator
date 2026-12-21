import { connection } from "next/server";
import Link from "next/link";
import { Sparkles } from "lucide-react";
import { EvidenceBadge } from "@/components/badges";
import { PageHeader } from "@/components/page-header";
import { KpiStrip, Stat } from "@/components/stat";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ACTION_LABEL, EVIDENCE_LABEL, dateTime, meur } from "@/lib/format";
import { getAuditJournal } from "@/lib/portfolio";

export default async function JournalPage() {
  await connection();
  const j = getAuditJournal();
  return (
    <>
      <PageHeader en="Audit log: who created, changed or validated what, and when. Each CFO validation is checked against the register."
        kicker="Gouvernance"
        title="Journal d'audit"
        subtitle="Qui a créé, modifié ou validé quoi, et quand. Chaque validation d'impact par un DAF est contrôlée contre le registre."
      />

      <KpiStrip className="mb-6">
        <Stat label="Entrées au journal" value={`${j.entries.length}`} />
        <Stat tone="proven" label="Validations d'impact conformes" value={`${j.conforming} / ${j.validations}`} />
        <Stat label="Anomalies" value={`${j.anomalies.length}`} hint={j.anomalies.map((a) => a.initiative.id).join(", ") || "Aucune"} />
      </KpiStrip>

      {j.anomalies.length ? (
        <Card className="mb-6 border-critical/50">
          <CardHeader>
            <CardTitle>Anomalies à traiter</CardTitle>
            <CardDescription>
              Validées par le DAF mais écartées de l&apos;EBITDA prouvé tant que la trace dans le journal n&apos;est pas conforme.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {j.anomalies.map((a) => (
              <div key={a.initiative.id} className="flex flex-wrap items-center justify-between gap-2">
                <Link href={`/initiatives/${a.initiative.id}`} className="font-medium hover:underline">
                  {a.initiative.id} {a.initiative.name} · {a.portcoName}
                </Link>
                <span className="text-critical">
                  {a.evidence.issues.map((i) => EVIDENCE_LABEL[i]).join(" · ")}
                  {a.quarantined ? ` · ${meur(a.quarantined)} écartés` : ""}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardContent className="px-2">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Action</TableHead>
                <TableHead>Auteur</TableHead>
                <TableHead>Objet</TableHead>
                <TableHead>Détail</TableHead>
                <TableHead>Contrôle</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {j.entries.map(({ entry: l, initiativeName, portcoId, portcoName, isAi, evidence }) => (
                <TableRow key={l.id}>
                  <TableCell className="tabular">{dateTime(l.ts)}</TableCell>
                  <TableCell>
                    <Badge variant={l.action === "validate_L5" ? "default" : "muted"}>{ACTION_LABEL[l.action] ?? l.action}</Badge>
                  </TableCell>
                  <TableCell>{l.actor}</TableCell>
                  <TableCell className="whitespace-normal">
                    {initiativeName ? (
                      <>
                        <Link href={`/initiatives/${l.entity_id}`} className="inline-flex items-center gap-1 font-medium hover:underline">
                          {isAi ? <Sparkles className="size-3.5 text-primary" aria-label="Initiative IA" /> : null}
                          {l.entity_id} {initiativeName}
                        </Link>
                        <div className="text-xs text-muted-foreground">
                          <Link href={`/participations/${portcoId}`} className="hover:underline">
                            {portcoName}
                          </Link>
                        </div>
                      </>
                    ) : portcoName ? (
                      <Link href={`/participations/${portcoId}`} className="font-medium hover:underline">
                        {portcoName}
                      </Link>
                    ) : (
                      l.entity_id
                    )}
                  </TableCell>
                  <TableCell className="whitespace-normal text-muted-foreground">{l.detail}</TableCell>
                  <TableCell>{evidence ? <EvidenceBadge evidence={evidence} /> : null}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </>
  );
}
