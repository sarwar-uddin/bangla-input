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

/**
 * The phonetic typing plugin. Put it ahead of your keymaps (Tiptap: high priority) so Enter,
 * Tab and the arrows reach the candidate popup first.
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
      destroy: close,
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
