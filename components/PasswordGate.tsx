"use client";

import { useState } from "react";
import { checkPassword, errorMessage } from "@/lib/api";
import styles from "./PasswordGate.module.css";

export default function PasswordGate({ onSuccess }: { onSuccess: (password: string) => void }) {
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!value.trim() || loading) return;
    setLoading(true);
    setError("");
    try {
      await checkPassword(value.trim());
      onSuccess(value.trim());
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className={styles.wrap}>
      <form className={styles.card} onSubmit={submit}>
        <div className={styles.logo} aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
        <h1 className={styles.title}>Papo</h1>
        <p className={styles.subtitle}>Converse em 8 idiomas com uma IA que fala como nativa e corrige você em português.</p>
        <label className={styles.label} htmlFor="senha">
          Senha de acesso
        </label>
        <input
          id="senha"
          type="password"
          className={styles.input}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          autoFocus
          autoComplete="current-password"
          placeholder="Digite a senha"
        />
        {error && <p className={styles.error}>{error}</p>}
        <button className={styles.button} disabled={loading || !value.trim()}>
          {loading ? "Verificando…" : "Entrar"}
        </button>
        <p className={styles.hint}>A senha fica salva só neste navegador.</p>
      </form>
    </div>
  );
}
