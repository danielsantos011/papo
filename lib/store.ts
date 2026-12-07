// Pequeno "banco de dados" no navegador: uma lista guardada no localStorage
// que atualiza todas as telas que a usam (inclusive em outras abas).

import { useSyncExternalStore } from "react";

export interface ListStore<T extends { id: string }> {
  read(): T[];
  write(next: T[]): void;
  use(): T[];
  add(item: T): void;
  /** Junta itens de um backup, ignorando os que já existem (mesmo id). */
  merge(items: unknown[]): number;
  update(id: string, patch: Partial<T>): void;
  remove(id: string): void;
}

export function createListStore<T extends { id: string }>(
  key: string,
  sanitize: (x: unknown) => T | null,
  /** Campos que não devem ser salvos (estado temporário). */
  serialize: (item: T) => unknown = (x) => x,
): ListStore<T> {
  const EMPTY: T[] = [];
  let cache: T[] | null = null;
  const listeners = new Set<() => void>();
  let storageListening = false;

  function read(): T[] {
    if (cache) return cache;
    if (typeof window === "undefined") return EMPTY;
    try {
      const raw = JSON.parse(localStorage.getItem(key) || "[]");
      cache = Array.isArray(raw) ? raw.map(sanitize).filter((e): e is T => e !== null) : [];
    } catch {
      cache = [];
    }
    return cache;
  }

  function write(next: T[]) {
    cache = next;
    try {
      localStorage.setItem(key, JSON.stringify(next.map(serialize)));
    } catch {
      /* armazenamento cheio: continua funcionando nesta visita */
    }
    listeners.forEach((l) => l());
  }

  function subscribe(listener: () => void) {
    listeners.add(listener);
    if (!storageListening && typeof window !== "undefined") {
      storageListening = true;
      window.addEventListener("storage", (e) => {
        if (e.key === key) {
          cache = null;
          listeners.forEach((l) => l());
        }
      });
    }
    return () => {
      listeners.delete(listener);
    };
  }

  return {
    read,
    write,
    use: () => useSyncExternalStore(subscribe, read, () => EMPTY),
    add: (item) => write([item, ...read()]),
    merge(items) {
      const current = read();
      const ids = new Set(current.map((e) => e.id));
      const fresh = items.map(sanitize).filter((e): e is T => e !== null && !ids.has(e.id));
      if (fresh.length) write([...fresh, ...current]);
      return fresh.length;
    },
    update: (id, patch) => write(read().map((e) => (e.id === id ? { ...e, ...patch } : e))),
    remove: (id) => write(read().filter((e) => e.id !== id)),
  };
}

// ---------- Datas (sempre no fuso do aparelho) ----------

const pad = (n: number) => String(n).padStart(2, "0");

export function dateKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function today(): string {
  return dateKey(new Date());
}

export function addDays(key: string, days: number): string {
  const [y, m, d] = key.split("-").map(Number);
  return dateKey(new Date(y, m - 1, d + days));
}

export function formatDate(key: string): string {
  const [y, m, d] = key.split("-");
  return d && m && y ? `${d}/${m}/${y}` : key;
}

/** Dias seguidos (terminando hoje ou ontem) que aparecem no conjunto. */
export function streak(days: Set<string>): number {
  let cursor = today();
  if (!days.has(cursor)) cursor = addDays(cursor, -1);
  let count = 0;
  while (days.has(cursor)) {
    count++;
    cursor = addDays(cursor, -1);
  }
  return count;
}

/** "1 erro", "3 erros" */
export function plural(n: number, singular: string, pluralForm: string): string {
  return `${n} ${n === 1 ? singular : pluralForm}`;
}

export function shuffle<T>(list: T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
