import { connection } from "next/server";
import { cookies } from "next/headers";
import { ActorSwitcher } from "@/components/forms/actor-switcher";
import { ACTOR_COOKIE, listActors, resolveActor } from "@/lib/actors";
import { loadDataset } from "@/lib/db";

export async function ActorPanel() {
  await connection();
  const { portcos } = loadDataset();
  const current = resolveActor(portcos, (await cookies()).get(ACTOR_COOKIE)?.value);
  return <ActorSwitcher actors={listActors(portcos)} current={current.name} />;
}
