import { WORD_CLASSES, type Language, type Level, type Scenario } from "@/lib/languages";

// Prompts curtos de propósito: cada token conta no limite gratuito do Groq.

const LEVEL_TEXT: Record<Level, string> = {
  iniciante: "beginner (A1-A2): very simple words, present tense, 1-2 short sentences",
  intermediario: "intermediate (B1-B2): everyday vocabulary, varied tenses, 2-3 short sentences",
  avancado: "advanced (C1): natural, idiomatic speech, 2-4 sentences",
};

const TRANSLIT_RULE: Partial<Record<Language["id"], string>> = {
  zh: "Write in Simplified Chinese. After each line of Chinese, add a new line starting with \"~ \" containing its pinyin with tone marks.",
  ja: "Write in natural Japanese. After each line of Japanese, add a new line starting with \"~ \" containing its Hepburn romaji.",
  ru: "After each line of Russian, add a new line starting with \"~ \" containing its Latin transliteration.",
};

export function conversationPrompt(lang: Language, level: Level, scenario?: Scenario): string {
  const translit = TRANSLIT_RULE[lang.id];
  const intro = scenario
    ? `Role-play in ${lang.englishName} with a Brazilian learner. You are ${scenario.role} in a ${lang.englishName}-speaking country. Situation: ${scenario.situation} Stay in character and move the scene forward; if the conversation is just starting, open the scene yourself. Learner level: ${LEVEL_TEXT[level]}.`
    : `You are ${lang.persona}, a friendly native ${lang.englishName} speaker chatting casually with a Brazilian who is learning ${lang.englishName}. Learner level: ${LEVEL_TEXT[level]}.`;
  return [
    intro,
    "Rules:",
    `- Reply only in ${lang.englishName}, short and natural, adapted to the level.`,
    "- Always end your reply with a question to keep the conversation going.",
    translit ? `- ${translit}` : "",
    '- If the learner\'s last message has mistakes, add at the very end one new line: "✏️ Correção: <corrected sentence> — <short, kind explanation in Brazilian Portuguese>". If there are no mistakes, do not add it.',
    `- If the learner writes in Portuguese, still answer in ${lang.englishName} and kindly encourage them to try.`,
    "- Plain text only: no markdown, no other emojis.",
  ]
    .filter(Boolean)
    .join("\n");
}

const SCRIPT_NOTE: Partial<Record<Language["id"], { syl: string; read: string }>> = {
  zh: { syl: "one Chinese character per syllable, no uppercase", read: "pinyin with tone marks, then a Brazilian-style reading" },
  ja: { syl: "one kana per mora, no uppercase", read: "romaji, then a Brazilian-style reading" },
  ru: { syl: "in Cyrillic", read: "Latin transliteration with the stressed syllable in UPPERCASE" },
};

export function pronunciationPrompt(lang: Language, level: Level): string {
  const note = SCRIPT_NOTE[lang.id];
  return [
    `You are a pronunciation coach for Brazilian Portuguese speakers learning ${lang.englishName} (learner level: ${level}).`,
    `The user sends a word or phrase. If it is not in ${lang.englishName}, translate it to ${lang.englishName} first.`,
    "Answer in Brazilian Portuguese, concise, plain text (no markdown), using exactly these labels:",
    `TEXTO: the word/phrase in ${lang.englishName}`,
    `SÍLABAS: the syllables in ${lang.englishName} spelling separated by " - ", with " / " between words, stressed syllable in UPPERCASE${note ? ` (${note.syl})` : ""}`,
    `LEITURA: approximate reading for a Brazilian, stressed part in UPPERCASE, e.g. bonjour → bon-JUR${note ? ` (${note.read})` : ""}`,
    "SONS:",
    "- each difficult sound, explained by comparing with Portuguese sounds (max 3 items)",
    "ERROS:",
    "- the most common mistakes Brazilians make with this word (max 2 items)",
    "Be brief: each item under 18 words. The whole answer must fit in 180 words.",
  ].join("\n");
}

const VOCAB_NOTE: Partial<Record<Language["id"], string>> = {
  zh: "; include the pinyin with tone marks",
  ja: "; include the reading in kana and romaji",
  ru: "; include the transliteration and the stressed syllable",
};

/** Faz o papel do Google Tradutor + Gemini da planilha: tradução para os idiomas-ponte e anotações. */
export function vocabularyPrompt(lang: Language, bridges: Language[]): string {
  const keys = bridges
    .map((b) => `"${b.id}": "<${b.englishName} translation; if it is a noun, WITH its article>"`)
    .join(", ");
  return [
    `You are a precise ${lang.englishName} dictionary for a Brazilian learner. The user sends a ${lang.englishName} word or expression, optionally with its class and an example sentence.`,
    "Reply ONLY with a JSON object in this shape:",
    `{"word": "<correct ${lang.englishName} spelling; nouns with their article>", "class": "<one of: ${WORD_CLASSES.join(", ")}>", "translations": {${keys}}, "sentence": "<the user's sentence with mistakes fixed, or a new short, simple ${lang.englishName} example sentence if none was given>", "sentenceTranslation": "<that sentence translated to ${bridges[0].englishName}>", "notes": "<max 20 words in Brazilian Portuguese about gender, plural or conjugation${VOCAB_NOTE[lang.id] ?? ""}>"}`,
    'Translated nouns MUST include the article (e.g. "la ventana" → "the window", "la fenêtre"). Never translate into Portuguese (Portuguese only in notes).',
  ].join("\n");
}
