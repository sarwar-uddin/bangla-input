import { createMemoryLearnStore, type LearnStore } from './learn';
import { buildDictionary, rankCandidates, type PhoneticDictionary } from './suggest';

/**
 * The phonetic engine a host creates once per page (or per audience): the active dictionary,
 * the learn store and the memoised candidate source the composers call on every keystroke.
 *
 * The dictionary is built lazily the first time it is needed, from the built-in word list (a
 * dynamic import, so it is its own chunk and never in a bundle until phonetic typing is used)
 * plus any extra sources the host passes in, such as word frequencies from its own content.
 * Until it arrives, candidates fall back to learned / autocorrect / strict conversion, so typing
 * never waits.
 */

/** Word / weight pairs. Weights of repeated words add up. */
export type WordEntries = Iterable<readonly [word: string, weight: number]>;

/**
 * An extra word source: a loader, optionally with a multiplier applied to every weight it
 * returns. A source that rejects is treated as empty.
 */
export type DictionarySource =
  (() => Promise<WordEntries>) | { load: () => Promise<WordEntries>; weight?: number };

export type DictionaryConfig = {
  /**
   * The built-in curated word list (weights 120–2000 by frequency tier): `true` (default) loads
   * it lazily; `false` leaves it out; a function replaces it with your own loader.
   */
  builtin?: boolean | (() => Promise<WordEntries>);
  /** Extra sources, merged with the built-in list. */
  sources?: DictionarySource[];
};

export type EngineConfig = {
  dictionary?: DictionaryConfig;
  /** Where learned choices live. Default: memory only. */
  learn?: LearnStore;
  /** Candidate lists kept in the memo. Default 500. */
  memoSize?: number;
};

export type PhoneticEngine = {
  /** Popup candidates for a romanized word (memoised; refreshed on learning or a new dictionary). */
  candidates(latin: string): string[];
  /** Records the writer's choice (the composers call this). */
  learn(latin: string, word: string): void;
  /** The learned choice for a romanized word. */
  learned(latin: string): string | null;
  /** Loads the dictionary once; later calls return the same promise. A failure allows a retry. */
  loadDictionary(): Promise<PhoneticDictionary>;
  /** Starts loading in the background (idempotent; failures just leave the fallback). */
  ensureDictionary(): void;
  /** The dictionary in use, or null before it has loaded. */
  getDictionary(): PhoneticDictionary | null;
  /** Replaces the dictionary (tests, or a reload with new sources). */
  setDictionary(dict: PhoneticDictionary | null): void;
};

/** Loads the built-in word list (its own chunk). */
export async function loadBuiltinWords(): Promise<[string, number][]> {
  const { curatedWords } = await import('./words');
  return curatedWords();
}

async function fromSource(source: DictionarySource): Promise<[string, number][]> {
  const { load, weight = 1 } = typeof source === 'function' ? { load: source } : source;
  try {
    const out: [string, number][] = [];
    for (const [word, w] of await load()) out.push([word, w * weight]);
    return out;
  } catch {
    return [];
  }
}

export function createPhoneticEngine(config: EngineConfig = {}): PhoneticEngine {
  const store = config.learn ?? createMemoryLearnStore();
  const memoMax = config.memoSize ?? 500;
  const builtin = config.dictionary?.builtin ?? true;
  const sources = config.dictionary?.sources ?? [];
  let active: PhoneticDictionary | null = null;
  let loading: Promise<PhoneticDictionary> | null = null;
  const memo = new Map<string, string[]>();

  store.subscribe(() => memo.clear());

  const setDictionary = (dict: PhoneticDictionary | null) => {
    active = dict;
    memo.clear();
  };

  const loadDictionary = () => {
    if (!loading) {
      loading = (async () => {
        const base: Promise<WordEntries> =
          builtin === false
            ? Promise.resolve([])
            : builtin === true
              ? loadBuiltinWords()
              : builtin();
        const [words, ...extra] = await Promise.all([base, ...sources.map(fromSource)]);
        const dict = buildDictionary([...words, ...extra.flat()]);
        setDictionary(dict);
        return dict;
      })().catch((error: unknown) => {
        loading = null; // allow a retry on the next keystroke
        throw error;
      });
    }
    return loading;
  };

  return {
    candidates(latin) {
      const hit = memo.get(latin);
      if (hit) return hit;
      const list = rankCandidates(latin, { dict: active, learned: store.get(latin) });
      if (memo.size >= memoMax) memo.delete(memo.keys().next().value!);
      memo.set(latin, list);
      return list;
    },
    learn: (latin, word) => store.set(latin, word),
    learned: (latin) => store.get(latin),
    loadDictionary,
    ensureDictionary() {
      if (!active) loadDictionary().catch(() => {});
    },
    getDictionary: () => active,
    setDictionary,
  };
}
