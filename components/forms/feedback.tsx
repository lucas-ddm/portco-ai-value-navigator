"use client";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import type { ActionState } from "@/app/actions";

export function Feedback({ state }: { state: ActionState }) {
  if (!state) return null;
  return state.ok ? (
    <p className="flex items-start gap-1.5 text-xs text-good-text" role="status">
      <CheckCircle2 className="mt-px size-3.5 shrink-0" aria-hidden /> {state.message}
    </p>
  ) : (
    <p className="flex items-start gap-1.5 text-xs text-critical" role="alert">
      <AlertTriangle className="mt-px size-3.5 shrink-0" aria-hidden /> {state.error}
    </p>
  );
}

export const inputClass =
  "h-8 w-full rounded-md border border-border bg-background px-2 text-sm outline-none focus:border-primary disabled:opacity-60";
export const labelClass = "flex flex-col gap-1 text-xs text-muted-foreground";
