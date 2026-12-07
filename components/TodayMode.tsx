"use client";

import { useEffect, useState } from "react";
import { TRAINING_STEPS, markStep, useMistakes, useTraining, type TrainingStep } from "@/lib/notebook";
import type { PracticeContext } from "@/lib/practice";
import { plural } from "@/lib/store";
import { isDue, useVocab } from "@/lib/vocab";
import ListeningPractice from "./ListeningPractice";
import MistakesPractice from "./MistakesPractice";
import VocabReview from "./VocabReview";
import styles from "./Practice.module.css";

const REVIEW_MAX = 15;
const DICTATION_COUNT = 3;

/** Treino do dia: uma sessão guiada de ~15 minutos. */
export default function TodayMode({ onGoToChat, ...ctx }: PracticeContext & { onGoToChat: () => void }) {
  const { lang } = ctx;
  const words = useVocab().filter((e) => e.lang === lang.id);
  const due = words.filter(isDue).length;
  const pendingMistakes = useMistakes().filter((m) => m.lang === lang.id && !m.resolved).length;
  const { doneToday, streak } = useTraining(lang.id);
  const [active, setActive] = useState<TrainingStep | null>(null);

  // Etapas sem nada a fazer contam como feitas.
  useEffect(() => {
    if (due === 0 && !doneToday.includes("revisar")) markStep(lang.id, "revisar");
    if (pendingMistakes === 0 && !doneToday.includes("erros")) markStep(lang.id, "erros");
  }, [due, pendingMistakes, doneToday, lang.id]);

  const finish = (step: TrainingStep) => {
    markStep(lang.id, step);
    setActive(null);
  };

  const allDone = TRAINING_STEPS.every((s) => doneToday.includes(s));

  const steps: { id: TrainingStep; icon: string; title: string; detail: string; time: string }[] = [
    {
      id: "revisar",
      icon: "🃏",
      title: "Revisar palavras",
      detail: due ? `${plural(Math.min(due, REVIEW_MAX), "palavra agendada", "palavras agendadas")} para hoje` : "Nada agendado para hoje",
      time: "5 min",
    },
    {
      id: "erros",
      icon: "🩹",
      title: "Treinar meus erros",
      detail: pendingMistakes ? `${plural(pendingMistakes, "erro", "erros")} para superar` : "Nenhum erro pendente",
      time: "3 min",
    },
    { id: "ditado", icon: "🎧", title: "Ditado", detail: `${DICTATION_COUNT} frases para ouvir e escrever`, time: "3 min" },
    { id: "conversa", icon: "💬", title: "Conversar", detail: "Uma conversa ou situação real de 5 minutos", time: "5 min" },
  ];

  if (active) {
    const step = steps.find((s) => s.id === active)!;
    return (
      <div className={styles.wrap}>
        <div className={styles.activeHead}>
          <button className={styles.linkButton} onClick={() => setActive(null)}>
            ← Voltar ao treino
          </button>
          <strong>
            {step.icon} {step.title}
          </strong>
        </div>
        {active === "revisar" && (
          <VocabReview {...ctx} embedded={{ max: REVIEW_MAX, onFinish: () => finish("revisar") }} />
        )}
        {active === "erros" && <MistakesPractice {...ctx} practiceOnly onDone={() => markStep(lang.id, "erros")} />}
        {active === "ditado" && (
          <ListeningPractice {...ctx} mode="ditado" count={DICTATION_COUNT} onDone={() => markStep(lang.id, "ditado")} />
        )}
      </div>
    );
  }

  return (
    <div className={styles.wrap}>
      <div className={styles.hero}>
        <div>
          <h2>Treino de hoje · {lang.name}</h2>
          <p>Cerca de 15 minutos. Pequeno, mas todo dia, é o que faz a língua ficar.</p>
        </div>
        <div className={styles.streak} title="Dias seguidos com o treino completo">
          <span>{streak >= 1 ? "🔥" : "🌱"}</span>
          <strong>{streak}</strong>
          <small>{streak === 1 ? "dia seguido" : "dias seguidos"}</small>
        </div>
      </div>

      {allDone && (
        <div className={styles.verdictOk}>
          <strong>🎉 Treino de hoje completo!</strong>
          <span>Volte amanhã para manter a sequência. Se quiser mais, explore a aba 🏋️ Praticar.</span>
        </div>
      )}

      <ol className={styles.steps}>
        {steps.map((s, i) => {
          const done = doneToday.includes(s.id);
          return (
            <li key={s.id} className={done ? styles.stepDone : styles.step}>
              <span className={styles.stepNumber}>{done ? "✓" : i + 1}</span>
              <div className={styles.stepText}>
                <strong>
                  {s.icon} {s.title}
                </strong>
                <span>
                  {s.detail} · {s.time}
                </span>
              </div>
              <button
                className={done ? styles.ghost : styles.primary}
                onClick={() => {
                  if (s.id === "conversa") {
                    markStep(lang.id, "conversa");
                    onGoToChat();
                  } else setActive(s.id);
                }}
                disabled={(s.id === "revisar" && !due) || (s.id === "erros" && !pendingMistakes)}
              >
                {done ? "Fazer de novo" : "Começar"}
              </button>
            </li>
          );
        })}
      </ol>

      <p className={styles.hint}>
        No caderno de {lang.name.toLowerCase()}: {plural(words.length, "palavra", "palavras")},{" "}
        {plural(words.filter((w) => w.status === "dominado").length, "dominada", "dominadas")} e{" "}
        {plural(pendingMistakes, "erro", "erros")} a superar.
      </p>
    </div>
  );
}
