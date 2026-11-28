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
 * the word. Keys typed during an IME composition (mobile and CJK keyboards) and anything with
 * Ctrl / Alt / Meta are left alone.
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
  /** Adds a native keydown listener to `el`; returns a function that removes it. */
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

  return {
    keydown,
    attach(el) {
      const listener = (e: KeyboardEvent) => keydown(el, e);
      const target: HTMLElement = el;
      target.addEventListener('keydown', listener);
      return () => {
        target.removeEventListener('keydown', listener);
        close(el);
      };
    },
    close,
  };
}
