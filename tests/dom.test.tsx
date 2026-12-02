// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createPhoneticEngine, type PhoneticEngine } from '../src/dictionary';
import { createFieldComposer } from '../src/dom';
import { createPhoneticMode } from '../src/mode';
import { createPopupStore, type PopupStore } from '../src/popup-store';
import { BanglaInputProvider, PhoneticPopup, PhoneticToggle } from '../src/react';
import { buildDictionary, type PhoneticDictionary } from '../src/suggest';
import { curatedWords } from '../src/words';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const nfc = (s: string) => s.normalize('NFC');
let dict: PhoneticDictionary;
let engine: PhoneticEngine;
let popup: PopupStore;

beforeAll(() => {
  dict = buildDictionary(curatedWords());
});
beforeEach(() => {
  engine = createPhoneticEngine();
  engine.setDictionary(dict);
  popup = createPopupStore('dom');
  document.body.innerHTML = '';
  window.localStorage.clear();
});
afterEach(() => popup.hide());

/** Dispatches a keydown like a browser, and the default insertion when it is not prevented. */
function press(
  el: HTMLInputElement | HTMLTextAreaElement,
  key: string,
  init: KeyboardEventInit = {},
) {
  const e = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
  const proceed = el.dispatchEvent(e);
  if (proceed && key.length === 1 && !init.ctrlKey) {
    const at = el.selectionStart ?? el.value.length;
    el.value = el.value.slice(0, at) + key + el.value.slice(el.selectionEnd ?? at);
    el.setSelectionRange(at + 1, at + 1);
  }
  return proceed;
}
const type = (el: HTMLInputElement, s: string) => {
  for (const ch of s) press(el, ch);
};

/** A phone keyboard: an "Unidentified" keydown, then the text as a beforeinput insertText. */
function phoneText(el: HTMLInputElement, data: string) {
  el.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Unidentified', bubbles: true, cancelable: true }),
  );
  const e = new InputEvent('beforeinput', {
    inputType: 'insertText',
    data,
    bubbles: true,
    cancelable: true,
  });
  if (el.dispatchEvent(e)) {
    const at = el.selectionStart ?? el.value.length;
    el.value = el.value.slice(0, at) + data + el.value.slice(el.selectionEnd ?? at);
    el.setSelectionRange(at + data.length, at + data.length);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }
}
const phone = (el: HTMLInputElement, s: string) => {
  for (const ch of s) phoneText(el, ch);
};
/** The end of an IME composition (happy-dom has no CompositionEvent with data). */
function composed(el: HTMLInputElement, data: string) {
  el.dispatchEvent(Object.assign(new Event('compositionend', { bubbles: true }), { data }));
}
function phoneKey(el: HTMLInputElement, inputType: string) {
  el.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Unidentified', bubbles: true, cancelable: true }),
  );
  el.dispatchEvent(new InputEvent('beforeinput', { inputType, bubbles: true, cancelable: true }));
}

function setup(enabled = true) {
  const form = document.createElement('form');
  const input = document.createElement('input');
  input.name = 'q';
  form.appendChild(input);
  document.body.appendChild(form);
  input.focus();
  let on = enabled;
  const composer = createFieldComposer({ engine, popup, isEnabled: () => on });
  const detach = composer.attach(input);
  return { input, detach, setOn: (v: boolean) => (on = v) };
}

describe('DOM field composer', () => {
  it('converts as you type and publishes candidates with ARIA on the field', () => {
    const { input } = setup();
    let inputs = 0;
    input.addEventListener('input', () => inputs++);
    type(input, 'bari');
    expect(nfc(input.value)).toBe(nfc('বাড়ি'));
    expect(inputs).toBe(4);
    const model = popup.get()!;
    expect(model.latin).toBe('bari');
    expect(model.candidates.slice(0, 2)).toEqual([nfc('বাড়ি'), 'বারি']);
    expect(input.getAttribute('aria-activedescendant')).toBe(popup.optionId(0));
    expect(input.getAttribute('aria-controls')).toBe(popup.listboxId);
    press(input, 'ArrowDown');
    expect(input.value).toBe('বারি');
    expect(input.getAttribute('aria-activedescendant')).toBe(popup.optionId(1));
    press(input, ' ');
    expect(input.value).toBe('বারি ');
    expect(popup.get()).toBeNull();
    expect(input.hasAttribute('aria-activedescendant')).toBe(false);
    expect(engine.learned('bari')).toBe('বারি');
  });

  it('a click on a candidate commits it', () => {
    const { input } = setup();
    type(input, 'dhaka');
    expect(input.value).toBe('ঢাকা');
    const i = popup.get()!.candidates.indexOf('ধাকা');
    popup.get()!.pick(i);
    expect(input.value).toBe('ধাকা');
    expect(popup.get()).toBeNull();
  });

  it('plain Enter is left to the browser (a search form still submits)', () => {
    const { input } = setup();
    type(input, 'dhaka');
    expect(press(input, 'Enter')).toBe(true);
    expect(input.value).toBe('ঢাকা');
  });

  it('leaves the field alone while off, during IME composition and with Ctrl', () => {
    const { input, setOn } = setup(false);
    type(input, 'ami');
    expect(input.value).toBe('ami');
    setOn(true);
    press(input, 'k', { isComposing: true });
    expect(input.value).toBe('amik');
    expect(press(input, 'a', { ctrlKey: true })).toBe(true);
    expect(popup.get()).toBeNull();
  });

  it('blur closes the popup; detach removes the listener', () => {
    const { input, detach } = setup();
    type(input, 'bari');
    input.dispatchEvent(new FocusEvent('blur'));
    expect(popup.get()).toBeNull();
    detach();
    press(input, 'k');
    expect(input.value.endsWith('k')).toBe(true);
  });

  it('phone keyboards: text inserted with no real key press converts as it is typed', () => {
    const { input } = setup();
    phone(input, 'bari');
    expect(nfc(input.value)).toBe(nfc('বাড়ি'));
    expect(popup.get()!.latin).toBe('bari');
    phoneKey(input, 'deleteContentBackward');
    expect(popup.get()!.latin).toBe('bar');
    phone(input, 'i ');
    expect(nfc(input.value)).toBe(nfc('বাড়ি '));
    expect(popup.get()).toBeNull();
    // A whole word at once (a suggestion strip, voice) is typed key by key.
    phoneText(input, 'ami');
    expect(input.value.endsWith('আমি')).toBe(true);
  });

  it('phone keyboards: a composed romanized word is converted when the keyboard finishes it', () => {
    const { input } = setup();
    input.value = 'ami';
    input.setSelectionRange(3, 3);
    composed(input, 'ami');
    expect(input.value).toBe('আমি');
    expect(popup.get()!.latin).toBe('ami');
    phone(input, ' ');
    expect(input.value).toBe('আমি ');
    // Other scripts are left alone.
    input.value = 'আমি 日本';
    input.setSelectionRange(6, 6);
    composed(input, '日本');
    expect(input.value).toBe('আমি 日本');
  });

  it('a real key press is not handled twice by its beforeinput', () => {
    const { input } = setup();
    type(input, 'dhaka');
    // Space with a live word: keydown commits it and lets the browser insert the space.
    press(input, ' ');
    input.dispatchEvent(
      new InputEvent('beforeinput', { inputType: 'insertText', data: ' ', cancelable: true }),
    );
    expect(input.value).toBe('ঢাকা ');
  });

  it('respects maxLength', () => {
    const { input } = setup();
    input.maxLength = 2;
    type(input, 'kk');
    expect(input.value.length).toBeLessThanOrEqual(2);
  });
});

describe('React popup and toggle in the DOM', () => {
  it('portals the card into the container, and the toggle switches the stored mode', async () => {
    const mode = createPhoneticMode({ storageKey: 'test.mode' });
    const { input } = setup();
    const portal = document.createElement('div');
    document.body.appendChild(portal);
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);
    await act(async () =>
      root.render(
        <BanglaInputProvider engine={engine} mode={mode} popup={popup} container={portal}>
          <PhoneticToggle mode={mode} labels={{ on: 'বাংলা', off: 'English' }} />
          <PhoneticPopup />
        </BanglaInputProvider>,
      ),
    );
    const button = host.querySelector('button')!;
    expect(button.getAttribute('aria-pressed')).toBe('false');
    await act(async () => button.click());
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(window.localStorage.getItem('test.mode')).toBe('on');

    await act(async () => type(input, 'sorkar'));
    const list = portal.querySelector('[role="listbox"]')!;
    expect(list.id).toBe(popup.listboxId);
    expect(list.querySelectorAll('[role="option"]')[0]!.textContent).toContain('সরকার');

    // Switching off closes the popup.
    await act(async () => button.click());
    expect(window.localStorage.getItem('test.mode')).toBe('off');
    expect(popup.get()).toBeNull();
    expect(portal.querySelector('[role="listbox"]')).toBeNull();
    await act(async () => root.unmount());
  });
});
