import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { renderChecksReport } from "@/lib/checks-report";
import { loadDataset } from "@/lib/db";
import {
  aiTotals,
  buildAiRows,
  buildPortcoViews,
  fundTotals,
  isBridgeBalanced,
  pilotVsControl,
  provenEbitda,
  stageFunnel,
  xirr,
} from "@/lib/metrics";
import type { Initiative, Portco } from "@/lib/types";

const data = loadDataset(path.join(process.cwd(), "data", "demo_fund.db"));
const expected = readFileSync(path.join(process.cwd(), "data", "checks_output.txt"), "utf8");
const views = buildPortcoViews(data);
const byId = (id: string) => views.find((v) => v.portco.id === id)!;
const round = (x: number, d: number) => Number(x.toFixed(d));

describe("sortie de référence data/checks_output.txt", () => {
  it("est reproduite au caractère près", () => {
    expect(renderChecksReport(data)).toBe(expected);
  });
});

describe("xirr", () => {
  it("retrouve le rendement d’un placement à 10 % sur un an (366 j)", () => {
    const r = xirr([
      { date: "2020-01-01", amount: -100 },
      { date: "2021-01-01", amount: 110 },
    ]);
    expect(r).toBeCloseTo(Math.pow(1.1, 365.25 / 366) - 1, 8);
  });
  it("est négatif quand on récupère moins que la mise", () => {
    expect(xirr([{ date: "2023-01-01", amount: -100 }, { date: "2025-01-01", amount: 50 }])).toBeLessThan(0);
  });
});

describe("participations", () => {
  const ref: Record<string, { inv: number; val: number; dist: number; moic: number; irr: number }> = {
    BAT: { inv: 40.6, val: 146.1, dist: 0, moic: 3.6, irr: 28.8 },
    LUM: { inv: 35.8, val: 69.1, dist: 5.6, moic: 2.09, irr: 16.1 },
    CLA: { inv: 31.6, val: 0, dist: 92.7, moic: 2.94, irr: 31.3 },
    TRA: { inv: 27.3, val: 63.3, dist: 0, moic: 2.32, irr: 20.8 },
    NOR: { inv: 40.4, val: 77.8, dist: 0, moic: 1.92, irr: 18.0 },
    VEL: { inv: 38.5, val: 27.4, dist: 0, moic: 0.71, irr: -8.9 },
    OXA: { inv: 53.8, val: 81.4, dist: 0, moic: 1.51, irr: 13.1 },
    SHI: { inv: 49.2, val: 80.9, dist: 0, moic: 1.64, irr: 20.2 },
    AUR: { inv: 17.0, val: 27.0, dist: 0, moic: 1.59, irr: 22.3 },
  };
  it.each(Object.entries(ref))("%s : investi, valeur, distribué, MOIC, TRI", (id, r) => {
    const p = byId(id).performance;
    expect(round(p.invested / 1000, 1)).toBe(r.inv);
    expect(round(p.value / 1000, 1)).toBe(r.val);
    expect(round(p.distributed / 1000, 1)).toBe(r.dist);
    expect(round(p.moic, 2)).toBe(r.moic);
    expect(round(p.irr * 100, 1)).toBe(r.irr);
  });

  const bridges: Record<string, [number, number, number, number]> = {
    BAT: [65.2, 27.2, 21.9, 24.3],
    LUM: [24.9, 0, 6.0, 16.6],
    CLA: [36.1, 0, 22.0, 16.4],
    TRA: [21.9, 6.4, 0, 15.7],
    NOR: [29.1, 0, 0, 20.7],
    VEL: [-22.3, 0, -9.6, 17.6],
    OXA: [30.0, 0, -12.1, 16.6],
    SHI: [64.6, 0, -12.9, 1.1],
    AUR: [8.8, 0, 0, 5.1],
  };
  it.each(Object.entries(bridges))("%s : pont de valeur équilibré et conforme", (id, [orga, add, mult, debt]) => {
    const b = byId(id).bridge;
    expect(isBridgeBalanced(b)).toBe(true);
    expect([b.organic, b.addOns, b.multiple, b.debt].map((x) => round(x / 1000, 1))).toEqual([orga, add, mult, debt]);
    expect(Math.abs(b.organic + b.addOns + b.multiple + b.debt - (b.equityNow - b.equityEntry))).toBeLessThan(1);
  });

  it("Shiftly est valorisé sur le CA", () => {
    expect(byId("SHI").bridge.basis).toBe("revenue");
  });
});

describe("fonds", () => {
  it("totaux, MOIC, TRI et DPI", () => {
    const t = fundTotals(views.map((v) => v.performance));
    expect(round(t.invested / 1000, 1)).toBe(334.2);
    expect(round(t.value / 1000, 1)).toBe(573.0);
    expect(round(t.distributed / 1000, 1)).toBe(98.3);
    expect(round(t.moic, 2)).toBe(2.01);
    expect(round(t.irr * 100, 1)).toBe(19.8);
    expect(round(t.dpi, 2)).toBe(0.29);
  });
});

describe("IA", () => {
  const rows = buildAiRows(data);
  const t = aiTotals(rows);

  it("totaux IA", () => {
    expect(t.count).toBe(10);
    expect(t.recurringCost).toBe(546);
    expect(t.buildCost).toBe(1260);
    expect(t.provenEbitda).toBe(1070);
    expect(t.forecastEbitda).toBe(4930);
    expect(t.hoursWithoutPnl).toBe(27000);
    expect(t.noBaseline).toBe(2);
    expect(t.unsignedDecision).toBe(4);
  });

  it("seules I02 et I09 (L5 validées DAF) comptent comme EBITDA prouvé", () => {
    const proven = rows.filter((r) => provenEbitda(r.initiative, r.portco) > 0).map((r) => r.initiative.id);
    expect(proven).toEqual(["I02", "I09"]);
  });

  it("une L5 non validée par le DAF de la participation ne compte pas", () => {
    const { initiative, portco } = rows.find((r) => r.initiative.id === "I02")!;
    const notCfo: Initiative = { ...initiative, validated_by: "Hélène Garnier" };
    expect(provenEbitda(notCfo, portco)).toBe(0);
  });

  it("une L4 avec une valeur saisie ne compte pas", () => {
    const { initiative, portco } = rows.find((r) => r.initiative.id === "I05")!;
    const l4: Initiative = { ...initiative, ebitda_validated_keur: 900, validated_by: portco.cfo };
    expect(provenEbitda(l4, portco)).toBe(0);
  });

  it("les heures gagnées n'entrent jamais dans l'EBITDA prouvé", () => {
    const inflated = rows.map((r) => ({ ...r, ai: { ...r.ai, hours_saved_yr: r.ai.hours_saved_yr * 10 } }));
    expect(aiTotals(inflated).provenEbitda).toBe(t.provenEbitda);
  });

  it("entonnoir par stade sur tout le registre", () => {
    const portcoOf = (i: Initiative) => data.portcos.find((p) => p.id === i.portco_id) as Portco;
    const funnel = stageFunnel(data.initiatives.map((i) => ({ initiative: i, portco: portcoOf(i) })));
    expect(funnel.reduce((s, b) => s + b.count, 0)).toBe(data.initiatives.length);
    expect(funnel.find((b) => b.stage === "L5")!.proven).toBe(980 + 650 + 1100 + 450 + 420 + 3200 + 620 + 900);
  });

  it("pilote vs témoin : la baisse des km à vide de Transalp est favorable", () => {
    const i02 = data.initiatives.find((i) => i.id === "I02")!;
    const r = pilotVsControl(data.initiativeKpis, i02);
    expect(r.series.length).toBe(25);
    expect(r.diffInDiff).toBeLessThan(0);
    expect(r.favourable).toBe(true);
  });
});

describe("arbitrage : piste d'audit non conforme", () => {
  it("I24 (validée après la cession) sort de l'EBITDA prouvé du registre", async () => {
    const { getAiOverview } = await import("@/lib/portfolio");
    const l5 = getAiOverview().funnelAll.find((b) => b.stage === "L5")!;
    expect(l5.proven).toBe(980 + 650 + 1100 + 450 + 420 + 3200 + 620);
  });
});

describe("lecture comité", () => {
  it("décompose l'objectif IA : prouvé + prévision non prouvée + non couvert = cible", async () => {
    const { proofSplit } = await import("@/lib/metrics");
    const s = proofSplit({ targetEbitda: 7210, forecastEbitda: 4930, provenEbitda: 1070 });
    expect(s.proven + s.forecastNotProven + s.notCovered).toBe(7210);
    expect(s.forecastNotProven).toBe(3860);
    expect(s.provenShare).toBeCloseTo(1070 / 7210, 10);
  });

  it("prochaine étape par initiative IA", async () => {
    const { nextStep, exitDateOf, l5Evidence } = await import("@/lib/metrics");
    const step = (id: string) => {
      const i = data.initiatives.find((x) => x.id === id)!;
      const p = data.portcos.find((x) => x.id === i.portco_id)!;
      const ai = data.aiInitiatives.find((a) => a.initiative_id === id) ?? null;
      const exit = exitDateOf(data.valuations, p.id);
      return nextStep(i, p, ai, l5Evidence(i, p, data.auditLog, exit), exit);
    };
    expect(step("I02")).toBe("Aucune : impact validé par le DAF");
    expect(step("I15")).toBe("Mesurer le point de départ");
    expect(step("I08")).toBe("Faire signer la décision managériale");
    expect(step("I03")).toBe("Mesurer l'effet contre un groupe témoin");
    expect(step("I05")).toBe("Validation de l'impact par le DAF (Sophie Laurent)");
    expect(step("I24")).toBe("Régulariser la piste d'audit de la validation");
  });
});

describe("cohérence stade / mesure", () => {
  it("aucune initiative IA du jeu de démo n'affiche un stade que sa mesure contredit", async () => {
    const { stageMeasurementIssues } = await import("@/lib/metrics");
    const issues = data.initiatives.flatMap((i) =>
      stageMeasurementIssues(i, data.aiInitiatives.find((a) => a.initiative_id === i.id) ?? null),
    );
    expect(issues).toEqual([]);
  });

  it("détecte un stade Baseline sans baseline et un L5 sans témoin", async () => {
    const { stageMeasurementIssues } = await import("@/lib/metrics");
    const i15 = data.initiatives.find((i) => i.id === "I15")!;
    const ai15 = data.aiInitiatives.find((a) => a.initiative_id === "I15")!;
    expect(stageMeasurementIssues({ ...i15, stage: "L2" }, ai15)).toHaveLength(1);
    expect(stageMeasurementIssues({ ...i15, stage: "L5" }, ai15)).toHaveLength(2);
  });
});

describe("mini-courbes", () => {
  it("garde les n derniers réels et trace dans le cadre", async () => {
    const { lastActuals, sparkPoints } = await import("@/lib/metrics");
    expect(lastActuals([{ period: "a", actual: 1, budget: null, bp: null }, { period: "b", actual: null, budget: 2, bp: null }, { period: "c", actual: 3, budget: null, bp: null }], 5)).toEqual([1, 3]);
    expect(sparkPoints([0, 10], 100, 20)).toBe("2.0,18.0 98.0,2.0");
    expect(sparkPoints([5], 100, 20)).toBe("");
  });
});
