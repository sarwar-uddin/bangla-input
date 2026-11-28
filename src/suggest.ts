import { transliterateWord } from './phonetic';
import { autocorrectFor } from './autocorrect';

/**
 * Candidate words for the phonetic popup, the way Avro's dictionary mode works: the romanized
 * word is read *loosely* (i may be ি or ী, s may be স, শ or ষ, a missing o may be an inherent
 * vowel or a conjunct, ...) and every reading that spells a known word is a candidate, ranked by
 * how common the word is and how far the reading strays from the strict one.
 *
 * The search is a beam search over the romanized string that walks a character trie of the
 * dictionary as it emits Bangla, so a reading is dropped as soon as it stops being the prefix of
 * a known word. That keeps it bounded (no combinatorial explosion) and fast: well under a
 * millisecond for ordinary words. A word may also be a dictionary word plus a common inflection
 * (সরকার + ের), which keeps the curated list small.
 */

const HASANTA = '্';
/** NFC spellings of the nukta letters (U+09DC/DD/DF decompose under NFC). */
const RRA = 'ড়';
const RHA = 'ঢ়';
const YYA = 'য়';

// ---------------------------------------------------------------------------
// Dictionary (character trie with a weight on each word end)
// ---------------------------------------------------------------------------

export type TrieNode = { next: Map<string, TrieNode>; weight: number };
export type PhoneticDictionary = { root: TrieNode; size: number };

const newNode = (): TrieNode => ({ next: new Map(), weight: 0 });

function walk(node: TrieNode | null, text: string): TrieNode | null {
  for (const ch of text) {
    if (!node) return null;
    node = node.next.get(ch) ?? null;
  }
  return node;
}

const BANGLA_WORD = /^[ঀ-৿‌‍]+$/;

/** Builds a dictionary from (word, weight) pairs. Weights of repeated words add up. */
export function buildDictionary(entries: Iterable<readonly [string, number]>): PhoneticDictionary {
  const root = newNode();
  let size = 0;
  for (const [raw, weight] of entries) {
    const word = raw.normalize('NFC').trim();
    if (!word || !BANGLA_WORD.test(word) || !(weight > 0)) continue;
    let node = root;
    for (const ch of word) {
      let next = node.next.get(ch);
      if (!next) {
        next = newNode();
        node.next.set(ch, next);
      }
      node = next;
    }
    if (node.weight === 0) size++;
    node.weight += weight;
  }
  return { root, size };
}

/** A word's weight in the dictionary (0 when unknown). */
export function wordWeight(dict: PhoneticDictionary, word: string): number {
  return walk(dict.root, word.normalize('NFC'))?.weight ?? 0;
}

/** Inflections accepted after a dictionary word (সরকার → সরকারের, ঢাকা → ঢাকায়). */
const SUFFIXES = [
  'ের',
  'এর',
  'র',
  'য়ের',
  'কে',
  'তে',
  'েতে',
  'য়',
  'ে',
  'এ',
  'রা',
  'েরা',
  'দের',
  'গুলো',
  'গুলোর',
  'গুলোতে',
  'গুলি',
  'টি',
  'টির',
  'টা',
  'টার',
  'টিকে',
  'ই',
  'ও',
  'েই',
  'েও',
  'তেই',
  'কেও',
  'য়ও',
  'দেরও',
  'রাও',
  'েরই',
  'েরও',
  'জন',
  'খানা',
];
const SUFFIX_ROOT = buildDictionary(SUFFIXES.map((s) => [s, 1] as const)).root;

// ---------------------------------------------------------------------------
// Loose reading rules
// ---------------------------------------------------------------------------

/** What the Bangla so far ends with: start of word, consonant (takes a kar or a hasanta), vowel, sign. */
type Last = 'S' | 'C' | 'V' | 'M';
/** An emitted piece: text, what it leaves us after, and its penalty (0 = the usual reading). */
type Out = readonly [text: string, last: Last, penalty: number];
type Rule = (last: Last) => readonly Out[];

const V = (t: string, p = 0): Out => [t, 'V', p];
const K = (t: string, p = 0): Out => [t, 'C', p];
const M = (t: string, p = 0): Out => [t, 'M', p];

/** A consonant: after another consonant it may join it (hasanta) or stand alone (inherent অ). */
function cons(...alts: (readonly [string, number])[]): Rule {
  const plain = alts.map(([t, p]) => K(t, p));
  const after = alts.flatMap(([t, p]) => [K(t, p), K(HASANTA + t, p)]);
  return (last) => (last === 'C' ? after : plain);
}

/** A vowel: its sign after a consonant, the independent letter elsewhere. */
function vowel(afterConsonant: Out[], atStart: Out[], afterVowel: Out[] = atStart): Rule {
  return (last) => (last === 'C' ? afterConsonant : last === 'S' ? atStart : afterVowel);
}

const LOOSE: Record<string, Rule> = {
  a: vowel([V('া')], [V('আ'), V('অ', 0.6)], [V('আ'), V(YYA + 'া', 0.3)]),
  i: vowel([V('ি'), V('ী', 0.3)], [V('ই'), V('ঈ', 0.3)]),
  ee: vowel([V('ী'), V('ি', 0.3)], [V('ঈ'), V('ই', 0.3)]),
  u: vowel([V('ু'), V('ূ', 0.3)], [V('উ'), V('ঊ', 0.3)]),
  oo: vowel([V('ু'), V('ূ', 0.3)], [V('উ'), V('ঊ', 0.3)]),
  e: vowel([V('ে')], [V('এ'), V('অ্যা', 0.6)], [V('এ'), V(YYA + 'ে', 0.3)]),
  // o: the inherent vowel (nothing written) or ো after a consonant; অ / ও elsewhere.
  o: vowel([V(''), V('ো', 0.3)], [V('অ'), V('ও', 0.3)], [V('ও'), V('অ', 0.5)]),
  oi: vowel([V('ৈ', 0.2)], [V('ঐ', 0.2)]),
  ou: vowel([V('ৌ', 0.2)], [V('ঔ', 0.2)]),
  rri: vowel([V('ৃ')], [V('ঋ')]),
  ri: vowel([V('ৃ', 0.5)], [V('ঋ', 0.5)], []),
  // y: ya-phala after a consonant, য় elsewhere. w: ba-phala after a consonant, ও elsewhere.
  y: vowel([K('্য'), K(YYA, 0.6)], [K(YYA)]),
  w: vowel([K('্ব'), V('ও', 0.6)], [V('ও')]),
  wa: () => [V('ওয়া'.normalize('NFC'), 0.1)],
  oa: vowel([V('ওয়া'.normalize('NFC'))], [V('ওয়া'.normalize('NFC'), 0.3)]),
  k: cons(['ক', 0]),
  kh: cons(['খ', 0], ['ক্ষ', 0.6]),
  kkh: cons(['ক্ষ', 0]),
  ksh: cons(['ক্ষ', 0]),
  g: cons(['গ', 0]),
  gh: cons(['ঘ', 0]),
  gg: cons(['জ্ঞ', 0]),
  gy: cons(['জ্ঞ', 0.5]),
  ng: () => [M('ং'), K('ঙ', 0.3), K('ঞ', 0.8)],
  c: cons(['চ', 0], ['ছ', 0.4]),
  ch: cons(['ছ', 0], ['চ', 0.2]),
  chh: cons(['ছ', 0]),
  j: cons(['জ', 0], ['য', 0.4]),
  jh: cons(['ঝ', 0]),
  z: cons(['য', 0], ['জ', 0.4]),
  t: cons(['ত', 0], ['ট', 0.4], ['ৎ', 0.4]),
  th: cons(['থ', 0], ['ঠ', 0.4]),
  d: cons(['দ', 0], ['ড', 0.4]),
  dh: cons(['ধ', 0], ['ঢ', 0.4]),
  n: cons(['ন', 0], ['ণ', 0.4]),
  p: cons(['প', 0]),
  ph: cons(['ফ', 0]),
  f: cons(['ফ', 0]),
  b: cons(['ব', 0]),
  bh: cons(['ভ', 0]),
  v: cons(['ভ', 0]),
  m: cons(['ম', 0]),
  r: cons(['র', 0], [RRA, 0.4]),
  rh: cons([RHA, 0], [RRA, 0.3]),
  l: cons(['ল', 0]),
  s: cons(['স', 0], ['শ', 0.3], ['ষ', 0.4]),
  sh: cons(['শ', 0], ['ষ', 0.3], ['স', 0.4]),
  h: cons(['হ', 0]),
  q: cons(['ক', 0]),
  x: cons(['ক্স', 0]),
  '^': () => [M('ঁ')],
  ':': () => [M('ঃ')],
  '`': () => [M('')],
};
for (const [d, b] of Object.entries(['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯']))
  LOOSE[d] = () => [M(b)];

const MAX_KEY = Math.max(...Object.keys(LOOSE).map((k) => k.length));
const LOOSE_WORD = /^[a-z0-9`^:]+$/;

// ---------------------------------------------------------------------------
// Search and ranking
// ---------------------------------------------------------------------------

/** Readings kept per input position. */
const BEAM = 48;
const MAX_INPUT = 32;
/** How much a unit of reading penalty costs against log-frequency. */
const PENALTY_WEIGHT = 1.2;
/** Stem + inflection: the stem's weight is scaled down and a fixed cost applies. */
const SUFFIX_FACTOR = 0.3;
const SUFFIX_COST = 0.4;
/** The strict conversion, when it is itself a word, is preferred over looser readings. */
const STRICT_BONUS = 1.5;

export type Variant = { word: string; score: number };

type State = {
  out: string;
  last: Last;
  node: TrieNode;
  /** Length of the stem when the reading has moved on to an inflection, else -1. */
  stemLen: number;
  stemWeight: number;
  penalty: number;
};

/**
 * Dictionary words that the romanized word can be read as, best first. Bounded by the beam and
 * by the trie: only readings that are prefixes of known words survive each step.
 */
export function dictionaryVariants(latin: string, dict: PhoneticDictionary, limit = 12): Variant[] {
  const s = latin.toLowerCase();
  if (!s || s.length > MAX_INPUT || !LOOSE_WORD.test(s)) return [];

  const layers: Map<string, State>[] = Array.from({ length: s.length + 1 }, () => new Map());
  const add = (at: number, st: State) => {
    const key = `${st.stemLen}|${st.last}|${st.out}`;
    const cur = layers[at]!.get(key);
    if (!cur || cur.penalty > st.penalty) layers[at]!.set(key, st);
  };
  add(0, { out: '', last: 'S', node: dict.root, stemLen: -1, stemWeight: 0, penalty: 0 });

  for (let i = 0; i < s.length; i++) {
    let states = [...layers[i]!.values()];
    if (states.length === 0) continue;
    if (states.length > BEAM) states = states.sort((a, b) => a.penalty - b.penalty).slice(0, BEAM);
    for (const st of states) {
      for (let len = 1; len <= MAX_KEY && i + len <= s.length; len++) {
        const rule = LOOSE[s.slice(i, i + len)];
        if (!rule) continue;
        for (const [text, last, penalty] of rule(st.last)) {
          const node = walk(st.node, text);
          if (!node) continue;
          const next: State = {
            ...st,
            out: st.out + text,
            last,
            node,
            penalty: st.penalty + penalty,
          };
          add(i + len, next);
          // A complete word with input left over may continue as an inflection.
          if (st.stemLen < 0 && node.weight > 0 && i + len < s.length && next.out.length >= 2)
            add(i + len, {
              ...next,
              node: SUFFIX_ROOT,
              stemLen: next.out.length,
              stemWeight: node.weight,
            });
        }
      }
    }
  }

  const best = new Map<string, number>();
  for (const st of layers[s.length]!.values()) {
    if (st.node.weight <= 0) continue;
    const inflected = st.stemLen >= 0;
    const weight = inflected ? st.stemWeight * SUFFIX_FACTOR : st.node.weight;
    const score = Math.log1p(weight) - PENALTY_WEIGHT * st.penalty - (inflected ? SUFFIX_COST : 0);
    if ((best.get(st.out) ?? -Infinity) < score) best.set(st.out, score);
  }
  return [...best]
    .map(([word, score]) => ({ word, score }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

export const MAX_CANDIDATES = 8;

/**
 * The popup's list for a romanized word: the user's learned choice, the autocorrect spelling,
 * dictionary readings by score, and the strict conversion (always present, last unless it is a
 * dictionary word itself). Without a dictionary it degrades to learned / autocorrect / strict.
 */
export function rankCandidates(
  latin: string,
  opts: { dict?: PhoneticDictionary | null; learned?: string | null; max?: number } = {},
): string[] {
  const max = opts.max ?? MAX_CANDIDATES;
  const strict = transliterateWord(latin).normalize('NFC');
  const list: string[] = [];
  const push = (w: string | null | undefined) => {
    if (w && !list.includes(w)) list.push(w);
  };
  push(opts.learned);
  push(autocorrectFor(latin));

  if (opts.dict) {
    const variants = dictionaryVariants(latin, opts.dict);
    const strictWeight = wordWeight(opts.dict, strict);
    if (strictWeight > 0) {
      const found = variants.find((v) => v.word === strict);
      if (found) found.score += STRICT_BONUS;
      else variants.push({ word: strict, score: Math.log1p(strictWeight) + STRICT_BONUS });
      variants.sort((a, b) => b.score - a.score);
    }
    for (const v of variants) push(v.word);
  }

  push(strict);
  if (list.length > max) {
    const top = list.slice(0, max);
    // Keep the raw conversion reachable (it is what Esc commits).
    if (!top.includes(strict)) top[max - 1] = strict;
    return top;
  }
  return list;
}
