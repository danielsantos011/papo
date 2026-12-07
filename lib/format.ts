// Interpreta o texto devolvido pela IA para exibir e falar cada parte do jeito certo.

export interface BotBlock {
  kind: "text" | "translit";
  text: string;
}

export interface ParsedBot {
  blocks: BotBlock[];
  correction: string | null;
}

const CORRECTION_START = /^\s*(?:✏️?\s*)?\**\s*corre[çc][ãa]o\s*\**\s*:?/iu;
const CORRECTION_STRIP = /^\s*(?:✏️?\s*)?\**\s*corre[çc][ãa]o\s*\**\s*:?\s*\**\s*/iu;
const TRANSLIT_LABEL = /^\s*(pinyin|romaji|r[ōo]maji|transliteration|translitera[çc][ãa]o)\s*:\s*/i;

function cleanMarkdown(line: string): string {
  return line.replace(/\*\*/g, "").replace(/^#+\s*/, "").replace(/^\s*[*-]\s+(?=\S)/, "").trim();
}

export function parseBotMessage(content: string, hasTranslit: boolean): ParsedBot {
  const blocks: BotBlock[] = [];
  const correction: string[] = [];
  let inCorrection = false;

  for (const rawLine of content.split(/\r?\n/)) {
    if (!rawLine.trim()) continue;
    if (!inCorrection && (/^\s*✏/u.test(rawLine) || CORRECTION_START.test(rawLine))) {
      inCorrection = true;
      const rest = cleanMarkdown(rawLine.replace(CORRECTION_STRIP, "").replace(/^\s*✏️?\s*/u, ""));
      if (rest) correction.push(rest);
      continue;
    }
    if (inCorrection) {
      correction.push(cleanMarkdown(rawLine));
      continue;
    }
    const line = cleanMarkdown(rawLine);
    if (/^~/.test(line)) {
      blocks.push({ kind: "translit", text: line.replace(/^~\s*/, "") });
    } else if (hasTranslit && TRANSLIT_LABEL.test(line)) {
      blocks.push({ kind: "translit", text: line.replace(TRANSLIT_LABEL, "") });
    } else if (hasTranslit && /^[(（].*[)）]$/.test(line)) {
      blocks.push({ kind: "translit", text: line.slice(1, -1).trim() });
    } else {
      blocks.push({ kind: "text", text: line });
    }
  }

  return { blocks, correction: correction.length ? correction.join(" ") : null };
}

/** Só o texto no idioma estudado, sem transliteração, correção ou emojis — para a voz. */
export function speakableText(content: string, hasTranslit: boolean): string {
  return parseBotMessage(content, hasTranslit)
    .blocks.filter((b) => b.kind === "text")
    .map((b) => b.text)
    .join(" ")
    .replace(/[\p{Extended_Pictographic}️]/gu, "")
    .trim();
}

// ---------- Modo pronúncia ----------

export interface Pronunciation {
  text: string | null;
  syllables: string[];
  syllablesRaw: string | null;
  reading: string | null;
  sounds: string[];
  mistakes: string[];
}

const SECTION_RE =
  /^\s*\**\s*(TEXTO|S[ÍI]LABAS|LEITURA|SONS|ERROS)\s*\**\s*:\s*\**\s*(.*)$/iu;

function sectionKey(label: string) {
  return label
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase();
}

export function parsePronunciation(content: string): Pronunciation | null {
  const sections: Record<string, string[]> = {};
  let current = "";
  for (const line of content.split(/\r?\n/)) {
    const m = SECTION_RE.exec(line);
    if (m) {
      current = sectionKey(m[1]);
      sections[current] = m[2].trim() ? [m[2].trim()] : [];
    } else if (current && line.trim()) {
      sections[current].push(line.trim());
    }
  }
  if (!sections.SILABAS && !sections.LEITURA) return null;

  const list = (key: string) =>
    (sections[key] || []).map((l) => cleanMarkdown(l.replace(/^[-•*]\s*/, ""))).filter(Boolean);
  const join = (key: string) => (sections[key]?.length ? cleanMarkdown(sections[key].join(" ")) : null);

  const syllablesRaw = join("SILABAS");
  return {
    text: join("TEXTO"),
    syllablesRaw,
    syllables: syllablesRaw
      ? syllablesRaw
          .replace(/\(.*?\)/g, " ")
          .split(/[\s\-‐–—·•|/]+/)
          .map((s) => s.replace(/[.,;:!?¡¿"'«»“”。、！？]/g, "").trim())
          .filter(Boolean)
      : [],
    reading: join("LEITURA"),
    sounds: list("SONS"),
    mistakes: list("ERROS"),
  };
}

/**
 * Chinês e japonês: as sílabas faladas saem dos próprios caracteres (a IA às vezes
 * devolve romaji, que a voz japonesa leria como letras soltas).
 * No japonês, kana pequenos (ゃ, ゅ, ょ, ッ…) se juntam ao anterior: きょ, しゃ.
 */
export function characterSyllables(text: string): string[] {
  const chars = Array.from(text.replace(/[^\p{L}\p{N}ー]/gu, ""));
  const result: string[] = [];
  for (const ch of chars) {
    if (/[ぁぃぅぇぉゃゅょゎァィゥェォャュョヮー]/.test(ch) && result.length) {
      result[result.length - 1] += ch;
    } else {
      result.push(ch);
    }
  }
  return result;
}

/** A sílaba está em MAIÚSCULAS (tônica)? */
export function isStressed(syllable: string): boolean {
  return syllable.length > 0 && syllable === syllable.toUpperCase() && syllable !== syllable.toLowerCase();
}

// ---------- Comparação da tentativa de pronúncia ----------

function normalizeForCompare(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Semelhança de 0 a 100 entre o que foi dito e o esperado. */
export function similarity(said: string, expected: string): number {
  const a = Array.from(normalizeForCompare(said));
  const b = Array.from(normalizeForCompare(expected));
  if (!a.length && !b.length) return 100;
  if (!a.length || !b.length) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return Math.round((1 - prev[b.length] / Math.max(a.length, b.length)) * 100);
}
