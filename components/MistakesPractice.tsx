"use client";

import { useState } from "react";
import { WINS_TO_RESOLVE, mistakes, useMistakes, type Mistake } from "@/lib/notebook";
import { comparesByChar, mistakeExercises, type ExerciseItem, type PracticeContext } from "@/lib/practice";
import { formatDate, plural } from "@/lib/store";
import ExerciseSession from "./ExerciseSession";
import { usePracticeRunner } from "./usePracticeRunner";
import styles from "./Practice.module.css";

const SESSION = 5;

/** Caderno de erros: as correções da conversa e do diário viram exercícios. */
export default function MistakesPractice({
  onDone,
  practiceOnly = false,
  ...ctx
}: PracticeContext & { onDone?: () => void; practiceOnly?: boolean }) {
  const { lang } = ctx;
  const all = useMistakes().filter((m) => m.lang === lang.id);
  const pending = all.filter((m) => !m.resolved);
  const resolved = all.filter((m) => m.resolved);
  const [session, setSession] = useState<{ items: ExerciseItem[]; ids: string[] } | null>(null);
  const [round, setRound] = useState(0);
  const [showResolved, setShowResolved] = useState(false);
  const { loading, error, run } = usePracticeRunner(ctx.onUnauthorized);

  async function start() {
    const chosen = mistakes.toPractice(lang.id, SESSION);
    if (!chosen.length) return;
    const items = await run(() => mistakeExercises(ctx, chosen));
    if (!items) return;
    // A IA dá nome ao tipo de cada erro: guardamos para agrupar.
    chosen.forEach((m, i) => {
      const cat = items[i]?.category;
      if (cat && !m.category) mistakes.update(m.id, { category: cat });
    });
    const n = Math.min(items.length, chosen.length);
    setSession({ items: items.slice(0, n), ids: chosen.slice(0, n).map((m) => m.id) });
    setRound((r) => r + 1);
  }

  const groups = new Map<string, Mistake[]>();
  for (const m of pending) {
    const key = m.category || "Ainda sem categoria";
    groups.set(key, [...(groups.get(key) || []), m]);
  }

  if (!all.length || (practiceOnly && !pending.length)) {
    return (
      <div className={styles.emptyCard}>
        <p>🩹 Nenhum erro pendente em {lang.name.toLowerCase()}.</p>
        <p className={styles.hint}>
          As correções (✏️) que aparecem na Conversa e no Diário entram aqui sozinhas, para você treinar o que mais erra.
        </p>
      </div>
    );
  }

  return (
    <div className={styles.stack}>
      {!session && (
        <div className={styles.callout}>
          <div>
            <strong>{plural(pending.length, "erro", "erros")} para superar</strong>
            <span className={styles.hint}>
              Cada erro some da lista depois de {WINS_TO_RESOLVE} acertos seguidos. Superados: {resolved.length}.
            </span>
          </div>
          <button className={styles.primary} onClick={start} disabled={loading || !pending.length}>
            {loading ? "Criando…" : "Praticar meus erros"}
          </button>
        </div>
      )}
      {error && <div className={styles.error}>{error}</div>}

      {session && (
        <ExerciseSession
          key={round}
          items={session.items}
          locale={lang.locale}
          byChar={comparesByChar(lang.id)}
          onItemResult={(i, correct) => mistakes.record(session.ids[i], correct)}
          onFinish={() => onDone?.()}
          onRestart={practiceOnly ? undefined : () => setSession(null)}
        />
      )}

      {!practiceOnly && !session && (
        <>
          {[...groups.entries()].map(([category, list]) => (
            <section key={category} className={styles.group}>
              <h3>
                {category} <span>({list.length})</span>
              </h3>
              <ul className={styles.mistakeList}>
                {list.map((m) => (
                  <MistakeRow key={m.id} m={m} locale={lang.locale} />
                ))}
              </ul>
            </section>
          ))}
          {resolved.length > 0 && (
            <button className={styles.linkButton} onClick={() => setShowResolved((s) => !s)}>
              {showResolved ? "Esconder" : "Ver"} erros superados ({resolved.length})
            </button>
          )}
          {showResolved && (
            <ul className={styles.mistakeList}>
              {resolved.map((m) => (
                <MistakeRow key={m.id} m={m} locale={lang.locale} />
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

function MistakeRow({ m, locale }: { m: Mistake; locale: string }) {
  return (
    <li className={m.resolved ? styles.mistakeResolved : styles.mistake}>
      {m.original && (
        <p className={styles.wrong} lang={locale}>
          {m.original}
        </p>
      )}
      <p className={styles.right}>✏️ {m.correction}</p>
      <div className={styles.mistakeMeta}>
        <span>
          {m.source === "diario" ? "📓 Diário" : "💬 Conversa"} · {formatDate(m.createdAt)}
          {!m.resolved && m.wins > 0 ? ` · ${m.wins}/${WINS_TO_RESOLVE} acertos` : ""}
        </span>
        <span className={styles.rowTight}>
          <button
            className={styles.linkButton}
            onClick={() => mistakes.update(m.id, { resolved: !m.resolved, wins: m.resolved ? 0 : WINS_TO_RESOLVE })}
          >
            {m.resolved ? "Voltar a praticar" : "Já superei"}
          </button>
          <button className={styles.linkDanger} onClick={() => mistakes.remove(m.id)}>
            Excluir
          </button>
        </span>
      </div>
    </li>
  );
}
