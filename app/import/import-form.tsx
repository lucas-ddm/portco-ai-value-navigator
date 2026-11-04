"use client";
import { useActionState, useState } from "react";
import { AlertTriangle, CheckCircle2, Download, FileUp, Info } from "lucide-react";
import { confirmImportAction, previewReportingAction, type ImportState } from "@/app/actions";
import { ActionForm, inputClass, labelClass } from "@/components/forms/feedback";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { REPORTING_COLUMNS } from "@/lib/reporting";

const METRIC_LABEL = Object.fromEntries(REPORTING_COLUMNS.map((c) => [c.metric, c.label]));
const VERSION_LABEL: Record<string, string> = { actual: "Réel", budget: "Budget", bp: "BP" };
const nf = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });

export function ImportForm({ portcos, defaultPortco }: { portcos: { id: string; name: string; cfo: string }[]; defaultPortco: string }) {
  const [portcoId, setPortcoId] = useState(defaultPortco);
  const [previewState, previewAction, previewPending] = useActionState(previewReportingAction, null);
  const [doneState, confirmAction, confirmPending] = useActionState(confirmImportAction, null as ImportState);
  const preview = previewState?.stage === "preview" ? previewState : null;
  const result = doneState?.stage === "done" ? doneState.result : null;
  // Le navigateur normalise les fins de ligne à l'envoi : on compare sans en tenir compte.
  const sameFile = (a: string, b: string | undefined) => b !== undefined && a.replace(/\r\n?/g, "\n") === b.replace(/\r\n?/g, "\n");
  const alreadyImported = doneState?.stage === "done" && doneState.result.ok && sameFile(doneState.csv, preview?.csv);
  const cfo = portcos.find((p) => p.id === portcoId)?.cfo;

  return (
    <div className="space-y-6">
      <ActionForm action={previewAction} className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 md:flex-row md:items-end">
        <label className={labelClass}>
          Participation
          <select name="portcoId" value={portcoId} onChange={(e) => setPortcoId(e.target.value)} className={inputClass}>
            {portcos.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label className={`${labelClass} flex-1`}>
          Fichier CSV (montants en k€)
          <input name="file" type="file" accept=".csv,text/csv" required className="text-sm file:mr-3 file:rounded-md file:border file:border-border file:bg-surface-2 file:px-3 file:py-1 file:text-sm" />
        </label>
        <Button type="submit" size="sm" disabled={previewPending}>
          <FileUp className="size-4" aria-hidden /> Contrôler le fichier
        </Button>
        <a
          href={`/api/modele/${portcoId}`}
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border px-3 text-xs font-medium hover:bg-surface-2"
        >
          <Download className="size-3.5" aria-hidden /> Modèle pré-rempli
        </a>
      </ActionForm>
      <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
        <Info className="mt-px size-3.5 shrink-0" aria-hidden />
        Colonnes : periode (AAAA-MM), version (reel, budget ou bp), chiffre_affaires, marge_brute, opex, ebitda, capex,
        dette_nette, effectif. Séparateur « ; » et virgule décimale acceptés. Import réservé au DAF de la participation ({cfo})
        ou à l&apos;équipe opérations.
      </p>

      {previewState?.stage === "error" ? <p className="text-sm text-critical">{previewState.error}</p> : null}

      {preview ? (
        <div className="space-y-4 rounded-xl border border-border bg-surface p-4">
          <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
            <span>
              Périodes : <strong>{preview.preview.periods.join(", ") || "–"}</strong>
            </span>
            <span>
              Nouvelles valeurs : <strong>{preview.preview.created}</strong>
            </span>
            <span>
              Valeurs modifiées : <strong>{preview.preview.updated.length}</strong>
            </span>
            <span>
              Inchangées : <strong>{preview.preview.unchanged}</strong>
            </span>
          </div>

          {preview.preview.issues.length ? (
            <ul className="space-y-1 text-sm">
              {preview.preview.issues.map((i, k) => (
                <li key={k} className={`flex items-start gap-1.5 ${i.level === "error" ? "text-critical" : ""}`}>
                  <AlertTriangle className={`mt-0.5 size-3.5 shrink-0 ${i.level === "error" ? "" : "text-serious"}`} aria-hidden />
                  <span>
                    {i.level === "error" ? "Erreur" : "Alerte"}
                    {i.line ? ` (ligne ${i.line})` : ""} : {i.message}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="flex items-center gap-1.5 text-sm text-good-text">
              <CheckCircle2 className="size-4" aria-hidden /> Aucune anomalie détectée.
            </p>
          )}

          {preview.preview.updated.length ? (
            <Table className="tabular">
              <TableHeader>
                <TableRow>
                  <TableHead>Période</TableHead>
                  <TableHead>Version</TableHead>
                  <TableHead>Indicateur</TableHead>
                  <TableHead className="text-right">Avant (k€)</TableHead>
                  <TableHead className="text-right">Après (k€)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {preview.preview.updated.slice(0, 30).map((u) => (
                  <TableRow key={`${u.period}-${u.version}-${u.metric}`}>
                    <TableCell>{u.period}</TableCell>
                    <TableCell>{VERSION_LABEL[u.version]}</TableCell>
                    <TableCell>{METRIC_LABEL[u.metric]}</TableCell>
                    <TableCell className="text-right">{nf.format(u.before)}</TableCell>
                    <TableCell className="text-right font-medium">{nf.format(u.after)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : null}

          <ActionForm action={confirmAction} className="flex flex-wrap items-center gap-3">
            <input type="hidden" name="portcoId" value={preview.portcoId} />
            <input type="hidden" name="csv" value={preview.csv} />
            <Button type="submit" size="sm" disabled={confirmPending || alreadyImported || !preview.preview.canImport || !preview.allowed}>
              Confirmer l&apos;import
            </Button>
            {!preview.preview.canImport ? <span className="text-xs text-critical">Corrigez les erreurs avant d&apos;importer.</span> : null}
            {preview.preview.canImport && !preview.allowed ? (
              <span className="text-xs text-critical">Vous n&apos;êtes pas autorisé à importer pour cette participation.</span>
            ) : null}
          </ActionForm>
        </div>
      ) : null}

      {result ? (
        <p className={`text-sm ${result.ok ? "text-good-text" : "text-critical"}`} role="status">
          {result.ok ? result.message : result.error}
        </p>
      ) : null}
    </div>
  );
}
