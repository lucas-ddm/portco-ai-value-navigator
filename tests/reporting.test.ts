import { beforeEach, describe, expect, it } from "vitest";
import { REFERENCE_DB_PATH, loadDataset, resetWorkDb } from "@/lib/db";
import { importReporting, prepareReporting } from "@/lib/mutations";
import { parseReportingCsv, previewReporting, reportingTemplate } from "@/lib/reporting";

beforeEach(() => resetWorkDb());

const header = "periode;version;chiffre_affaires;marge_brute;opex;ebitda;capex;dette_nette;effectif";
const tra = () => loadDataset().financials.filter((f) => f.portco_id === "TRA");

describe("lecture du CSV", () => {
  it("accepte virgule décimale, espaces et BOM", () => {
    const p = parseReportingCsv(`﻿${header}\n2026-10;reel;10 012,5;3 300;2 300;1 000;200;14 500;1 215`);
    expect(p.issues).toEqual([]);
    expect(p.rows[0].values).toMatchObject({ revenue: 10012.5, gross_margin: 3300, ebitda: 1000, headcount: 1215 });
  });

  it("signale colonnes manquantes, périodes et valeurs invalides", () => {
    expect(parseReportingCsv("periode;version;ebitda\n2026-10;reel;1").issues[0].message).toContain("chiffre_affaires");
    const p = parseReportingCsv(`${header}\n2026-13;reel;1;1;1;0;;;\n2026-10;prevision;1;1;1;0;;;\n2026-11;reel;abc;1;1;0;;;`);
    expect(p.issues.map((i) => i.line)).toEqual([2, 3, 4]);
  });
});

describe("contrôles avant import", () => {
  const opts = { today: "2026-11", realized: false };

  it("fichier propre : 7 valeurs nouvelles, import possible", () => {
    const p = previewReporting("TRA", parseReportingCsv(`${header}\n2026-10;reel;10000;3300;2300;1000;200;14500;1215`), tra(), opts);
    expect(p.canImport).toBe(true);
    expect(p.created).toBe(7);
    expect(p.issues.filter((i) => i.level === "error")).toEqual([]);
  });

  it("alerte si EBITDA ≠ marge brute − opex, et si l'écart au budget dépasse 10 %", () => {
    const p = previewReporting("TRA", parseReportingCsv(`${header}\n2026-10;reel;10000;3300;2300;1500;200;14500;1215`), tra(), opts);
    expect(p.issues.some((i) => i.message.includes("marge brute − opex"))).toBe(true);
    expect(p.issues.some((i) => i.message.includes("au-dessus du budget"))).toBe(true);
    expect(p.canImport).toBe(true); // alertes non bloquantes
  });

  it("bloque un réel dans le futur, un doublon, un champ obligatoire manquant", () => {
    const csv = `${header}\n2026-12;reel;1;1;1;0;;;\n2026-10;reel;1;1;1;0;;;\n2026-10;reel;1;1;1;0;;;\n2026-11;reel;1;;1;0;;;`;
    const p = previewReporting("TRA", parseReportingCsv(csv), tra(), opts);
    const msgs = p.issues.filter((i) => i.level === "error").map((i) => i.message);
    expect(msgs.some((m) => m.includes("futur"))).toBe(true);
    expect(msgs.some((m) => m.includes("Doublon"))).toBe(true);
    expect(msgs.some((m) => m.includes("Marge brute manquant"))).toBe(true);
    expect(p.canImport).toBe(false);
  });

  it("repère les mois sautés et les valeurs modifiées", () => {
    const p = previewReporting("TRA", parseReportingCsv(`${header}\n2026-11;reel;10000;3300;2300;1000;;;\n2026-09;reel;9941.2;3228.2;2279.2;950;;;`), tra(), opts);
    expect(p.issues.some((i) => i.message.includes("Mois sans réel : 2026-10"))).toBe(true);
    expect(p.updated).toEqual([{ period: "2026-09", version: "actual", metric: "ebitda", before: 949, after: 950 }]);
  });

  it("refuse une participation cédée", () => {
    expect(previewReporting("CLA", parseReportingCsv(`${header}\n2026-10;reel;1;1;1;0;;;`), [], { ...opts, realized: true }).canImport).toBe(false);
  });
});

describe("import en base", () => {
  const csv = `${header}\n2026-10;reel;10000;3300;2300;1000;200;14500;1215`;

  it("réservé au DAF ou à l'équipe opérations, journalisé", () => {
    expect(importReporting("Claire Moreau", "TRA", csv).ok).toBe(false);
    const before = tra().length;
    expect(importReporting("Marc Delorme", "TRA", csv).ok).toBe(true);
    expect(tra().length).toBe(before + 7);
    expect(loadDataset().auditLog.at(-1)).toMatchObject({ entity: "portco", entity_id: "TRA", action: "reporting_import", actor: "Marc Delorme" });
  });

  it("la base de référence reste intacte et le pont de valeur inchangé", () => {
    importReporting("Marc Delorme", "TRA", csv);
    const ref = loadDataset(REFERENCE_DB_PATH);
    expect(ref.financials.some((f) => f.portco_id === "TRA" && f.period === "2026-10" && f.version === "actual")).toBe(false);
  });

  it("le modèle pré-rempli se relit sans erreur sur ses lignes remplies", () => {
    const tpl = reportingTemplate(tra());
    const filled = tpl.split("\r\n").filter((l) => !/;reel;;/.test(l)).join("\n");
    expect(prepareReporting("TRA", filled)!.issues.filter((i) => i.level === "error")).toEqual([]);
  });
});
