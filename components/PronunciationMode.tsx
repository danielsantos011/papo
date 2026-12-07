"use client";

import { useEffect, useRef, useState } from "react";
import type { LangId, Language, Level } from "@/lib/languages";
import { ApiError, askAI, errorMessage } from "@/lib/api";
import { characterSyllables, isStressed, parsePronunciation, similarity, type Pronunciation } from "@/lib/format";
import {
  recognitionErrorMessage,
  speak,
  speakSequence,
  startDictation,
  stopSpeaking,
  supportsRecognition,
  type Recognition,
} from "@/lib/speech";
import { SpeakButton } from "./AudioButtons";
import SaveWordButton from "./SaveWordButton";
import styles from "./PronunciationMode.module.css";

interface Props {
  lang: Language;
  level: Level;
  password: string;
  studied: LangId[];
  onUnauthorized: () => void;
}

interface Result {
  raw: string;
  model: string;
  parsed: Pronunciation | null;
  /** Texto no idioma estudado que será falado e comparado */
  target: string;
}

function cleanTarget(text: string): string {
  return text
    .replace(/\s*[(（].*?[)）]\s*/g, " ")
    .replace(/[«»"“”]/g, "")
    .replace(/\s*[—–]\s.*$/, "")
    .trim();
}

function scoreFeedback(score: number): { text: string; tone: "ok" | "mid" | "low" } {
  if (score >= 90) return { text: "Excelente! Saiu igualzinho.", tone: "ok" };
  if (score >= 70) return { text: "Quase lá! Compare com o áudio devagar e tente de novo.", tone: "mid" };
  return { text: "Ainda não. Ouça sílaba por sílaba e tente outra vez.", tone: "low" };
}

export default function PronunciationMode({ lang, level, password, studied, onUnauthorized }: Props) {
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [attempt, setAttempt] = useState<{ text: string; score: number | null } | null>(null);
  const [recording, setRecording] = useState(false);
  const [canListen] = useState(supportsRecognition);
  const dictRef = useRef<Recognition | null>(null);

  useEffect(
    () => () => {
      dictRef.current?.abort();
      stopSpeaking();
    },
    [],
  );

  async function analyze(text?: string) {
    const query = (text ?? input).trim();
    if (!query || loading) return;
    stopSpeaking();
    dictRef.current?.abort();
    setInput(query);
    setLoading(true);
    setError("");
    setAttempt(null);
    try {
      const { reply, model } = await askAI({
        password,
        mode: "pronuncia",
        lang: lang.id,
        level,
        messages: [{ role: "user", content: query }],
      });
      const parsed = parsePronunciation(reply);
      const target = (parsed?.text && cleanTarget(parsed.text)) || query;
      setResult({ raw: reply, model, parsed, target });
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return onUnauthorized();
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  function recordAttempt() {
    if (dictRef.current) {
      dictRef.current.stop();
      return;
    }
    if (!result) return;
    const target = result.target;
    stopSpeaking();
    setError("");
    setAttempt(null);
    let said = "";
    const rec = startDictation(lang.locale, {
      onText: (t) => {
        said = t;
        setAttempt({ text: t, score: null });
      },
      onEnd: (err) => {
        dictRef.current = null;
        setRecording(false);
        if (said) setAttempt({ text: said, score: similarity(said, target) });
        else if (err && err !== "aborted") setError(recognitionErrorMessage(err));
        else setError("Não ouvi nada. Tente de novo, falando perto do microfone.");
      },
    });
    if (rec) {
      dictRef.current = rec;
      setRecording(true);
    } else {
      setError("Não consegui abrir o microfone.");
    }
  }

  const p = result?.parsed;
  const usesCharacters = lang.id === "zh" || lang.id === "ja";
  const syllablesToSpeak = usesCharacters
    ? characterSyllables(result?.target || "")
    : (p?.syllables || []).map((s) => s.toLocaleLowerCase(lang.locale));

  return (
    <div className={styles.wrap}>
      <form
        className={styles.form}
        onSubmit={(e) => {
          e.preventDefault();
          void analyze();
        }}
      >
        <label htmlFor="pron-input" className={styles.label}>
          Palavra ou frase em {lang.name.toLowerCase()} <span>(ou em português, que eu traduzo)</span>
        </label>
        <div className={styles.inputRow}>
          <input
            id="pron-input"
            className={styles.input}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={`Ex.: ${lang.pronExamples[0]}`}
            lang={lang.locale}
            maxLength={120}
            autoComplete="off"
          />
          <button className={styles.primary} disabled={!input.trim() || loading}>
            {loading ? "Analisando…" : "Analisar"}
          </button>
        </div>
        <div className={styles.examples}>
          {lang.pronExamples.map((ex) => (
            <button key={ex} type="button" className={styles.chip} onClick={() => analyze(ex)} lang={lang.locale}>
              {ex}
            </button>
          ))}
        </div>
      </form>

      {error && <div className={styles.error}>{error}</div>}

      {loading && (
        <div className={styles.card}>
          <div className={styles.skeleton} />
          <div className={styles.skeleton} style={{ width: "60%" }} />
          <div className={styles.skeleton} style={{ width: "80%" }} />
        </div>
      )}

      {!loading && result && (
        <article className={styles.card}>
          <h2 className={styles.target} lang={lang.locale}>
            {result.target}
          </h2>

          {p ? (
            <>
              {p.syllables.length > 0 && (
                <div className={styles.syllables} aria-label="Sílabas" lang={lang.locale}>
                  {p.syllables.map((s, i) => (
                    <span key={i} className={isStressed(s) ? styles.stressed : styles.syllable}>
                      {s}
                    </span>
                  ))}
                </div>
              )}
              {p.reading && (
                <p className={styles.reading}>
                  <span>Como ler</span>
                  {p.reading}
                </p>
              )}
            </>
          ) : (
            <p className={styles.raw}>{result.raw}</p>
          )}

          <div className={styles.audio}>
            <SpeakButton icon="🐢" label="Devagar" onPlay={() => speak(result.target, lang.locale, 0.6)} />
            {syllablesToSpeak.length > 1 && (
              <SpeakButton
                icon="🧩"
                label="Sílaba por sílaba"
                onPlay={() => speakSequence(syllablesToSpeak, lang.locale, 0.7, 450)}
              />
            )}
            <SpeakButton icon="🔊" label="Normal" onPlay={() => speak(result.target, lang.locale, 1)} />
            <SaveWordButton
              key={result.target}
              lang={lang}
              studied={studied}
              password={password}
              onUnauthorized={onUnauthorized}
              initial={result.target}
              label="Salvar no vocabulário"
            />
          </div>

          {p && p.sounds.length > 0 && (
            <section className={styles.section}>
              <h3>Sons difíceis</h3>
              <ul>
                {p.sounds.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            </section>
          )}

          {p && p.mistakes.length > 0 && (
            <section className={styles.section}>
              <h3>Erros comuns de brasileiros</h3>
              <ul>
                {p.mistakes.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            </section>
          )}

          <section className={styles.practice}>
            <h3>Sua vez</h3>
            {canListen ? (
              <>
                <button className={recording ? styles.recording : styles.record} onClick={recordAttempt}>
                  {recording ? "⏹ Parar" : "🎙️ Gravar minha tentativa"}
                </button>
                {attempt && (
                  <div className={styles.attempt}>
                    <p>
                      O app entendeu: <strong lang={lang.locale}>«{attempt.text}»</strong>
                    </p>
                    {attempt.score !== null && (
                      <div className={styles.score} data-tone={scoreFeedback(attempt.score).tone}>
                        <div className={styles.bar}>
                          <span style={{ width: `${attempt.score}%` }} />
                        </div>
                        <span>
                          {attempt.score}% · {scoreFeedback(attempt.score).text}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </>
            ) : (
              <p className={styles.muted}>🎤 Use o Chrome para gravar sua pronúncia.</p>
            )}
          </section>

          <p className={styles.model} title="Modelo de IA que respondeu">
            {result.model}
          </p>
        </article>
      )}
    </div>
  );
}
