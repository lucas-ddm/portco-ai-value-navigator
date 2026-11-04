"use client";
import { useActionState } from "react";
import { RotateCcw } from "lucide-react";
import { resetDemoAction } from "@/app/actions";

export function ResetDemo() {
  const [state, action, pending] = useActionState(resetDemoAction, null);
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!confirm("Effacer toutes les saisies et revenir aux données de démonstration ?")) e.preventDefault();
      }}
      className="px-3"
    >
      <button
        type="submit"
        disabled={pending}
        className="flex items-center gap-1.5 text-[11px] text-subtle underline-offset-2 hover:text-foreground hover:underline"
      >
        <RotateCcw className="size-3" aria-hidden /> Réinitialiser les données de démo
      </button>
      {state?.ok ? <p className="mt-1 text-[11px] text-good-text">{state.message}</p> : null}
    </form>
  );
}
