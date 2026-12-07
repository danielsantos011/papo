import { getLanguage, getScenario, isLevel, isMode } from "@/lib/languages";
import { checkPassword, passwordErrorResponse } from "@/lib/server/auth";
import { askGroq, type ChatTurn } from "@/lib/server/groq";
import { conversationPrompt, pronunciationPrompt } from "@/lib/server/prompts";

const HISTORY_LIMIT = 6;
const MAX_CHARS = 1000;

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return Response.json({ error: "Pedido inválido." }, { status: 400 });

  const auth = checkPassword(body.password);
  if (auth !== "ok") return passwordErrorResponse(auth);

  const lang = getLanguage(body.lang);
  const { level, mode } = body;
  if (!lang || !isLevel(level) || !isMode(mode)) {
    return Response.json({ error: "Idioma, nível ou modo inválido." }, { status: 400 });
  }

  // Só as últimas mensagens, só papéis válidos, tamanho limitado.
  const raw = Array.isArray(body.messages) ? body.messages : [];
  const history: ChatTurn[] = raw
    .filter(
      (m): m is { role: "user" | "assistant"; content: string } =>
        !!m &&
        typeof m === "object" &&
        (m.role === "user" || m.role === "assistant") &&
        typeof m.content === "string" &&
        m.content.trim().length > 0,
    )
    .slice(mode === "pronuncia" ? -1 : -HISTORY_LIMIT)
    .map((m) => ({ role: m.role, content: m.content.trim().slice(0, MAX_CHARS) }));

  if (history.length === 0 || history[history.length - 1].role !== "user") {
    return Response.json({ error: "Escreva uma mensagem primeiro." }, { status: 400 });
  }

  const system =
    mode === "pronuncia"
      ? pronunciationPrompt(lang, level)
      : conversationPrompt(lang, level, getScenario(body.scenario));
  const result = await askGroq(
    [{ role: "system", content: system }, ...history],
    mode === "pronuncia" ? 0.3 : 0.8,
  );

  if (!result.ok) return Response.json({ error: result.error }, { status: result.status });
  return Response.json({ reply: result.reply, model: result.model });
}
