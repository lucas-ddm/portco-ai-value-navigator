// Fiche cible (une page, prête pour le comité) et lettre d'approche au dirigeant.
// Les faits chiffrés sont mis en forme ici, de façon déterministe, à partir de
// lib/sourcing/scoring.ts ; Claude rédige la prose sans calculer ni inventer de chiffre.
// Sans clé API : gabarit rempli avec les mêmes faits.
import Anthropic from "@anthropic-ai/sdk";
import { date, meur, pct } from "../format";
import { EFFECTIF_TRANCHES, REGIONS } from "./referentiels";
import { FLAG_LABEL, OWNERSHIP_LABEL, type ScoredCompany } from "./scoring";
import type { BodaccEvent, Company, Thesis } from "./types";

const MODEL = process.env.ANTHROPIC_MODEL ?? "claude-opus-5-5";

export type BriefInput = { thesis: Thesis; company: Company; scored: ScoredCompany; events: BodaccEvent[] };

/** Faits vérifiables, une ligne par fait, déjà formatés (source : registres publics). */
export function factSheet({ thesis, company: c, scored }: BriefInput): string[] {
  const f = scored.facts;
  const s = scored.scores;
  const lines = [
    `Thèse : ${thesis.name}`,
    `Raison d'être de la thèse : ${thesis.rationale || "non renseignée"}`,
    `Entreprise : ${c.name} (SIREN ${c.siren})`,
    `Activité (NAF) : ${c.naf ?? "–"}`,
    `Siège : ${[c.siegeCommune, c.siegeCodePostal].filter(Boolean).join(" ")}${c.siegeRegion ? `, ${REGIONS[c.siegeRegion] ?? c.siegeRegion}` : ""}`,
    `Création : ${date(c.dateCreation)}${f.companyAge !== null ? ` (${f.companyAge} ans)` : ""}`,
    `Effectif : ${c.effectifTranche ? `${EFFECTIF_TRANCHES[c.effectifTranche]?.label ?? c.effectifTranche} salariés` : "non diffusé"}${c.effectifYear ? ` (${c.effectifYear})` : ""}`,
    `Établissements ouverts : ${c.nbEtablissementsOuverts}`,
    `Catégorie INSEE : ${c.categorie ?? "–"}`,
    f.caKeur !== null ? `Chiffre d'affaires ${f.latestYear} : ${meur(f.caKeur)}` : "Chiffre d'affaires : non publié",
    f.resultatNetKeur !== null ? `Résultat net ${f.latestYear} : ${meur(f.resultatNetKeur)} (marge nette ${pct(f.netMargin)})` : "Résultat net : non publié",
    f.cagr !== null ? `Croissance annuelle moyenne du CA ${f.cagrFromYear}-${f.cagrToYear} : ${pct(f.cagr)}` : "Croissance du CA : un seul exercice publié, non calculable",
    `Actionnariat probable : ${OWNERSHIP_LABEL[f.ownership]}`,
    f.seniorExecutive
      ? `Dirigeant exécutif le plus âgé : ${f.seniorExecutive.name}, ${f.seniorExecutive.role ?? "dirigeant"}, ${f.seniorExecutive.age} ans`
      : "Âge des dirigeants : non publié",
    `Notes /100 — globale ${s.global ?? "–"}, taille & rentabilité ${s.taille ?? "–"}, dynamique ${s.dynamique ?? "n.d."}, transmission ${s.transmission ?? "–"} (couverture des données ${pct(s.coverage, 0)})`,
    `Alertes : ${scored.flags.length ? scored.flags.map((x) => FLAG_LABEL[x]).join(", ") : "aucune"}`,
  ];
  return lines;
}

function recentEvents(events: BodaccEvent[]): string[] {
  return events
    .filter((e) => e.family !== "dpc")
    .slice(0, 6)
    .map((e) => `${date(e.date)} — ${e.label}${e.detail ? ` : ${e.detail}` : ""}`);
}

const SYSTEM = `Tu es analyste dans un fonds de private equity mid-market français. Tu écris en français, ton sobre et factuel.
Règles absolues :
- Tu n'utilises QUE les faits fournis. Tu ne calcules aucun chiffre et n'en inventes aucun (pas d'EBITDA, de valorisation, de multiple, de part de marché).
- Quand une donnée manque, tu l'écris comme un point à vérifier.
- Les notes sont des indicateurs de priorité de sourcing, pas une évaluation de l'entreprise.
- Pas de markdown lourd : titres courts suivis de deux-points, listes à tirets.`;

const FICHE_INSTRUCTIONS = `Rédige une fiche cible d'une page pour le comité d'investissement, avec exactement ces rubriques :
Synthèse : (2 phrases)
Adéquation à la thèse :
Profil financier : (reprends les chiffres fournis tels quels)
Transmission et actionnariat :
Signaux BODACC :
Points à vérifier en diligence : (4 à 6 tirets)
Angle d'approche : (1 à 2 phrases)`;

const LETTRE_INSTRUCTIONS = `Rédige une lettre d'approche au dirigeant (180 mots maximum), formule d'appel « Madame, Monsieur, ».
Elle commence par la thèse du fonds et ce qu'il apporte à une entreprise de ce métier (build-up, structuration, accompagnement de la transmission), pas par la taille du fonds.
Interdits : mentionner l'âge du dirigeant, un chiffre de l'entreprise, une note ou une alerte ; supposer une intention de vendre.
Termine par une proposition d'échange de 30 minutes, signée « [Prénom Nom], [Fonds] ».`;

export function buildPrompt(kind: "fiche" | "lettre", input: BriefInput): string {
  const events = recentEvents(input.events);
  return [
    kind === "fiche" ? FICHE_INSTRUCTIONS : LETTRE_INSTRUCTIONS,
    "",
    "Faits (registres publics : Sirene, RNE, BODACC) :",
    ...factSheet(input).map((l) => `- ${l}`),
    "",
    "Annonces BODACC récentes (hors dépôts de comptes) :",
    ...(events.length ? events.map((l) => `- ${l}`) : ["- aucune"]),
  ].join("\n");
}

export function fallbackBrief(kind: "fiche" | "lettre", input: BriefInput): string {
  const { thesis, company: c, scored } = input;
  if (kind === "lettre") {
    return [
      "Madame, Monsieur,",
      "",
      `Notre fonds investit aux côtés de dirigeants d'entreprises de ${thesis.name.split("—")[0].trim().toLowerCase()}. ${thesis.rationale}`,
      "",
      `Le parcours de ${c.name} a retenu notre attention. Nous accompagnons les dirigeants dans la durée : croissance externe, structuration des fonctions support, et préparation de la transmission quand elle se présente, au rythme choisi par l'entreprise.`,
      "",
      "Seriez-vous disponible pour un échange de 30 minutes dans les prochaines semaines, sans engagement, pour vous présenter notre approche et mieux comprendre vos priorités ?",
      "",
      "Bien cordialement,",
      "[Prénom Nom], [Fonds]",
    ].join("\n");
  }
  const events = recentEvents(input.events);
  const missing = [
    scored.facts.caKeur === null && "chiffre d'affaires et marges (comptes non publiés)",
    scored.facts.cagr === null && "historique de croissance (un seul exercice disponible)",
    !scored.facts.seniorExecutive && "âge et rôle des dirigeants",
    scored.facts.ownership === "holding" && "nature de la holding de tête (familiale, managériale ou fonds)",
  ].filter(Boolean) as string[];
  return [
    "Faits clés :",
    ...factSheet(input).slice(2).map((l) => `- ${l}`),
    "",
    "Signaux BODACC :",
    ...(events.length ? events.map((l) => `- ${l}`) : ["- aucune annonce hors dépôts de comptes sur 5 ans"]),
    "",
    "Points à vérifier en diligence :",
    ...[...missing, "EBITDA retraité et qualité des revenus récurrents", "dépendance clients et fournisseurs", "équipe de direction en place après transmission"].map(
      (l) => `- ${l}`,
    ),
  ].join("\n");
}

export async function generateBrief(kind: "fiche" | "lettre", input: BriefInput): Promise<{ text: string; mode: "llm" | "sans_llm" }> {
  if (!process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_AUTH_TOKEN) {
    return { text: fallbackBrief(kind, input), mode: "sans_llm" };
  }
  const client = new Anthropic();
  const response = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 4000,
    system: SYSTEM,
    messages: [{ role: "user", content: buildPrompt(kind, input) }],
    output_config: { effort: "low" },
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
  });
  const text = response.content
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
    .map((b) => b.text)
    .join("\n")
    .trim();
  if (response.stop_reason === "refusal" || !text) return { text: fallbackBrief(kind, input), mode: "sans_llm" };
  return { text, mode: "llm" };
}
