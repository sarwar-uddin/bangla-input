/**
 * Bijoy (ANSI / SutonnyMJ font encoding) → Unicode Bangla.
 *
 * Text typed with the Bijoy keyboard into a SutonnyMJ-family font is stored as Latin-1 / Windows-1252
 * characters that only look like Bangla in that font. Pasted anywhere else it reads as gibberish
 * ("Avwg evsjvq Mvb MvB"). This module maps those glyph codes back to Unicode and then fixes the
 * order: Bijoy stores glyphs in *visual* order (pre-base vowel signs before the consonant, reph
 * after it), Unicode stores them in *logical* (spoken) order.
 *
 * The glyph table follows the long-standing community mapping used by the open-source Bijoy
 * converters; the reordering logic is our own. Pure, dependency-free, safe on client and server.
 */

const HASANTA = '্';
const ZWJ = '‍';
const ZWNJ = '‌';
const NUKTA = '়';
const CHANDRABINDU = 'ঁ';
/** Private-use placeholder for the reph glyph (©) until it is moved in front of its cluster. */
const REPH = '';

/** Glyph code → Unicode. Multi-character keys win over single ones (longest match first). */
const GLYPHS: Record<string, string> = {
  // Independent vowels
  Av: 'আ',
  A: 'অ',
  B: 'ই',
  C: 'ঈ',
  D: 'উ',
  E: 'ঊ',
  F: 'ঋ',
  G: 'এ',
  H: 'ঐ',
  I: 'ও',
  J: 'ঔ',
  // Consonants
  K: 'ক',
  L: 'খ',
  M: 'গ',
  N: 'ঘ',
  O: 'ঙ',
  P: 'চ',
  Q: 'ছ',
  R: 'জ',
  S: 'ঝ',
  T: 'ঞ',
  U: 'ট',
  V: 'ঠ',
  W: 'ড',
  X: 'ঢ',
  Y: 'ণ',
  Z: 'ত',
  _: 'থ',
  '`': 'দ',
  a: 'ধ',
  b: 'ন',
  c: 'প',
  d: 'ফ',
  e: 'ব',
  f: 'ভ',
  g: 'ম',
  h: 'য',
  i: 'র',
  j: 'ল',
  k: 'শ',
  l: 'ষ',
  m: 'স',
  n: 'হ',
  o: 'ড়',
  p: 'ঢ়',
  q: 'য়',
  r: 'ৎ',
  s: 'ং',
  t: 'ঃ',
  u: CHANDRABINDU,
  // Digits
  '0': '০',
  '1': '১',
  '2': '২',
  '3': '৩',
  '4': '৪',
  '5': '৫',
  '6': '৬',
  '7': '৭',
  '8': '৮',
  '9': '৯',
  // Vowel signs (kar)
  v: 'া',
  w: 'ি',
  x: 'ী',
  y: 'ু',
  z: 'ু',
  '“': 'ু',
  '–': 'ু',
  '~': 'ূ',
  ƒ: 'ূ',
  '‚': 'ূ',
  '„': 'ৃ',
  '…': 'ৃ',
  '†': 'ে',
  '‡': 'ে',
  ˆ: 'ৈ',
  '‰': 'ৈ',
  Š: 'ৗ',
  // Punctuation
  '|': '।',
  '&': HASANTA,
  Ñ: '–',
  Ð: '–',
  Ò: '“',
  Ó: '”',
  Ô: '‘',
  Õ: '’',
  // Ra + ya-phala (র‍্য, as in র‍্যাব): ZWJ keeps the ra whole instead of forming a reph.
  'i¨': `র${ZWJ}${HASANTA}য`,
  // Phala forms and half-consonants
  '^': '্ব',
  '‘': '্তু',
  '’': '্থ',
  '‹': '্ক',
  Œ: '্ক্র',
  '”': 'চ্',
  '—': '্ত',
  '˜': 'দ্',
  '™': 'দ্',
  š: 'ন্',
  '›': 'ন্',
  œ: '্ন',
  Ÿ: '্ব',
  '•': 'ঙ্',
  '¡': '্ব',
  '¢': '্ভ',
  '£': '্ভ্র',
  '¤': 'ম্',
  '¥': '্ম',
  '¦': '্ব',
  '§': '্ম',
  '¨': '্য',
  '©': REPH,
  ª: '্র',
  '«': '্র',
  '¬': '্ল',
  '­': '্ল', // soft hyphen glyph
  '®': 'ষ্',
  '¯': 'স্',
  Ö: '্র',
  è: '্ন',
  ú: '্প',
  '¿': '্ত্র',
  // Ligatures
  '°': 'ক্ক',
  '±': 'ক্ট',
  '²': 'ক্ষ্ণ',
  '³': 'ক্ত',
  '´': 'ক্ম',
  µ: 'ক্র',
  '¶': 'ক্ষ',
  '·': 'ক্স',
  '¸': 'গু',
  '¹': 'জ্ঞ',
  º: 'গ্দ',
  '»': 'গ্ধ',
  '¼': 'ঙ্ক',
  '½': 'ঙ্গ',
  '¾': 'জ্জ',
  À: 'জ্ঝ',
  Á: 'জ্ঞ',
  Â: 'ঞ্চ',
  Ã: 'ঞ্ছ',
  Ä: 'ঞ্জ',
  Å: 'ঞ্ঝ',
  Æ: 'ট্ট',
  Ç: 'ড্ড',
  È: 'ণ্ট',
  É: 'ণ্ঠ',
  Ê: 'ণ্ড',
  Ë: 'ত্ত',
  Ì: 'ত্থ',
  Í: 'ত্ম',
  Î: 'ত্র',
  Ï: 'দ্দ',
  '×': 'দ্ধ',
  Ø: 'দ্ব',
  Ù: 'দ্ম',
  Ú: 'ন্ঠ',
  Û: 'ন্ড',
  Ü: 'ন্ধ',
  Ý: 'ন্স',
  Þ: 'প্ট',
  ß: 'প্ত',
  à: 'প্প',
  á: 'প্স',
  â: 'ব্জ',
  ã: 'ব্দ',
  ä: 'ব্ধ',
  å: 'ভ্র',
  æ: 'ম্ন',
  ç: 'ম্ফ',
  é: 'ল্ক',
  ê: 'ল্গ',
  ë: 'ল্ট',
  ì: 'ল্ড',
  í: 'ল্প',
  î: 'ল্ফ',
  ï: 'শু',
  ð: 'শ্চ',
  ñ: 'শ্ছ',
  ò: 'ষ্ণ',
  ó: 'ষ্ট',
  ô: 'ষ্ঠ',
  õ: 'ষ্ফ',
  ö: 'স্খ',
  '÷': 'স্ট',
  ø: 'স্ন',
  ù: 'স্ফ',
  û: 'হু',
  ü: 'হৃ',
  ý: 'হ্ন',
  þ: 'হ্ম',
};

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const GLYPH_PATTERN = new RegExp(
  Object.keys(GLYPHS)
    .sort((a, b) => b.length - a.length)
    .map(escapeRegex)
    .join('|'),
  'gu',
);

/**
 * Windows-1252 code points 0x80–0x9F. Text that went through a Latin-1 decoder carries these as C1
 * control characters instead of the typographic characters the font table expects.
 */
const CP1252_C1: Record<number, string> = {
  0x80: '€',
  0x82: '‚',
  0x83: 'ƒ',
  0x84: '„',
  0x85: '…',
  0x86: '†',
  0x87: '‡',
  0x88: 'ˆ',
  0x89: '‰',
  0x8a: 'Š',
  0x8b: '‹',
  0x8c: 'Œ',
  0x8e: 'Ž',
  0x91: '‘',
  0x92: '’',
  0x93: '“',
  0x94: '”',
  0x95: '•',
  0x96: '–',
  0x97: '—',
  0x98: '˜',
  0x99: '™',
  0x9a: 'š',
  0x9b: '›',
  0x9c: 'œ',
  0x9e: 'ž',
  0x9f: 'Ÿ',
};

// ড় ঢ় য় appear both precomposed (U+09DC/DD/DF) and as consonant + nukta.
const CONSONANTS = new Set([...'কখগঘঙচছজঝঞটঠডঢণতথদধনপফবভমযরলশষসহৎ', '\u09DC', '\u09DD', '\u09DF']);
const PRE_KARS = new Set([...'িেৈ']);
const POST_KARS = new Set([...'াীুূৃৗোৌ']);

const isConsonant = (c: string | undefined) => c !== undefined && CONSONANTS.has(c);

/**
 * Index just past the consonant cluster starting at `start` (which must be a consonant):
 * C [nukta] ( [ZWJ|ZWNJ] ্ C [nukta] )*
 */
function clusterEnd(chars: string[], start: number): number {
  let j = start + 1;
  if (chars[j] === NUKTA) j++;
  for (;;) {
    let k = j;
    if (chars[k] === ZWJ || chars[k] === ZWNJ) k++;
    if (chars[k] !== HASANTA || !isConsonant(chars[k + 1])) return j;
    j = k + 2;
    if (chars[j] === NUKTA) j++;
  }
}

/** Start index of the consonant cluster that ends at `end` (exclusive; chars[end-1] a consonant). */
function clusterStart(chars: string[], end: number): number {
  let i = end - 1;
  if (chars[i] === NUKTA) i--;
  while (i >= 2 && chars[i - 1] === HASANTA && isConsonant(chars[i - 2])) {
    i -= 2;
  }
  return i;
}

/** Reph (র্) is typed after the cluster it sits on; Unicode wants it first. */
function placeReph(chars: string[]): string[] {
  const out = [...chars];
  for (let i = 0; i < out.length; i++) {
    if (out[i] !== REPH) continue;
    let end = i;
    while (end > 0 && (POST_KARS.has(out[end - 1]!) || out[end - 1] === CHANDRABINDU)) end--;
    const last = out[end - 1] === NUKTA ? out[end - 2] : out[end - 1];
    if (!isConsonant(last)) {
      out.splice(i, 1, 'র', HASANTA); // nothing to attach to: keep it as a plain র্
      i++;
      continue;
    }
    const start = clusterStart(out, end);
    out.splice(i, 1);
    out.splice(start, 0, 'র', HASANTA);
    i++;
  }
  return out;
}

/** Pre-base vowel signs (ি ে ৈ) are typed before the consonant; Unicode stores them after. */
function placePreKars(chars: string[]): string[] {
  const out = [...chars];
  for (let i = 0; i < out.length; i++) {
    const kar = out[i]!;
    if (!PRE_KARS.has(kar)) continue;
    // A chandrabindu typed straight after the kar belongs after the kar too.
    let carry = '';
    let first = i + 1;
    if (out[first] === CHANDRABINDU) {
      carry = CHANDRABINDU;
      first++;
    }
    if (!isConsonant(out[first])) continue;
    const end = clusterEnd(out, first);
    const cluster = out.slice(first, end);
    let vowel = kar;
    let consumed = 0;
    if (kar === 'ে' && out[end] === 'া') {
      vowel = 'ো';
      consumed = 1;
    } else if (kar === 'ে' && out[end] === 'ৗ') {
      vowel = 'ৌ';
      consumed = 1;
    }
    const replacement = [...cluster, vowel, ...(carry ? [carry] : [])];
    out.splice(i, end - i + consumed, ...replacement);
    i += replacement.length - 1;
  }
  return out;
}

/** Local fixes for common typing orders that Unicode spells differently. */
function tidy(chars: string[]): string[] {
  const out = [...chars];
  for (let i = 0; i < out.length - 1; i++) {
    const c = out[i]!;
    // Vowel sign typed before a phala (e.g. ু then ্র): the phala belongs to the consonant.
    if (
      (POST_KARS.has(c) || c === CHANDRABINDU) &&
      out[i + 1] === HASANTA &&
      isConsonant(out[i + 2])
    ) {
      out.splice(i, 3, HASANTA, out[i + 2]!, c);
      i = Math.max(-1, i - 2);
      continue;
    }
    // Chandrabindu goes after the vowel sign.
    if (c === CHANDRABINDU && POST_KARS.has(out[i + 1]!)) {
      out[i] = out[i + 1]!;
      out[i + 1] = CHANDRABINDU;
    }
  }
  return out;
}

/** Converts Bijoy/SutonnyMJ-encoded text to Unicode Bangla (NFC). Unicode Bangla passes through. */
export function bijoyToUnicode(input: string): string {
  if (!input) return input;
  let text = input.replace(/[\u0080-\u009F]/g, (c) => CP1252_C1[c.charCodeAt(0)] ?? c);
  // Doubled signs are typing slips; a hasanta right after a vowel sign is meaningless.
  text = text
    .replace(/y{2,}/g, 'y')
    .replace(/v{2,}/g, 'v')
    .replace(/„{2,}/g, '„')
    .replace(/([y„])&/g, '$1');
  // Half-forms (স্ ন্ …) followed by a phala (্থ ্ত …) yield a doubled hasanta: collapse it.
  text = text.replace(GLYPH_PATTERN, (m) => GLYPHS[m] ?? m).replace(/্{2,}/g, HASANTA);

  let chars = Array.from(text);
  chars = placeReph(chars);
  chars = placePreKars(chars);
  chars = tidy(chars);
  text = chars.join('');

  return (
    text
      .replace(/অা/g, 'আ')
      // Bijoy has no separate colon: ঃ after a digit or space was meant as ':'.
      .replace(/([০-৯\s]|^)ঃ/gmu, '$1:')
      .normalize('NFC')
  );
}

/**
 * Rough check for Bijoy-encoded text: Latin letters with the vowel-sign codes Bijoy uses heavily,
 * and no Unicode Bangla. Used only to decide whether to suggest conversion.
 */
export function looksLikeBijoy(text: string): boolean {
  if (/[ঀ-৿]/.test(text)) return false;
  const latin = text.match(/[A-Za-z]/g)?.length ?? 0;
  if (latin < 3) return false;
  const markers = text.match(/[vwxy‡†‰©ª¨|]/g)?.length ?? 0;
  return markers / latin > 0.25;
}
