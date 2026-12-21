import { beforeEach, describe, expect, it } from "vitest";
import { loadDataset, resetWorkDb } from "@/lib/db";
import { aiTotals, buildAiRows } from "@/lib/metrics";
import { changeStage, createInitiative, revokeL5, signDecision, updateTracking, validateL5 } from "@/lib/mutations";
import { getAuditJournal } from "@/lib/portfolio";

const initiative = (id: string) => loadDataset().initiatives.find((i) => i.id === id)!;
const lastLog = () => loadDataset().auditLog.at(-1)!;

beforeEach(() => resetWorkDb());

describe("validation L5", () => {
  it("refusée à quelqu'un d'autre que le DAF de la participation", () => {
    const r = validateL5("Claire Moreau", "I05", 900);
    expect(r.ok).toBe(false);
    expect(initiative("I05").stage).toBe("L4");
  });

  it("acceptée pour le DAF : L5, journal conforme, EBITDA IA prouvé augmenté", () => {
    const before = aiTotals(buildAiRows(loadDataset())).provenEbitda;
    const r = validateL5("Sophie Laurent", "I05", 900);
    expect(r.ok).toBe(true);
    expect(initiative("I05")).toMatchObject({ stage: "L5", ebitda_validated_keur: 900, validated_by: "Sophie Laurent" });
    expect(lastLog()).toMatchObject({ action: "validate_L5", actor: "Sophie Laurent", detail: "Impact EBITDA validé : 900 k€" });
    expect(aiTotals(buildAiRows(loadDataset())).provenEbitda).toBe(before + 900);
    expect(getAuditJournal().anomalies.map((a) => a.initiative.id)).toEqual(["I24"]);
  });

  it("refusée sans mesure contre témoin pour une initiative IA (I03 en pilote)", () => {
    const r = validateL5("Marc Delorme", "I03", 80);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("témoin");
  });

  it("refusée sur une participation cédée", () => {
    expect(validateL5("Camille Roux", "I24", 900).ok).toBe(false);
  });

  it("révocation par le DAF : retour en L4, plus d'EBITDA prouvé, piste d'audit cohérente", () => {
    expect(revokeL5("Marc Delorme", "I02", "Remesure demandée par le comité").ok).toBe(true);
    expect(initiative("I02")).toMatchObject({ stage: "L4", ebitda_validated_keur: null });
    expect(aiTotals(buildAiRows(loadDataset())).provenEbitda).toBe(420);
    expect(getAuditJournal().anomalies.map((a) => a.initiative.id)).toEqual(["I24"]);
  });
});

describe("cycle de vie", () => {
  it("création, puis passage de stade avec conditions", () => {
    const r = createInitiative("Claire Moreau", {
      portcoId: "TRA", name: "Tarification dynamique", category: "topline", isAi: true,
      pnlLine: "revenue", mechanism: "price_mix", owner: "Dir. commercial", kpiName: "Prix moyen",
    });
    expect(r.ok).toBe(true);
    const id = "I25";
    expect(initiative(id)).toMatchObject({ stage: "L0", is_ai: 1 });
    expect(loadDataset().aiInitiatives.some((a) => a.initiative_id === id)).toBe(true);
    expect(changeStage("Claire Moreau", id, "L1").ok).toBe(true);
    expect(changeStage("Claire Moreau", id, "L2").ok).toBe(false); // pas de baseline
    expect(
      updateTracking("Claire Moreau", id, {
        kpiBaseline: 0.12, kpiCurrent: null, kpiTarget: 0.13, ebitdaTarget: 300, ebitdaForecast: 0, status: "on_track", measurementStatus: "baseline",
      }).ok,
    ).toBe(true);
    expect(changeStage("Claire Moreau", id, "L2").ok).toBe(true);
    expect(changeStage("Claire Moreau", id, "L4").ok).toBe(false); // un cran à la fois
    expect(changeStage("Claire Moreau", id, "L5").ok).toBe(false); // réservé au DAF
    expect(signDecision("Claire Moreau", id, "Grille tarifaire validée en comex").ok).toBe(true);
    expect(initiative(id).decision_signed).toBe(1);
    expect(loadDataset().auditLog.filter((l) => l.entity_id === id).map((l) => l.action)).toEqual([
      "create", "stage_change", "tracking_update", "stage_change", "decision_signed",
    ]);
  });
});

describe("garde-fou baseline IA", () => {
  it("une initiative IA sans baseline mesurée ne peut pas passer en L2 (I15)", () => {
    const r = changeStage("Claire Moreau", "I15", "L2");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("point de départ");
    expect(initiative("I15").stage).toBe("L1");
  });
});
