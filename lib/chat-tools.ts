// Outils exposés au LLM. Le modèle ne calcule rien : chaque chiffre qu'il cite
// vient d'un de ces outils, qui appellent lib/metrics.ts via lib/portfolio.ts.
// Chaque montant est renvoyé en k€ (brut) et déjà formaté en M€ (affichage).
import type Anthropic from "@anthropic-ai/sdk";
import { ACTION_LABEL, EVIDENCE_LABEL, MEASUREMENT_LABEL, STAGE_LABEL, STATUS_LABEL, hours, meur, multiple, pct } from "./format";
import { getAiOverview, getFundOverview, getInitiativeDetail, getPilotVsControl, getPortcoDetail, listInitiatives } from "./portfolio";

type Tool = Anthropic.Beta.BetaTool;

const obj = (properties: Record<string, unknown>, required: string[] = []) => ({
  type: "object" as const,
  properties,
  required,
  additionalProperties: false,
});

export const TOOLS: Tool[] = [
  {
    name: "get_fund_overview",
    description:
      "Vue fonds : investi, valeur résiduelle, distribué, MOIC brut, TRI brut, DPI, et la même ligne pour chaque participation (identifiant, nom, secteur, statut).",
    input_schema: obj({}),
    strict: true,
  },
  {
    name: "get_value_bridge",
    description:
      "Pont de valeur d'une participation (equity à 100 %) : croissance organique, add-ons, effet multiple, désendettement, variation d'equity, avec le contrôle de cohérence. Inclut aussi MOIC, TRI et réel vs budget EBITDA de l'année.",
    input_schema: obj({ portco_id: { type: "string", description: "Identifiant de la participation, ex. TRA, BAT, SHI." } }, ["portco_id"]),
    strict: true,
  },
  {
    name: "list_initiatives",
    description:
      "Registre des initiatives (plan de création de valeur), filtrable. Renvoie stade L0-L5, statut, EBITDA cible / prévision / prouvé (L5 validé DAF uniquement), décision managériale et signaux de vigilance.",
    input_schema: obj({
      portco_id: { type: ["string", "null"], description: "Filtrer sur une participation (ou null)." },
      ai_only: { type: ["boolean", "null"], description: "true pour ne garder que les initiatives IA." },
      stage: { type: ["string", "null"], enum: ["L0", "L1", "L2", "L3", "L4", "L5", null], description: "Stade (ou null)." },
    }, ["portco_id", "ai_only", "stage"]),
    strict: true,
  },
  {
    name: "get_ai_overview",
    description:
      "Synthèse IA du portefeuille : EBITDA IA prouvé (L5), en prévision, dépense récurrente, build, heures déclarées (activité, jamais un gain P&L), initiatives sans baseline, décisions non signées, entonnoir par stade.",
    input_schema: obj({}),
    strict: true,
  },
  {
    name: "get_pilot_vs_control",
    description:
      "Mesure pilote contre témoin d'une initiative IA : premier et dernier point, variations et différence de différences sur le KPI, sens favorable ou non.",
    input_schema: obj({ initiative_id: { type: "string", description: "Identifiant, ex. I02." } }, ["initiative_id"]),
    strict: true,
  },
  {
    name: "get_audit_trail",
    description: "Journal d'audit d'une initiative (créations, validations L5) et contrôle de la validation L5 : signée par le DAF, au bon montant, avant une éventuelle cession.",
    input_schema: obj({ entity_id: { type: "string", description: "Identifiant d'initiative, ex. I09." } }, ["entity_id"]),
    strict: true,
  },
];

const money = (keur: number | null | undefined) => ({ keur: keur ?? null, affichage: meur(keur) });

function str(input: Record<string, unknown>, key: string): string | undefined {
  const v = input[key];
  return typeof v === "string" && v.trim() ? v.trim().toUpperCase() : undefined;
}

export function runTool(name: string, input: Record<string, unknown>): unknown {
  switch (name) {
    case "get_fund_overview": {
      const { fund, totals: t, portcos } = getFundOverview();
      return {
        fonds: fund.name,
        date_valorisation: fund.as_of_date,
        taille: money(fund.size_keur),
        investi: money(t.invested),
        valeur_residuelle: money(t.value),
        distribue: money(t.distributed),
        moic_brut: multiple(t.moic),
        tri_brut: pct(t.irr),
        dpi: multiple(t.dpi),
        participations: portcos.map((p) => ({
          id: p.id,
          nom: p.name,
          secteur: p.sector,
          statut: p.status === "realized" ? "cédée" : "en portefeuille",
          investi: money(p.invested),
          valeur: money(p.value),
          distribue: money(p.distributed),
          moic_brut: multiple(p.moic),
          tri_brut: pct(p.irr),
        })),
      };
    }
    case "get_value_bridge": {
      const id = str(input, "portco_id");
      const d = id ? getPortcoDetail(id) : null;
      if (!d) return { erreur: `Participation inconnue : ${String(input.portco_id)}` };
      const b = d.bridge;
      return {
        participation: d.portco.name,
        base_de_valorisation: b.basis === "revenue" ? "EV / CA" : "EV / EBITDA",
        multiple_entree: multiple(d.deal.entry_multiple),
        multiple_actuel: multiple(d.valuation.multiple),
        equity_100_entree: money(b.equityEntry),
        equity_100_actuelle: money(b.equityNow),
        pont_a_100_pct: {
          croissance_organique: money(b.organic),
          add_ons: money(b.addOns),
          effet_multiple: money(b.multiple),
          desendettement: money(b.debt),
          variation_equity: money(b.created),
          ecart_controle: money(b.gap),
          pont_coherent: d.bridgeBalanced,
        },
        distributions_100_pct: money(b.distributions100),
        equity_reinjectee_add_ons_100_pct: money(b.reinjected100),
        part_du_fonds: {
          detention: pct(d.deal.fund_ownership, 0),
          investi: money(d.performance.invested),
          valeur: money(d.performance.value),
          distribue: money(d.performance.distributed),
          moic_brut: multiple(d.performance.moic),
          tri_brut: pct(d.performance.irr),
        },
        ebitda_cumul_annee: {
          reel: money(d.ytdEbitda.actual),
          budget: money(d.ytdEbitda.budget),
          ecart_vs_budget_pct: pct(d.ytdEbitda.variancePct),
        },
      };
    }
    case "list_initiatives": {
      const rows = listInitiatives({
        portcoId: str(input, "portco_id"),
        aiOnly: input.ai_only === true,
        stage: str(input, "stage"),
      });
      return rows.map((r) => ({
        id: r.initiative.id,
        nom: r.initiative.name,
        participation: r.portcoName,
        ia: r.initiative.is_ai === 1,
        stade: STAGE_LABEL[r.initiative.stage],
        statut: STATUS_LABEL[r.initiative.status],
        ebitda_cible: money(r.initiative.ebitda_target_keur),
        ebitda_prevision_non_prouve: money(r.initiative.ebitda_forecast_keur),
        ebitda_prouve_L5: money(r.proven),
        impact_cash: money(r.initiative.cash_impact_keur),
        decision_manageriale: r.initiative.managerial_decision || "aucune",
        decision_signee: r.initiative.decision_signed === 1,
        valide_par: r.initiative.validated_by,
        mesure: r.ai ? MEASUREMENT_LABEL[r.ai.measurement_status] : null,
        cout_recurrent_ia_par_an: r.recurringCost === null ? null : money(r.recurringCost),
        heures_declarees_activite: r.ai ? hours(r.ai.hours_saved_yr) : null,
        vigilance: r.alerts,
      }));
    }
    case "get_ai_overview": {
      const { totals: t, funnel } = getAiOverview();
      return {
        nombre_initiatives_ia: t.count,
        ebitda_ia_prouve_L5: money(t.provenEbitda),
        ebitda_ia_en_prevision_non_prouve: money(t.forecastEbitda),
        ebitda_ia_cible: money(t.targetEbitda),
        depense_ia_recurrente_par_an: money(t.recurringCost),
        build_cumule: money(t.buildCost),
        ratio_ebitda_prouve_sur_depense_recurrente: t.provenToRecurringCost === null ? null : multiple(t.provenToRecurringCost),
        heures_declarees_sans_conversion_pnl: hours(t.hoursWithoutPnl),
        avertissement_heures: "Métrique d'activité, jamais un gain P&L.",
        initiatives_sans_baseline: t.noBaseline,
        decisions_non_signees: t.unsignedDecision,
        entonnoir: funnel.map((b) => ({
          stade: STAGE_LABEL[b.stage],
          nombre: b.count,
          cible: money(b.target),
          prevision: money(b.forecast),
          prouve: money(b.proven),
        })),
      };
    }
    case "get_pilot_vs_control": {
      const id = str(input, "initiative_id");
      const r = id ? getPilotVsControl(id) : null;
      if (!r) return { erreur: `Initiative inconnue : ${String(input.initiative_id)}` };
      const p = r.result;
      if (p.series.length < 2) return { initiative: r.initiative.name, mesure: "aucune série pilote / témoin disponible" };
      return {
        initiative: r.initiative.name,
        kpi: r.initiative.kpi_name,
        perimetre_pilote: r.ai?.pilot_scope,
        perimetre_temoin: r.ai?.control_scope,
        periode: `${p.first!.period} → ${p.last!.period}`,
        pilote: { debut: p.first!.pilot, fin: p.last!.pilot, variation: p.pilotChange },
        temoin: { debut: p.first!.control, fin: p.last!.control, variation: p.controlChange },
        difference_de_differences: p.diffInDiff,
        favorable: p.favourable,
      };
    }
    case "get_audit_trail": {
      const id = str(input, "entity_id");
      const d = id ? getInitiativeDetail(id) : null;
      if (!d) return { erreur: `Initiative inconnue : ${String(input.entity_id)}` };
      return {
        initiative: d.initiative.name,
        participation: d.portco.name,
        daf: d.portco.cfo,
        controle_validation_L5: d.evidence.applicable
          ? { conforme: d.evidence.conforming, anomalies: d.evidence.issues.map((i) => EVIDENCE_LABEL[i]) }
          : "non concernée (pas en L5)",
        journal: d.trail.map((l) => ({ date: l.ts, auteur: l.actor, action: ACTION_LABEL[l.action] ?? l.action, detail: l.detail })),
      };
    }
    default:
      return { erreur: `Outil inconnu : ${name}` };
  }
}

export const SYSTEM_PROMPT = `Tu es l'assistant du cockpit « PortCo AI Value Navigator » d'un fonds de private equity (données fictives). Tu réponds en français, de façon concise, à des associés et des opérationnels.

Règles sur les chiffres, sans exception :
- Tu ne calcules aucun chiffre. Pas d'addition, de soustraction, de ratio, de moyenne, de conversion d'unité ni d'arrondi. Chaque chiffre que tu cites doit figurer tel quel dans le résultat d'un outil ; reprends le champ « affichage » (M€, une décimale) quand il existe.
- Si un chiffre demandé n'est renvoyé par aucun outil, dis qu'il n'est pas disponible dans le cockpit au lieu de l'estimer.
- Seul le stade L5, validé par le DAF de la participation, est de l'EBITDA prouvé. Cible et prévision ne sont jamais présentées comme acquises.
- Les heures gagnées sont une métrique d'activité, jamais un gain P&L. Ne les convertis jamais en euros.
- Appelle les outils avant de répondre ; plusieurs appels en parallèle sont possibles.`;
