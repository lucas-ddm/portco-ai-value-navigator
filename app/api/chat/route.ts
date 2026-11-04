import Anthropic from "@anthropic-ai/sdk";
import { answerWithoutLlm } from "@/lib/assistant-fallback";
import { SYSTEM_PROMPT, TOOLS, runTool } from "@/lib/chat-tools";

const MODEL = process.env.ANTHROPIC_MODEL ?? "claude-opus-5-5";
const MAX_TOOL_ROUNDS = 8;

type ChatTurn = { role: "user" | "assistant"; content: string };
export type ToolTrace = { name: string; input: unknown };

export async function POST(req: Request) {
  let turns: ChatTurn[];
  try {
    const body = (await req.json()) as { messages?: ChatTurn[] };
    turns = (body.messages ?? []).filter(
      (m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim(),
    );
  } catch {
    return Response.json({ error: "Requête invalide." }, { status: 400 });
  }
  if (!turns.length || turns[turns.length - 1].role !== "user") {
    return Response.json({ error: "Le dernier message doit venir de l'utilisateur." }, { status: 400 });
  }

  // Sans identifiants Anthropic : réponses gabarits construites sur les mêmes outils.
  if (!process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_AUTH_TOKEN) {
    return Response.json({ ...answerWithoutLlm(turns[turns.length - 1].content), mode: "sans_llm" });
  }

  const client = new Anthropic();
  const messages: Anthropic.Beta.BetaMessageParam[] = turns.map((t) => ({ role: t.role, content: t.content }));
  const trace: ToolTrace[] = [];

  try {
    for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
      const response = await client.beta.messages.create({
        model: MODEL,
        max_tokens: 16000,
        system: SYSTEM_PROMPT,
        tools: TOOLS,
        messages,
        output_config: { effort: "low" },
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
      });

      if (response.stop_reason === "refusal") {
        return Response.json({ reply: "Je ne peux pas répondre à cette demande.", trace });
      }
      if (response.stop_reason === "pause_turn") {
        messages.push({ role: "assistant", content: response.content });
        continue;
      }

      const toolUses = response.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use");
      if (response.stop_reason !== "tool_use" || toolUses.length === 0) {
        const reply = response.content
          .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
          .map((b) => b.text)
          .join("\n")
          .trim();
        return Response.json({ reply: reply || "(réponse vide)", trace });
      }

      messages.push({ role: "assistant", content: response.content });
      const results: Anthropic.Beta.BetaToolResultBlockParam[] = toolUses.map((t) => {
        trace.push({ name: t.name, input: t.input });
        try {
          const input = t.input && typeof t.input === "object" ? (t.input as Record<string, unknown>) : {};
          return { type: "tool_result", tool_use_id: t.id, content: JSON.stringify(runTool(t.name, input)) };
        } catch (e) {
          return { type: "tool_result", tool_use_id: t.id, content: `Erreur : ${(e as Error).message}`, is_error: true };
        }
      });
      messages.push({ role: "user", content: results });
    }
    return Response.json({ reply: "Trop d'appels d'outils pour une seule question, reformulez-la.", trace });
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) {
      return Response.json({ error: "Clé API Anthropic invalide." }, { status: 401 });
    }
    if (error instanceof Anthropic.RateLimitError) {
      return Response.json({ error: "Limite de débit atteinte, réessayez dans un instant." }, { status: 429 });
    }
    if (error instanceof Anthropic.APIError) {
      return Response.json({ error: `Erreur API Anthropic (${error.status}) : ${error.message}` }, { status: 502 });
    }
    const msg = (error as Error).message ?? "";
    if (/api key|apiKey|authToken|credentials/i.test(msg)) {
      return Response.json(
        { error: "Assistant non configuré : définissez ANTHROPIC_API_KEY dans .env.local puis relancez le serveur." },
        { status: 503 },
      );
    }
    return Response.json({ error: `Erreur inattendue : ${msg}` }, { status: 500 });
  }
}
