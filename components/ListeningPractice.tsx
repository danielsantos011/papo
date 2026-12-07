"use client";

import { useEffect, useRef, useState } from "react";
import { diffWords } from "@/lib/diff";
import { comparesByChar, practiceSentences, type PracticeContext, type Sentence } from "@/lib/practice";
import { recognitionErrorMessage, speak, startDictation, stopSpeaking, supportsRecognition, type Recognition } from "@/lib/speech";
import { DiffView } from "./ExerciseSession";
import { usePracticeRunner } from "./usePracticeRunner";
import styles from "./Practice.module.css";

export type ListeningMode = "ditado" | "repetir";

/**
 * Ditado: ouve e escreve. Repetir (shadowing): ouve e repete em voz alta.
 * As frases vêm do seu vocabulário e a IA completa o que faltar.
 */
export default function ListeningPractice({
  mode,
  count = 5,
  onDone,
  ...ctx
}: PracticeContext & { mode: ListeningMode; count?: number; onDone?: () => void }) {
  const { lang } = ctx;
  const [sentences, setSentences] = useState<Sentence[] | null>(null);
  const [index, setIndex] = useState(0);
  const [scores, setScores] = useState<number[]>([]);
  const { loading, error, run } = usePracticeRunner(ctx.onUnauthorized);

  async function load() {
    const got = await run(() => practiceSentences(ctx, count));
    if (got) {
      setSentences(got.slice(0, count));
      setIndex(0);
      setScores([]);
    }
  }

  useEffect(() => {
    void load();
    return () => stopSpeaking();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  if (loading) return <div className={styles.loadingCard}>Preparando frases…</div>;
  if (error)
    return (
      <div className={styles.stack}>
        <div className={styles.error}>{error}</div>
        <button className={styles.primary} onClick={load}>
          Tentar de novo
        </button>
      </div>
    );
  if (!sentences) return null;

  if (index >= sentences.length) {
    const avg = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;
    return (
      <div className={styles.card}>
        <h3 className={styles.doneTitle}>{avg >= 85 ? "🎉 Ouvido afiado!" : avg >= 60 ? "👏 Bom trabalho!" : "💪 Continue treinando!"}</h3>
        <p>
          Média de acerto: <b>{avg}%</b> em {scores.length} frases.
        </p>
        {!onDone && (
          <button className={styles.primary} onClick={load}>
            Novas frases
          </button>
        )}
      </div>
    );
  }

  const Item = mode === "ditado" ? DictationItem : ShadowItem;
  return (
    <Item
      key={`${mode}-${index}`}
      sentence={sentences[index]}
      locale={lang.locale}
      byChar={comparesByChar(lang.id)}
      position={`${index + 1} / ${sentences.length}`}
      onNext={(score) => {
        setScores((s) => [...s, score]);
        if (index + 1 >= sentences.length) onDone?.();
        setIndex(index + 1);
      }}
    />
  );
}

interface ItemProps {
  sentence: Sentence;
  locale: string;
  byChar: boolean;
  position: string;
  onNext: (score: number) => void;
}

function PlayButtons({ text, locale, autoPlay }: { text: string; locale: string; autoPlay?: boolean }) {
  useEffect(() => {
    if (autoPlay) void speak(text, locale, 0.9);
    return () => stopSpeaking();
  }, [text, locale, autoPlay]);
  const play = (rate: number) => {
    stopSpeaking();
    void speak(text, locale, rate);
  };
  return (
    <div className={styles.row}>
      <button type="button" className={styles.playBig} onClick={() => play(0.9)}>
        🔊 Ouvir
      </button>
      <button type="button" className={styles.playBig} onClick={() => play(0.6)}>
        🐢 Devagar
      </button>
    </div>
  );
}

function DictationItem({ sentence, locale, byChar, position, onNext }: ItemProps) {
  const [value, setValue] = useState("");
  const [result, setResult] = useState<ReturnType<typeof diffWords> | null>(null);

  return (
    <div className={styles.card}>
      <div className={styles.cardHead}>
        <span className={styles.position}>{position}</span>
        <span className={styles.tag}>Ditado</span>
      </div>
      <p className={styles.instruction}>Ouça e escreva exatamente o que ouviu.</p>
      <PlayButtons text={sentence.text} locale={locale} autoPlay />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (result) onNext(result.score);
          else setResult(diffWords(sentence.text, value, byChar));
        }}
      >
        <input
          className={styles.answerInput}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          disabled={!!result}
          placeholder="Escreva o que ouviu"
          lang={locale}
          autoFocus
          autoComplete="off"
          spellCheck={false}
        />
        {!result ? (
          <div className={styles.row}>
            <button className={styles.primary} disabled={!value.trim()}>
              Verificar
            </button>
          </div>
        ) : (
          <div className={result.score >= 90 ? styles.verdictOk : styles.verdictBad}>
            <strong>{result.score >= 90 ? "✅ Perfeito!" : `${result.score}% certo`}</strong>
            <DiffView tokens={result.tokens} locale={locale} />
            <p className={styles.legend}>
              <span className={styles.diff_missing}>vermelho</span> = faltou ou errou ·{" "}
              <span className={styles.diff_extra}>riscado</span> = sobrou
            </p>
            {sentence.translation && <p className={styles.explanation}>{sentence.translation}</p>}
            <div className={styles.row}>
              <button className={styles.primary} autoFocus>
                Próximo →
              </button>
            </div>
          </div>
        )}
      </form>
    </div>
  );
}

function ShadowItem({ sentence, locale, byChar, position, onNext }: ItemProps) {
  const [recording, setRecording] = useState(false);
  const [said, setSaid] = useState("");
  const [result, setResult] = useState<ReturnType<typeof diffWords> | null>(null);
  const [error, setError] = useState("");
  const [best, setBest] = useState(0);
  const recRef = useRef<Recognition | null>(null);

  useEffect(() => () => recRef.current?.abort(), []);

  function record() {
    if (recRef.current) {
      recRef.current.stop();
      return;
    }
    stopSpeaking();
    setError("");
    setResult(null);
    let heard = "";
    const rec = startDictation(locale, {
      onText: (t) => {
        heard = t;
        setSaid(t);
      },
      onEnd: (err) => {
        recRef.current = null;
        setRecording(false);
        if (heard) {
          const r = diffWords(sentence.text, heard, byChar);
          setResult(r);
          setBest((b) => Math.max(b, r.score));
        } else setError(err && err !== "aborted" ? recognitionErrorMessage(err) : "Não ouvi nada. Tente de novo.");
      },
    });
    if (rec) {
      recRef.current = rec;
      setRecording(true);
    } else setError("Não consegui abrir o microfone.");
  }

  if (!supportsRecognition()) {
    return <div className={styles.error}>🎤 Use o Chrome para praticar a repetição em voz alta.</div>;
  }

  return (
    <div className={styles.card}>
      <div className={styles.cardHead}>
        <span className={styles.position}>{position}</span>
        <span className={styles.tag}>Repetir</span>
      </div>
      <p className={styles.instruction}>Ouça e repita logo em seguida, imitando o ritmo e a entonação.</p>
      <p className={styles.prompt} lang={locale}>
        {sentence.text}
      </p>
      {sentence.translation && <p className={styles.hint}>{sentence.translation}</p>}
      <PlayButtons text={sentence.text} locale={locale} autoPlay />
      <button className={recording ? styles.recording : styles.record} onClick={record}>
        {recording ? "⏹ Parar" : result ? "🎙️ Repetir de novo" : "🎙️ Gravar minha voz"}
      </button>
      {recording && said && (
        <p className={styles.hint} lang={locale}>
          {said}
        </p>
      )}
      {error && <div className={styles.error}>{error}</div>}
      {result && (
        <div className={result.score >= 85 ? styles.verdictOk : styles.verdictBad}>
          <strong>
            {result.score >= 85 ? "✅ Muito bem!" : `${result.score}% reconhecido`}
            {best > result.score ? ` · melhor: ${best}%` : ""}
          </strong>
          <DiffView tokens={result.tokens} locale={locale} />
          <p className={styles.legend}>Em vermelho: palavras que o app não reconheceu na sua fala.</p>
        </div>
      )}
      {(result || error) && (
        <div className={styles.row}>
          <button className={styles.primary} onClick={() => onNext(best)}>
            Próximo →
          </button>
        </div>
      )}
    </div>
  );
}
