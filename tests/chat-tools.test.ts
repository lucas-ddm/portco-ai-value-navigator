/* eslint-disable @typescript-eslint/no-explicit-any -- lecture libre des sorties JSON des outils */
import { describe, expect, it } from "vitest";
import { TOOLS, runTool } from "@/lib/chat-tools";

// Les outils du chat renvoient les chiffres de lib/metrics.ts déjà formatés :
// le LLM n'a rien à calculer, seulement à citer.
describe("outils du chat", () => {
  it("chaque outil déclaré est exécutable", () => {
    const inputs: Record<string, Record<string, unknown>> = {
      get_value_bridge: { portco_id: "BAT" },
      list_initiatives: { portco_id: null, ai_only: true, stage: null },
      get_pilot_vs_control: { initiative_id: "I02" },
      get_audit_trail: { entity_id: "I09" },
    };
    for (const t of TOOLS) {
      const out = runTool(t.name, inputs[t.name] ?? {});
      expect(out, t.name).toBeTruthy();
      expect(JSON.stringify(out), t.name).not.toContain("erreur");
    }
  });

  it("vue fonds identique à checks_output.txt", () => {
    const out = runTool("get_fund_overview", {}) as Record<string, any>;
    expect(out.investi.affichage).toBe("334,2 M€");
    expect(out.valeur_residuelle.affichage).toBe("573,0 M€");
    expect(out.moic_brut).toBe("2,01x");
    expect(out.tri_brut).toBe("19,8 %");
    expect(out.dpi).toBe("0,29x");
  });

  it("synthèse IA : prouvé L5 et heures séparées", () => {
    const out = runTool("get_ai_overview", {}) as Record<string, any>;
    expect(out.ebitda_ia_prouve_L5).toEqual({ keur: 1070, affichage: "1,1 M€" });
    expect(out.ebitda_ia_en_prevision_non_prouve.keur).toBe(4930);
    expect(out.heures_declarees_sans_conversion_pnl).toMatch(/^27\s000 h\/an$/);
  });

  it("pont de valeur cohérent pour Bativia", () => {
    const out = runTool("get_value_bridge", { portco_id: "bat" }) as Record<string, any>;
    expect(out.pont_a_100_pct.croissance_organique.affichage).toBe("65,2 M€");
    expect(out.pont_a_100_pct.pont_coherent).toBe(true);
  });

  it("identifiant inconnu : erreur explicite, pas d'invention", () => {
    expect(runTool("get_value_bridge", { portco_id: "XXX" })).toHaveProperty("erreur");
  });
});

describe("assistant sans clé API", () => {
  it("répond aux questions types avec les chiffres des outils", async () => {
    const { answerWithoutLlm } = await import("@/lib/assistant-fallback");
    expect(answerWithoutLlm("Combien d'EBITDA IA est prouvé ?").reply).toContain("1,1 M€");
    expect(answerWithoutLlm("pont de valeur de Bativia").reply).toContain("65,2 M€");
    expect(answerWithoutLlm("la validation de I24 est-elle fiable ?").reply).toContain("Validée après la cession");
    expect(answerWithoutLlm("MOIC du fonds").reply).toContain("2,01x");
    expect(answerWithoutLlm("décisions non signées").reply).toContain("Détection travaux induits");
    expect(answerWithoutLlm("pilote I21").reply).toContain("favorable");
    // sans code : par le nom de l'initiative
    expect(answerWithoutLlm("La validation du pilotage du taux d'occupation des consultants est-elle fiable ?").reply).toContain("Validée après la cession");
    expect(answerWithoutLlm("Quel est l'effet mesuré de la planification des intervenants contre le groupe témoin ?").reply).toContain("favorable");
  });
});
