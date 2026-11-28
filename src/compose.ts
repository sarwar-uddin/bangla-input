import { phoneticKey, transliterateWord } from './phonetic';

/**
 * The composing word behind the candidate popup, shared by plain fields and rich-text editors.
 * Pure: it maps a keystroke and the current composition to an edit and the next composition, so
 * both integrations (and the tests) drive exactly the same behaviour.
 *
 * While a word is being typed the field shows the highlighted candidate in place (as Avro does)
 * and the popup lists the alternatives:
 *   ↓ / Tab, ↑ / Shift+Tab   move the highlight (only when there is more than one candidate)
 *   Space, punctuation       commit the highlighted word, then insert the key as usual
 *   Enter                    commit; it inserts nothing only if the highlight was moved, so a
 *                            plain Enter still ends the line in one press
 *   Esc                      replace the word with the strict phonetic conversion and close
 *   Backspace                drop the last romanized key and re-suggest
 * Digits are typed, not used to pick: in phonetic mode they produce Bangla digits (২০২৫), and
 * Avro does not use them for selection either.
 */

export type Composition = {
  /** Where the word starts in the field / document. */
  start: number;
  /** The romanized keys typed so far. */
  latin: string;
  /** What is in the text right now (the highlighted candidate). */
  shown: string;
  candidates: string[];
  index: number;
  /** The writer moved the highlight for this word. */
  moved: boolean;
};

export type ComposeEngine = {
  candidates: (latin: string) => string[];
  learn: (latin: string, word: string) => void;
};

export type ComposeEdit = { from: number; to: number; text: string };

export type ComposeResult = {
  /** True when the key was consumed (the caller prevents the default action). */
  handled: boolean;
  /** Replace [from, to) with text and put the caret after it. */
  edit: ComposeEdit | null;
  composition: Composition | null;
};

/** Keys that only modify the next key: they never end a word (Shift before a capital!). */
const MODIFIER_KEYS = new Set([
  'Shift',
  'Control',
  'Alt',
  'AltGraph',
  'Meta',
  'CapsLock',
  'Fn',
  'OS',
  'Hyper',
  'Super',
]);

function isLive(
  c: Composition | null,
  selFrom: number,
  selTo: number,
  textBefore: (from: number, to: number) => string,
): c is Composition {
  return (
    !!c &&
    selFrom === selTo &&
    selFrom === c.start + c.shown.length &&
    textBefore(c.start, selFrom) === c.shown
  );
}

/** Learns a committed word when it was not the default first candidate. */
function commit(c: Composition, engine: ComposeEngine) {
  if (c.index !== 0 && c.shown) engine.learn(c.latin, c.shown);
}

export function composeKey(
  key: string,
  shiftKey: boolean,
  selFrom: number,
  selTo: number,
  composition: Composition | null,
  textBefore: (from: number, to: number) => string,
  engine: ComposeEngine,
): ComposeResult {
  if (MODIFIER_KEYS.has(key)) return { handled: false, edit: null, composition };
  const live = isLive(composition, selFrom, selTo, textBefore) ? composition : null;

  if (live) {
    const n = live.candidates.length;
    const step =
      key === 'ArrowDown' || (key === 'Tab' && !shiftKey)
        ? 1
        : key === 'ArrowUp' || (key === 'Tab' && shiftKey)
          ? -1
          : 0;
    if (step !== 0 && n > 1) return highlight(live, (live.index + step + n) % n);
    if (key === 'Escape') {
      const raw = transliterateWord(live.latin).normalize('NFC');
      return {
        handled: true,
        edit: raw === live.shown ? null : { from: live.start, to: selTo, text: raw },
        composition: null,
      };
    }
    if (key === 'Enter' && live.moved) {
      commit(live, engine);
      return { handled: true, edit: null, composition: null };
    }
  }

  const edit = phoneticKey(
    key,
    selFrom,
    selTo,
    live && { start: live.start, latin: live.latin, shown: live.shown },
    textBefore,
  );
  if (edit?.buffer) {
    const candidates = engine.candidates(edit.buffer.latin);
    const text = candidates[0] ?? edit.text;
    return {
      handled: true,
      edit: { from: edit.from, to: edit.to, text },
      composition: {
        start: edit.buffer.start,
        latin: edit.buffer.latin,
        shown: text,
        candidates: candidates.length ? candidates : [text],
        index: 0,
        moved: false,
      },
    };
  }
  // The word is over: committed by this key, or erased by Backspace.
  if (live && key !== 'Backspace') commit(live, engine);
  return edit
    ? { handled: true, edit: { from: edit.from, to: edit.to, text: edit.text }, composition: null }
    : { handled: false, edit: null, composition: null };
}

/** Moves the highlight to `index`, showing that candidate in place. */
export function highlight(c: Composition, index: number): ComposeResult {
  const text = c.candidates[index] ?? c.shown;
  return {
    handled: true,
    edit: { from: c.start, to: c.start + c.shown.length, text },
    composition: { ...c, index, shown: text, moved: true },
  };
}

/** Commits candidate `index` (a click in the popup): the edit, and learning. */
export function pickCandidate(c: Composition, index: number, engine: ComposeEngine): ComposeEdit {
  const text = c.candidates[index] ?? c.shown;
  commit({ ...c, index, shown: text }, engine);
  return { from: c.start, to: c.start + c.shown.length, text };
}

/** Whether the composition still matches the text (it does not after a click, undo, etc.). */
export function compositionIsCurrent(
  c: Composition | null,
  caret: number,
  textBefore: (from: number, to: number) => string,
): c is Composition {
  return isLive(c, caret, caret, textBefore);
}
