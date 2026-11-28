import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { composeKey, pickCandidate, type Composition } from '../src/compose';
import { createPhoneticEngine, type PhoneticEngine } from '../src/dictionary';
import { buildDictionary, type PhoneticDictionary } from '../src/suggest';
import { curatedWords } from '../src/words';

const nfc = (s: string) => s.normalize('NFC');
let dict: PhoneticDictionary;
let engine: PhoneticEngine;

beforeAll(() => {
  dict = buildDictionary(curatedWords());
});
beforeEach(() => {
  engine = createPhoneticEngine(); // fresh in-memory learning per test
  engine.setDictionary(dict);
});

type Press = string | { key: string; shift?: boolean };

/** A plain text field driven exactly as the DOM adapter drives it. */
function field(initial = '') {
  let value = initial;
  let caret = value.length;
  let composition: Composition | null = null;
  let lastHandled = false;
  const press = (p: Press) => {
    const { key, shift = false } = typeof p === 'string' ? { key: p } : p;
    const r = composeKey(
      key,
      shift,
      caret,
      caret,
      composition,
      (a, b) => value.slice(a, b),
      engine,
    );
    lastHandled = r.handled;
    composition = r.composition;
    if (r.edit) {
      value = value.slice(0, r.edit.from) + r.edit.text + value.slice(r.edit.to);
      caret = r.edit.from + r.edit.text.length;
    }
    if (!r.handled) {
      // The browser's own effect.
      if (key === 'Backspace') {
        value = value.slice(0, caret - 1) + value.slice(caret);
        caret--;
      } else if (key === 'Enter') {
        value = value.slice(0, caret) + '\n' + value.slice(caret);
        caret++;
      } else if (key.length === 1) {
        value = value.slice(0, caret) + key + value.slice(caret);
        caret++;
      }
    }
  };
  const type = (s: string) => {
    for (const ch of s) press(ch);
  };
  return {
    press,
    type,
    text: () => nfc(value),
    composition: () => composition,
    handled: () => lastHandled,
  };
}

describe('candidate popup keys (plain field)', () => {
  it('shows the best candidate in place and lists the others', () => {
    const f = field();
    f.type('sorkar');
    expect(f.text()).toBe('সরকার');
    const c = f.composition()!;
    expect(c.latin).toBe('sorkar');
    expect(c.candidates[0]).toBe('সরকার');
    expect(c.candidates).toContain(nfc('সর্কার'));
    expect(c.index).toBe(0);
  });

  it('arrows and Tab move the highlight and update the word in place', () => {
    const f = field();
    f.type('bari');
    expect(f.text()).toBe(nfc('বাড়ি'));
    f.press('ArrowDown');
    expect(f.handled()).toBe(true);
    expect(f.text()).toBe('বারি');
    f.press('ArrowDown'); // wraps
    expect(f.text()).toBe(nfc('বাড়ি'));
    f.press('Tab');
    expect(f.text()).toBe('বারি');
    f.press({ key: 'Tab', shift: true });
    expect(f.text()).toBe(nfc('বাড়ি'));
    f.press('ArrowUp');
    expect(f.text()).toBe('বারি');
  });

  it('space commits the highlighted word, inserts the space and learns the choice', () => {
    const f = field();
    f.type('bari');
    f.press('ArrowDown');
    f.press(' ');
    expect(f.text()).toBe('বারি ');
    expect(f.composition()).toBeNull();
    // Next time the learned word comes first.
    f.type('bari');
    expect(f.text()).toBe('বারি বারি');
    expect(f.composition()!.candidates[0]).toBe('বারি');
  });

  it('punctuation commits too (a full stop becomes the dari)', () => {
    const f = field();
    f.type('sorkar.');
    expect(f.text()).toBe('সরকার।');
  });

  it('Enter only commits after the highlight was moved; otherwise it ends the line', () => {
    const f = field();
    f.type('bari');
    f.press('ArrowDown');
    f.press('Enter');
    expect(f.handled()).toBe(true);
    expect(f.text()).toBe('বারি');
    const g = field();
    g.type('sorkar');
    g.press('Enter');
    expect(g.handled()).toBe(false);
    expect(g.text()).toBe('সরকার\n');
  });

  it('Esc commits the raw phonetic conversion and closes', () => {
    const f = field();
    f.type('sorkar');
    f.press('Escape');
    expect(f.handled()).toBe(true);
    expect(f.text()).toBe(nfc('সর্কার'));
    expect(f.composition()).toBeNull();
    // Esc with nothing composing is left alone (dialogs can still close).
    f.press('Escape');
    expect(f.handled()).toBe(false);
  });

  it('Backspace edits the romanized buffer and re-suggests', () => {
    const f = field();
    f.type('sorkari');
    expect(f.text()).toBe('সরকারি');
    f.press('Backspace');
    expect(f.text()).toBe('সরকার');
    expect(f.composition()!.latin).toBe('sorkar');
    for (let i = 0; i < 6; i++) f.press('Backspace');
    expect(f.text()).toBe('');
    expect(f.composition()).toBeNull();
  });

  it('Shift for a capital letter does not end the word', () => {
    const f = field();
    for (const k of 'prodhanomontr') f.press(k);
    f.press('Shift');
    f.press('I');
    expect(f.text()).toBe(nfc('প্রধানমন্ত্রী'));
  });

  it('digits are typed (as Bangla digits), never used to pick', () => {
    const f = field();
    f.type('bari');
    f.press('2');
    expect(f.text()).toBe(nfc('বারি২'));
    f.type(' 2025');
    expect(f.text()).toBe(nfc('বারি২ ২০২৫'));
  });

  it('arrows move the caret normally when there is only one candidate', () => {
    const f = field();
    f.type('bangladesh');
    expect(f.composition()!.candidates).toEqual(['বাংলাদেশ']);
    f.press('ArrowDown');
    expect(f.handled()).toBe(false);
    expect(f.composition()).toBeNull();
  });

  it('a click picks a candidate and learns it', () => {
    const f = field();
    f.type('bari');
    const c = f.composition()!;
    const edit = pickCandidate(c, 1, engine);
    expect(edit).toEqual({ from: 0, to: c.shown.length, text: 'বারি' });
    expect(engine.candidates('bari')[0]).toBe('বারি');
  });

  it('types whole news sentences', () => {
    const f = field();
    f.type('sorkar nirbachoner tarikh ghoshona korechen.');
    expect(f.text()).toBe(nfc('সরকার নির্বাচনের তারিখ ঘোষণা করেছেন।'));
  });
});
