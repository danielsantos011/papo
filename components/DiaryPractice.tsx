"use client";

import { useState } from "react";
import { uid } from "@/lib/api";
import { diary, mistakes, useDiary, type DiaryEntry } from "@/lib/notebook";
import { correctDiary, type PracticeContext } from "@/lib/practice";
import { speak, stopSpeaking } from "@/lib/speech";
import { formatDate, today } from "@/lib/store";
import { isUnauthorized } from "@/lib/vocab";
import styles from "./Practice.module.css";

const IDEAS = [
  "O que você fez hoje?",
  "O que você comeu hoje?",
  "Seus planos para o fim de semana",
  "Uma viagem que você quer fazer",
  "Descreva sua casa ou seu bairro",
  "Algo que te deixou feliz esta semana",
];

/** Diário: escreva algumas frases e a IA corrige, explicando em português. */
export default function DiaryPractice(ctx: PracticeContext) {
  const { lang } = ctx;
  const entries = useDiary().filter((d) => d.lang === lang.id);
  const [text, setText] = useState("");
  const [idea, setIdea] = useState(IDEAS[0]);
  const [current, setCurrent] = useState<DiaryEntry | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim() || loading) return;
    setLoading(true);
    setError("");
    try {
      const r = await correctDiary(ctx, text.trim());
      const entry: DiaryEntry = { id: uid(), lang: lang.id, date: today(), text: text.trim(), ...r };
      diary.add(entry);
      // Cada correção vai para o caderno de erros.
      for (const c of r.changes) {
        mistakes.add({
          lang: lang.id,
          original: c.original,
          correction: `${c.corrected}${c.explanation ? ` — ${c.explanation}` : ""}`,
          source: "diario",
        });
      }
      setCurrent(entry);
      setText("");
    } catch (err) {
      if (isUnauthorized(err)) ctx.onUnauthorized();
      else setError(err instanceof Error ? err.message : "Algo deu errado.");
    } finally {
      setLoading(false);
    }
  }

  const wroteToday = entries.some((d) => d.date === today());

  return (
    <div className={styles.stack}>
      {!current && (
        <form className={styles.card} onSubmit={submit}>
          <div className={styles.cardHead}>
            <span className={styles.tag}>📓 Diário em {lang.name.toLowerCase()}</span>
            {wroteToday && <span className={styles.okTag}>✓ escreveu hoje</span>}
          </div>
          <p className={styles.instruction}>Escreva 3 ou 4 frases. Tema de hoje:</p>
          <div className={styles.chipsRow}>
            {IDEAS.map((i) => (
              <button
                type="button"
                key={i}
                className={idea === i ? styles.chipActive : styles.chip}
                onClick={() => setIdea(i)}
              >
                {i}
              </button>
            ))}
          </div>
          <textarea
            className={styles.textarea}
            rows={5}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={`${idea} (escreva em ${lang.name.toLowerCase()})`}
            lang={lang.locale}
            maxLength={800}
          />
          {error && <div className={styles.error}>{error}</div>}
          <div className={styles.row}>
            <span className={styles.hint}>{text.length}/800</span>
            <button className={styles.primary} disabled={!text.trim() || loading}>
              {loading ? "Corrigindo…" : "Corrigir"}
            </button>
          </div>
        </form>
      )}

      {current && <DiaryResult entry={current} locale={lang.locale} onNew={() => setCurrent(null)} />}

      {entries.length > 0 && (
        <section className={styles.group}>
          <h3>
            Entradas anteriores <span>({entries.length})</span>
          </h3>
          {entries.slice(0, 20).map((d) => (
            <details key={d.id} className={styles.diaryItem}>
              <summary>
                {formatDate(d.date)} · {d.text.slice(0, 50)}
                {d.text.length > 50 ? "…" : ""}
              </summary>
              <DiaryResult entry={d} locale={lang.locale} />
            </details>
          ))}
        </section>
      )}
    </div>
  );
}

function DiaryResult({ entry, locale, onNew }: { entry: DiaryEntry; locale: string; onNew?: () => void }) {
  return (
    <div className={styles.card}>
      <p className={styles.label}>Você escreveu</p>
      <p className={styles.original} lang={locale}>
        {entry.text}
      </p>
      <p className={styles.label}>
        Versão corrigida{" "}
        <button
          className={styles.speak}
          onClick={() => {
            stopSpeaking();
            void speak(entry.corrected, locale, 0.9);
          }}
          aria-label="Ouvir versão corrigida"
        >
          🔊
        </button>
      </p>
      <p className={styles.corrected} lang={locale}>
        {entry.corrected}
      </p>
      {entry.changes.length > 0 ? (
        <ul className={styles.changes}>
          {entry.changes.map((c, i) => (
            <li key={i}>
              <span className={styles.wrongInline} lang={locale}>
                {c.original}
              </span>{" "}
              →{" "}
              <span className={styles.rightInline} lang={locale}>
                {c.corrected}
              </span>
              {c.explanation && <span className={styles.hint}> — {c.explanation}</span>}
            </li>
          ))}
        </ul>
      ) : (
        <p className={styles.okTag}>✅ Nenhum erro! Excelente.</p>
      )}
      {entry.comment && <p className={styles.explanation}>💬 {entry.comment}</p>}
      {entry.changes.length > 0 && onNew && (
        <p className={styles.hint}>As correções foram para 🩹 Meus erros, para você praticar depois.</p>
      )}
      {onNew && (
        <div className={styles.row}>
          <button className={styles.primary} onClick={onNew}>
            Escrever outra
          </button>
        </div>
      )}
    </div>
  );
}
