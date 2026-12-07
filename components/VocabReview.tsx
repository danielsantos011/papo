"use client";

import { useState } from "react";
import { bridgeLanguages, getLanguage, type LangId, type Language } from "@/lib/languages";
import { speak, stopSpeaking } from "@/lib/speech";
import { shuffle } from "@/lib/store";
import { intervalLabel, isDue, nextBox, useVocab, vocab, type Grade, type VocabEntry } from "@/lib/vocab";
import styles from "./Vocab.module.css";

type Scope = "hoje" | "pendentes" | "todas";
type Direction = "palavra" | "traducao";

interface Props {
  lang: Language;
  studied: LangId[];
  /** Dentro do Treino do dia: começa direto com as palavras agendadas. */
  embedded?: { max: number; onFinish: () => void };
}

function pick(entries: VocabEntry[], scope: Scope, max?: number): string[] {
  const pool = entries.filter((e) => (scope === "hoje" ? isDue(e) : scope === "pendentes" ? e.status !== "dominado" : true));
  // As mais atrasadas primeiro; dentro do mesmo dia, ordem aleatória.
  const ordered = shuffle(pool).sort((a, b) => a.due.localeCompare(b.due));
  return (max ? ordered.slice(0, max) : ordered).map((e) => e.id);
}

/** Revisão com repetição espaçada: quem você lembra volta cada vez mais tarde. */
export default function VocabReview({ lang, studied, embedded }: Props) {
  const all = useVocab();
  const entries = all.filter((e) => e.lang === lang.id);
  const bridges = bridgeLanguages(lang.id, studied).map((id) => getLanguage(id)!);

  const [scope, setScope] = useState<Scope>("hoje");
  const [direction, setDirection] = useState<Direction>("palavra");
  const [deck, setDeck] = useState<string[] | null>(() => (embedded ? pick(entries, "hoje", embedded.max) : null));
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [requeued, setRequeued] = useState<Set<string>>(new Set());
  const [score, setScore] = useState({ sabia: 0, revisar: 0 });

  const counts = {
    hoje: entries.filter(isDue).length,
    pendentes: entries.filter((e) => e.status !== "dominado").length,
    todas: entries.length,
  };

  function start() {
    setDeck(pick(entries, scope));
    setIndex(0);
    setRevealed(false);
    setRequeued(new Set());
    setScore({ sabia: 0, revisar: 0 });
  }

  const say = (text: string) => {
    stopSpeaking();
    void speak(text, lang.locale, 0.85);
  };

  // ----- Tela inicial -----
  if (!deck) {
    return (
      <div className={styles.reviewSetup}>
        <h2>Revisão de {lang.name.toLowerCase()}</h2>
        <p className={styles.muted}>
          Repetição espaçada: se você lembra, a palavra volta daqui a mais dias (1 → 3 → 7 → 15 → 30…). Se esquece, volta
          amanhã. Em 30 dias ela vira <b>Dominado</b>.
        </p>
        <fieldset className={styles.fieldset}>
          <legend>Quais palavras</legend>
          <label>
            <input type="radio" checked={scope === "hoje"} onChange={() => setScope("hoje")} /> Agendadas para hoje (
            {counts.hoje})
          </label>
          <label>
            <input type="radio" checked={scope === "pendentes"} onChange={() => setScope("pendentes")} /> Todas as não
            dominadas ({counts.pendentes})
          </label>
          <label>
            <input type="radio" checked={scope === "todas"} onChange={() => setScope("todas")} /> Todas ({counts.todas})
          </label>
        </fieldset>
        <fieldset className={styles.fieldset}>
          <legend>Modo</legend>
          <label>
            <input type="radio" checked={direction === "palavra"} onChange={() => setDirection("palavra")} /> Vejo a palavra
            em {lang.name.toLowerCase()} → lembro o significado
          </label>
          <label>
            <input type="radio" checked={direction === "traducao"} onChange={() => setDirection("traducao")} /> Vejo a
            tradução → lembro a palavra em {lang.name.toLowerCase()}
          </label>
        </fieldset>
        <button className={styles.primaryBig} onClick={start} disabled={!counts[scope]}>
          {counts[scope] ? `Começar (${counts[scope]} palavras)` : "Nenhuma palavra para revisar agora 🎉"}
        </button>
      </div>
    );
  }

  // ----- Fim da revisão -----
  if (index >= deck.length) {
    return (
      <div className={styles.reviewSetup}>
        <h2>🎉 Revisão concluída!</h2>
        <p>
          {deck.length === 0 ? (
            "Nenhuma palavra agendada para agora."
          ) : (
            <>
              Você lembrou de <b>{score.sabia}</b> e marcou <b>{score.revisar}</b> para rever amanhã.
            </>
          )}
        </p>
        <div className={styles.editActions}>
          {embedded ? (
            <button className={styles.primary} onClick={embedded.onFinish}>
              Continuar o treino →
            </button>
          ) : (
            <>
              <button className={styles.ghost} onClick={() => setDeck(null)}>
                Voltar
              </button>
              <button className={styles.primary} onClick={start}>
                Revisar de novo
              </button>
            </>
          )}
        </div>
      </div>
    );
  }

  const current: VocabEntry | undefined = all.find((e) => e.id === deck[index]);
  if (!current) {
    // Palavra excluída durante a revisão: pula.
    setIndex((i) => i + 1);
    return null;
  }

  function answer(grade: Grade) {
    if (!current) return;
    vocab.grade(current.id, grade);
    const remembered = grade !== "errei";
    setScore((s) => (remembered ? { ...s, sabia: s.sabia + 1 } : { ...s, revisar: s.revisar + 1 }));
    // Quem você não lembrou aparece mais uma vez no fim desta sessão.
    if (!remembered && !requeued.has(current.id)) {
      setDeck((d) => (d ? [...d, current.id] : d));
      setRequeued((r) => new Set(r).add(current.id));
    }
    setRevealed(false);
    setIndex((i) => i + 1);
  }

  const translations = (
    <div className={styles.translations}>
      {bridges.map((b) => (
        <div key={b.id} className={styles.tr}>
          <span className={styles.trLang}>{b.name}</span>
          <span lang={b.locale}>{current.translations[b.id] || "—"}</span>
        </div>
      ))}
    </div>
  );
  const wordBlock = (
    <div className={styles.flashWord}>
      <button className={styles.speak} onClick={() => say(current.word)} aria-label="Ouvir">
        🔊
      </button>
      <span lang={lang.locale}>{current.word}</span>
    </div>
  );

  return (
    <div className={styles.review}>
      <div className={styles.progress}>
        <span>
          {index + 1} / {deck.length}
        </span>
        <div className={styles.progressBar}>
          <span style={{ width: `${(index / deck.length) * 100}%` }} />
        </div>
        {!embedded && (
          <button className={styles.link} onClick={() => setDeck(null)}>
            Sair
          </button>
        )}
      </div>

      <div className={styles.flashcard}>
        {current.wordClass && <span className={styles.badge}>{current.wordClass}</span>}
        {direction === "palavra" ? wordBlock : translations}

        {revealed ? (
          <div className={styles.answer}>
            {direction === "palavra" ? translations : wordBlock}
            {current.sentence && (
              <div className={styles.sentence}>
                <p lang={lang.locale}>
                  <button className={styles.speakSmall} onClick={() => say(current.sentence)} aria-label="Ouvir frase">
                    🔊
                  </button>
                  {current.sentence}
                </p>
                {current.sentenceTranslation && <p className={styles.muted}>{current.sentenceTranslation}</p>}
              </div>
            )}
            {current.notes && <p className={styles.notes}>📝 {current.notes}</p>}
          </div>
        ) : (
          <button className={styles.primaryBig} onClick={() => setRevealed(true)}>
            Mostrar resposta
          </button>
        )}
      </div>

      {revealed && (
        <div className={styles.answerButtons}>
          <button className={styles.ansBad} onClick={() => answer("errei")}>
            😕 Não lembrei
            <small>volta {intervalLabel(nextBox(current.box, "errei"))}</small>
          </button>
          <button className={styles.ansMid} onClick={() => answer("dificil")}>
            🙂 Com esforço
            <small>volta {intervalLabel(nextBox(current.box, "dificil"))}</small>
          </button>
          <button className={styles.ansGood} onClick={() => answer("facil")}>
            😎 Fácil
            <small>volta {intervalLabel(nextBox(current.box, "facil"))}</small>
          </button>
        </div>
      )}
    </div>
  );
}
