import type { LangId, Level, Mode } from "@/lib/languages";

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

async function post<T>(url: string, payload: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new ApiError("Sem conexão com o servidor. Verifique sua internet.", 0);
  }
  const data = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!res.ok || !data) {
    throw new ApiError(data?.error || "Algo deu errado. Tente de novo.", res.status);
  }
  return data;
}

export function checkPassword(password: string) {
  return post<{ ok: true }>("/api/auth", { password });
}

export function askAI(params: {
  password: string;
  mode: Mode;
  lang: LangId;
  level: Level;
  messages: { role: "user" | "assistant"; content: string }[];
}) {
  return post<{ reply: string; model: string }>("/api/chat", params);
}

export interface VocabAIResult {
  word: string;
  wordClass: string;
  translations: Partial<Record<LangId, string>>;
  sentence: string;
  sentenceTranslation: string;
  notes: string;
  model: string;
}

export function askVocabAI(params: {
  password: string;
  lang: LangId;
  word: string;
  wordClass: string;
  sentence: string;
  bridges: LangId[];
}) {
  return post<VocabAIResult>("/api/vocab", params);
}

export function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "Algo deu errado. Tente de novo.";
}

export function uid(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}
