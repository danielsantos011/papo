"use client";

import { useState } from "react";
import { RESOURCES } from "@/lib/languages";
import { makeReading, type PracticeContext, type Reading } from "@/lib/practice";
import { speak, stopSpeaking } from "@/lib/speech";
import SaveWordButton from "./SaveWordButton";
import { usePracticeRunner } from "./usePracticeRunner";
import styles from "./Practice.module.css";

const TOPICS = ["Um dia na cidade", "Comida e restaurantes", "Viagem", "Trabalho", "Esportes", "Cultura e cinema", "Natureza", "Tecnologia"];

/** Leituras curtas no seu nível, com perguntas e palavras clicáveis para salvar. */
export default function ReadingPractice(ctx: PracticeContext) {
  const { lang } = ctx;
  const [topic, setTopic] = useState("");
  const [reading, setReading] = useState<Reading | null>(null);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [word, setWord] = useState("");
  const { loading, error, run } = usePracticeRunner(ctx.onUnauthorized);
  const clickable = lang.id !== "zh" && lang.id !== "ja";

  async function generate(t: string) {
    stopSpeaking();
    const got = await run(() => makeReading(ctx, t));
    if (got) {
      setReading(got);
      setAnswers({});
      setWord("");
    }
  }

  const play = (rate: number) => {
    if (!reading) return;
    stopSpeaking();
    void speak(reading.text.replace(/\n+/g, " "), lang.locale, rate);
  };

  const right = reading ? reading.questions.filter((q, i) => answers[i] === q.answer).length : 0;
  const answeredAll = reading ? Object.keys(answers).length === reading.questions.length : false;

  return (
    <div className={styles.stack}>
      <form
        className={styles.card}
        onSubmit={(e) => {
          e.preventDefault();
          void generate(topic.trim() || TOPICS[Math.floor(Math.random() * TOPICS.length)]);
        }}
      >
        <p className={styles.instruction}>Escolha um tema (ou escreva o seu). O texto usa palavras que você está aprendendo.</p>
        <div className={styles.chipsRow}>
          {TOPICS.map((t) => (
            <button type="button" key={t} className={styles.chip} onClick={() => generate(t)} disabled={loading}>
              {t}
            </button>
          ))}
        </div>
        <div className={styles.row}>
          <input
            className={styles.answerInput}
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Outro tema, ex.: futebol, receitas, história…"
            maxLength={80}
          />
          <button className={styles.primary} disabled={loading}>
            {loading ? "Escrevendo…" : "Gerar texto"}
          </button>
        </div>
      </form>

      {error && <div className={styles.error}>{error}</div>}
      {loading && <div className={styles.loadingCard}>Escrevendo um texto no seu nível…</div>}

      {reading && !loading && (
        <article className={styles.card}>
          {reading.title && (
            <h3 className={styles.readingTitle} lang={lang.locale}>
              {reading.title}
            </h3>
          )}
          <div className={styles.row}>
            <button className={styles.playBig} onClick={() => play(0.9)}>
              🔊 Ouvir texto
            </button>
            <button className={styles.playBig} onClick={() => play(0.65)}>
              🐢 Devagar
            </button>
          </div>
          <div className={styles.readingText} lang={lang.locale}>
            {reading.text.split(/\n+/).map((para, pi) => (
              <p key={pi}>
                {clickable
                  ? para.split(/([\p{L}\p{M}'’-]+)/u).map((part, i) =>
                      /[\p{L}]/u.test(part) ? (
                        <button
                          key={i}
                          className={word === part ? styles.wordActive : styles.word}
                          onClick={() => setWord(part)}
                        >
                          {part}
                        </button>
                      ) : (
                        <span key={i}>{part}</span>
                      ),
                    )
                  : para}
              </p>
            ))}
          </div>
          <div className={styles.wordBar}>
            {clickable && !word && <span className={styles.hint}>Toque numa palavra que você não conhece.</span>}
            {clickable && word && (
              <>
                <button
                  className={styles.speak}
                  onClick={() => {
                    stopSpeaking();
                    void speak(word, lang.locale, 0.8);
                  }}
                  aria-label="Ouvir palavra"
                >
                  🔊
                </button>
                <strong lang={lang.locale}>{word}</strong>
              </>
            )}
            {!clickable && <span className={styles.hint}>Selecione uma palavra no texto e toque em salvar.</span>}
            <SaveWordButton
              key={word}
              lang={lang}
              studied={ctx.studied}
              password={ctx.password}
              onUnauthorized={ctx.onUnauthorized}
              initial={word}
              label="Salvar no vocabulário"
            />
          </div>

          {reading.questions.length > 0 && (
            <section className={styles.questions}>
              <h4>Você entendeu?</h4>
              {reading.questions.map((q, qi) => (
                <div key={qi} className={styles.question}>
                  <p lang={lang.locale}>
                    {qi + 1}. {q.question}
                  </p>
                  <div className={styles.options}>
                    {q.options.map((opt, oi) => {
                      const chosen = answers[qi];
                      const state =
                        chosen === undefined ? "" : oi === q.answer ? styles.optRight : oi === chosen ? styles.optWrong : "";
                      return (
                        <button
                          key={oi}
                          className={`${styles.option} ${state}`}
                          disabled={chosen !== undefined}
                          onClick={() => setAnswers((a) => ({ ...a, [qi]: oi }))}
                          lang={lang.locale}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
              {answeredAll && (
                <p className={styles.okTag}>
                  {right === reading.questions.length ? "🎉" : "👍"} {right} de {reading.questions.length} certas.
                </p>
              )}
            </section>
          )}
        </article>
      )}

      <section className={styles.group}>
        <h3>Para ir além (conteúdo real, gratuito)</h3>
        <ul className={styles.resources}>
          {RESOURCES[lang.id].map((r) => (
            <li key={r.name}>
              <strong>{r.name}</strong> — {r.kind}
            </li>
          ))}
        </ul>
        <p className={styles.hint}>
          Dica: ouça 15 minutos por dia de algo que você entende quase tudo. Ligue as legendas no próprio idioma, não em
          português.
        </p>
      </section>
    </div>
  );
}
