"use client";

import { useState } from "react";
import { bridgeLanguages, getLanguage, type VocabStatus } from "@/lib/languages";
import { speak, stopSpeaking } from "@/lib/speech";
import { useVocab, vocab, type VocabEntry } from "@/lib/vocab";
import type { VocabProps } from "./VocabMode";
import styles from "./Vocab.module.css";

type Scope = "pendentes" | "todas";
type Direction = "palavra" | "traducao";

function shuffle<T>(list: T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export default function VocabReview({ lang, studied }: VocabProps) {
  const all = useVocab();
  const entries = all.filter((e) => e.lang === lang.id);
  const bridges = bridgeLanguages(lang.id, studied).map((id) => getLanguage(id)!);

  const [scope, setScope] = useState<Scope>("pendentes");
  const [direction, setDirection] = useState<Direction>("palavra");
  const [deck, setDeck] = useState<string[] | null>(null);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [requeued, setRequeued] = useState<Set<string>>(new Set());
  const [score, setScore] = useState({ sabia: 0, revisar: 0 });

  const pool = entries.filter((e) => scope === "todas" || e.status !== "dominado");

  function start() {
    setDeck(shuffle(pool.map((e) => e.id)));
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
          Como cobrir as colunas de tradução da planilha: tente lembrar, revele a resposta e atualize o status.
        </p>
        <fieldset className={styles.fieldset}>
          <legend>Quais palavras</legend>
          <label>
            <input type="radio" checked={scope === "pendentes"} onChange={() => setScope("pendentes")} /> Só as não dominadas (
            {entries.filter((e) => e.status !== "dominado").length})
          </label>
          <label>
            <input type="radio" checked={scope === "todas"} onChange={() => setScope("todas")} /> Todas ({entries.length})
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
        <button className={styles.primaryBig} onClick={start} disabled={!pool.length}>
          {pool.length ? `Começar (${pool.length} palavras)` : "Nenhuma palavra para revisar"}
        </button>
      </div>
    );
  }

  // ----- Fim da revisão -----
  const current: VocabEntry | undefined = all.find((e) => e.id === deck[index]);
  if (index >= deck.length) {
    return (
      <div className={styles.reviewSetup}>
        <h2>🎉 Revisão concluída!</h2>
        <p>
          Você lembrou de <b>{score.sabia}</b> e marcou <b>{score.revisar}</b> para revisar de novo.
        </p>
        <div className={styles.editActions}>
          <button className={styles.ghost} onClick={() => setDeck(null)}>
            Voltar
          </button>
          <button className={styles.primary} onClick={start}>
            Revisar de novo
          </button>
        </div>
      </div>
    );
  }
  if (!current) {
    // Palavra excluída durante a revisão: pula.
    setIndex((i) => i + 1);
    return null;
  }

  function answer(status: VocabStatus, remembered: boolean) {
    if (!current) return;
    vocab.update(current.id, { status });
    setScore((s) => (remembered ? { ...s, sabia: s.sabia + 1 } : { ...s, revisar: s.revisar + 1 }));
    // Quem não lembrou volta uma vez para o fim da fila.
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
        <button className={styles.link} onClick={() => setDeck(null)}>
          Sair
        </button>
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
          <button className={styles.ansBad} onClick={() => answer("aprendendo", false)}>
            😕 Não lembrei
          </button>
          <button className={styles.ansMid} onClick={() => answer("aprendendo", true)}>
            🙂 Aprendendo
          </button>
          <button className={styles.ansGood} onClick={() => answer("dominado", true)}>
            😎 Dominado
          </button>
        </div>
      )}
    </div>
  );
}
