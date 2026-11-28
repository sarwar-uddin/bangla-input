/**
 * Avro-style learning: when the writer picks a candidate other than the first for a romanized
 * word, that choice comes first the next time the same word is typed. The engine talks to a
 * small `LearnStore`; two implementations ship here: one backed by `localStorage` (most recent
 * last, capped, falling back to memory when storage is blocked or full) and a plain in-memory one.
 */

export interface LearnStore {
  /** The word last chosen for this romanized spelling, if any. */
  get(latin: string): string | null;
  /** Remembers `word` as the choice for `latin`. */
  set(latin: string, word: string): void;
  /** Called after every change; returns an unsubscribe function. */
  subscribe(listener: () => void): () => void;
}

/** The subset of the Web Storage API the localStorage store needs. */
export type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

export type LocalLearnStoreOptions = {
  /** Key prefix; the choices are stored under `${prefix}.learned`. Default `bangla-input`. */
  prefix?: string;
  /** Storage to use. Default `window.localStorage` when available; `null` keeps memory only. */
  storage?: StorageLike | null;
  /** Most entries kept (oldest dropped first). Default 2000. */
  maxEntries?: number;
};

const MAX_LENGTH = 64;
const DEFAULT_MAX_ENTRIES = 2000;

function defaultStorage(): StorageLike | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

function valid(latin: string, word: string): boolean {
  return !!latin && !!word && latin.length <= MAX_LENGTH && word.length <= MAX_LENGTH;
}

function createStore(
  maxEntries: number,
  load: () => Map<string, string>,
  save: (map: Map<string, string>) => void,
): LearnStore {
  let map: Map<string, string> | null = null;
  const listeners = new Set<() => void>();
  const current = () => (map ??= load());
  return {
    get: (latin) => current().get(latin) ?? null,
    set(latin, word) {
      if (!valid(latin, word)) return;
      const m = current();
      if (m.get(latin) === word) return;
      m.delete(latin);
      m.set(latin, word);
      while (m.size > maxEntries) m.delete(m.keys().next().value!);
      save(m);
      for (const l of listeners) l();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/** A learn store kept in memory only (tests, private contexts, server-side use). */
export function createMemoryLearnStore(maxEntries = DEFAULT_MAX_ENTRIES): LearnStore {
  return createStore(
    maxEntries,
    () => new Map(),
    () => {},
  );
}

/**
 * A learn store persisted in localStorage as one JSON object. Read lazily on first use, so it is
 * safe to create during server rendering.
 */
export function createLocalLearnStore(options: LocalLearnStoreOptions = {}): LearnStore {
  const key = `${options.prefix ?? 'bangla-input'}.learned`;
  const storage = () => (options.storage === undefined ? defaultStorage() : options.storage);
  return createStore(
    options.maxEntries ?? DEFAULT_MAX_ENTRIES,
    () => {
      const map = new Map<string, string>();
      try {
        const raw = storage()?.getItem(key);
        const parsed: unknown = raw ? JSON.parse(raw) : null;
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed))
          for (const [k, v] of Object.entries(parsed))
            if (typeof v === 'string' && valid(k, v)) map.set(k, v);
      } catch {
        // Corrupt or unreadable: start fresh.
      }
      return map;
    },
    (map) => {
      try {
        storage()?.setItem(key, JSON.stringify(Object.fromEntries(map)));
      } catch {
        // Quota or private mode: keep the in-memory copy for this page.
      }
    },
  );
}
