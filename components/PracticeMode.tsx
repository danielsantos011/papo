"use client";

import { useState } from "react";
import { useMistakes } from "@/lib/notebook";
import type { PracticeContext } from "@/lib/practice";
import DiaryPractice from "./DiaryPractice";
import ExercisesPractice from "./ExercisesPractice";
import ListeningPractice from "./ListeningPractice";
import MistakesPractice from "./MistakesPractice";
import ReadingPractice from "./ReadingPractice";
import styles from "./Practice.module.css";

type View = "exercicios" | "erros" | "ditado" | "repetir" | "diario" | "leitura";

export default function PracticeMode(ctx: PracticeContext) {
  const [view, setView] = useState<View>("exercicios");
  const pendingMistakes = useMistakes().filter((m) => m.lang === ctx.lang.id && !m.resolved).length;

  const views: [View, string][] = [
    ["exercicios", "✏️ Exercícios"],
    ["erros", `🩹 Meus erros${pendingMistakes ? ` (${pendingMistakes})` : ""}`],
    ["ditado", "🎧 Ditado"],
    ["repetir", "🔁 Repetir"],
    ["diario", "📓 Diário"],
    ["leitura", "📖 Leitura"],
  ];

  return (
    <div className={styles.wrap}>
      <div className={styles.subTabs} role="tablist">
        {views.map(([id, label]) => (
          <button
            key={id}
            role="tab"
            aria-selected={view === id}
            className={view === id ? styles.subTabActive : styles.subTab}
            onClick={() => setView(id)}
          >
            {label}
          </button>
        ))}
      </div>
      {view === "exercicios" && <ExercisesPractice {...ctx} />}
      {view === "erros" && <MistakesPractice {...ctx} />}
      {view === "ditado" && <ListeningPractice {...ctx} mode="ditado" />}
      {view === "repetir" && <ListeningPractice {...ctx} mode="repetir" />}
      {view === "diario" && <DiaryPractice {...ctx} />}
      {view === "leitura" && <ReadingPractice {...ctx} />}
    </div>
  );
}
