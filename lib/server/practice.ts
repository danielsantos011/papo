// Pedidos à IA para os exercícios. Todos devolvem JSON, para o app montar a tela.

import { getLanguage, getScenario, isLangId, type Language, type Level } from "@/lib/languages";

export type PracticeKind = "erros" | "frases" | "diario" | "leitura" | "conjugar" | "avaliar";
export const PRACTICE_KINDS: PracticeKind[] = ["erros", "frases", "diario", "leitura", "conjugar", "avaliar"];

export interface PracticeRequest {
  system: string;
  user: string;
  maxTokens: number;
  temperature: number;
}

const LEVEL: Record<Level, string> = {
  iniciante: "beginner (A1-A2)",
  intermediario: "intermediate (B1-B2)",
  avancado: "advanced (C1)",
};

const READING_LENGTH: Record<Level, string> = {
  iniciante: "60 to 80 words, very simple sentences",
  intermediario: "100 to 130 words",
  avancado: "150 to 180 words, natural style",
};

const PT = "Brazilian Portuguese";

const text = (x: unknown, max: number) => (typeof x === "string" ? x.trim().slice(0, max) : "");
const list = (x: unknown, maxItems: number, maxLen: number) =>
  (Array.isArray(x) ? x : [])
    .map((v) => text(v, maxLen))
    .filter(Boolean)
    .slice(0, maxItems);

export function buildPractice(
  kind: PracticeKind,
  lang: Language,
  level: Level,
  input: Record<string, unknown>,
): PracticeRequest | { error: string } {
  const L = lang.englishName;
  const lv = LEVEL[level];
  const words = list(input.words, 8, 60);
  const wordsLine = words.length ? ` Use some of these words the learner is studying: ${words.join(", ")}.` : "";

  switch (kind) {
    case "erros": {
      const ms = (Array.isArray(input.mistakes) ? input.mistakes : [])
        .slice(0, 6)
        .map((m) => (m && typeof m === "object" ? (m as Record<string, unknown>) : {}))
        .map((m) => ({ original: text(m.original, 300), correction: text(m.correction, 400) }))
        .filter((m) => m.correction);
      if (!ms.length) return { error: "Nenhum erro para praticar." };
      return {
        system: [
          `You create grammar practice for a Brazilian learner of ${L} (${lv}).`,
          "For EACH past mistake (what the learner wrote → the correction), write ONE new short exercise that tests the same rule with a different sentence.",
          `Reply ONLY with JSON: {"items":[{"category":"<short name of the rule in ${PT}, e.g. Gênero dos substantivos>","instruction":"<short instruction in ${PT}>","prompt":"<a ${L} sentence with one error to fix, or with ___ to fill>","answer":"<the complete correct ${L} sentence>","explanation":"<max 18 words in ${PT}>"}]}`,
          "Keep the same order and number of items as the mistakes.",
        ].join("\n"),
        user: ms.map((m, i) => `${i + 1}. Learner wrote: ${m.original || "?"}\n   Correction: ${m.correction}`).join("\n"),
        maxTokens: 700,
        temperature: 0.5,
      };
    }

    case "frases": {
      const bridge = getLanguage(isLangId(input.bridge) ? input.bridge : "en") || getLanguage("en")!;
      return {
        system: [
          `Write 5 short, natural, everyday ${L} sentences for a ${lv} learner, for listening and dictation practice.${wordsLine}`,
          `Reply ONLY with JSON: {"sentences":[{"text":"<${L} sentence>","translation":"<${bridge.englishName} translation>"}]}`,
        ].join("\n"),
        user: "Generate the sentences.",
        maxTokens: 500,
        temperature: 0.9,
      };
    }

    case "diario": {
      const entry = text(input.text, 800);
      if (!entry) return { error: "Escreva o texto do diário primeiro." };
      return {
        system: [
          `You are a kind ${L} teacher correcting a diary entry written by a Brazilian learner (${lv}).`,
          `Reply ONLY with JSON: {"corrected":"<the full corrected text in ${L}, natural but close to the original>","changes":[{"original":"<wrong fragment>","corrected":"<fixed fragment>","explanation":"<max 15 words in ${PT}>"}],"comment":"<one encouraging sentence in ${PT} with one tip>"}`,
          "At most 6 changes, the most important ones. If there are no mistakes, use an empty changes list.",
        ].join("\n"),
        user: entry,
        maxTokens: 800,
        temperature: 0.3,
      };
    }

    case "leitura": {
      const topic = text(input.topic, 80) || "everyday life";
      return {
        system: [
          `Write a short graded reading text in ${L} for a ${lv} learner about: ${topic}. Length: ${READING_LENGTH[level]}.${wordsLine}`,
          `Then write 3 multiple-choice comprehension questions in ${L}, each with 3 options.`,
          `Reply ONLY with JSON: {"title":"<${L} title>","text":"<the text, paragraphs separated by \\n>","questions":[{"question":"...","options":["...","...","..."],"answer":<index 0-2 of the right option>}]}`,
        ].join("\n"),
        user: "Write the reading.",
        maxTokens: 900,
        temperature: 0.8,
      };
    }

    case "conjugar": {
      const verbs = list(input.verbs, 6, 40);
      return {
        system: [
          `Create 5 verb conjugation exercises in ${L} for a ${lv} learner${verbs.length ? ` using these verbs: ${verbs.join(", ")}` : " using common, useful verbs"}. Mix tenses suited to the level.`,
          "Each exercise is a short sentence with a blank ___ followed by the infinitive in parentheses.",
          `Reply ONLY with JSON: {"items":[{"instruction":"<in ${PT}, e.g. Conjugue no presente>","prompt":"<sentence with ___ (infinitive)>","answer":"<the complete correct ${L} sentence>","explanation":"<max 12 words in ${PT}>"}]}`,
        ].join("\n"),
        user: "Create the exercises.",
        maxTokens: 600,
        temperature: 0.7,
      };
    }

    case "avaliar": {
      const scenario = getScenario(input.scenario);
      const lines = list(input.lines, 12, 400);
      if (!lines.length) return { error: "Converse um pouco antes de pedir a avaliação." };
      return {
        system: [
          `You evaluate a Brazilian learner's ${L} (${lv}) in a role-play${scenario ? `: ${scenario.situation}` : "."}`,
          `Reply ONLY with JSON: {"score":<integer 0-10>,"strengths":["<${PT}>"],"improve":["<${PT}, quoting the correct ${L} form>"],"tip":"<one useful ${L} phrase for this situation, with its meaning in ${PT}>"}`,
          "At most 3 strengths and 3 improvements. Be encouraging and specific.",
        ].join("\n"),
        user: "Learner's messages:\n" + lines.map((l) => `- ${l}`).join("\n"),
        maxTokens: 600,
        temperature: 0.3,
      };
    }
  }
}
