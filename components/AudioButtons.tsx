"use client";

import { useState } from "react";
import { speak, stopSpeaking, supportsSynthesis } from "@/lib/speech";
import styles from "./AudioButtons.module.css";

/** Botão que toca um áudio; clicar de novo enquanto toca faz parar. */
export function SpeakButton({
  icon,
  label,
  onPlay,
  disabled,
}: {
  icon: string;
  label: string;
  onPlay: () => Promise<void>;
  disabled?: boolean;
}) {
  const [active, setActive] = useState(false);

  async function click() {
    stopSpeaking();
    if (active) return;
    setActive(true);
    try {
      await onPlay();
    } finally {
      setActive(false);
    }
  }

  return (
    <button
      type="button"
      className={active ? styles.buttonActive : styles.button}
      onClick={click}
      disabled={disabled || !supportsSynthesis()}
      aria-pressed={active}
    >
      <span aria-hidden="true">{active ? "⏹" : icon}</span>
      {active ? "Parar" : label}
    </button>
  );
}

/** "Ouvir" (velocidade normal) e "Devagar" (0,6×). */
export default function AudioButtons({ text, locale }: { text: string; locale: string }) {
  if (!text) return null;
  return (
    <div className={styles.group}>
      <SpeakButton icon="🔊" label="Ouvir" onPlay={() => speak(text, locale, 1)} />
      <SpeakButton icon="🐢" label="Devagar" onPlay={() => speak(text, locale, 0.6)} />
    </div>
  );
}
