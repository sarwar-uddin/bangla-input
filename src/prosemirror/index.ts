/**
 * bangla-input/prosemirror — phonetic typing with the candidate popup for ProseMirror
 * (as a plain plugin, or as a Tiptap extension) and the Bijoy → Unicode conversion of a
 * document or selection. Uses the ProseMirror build that Tiptap ships (`@tiptap/pm`).
 */
import { Extension, type Editor } from '@tiptap/core';
import { Plugin, PluginKey, type EditorState, type Transaction } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';
import { bijoyToUnicode } from '../bijoy';
import {
  compositionIsCurrent,
  composeKey,
  pickCandidate,
  type ComposeEngine,
  type Composition,
} from '../compose';
import { defaultPopupStore, type PopupStore } from '../popup-store';

export type PhoneticPluginOptions = {
  /** The candidate source and learning (a `PhoneticEngine` fits). */
  engine: ComposeEngine & { ensureDictionary?: () => void };
  /** Whether phonetic typing is on right now (read on every key). */
  isEnabled: () => boolean;
  /** Where the popup is published. Default: the page-wide store. */
  popup?: PopupStore;
};

export const phoneticPluginKey = new PluginKey('phoneticTyping');

/** Keydowns that phone keyboards and IMEs send in place of the real key. */
const VIRTUAL_KEYS = new Set(['Unidentified', 'Process']);
/** A word a phone keyboard composed that is worth converting: romanized Bangla. */
const LATIN_WORD = /^[A-Za-z`^]+$/;

/**
 * The phonetic typing plugin. Put it ahead of your keymaps (Tiptap: high priority) so Enter,
 * Tab and the arrows reach the candidate popup first.
 *
 * Phone keyboards send no usable keydown. Text they insert without a real key press
 * (`beforeinput` insertText) goes through the same per-key path, and a romanized word they
 * compose as a whole (IME composition, as Gboard does) is converted when the composition ends.
 */
export function phoneticPlugin(options: PhoneticPluginOptions): Plugin {
  const { engine, isEnabled } = options;
  const popup = options.popup ?? defaultPopupStore;
  let composition: Composition | null = null;
  /** Identity of this editor in the shared popup. */
  const owner = {};
  const textOf =
    (state: EditorState) =>
    (a: number, b: number): string =>
      a >= 0 && a <= b && b <= state.doc.content.size ? state.doc.textBetween(a, b, '\n', '￼') : '';
  const close = () => {
    composition = null;
    popup.hide(owner);
  };
  const isCurrent = (view: EditorView) =>
    view.state.selection.empty &&
    compositionIsCurrent(composition, view.state.selection.from, textOf(view.state));

  /** Runs one key through the composer at from..to; inserts it if the composer leaves it. */
  const feed = (view: EditorView, key: string, from: number, to: number): boolean => {
    const { state } = view;
    const result = composeKey(
      key,
      key !== key.toLowerCase(),
      from,
      to,
      composition,
      textOf(state),
      engine,
    );
    composition = result.composition;
    if (result.edit) {
      const { from: a, to: b, text } = result.edit;
      view.dispatch(state.tr.insertText(text, a, b).scrollIntoView());
    }
    if (composition) publish(view);
    else popup.hide(owner);
    return result.handled;
  };
  /** Types characters as if from keys, starting at from..to. */
  const typeChars = (view: EditorView, chars: string[], from: number, to: number) => {
    engine.ensureDictionary?.();
    for (const ch of chars) {
      if (!feed(view, ch, from, to))
        view.dispatch(view.state.tr.insertText(ch, from, to).scrollIntoView());
      from = to = view.state.selection.from;
    }
  };

  // Whether the text about to be inserted comes from a real key press (already seen by keydown).
  let realKey = false;
  // A romanized word a phone keyboard just composed, waiting for ProseMirror to take it in.
  let composed: string | null = null;
  let composedTimer: ReturnType<typeof setTimeout> | undefined;
  /** Converts the composed word if it is still right before the cursor. */
  const flushComposed = (view: EditorView) => {
    const word = composed;
    composed = null;
    clearTimeout(composedTimer);
    if (!word || !isEnabled()) return;
    const { from, to, empty } = view.state.selection;
    const start = from - word.length;
    if (!empty || start < 0 || textOf(view.state)(start, from) !== word) return;
    close();
    view.dispatch(view.state.tr.delete(start, to));
    typeChars(view, [...word], start, start);
  };
  const waitForComposed = (view: EditorView, tries = 0) => {
    clearTimeout(composedTimer);
    composedTimer = setTimeout(() => {
      // ProseMirror finishes a composition a moment after compositionend.
      if (view.composing && tries < 10) waitForComposed(view, tries + 1);
      else flushComposed(view);
    }, 30);
  };

  const publish = (view: EditorView) => {
    const c = composition;
    if (!c) return close();
    popup.show({
      owner,
      target: view.dom ?? null,
      latin: c.latin,
      candidates: c.candidates,
      index: c.index,
      moved: c.moved,
      anchor: () => {
        try {
          const r = view.coordsAtPos(c.start);
          return { left: r.left, top: r.top, bottom: r.bottom };
        } catch {
          return null;
        }
      },
      pick: (i) => {
        if (!composition || !isCurrent(view)) return close();
        const edit = pickCandidate(composition, i, engine);
        close();
        view.dispatch(view.state.tr.insertText(edit.text, edit.from, edit.to).scrollIntoView());
        view.focus();
      },
    });
  };

  return new Plugin({
    key: phoneticPluginKey,
    props: {
      handleKeyDown(view, event) {
        // A phone keyboard's placeholder keydown: what it types arrives as an input event.
        if (VIRTUAL_KEYS.has(event.key) || event.keyCode === 229) {
          realKey = false;
          return false;
        }
        realKey = true;
        flushComposed(view);
        if (!isEnabled() || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) {
          close();
          return false;
        }
        engine.ensureDictionary?.();
        const { state } = view;
        const { from, to } = state.selection;
        const result = composeKey(
          event.key,
          event.shiftKey,
          from,
          to,
          composition,
          textOf(state),
          engine,
        );
        // Set before dispatching: the plugin view checks it on update.
        composition = result.composition;
        if (result.edit) {
          const { from: a, to: b, text } = result.edit;
          view.dispatch(state.tr.insertText(text, a, b).scrollIntoView());
        }
        if (composition) publish(view);
        else popup.hide(owner);
        return result.handled;
      },
      handleDOMEvents: {
        keyup: () => {
          realKey = false;
          return false;
        },
        input: () => {
          realKey = false;
          return false;
        },
        beforeinput: (view, event) => {
          const e = event as InputEvent;
          if (realKey || e.isComposing || view.composing || !isEnabled()) return false;
          flushComposed(view);
          const { from, to } = view.state.selection;
          if (e.inputType === 'insertText' && e.data) {
            e.preventDefault();
            typeChars(view, [...e.data], from, to);
            return true;
          }
          if (e.inputType === 'deleteContentBackward' && composition && isCurrent(view)) {
            engine.ensureDictionary?.();
            if (feed(view, 'Backspace', from, to)) {
              e.preventDefault();
              return true;
            }
          }
          return false;
        },
        compositionend: (view, event) => {
          realKey = false;
          const word = (event as CompositionEvent).data;
          if (isEnabled() && word && LATIN_WORD.test(word)) {
            composed = word;
            waitForComposed(view);
          }
          return false;
        },
        blur: () => {
          close();
          return false;
        },
        mousedown: () => {
          close();
          return false;
        },
      },
    },
    view: () => ({
      update: (view) => {
        // Undo, a toolbar command or a collaborator's change ended the word.
        if (composition && !isCurrent(view)) close();
      },
      destroy: () => {
        clearTimeout(composedTimer);
        close();
      },
    }),
  });
}

export type PhoneticTypingOptions = {
  isEnabled: () => boolean;
  engine: PhoneticPluginOptions['engine'] | null;
  popup?: PopupStore;
};

/** Tiptap extension wrapping `phoneticPlugin`. `engine` is required. */
export const PhoneticTyping = Extension.create<PhoneticTypingOptions>({
  name: 'phoneticTyping',
  // Ahead of the keymaps, so Enter / Tab / arrows reach the candidate popup first.
  priority: 1000,
  addOptions() {
    return { isEnabled: () => false, engine: null, popup: undefined };
  },
  addProseMirrorPlugins() {
    const { engine, isEnabled, popup } = this.options;
    if (!engine) throw new Error('PhoneticTyping: pass an engine (createPhoneticEngine()).');
    return [phoneticPlugin({ engine, isEnabled, popup })];
  },
});

/**
 * Transaction converting Bijoy text in the selection, or in the whole document when nothing is
 * selected, or null when nothing changes. Each text run is converted in place, so paragraphs,
 * headings, links and bold/italic survive.
 */
export function bijoyTransaction(state: EditorState): Transaction | null {
  const { from, to, empty } = state.selection;
  const start = empty ? 0 : from;
  const end = empty ? state.doc.content.size : to;
  const runs: {
    from: number;
    to: number;
    text: string;
    marks: Parameters<typeof state.schema.text>[1];
  }[] = [];
  state.doc.nodesBetween(start, end, (node, pos) => {
    if (!node.isText || !node.text) return;
    const a = Math.max(start, pos);
    const b = Math.min(end, pos + node.text.length);
    if (a >= b) return;
    const original = node.text.slice(a - pos, b - pos);
    const converted = bijoyToUnicode(original);
    if (converted && converted !== original)
      runs.push({ from: a, to: b, text: converted, marks: node.marks });
  });
  if (runs.length === 0) return null;
  const tr = state.tr;
  // Right to left, so earlier positions stay valid.
  for (const run of runs.reverse())
    tr.replaceWith(run.from, run.to, state.schema.text(run.text, run.marks));
  return tr;
}

/** Runs the Bijoy conversion in a ProseMirror view; false when there was nothing to convert. */
export function convertBijoy(view: EditorView): boolean {
  const tr = bijoyTransaction(view.state);
  if (!tr) return false;
  view.dispatch(tr.scrollIntoView());
  view.focus();
  return true;
}

/** Runs the Bijoy conversion in a Tiptap editor; false when there was nothing to convert. */
export function convertBijoyInEditor(editor: Editor): boolean {
  const tr = bijoyTransaction(editor.state);
  if (!tr) return false;
  editor.view.dispatch(tr.scrollIntoView());
  editor.commands.focus();
  return true;
}
