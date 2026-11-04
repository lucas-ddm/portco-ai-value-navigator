// Acteur courant côté serveur (lecture du cookie).
import { cookies } from "next/headers";
import { ACTOR_COOKIE, resolveActor, type Actor } from "./actors";
import { loadDataset } from "./db";

export async function getCurrentActor(): Promise<Actor> {
  return resolveActor(loadDataset().portcos, (await cookies()).get(ACTOR_COOKIE)?.value);
}
