"use client";
import { useTransition } from "react";
import { UserRound } from "lucide-react";
import { setActorAction } from "@/app/actions";
import type { Actor } from "@/lib/actors";

export function ActorSwitcher({ actors, current }: { actors: Actor[]; current: string }) {
  const [pending, start] = useTransition();
  return (
    <label className="flex flex-col gap-1 px-3 text-xs text-muted-foreground">
      <span className="flex items-center gap-1">
        <UserRound className="size-3.5" aria-hidden /> Vous agissez en tant que
      </span>
      <select
        className="h-8 w-full rounded-md border border-border bg-surface px-2 text-xs text-foreground"
        value={current}
        disabled={pending}
        onChange={(e) => {
          const fd = new FormData();
          fd.set("actor", e.target.value);
          start(() => setActorAction(fd));
        }}
      >
        {actors.map((a) => (
          <option key={a.name} value={a.name}>
            {a.label}
          </option>
        ))}
      </select>
    </label>
  );
}
