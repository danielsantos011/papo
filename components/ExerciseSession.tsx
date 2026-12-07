"use client";

import { useState } from "react";
import { checkAnswer, type DiffToken } from "@/lib/diff";
import type { ExerciseItem } from "@/lib/practice";
import { speak, stopSpeaking } from "@/lib/speech";
import styles from "./Practice.module.css";

/** Mostra a frase certa marcando o que faltou (vermelho) e o que sobrou (riscado). */
export function DiffView({ tokens, locale }: { tokens: DiffToken[]; locale: string }) {
  return (
    <p className={styles.diff} lang={locale}>
      {tokens.map((t, i) => (
        <span key={i} className={styles[`diff_${t.kind}`]}>
          {t.text}
        </span>
      ))}
    </p>
  );
}

function ExerciseCard({
  item,
  locale,
  byChar,
  position,
  onNext,
}: {
  item: ExerciseItem;
  locale: string;
  byChar: boolean;
  position: string;
  onNext: (correct: boolean) => void;
}) {
  const [value, setValue] = useState("");
  const [result, setResult] = useState<ReturnType<typeof checkAnswer> | null>(null);
  const [override, setOverride] = useState(false);

  const check = () => setResult(checkAnswer(item, value, byChar));
  const correct = !!result && (result.correct || override);

  return (
    <div className={styles.card}>
      <div className={styles.cardHead}>
        <span className={styles.position}>{position}</span>
        {item.category && <span className={styles.tag}>{item.category}</span>}
      </div>
      {item.instruction && <p className={styles.instruction}>{item.instruction}</p>}
      <p className={styles.prompt} lang={locale}>
        {item.prompt}
      </p>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (result) onNext(correct);
          else check();
        }}
      >
        <input
          className={styles.answerInput}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          disabled={!!result}
          placeholder="Sua resposta (a frase toda ou só o que falta)"
          lang={locale}
          autoFocus
          autoComplete="off"
          spellCheck={false}
        />
        {!result ? (
          <div className={styles.row}>
            <button type="button" className={styles.ghost} onClick={check}>
              Não sei
            </button>
            <button className={styles.primary} disabled={!value.trim()}>
              Verificar
            </button>
          </div>
        ) : (
          <div className={correct ? styles.verdictOk : styles.verdictBad}>
            <strong>{correct ? "✅ Certo!" : value.trim() ? `❌ Quase (${result.score}%)` : "Resposta:"}</strong>
            <DiffView tokens={result.tokens} locale={locale} />
            <div className={styles.answerLine}>
              <button
                type="button"
                className={styles.speak}
                onClick={() => {
                  stopSpeaking();
                  void speak(item.answer, locale, 0.85);
                }}
                aria-label="Ouvir resposta"
              >
                🔊
              </button>
              <span lang={locale}>{item.answer}</span>
            </div>
            {item.explanation && <p className={styles.explanation}>💡 {item.explanation}</p>}
            <div className={styles.row}>
              {!result.correct && value.trim() && (
                <button type="button" className={styles.ghost} onClick={() => setOverride((o) => !o)}>
                  {override ? "Desfazer" : "Eu acertei (escrevi de outro jeito)"}
                </button>
              )}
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

/** Sequência de exercícios com placar no fim. */
export default function ExerciseSession({
  items,
  locale,
  byChar,
  onItemResult,
  onFinish,
  onRestart,
}: {
  items: ExerciseItem[];
  locale: string;
  byChar: boolean;
  onItemResult?: (index: number, correct: boolean) => void;
  onFinish?: (correct: number, total: number) => void;
  onRestart?: () => void;
}) {
  const [index, setIndex] = useState(0);
  const [hits, setHits] = useState(0);

  if (index >= items.length) {
    return (
      <div className={styles.card}>
        <h3 className={styles.doneTitle}>
          {hits === items.length ? "🎉 Perfeito!" : hits >= items.length / 2 ? "👏 Muito bem!" : "💪 Continue praticando!"}
        </h3>
        <p>
          Você acertou <b>{hits}</b> de <b>{items.length}</b>.
        </p>
        {onRestart && (
          <button className={styles.primary} onClick={onRestart}>
            Fazer outros
          </button>
        )}
      </div>
    );
  }

  return (
    <ExerciseCard
      key={index}
      item={items[index]}
      locale={locale}
      byChar={byChar}
      position={`${index + 1} / ${items.length}`}
      onNext={(correct) => {
        onItemResult?.(index, correct);
        const newHits = hits + (correct ? 1 : 0);
        setHits(newHits);
        if (index + 1 >= items.length) onFinish?.(newHits, items.length);
        setIndex(index + 1);
      }}
    />
  );
}
