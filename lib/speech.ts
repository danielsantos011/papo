// Voz no navegador: reconhecimento (SpeechRecognition) e síntese (speechSynthesis).
// Só roda no navegador.

export interface RecognitionResultEvent {
  resultIndex: number;
  results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
}

export interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: RecognitionResultEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
}

type RecognitionCtor = new () => Recognition;

export function getRecognitionCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: RecognitionCtor;
    webkitSpeechRecognition?: RecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function supportsRecognition(): boolean {
  return getRecognitionCtor() !== null;
}

export function supportsSynthesis(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

export function recognitionErrorMessage(error: string): string {
  switch (error) {
    case "not-allowed":
    case "service-not-allowed":
      return "O microfone está bloqueado. Clique no cadeado ao lado do endereço do site e permita o microfone.";
    case "audio-capture":
      return "Nenhum microfone encontrado.";
    case "no-speech":
      return "Não ouvi nada. Tente de novo, falando um pouco mais alto.";
    case "network":
      return "O reconhecimento de voz precisa de internet. Verifique a conexão.";
    case "language-not-supported":
      return "Seu navegador não reconhece voz neste idioma.";
    default:
      return "Não consegui usar o microfone. Tente de novo.";
  }
}

/**
 * Escuta uma fala curta. Chama onText a cada pedaço reconhecido e onEnd ao terminar.
 * Devolve o objeto de reconhecimento (para poder parar) ou null se não houver suporte.
 */
export function startDictation(
  locale: string,
  handlers: { onText: (text: string) => void; onEnd: (error?: string) => void },
): Recognition | null {
  const Ctor = getRecognitionCtor();
  if (!Ctor) return null;
  const rec = new Ctor();
  rec.lang = locale;
  rec.continuous = false;
  rec.interimResults = true;
  rec.maxAlternatives = 1;
  let lastError: string | undefined;
  rec.onresult = (e) => {
    let text = "";
    for (let i = 0; i < e.results.length; i++) text += e.results[i][0].transcript;
    handlers.onText(text.trim());
  };
  rec.onerror = (e) => {
    lastError = e.error;
  };
  rec.onend = () => handlers.onEnd(lastError);
  try {
    rec.start();
  } catch {
    return null;
  }
  return rec;
}

// ---------- Síntese de voz ----------

let voicesPromise: Promise<SpeechSynthesisVoice[]> | null = null;

function loadVoices(): Promise<SpeechSynthesisVoice[]> {
  if (!supportsSynthesis()) return Promise.resolve([]);
  const now = window.speechSynthesis.getVoices();
  if (now.length) return Promise.resolve(now);
  if (!voicesPromise) {
    voicesPromise = new Promise((resolve) => {
      const done = () => resolve(window.speechSynthesis.getVoices());
      window.speechSynthesis.addEventListener("voiceschanged", done, { once: true });
      setTimeout(done, 1500);
    }).then((v) => {
      voicesPromise = null;
      return v as SpeechSynthesisVoice[];
    });
  }
  return voicesPromise;
}

function pickVoice(voices: SpeechSynthesisVoice[], locale: string): SpeechSynthesisVoice | null {
  const norm = (l: string) => l.replace("_", "-").toLowerCase();
  const target = locale.toLowerCase();
  const base = target.split("-")[0];
  const exact = voices.filter((v) => norm(v.lang) === target);
  const pool = exact.length ? exact : voices.filter((v) => norm(v.lang).startsWith(base));
  return (
    pool.find((v) => /google/i.test(v.name)) ||
    pool.find((v) => /natural|online/i.test(v.name)) ||
    pool[0] ||
    null
  );
}

/** Diz se o aparelho tem uma voz instalada para o idioma. */
export async function hasVoiceFor(locale: string): Promise<boolean> {
  return pickVoice(await loadVoices(), locale) !== null;
}

// O Chrome às vezes "esquece" falas sem referência e nunca avisa o fim: guardamos aqui.
const activeUtterances = new Set<SpeechSynthesisUtterance>();
let speakGeneration = 0;

/** Fala o texto e resolve quando termina (ou quando é interrompido). */
export async function speak(text: string, locale: string, rate = 1): Promise<void> {
  if (!supportsSynthesis() || !text.trim()) return;
  const generation = speakGeneration;
  const voices = await loadVoices();
  if (generation !== speakGeneration) return; // foi cancelado enquanto carregava
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = locale;
    const voice = pickVoice(voices, locale);
    if (voice) u.voice = voice;
    u.rate = rate;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      clearTimeout(safety);
      activeUtterances.delete(u);
      resolve();
    };
    u.onend = finish;
    u.onerror = finish;
    // Rede de segurança caso o navegador não avise o fim da fala.
    const safety = setTimeout(finish, (Array.from(text).length * 250) / rate + 4000);
    activeUtterances.add(u);
    window.speechSynthesis.speak(u);
  });
}

/** Fala vários trechos com uma pausa entre eles (ex.: sílaba por sílaba). */
export async function speakSequence(parts: string[], locale: string, rate: number, pauseMs: number) {
  const generation = speakGeneration;
  for (const part of parts) {
    if (generation !== speakGeneration) return;
    await speak(part, locale, rate);
    if (generation !== speakGeneration) return;
    await new Promise((r) => setTimeout(r, pauseMs));
  }
}

export function stopSpeaking() {
  speakGeneration++;
  if (supportsSynthesis()) window.speechSynthesis.cancel();
}

/** Espera o navegador terminar de falar de verdade (até um limite). */
export async function waitUntilSilent(maxMs = 15000) {
  if (!supportsSynthesis()) return;
  const start = Date.now();
  while (window.speechSynthesis.speaking && Date.now() - start < maxMs) {
    await new Promise((r) => setTimeout(r, 150));
  }
  // Pequena folga para o fim do som não ser captado pelo microfone.
  await new Promise((r) => setTimeout(r, 300));
}
