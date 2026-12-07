"use client";

import { LANGUAGES, STATUSES, type LangId } from "@/lib/languages";
import { dateKey, streakDays, today, useVocab } from "@/lib/vocab";
import styles from "./Vocab.module.css";

/** Equivale à aba "Resumo" da planilha: palavras por idioma e por status. */
export default function VocabSummary({ studied }: { studied: LangId[] }) {
  const all = useVocab();
  const langs = LANGUAGES.filter((l) => studied.includes(l.id) || all.some((e) => e.lang === l.id));

  const weekAgo = new Date();
  weekAgo.setDate(weekAgo.getDate() - 6);
  const weekStart = dateKey(weekAgo);
  const todayCount = all.filter((e) => e.createdAt === today()).length;
  const weekCount = all.filter((e) => e.createdAt >= weekStart).length;
  const streak = streakDays(all);

  const count = (lang: LangId | null, status: string | null) =>
    all.filter((e) => (!lang || e.lang === lang) && (!status || e.status === status)).length;

  return (
    <div className={styles.summary}>
      <div className={styles.facts}>
        <p>
          <b>Hoje:</b> {todayCount} {todayCount === 1 ? "palavra nova" : "palavras novas"}{" "}
          {todayCount >= 5 ? "✅ meta cumprida" : `(meta: 5 a 10)`}
        </p>
        <p>
          <b>Últimos 7 dias:</b> {weekCount} {weekCount === 1 ? "palavra" : "palavras"}
        </p>
        <p>
          <b>Sequência:</b> {streak} {streak === 1 ? "dia seguido" : "dias seguidos"} adicionando palavras
          {streak >= 3 ? " 🔥" : ""}
        </p>
      </div>

      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Idioma</th>
              {STATUSES.map((s) => (
                <th key={s.id}>{s.label}</th>
              ))}
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            {langs.map((l) => (
              <tr key={l.id}>
                <td>{l.name}</td>
                {STATUSES.map((s) => (
                  <td key={s.id}>{count(l.id, s.id)}</td>
                ))}
                <td>
                  <b>{count(l.id, null)}</b>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td>Total</td>
              {STATUSES.map((s) => (
                <td key={s.id}>{count(null, s.id)}</td>
              ))}
              <td>{all.length}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <p className={styles.hint}>
        Rotina sugerida: adicione de 5 a 10 palavras por dia como <b>Novo</b> e use a aba <b>Revisar</b> para passá-las a{" "}
        <b>Aprendendo</b> e <b>Dominado</b>.
      </p>
    </div>
  );
}
