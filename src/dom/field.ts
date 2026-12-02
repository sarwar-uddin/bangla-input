import {
  compositionIsCurrent,
  composeKey,
  pickCandidate,
  type ComposeEngine,
  type Composition,
} from '../compose';
import { defaultPopupStore, type PopupStore } from '../popup-store';
import { caretRect } from './caret';

/**
 * Phonetic typing for plain `<input>` and `<textarea>` elements. While enabled, Latin keys are
 * buffered per word, the best candidate is shown in place as it is typed and the popup store is
 * told about the alternatives (see compose.ts for the keys). Space, punctuation and Enter commit
 * the word. Anything with Ctrl / Alt / Meta is left alone.
 *
 * Phone keyboards send no usable keydown (the key is "Unidentified"). `attach` handles them too:
 * text inserted without a real key press (`beforeinput` insertText) goes through the same per-key
 * path, so the word converts and the popup follows as it is typed; a romanized word that the
 * keyboard composes as a whole (IME composition, as Gboard does) is converted when the keyboard
 * finishes it. Compositions in other scripts (CJK input methods) are left alone.
 */

export type TextField = HTMLInputElement | HTMLTextAreaElement;

/** What the composer needs from a keydown (a DOM KeyboardEvent fits; so does an adapter's). */
export type KeyLike = {
  key: string;
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  isComposing?: boolean;
  preventDefault(): void;
};

export type FieldComposerOptions = {
  /** The candidate source and learning (a `PhoneticEngine` fits). */
  engine: ComposeEngine & { ensureDictionary?: () => void };
  /** Whether phonetic typing is on right now (read on every key). */
  isEnabled: () => boolean;
  /** Where the popup is published. Default: the page-wide store. */
  popup?: PopupStore;
};

export type FieldComposer = {
  /** Handles one keydown on `el`. */
  keydown(el: TextField, e: KeyLike): void;
  /**
   * Adds native listeners to `el` (keydown, plus `beforeinput` and `compositionend` for phone
   * keyboards); returns a function that removes them.
   */
  attach(el: TextField): () => void;
  /** Ends the word being composed in `el` (as shown) and closes its popup. */
  close(el: TextField): void;
};

/** Sets a field's value so frameworks' change tracking (e.g. React's onChange) sees it. */
export function setFieldValue(el: TextField, value: string, caret?: number): void {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement : HTMLInputElement;
  Object.getOwnPropertyDescriptor(proto.prototype, 'value')?.set?.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
  if (caret !== undefined) el.setSelectionRange(caret, caret);
}

/** Keydowns that phone keyboards and IMEs send in place of the real key. */
const VIRTUAL_KEYS = new Set(['Unidentified', 'Process']);
/** A word a phone keyboard composed that is worth converting: romanized Bangla. */
const LATIN_WORD = /^[A-Za-z`^]+$/;

function fakeKey(key: string): KeyLike & { defaultPrevented: boolean } {
  return {
    key,
    shiftKey: key !== key.toLowerCase(),
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    isComposing: false,
    defaultPrevented: false,
    preventDefault() {
      this.defaultPrevented = true;
    },
  };
}

export function createFieldComposer(options: FieldComposerOptions): FieldComposer {
  const { engine, isEnabled } = options;
  const popup = options.popup ?? defaultPopupStore;
  // One composition per field.
  const compositions = new WeakMap<EventTarget, Composition | null>();
  const watched = new WeakSet<EventTarget>();

  const close = (el: TextField) => {
    compositions.delete(el);
    popup.hide(el);
  };

  function keydown(el: TextField, e: KeyLike) {
    // A phone keyboard's placeholder keydown: what it types arrives as an input event.
    if (VIRTUAL_KEYS.has(e.key)) return;
    if (!isEnabled() || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) {
      close(el);
      return;
    }
    engine.ensureDictionary?.();
    const from = el.selectionStart ?? el.value.length;
    const to = el.selectionEnd ?? from;
    const result = composeKey(
      e.key,
      e.shiftKey,
      from,
      to,
      compositions.get(el) ?? null,
      (a, b) => el.value.slice(a, b),
      engine,
    );
    if (result.handled) e.preventDefault();
    if (result.edit) {
      const { from: a, to: b, text } = result.edit;
      const value = el.value.slice(0, a) + text + el.value.slice(b);
      if (el.maxLength > 0 && value.length > el.maxLength) return;
      setFieldValue(el, value, a + text.length);
    }
    const c = result.composition;
    if (!c) {
      close(el);
      return;
    }
    compositions.set(el, c);
    if (!watched.has(el)) {
      watched.add(el);
      // Leaving the field or clicking elsewhere in it ends the word as shown.
      el.addEventListener('blur', () => close(el));
      el.addEventListener('mousedown', () => close(el));
    }
    popup.show({
      owner: el,
      target: el,
      latin: c.latin,
      candidates: c.candidates,
      index: c.index,
      moved: c.moved,
      anchor: () => (el.isConnected ? caretRect(el, c.start) : null),
      pick: (i) => {
        const current = compositions.get(el) ?? null;
        const caret = el.selectionStart ?? -1;
        if (!compositionIsCurrent(current, caret, (a, b) => el.value.slice(a, b))) {
          close(el);
          return;
        }
        const edit = pickCandidate(current, i, engine);
        setFieldValue(
          el,
          el.value.slice(0, edit.from) + edit.text + el.value.slice(edit.to),
          edit.from + edit.text.length,
        );
        close(el);
        el.focus();
      },
    });
  }

  /** Feeds characters through the composer, inserting the ones it leaves to the browser. */
  function typeChars(el: TextField, chars: string[]) {
    for (const ch of chars) {
      const k = fakeKey(ch);
      keydown(el, k);
      if (k.defaultPrevented) continue;
      const a = el.selectionStart ?? el.value.length;
      const b = el.selectionEnd ?? a;
      const value = el.value.slice(0, a) + ch + el.value.slice(b);
      if (el.maxLength > 0 && value.length > el.maxLength) return;
      setFieldValue(el, value, a + ch.length);
    }
  }

  return {
    keydown,
    attach(el) {
      // Whether the text about to be inserted comes from a real key press (already seen by keydown).
      let realKey = false;
      const onKeydown = (e: KeyboardEvent) => {
        realKey = !VIRTUAL_KEYS.has(e.key) && e.keyCode !== 229;
        keydown(el, e);
      };
      const onKeyup = () => {
        realKey = false;
      };
      const onBeforeInput = (e: InputEvent) => {
        if (realKey || e.isComposing || !isEnabled()) return;
        if (e.inputType === 'insertText' && e.data) {
          const chars = [...e.data];
          if (chars.length === 1) {
            const k = fakeKey(chars[0]!);
            keydown(el, k);
            if (k.defaultPrevented) e.preventDefault();
          } else {
            e.preventDefault();
            typeChars(el, chars);
          }
        } else if (e.inputType === 'deleteContentBackward' && compositions.get(el)) {
          const k = fakeKey('Backspace');
          keydown(el, k);
          if (k.defaultPrevented) e.preventDefault();
        }
      };
      const onCompositionEnd = (e: CompositionEvent) => {
        realKey = false;
        const word = e.data;
        if (!isEnabled() || !word || !LATIN_WORD.test(word)) return;
        const caret = el.selectionStart ?? -1;
        const start = caret - word.length;
        if (caret !== el.selectionEnd || start < 0 || el.value.slice(start, caret) !== word) return;
        // Take the composed word out and type it again, key by key.
        close(el);
        setFieldValue(el, el.value.slice(0, start) + el.value.slice(caret), start);
        typeChars(el, [...word]);
      };
      const onInput = () => {
        realKey = false;
      };
      const target: HTMLElement = el;
      target.addEventListener('keydown', onKeydown);
      target.addEventListener('keyup', onKeyup);
      target.addEventListener('beforeinput', onBeforeInput);
      target.addEventListener('compositionend', onCompositionEnd);
      target.addEventListener('input', onInput);
      return () => {
        target.removeEventListener('keydown', onKeydown);
        target.removeEventListener('keyup', onKeyup);
        target.removeEventListener('beforeinput', onBeforeInput);
        target.removeEventListener('compositionend', onCompositionEnd);
        target.removeEventListener('input', onInput);
        close(el);
      };
    },
    close,
  };
}
