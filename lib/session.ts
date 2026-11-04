// Utilisateur courant côté serveur.
// - Connexion activée (NAVIGATOR_PASSWORD) : nom lu dans le cookie de session signé.
// - Mode démo : nom choisi dans le sélecteur (cookie simple).
import { cookies } from "next/headers";
import { ACTOR_COOKIE, listActors, resolveActor, type Actor } from "./actors";
import { SESSION_COOKIE, authEnabled, readSession } from "./auth";
import { loadDataset } from "./db";

/** Utilisateur connecté, ou null si la connexion est requise et absente. */
export async function getSessionActor(): Promise<Actor | null> {
  const store = await cookies();
  const { portcos } = loadDataset();
  if (!authEnabled()) return resolveActor(portcos, store.get(ACTOR_COOKIE)?.value);
  const name = await readSession(store.get(SESSION_COOKIE)?.value);
  return listActors(portcos).find((a) => a.name === name) ?? null;
}

/** Utilisateur courant ; lève une erreur si la connexion est requise et absente. */
export async function getCurrentActor(): Promise<Actor> {
  const actor = await getSessionActor();
  if (!actor) throw new Error("Session expirée : reconnectez-vous.");
  return actor;
}
