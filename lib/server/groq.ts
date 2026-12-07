// Chamada ao Groq (API compatível com a da OpenAI), com troca automática de modelo.

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";

/**
 * Modelos de chat liberados no plano gratuito do Groq (testados em dez/2026), em ordem de
 * qualidade nas conversas e correções. Os Llama ficaram fora: não estão disponíveis no plano gratuito.
 */
export const DEFAULT_MODELS = "openai/gpt-oss-120b,qwen/qwen3.8-27b,openai/gpt-oss-20b";

export interface ChatTurn {
  role: "system" | "user" | "assistant";
  content: string;
}

export type GroqResult =
  | { ok: true; reply: string; model: string }
  | { ok: false; status: number; error: string };

export function getModels(): string[] {
  return (process.env.GROQ_MODELS || DEFAULT_MODELS)
    .split(",")
    .map((m) => m.trim())
    .filter(Boolean);
}

export async function askGroq(
  messages: ChatTurn[],
  temperature: number,
  options: { json?: boolean; maxTokens?: number } = {},
): Promise<GroqResult> {
  const key = process.env.GROQ_API_KEY;
  if (!key) {
    return { ok: false, status: 500, error: "O servidor está sem a chave do Groq (GROQ_API_KEY)." };
  }

  let everyFailureWas429 = true;

  for (const model of getModels()) {
    const body: Record<string, unknown> = {
      model,
      messages,
      max_tokens: options.maxTokens ?? 300,
      temperature,
    };
    if (options.json) body.response_format = { type: "json_object" };
    // Modelos gpt-oss "pensam" antes de responder; pensamento curto economiza tokens.
    if (model.startsWith("openai/gpt-oss")) {
      body.reasoning_effort = "low";
      body.include_reasoning = false;
    }
    // Qwen 3 também "pensa"; aqui desligamos, para a resposta caber nos 300 tokens.
    if (model.startsWith("qwen/qwen3")) {
      body.reasoning_effort = "none";
    }

    let res: Response;
    try {
      res = await fetch(GROQ_URL, {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(25_000),
      });
    } catch (err) {
      console.error(`[groq] ${model}: falha de rede`, err);
      everyFailureWas429 = false;
      continue;
    }

    if (res.status === 429) {
      console.warn(`[groq] ${model}: limite atingido (429), tentando o próximo`);
      continue;
    }
    if (res.status === 401) {
      return { ok: false, status: 500, error: "A chave do Groq foi recusada. Confira a GROQ_API_KEY." };
    }
    if (!res.ok) {
      console.error(`[groq] ${model}: erro ${res.status}`, await res.text().catch(() => ""));
      everyFailureWas429 = false;
      continue;
    }

    const data = (await res.json().catch(() => null)) as {
      choices?: { message?: { content?: string | null } }[];
    } | null;
    const reply = data?.choices?.[0]?.message?.content?.trim();
    if (!reply) {
      console.error(`[groq] ${model}: resposta vazia`);
      everyFailureWas429 = false;
      continue;
    }
    return { ok: true, reply, model };
  }

  if (everyFailureWas429) {
    return { ok: false, status: 429, error: "Limite gratuito de hoje atingido, tente de novo mais tarde." };
  }
  return { ok: false, status: 502, error: "A IA não respondeu agora. Tente de novo em instantes." };
}
