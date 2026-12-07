"use client";

import { useEffect, useState } from "react";
import { LANGUAGES, LEVELS, getLanguage, isLevel, isMode, type LangId, type Level, type Mode } from "@/lib/languages";
import { stopSpeaking } from "@/lib/speech";
import ChatMode from "./ChatMode";
import PasswordGate from "./PasswordGate";
import PronunciationMode from "./PronunciationMode";
import styles from "./PapoApp.module.css";

const PASSWORD_KEY = "papo:senha";
const PREFS_KEY = "papo:preferencias";

export default function PapoApp() {
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState<string | null>(null);
  const [langId, setLangId] = useState<LangId>("fr");
  const [level, setLevel] = useState<Level>("iniciante");
  const [mode, setMode] = useState<Mode>("conversa");

  // Lê o que ficou salvo neste navegador (só depois de abrir a página).
  useEffect(() => {
    setPassword(localStorage.getItem(PASSWORD_KEY));
    try {
      const prefs = JSON.parse(localStorage.getItem(PREFS_KEY) || "{}");
      if (getLanguage(prefs.lang)) setLangId(prefs.lang);
      if (isLevel(prefs.level)) setLevel(prefs.level);
      if (isMode(prefs.mode)) setMode(prefs.mode);
    } catch {
      /* preferências corrompidas: usa o padrão */
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (ready) localStorage.setItem(PREFS_KEY, JSON.stringify({ lang: langId, level, mode }));
  }, [ready, langId, level, mode]);

  if (!ready) return <div className={styles.loading} aria-busy="true" />;

  if (!password) {
    return (
      <PasswordGate
        onSuccess={(p) => {
          localStorage.setItem(PASSWORD_KEY, p);
          setPassword(p);
        }}
      />
    );
  }

  const lang = getLanguage(langId)!;
  const logout = () => {
    stopSpeaking();
    localStorage.removeItem(PASSWORD_KEY);
    setPassword(null);
  };

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <div className={styles.topRow}>
          <div className={styles.brand}>
            <span className={styles.logo} aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
            <span className={styles.brandName}>Papo</span>
          </div>
          <button className={styles.linkButton} onClick={logout} title="Esquecer a senha neste navegador">
            Sair
          </button>
        </div>

        <div className={styles.controls}>
          <label className={styles.selectWrap}>
            <span className={styles.srOnly}>Idioma</span>
            <select value={langId} onChange={(e) => setLangId(e.target.value as LangId)} className={styles.select}>
              {LANGUAGES.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name} · {l.native}
                </option>
              ))}
            </select>
          </label>

          <div className={styles.segmented} role="radiogroup" aria-label="Nível">
            {LEVELS.map((l) => (
              <button
                key={l.id}
                role="radio"
                aria-checked={level === l.id}
                className={level === l.id ? styles.segActive : styles.seg}
                onClick={() => setLevel(l.id)}
              >
                {l.label}
              </button>
            ))}
          </div>
        </div>

        <nav className={styles.tabs} aria-label="Modo">
          <button
            className={mode === "conversa" ? styles.tabActive : styles.tab}
            onClick={() => {
              stopSpeaking();
              setMode("conversa");
            }}
          >
            💬 Conversa
          </button>
          <button
            className={mode === "pronuncia" ? styles.tabActive : styles.tab}
            onClick={() => {
              stopSpeaking();
              setMode("pronuncia");
            }}
          >
            🗣️ Pronúncia
          </button>
        </nav>
      </header>

      <main className={styles.main}>
        {mode === "conversa" ? (
          <ChatMode key={lang.id} lang={lang} level={level} password={password} onUnauthorized={logout} />
        ) : (
          <PronunciationMode key={lang.id} lang={lang} level={level} password={password} onUnauthorized={logout} />
        )}
      </main>
    </div>
  );
}
