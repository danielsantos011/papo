// Caderno de erros, diário e registro dos treinos — tudo no navegador.

import { useEffect, useState } from "react";
import { uid } from "@/lib/api";
import { isLangId, type LangId } from "@/lib/languages";
import { createListStore, streak, today } from "@/lib/store";

const str = (x: unknown) => (typeof x === "string" ? x : "");
const isDate = (x: unknown) => typeof x === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x);

// ---------- Caderno de erros ----------

export interface Mistake {
  id: string;
  lang: LangId;
  /** O que você escreveu */
  original: string;
  /** A correção com a explicação */
  correction: string;
  /** Tipo do erro (preenchido pela IA quando você pratica) */
  category: string;
  source: "conversa" | "diario";
  createdAt: string;
  /** Quantas vezes acertou o exercício desse erro */
  wins: number;
  resolved: boolean;
}

/** Depois de acertar 2 exercícios, o erro é considerado superado. */
export const WINS_TO_RESOLVE = 2;

const mistakeStore = createListStore<Mistake>("papo:erros", (x) => {
  if (!x || typeof x !== "object") return null;
  const m = x as Record<string, unknown>;
  if (!isLangId(m.lang) || !str(m.correction)) return null;
  return {
    id: str(m.id) || uid(),
    lang: m.lang,
    original: str(m.original),
    correction: str(m.correction),
    category: str(m.category),
    source: m.source === "diario" ? "diario" : "conversa",
    createdAt: isDate(m.createdAt) ? (m.createdAt as string) : today(),
    wins: typeof m.wins === "number" ? m.wins : 0,
    resolved: m.resolved === true,
  };
});

export const useMistakes = mistakeStore.use;

export const mistakes = {
  all: mistakeStore.read,
  add(data: { lang: LangId; original: string; correction: string; source: Mistake["source"] }) {
    const original = data.original.trim().slice(0, 300);
    const correction = data.correction.trim().slice(0, 400);
    if (!correction) return;
    // Evita guardar a mesma correção duas vezes.
    if (mistakeStore.read().some((m) => m.lang === data.lang && m.correction === correction)) return;
    mistakeStore.add({
      id: uid(),
      lang: data.lang,
      original,
      correction,
      category: "",
      source: data.source,
      createdAt: today(),
      wins: 0,
      resolved: false,
    });
  },
  update: mistakeStore.update,
  remove: mistakeStore.remove,
  merge: mistakeStore.merge,
  /** Resultado de um exercício: acertos acumulam até o erro ser superado; erro zera. */
  record(id: string, correct: boolean) {
    const m = mistakeStore.read().find((x) => x.id === id);
    if (!m) return;
    const wins = correct ? m.wins + 1 : 0;
    mistakeStore.update(id, { wins, resolved: wins >= WINS_TO_RESOLVE });
  },
  /** Os erros a praticar: não superados, os menos treinados primeiro. */
  toPractice(lang: LangId, max: number): Mistake[] {
    return mistakeStore
      .read()
      .filter((m) => m.lang === lang && !m.resolved)
      .sort((a, b) => a.wins - b.wins || b.createdAt.localeCompare(a.createdAt))
      .slice(0, max);
  },
};

// ---------- Diário ----------

export interface DiaryChange {
  original: string;
  corrected: string;
  explanation: string;
}

export interface DiaryEntry {
  id: string;
  lang: LangId;
  date: string;
  text: string;
  corrected: string;
  changes: DiaryChange[];
  comment: string;
}

const diaryStore = createListStore<DiaryEntry>("papo:diario", (x) => {
  if (!x || typeof x !== "object") return null;
  const d = x as Record<string, unknown>;
  if (!isLangId(d.lang) || !str(d.text)) return null;
  return {
    id: str(d.id) || uid(),
    lang: d.lang,
    date: isDate(d.date) ? (d.date as string) : today(),
    text: str(d.text),
    corrected: str(d.corrected),
    changes: Array.isArray(d.changes)
      ? d.changes
          .filter((c) => c && typeof c === "object")
          .map((c) => ({ original: str(c.original), corrected: str(c.corrected), explanation: str(c.explanation) }))
      : [],
    comment: str(d.comment),
  };
});

export const useDiary = diaryStore.use;
export const diary = { all: diaryStore.read, add: diaryStore.add, remove: diaryStore.remove, merge: diaryStore.merge };

// ---------- Treino do dia ----------

export type TrainingStep = "revisar" | "erros" | "ditado" | "conversa";
export const TRAINING_STEPS: TrainingStep[] = ["revisar", "erros", "ditado", "conversa"];

const TRAINING_KEY = "papo:treinos";
type TrainingLog = Record<string, Partial<Record<LangId, TrainingStep[]>>>;

function readTraining(): TrainingLog {
  try {
    const raw = JSON.parse(localStorage.getItem(TRAINING_KEY) || "{}");
    return raw && typeof raw === "object" ? raw : {};
  } catch {
    return {};
  }
}

const trainingListeners = new Set<() => void>();

export function markStep(lang: LangId, step: TrainingStep) {
  const log = readTraining();
  const day = (log[today()] ||= {});
  const steps = (day[lang] ||= []);
  if (!steps.includes(step)) steps.push(step);
  localStorage.setItem(TRAINING_KEY, JSON.stringify(log));
  trainingListeners.forEach((l) => l());
}

/** Etapas feitas hoje no idioma e a sequência de dias com treino completo (em qualquer idioma). */
export function useTraining(lang: LangId) {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const l = () => setVersion((v) => v + 1);
    trainingListeners.add(l);
    return () => {
      trainingListeners.delete(l);
    };
  }, []);
  void version;
  const log = typeof window === "undefined" ? {} : readTraining();
  const doneToday = log[today()]?.[lang] || [];
  const completeDays = new Set(
    Object.entries(log)
      .filter(([, langs]) => Object.values(langs).some((steps) => TRAINING_STEPS.every((s) => steps?.includes(s))))
      .map(([day]) => day),
  );
  return { doneToday, streak: streak(completeDays) };
}
