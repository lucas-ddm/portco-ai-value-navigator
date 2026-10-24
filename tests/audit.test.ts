import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadDataset } from "@/lib/db";
import { l5Evidence, parseLoggedAmount } from "@/lib/metrics";
import type { AuditLog } from "@/lib/types";

const data = loadDataset(path.join(process.cwd(), "data", "horizon_iii.db"));
const get = (id: string) => {
  const initiative = data.initiatives.find((i) => i.id === id)!;
  const portco = data.portcos.find((p) => p.id === initiative.portco_id)!;
  return { initiative, portco };
};

describe("piste d'audit L5", () => {
  it("lit le montant d'une ligne du journal", () => {
    expect(parseLoggedAmount("Impact EBITDA validé : 650 k€")).toBe(650);
    expect(parseLoggedAmount("Impact EBITDA validé : 3 200 k€")).toBe(3200);
    expect(parseLoggedAmount("Création au stade L0")).toBeNull();
  });

  it("I02 : validée par le DAF, même montant, conforme", () => {
    const { initiative, portco } = get("I02");
    const e = l5Evidence(initiative, portco, data.auditLog);
    expect(e.applicable).toBe(true);
    expect(e.conforming).toBe(true);
    expect(e.loggedAmount).toBe(650);
  });

  it("une initiative hors L5 sans validation n'est pas concernée", () => {
    const { initiative, portco } = get("I05");
    expect(l5Evidence(initiative, portco, data.auditLog).applicable).toBe(false);
  });

  it("I24 : validation postérieure à la cession de Clarem", () => {
    const { initiative, portco } = get("I24");
    const exit = data.valuations.find((v) => v.portco_id === "CLA")!.as_of_date;
    expect(l5Evidence(initiative, portco, data.auditLog, exit).issues).toEqual(["after_exit"]);
  });

  it("détecte un journal manquant, un signataire non DAF et un écart de montant", () => {
    const { initiative, portco } = get("I09");
    expect(l5Evidence(initiative, portco, []).issues).toEqual(["missing_log"]);
    const forged: AuditLog = {
      id: 99, ts: "2026-09-30T17:00:00", actor: "Julien Marchand", entity: "initiative",
      entity_id: "I09", action: "validate_L5", detail: "Impact EBITDA validé : 500 k€",
    };
    expect(l5Evidence(initiative, portco, [forged]).issues).toEqual(["not_cfo", "amount_mismatch"]);
  });

  it("les 8 validations du portefeuille : 7 conformes, 1 anomalie (I24)", () => {
    const exitOf = (pid: string) => {
      const v = data.valuations.find((x) => x.portco_id === pid)!;
      return v.basis === "exit" ? v.as_of_date : null;
    };
    const results = data.initiatives.map((i) => {
      const portco = data.portcos.find((p) => p.id === i.portco_id)!;
      return { id: i.id, e: l5Evidence(i, portco, data.auditLog, exitOf(portco.id)) };
    }).filter((r) => r.e.applicable);
    expect(results.length).toBe(8);
    expect(results.filter((r) => !r.e.conforming).map((r) => r.id)).toEqual(["I24"]);
  });
});
