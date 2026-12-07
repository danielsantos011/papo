"use client";

import { useEffect, useState } from "react";
import {
  DEFAULT_STUDIED,
  LANGUAGES,
  LEVELS,
  getLanguage,
  isLangId,
  isLevel,
  type LangId,
  type Level,
} from "@/lib/languages";
import { stopSpeaking } from "@/lib/speech";
import ChatMode from "./ChatMode";
import PasswordGate from "./PasswordGate";
import PracticeMode from "./PracticeMode";
import PronunciationMode from "./PronunciationMode";
import TodayMode from "./TodayMode";
import VocabMode from "./VocabMode";
import styles from "./PapoApp.module.css";

const PASSWORD_KEY = "papo:senha";
const PREFS_KEY = "papo:preferencias";

type Tab = "hoje" | "conversa" | "pronuncia" | "vocabulario" | "praticar";
const TABS: [Tab, string][] = [
  ["hoje", "🏠 Hoje"],
  ["conversa", "💬 Conversa"],
  ["pronuncia", "🗣️ Pronúncia"],
  ["vocabulario", "📒 Vocabulário"],
  ["praticar", "🏋️ Praticar"],
];

export default function PapoApp() {
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState<string | null>(null);
  const [studied, setStudied] = useState<LangId[]>(DEFAULT_STUDIED);
  const [langId, setLangId] = useState<LangId>(DEFAULT_STUDIED[0]);
  const [level, setLevel] = useState<Level>("iniciante");
  const [tab, setTab] = useState<Tab>("hoje");
  const [picking, setPicking] = useState(false);

  // Lê o que ficou salvo neste navegador (só depois de abrir a página).
  useEffect(() => {
    setPassword(localStorage.getItem(PASSWORD_KEY));
    try {
      const prefs = JSON.parse(localStorage.getItem(PREFS_KEY) || "{}");
      const savedStudied = Array.isArray(prefs.studied) ? prefs.studied.filter(isLangId) : [];
      const list: LangId[] = savedStudied.length ? savedStudied : DEFAULT_STUDIED;
      setStudied(list);
      setLangId(isLangId(prefs.lang) && list.includes(prefs.lang) ? prefs.lang : list[0]);
      if (isLevel(prefs.level)) setLevel(prefs.level);
      if (TABS.some(([id]) => id === prefs.mode)) setTab(prefs.mode);
    } catch {
      /* preferências corrompidas: usa o padrão */
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (ready) localStorage.setItem(PREFS_KEY, JSON.stringify({ lang: langId, level, mode: tab, studied }));
  }, [ready, langId, level, tab, studied]);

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
  const myLanguages = LANGUAGES.filter((l) => studied.includes(l.id));

  const logout = () => {
    stopSpeaking();
    localStorage.removeItem(PASSWORD_KEY);
    setPassword(null);
  };

  function toggleStudied(id: LangId) {
    const next = studied.includes(id) ? studied.filter((x) => x !== id) : [...studied, id];
    if (!next.length) return; // pelo menos uma língua
    // Mantém a ordem da lista de idiomas.
    const ordered = LANGUAGES.map((l) => l.id).filter((x) => next.includes(x));
    setStudied(ordered);
    if (!ordered.includes(langId)) setLangId(ordered[0]);
  }

  const common = { lang, password, onUnauthorized: logout, studied };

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
          <div className={styles.topActions}>
            <button
              className={picking ? styles.pillActive : styles.pill}
              onClick={() => setPicking((p) => !p)}
              aria-expanded={picking}
            >
              🌍 Minhas línguas
            </button>
            <button className={styles.linkButton} onClick={logout} title="Esquecer a senha neste navegador">
              Sair
            </button>
          </div>
        </div>

        {picking && (
          <div className={styles.picker}>
            <p>Marque as línguas que você estuda. Só elas aparecem no app.</p>
            <div className={styles.pickerGrid}>
              {LANGUAGES.map((l) => {
                const on = studied.includes(l.id);
                return (
                  <button
                    key={l.id}
                    className={on ? styles.langOn : styles.langOff}
                    onClick={() => toggleStudied(l.id)}
                    aria-pressed={on}
                    disabled={on && studied.length === 1}
                  >
                    <span className={styles.check}>{on ? "✓" : ""}</span>
                    <span>
                      {l.name}
                      <small lang={l.locale}>{l.native}</small>
                    </span>
                  </button>
                );
              })}
            </div>
            <button className={styles.done} onClick={() => setPicking(false)}>
              Pronto
            </button>
          </div>
        )}

        <div className={styles.controls}>
          {myLanguages.length <= 4 ? (
            <div className={styles.langTabs} role="radiogroup" aria-label="Idioma">
              {myLanguages.map((l) => (
                <button
                  key={l.id}
                  role="radio"
                  aria-checked={langId === l.id}
                  className={langId === l.id ? styles.segActive : styles.seg}
                  onClick={() => {
                    stopSpeaking();
                    setLangId(l.id);
                  }}
                >
                  {l.name}
                </button>
              ))}
            </div>
          ) : (
            <label className={styles.selectWrap}>
              <span className={styles.srOnly}>Idioma</span>
              <select
                value={langId}
                onChange={(e) => {
                  stopSpeaking();
                  setLangId(e.target.value as LangId);
                }}
                className={styles.select}
              >
                {myLanguages.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name} · {l.native}
                  </option>
                ))}
              </select>
            </label>
          )}

          {tab !== "vocabulario" && (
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
          )}
        </div>

        <nav className={styles.tabs} aria-label="Modo">
          {TABS.map(([id, label]) => (
            <button
              key={id}
              className={tab === id ? styles.tabActive : styles.tab}
              onClick={() => {
                stopSpeaking();
                setTab(id);
              }}
            >
              {label}
            </button>
          ))}
        </nav>
      </header>

      <main className={styles.main}>
        {tab === "hoje" && (
          <TodayMode
            key={lang.id}
            {...common}
            level={level}
            onGoToChat={() => {
              stopSpeaking();
              setTab("conversa");
            }}
          />
        )}
        {tab === "conversa" && <ChatMode key={lang.id} {...common} level={level} />}
        {tab === "pronuncia" && <PronunciationMode key={lang.id} {...common} level={level} />}
        {tab === "vocabulario" && <VocabMode key={lang.id} {...common} />}
        {tab === "praticar" && <PracticeMode key={lang.id} {...common} level={level} />}
      </main>
    </div>
  );
}
