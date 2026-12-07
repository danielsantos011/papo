"use client";

import { useRef, useState } from "react";
import type { LangId, Language } from "@/lib/languages";
import { fillWithAI, isUnauthorized, vocab } from "@/lib/vocab";
import styles from "./SaveWordButton.module.css";

/**
 * "📒 Salvar palavra": guarda uma palavra no vocabulário. Se houver texto selecionado
 * na tela, ele já vem preenchido. A IA completa as traduções em segundo plano.
 */
export default function SaveWordButton({
  lang,
  studied,
  password,
  onUnauthorized,
  initial = "",
  label = "Salvar palavra",
}: {
  lang: Language;
  studied: LangId[];
  password: string;
  onUnauthorized: () => void;
  initial?: string;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const [status, setStatus] = useState<"" | "saved" | "exists">("");
  const selection = useRef("");

  function openForm() {
    const picked = selection.current.trim().replace(/\s+/g, " ").slice(0, 80);
    setValue(picked || initial);
    setStatus("");
    setOpen(true);
  }

  function save(e: React.FormEvent) {
    e.preventDefault();
    const word = value.trim();
    if (!word) return;
    if (vocab.find(lang.id, word)) {
      setStatus("exists");
      return;
    }
    const entry = vocab.add({ lang: lang.id, word });
    fillWithAI(entry.id, password, studied).catch((err) => {
      if (isUnauthorized(err)) onUnauthorized();
    });
    setStatus("saved");
    setOpen(false);
  }

  if (open) {
    return (
      <form className={styles.form} onSubmit={save}>
        <input
          className={styles.input}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Palavra ou expressão"
          lang={lang.locale}
          autoFocus
          maxLength={80}
        />
        <button className={styles.save} disabled={!value.trim()}>
          Salvar
        </button>
        <button type="button" className={styles.cancel} onClick={() => setOpen(false)} aria-label="Cancelar">
          ×
        </button>
        {status === "exists" && <span className={styles.note}>Já está no vocabulário.</span>}
      </form>
    );
  }

  return (
    <button
      type="button"
      className={styles.button}
      // Guarda a seleção antes que o clique a apague.
      onPointerDown={() => {
        selection.current = window.getSelection()?.toString() || "";
      }}
      onMouseDown={(e) => e.preventDefault()}
      onClick={openForm}
      title="Selecione uma palavra na mensagem e clique aqui"
    >
      {status === "saved" ? "✓ Salva no vocabulário" : `📒 ${label}`}
    </button>
  );
}
