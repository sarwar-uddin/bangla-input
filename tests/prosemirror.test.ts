import { getSchema } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { EditorState, TextSelection, type Plugin } from '@tiptap/pm/state';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createPhoneticEngine, type PhoneticEngine } from '../src/dictionary';
import { defaultPopupStore } from '../src/popup-store';
import { buildDictionary, type PhoneticDictionary } from '../src/suggest';
import { curatedWords } from '../src/words';
import { bijoyTransaction, phoneticPlugin, PhoneticTyping } from '../src/prosemirror';

const schema = getSchema([StarterKit]);
const nfc = (s: string) => s.normalize('NFC');
let dict: PhoneticDictionary;
let engine: PhoneticEngine;

beforeAll(() => {
  dict = buildDictionary(curatedWords());
});
beforeEach(() => {
  engine = createPhoneticEngine();
  engine.setDictionary(dict);
});
afterEach(() => defaultPopupStore.hide());

function stateWith(text: string, bold = false) {
  const marks = bold ? [schema.marks.bold!.create()] : [];
  const doc = schema.node('doc', null, [
    schema.node('paragraph', null, text ? [schema.text(text, marks)] : []),
  ]);
  return EditorState.create({ schema, doc });
}

describe('Bijoy conversion in the editor', () => {
  it('converts the whole document when nothing is selected, keeping marks', () => {
    const state = stateWith('Avwg evsjvq Mvb MvB', true);
    const tr = bijoyTransaction(state)!;
    const next = state.apply(tr);
    expect(next.doc.textContent).toBe('আমি বাংলায় গান গাই'.normalize('NFC'));
    expect(next.doc.firstChild!.firstChild!.marks.map((m) => m.type.name)).toEqual(['bold']);
  });

  it('converts only the selection', () => {
    let state = stateWith('Dhaka: XvKv');
    state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, 8, 12)));
    const next = state.apply(bijoyTransaction(state)!);
    expect(next.doc.textContent).toBe('Dhaka: ঢাকা');
  });

  it('does nothing on Unicode text', () => {
    expect(bijoyTransaction(stateWith('ঢাকা'))).toBeNull();
  });
});

describe('phonetic typing plugin', () => {
  function typing(enabled: boolean) {
    const ext = PhoneticTyping.configure({ isEnabled: () => enabled, engine });
    const plugins = ext.config.addProseMirrorPlugins!.call({
      options: ext.options,
    } as never) as Plugin[];
    let state = EditorState.create({ schema, doc: stateWith('').doc, plugins });
    const view = {
      get state() {
        return state;
      },
      dispatch: (tr: Parameters<EditorState['apply']>[0]) => {
        state = state.apply(tr);
      },
    };
    const press = (key: string) => {
      const event = { key, ctrlKey: false, metaKey: false, altKey: false, isComposing: false };
      const handled = plugins[0]!.props.handleKeyDown!.call(
        plugins[0]!,
        view as never,
        event as never,
      );
      // Unhandled printable keys are inserted as the browser would.
      if (!handled && key.length === 1) view.dispatch(state.tr.insertText(key));
      if (!handled && key === 'Backspace') {
        const { from } = state.selection;
        view.dispatch(state.tr.delete(from - 1, from));
      }
    };
    return { press, text: () => state.doc.textContent.normalize('NFC') };
  }

  it('converts words live while on', () => {
    const t = typing(true);
    for (const k of 'ami banglay likhi.') t.press(k);
    expect(t.text()).toBe('আমি বাংলায় লিখি।');
    t.press(' ');
    for (const k of 'sorokar') t.press(k);
    t.press('Backspace');
    expect(t.text()).toBe('আমি বাংলায় লিখি। সরকা'.normalize('NFC'));
  });

  it('leaves typing alone while off', () => {
    const t = typing(false);
    for (const k of 'ami') t.press(k);
    expect(t.text()).toBe('ami');
  });
});

describe('candidate popup in a ProseMirror editor', () => {
  function editor() {
    const plugins = [phoneticPlugin({ engine, isEnabled: () => true })];
    let state = EditorState.create({
      schema,
      doc: schema.node('doc', null, [schema.node('paragraph')]),
      plugins,
    });
    const view = {
      get state() {
        return state;
      },
      dispatch: (tr: Parameters<EditorState['apply']>[0]) => {
        state = state.apply(tr);
      },
      focus: () => {},
    };
    const press = (key: string, shiftKey = false) => {
      const event = { key, shiftKey, ctrlKey: false, metaKey: false, altKey: false };
      const handled = plugins[0]!.props.handleKeyDown!.call(
        plugins[0]!,
        view as never,
        event as never,
      );
      if (!handled && key.length === 1) view.dispatch(state.tr.insertText(key));
      return handled;
    };
    return { press, text: () => state.doc.textContent.normalize('NFC') };
  }

  it('publishes the composition to the popup and follows the keys', () => {
    const e = editor();
    for (const k of 'bari') e.press(k);
    let popup = defaultPopupStore.get()!;
    expect(popup.latin).toBe('bari');
    expect(popup.candidates.slice(0, 2)).toEqual([nfc('বাড়ি'), 'বারি']);
    expect(popup.index).toBe(0);

    expect(e.press('ArrowDown')).toBe(true);
    popup = defaultPopupStore.get()!;
    expect(popup.index).toBe(1);
    expect(e.text()).toBe('বারি');

    expect(e.press('Escape')).toBe(true);
    expect(defaultPopupStore.get()).toBeNull();
    expect(e.text()).toBe('বারি'); // the strict conversion of "bari"
  });

  it('commits a clicked candidate', () => {
    const e = editor();
    for (const k of 'sorkar') e.press(k);
    const popup = defaultPopupStore.get()!;
    const i = popup.candidates.indexOf(nfc('সর্কার'));
    popup.pick(i);
    expect(e.text()).toBe(nfc('সর্কার'));
    expect(defaultPopupStore.get()).toBeNull();
  });

  it('closes on space and starts a fresh word', () => {
    const e = editor();
    for (const k of 'ami ') e.press(k);
    expect(defaultPopupStore.get()).toBeNull();
    for (const k of 'dhakay') e.press(k);
    expect(e.text()).toBe(nfc('আমি ঢাকায়'));
    expect(defaultPopupStore.get()!.latin).toBe('dhakay');
  });
});

describe('phone keyboards in a ProseMirror editor', () => {
  function phoneEditor() {
    const plugins = [phoneticPlugin({ engine, isEnabled: () => true })];
    let state = EditorState.create({
      schema,
      doc: schema.node('doc', null, [schema.node('paragraph')]),
      plugins,
    });
    const view = {
      composing: false,
      get state() {
        return state;
      },
      dispatch: (tr: Parameters<EditorState['apply']>[0]) => {
        state = state.apply(tr);
      },
      focus: () => {},
    };
    const props = plugins[0]!.props;
    const dom = (name: string, event: object) =>
      (props.handleDOMEvents as Record<string, (v: never, e: never) => boolean>)[name]!.call(
        plugins[0]!,
        view as never,
        event as never,
      );
    /** An "Unidentified" keydown, then the text as a beforeinput insertText. */
    const phone = (data: string) => {
      const unidentified = {
        key: 'Unidentified',
        keyCode: 229,
        ctrlKey: false,
        metaKey: false,
        altKey: false,
      };
      props.handleKeyDown!.call(plugins[0]!, view as never, unidentified as never);
      let prevented = false;
      const e = {
        inputType: 'insertText',
        data,
        isComposing: false,
        preventDefault: () => (prevented = true),
      };
      dom('beforeinput', e);
      if (!prevented) view.dispatch(state.tr.insertText(data));
    };
    const backspace = () => {
      let prevented = false;
      dom('beforeinput', {
        inputType: 'deleteContentBackward',
        data: null,
        isComposing: false,
        preventDefault: () => (prevented = true),
      });
      return prevented;
    };
    return {
      view,
      phone,
      backspace,
      compose: (word: string) => {
        view.dispatch(state.tr.insertText(word));
        dom('compositionend', { data: word });
      },
      text: () => state.doc.textContent.normalize('NFC'),
    };
  }

  it('converts text inserted without a real key press, letter by letter', () => {
    const e = phoneEditor();
    for (const ch of 'bari') e.phone(ch);
    expect(e.text()).toBe(nfc('বাড়ি'));
    expect(defaultPopupStore.get()!.latin).toBe('bari');
    expect(e.backspace()).toBe(true);
    expect(defaultPopupStore.get()!.latin).toBe('bar');
    for (const ch of 'i ') e.phone(ch);
    expect(e.text()).toBe(nfc('বাড়ি '));
    expect(defaultPopupStore.get()).toBeNull();
    e.phone('ami');
    expect(e.text()).toBe(nfc('বাড়ি আমি'));
  });

  it('converts a composed romanized word when the composition ends', async () => {
    const e = phoneEditor();
    e.compose('ami');
    expect(e.text()).toBe('ami');
    await new Promise((r) => setTimeout(r, 60));
    expect(e.text()).toBe('আমি');
    expect(defaultPopupStore.get()!.latin).toBe('ami');
  });

  it('a key typed right after the composition converts the word first', () => {
    const e = phoneEditor();
    e.compose('ami');
    e.phone(' ');
    expect(e.text()).toBe('আমি ');
    e.compose('日本');
    e.phone(' ');
    expect(e.text()).toBe('আমি 日本 ');
  });
});

describe('Tiptap extension', () => {
  it('requires an engine', () => {
    const ext = PhoneticTyping.configure({ isEnabled: () => true });
    expect(() => ext.config.addProseMirrorPlugins!.call({ options: ext.options } as never)).toThrow(
      /engine/,
    );
  });
});
