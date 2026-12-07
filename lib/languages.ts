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

// ---------- Situações da vida real (role-play) ----------

export interface Scenario {
  id: string;
  emoji: string;
  label: string;
  /** Papel do robô (em inglês, para o modelo) */
  role: string;
  /** Situação (em inglês, para o modelo) */
  situation: string;
}

export const SCENARIOS: Scenario[] = [
  { id: "restaurante", emoji: "🍽️", label: "No restaurante", role: "a waiter", situation: "The learner is a customer: ordering food and drinks, asking about dishes, then asking for the bill." },
  { id: "hotel", emoji: "🏨", label: "Check-in no hotel", role: "a hotel receptionist", situation: "The learner checks in, asks about breakfast and wifi, and reports a small problem with the room." },
  { id: "aeroporto", emoji: "✈️", label: "No aeroporto", role: "an airline check-in agent", situation: "The learner checks in for a flight, deals with luggage and asks about the gate and delays." },
  { id: "entrevista", emoji: "💼", label: "Entrevista de emprego", role: "a job interviewer", situation: "A job interview: ask about experience, strengths and motivation, one question at a time." },
  { id: "medico", emoji: "🩺", label: "No médico", role: "a doctor", situation: "The learner describes symptoms; ask follow-up questions and give simple advice." },
  { id: "rua", emoji: "🗺️", label: "Pedindo informação", role: "a friendly local on the street", situation: "The learner is a tourist asking for directions and recommendations." },
  { id: "compras", emoji: "🛍️", label: "Fazendo compras", role: "a clothing shop assistant", situation: "The learner looks for clothes, asks about sizes, colors, prices and payment." },
  { id: "amigos", emoji: "🎉", label: "Conhecendo alguém", role: "someone the learner just met at a party", situation: "Small talk: introductions, work, hobbies and travel." },
];

export function getScenario(id: unknown): Scenario | undefined {
  return SCENARIOS.find((s) => s.id === id);
}

// ---------- Conteúdo real para ouvir e ler (fora do app) ----------

export const RESOURCES: Record<LangId, { name: string; kind: string }[]> = {
  fr: [
    { name: "InnerFrench", kind: "podcast e YouTube, francês lento e claro" },
    { name: "Easy French", kind: "YouTube, entrevistas na rua com legendas" },
    { name: "Français Authentique", kind: "podcast, francês do dia a dia" },
  ],
  es: [
    { name: "Dreaming Spanish", kind: "YouTube, vídeos por nível" },
    { name: "Español con Juan", kind: "YouTube e podcast, divertido e claro" },
    { name: "Easy Spanish", kind: "YouTube, entrevistas na rua com legendas" },
  ],
  en: [
    { name: "6 Minute English (BBC)", kind: "podcast curto com vocabulário" },
    { name: "Easy English", kind: "YouTube, entrevistas na rua com legendas" },
    { name: "TED-Ed", kind: "vídeos curtos com legendas em inglês" },
  ],
  it: [
    { name: "Easy Italian", kind: "YouTube, entrevistas na rua com legendas" },
    { name: "Italiano Automatico", kind: "YouTube e podcast" },
  ],
  de: [
    { name: "Easy German", kind: "YouTube, entrevistas na rua com legendas" },
    { name: "Nicos Weg (DW)", kind: "curso em vídeo gratuito" },
  ],
  zh: [
    { name: "Mandarin Corner", kind: "YouTube, com pinyin e legendas" },
    { name: "Easy Mandarin", kind: "YouTube, entrevistas na rua" },
  ],
  ru: [
    { name: "Russian with Max", kind: "YouTube e podcast" },
    { name: "Easy Russian", kind: "YouTube, entrevistas na rua com legendas" },
  ],
  ja: [
    { name: "Nihongo con Teppei", kind: "podcast curtinho para iniciantes" },
    { name: "Easy Japanese", kind: "YouTube, entrevistas na rua com legendas" },
  ],
};
