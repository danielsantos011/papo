// Funções de apoio dos exercícios (no navegador).

import { askPractice, type PracticeKind } from "@/lib/api";
import { bridgeLanguages, type LangId, type Language, type Level } from "@/lib/languages";
import { shuffle } from "@/lib/store";
import { vocab } from "@/lib/vocab";

export interface PracticeContext {
  lang: Language;
  level: Level;
  studied: LangId[];
  password: string;
  onUnauthorized: () => void;
}

export interface ExerciseItem {
  instruction: string;
  prompt: string;
  answer: string;
  explanation?: string;
  category?: string;
}

export interface Sentence {
  text: string;
  translation: string;
}

const str = (x: unknown) => (typeof x === "string" ? x.trim() : "");
const arr = (x: unknown): Record<string, unknown>[] =>
  Array.isArray(x) ? x.filter((v) => v && typeof v === "object") : [];

export class IncompleteError extends Error {
  constructor() {
    super("A IA devolveu um exercício incompleto. Tente de novo.");
  }
}

async function request<T>(
  ctx: PracticeContext,
  kind: PracticeKind,
  input: Record<string, unknown>,
  parse: (data: Record<string, unknown>) => T | null,
): Promise<T> {
  const { data } = await askPractice({ password: ctx.password, kind, lang: ctx.lang.id, level: ctx.level, input });
  const parsed = parse(data);
  if (!parsed) throw new IncompleteError();
  return parsed;
}

function parseItems(data: Record<string, unknown>): ExerciseItem[] | null {
  const items = arr(data.items)
    .map((i) => ({
      instruction: str(i.instruction),
      prompt: str(i.prompt),
      answer: str(i.answer),
      explanation: str(i.explanation),
      category: str(i.category),
    }))
    .filter((i) => i.prompt && i.answer);
  return items.length ? items : null;
}

/** Palavras do vocabulário que ainda não estão dominadas (para a IA usar). */
export function studyWords(lang: LangId, max = 8): string[] {
  return vocab
    .all()
    .filter((e) => e.lang === lang && e.status !== "dominado")
    .slice(0, max)
    .map((e) => e.word);
}

export function mistakeExercises(ctx: PracticeContext, list: { original: string; correction: string }[]) {
  return request(ctx, "erros", { mistakes: list }, parseItems);
}

export function conjugationExercises(ctx: PracticeContext, verbs: string[]) {
  return request(ctx, "conjugar", { verbs }, parseItems);
}

/** Frases para ditado/repetição: primeiro as do seu vocabulário, depois completa com a IA. */
export async function practiceSentences(ctx: PracticeContext, count: number): Promise<Sentence[]> {
  const own = shuffle(
    vocab
      .all()
      .filter((e) => e.lang === ctx.lang.id && e.sentence && e.status !== "dominado")
      .map((e) => ({ text: e.sentence, translation: e.sentenceTranslation })),
  ).slice(0, Math.ceil(count / 2));
  if (own.length >= count) return own;
  const generated = await request(
    ctx,
    "frases",
    { words: studyWords(ctx.lang.id), bridge: bridgeLanguages(ctx.lang.id, ctx.studied)[0] },
    (data) => {
      const s = arr(data.sentences)
        .map((x) => ({ text: str(x.text), translation: str(x.translation) }))
        .filter((x) => x.text);
      return s.length ? s : null;
    },
  );
  return shuffle([...own, ...generated.slice(0, count - own.length)]);
}

export interface DiaryCorrection {
  corrected: string;
  changes: { original: string; corrected: string; explanation: string }[];
  comment: string;
}

export function correctDiary(ctx: PracticeContext, text: string) {
  return request<DiaryCorrection>(ctx, "diario", { text }, (data) => {
    const corrected = str(data.corrected);
    if (!corrected) return null;
    return {
      corrected,
      comment: str(data.comment),
      changes: arr(data.changes)
        .map((c) => ({ original: str(c.original), corrected: str(c.corrected), explanation: str(c.explanation) }))
        .filter((c) => c.corrected && c.original.toLocaleLowerCase() !== c.corrected.toLocaleLowerCase()),
    };
  });
}

export interface Reading {
  title: string;
  text: string;
  questions: { question: string; options: string[]; answer: number }[];
}

export function makeReading(ctx: PracticeContext, topic: string) {
  return request<Reading>(ctx, "leitura", { topic, words: studyWords(ctx.lang.id, 6) }, (data) => {
    const text = str(data.text);
    if (!text) return null;
    return {
      title: str(data.title),
      text,
      questions: arr(data.questions)
        .map((q) => ({
          question: str(q.question),
          options: (Array.isArray(q.options) ? q.options : []).map(str).filter(Boolean),
          answer: typeof q.answer === "number" ? q.answer : Number(q.answer) || 0,
        }))
        .filter((q) => q.question && q.options.length >= 2 && q.answer >= 0 && q.answer < q.options.length),
    };
  });
}

export interface Evaluation {
  score: number;
  strengths: string[];
  improve: string[];
  tip: string;
}

export function evaluateScene(ctx: PracticeContext, scenario: string, lines: string[]) {
  return request<Evaluation>(ctx, "avaliar", { scenario, lines }, (data) => {
    const score = Math.max(0, Math.min(10, Math.round(Number(data.score))));
    if (Number.isNaN(score)) return null;
    const strs = (x: unknown) => (Array.isArray(x) ? x.map(str).filter(Boolean) : []);
    return { score, strengths: strs(data.strengths), improve: strs(data.improve), tip: str(data.tip) };
  });
}

/** Chinês e japonês são comparados letra a letra (não usam espaços). */
export function comparesByChar(lang: LangId) {
  return lang === "zh" || lang === "ja";
}
