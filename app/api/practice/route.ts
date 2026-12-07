import { getLanguage, isLevel } from "@/lib/languages";
import { checkPassword, passwordErrorResponse } from "@/lib/server/auth";
import { askGroq } from "@/lib/server/groq";
import { PRACTICE_KINDS, buildPractice, type PracticeKind } from "@/lib/server/practice";

/** Pega o primeiro objeto JSON da resposta, mesmo que venha com texto em volta. */
function extractJson(reply: string): Record<string, unknown> | null {
  const start = reply.indexOf("{");
  const end = reply.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const parsed = JSON.parse(reply.slice(start, end + 1));
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return Response.json({ error: "Pedido inválido." }, { status: 400 });

  const auth = checkPassword(body.password);
  if (auth !== "ok") return passwordErrorResponse(auth);

  const lang = getLanguage(body.lang);
  const level = isLevel(body.level) ? body.level : "iniciante";
  const kind = body.kind as PracticeKind;
  if (!lang || !PRACTICE_KINDS.includes(kind)) {
    return Response.json({ error: "Exercício ou idioma inválido." }, { status: 400 });
  }

  const input = body.input && typeof body.input === "object" ? (body.input as Record<string, unknown>) : {};
  const request = buildPractice(kind, lang, level, input);
  if ("error" in request) return Response.json({ error: request.error }, { status: 400 });

  const result = await askGroq(
    [
      { role: "system", content: request.system },
      { role: "user", content: request.user },
    ],
    request.temperature,
    { json: true, maxTokens: request.maxTokens },
  );
  if (!result.ok) return Response.json({ error: result.error }, { status: result.status });

  const data = extractJson(result.reply);
  if (!data) {
    return Response.json({ error: "A IA devolveu uma resposta estranha. Tente de novo." }, { status: 502 });
  }
  return Response.json({ data, model: result.model });
}
