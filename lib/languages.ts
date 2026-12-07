// Dados compartilhados entre o navegador e o servidor (nada secreto aqui).

export type LangId = "fr" | "es" | "en" | "it" | "de" | "zh" | "ru" | "ja";
export type Level = "iniciante" | "intermediario" | "avancado";
export type Mode = "conversa" | "pronuncia";

export interface Language {
  id: LangId;
  /** Nome em português, para a interface */
  name: string;
  /** Nome em inglês, usado nos prompts do modelo */
  englishName: string;
  /** Nome no próprio idioma */
  native: string;
  /** Código usado pela voz (reconhecimento e síntese) */
  locale: string;
  /** Nome da "pessoa nativa" com quem se conversa */
  persona: string;
  /** Sistema de escrita auxiliar mostrado abaixo das frases */
  translit?: "pinyin" | "romaji" | "transliteração";
  /** Frase de exemplo para começar a conversa */
  starter: string;
  /** Exemplos para o modo pronúncia */
  pronExamples: string[];
}

export const LANGUAGES: Language[] = [
  {
    id: "fr",
    name: "Francês",
    englishName: "French",
    native: "Français",
    locale: "fr-FR",
    persona: "Camille",
    starter: "Bonjour ! Comment ça va ?",
    pronExamples: ["bonjour", "grenouille", "écureuil"],
  },
  {
    id: "es",
    name: "Espanhol",
    englishName: "Spanish",
    native: "Español",
    locale: "es-ES",
    persona: "Lucía",
    starter: "¡Hola! ¿Qué tal?",
    pronExamples: ["perro", "jueves", "ferrocarril"],
  },
  {
    id: "en",
    name: "Inglês",
    englishName: "English",
    native: "English",
    locale: "en-US",
    persona: "Emma",
    starter: "Hi! How are you today?",
    pronExamples: ["thought", "world", "comfortable"],
  },
  {
    id: "it",
    name: "Italiano",
    englishName: "Italian",
    native: "Italiano",
    locale: "it-IT",
    persona: "Giulia",
    starter: "Ciao! Come stai?",
    pronExamples: ["gnocchi", "figlio", "sciopero"],
  },
  {
    id: "de",
    name: "Alemão",
    englishName: "German",
    native: "Deutsch",
    locale: "de-DE",
    persona: "Lena",
    starter: "Hallo! Wie geht's?",
    pronExamples: ["Brötchen", "Eichhörnchen", "Entschuldigung"],
  },
  {
    id: "zh",
    name: "Chinês",
    englishName: "Mandarin Chinese (Simplified)",
    native: "中文",
    locale: "zh-CN",
    persona: "Xiao Lin",
    translit: "pinyin",
    starter: "你好！你今天好吗？",
    pronExamples: ["谢谢", "你好", "中国"],
  },
  {
    id: "ru",
    name: "Russo",
    englishName: "Russian",
    native: "Русский",
    locale: "ru-RU",
    persona: "Anya",
    translit: "transliteração",
    starter: "Привет! Как дела?",
    pronExamples: ["спасибо", "здравствуйте", "хорошо"],
  },
  {
    id: "ja",
    name: "Japonês",
    englishName: "Japanese",
    native: "日本語",
    locale: "ja-JP",
    persona: "Sakura",
    translit: "romaji",
    starter: "こんにちは！お元気ですか？",
    pronExamples: ["ありがとう", "ごめんなさい", "おいしい"],
  },
];

export const LEVELS: { id: Level; label: string }[] = [
  { id: "iniciante", label: "Iniciante" },
  { id: "intermediario", label: "Intermediário" },
  { id: "avancado", label: "Avançado" },
];

/** Idiomas estudados por padrão (como na planilha de vocabulário). */
export const DEFAULT_STUDIED: LangId[] = ["fr", "es", "en"];

export function isLangId(x: unknown): x is LangId {
  return LANGUAGES.some((l) => l.id === x);
}

// ---------- Vocabulário ----------

export const WORD_CLASSES = [
  "substantivo",
  "verbo",
  "adjetivo",
  "advérbio",
  "expressão",
  "pronome",
  "preposição",
  "conjunção",
  "interjeição",
  "outro",
] as const;

export type VocabStatus = "novo" | "aprendendo" | "dominado";

export const STATUSES: { id: VocabStatus; label: string }[] = [
  { id: "novo", label: "Novo" },
  { id: "aprendendo", label: "Aprendendo" },
  { id: "dominado", label: "Dominado" },
];

// Ordem de preferência dos idiomas-ponte: francês → inglês e espanhol;
// espanhol → inglês e francês; inglês → espanhol e francês.
const BRIDGE_PREFERENCE: LangId[] = ["en", "es", "fr", "it", "de", "ru", "zh", "ja"];

/** Os 2 idiomas para onde as palavras são traduzidas (nunca o português). */
export function bridgeLanguages(lang: LangId, studied: LangId[]): LangId[] {
  const studiedFirst = BRIDGE_PREFERENCE.filter((l) => studied.includes(l));
  const pool = [...studiedFirst, "en", "es", "fr"] as LangId[];
  return [...new Set(pool)].filter((l) => l !== lang).slice(0, 2);
}

export function getLanguage(id: unknown): Language | undefined {
  return LANGUAGES.find((l) => l.id === id);
}

export function isLevel(x: unknown): x is Level {
  return LEVELS.some((l) => l.id === x);
}

export function isMode(x: unknown): x is Mode {
  return x === "conversa" || x === "pronuncia";
}
