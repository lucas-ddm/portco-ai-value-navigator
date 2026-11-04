// Personnes qui peuvent agir dans le cockpit (prototype sans authentification :
// l'utilisateur choisit qui il est). Les droits sont vérifiés côté serveur.
import type { Portco } from "./types";

export type Actor = { name: string; role: "daf" | "associe" | "operations"; label: string; portcoId?: string };

export const ACTOR_COOKIE = "navigator_actor";
export const OPERATIONS_ACTOR = "Équipe opérations du fonds";

export function listActors(portcos: Portco[]): Actor[] {
  const partners = [...new Set(portcos.map((p) => p.deal_partner))].sort();
  return [
    ...partners.map((name) => ({ name, role: "associe" as const, label: `${name} · associé(e)` })),
    { name: OPERATIONS_ACTOR, role: "operations" as const, label: OPERATIONS_ACTOR },
    ...portcos
      .filter((p) => p.status === "active")
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((p) => ({ name: p.cfo, role: "daf" as const, label: `${p.cfo} · DAF ${p.name}`, portcoId: p.id })),
  ];
}

export function resolveActor(portcos: Portco[], name: string | undefined): Actor {
  const actors = listActors(portcos);
  return actors.find((a) => a.name === name) ?? actors.find((a) => a.role === "operations")!;
}
