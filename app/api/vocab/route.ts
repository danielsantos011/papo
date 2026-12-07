import { WORD_CLASSES, bridgeLanguages, getLanguage, isLangId, type LangId } from "@/lib/languages";
import { checkPassword, passwordErrorResponse } from "@/lib/server/auth";
import { askGroq } from "@/lib/server/groq";
import { vocabularyPrompt } from "@/lib/server/prompts";

const text = (x: unknown, max: number) => (typeof x === "string" ? x.trim().slice(0, max) : "");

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
  const word = text(body.word, 80);
  if (!lang || !word) return Response.json({ error: "Informe o idioma e a palavra." }, { status: 400 });

  const requested = Array.isArray(body.bridges) ? body.bridges.filter(isLangId) : [];
  let bridgeIds = [...new Set(requested)].filter((id) => id !== lang.id).slice(0, 2) as LangId[];
  if (!bridgeIds.length) bridgeIds = bridgeLanguages(lang.id, []);
  const bridges = bridgeIds.map((id) => getLanguage(id)!);

  const wordClass = text(body.wordClass, 30);
  const sentence = text(body.sentence, 200);

  const result = await askGroq(
    [
      { role: "system", content: vocabularyPrompt(lang, bridges) },
      {
        role: "user",
        content: `Word: ${word}\nClass: ${wordClass || "?"}\nSentence: ${sentence || "(none)"}`,
      },
    ],
    0.2,
    { json: true },
  );
  if (!result.ok) return Response.json({ error: result.error }, { status: result.status });

  const data = extractJson(result.reply);
  if (!data) {
    return Response.json({ error: "A IA devolveu uma resposta estranha. Tente de novo." }, { status: 502 });
  }

  const rawTranslations = (data.translations && typeof data.translations === "object" ? data.translations : {}) as Record<
    string,
    unknown
  >;
  const translations: Partial<Record<LangId, string>> = {};
  for (const id of bridgeIds) {
    const t = text(rawTranslations[id], 120);
    if (t) translations[id] = t;
  }
  const cls = text(data.class, 30).toLowerCase();

  return Response.json({
    word: text(data.word, 80),
    wordClass: (WORD_CLASSES as readonly string[]).includes(cls) ? cls : "",
    translations,
    sentence: text(data.sentence, 240),
    sentenceTranslation: text(data.sentenceTranslation, 240),
    notes: text(data.notes, 240),
    model: result.model,
  });
}
