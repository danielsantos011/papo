// Caderno de vocabulário: guardado no navegador (localStorage), no formato da planilha,
// com repetição espaçada (cada palavra tem a data da próxima revisão).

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
import { addDays, createListStore, dateKey, formatDate, streak, today } from "@/lib/store";

export { dateKey, formatDate, today };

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
  /** Repetição espaçada: "caixa" atual (0 = nova) e data da próxima revisão */
  box: number;
  due: string;
  /** Estado do preenchimento pela IA (não é salvo entre visitas) */
  ai?: "loading" | "error";
}

// ---------- Repetição espaçada ----------

/** Intervalo (em dias) de cada caixa: 0 = hoje, 1 = amanhã, 3, 7, 15, 30, 60, 120 dias. */
export const INTERVALS = [0, 1, 3, 7, 15, 30, 60, 120];
const MASTERED_BOX = 5; // a partir de 30 dias = Dominado

export type Grade = "errei" | "dificil" | "facil";

/** Próxima caixa depois de uma resposta. */
export function nextBox(box: number, grade: Grade): number {
  if (grade === "errei") return 1; // volta para amanhã
  if (grade === "dificil") return Math.max(1, box);
  return Math.min(box + 1, INTERVALS.length - 1);
}

/** "amanhã", "em 3 dias", "em 1 mês"… */
export function intervalLabel(box: number): string {
  const d = INTERVALS[box];
  if (d === 0) return "hoje";
  if (d === 1) return "amanhã";
  if (d < 30) return `em ${d} dias`;
  return d === 30 ? "em 1 mês" : `em ${Math.round(d / 30)} meses`;
}

function scheduleFields(box: number): Pick<VocabEntry, "box" | "due" | "status"> {
  return {
    box,
    due: addDays(today(), INTERVALS[box]),
    status: box >= MASTERED_BOX ? "dominado" : box === 0 ? "novo" : "aprendendo",
  };
}

export function isDue(e: VocabEntry): boolean {
  return e.due <= today();
}

// ---------- Armazenamento ----------

const str = (x: unknown) => (typeof x === "string" ? x : "");

function sanitize(x: unknown): VocabEntry | null {
  if (!x || typeof x !== "object") return null;
  const e = x as Record<string, unknown>;
  if (!isLangId(e.lang) || !str(e.word).trim()) return null;
  const translations: Partial<Record<LangId, string>> = {};
  if (e.translations && typeof e.translations === "object") {
    for (const [k, v] of Object.entries(e.translations)) if (isLangId(k) && str(v)) translations[k] = str(v);
  }
  const status: VocabStatus = STATUSES.some((s) => s.id === e.status) ? (e.status as VocabStatus) : "novo";
  const createdAt = /^\d{4}-\d{2}-\d{2}$/.test(str(e.createdAt)) ? str(e.createdAt) : today();
  // Palavras antigas/importadas ganham uma agenda coerente com o status.
  const hasBox = typeof e.box === "number" && e.box >= 0 && e.box < INTERVALS.length;
  const box = hasBox ? Math.floor(e.box as number) : status === "dominado" ? MASTERED_BOX : status === "aprendendo" ? 1 : 0;
  const due = /^\d{4}-\d{2}-\d{2}$/.test(str(e.due))
    ? str(e.due)
    : status === "dominado"
      ? addDays(today(), INTERVALS[MASTERED_BOX])
      : today();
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
    status,
    createdAt,
    box,
    due,
  };
}

const store = createListStore<VocabEntry>("papo:vocabulario", sanitize, ({ ai: _ai, ...rest }) => rest);

/** Lista de palavras, atualizada automaticamente na tela. */
export const useVocab = store.use;

const sameWord = (a: string, b: string) => a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();

export const vocab = {
  all: store.read,
  find(lang: LangId, word: string) {
    return store.read().find((e) => e.lang === lang && sameWord(e.word, word));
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
      createdAt: today(),
      ...scheduleFields(0),
    };
    store.add(entry);
    return entry;
  },
  update: store.update,
  remove: store.remove,
  /** Registra uma resposta da revisão e agenda a próxima. */
  grade(id: string, grade: Grade) {
    const e = store.read().find((x) => x.id === id);
    if (e) store.update(id, scheduleFields(nextBox(e.box, grade)));
  },
  /** Mudança manual de status também ajusta a agenda. */
  setStatus(id: string, status: VocabStatus) {
    const e = store.read().find((x) => x.id === id);
    if (!e) return;
    const box = status === "novo" ? 0 : status === "dominado" ? Math.max(MASTERED_BOX, e.box) : Math.min(Math.max(1, e.box), MASTERED_BOX - 1);
    store.update(id, scheduleFields(box));
  },
  /** Junta palavras importadas, ignorando as repetidas. Devolve quantas entraram. */
  merge(entries: VocabEntry[]): number {
    const current = store.read();
    const fresh = entries.filter(
      (n, i) =>
        !current.some((e) => e.lang === n.lang && sameWord(e.word, n.word)) &&
        entries.findIndex((m) => m.lang === n.lang && sameWord(m.word, n.word)) === i,
    );
    if (fresh.length) store.write([...fresh, ...current]);
    return fresh.length;
  },
};

export function missingTranslations(e: VocabEntry, studied: LangId[]): boolean {
  return bridgeLanguages(e.lang, studied).some((id) => !e.translations[id]);
}

/** Preenche traduções, classe, frase e anotações com a IA (as "colunas cinzas"). */
export async function fillWithAI(id: string, password: string, studied: LangId[]): Promise<void> {
  const entry = store.read().find((e) => e.id === id);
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
    const cur = store.read().find((e) => e.id === id);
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
  return streak(new Set(entries.map((e) => e.createdAt)));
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

const pad = (n: number) => String(n).padStart(2, "0");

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
        box: -1, // calculado pelo sanitize a partir do status
        due: "",
      },
    ].map((e) => sanitize(e)!);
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
