"use client";
import { useRef, useState } from "react";
import { Loader2, Send, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Turn = {
  role: "user" | "assistant";
  content: string;
  trace?: { name: string; input: unknown }[];
  error?: boolean;
  offline?: boolean;
};

const SUGGESTIONS = [
  "Combien d'EBITDA IA est réellement prouvé dans le portefeuille ?",
  "Explique le pont de valeur de Bativia Services.",
  "Le copilote de Nordis crée-t-il de la valeur ?",
  "Quelles initiatives IA sont bloquées par une décision non signée ?",
  "La validation du pilotage du taux d'occupation des consultants est-elle fiable ?",
  "Quel est l'effet mesuré de la planification des intervenants contre le groupe témoin ?",
];

export function Chat() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  async function send(text: string) {
    const question = text.trim();
    if (!question || loading) return;
    const history = [...turns.filter((t) => !t.error), { role: "user" as const, content: question }];
    setTurns((t) => [...t, { role: "user", content: question }]);
    setInput("");
    setLoading(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history.map(({ role, content }) => ({ role, content })) }),
      });
      const data = await res.json();
      setTurns((t) => [
        ...t,
        data.error
          ? { role: "assistant", content: data.error, error: true }
          : { role: "assistant", content: data.reply, trace: data.trace, offline: data.mode === "sans_llm" },
      ]);
    } catch {
      setTurns((t) => [...t, { role: "assistant", content: "Le serveur ne répond pas.", error: true }]);
    } finally {
      setLoading(false);
      requestAnimationFrame(() => endRef.current?.scrollIntoView({ behavior: "smooth" }));
    }
  }

  return (
    <div className="flex min-h-[60vh] flex-col rounded-xl border border-border bg-surface">
      <div className="flex-1 space-y-4 p-4">
        {turns.length === 0 ? (
          <div className="grid gap-2 sm:grid-cols-2">
            {SUGGESTIONS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => send(s)}
                className="rounded-lg border border-border px-3 py-2 text-left text-sm text-muted-foreground hover:bg-surface-2 hover:text-foreground"
              >
                {s}
              </button>
            ))}
          </div>
        ) : null}
        {turns.map((t, i) => (
          <div key={i} className={cn("flex", t.role === "user" ? "justify-end" : "justify-start")}>
            <div
              className={cn(
                "max-w-[85%] whitespace-pre-wrap rounded-lg px-3 py-2 text-sm",
                t.role === "user" ? "bg-primary text-primary-foreground" : "bg-surface-2",
                t.error && "border border-critical/40 bg-critical/10 text-critical",
              )}
            >
              {t.content}
              {t.offline ? (
                <div className="mt-2 text-[11px] text-muted-foreground">Réponse automatique (démo sans modèle de langage)</div>
              ) : null}
              {t.trace?.length ? (
                <div className="mt-2 flex flex-wrap gap-1 border-t border-border pt-2 text-[11px] text-muted-foreground">
                  <Wrench className="size-3" aria-hidden /> Chiffres issus de :
                  {t.trace.map((c, j) => (
                    <code key={j} className="rounded bg-surface px-1">
                      {c.name}({Object.values((c.input as Record<string, unknown>) ?? {}).filter((v) => v !== null).join(", ")})
                    </code>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        ))}
        {loading ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden /> Interrogation des fonctions de calcul…
          </div>
        ) : null}
        <div ref={endRef} />
      </div>
      <form
        className="flex gap-2 border-t border-border p-3"
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Posez une question sur le fonds, une participation ou une initiative…"
          className="h-9 flex-1 rounded-md border border-border bg-background px-3 text-sm outline-none focus:border-primary"
        />
        <Button type="submit" disabled={loading || !input.trim()} size="icon" aria-label="Envoyer">
          <Send className="size-4" />
        </Button>
      </form>
    </div>
  );
}
