import { connection } from "next/server";
import { LogOut, UserRound } from "lucide-react";
import { logoutAction } from "@/app/actions";
import { ActorSwitcher } from "@/components/forms/actor-switcher";
import { ResetDemo } from "@/components/forms/reset-demo";
import { listActors } from "@/lib/actors";
import { authEnabled } from "@/lib/auth";
import { loadDataset } from "@/lib/db";
import { getSessionActor } from "@/lib/session";

export async function ActorPanel() {
  await connection();
  const actor = await getSessionActor();
  if (!authEnabled()) {
    return (
      <>
        <ActorSwitcher actors={listActors(loadDataset().portcos)} current={actor!.name} />
        <ResetDemo />
      </>
    );
  }
  if (!actor) return null;
  return (
    <div className="space-y-1 px-3 text-xs text-muted-foreground">
      <div className="flex items-center gap-1">
        <UserRound className="size-3.5" aria-hidden /> Connecté
      </div>
      <div className="text-sm text-foreground">{actor.label}</div>
      <form action={logoutAction}>
        <button type="submit" className="flex items-center gap-1 text-[11px] text-subtle hover:text-foreground hover:underline">
          <LogOut className="size-3" aria-hidden /> Se déconnecter
        </button>
      </form>
    </div>
  );
}
