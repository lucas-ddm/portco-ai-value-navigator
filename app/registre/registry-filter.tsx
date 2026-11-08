"use client";
import { useMemo, useState } from "react";
import { InitiativesTable } from "@/components/initiatives-table";
import { STAGE_LABEL } from "@/lib/format";
import type { InitiativeRow } from "@/lib/portfolio";
import { cn } from "@/lib/utils";

export function RegistryFilter({ rows, portcos }: { rows: InitiativeRow[]; portcos: { id: string; name: string }[] }) {
  const [portco, setPortco] = useState("");
  const [stage, setStage] = useState("");
  const [aiOnly, setAiOnly] = useState(false);
  const shown = useMemo(
    () =>
      rows.filter(
        (r) =>
          (!portco || r.initiative.portco_id === portco) &&
          (!stage || r.initiative.stage === stage) &&
          (!aiOnly || r.initiative.is_ai === 1),
      ),
    [rows, portco, stage, aiOnly],
  );
  const select = "h-8 rounded-sm border border-border bg-surface px-2 text-sm";
  return (
    <>
      <div className="flex flex-wrap items-center gap-2 border-b border-border bg-surface-2/60 px-5 py-2.5">
        <select className={select} value={portco} onChange={(e) => setPortco(e.target.value)} aria-label="Participation">
          <option value="">Toutes les participations</option>
          {portcos.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <select className={select} value={stage} onChange={(e) => setStage(e.target.value)} aria-label="Stade">
          <option value="">Tous les stades</option>
          {Object.entries(STAGE_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => setAiOnly((v) => !v)}
          aria-pressed={aiOnly}
          className={cn(select, "px-3", aiOnly && "border-accent bg-accent text-white")}
        >
          IA uniquement
        </button>
        <span className="ml-auto text-xs text-muted-foreground">
          {shown.length} initiative{shown.length > 1 ? "s" : ""}
        </span>
      </div>
      <InitiativesTable rows={shown} />
    </>
  );
}
