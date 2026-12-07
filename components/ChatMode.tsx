"use client";

import { useEffect, useRef, useState } from "react";
import { SCENARIOS, getScenario, type LangId, type Language, type Level } from "@/lib/languages";
import { ApiError, askAI, errorMessage, uid } from "@/lib/api";
import { parseBotMessage, speakableText } from "@/lib/format";
import {
  getRecognitionCtor,
  hasVoiceFor,
  recognitionErrorMessage,
  speak,
  startDictation,
  stopSpeaking,
  supportsRecognition,
  waitUntilSilent,
  type Recognition,
} from "@/lib/speech";
import { mistakes } from "@/lib/notebook";
import { evaluateScene, type Evaluation } from "@/lib/practice";
import { useVocab } from "@/lib/vocab";
import AudioButtons from "./AudioButtons";
import SaveWordButton from "./SaveWordButton";
import styles from "./ChatMode.module.css";

interface Props {
  lang: Language;
  level: Level;
  password: string;
  studied: LangId[];
  onUnauthorized: () => void;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  model?: string;
  /** Mensagem de controle (ex.: "comece a cena"): vai para a IA mas não aparece. */
  hidden?: boolean;
}

type HandsState = "off" | "listening" | "thinking" | "speaking";

const SILENCE_MS = 1500; // silêncio que encerra a fala no modo mãos livres
const HISTORY_SENT = 6; // mensagens enviadas à IA (economiza a cota)
const FATAL_MIC_ERRORS = ["not-allowed", "service-not-allowed", "audio-capture", "network", "language-not-supported"];

const HANDS_LABEL: Record<HandsState, string> = {
  off: "",
  listening: "Ouvindo",
  thinking: "Pensando",
  speaking: "Falando",
};

const storageKey = (langId: string) => `papo:conversa:${langId}`;
const scenarioKey = (langId: string) => `papo:cenario:${langId}`;
const START_SCENE = "(Comece a cena.)";

function loadHistory(langId: string): ChatMessage[] {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey(langId)) || "[]");
    return Array.isArray(saved)
      ? saved.filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
      : [];
  } catch {
    return [];
  }
}

export default function ChatMode(props: Props) {
  const { lang } = props;
  const hasTranslit = !!lang.translit;

  // Referências usadas dentro de callbacks de voz (que vivem mais que uma renderização).
  const propsRef = useRef(props);
  useEffect(() => {
    propsRef.current = props;
  });

  const [messages, setMessages] = useState<ChatMessage[]>(() => loadHistory(lang.id));
  const messagesRef = useRef(messages);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const loadingRef = useRef(false);
  const [error, setError] = useState("");
  const [canListen] = useState(supportsRecognition);
  const [noVoice, setNoVoice] = useState(false);

  const [dictating, setDictating] = useState(false);
  const dictRef = useRef<Recognition | null>(null);

  const [hands, setHandsState] = useState<HandsState>("off");
  const handsRef = useRef<HandsState>("off");
  const [heard, setHeard] = useState("");
  const recRef = useRef<Recognition | null>(null);
  const silenceRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // Palavras do vocabulário que ainda não estão dominadas (para praticar na conversa).
  const vocabAll = useVocab();
  const practiceWords = vocabAll
    .filter((e) => e.lang === lang.id && e.status !== "dominado")
    .slice(0, 8)
    .map((e) => e.word);

  // Situação da vida real (role-play) ativa nesta conversa.
  const [scenarioId, setScenarioId] = useState(() => localStorage.getItem(scenarioKey(lang.id)) || "");
  const scenarioRef = useRef(scenarioId);
  const scenario = getScenario(scenarioId);
  const [evaluation, setEvaluation] = useState<Evaluation | null>(null);
  const [evaluating, setEvaluating] = useState(false);

  useEffect(() => {
    scenarioRef.current = scenarioId;
    if (scenarioId) localStorage.setItem(scenarioKey(lang.id), scenarioId);
    else localStorage.removeItem(scenarioKey(lang.id));
  }, [scenarioId, lang.id]);

  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Salva o histórico deste idioma no navegador.
  useEffect(() => {
    messagesRef.current = messages;
    localStorage.setItem(storageKey(lang.id), JSON.stringify(messages.slice(-100)));
  }, [messages, lang.id]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, loading, error, evaluation]);

  useEffect(() => {
    let alive = true;
    hasVoiceFor(lang.locale).then((ok) => alive && setNoVoice(!ok));
    return () => {
      alive = false;
    };
  }, [lang.locale]);

  // Ao sair da tela: desliga microfone e voz.
  useEffect(
    () => () => {
      handsRef.current = "off";
      clearTimeout(silenceRef.current);
      recRef.current?.abort();
      dictRef.current?.abort();
      stopSpeaking();
    },
    [],
  );

  // ---------- Enviar mensagem ----------

  async function send(text: string, options: { hidden?: boolean } = {}): Promise<ChatMessage | null> {
    const content = text.trim();
    if (!content || loadingRef.current) return null;
    const { password, level, onUnauthorized } = propsRef.current;

    const userMsg: ChatMessage = { id: uid(), role: "user", content, hidden: options.hidden || undefined };
    const history = [...messagesRef.current, userMsg];
    messagesRef.current = history;
    setMessages(history);
    setInput("");
    setError("");
    loadingRef.current = true;
    setLoading(true);

    try {
      const { reply, model } = await askAI({
        password,
        mode: "conversa",
        lang: lang.id,
        level,
        messages: history.slice(-HISTORY_SENT).map(({ role, content }) => ({ role, content })),
        scenario: scenarioRef.current || undefined,
      });
      const bot: ChatMessage = { id: uid(), role: "assistant", content: reply, model };
      // A correção (✏️) vai para o caderno de erros.
      const correction = parseBotMessage(reply, hasTranslit).correction;
      if (correction && !options.hidden) {
        mistakes.add({ lang: lang.id, original: content, correction, source: "conversa" });
      }
      messagesRef.current = [...messagesRef.current, bot];
      setMessages(messagesRef.current);
      return bot;
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return null;
      }
      setError(errorMessage(err));
      return null;
    } finally {
      loadingRef.current = false;
      setLoading(false);
    }
  }

  // ---------- Ditado (botão do microfone) ----------

  function toggleDictation() {
    if (dictRef.current) {
      dictRef.current.stop();
      return;
    }
    stopSpeaking();
    setError("");
    const base = input.trim() ? input.trim() + " " : "";
    const rec = startDictation(lang.locale, {
      onText: (t) => setInput(base + t),
      onEnd: (err) => {
        dictRef.current = null;
        setDictating(false);
        if (err && err !== "aborted") setError(recognitionErrorMessage(err));
        inputRef.current?.focus();
      },
    });
    if (rec) {
      dictRef.current = rec;
      setDictating(true);
    } else {
      setError("Não consegui abrir o microfone.");
    }
  }

  // ---------- Modo mãos livres ----------

  function setHands(state: HandsState) {
    handsRef.current = state;
    setHandsState(state);
  }

  /** O usuário pode apertar "Parar" a qualquer momento: sempre conferir antes de seguir. */
  function isOff() {
    return handsRef.current === "off";
  }

  function stopHands() {
    handsRef.current = "off";
    setHandsState("off");
    clearTimeout(silenceRef.current);
    const rec = recRef.current;
    recRef.current = null;
    rec?.abort();
    stopSpeaking();
    setHeard("");
  }

  function startHands() {
    dictRef.current?.abort();
    stopSpeaking();
    setError("");
    handsRef.current = "listening";
    listen();
  }

  /** Abre o microfone; envia sozinho depois de ~1,5 s de silêncio. */
  function listen() {
    if (isOff()) return;
    const Ctor = getRecognitionCtor();
    if (!Ctor) return;

    const rec = new Ctor();
    rec.lang = lang.locale;
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    let finalText = "";
    let latest = "";
    let done = false;

    const submit = () => {
      if (done) return;
      done = true;
      clearTimeout(silenceRef.current);
      if (recRef.current === rec) recRef.current = null;
      rec.abort(); // microfone fechado enquanto o robô pensa e fala
      void respond(latest);
    };

    rec.onresult = (e) => {
      if (done) return;
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) finalText += r[0].transcript + " ";
        else interim += r[0].transcript;
      }
      latest = (finalText + interim).replace(/\s+/g, " ").trim();
      setHeard(latest);
      clearTimeout(silenceRef.current);
      if (latest) silenceRef.current = setTimeout(submit, SILENCE_MS);
    };

    rec.onerror = (e) => {
      if (done || !FATAL_MIC_ERRORS.includes(e.error)) return;
      done = true;
      stopHands();
      setError(recognitionErrorMessage(e.error));
    };

    rec.onend = () => {
      if (recRef.current === rec) recRef.current = null;
      if (done || handsRef.current !== "listening") return;
      // O navegador encerrou sozinho: envia o que ouviu ou volta a escutar.
      if (latest) submit();
      else setTimeout(listen, 200);
    };

    recRef.current = rec;
    setHeard("");
    setHands("listening");
    try {
      rec.start();
    } catch {
      recRef.current = null;
      setTimeout(listen, 400);
    }
  }

  async function respond(text: string) {
    if (isOff()) return;
    setHeard("");
    setHands("thinking");
    const bot = await send(text);
    if (isOff()) return;
    if (!bot) {
      stopHands();
      return;
    }
    setHands("speaking");
    await speak(speakableText(bot.content, hasTranslit), lang.locale, 1);
    if (isOff()) return;
    await waitUntilSilent(); // não escuta enquanto o robô fala
    if (isOff()) return;
    listen();
  }

  // ---------- Outras ações ----------

  function newConversation() {
    if (messages.length && !window.confirm("Apagar esta conversa e começar outra?")) return;
    stopHands();
    dictRef.current?.abort();
    stopSpeaking();
    messagesRef.current = [];
    setMessages([]);
    setError("");
    setInput("");
    setEvaluation(null);
    scenarioRef.current = "";
    setScenarioId("");
  }

  // ---------- Situações da vida real ----------

  function startScenario(id: string) {
    if (messages.length && !window.confirm("Começar uma situação nova? A conversa atual será apagada.")) return;
    stopHands();
    dictRef.current?.abort();
    stopSpeaking();
    messagesRef.current = [];
    setMessages([]);
    setError("");
    setEvaluation(null);
    scenarioRef.current = id;
    setScenarioId(id);
    void send(START_SCENE, { hidden: true });
  }

  const userLines = messages.filter((m) => m.role === "user" && !m.hidden).map((m) => m.content);

  async function evaluate() {
    if (!scenario || evaluating) return;
    stopHands();
    setEvaluating(true);
    setError("");
    try {
      setEvaluation(await evaluateScene(propsRef.current, scenario.id, userLines.slice(-12)));
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) propsRef.current.onUnauthorized();
      else setError(errorMessage(err));
    } finally {
      setEvaluating(false);
    }
  }

  function practice() {
    if (!practiceWords.length) return;
    void send(
      `Quero praticar estas palavras que estou aprendendo: ${practiceWords.join(", ")}. Use-as na conversa comigo, uma de cada vez.`,
    );
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void send(input);
    }
  }

  const handsOn = hands !== "off";

  return (
    <div className={styles.wrap}>
      <div className={styles.toolbar}>
        <div className={styles.persona}>
          <span className={styles.avatar} aria-hidden="true">
            {scenario ? scenario.emoji : lang.persona[0]}
          </span>
          <div className={styles.personaText}>
            <strong>{scenario ? scenario.label : lang.persona}</strong>
            <span>
              {scenario ? "situação real" : "nativa"} · {lang.name.toLowerCase()}
              {lang.translit ? ` com ${lang.translit}` : ""}
            </span>
          </div>
        </div>
        <div className={styles.toolbarActions}>
          {scenario && (
            <button
              className={styles.ghostAccent}
              onClick={evaluate}
              disabled={evaluating || loading || userLines.length < 2}
              title="Receba uma nota e dicas sobre como você se saiu"
            >
              {evaluating ? "Avaliando…" : "🏁 Terminar e avaliar"}
            </button>
          )}
          {practiceWords.length > 0 && messages.length > 0 && (
            <button
              className={styles.ghost}
              onClick={practice}
              disabled={loading || handsOn}
              title="O robô puxa conversa com as palavras do seu vocabulário que você ainda não domina"
            >
              📒 Usar minhas palavras
            </button>
          )}
          <button className={styles.ghost} onClick={newConversation} disabled={!messages.length && !error}>
            ＋ Nova conversa
          </button>
        </div>
      </div>

      {!canListen && (
        <div className={styles.notice}>🎤 Use o Chrome para conversar por voz. Por aqui, o chat por texto funciona normalmente.</div>
      )}
      {noVoice && (
        <div className={styles.notice}>
          🔈 Este aparelho não tem uma voz em {lang.name.toLowerCase()} instalada, então o áudio pode sair com outro sotaque.
        </div>
      )}

      <div className={styles.messages} aria-live="polite">
        {messages.length === 0 && !loading && (
          <div className={styles.empty}>
            <div className={styles.emptyAvatar} aria-hidden="true">
              {lang.persona[0]}
            </div>
            <h2>Converse com {lang.persona}</h2>
            <p>
              Uma pessoa nativa e simpática que fala {lang.name.toLowerCase()}, adapta as frases ao seu nível e corrige seus
              erros com explicação em português.
            </p>
            <div className={styles.chips}>
              <button className={styles.chip} onClick={() => send(lang.starter)} lang={lang.locale}>
                {lang.starter}
              </button>
              <button className={styles.chip} onClick={() => send("Oi! Quero praticar com você. Pode começar?")}>
                Oi! Quero praticar com você.
              </button>
              {practiceWords.length > 0 && (
                <button className={styles.chip} onClick={practice}>
                  📒 Conversar usando minhas palavras ({practiceWords.length})
                </button>
              )}
            </div>
            {canListen && <p className={styles.tip}>Dica: toque em 🎧 Conversar para falar sem usar as mãos.</p>}

            <h3 className={styles.scenesTitle}>🎭 Ou pratique uma situação real</h3>
            <div className={styles.scenes}>
              {SCENARIOS.map((s) => (
                <button key={s.id} className={styles.scene} onClick={() => startScenario(s.id)}>
                  <span aria-hidden="true">{s.emoji}</span>
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m) =>
          m.hidden ? null : m.role === "user" ? (
            <div key={m.id} className={styles.userRow}>
              <div className={styles.userBubble} lang={lang.locale}>
                {m.content}
              </div>
            </div>
          ) : (
            <BotBubble key={m.id} message={m} {...props} />
          ),
        )}

        {loading && (
          <div className={styles.botRow}>
            <div className={styles.typing} aria-label="Pensando">
              <span />
              <span />
              <span />
            </div>
          </div>
        )}

        {error && <div className={styles.error}>{error}</div>}

        {evaluation && (
          <div className={styles.evaluation}>
            <div className={styles.evalHead}>
              <span className={styles.evalScore}>{evaluation.score}/10</span>
              <div>
                <strong>Como você se saiu{scenario ? `: ${scenario.label.toLowerCase()}` : ""}</strong>
                <span>{evaluation.score >= 8 ? "Excelente!" : evaluation.score >= 5 ? "Bom trabalho!" : "Continue praticando!"}</span>
              </div>
            </div>
            {evaluation.strengths.length > 0 && (
              <>
                <p className={styles.evalLabel}>👍 Pontos fortes</p>
                <ul>
                  {evaluation.strengths.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ul>
              </>
            )}
            {evaluation.improve.length > 0 && (
              <>
                <p className={styles.evalLabel}>🎯 Para melhorar</p>
                <ul>
                  {evaluation.improve.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ul>
              </>
            )}
            {evaluation.tip && <p className={styles.evalTip}>💡 {evaluation.tip}</p>}
            <div className={styles.evalActions}>
              {scenario && (
                <button className={styles.ghost} onClick={() => startScenario(scenario.id)}>
                  🔁 Repetir a situação
                </button>
              )}
              <button className={styles.ghost} onClick={newConversation}>
                Escolher outra
              </button>
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      <div className={styles.composer}>
        {handsOn && (
          <div className={styles.handsBar} data-state={hands}>
            <span className={styles.pulse} aria-hidden="true" />
            <div className={styles.handsText}>
              <strong>{HANDS_LABEL[hands]}…</strong>
              <span lang={lang.locale}>
                {hands === "listening" ? heard || "Pode falar" : hands === "thinking" ? `${lang.persona} está pensando` : `${lang.persona} está falando`}
              </span>
            </div>
            <button className={styles.stop} onClick={stopHands}>
              ■ Parar
            </button>
          </div>
        )}

        <div className={styles.inputRow}>
          {canListen && (
            <button
              className={styles.handsButton}
              onClick={startHands}
              disabled={handsOn || loading}
              title="Conversa por voz, sem usar as mãos"
            >
              🎧 <span className={styles.handsLabel}>Conversar</span>
            </button>
          )}
          <textarea
            ref={inputRef}
            className={styles.textarea}
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder={dictating ? "Ouvindo…" : `Escreva em ${lang.name.toLowerCase()}…`}
            disabled={handsOn}
            lang={lang.locale}
            maxLength={1000}
          />
          {canListen && (
            <button
              className={dictating ? styles.micActive : styles.iconButton}
              onClick={toggleDictation}
              disabled={handsOn}
              title={dictating ? "Parar de ouvir" : "Falar (o texto aparece na caixa)"}
              aria-label="Microfone"
            >
              🎤
            </button>
          )}
          <button
            className={styles.send}
            onClick={() => send(input)}
            disabled={!input.trim() || loading || handsOn}
            aria-label="Enviar"
          >
            ➤
          </button>
        </div>
      </div>
    </div>
  );
}

function BotBubble({ message, ...props }: Props & { message: ChatMessage }) {
  const { lang } = props;
  const parsed = parseBotMessage(message.content, !!lang.translit);
  return (
    <div className={styles.botRow}>
      <div className={styles.botBubble}>
        {parsed.blocks.map((b, i) =>
          b.kind === "translit" ? (
            <p key={i} className={styles.translit}>
              {b.text}
            </p>
          ) : (
            <p key={i} className={styles.line} lang={lang.locale}>
              {b.text}
            </p>
          ),
        )}
        {parsed.correction && (
          <div className={styles.correction}>
            <span className={styles.correctionLabel}>✏️ Correção</span>
            {parsed.correction}
          </div>
        )}
        <div className={styles.botFooter}>
          <div className={styles.footerButtons}>
            <AudioButtons text={speakableText(message.content, !!lang.translit)} locale={lang.locale} />
            <SaveWordButton
              lang={lang}
              studied={props.studied}
              password={props.password}
              onUnauthorized={props.onUnauthorized}
            />
          </div>
          {message.model && (
            <span className={styles.model} title="Modelo de IA que respondeu">
              {message.model}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
