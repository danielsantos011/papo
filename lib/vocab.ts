// Caderno de vocabulário: guardado no navegador (localStorage), no formato da planilha.

import { useSyncExternalStore } from "react";
import { ApiError, askVocabAI, uid } from "@/lib/api";
import {
  LANGUAGES,
  STATUSES,
  WORD_CLASSES,
  bridgeLanguages,
  getLanguage,
  isLangId,
  type LangId,
  type VocabStatus,
} from "@/lib/languages";

export interface VocabEntry {
  id: string;
  lang: LangId;
  /** Coluna A — palavra ou expressão (substantivos com artigo) */
  word: string;
  /** Coluna B — classe gramatical */
  wordClass: string;
  /** Colunas cinzas — traduções nos idiomas-ponte */
  translations: Partial<Record<LangId, string>>;
  /** Coluna E — frase de exemplo */
  sentence: string;
  /** Coluna F — tradução da frase */
  sentenceTranslation: string;
  /** Frase corrigida sugerida pela IA (quando a sua tinha erro) */
  sentenceFix?: string;
  /** Coluna G — anotações */
  notes: string;
  /** Coluna H — status */
  status: VocabStatus;
  /** Coluna I — data em que a palavra entrou (AAAA-MM-DD) */
  createdAt: string;
  /** Estado do preenchimento pela IA (não é salvo entre visitas) */
  ai?: "loading" | "error";
}

const KEY = "papo:vocabulario";
const EMPTY: VocabEntry[] = [];
let cache: VocabEntry[] | null = null;
const listeners = new Set<() => void>();

const pad = (n: number) => String(n).padStart(2, "0");

export function today(): string {
  return dateKey(new Date());
}

export function dateKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function formatDate(key: string): string {
  const [y, m, d] = key.split("-");
  return d && m && y ? `${d}/${m}/${y}` : key;
}

const str = (x: unknown) => (typeof x === "string" ? x : "");

function sanitize(x: unknown): VocabEntry | null {
  if (!x || typeof x !== "object") return null;
  const e = x as Record<string, unknown>;
  if (!isLangId(e.lang) || !str(e.word).trim()) return null;
  const translations: Partial<Record<LangId, string>> = {};
  if (e.translations && typeof e.translations === "object") {
    for (const [k, v] of Object.entries(e.translations)) if (isLangId(k) && str(v)) translations[k] = str(v);
  }
  return {
    id: str(e.id) || uid(),
    lang: e.lang,
    word: str(e.word).trim(),
    wordClass: str(e.wordClass),
    translations,
    sentence: str(e.sentence),
    sentenceTranslation: str(e.sentenceTranslation),
    sentenceFix: str(e.sentenceFix) || undefined,
    notes: str(e.notes),
    status: STATUSES.some((s) => s.id === e.status) ? (e.status as VocabStatus) : "novo",
    createdAt: /^\d{4}-\d{2}-\d{2}$/.test(str(e.createdAt)) ? str(e.createdAt) : today(),
  };
}

function read(): VocabEntry[] {
  if (cache) return cache;
  if (typeof window === "undefined") return EMPTY;
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "[]");
    cache = Array.isArray(raw) ? raw.map(sanitize).filter((e): e is VocabEntry => e !== null) : [];
  } catch {
    cache = [];
  }
  return cache;
}

function write(next: VocabEntry[]) {
  cache = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next.map(({ ai: _ai, ...rest }) => rest)));
  } catch {
    /* armazenamento cheio: continua funcionando nesta visita */
  }
  listeners.forEach((l) => l());
}

let storageListening = false;
function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!storageListening && typeof window !== "undefined") {
    storageListening = true;
    // Mantém abas diferentes do navegador sincronizadas.
    window.addEventListener("storage", (e) => {
      if (e.key === KEY) {
        cache = null;
        listeners.forEach((l) => l());
      }
    });
  }
  return () => listeners.delete(listener);
}

/** Lista de palavras, atualizada automaticamente na tela. */
export function useVocab(): VocabEntry[] {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}

const sameWord = (a: string, b: string) => a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();

export const vocab = {
  all: read,
  find(lang: LangId, word: string) {
    return read().find((e) => e.lang === lang && sameWord(e.word, word));
  },
  add(data: { lang: LangId; word: string; wordClass?: string; sentence?: string; notes?: string }): VocabEntry {
    const entry: VocabEntry = {
      id: uid(),
      lang: data.lang,
      word: data.word.trim(),
      wordClass: data.wordClass || "",
      translations: {},
      sentence: data.sentence?.trim() || "",
      sentenceTranslation: "",
      notes: data.notes || "",
      status: "novo",
      createdAt: today(),
    };
    write([entry, ...read()]);
    return entry;
  },
  update(id: string, patch: Partial<VocabEntry>) {
    write(read().map((e) => (e.id === id ? { ...e, ...patch } : e)));
  },
  remove(id: string) {
    write(read().filter((e) => e.id !== id));
  },
  /** Junta palavras importadas, ignorando as repetidas. Devolve quantas entraram. */
  merge(entries: VocabEntry[]): number {
    const current = read();
    const fresh = entries.filter(
      (n, i) =>
        !current.some((e) => e.lang === n.lang && sameWord(e.word, n.word)) &&
        entries.findIndex((m) => m.lang === n.lang && sameWord(m.word, n.word)) === i,
    );
    if (fresh.length) write([...fresh, ...current]);
    return fresh.length;
  },
};

export function missingTranslations(e: VocabEntry, studied: LangId[]): boolean {
  return bridgeLanguages(e.lang, studied).some((id) => !e.translations[id]);
}

/** Preenche traduções, classe, frase e anotações com a IA (as "colunas cinzas"). */
export async function fillWithAI(id: string, password: string, studied: LangId[]): Promise<void> {
  const entry = read().find((e) => e.id === id);
  if (!entry || entry.ai === "loading") return;
  vocab.update(id, { ai: "loading" });
  try {
    const r = await askVocabAI({
      password,
      lang: entry.lang,
      word: entry.word,
      wordClass: entry.wordClass,
      sentence: entry.sentence,
      bridges: bridgeLanguages(entry.lang, studied),
    });
    const cur = read().find((e) => e.id === id);
    if (!cur) return;
    const patch: Partial<VocabEntry> = {
      ai: undefined,
      translations: { ...cur.translations, ...r.translations },
    };
    if (!cur.wordClass && r.wordClass) patch.wordClass = r.wordClass;
    if (!cur.notes && r.notes) patch.notes = r.notes;
    if (!cur.sentence && r.sentence) {
      patch.sentence = r.sentence;
      patch.sentenceTranslation = r.sentenceTranslation;
    } else if (r.sentenceTranslation) {
      patch.sentenceTranslation = r.sentenceTranslation;
      const fixed = r.sentence.replace(/\s+/g, " ").trim();
      patch.sentenceFix =
        fixed && fixed.toLocaleLowerCase() !== cur.sentence.replace(/\s+/g, " ").trim().toLocaleLowerCase()
          ? fixed
          : undefined;
    }
    // Só troca a palavra quando a IA apenas acrescentou o artigo (ex.: "ventana" → "la ventana").
    const w = r.word.trim();
    if (w && !sameWord(w, cur.word) && w.toLocaleLowerCase().endsWith(" " + cur.word.toLocaleLowerCase())) {
      patch.word = w;
    }
    vocab.update(id, patch);
  } catch (err) {
    vocab.update(id, { ai: "error" });
    throw err;
  }
}

export function isUnauthorized(err: unknown) {
  return err instanceof ApiError && err.status === 401;
}

// ---------- Estatísticas ----------

/** Dias seguidos (até hoje ou ontem) em que pelo menos uma palavra foi adicionada. */
export function streakDays(entries: VocabEntry[]): number {
  const days = new Set(entries.map((e) => e.createdAt));
  const d = new Date();
  if (!days.has(dateKey(d))) d.setDate(d.getDate() - 1);
  let count = 0;
  while (days.has(dateKey(d))) {
    count++;
    d.setDate(d.getDate() - 1);
  }
  return count;
}

// ---------- Planilha (CSV) ----------

function csvCell(v: string): string {
  return /[;"\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

/** Gera um CSV (separado por ponto e vírgula) que abre no Google Planilhas e no Excel. */
export function toCSV(entries: VocabEntry[]): string {
  const langsUsed = LANGUAGES.filter((l) => entries.some((e) => e.translations[l.id]));
  const header = [
    "Idioma",
    "Palavra",
    "Classe",
    ...langsUsed.map((l) => l.name),
    "Frase",
    "Tradução da frase",
    "Anotações",
    "Status",
    "Data",
  ];
  const rows = entries.map((e) => [
    getLanguage(e.lang)?.name || e.lang,
    e.word,
    e.wordClass,
    ...langsUsed.map((l) => e.translations[l.id] || ""),
    e.sentence,
    e.sentenceTranslation,
    e.notes,
    STATUSES.find((s) => s.id === e.status)?.label || e.status,
    formatDate(e.createdAt),
  ]);
  return "﻿" + [header, ...rows].map((r) => r.map(csvCell).join(";")).join("\r\n");
}

/** Lê CSV com vírgula, ponto e vírgula ou tabulação, respeitando aspas. */
export function parseCSV(text: string): string[][] {
  const clean = text.replace(/^﻿/, "");
  const firstLine = clean.split(/\r?\n/, 1)[0] || "";
  const sep = [";", "\t", ","].reduce((best, s) =>
    firstLine.split(s).length > firstLine.split(best).length ? s : best,
  );
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (quoted) {
      if (ch === '"' && clean[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === sep) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && clean[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim()));
}

const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();

function parseStatus(s: string): VocabStatus {
  const p = plain(s);
  if (p.includes("domin")) return "dominado";
  if (p.includes("aprend")) return "aprendendo";
  return "novo";
}

function parseDate(s: string): string {
  const br = /(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s);
  if (br) return `${br[3]}-${pad(+br[2])}-${pad(+br[1])}`;
  const iso = /(\d{4})-(\d{2})-(\d{2})/.exec(s);
  return iso ? iso[0] : today();
}

function parseClass(s: string): string {
  const p = plain(s);
  if (!p) return "";
  return WORD_CLASSES.find((c) => plain(c).slice(0, 4) === p.slice(0, 4)) || s.trim();
}

/**
 * Converte as linhas de uma aba da planilha (A palavra, B classe, C e D traduções,
 * E frase, F tradução da frase, G anotações, H status, I data) em palavras do caderno.
 * Se houver cabeçalho, as colunas são reconhecidas pelo nome.
 */
export function rowsToEntries(rows: string[][], lang: LangId, studied: LangId[]): VocabEntry[] {
  if (!rows.length) return [];
  const head = rows[0].map(plain);
  const hasHeader = head.some((h) =>
    ["palavra", "classe", "status", "frase", "anotac", "word"].some((k) => h.includes(k)),
  );

  const col = {
    word: 0,
    cls: 1,
    sentence: 4,
    sentenceTr: 5,
    notes: 6,
    status: 7,
    date: 8,
  };
  const trCols: { idx: number; lang: LangId }[] = [];

  if (hasHeader) {
    const find = (test: (h: string, i: number) => boolean) => head.findIndex(test);
    const pick = (i: number, fallback: number) => (i >= 0 ? i : fallback);
    col.sentenceTr = pick(find((h) => h.includes("frase") && h.includes("tradu")), -1);
    col.sentence = pick(find((h, i) => h.includes("frase") && i !== col.sentenceTr), -1);
    col.cls = pick(find((h) => h.includes("classe") || h === "class"), -1);
    col.notes = pick(find((h) => h.includes("anota") || h.includes("nota")), -1);
    col.status = pick(find((h) => h.includes("status")), -1);
    col.date = pick(find((h) => h === "data" || h.includes("data ") || h === "date"), -1);
    col.word = pick(find((h) => h.includes("palavra") || h.includes("word") || h.includes("expressao")), 0);
    const used = new Set(Object.values(col));
    head.forEach((h, idx) => {
      if (used.has(idx) || !h) return;
      const l = LANGUAGES.find(
        (L) => L.id !== lang && [L.name, L.native, L.englishName.split(" ")[0]].some((n) => h.includes(plain(n))),
      );
      if (l && !trCols.some((t) => t.lang === l.id)) trCols.push({ idx, lang: l.id });
    });
  }
  if (!trCols.length) {
    bridgeLanguages(lang, studied).forEach((id, i) => trCols.push({ idx: 2 + i, lang: id }));
  }

  const get = (r: string[], i: number) => (i >= 0 ? (r[i] || "").trim() : "");
  return rows.slice(hasHeader ? 1 : 0).flatMap((r) => {
    const word = get(r, col.word);
    if (!word) return [];
    const translations: Partial<Record<LangId, string>> = {};
    for (const t of trCols) {
      const v = get(r, t.idx);
      // Ignora células com erro de fórmula do Google Tradutor (#N/A, #ERROR!...).
      if (v && !v.startsWith("#")) translations[t.lang] = v;
    }
    return [
      {
        id: uid(),
        lang,
        word,
        wordClass: parseClass(get(r, col.cls)),
        translations,
        sentence: get(r, col.sentence),
        sentenceTranslation: get(r, col.sentenceTr).startsWith("#") ? "" : get(r, col.sentenceTr),
        notes: get(r, col.notes),
        status: parseStatus(get(r, col.status)),
        createdAt: parseDate(get(r, col.date)),
      },
    ];
  });
}

/** Lê um backup (.json) feito pelo próprio app. */
export function parseBackup(text: string): VocabEntry[] {
  const data = JSON.parse(text);
  const list = Array.isArray(data) ? data : Array.isArray(data?.vocabulario) ? data.vocabulario : [];
  return list.map(sanitize).filter((e: VocabEntry | null): e is VocabEntry => e !== null);
}

export function downloadFile(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
