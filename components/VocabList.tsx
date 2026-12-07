"use client";

import { useMemo, useRef, useState } from "react";
import { errorMessage } from "@/lib/api";
import { STATUSES, WORD_CLASSES, bridgeLanguages, getLanguage, type VocabStatus } from "@/lib/languages";
import { speak, stopSpeaking } from "@/lib/speech";
import {
  downloadFile,
  fillWithAI,
  formatDate,
  isUnauthorized,
  missingTranslations,
  parseBackup,
  parseCSV,
  rowsToEntries,
  toCSV,
  today,
  useVocab,
  vocab,
  type VocabEntry,
} from "@/lib/vocab";
import { diary, mistakes } from "@/lib/notebook";
import type { VocabProps } from "./VocabMode";
import styles from "./Vocab.module.css";

type Filter = "todas" | "pendentes" | VocabStatus;

export default function VocabList({ lang, studied, password, onUnauthorized }: VocabProps) {
  const all = useVocab();
  const entries = useMemo(() => all.filter((e) => e.lang === lang.id), [all, lang.id]);
  const bridges = bridgeLanguages(lang.id, studied).map((id) => getLanguage(id)!);

  const [word, setWord] = useState("");
  const [wordClass, setWordClass] = useState("");
  const [sentence, setSentence] = useState("");
  const [filter, setFilter] = useState<Filter>("todas");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [bulk, setBulk] = useState<{ done: number; total: number } | null>(null);
  const csvInput = useRef<HTMLInputElement>(null);
  const backupInput = useRef<HTMLInputElement>(null);
  const wordInput = useRef<HTMLInputElement>(null);

  const todayCount = entries.filter((e) => e.createdAt === today()).length;
  const pendingAI = entries.filter((e) => missingTranslations(e, studied) && e.ai !== "loading");

  const visible = entries.filter((e) => {
    if (filter === "pendentes" && e.status === "dominado") return false;
    if (filter !== "todas" && filter !== "pendentes" && e.status !== filter) return false;
    if (!query.trim()) return true;
    const q = query.trim().toLocaleLowerCase();
    return [e.word, e.notes, e.sentence, ...Object.values(e.translations)].some((v) =>
      v?.toLocaleLowerCase().includes(q),
    );
  });

  async function runFill(id: string): Promise<boolean> {
    try {
      await fillWithAI(id, password, studied);
      return true;
    } catch (err) {
      if (isUnauthorized(err)) onUnauthorized();
      else setMessage({ kind: "error", text: errorMessage(err) });
      return false;
    }
  }

  function add(e: React.FormEvent) {
    e.preventDefault();
    const w = word.trim();
    if (!w) return;
    if (vocab.find(lang.id, w)) {
      setMessage({ kind: "error", text: `“${w}” já está no seu vocabulário.` });
      return;
    }
    const entry = vocab.add({ lang: lang.id, word: w, wordClass, sentence });
    setWord("");
    setWordClass("");
    setSentence("");
    setMessage(null);
    wordInput.current?.focus();
    void runFill(entry.id);
  }

  /** Preenche as traduções que faltam, uma por vez (respeitando o limite gratuito). */
  async function fillPending() {
    const ids = pendingAI.map((e) => e.id);
    setBulk({ done: 0, total: ids.length });
    for (let i = 0; i < ids.length; i++) {
      const ok = await runFill(ids[i]);
      if (!ok) break;
      setBulk({ done: i + 1, total: ids.length });
      if (i < ids.length - 1) await new Promise((r) => setTimeout(r, 2200));
    }
    setBulk(null);
  }

  async function importCSV(file: File) {
    try {
      const rows = parseCSV(await file.text());
      const found = rowsToEntries(rows, lang.id, studied);
      const added = vocab.merge(found);
      const skipped = found.length - added;
      setMessage({
        kind: added ? "ok" : "error",
        text: added
          ? `${added} palavra${added > 1 ? "s" : ""} importada${added > 1 ? "s" : ""} para ${lang.name}.${skipped ? ` ${skipped} repetida${skipped > 1 ? "s" : ""} ignorada${skipped > 1 ? "s" : ""}.` : ""}`
          : "Nenhuma palavra nova encontrada nesse arquivo.",
      });
    } catch {
      setMessage({ kind: "error", text: "Não consegui ler esse arquivo. Use um CSV exportado da planilha." });
    }
  }

  async function restoreBackup(file: File) {
    try {
      const text = await file.text();
      const added = vocab.merge(parseBackup(text));
      const data = JSON.parse(text);
      const m = Array.isArray(data?.erros) ? mistakes.merge(data.erros) : 0;
      const d = Array.isArray(data?.diario) ? diary.merge(data.diario) : 0;
      setMessage({
        kind: "ok",
        text: `Backup restaurado: ${added} palavra(s), ${m} erro(s) e ${d} texto(s) do diário adicionados.`,
      });
    } catch {
      setMessage({ kind: "error", text: "Esse arquivo não é um backup válido do Papo." });
    }
  }

  return (
    <div className={styles.listWrap}>
      <form className={styles.addCard} onSubmit={add}>
        <div className={styles.addHeader}>
          <h2>Nova palavra em {lang.name.toLowerCase()}</h2>
          <span className={todayCount >= 5 ? styles.goalDone : styles.goal}>
            Hoje: {todayCount} {todayCount === 1 ? "palavra" : "palavras"} · meta 5–10
          </span>
        </div>
        <div className={styles.addRow}>
          <input
            ref={wordInput}
            className={styles.inputWord}
            value={word}
            onChange={(e) => setWord(e.target.value)}
            placeholder={lang.id === "fr" ? "Ex.: la bibliothèque" : lang.id === "es" ? "Ex.: la ventana" : "Palavra ou expressão"}
            lang={lang.locale}
            maxLength={80}
            aria-label="Palavra ou expressão"
          />
          <select
            className={styles.select}
            value={wordClass}
            onChange={(e) => setWordClass(e.target.value)}
            aria-label="Classe da palavra"
          >
            <option value="">Classe (a IA sugere)</option>
            {WORD_CLASSES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        <div className={styles.addRow}>
          <input
            className={styles.input}
            value={sentence}
            onChange={(e) => setSentence(e.target.value)}
            placeholder="Frase curta com a palavra (opcional — a IA corrige ou cria uma)"
            lang={lang.locale}
            maxLength={200}
            aria-label="Frase de exemplo"
          />
          <button className={styles.primary} disabled={!word.trim()}>
            Adicionar
          </button>
        </div>
        <p className={styles.hint}>
          Substantivos com artigo. A IA traduz para {bridges.map((b) => b.name.toLowerCase()).join(" e ")}, sem passar pelo
          português, e escreve as anotações.
        </p>
      </form>

      {message && (
        <div className={message.kind === "ok" ? styles.ok : styles.error} role="status">
          {message.text}
          <button className={styles.close} onClick={() => setMessage(null)} aria-label="Fechar">
            ×
          </button>
        </div>
      )}

      <div className={styles.filters}>
        <div className={styles.chips} role="radiogroup" aria-label="Filtrar por status">
          {(
            [
              ["todas", `Todas (${entries.length})`],
              ["pendentes", "Não dominadas"],
              ...STATUSES.map((s) => [s.id, s.label]),
            ] as [Filter, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              role="radio"
              aria-checked={filter === id}
              className={filter === id ? styles.chipActive : styles.chip}
              onClick={() => setFilter(id)}
            >
              {label}
            </button>
          ))}
        </div>
        <input
          className={styles.search}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="🔍 Buscar"
          aria-label="Buscar palavra"
        />
      </div>

      <details className={styles.more}>
        <summary>Planilha, backup e mais opções</summary>
        <div className={styles.moreBody}>
          <button
            className={styles.ghost}
            onClick={() => downloadFile(`papo-vocabulario-${today()}.csv`, toCSV(all), "text/csv;charset=utf-8")}
            disabled={!all.length}
          >
            ⬇️ Exportar planilha (CSV)
          </button>
          <button className={styles.ghost} onClick={() => csvInput.current?.click()}>
            ⬆️ Importar planilha de {lang.name.toLowerCase()} (CSV)
          </button>
          <button
            className={styles.ghost}
            onClick={() =>
              downloadFile(
                `papo-backup-${today()}.json`,
                JSON.stringify({ vocabulario: all, erros: mistakes.all(), diario: diary.all() }, null, 1),
                "application/json",
              )
            }
            disabled={!all.length}
          >
            💾 Baixar backup (palavras, erros e diário)
          </button>
          <button className={styles.ghost} onClick={() => backupInput.current?.click()}>
            ♻️ Restaurar backup
          </button>
          {pendingAI.length > 0 && (
            <button className={styles.ghost} onClick={fillPending} disabled={!!bulk}>
              {bulk ? `✨ Traduzindo ${bulk.done}/${bulk.total}…` : `✨ Traduzir pendentes (${pendingAI.length})`}
            </button>
          )}
          <p className={styles.hint}>
            Para trazer sua planilha do Google: abra a aba do idioma, vá em <b>Arquivo → Fazer download → CSV</b> e
            importe aqui com o mesmo idioma selecionado no topo. As palavras ficam salvas neste navegador; baixe um backup
            de vez em quando.
          </p>
          <input
            ref={csvInput}
            type="file"
            accept=".csv,.tsv,.txt,text/csv"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void importCSV(f);
              e.target.value = "";
            }}
          />
          <input
            ref={backupInput}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void restoreBackup(f);
              e.target.value = "";
            }}
          />
        </div>
      </details>

      {entries.length === 0 ? (
        <div className={styles.empty}>
          <p>📒 Seu caderno de {lang.name.toLowerCase()} está vazio.</p>
          <p className={styles.hint}>Adicione de 5 a 10 palavras por dia, ou importe sua planilha em “mais opções”.</p>
        </div>
      ) : visible.length === 0 ? (
        <div className={styles.empty}>
          <p>Nenhuma palavra com esse filtro.</p>
        </div>
      ) : (
        <ul className={styles.list}>
          {visible.map((e) =>
            editing === e.id ? (
              <EditCard key={e.id} entry={e} bridges={bridges.map((b) => b.id)} onDone={() => setEditing(null)} />
            ) : (
              <WordCard
                key={e.id}
                entry={e}
                locale={lang.locale}
                bridges={bridges}
                missing={missingTranslations(e, studied)}
                onEdit={() => setEditing(e.id)}
                onFill={() => void runFill(e.id)}
              />
            ),
          )}
        </ul>
      )}
    </div>
  );
}

function WordCard({
  entry: e,
  locale,
  bridges,
  missing,
  onEdit,
  onFill,
}: {
  entry: VocabEntry;
  locale: string;
  bridges: { id: VocabEntry["lang"]; name: string }[];
  missing: boolean;
  onEdit: () => void;
  onFill: () => void;
}) {
  return (
    <li className={styles.card} data-status={e.status}>
      <div className={styles.cardTop}>
        <div className={styles.wordLine}>
          <button
            className={styles.speak}
            onClick={() => {
              stopSpeaking();
              void speak(e.word, locale, 0.85);
            }}
            aria-label={`Ouvir ${e.word}`}
            title="Ouvir"
          >
            🔊
          </button>
          <strong className={styles.word} lang={locale}>
            {e.word}
          </strong>
          {e.wordClass && <span className={styles.badge}>{e.wordClass}</span>}
        </div>
        <select
          className={styles.statusSelect}
          data-status={e.status}
          value={e.status}
          onChange={(ev) => vocab.setStatus(e.id, ev.target.value as VocabStatus)}
          aria-label="Status"
        >
          {STATUSES.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
      </div>

      <div className={styles.translations}>
        {bridges.map((b) => (
          <div key={b.id} className={styles.tr}>
            <span className={styles.trLang}>{b.name}</span>
            <span lang={getLanguage(b.id)?.locale}>
              {e.translations[b.id] || (e.ai === "loading" ? "traduzindo…" : "—")}
            </span>
          </div>
        ))}
      </div>

      {e.sentence && (
        <div className={styles.sentence}>
          <p lang={locale}>
            <button
              className={styles.speakSmall}
              onClick={() => {
                stopSpeaking();
                void speak(e.sentence, locale, 0.85);
              }}
              aria-label="Ouvir frase"
            >
              🔊
            </button>
            {e.sentence}
          </p>
          {e.sentenceTranslation && <p className={styles.muted}>{e.sentenceTranslation}</p>}
          {e.sentenceFix && (
            <p className={styles.fix}>
              ✏️ Sugestão: <span lang={locale}>{e.sentenceFix}</span>{" "}
              <button
                className={styles.link}
                onClick={() => vocab.update(e.id, { sentence: e.sentenceFix!, sentenceFix: undefined })}
              >
                usar
              </button>
              <button className={styles.link} onClick={() => vocab.update(e.id, { sentenceFix: undefined })}>
                ignorar
              </button>
            </p>
          )}
        </div>
      )}

      {e.notes && <p className={styles.notes}>📝 {e.notes}</p>}

      <div className={styles.cardFooter}>
        <span className={styles.muted} title="Data em que a palavra entrou · próxima revisão">
          {formatDate(e.createdAt)} · revisar {e.due <= today() ? "hoje" : `em ${formatDate(e.due)}`}
        </span>
        <div className={styles.actions}>
          {e.ai === "loading" ? (
            <span className={styles.muted}>✨ IA preenchendo…</span>
          ) : (
            <button className={missing || e.ai === "error" ? styles.linkStrong : styles.link} onClick={onFill}>
              ✨ {missing ? "Traduzir" : "Atualizar com IA"}
            </button>
          )}
          <button className={styles.link} onClick={onEdit}>
            Editar
          </button>
          <button
            className={styles.linkDanger}
            onClick={() => window.confirm(`Excluir “${e.word}”?`) && vocab.remove(e.id)}
          >
            Excluir
          </button>
        </div>
      </div>
    </li>
  );
}

function EditCard({ entry, bridges, onDone }: { entry: VocabEntry; bridges: VocabEntry["lang"][]; onDone: () => void }) {
  const [draft, setDraft] = useState(entry);
  const set = (patch: Partial<VocabEntry>) => setDraft((d) => ({ ...d, ...patch }));
  const classes: string[] = [...WORD_CLASSES];
  if (draft.wordClass && !classes.includes(draft.wordClass)) classes.push(draft.wordClass);

  return (
    <li className={styles.card}>
      <form
        className={styles.editForm}
        onSubmit={(ev) => {
          ev.preventDefault();
          if (!draft.word.trim()) return;
          const { ai: _ai, ...rest } = draft;
          vocab.update(entry.id, { ...rest, word: draft.word.trim() });
          onDone();
        }}
      >
        <label>
          Palavra
          <input className={styles.input} value={draft.word} onChange={(e) => set({ word: e.target.value })} />
        </label>
        <label>
          Classe
          <select className={styles.select} value={draft.wordClass} onChange={(e) => set({ wordClass: e.target.value })}>
            <option value="">—</option>
            {classes.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
        {bridges.map((id) => (
          <label key={id}>
            {getLanguage(id)?.name}
            <input
              className={styles.input}
              value={draft.translations[id] || ""}
              onChange={(e) => set({ translations: { ...draft.translations, [id]: e.target.value } })}
            />
          </label>
        ))}
        <label className={styles.full}>
          Frase
          <input className={styles.input} value={draft.sentence} onChange={(e) => set({ sentence: e.target.value })} />
        </label>
        <label className={styles.full}>
          Tradução da frase
          <input
            className={styles.input}
            value={draft.sentenceTranslation}
            onChange={(e) => set({ sentenceTranslation: e.target.value })}
          />
        </label>
        <label className={styles.full}>
          Anotações (gênero, plural, conjugação)
          <textarea className={styles.input} rows={2} value={draft.notes} onChange={(e) => set({ notes: e.target.value })} />
        </label>
        <div className={styles.editActions}>
          <button type="button" className={styles.ghost} onClick={onDone}>
            Cancelar
          </button>
          <button className={styles.primary}>Salvar</button>
        </div>
      </form>
    </li>
  );
}
