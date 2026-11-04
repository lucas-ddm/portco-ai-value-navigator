"use client";
import { useActionState } from "react";
import { LogIn } from "lucide-react";
import { loginAction } from "@/app/actions";
import { ActionForm, inputClass, labelClass } from "@/components/forms/feedback";
import { Button } from "@/components/ui/button";
import type { Actor } from "@/lib/actors";

export function LoginForm({ actors, next }: { actors: Actor[]; next: string }) {
  const [state, action, pending] = useActionState(loginAction, null);
  return (
    <ActionForm action={action} className="space-y-4">
      <input type="hidden" name="next" value={next} />
      <label className={labelClass}>
        Utilisateur
        <select name="name" className={inputClass} required>
          {actors.map((a) => (
            <option key={a.name} value={a.name}>
              {a.label}
            </option>
          ))}
        </select>
      </label>
      <label className={labelClass}>
        Mot de passe
        <input name="password" type="password" autoComplete="current-password" required className={inputClass} />
      </label>
      {state?.error ? (
        <p className="text-sm text-critical" role="alert">
          {state.error}
        </p>
      ) : null}
      <Button type="submit" disabled={pending} className="w-full">
        <LogIn className="size-4" aria-hidden /> Se connecter
      </Button>
    </ActionForm>
  );
}
