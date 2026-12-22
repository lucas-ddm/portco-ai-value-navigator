// Assistant sans clé API : reconnaît l'intention de la question par mots-clés
// et répond par un gabarit rempli avec la sortie des mêmes outils que le LLM.
// Aucun chiffre n'est calculé ici : tout vient de runTool (lib/metrics.ts).
/* eslint-disable @typescript-eslint/no-explicit-any -- lecture des sorties JSON des outils */
import { runTool } from "./chat-tools";
import { loadDataset } from "./db";
import { ALERT_LABEL } from "./format";

export type FallbackAnswer = { reply: string; trace: { name: string; input: unknown }[] };

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");

function call(trace: FallbackAnswer["trace"], name: string, input: Record<string, unknown> = {}): any {
  trace.push({ name, input });
  return runTool(name, input);
}

function findPortco(q: string): string | null {
  const { portcos } = loadDataset();
  for (const p of portcos) {
    const words = norm(p.name).split(/\s+/).filter((w) => w.length > 3);
    if (new RegExp(`\\b${p.id.toLowerCase()}\\b`).test(q) || words.some((w) => q.includes(w))) return p.id;
  }
  return null;
}

/** Initiative citée : par son code (« I24 ») ou par au moins deux mots de son nom. */
function findInitiative(q: string): string | null {
  const byCode = q.match(/\bi\s?(\d{1,2})\b/)?.[1];
  if (byCode) return byCode;
  const words = new Set(q.split(/[^a-z0-9]+/).filter((w) => w.length >= 5));
  let best: { id: string; hits: number } | null = null;
  for (const i of loadDataset().initiatives) {
    const hits = norm(i.name)
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 5 && words.has(w)).length;
    if (hits >= 2 && (!best || hits > best.hits)) best = { id: i.id, hits };
  }
  return best ? best.id.slice(1) : null;
}

const bullet = (lines: string[]) => lines.map((l) => `• ${l}`).join("\n");

export function answerWithoutLlm(question: string): FallbackAnswer {
  const q = norm(question);
  const trace: FallbackAnswer["trace"] = [];
  const initiativeId = findInitiative(q);
  const portcoId = findPortco(q);

  // Piste d'audit d'une initiative
  if (initiativeId && /audit|valid|fiable|journal|preuve/.test(q)) {
    const id = `I${initiativeId.padStart(2, "0")}`;
    const r = call(trace, "get_audit_trail", { entity_id: id });
    if (r.erreur) return { reply: r.erreur, trace };
    const ctrl =
      typeof r.controle_validation_L5 === "string"
        ? r.controle_validation_L5
        : r.controle_validation_L5.conforme
          ? "validation par le DAF conforme"
          : `anomalie : ${r.controle_validation_L5.anomalies.join(", ")}`;
    return {
      reply: `${r.initiative} (${r.participation}, DAF ${r.daf})\nContrôle : ${ctrl}.\n\nJournal :\n${bullet(
        r.journal.map((l: any) => `${l.date.slice(0, 10)} · ${l.action} · ${l.auteur} · ${l.detail}`),
      )}`,
      trace,
    };
  }

  // Pilote vs témoin
  if (initiativeId && /pilote|temoin|mesur|impact/.test(q)) {
    const id = `I${initiativeId.padStart(2, "0")}`;
    const r = call(trace, "get_pilot_vs_control", { initiative_id: id });
    if (r.erreur) return { reply: r.erreur, trace };
    if (r.mesure) return { reply: `${r.initiative} : ${r.mesure}. L'impact ne peut pas être isolé.`, trace };
    return {
      reply: `${r.initiative} · indicateur « ${r.kpi} » (${r.periode})\n${bullet([
        `Pilote (${r.perimetre_pilote}) : ${r.pilote.debut} → ${r.pilote.fin}`,
        `Témoin (${r.perimetre_temoin}) : ${r.temoin.debut} → ${r.temoin.fin}`,
        `Effet net (pilote moins témoin) : ${r.difference_de_differences} (${r.favorable ? "favorable" : "défavorable"})`,
      ])}`,
      trace,
    };
  }

  // Une initiative précise
  if (initiativeId) {
    const id = `I${initiativeId.padStart(2, "0")}`;
    const rows = call(trace, "list_initiatives", { portco_id: null, ai_only: null, stage: null }) as any[];
    const r = rows.find((x) => x.id === id);
    if (!r) return { reply: `Initiative inconnue : ${id}.`, trace };
    return { reply: describeInitiative(r), trace };
  }

  // Décisions non signées / initiatives bloquées
  if (/non signe|bloqu|decision/.test(q)) {
    const rows = (call(trace, "list_initiatives", { portco_id: portcoId, ai_only: /\bia\b|ai\b/.test(q) ? true : null, stage: null }) as any[]).filter(
      (r) => !r.decision_signee,
    );
    return {
      reply: rows.length
        ? `${rows.length} initiative(s) sans décision managériale signée :\n${bullet(
            rows.map((r) => `${r.nom} (${r.participation}) · ${r.stade} · prévision ${r.ebitda_prevision_non_prouve.affichage}`),
          )}\n\nSans décision qui convertit le gain, aucun EBITDA ne peut être prouvé.`
        : "Toutes les décisions managériales sont signées.",
      trace,
    };
  }

  // Pont de valeur d'une participation
  if (portcoId && /pont|bridge|valeur|creation|multiple|dette|organique/.test(q)) {
    const r = call(trace, "get_value_bridge", { portco_id: portcoId });
    const b = r.pont_a_100_pct;
    return {
      reply: `Pont de valeur de ${r.participation} (equity à 100 %, ${r.base_de_valorisation}) : ${r.equity_100_entree.affichage} → ${r.equity_100_actuelle.affichage}.\n${bullet([
        `Croissance organique : ${b.croissance_organique.affichage}`,
        `Add-ons : ${b.add_ons.affichage}`,
        `Effet multiple (${r.multiple_entree} → ${r.multiple_actuel}) : ${b.effet_multiple.affichage}`,
        `Désendettement : ${b.desendettement.affichage}`,
        `Variation d'equity : ${b.variation_equity.affichage} (pont ${b.pont_coherent ? "cohérent" : "incohérent"})`,
      ])}\n\nPart du fonds (${r.part_du_fonds.detention}) : MOIC ${r.part_du_fonds.moic_brut}, TRI ${r.part_du_fonds.tri_brut}.`,
      trace,
    };
  }

  // Une participation (performance + initiatives)
  if (portcoId) {
    const r = call(trace, "get_value_bridge", { portco_id: portcoId });
    const rows = call(trace, "list_initiatives", { portco_id: portcoId, ai_only: null, stage: null }) as any[];
    const f = r.part_du_fonds;
    return {
      reply: `${r.participation} · investi ${f.investi.affichage}, valeur ${f.valeur.affichage}, distribué ${f.distribue.affichage} · MOIC ${f.moic_brut}, TRI ${f.tri_brut}.\nEBITDA cumulé de l'année : réel ${r.ebitda_cumul_annee.reel.affichage} vs budget ${r.ebitda_cumul_annee.budget.affichage} (${r.ebitda_cumul_annee.ecart_vs_budget_pct}).\n\nInitiatives :\n${bullet(
        rows.map((x) => `${x.nom} · ${x.stade} · prouvé ${x.ebitda_prouve_L5.affichage}`),
      )}`,
      trace,
    };
  }

  // IA : preuve, heures, coûts
  if (/\bia\b|intelligence|heure|copilote|prouv|token|ebitda ia/.test(q)) {
    const r = call(trace, "get_ai_overview");
    return {
      reply: `IA dans le portefeuille (${r.nombre_initiatives_ia} initiatives) :\n${bullet([
        `EBITDA prouvé (validé par le DAF, trace d'audit conforme) : ${r.ebitda_ia_prouve_L5.affichage}`,
        `En prévision, non prouvé : ${r.ebitda_ia_en_prevision_non_prouve.affichage} (cible ${r.ebitda_ia_cible.affichage})`,
        `Dépense récurrente : ${r.depense_ia_recurrente_par_an.affichage} / an · build cumulé ${r.build_cumule.affichage}`,
        `EBITDA prouvé / dépense récurrente : ${r.ratio_ebitda_prouve_sur_depense_recurrente ?? "–"}`,
        `Heures déclarées sans conversion P&L : ${r.heures_declarees_sans_conversion_pnl} (${r.avertissement_heures})`,
        `Point de départ non mesuré : ${r.initiatives_sans_baseline} · décisions non signées : ${r.decisions_non_signees}`,
      ])}`,
      trace,
    };
  }

  // Fonds
  if (/fonds|moic|tri\b|dpi|portefeuille|performance|participations?/.test(q)) {
    const r = call(trace, "get_fund_overview");
    return {
      reply: `${r.fonds} au ${r.date_valorisation} : investi ${r.investi.affichage}, valeur résiduelle ${r.valeur_residuelle.affichage}, distribué ${r.distribue.affichage}. MOIC brut ${r.moic_brut}, TRI brut ${r.tri_brut}, DPI ${r.dpi}.\n\n${bullet(
        r.participations.map((p: any) => `${p.nom} (${p.statut}) · MOIC ${p.moic_brut} · TRI ${p.tri_brut}`),
      )}`,
      trace,
    };
  }

  return {
    reply:
      "Démo sans modèle de langage : je reconnais les questions sur le fonds (MOIC, TRI), une participation (« pont de valeur de Bativia »), l'IA (« EBITDA IA prouvé »), une initiative citée par son nom (« la validation du pilotage du taux d'occupation est-elle fiable ? », « effet de la planification des intervenants contre le témoin ») et les décisions non signées.",
    trace,
  };
}

function describeInitiative(r: any): string {
  return `${r.nom} (${r.participation})\n${bullet([
    `${r.stade} · ${r.statut}${r.ia ? " · IA" : ""}`,
    `EBITDA cible ${r.ebitda_cible.affichage} · prévision ${r.ebitda_prevision_non_prouve.affichage} · prouvé ${r.ebitda_prouve_L5.affichage}`,
    `Décision : ${r.decision_manageriale} (${r.decision_signee ? "signée" : "non signée"})`,
    ...(r.mesure ? [`Mesure : ${r.mesure} · coût récurrent ${r.cout_recurrent_ia_par_an?.affichage ?? "–"} / an`] : []),
    ...(r.heures_declarees_activite ? [`Heures déclarées (activité, pas un gain P&L) : ${r.heures_declarees_activite}`] : []),
    ...(r.vigilance.length ? [`Vigilance : ${r.vigilance.map((a: string) => ALERT_LABEL[a] ?? a).join(", ")}`] : []),
  ])}`;
}
