"use client";

import { useState } from "react";
import { bridgeLanguages, getLanguage } from "@/lib/languages";
import { comparesByChar, conjugationExercises, type ExerciseItem, type PracticeContext } from "@/lib/practice";
import { plural, shuffle } from "@/lib/store";
import { useVocab, type VocabEntry } from "@/lib/vocab";
import ExerciseSession from "./ExerciseSession";
import { usePracticeRunner } from "./usePracticeRunner";
import styles from "./Practice.module.css";

type Kind = "lacunas" | "traduzir" | "conjugar";
const SESSION = 5;

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Troca a palavra na frase por ___. O artigo fica visível como pista
 * ("la ___"), então basta escrever a palavra.
 */
function makeCloze(e: VocabEntry): ExerciseItem | null {
  const tokens = e.word.split(/\s+/);
  const candidates: string[] = [];
  const elided = /^(l'|l’|d'|d’)(.+)$/i.exec(e.word);
  if (elided) candidates.push(elided[2]);
  if (tokens.length > 1 && tokens[0].length <= 4) candidates.push(tokens.slice(1).join(" "));
  candidates.push(e.word);
  for (const c of candidates) {
    const re = new RegExp(escape(c), "i");
    if (re.test(e.sentence)) {
      const hint = Object.values(e.translations).filter(Boolean).join(" · ");
      return {
        instruction: hint ? `Complete com a palavra que falta (dica: ${hint})` : "Complete com a palavra que falta",
        prompt: e.sentence.replace(re, "___"),
        answer: e.sentence,
      };
    }
  }
  return null;
}

export default function ExercisesPractice(ctx: PracticeContext) {
  const { lang, studied } = ctx;
  const all = useVocab();
  const mine = all.filter((e) => e.lang === lang.id);
  const [kind, setKind] = useState<Kind>("lacunas");
  const [items, setItems] = useState<ExerciseItem[] | null>(null);
  const [round, setRound] = useState(0);
  const { loading, error, setError, run } = usePracticeRunner(ctx.onUnauthorized);

  const bridge = getLanguage(bridgeLanguages(lang.id, studied)[0])!;
  const pool = mine.filter((e) => e.status !== "dominado").length >= SESSION ? mine.filter((e) => e.status !== "dominado") : mine;
  const clozeItems = pool.filter((e) => e.sentence).map(makeCloze).filter((x): x is ExerciseItem => !!x);
  const translateItems = pool
    .filter((e) => e.sentence && e.sentenceTranslation)
    .map((e) => ({ instruction: `Escreva em ${lang.name.toLowerCase()}`, prompt: e.sentenceTranslation, answer: e.sentence }));

  async function start(k: Kind) {
    setKind(k);
    setError("");
    if (k === "lacunas" || k === "traduzir") {
      const source = k === "lacunas" ? clozeItems : translateItems;
      if (!source.length) {
        setItems(null);
        setError("Adicione palavras com frase de exemplo no 📒 Vocabulário para gerar este exercício.");
        return;
      }
      setItems(shuffle(source).slice(0, SESSION));
    } else {
      const verbs = shuffle(mine.filter((e) => e.wordClass === "verbo").map((e) => e.word)).slice(0, 5);
      const got = await run(() => conjugationExercises(ctx, verbs));
      setItems(got ? got.slice(0, SESSION) : null);
    }
    setRound((r) => r + 1);
  }

  const kinds: [Kind, string, string][] = [
    ["lacunas", "✏️ Completar lacunas", plural(clozeItems.length, "frase sua", "frases suas")],
    ["traduzir", `🔁 Traduzir do ${bridge.name.toLowerCase()}`, plural(translateItems.length, "frase sua", "frases suas")],
    ["conjugar", "🔤 Conjugar verbos", "a IA cria com seus verbos"],
  ];

  return (
    <div className={styles.stack}>
      <div className={styles.choiceGrid}>
        {kinds.map(([id, label, sub]) => (
          <button
            key={id}
            className={items && kind === id ? styles.choiceActive : styles.choice}
            onClick={() => start(id)}
            disabled={loading}
          >
            <strong>{label}</strong>
            <span>{sub}</span>
          </button>
        ))}
      </div>
      {loading && <div className={styles.loadingCard}>Criando exercícios…</div>}
      {error && <div className={styles.error}>{error}</div>}
      {items && !loading && (
        <ExerciseSession
          key={round}
          items={items}
          locale={lang.locale}
          byChar={comparesByChar(lang.id)}
          onRestart={() => start(kind)}
        />
      )}
      {!items && !loading && !error && (
        <p className={styles.hint}>
          Escolha um tipo de exercício. Lacunas e tradução usam as frases do seu vocabulário (sem passar pelo português).
        </p>
      )}
    </div>
  );
}
