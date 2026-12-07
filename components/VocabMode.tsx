"use client";

import { useState } from "react";
import type { LangId, Language } from "@/lib/languages";
import { isDue, useVocab } from "@/lib/vocab";
import VocabList from "./VocabList";
import VocabReview from "./VocabReview";
import VocabSummary from "./VocabSummary";
import styles from "./Vocab.module.css";

export interface VocabProps {
  lang: Language;
  studied: LangId[];
  password: string;
  onUnauthorized: () => void;
}

type View = "lista" | "revisar" | "resumo";

export default function VocabMode(props: VocabProps) {
  const [view, setView] = useState<View>("lista");
  const due = useVocab().filter((e) => e.lang === props.lang.id && isDue(e)).length;
  return (
    <div className={styles.wrap}>
      <div className={styles.subTabs} role="tablist">
        {(
          [
            ["lista", "📋 Minhas palavras"],
            ["revisar", `🃏 Revisar${due ? ` (${due} hoje)` : ""}`],
            ["resumo", "📊 Resumo"],
          ] as [View, string][]
        ).map(([id, label]) => (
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
      {view === "lista" && <VocabList {...props} />}
      {view === "revisar" && <VocabReview {...props} />}
      {view === "resumo" && <VocabSummary studied={props.studied} />}
    </div>
  );
}
