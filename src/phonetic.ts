/**
 * Avro-style phonetic Bangla: romanized input → Unicode Bangla ("ami banglay gan gai" → "আমি
 * বাংলায় গান গাই"). It follows the Avro Phonetic conventions people already know (capitals for
 * alternative letters, automatic conjuncts, a backtick to break them) with our own rule table and
 * engine. Pure and dependency-free; the editor wires it to keystrokes (see `phoneticKey`).
 */

type Vowel = { kind: 'vowel'; indep: string; kar: string };
type Consonant = { kind: 'consonant'; text: string; last: string };
type Phala = { kind: 'phala'; sign: string; alone: string };
type Mark = { kind: 'mark'; text: string };
type Token = Vowel | Consonant | Phala | Mark | { kind: 'break' } | { kind: 'raw'; text: string };

const HASANTA = '্';
const ZWJ = '‍';

const v = (indep: string, kar: string): Vowel => ({ kind: 'vowel', indep, kar });
const c = (text: string): Consonant => ({ kind: 'consonant', text, last: text.slice(-1) });

/** Romanized sequence → token. Matched longest first, case-sensitive. */
const TABLE: Record<string, Token> = {
  // Vowels: independent form at the start of a word or after a vowel, vowel sign after a consonant.
  o: v('অ', ''),
  a: v('আ', 'া'),
  i: v('ই', 'ি'),
  I: v('ঈ', 'ী'),
  ee: v('ঈ', 'ী'),
  u: v('উ', 'ু'),
  oo: v('উ', 'ু'),
  U: v('ঊ', 'ূ'),
  e: v('এ', 'ে'),
  OI: v('ঐ', 'ৈ'),
  O: v('ও', 'ো'),
  OU: v('ঔ', 'ৌ'),
  rri: v('ঋ', 'ৃ'),
  // Consonants
  k: c('ক'),
  kh: c('খ'),
  kkh: c('ক্ষ'),
  kSh: c('ক্ষ'),
  g: c('গ'),
  gh: c('ঘ'),
  gg: c('জ্ঞ'),
  Ng: c('ঙ'),
  c: c('চ'),
  ch: c('ছ'),
  j: c('জ'),
  jh: c('ঝ'),
  NG: c('ঞ'),
  T: c('ট'),
  Th: c('ঠ'),
  D: c('ড'),
  Dh: c('ঢ'),
  N: c('ণ'),
  t: c('ত'),
  th: c('থ'),
  d: c('দ'),
  dh: c('ধ'),
  n: c('ন'),
  p: c('প'),
  ph: c('ফ'),
  f: c('ফ'),
  b: c('ব'),
  bh: c('ভ'),
  v: c('ভ'),
  m: c('ম'),
  z: c('য'),
  r: c('র'),
  l: c('ল'),
  sh: c('শ'),
  S: c('শ'),
  Sh: c('ষ'),
  s: c('স'),
  h: c('হ'),
  R: c('ড়'),
  Rh: c('ঢ়'),
  Y: c('য়'),
  q: c('ক'),
  x: c('ক্স'),
  // y / Z: ya-phala after a consonant, য় elsewhere. w: ba-phala after a consonant, ও elsewhere.
  y: { kind: 'phala', sign: '্য', alone: 'য়' },
  Z: { kind: 'phala', sign: '্য', alone: 'য' },
  w: { kind: 'phala', sign: '্ব', alone: 'ও' },
  // Signs
  rr: { kind: 'mark', text: 'র্' },
  ng: { kind: 'mark', text: 'ং' },
  't``': { kind: 'mark', text: 'ৎ' },
  '^': { kind: 'mark', text: 'ঁ' },
  ':': { kind: 'mark', text: 'ঃ' },
  $: { kind: 'raw', text: '৳' },
  '`': { kind: 'break' },
};
for (const [d, b] of Object.entries(['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯']))
  TABLE[d] = { kind: 'raw', text: b };

const MAX_KEY = Math.max(...Object.keys(TABLE).map((k) => k.length));

/** Capitals that mean a different letter; every other capital is read as its lowercase. */
const MEANINGFUL_CAPS = new Set('TDNSRYZOIU');

/**
 * Conjuncts formed automatically when two consonants are typed with no vowel between them
 * (first consonant → allowed second consonants). র + consonant is a reph, consonant + র a
 * ra-phala; both are handled separately. Anything else stays two letters, as in Avro; a
 * backtick between them forces that too ("k`T" → কট).
 */
const CONJUNCTS: Record<string, string> = {
  ক: 'কটতবমলষস',
  খ: '',
  গ: 'গধনবমল',
  ঘ: 'ন',
  ঙ: 'কখগঘ',
  চ: 'চছঞ',
  ছ: 'ব',
  জ: 'জঝঞব',
  ঞ: 'চছজঝ',
  ট: 'টবম',
  ড: 'ড',
  ণ: 'টঠডঢণবম',
  ত: 'তথনবম',
  থ: 'ব',
  দ: 'গঘদধবভম',
  ধ: 'নবম',
  ন: 'টঠডতথদধনবমস',
  প: 'টতনপলস',
  ফ: 'ল',
  ব: 'জদধবল',
  ভ: 'ল',
  ম: 'নপফবভমল',
  ল: 'কগটডপফবমল',
  শ: 'চছনবমল',
  ষ: 'কটঠণপফবম',
  স: 'কখটতথনপফবমল',
  হ: 'ণনবমল',
};

/** Letters a reph never sits on (typed r before them stays a full র). */
const NO_REPH_BEFORE = ['র', '\u09DC', '\u09DD', '\u09DF', 'ড\u09BC', 'ঢ\u09BC', 'য\u09BC', 'ৎ'];

function lowerUnmeaningfulCaps(input: string): string {
  let out = '';
  for (let i = 0; i < input.length; i++) {
    const ch = input[i]!;
    const keep = MEANINGFUL_CAPS.has(ch) || (ch === 'G' && input[i - 1] === 'N'); // NG → ঞ
    out += /[A-Z]/.test(ch) && !keep ? ch.toLowerCase() : ch;
  }
  return out;
}

function tokenize(input: string): Token[] {
  const s = lowerUnmeaningfulCaps(input);
  const tokens: Token[] = [];
  let i = 0;
  while (i < s.length) {
    let matched = false;
    for (let len = Math.min(MAX_KEY, s.length - i); len > 0; len--) {
      const key = s.slice(i, i + len);
      const token = TABLE[key];
      if (!token) continue;
      // "ng" before a vowel is the consonant ঙ (bangali → বাঙালি), otherwise anusvara ং.
      if (key === 'ng' && /^[aeiouAEIOU]/.test(s.slice(i + 2)) && !s.slice(i + 2).startsWith('o`'))
        tokens.push(c('ঙ'));
      else tokens.push(token);
      i += len;
      matched = true;
      break;
    }
    if (!matched) {
      tokens.push({ kind: 'raw', text: s[i]! });
      i++;
    }
  }
  return tokens;
}

/** Converts one romanized word (letters, digits and the signs above; no spaces) to Bangla. */
export function transliterateWord(word: string): string {
  const tokens = tokenize(word);
  let out = '';
  // What the previous token left us after: start of word, a vowel, a bare consonant (can join),
  // a consonant that already carries a phala (doesn't join further), or something else.
  let prev: 'start' | 'vowel' | 'consonant' | 'phala' | 'other' = 'start';
  let lastConsonant = '';
  let broken = false;

  for (let t = 0; t < tokens.length; t++) {
    const token = tokens[t]!;
    switch (token.kind) {
      case 'break':
        broken = true;
        continue;
      case 'vowel': {
        if (prev === 'consonant' || prev === 'phala') {
          out += token.kar;
        } else if (token.indep === 'অ' && prev === 'vowel') {
          out += 'ও'; // khao → খাও
        } else {
          out += token.indep;
        }
        prev = 'vowel';
        break;
      }
      case 'consonant': {
        const first = token.text[0]!;
        if (prev === 'consonant' && !broken) {
          if (first === 'র') {
            out += HASANTA + token.text; // ra-phala: pr → প্র
            prev = 'phala';
            lastConsonant = 'র';
            break;
          }
          if (lastConsonant === 'র' && !NO_REPH_BEFORE.includes(token.text) && out.endsWith('র')) {
            out += HASANTA + token.text; // reph: rm → র্ম
          } else if (CONJUNCTS[lastConsonant]?.includes(first)) {
            out += HASANTA + token.text;
          } else {
            out += token.text;
          }
        } else {
          out += token.text;
        }
        prev = 'consonant';
        lastConsonant = token.last;
        break;
      }
      case 'phala': {
        if ((prev === 'consonant' || prev === 'phala') && !broken) {
          // র + ya-phala keeps the full ra (র‍্য, as in র‍্যাব); elsewhere a plain phala.
          out +=
            lastConsonant === 'র' && token.sign === '্য' && out.endsWith('র')
              ? ZWJ + token.sign
              : token.sign;
          prev = 'phala';
        } else if (
          token.alone === 'ও' &&
          (prev === 'start' || prev === 'vowel' || prev === 'other')
        ) {
          out += 'ও';
          prev = 'vowel';
        } else {
          out += token.alone;
          prev = token.alone === 'য' ? 'consonant' : 'vowel';
          lastConsonant = token.alone;
        }
        break;
      }
      case 'mark':
        out += token.text;
        // Explicit reph (rr) joins the next consonant; other signs end the cluster.
        if (token.text === 'র্') {
          prev = 'start';
          // The next consonant is written directly after the hasanta.
          const next = tokens[t + 1];
          if (next?.kind === 'consonant') {
            out += next.text;
            prev = 'consonant';
            lastConsonant = next.last;
            t++;
          }
        } else {
          prev = 'other';
        }
        break;
      case 'raw':
        out += token.text;
        prev = 'other';
        break;
    }
    broken = false;
  }
  return out;
}

/** Characters that belong to a romanized word while typing. */
export const PHONETIC_WORD_CHAR = /^[A-Za-z0-9`^:$]$/;

/**
 * Converts a whole romanized text. Words are runs of phonetic characters; everything else
 * passes through, except '.' which becomes the dari '।' (a backtick right after it keeps a
 * full stop instead: "3.`5" → "৩.৫"). A ':' at the end of a word stays a colon.
 */
export function transliterate(text: string): string {
  return (
    text
      .replace(/\.`/g, '\u0000')
      .replace(/[A-Za-z0-9`^:$]+/g, (word) => {
        const colon = word.endsWith(':') ? ':' : '';
        return transliterateWord(colon ? word.slice(0, -1) : word) + colon;
      })
      .replace(/\./g, '।')
      // eslint-disable-next-line no-control-regex -- NUL is the placeholder set above
      .replace(/\u0000/g, '.')
  );
}

// ---------------------------------------------------------------------------
// Live typing
// ---------------------------------------------------------------------------

/** The word being typed: where it starts, the romanized keys so far, and what is shown. */
export type PhoneticBuffer = { start: number; latin: string; shown: string } | null;

export type PhoneticEdit = {
  /** Replace [from, to) with `text`, then put the caret at from + text.length. */
  from: number;
  to: number;
  text: string;
  buffer: PhoneticBuffer;
};

/**
 * Keystroke → edit, for a text field or editor. `textBefore(from, to)` reads the current text;
 * `selFrom`/`selTo` is the selection. Returns null when the key should take its normal effect
 * (the caller then drops the buffer). Typing a letter re-renders the whole current word from its
 * romanized keys, so the converted word is visible as it is typed; Backspace removes the last
 * romanized key rather than the last Bangla character, as in Avro.
 */
export function phoneticKey(
  key: string,
  selFrom: number,
  selTo: number,
  buffer: PhoneticBuffer,
  textBefore: (from: number, to: number) => string,
): PhoneticEdit | null {
  const live =
    buffer &&
    selFrom === selTo &&
    selFrom === buffer.start + buffer.shown.length &&
    textBefore(buffer.start, selFrom) === buffer.shown
      ? buffer
      : null;

  if (key === 'Backspace') {
    if (!live) return null;
    const latin = live.latin.slice(0, -1);
    const shown = latin ? transliterateWord(latin) : '';
    return {
      from: live.start,
      to: selTo,
      text: shown,
      buffer: latin ? { start: live.start, latin, shown } : null,
    };
  }
  if (key.length !== 1) return null;

  if (PHONETIC_WORD_CHAR.test(key)) {
    // A backtick right after an auto-inserted dari turns it back into a full stop.
    if (key === '`' && !live && selFrom === selTo && selFrom > 0) {
      if (textBefore(selFrom - 1, selFrom) === '।')
        return { from: selFrom - 1, to: selFrom, text: '.', buffer: null };
    }
    const start = live ? live.start : selFrom;
    const latin = (live?.latin ?? '') + key;
    const shown = transliterateWord(latin);
    return { from: start, to: selTo, text: shown, buffer: { start, latin, shown } };
  }

  // Any other key commits the word as shown. A trailing ':' becomes a colon again.
  if (live?.latin.endsWith(':') && live.latin.length > 1) {
    const committed = transliterateWord(live.latin.slice(0, -1)) + ':';
    return {
      from: live.start,
      to: selTo,
      text: committed + (key === '.' ? '।' : key),
      buffer: null,
    };
  }
  if (key === '.') return { from: selFrom, to: selTo, text: '।', buffer: null };
  return null;
}
