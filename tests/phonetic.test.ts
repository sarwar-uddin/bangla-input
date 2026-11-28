import { describe, expect, it } from 'vitest';
import { phoneticKey, transliterate, type PhoneticBuffer } from '../src/phonetic';

const nfc = (s: string) => s.normalize('NFC');
const t = (s: string) => nfc(transliterate(s));

describe('phonetic transliteration (Avro conventions)', () => {
  it.each([
    ['sorokar', 'সরকার'],
    ['prodhanomontrI', 'প্রধানমন্ত্রী'],
    ['nirbacon', 'নির্বাচন'],
    ['Dhaka', 'ঢাকা'],
    ['orthonIti', 'অর্থনীতি'],
    ['kkhomota', 'ক্ষমতা'],
    ['raShTro', 'রাষ্ট্র'],
    ['upodeShTa', 'উপদেষ্টা'],
    ['bishwobidyaloy', 'বিশ্ববিদ্যালয়'],
    ['bangladesh', 'বাংলাদেশ'],
    ['dhormo', 'ধর্ম'],
    ['krriShi', 'কৃষি'],
    ['biggan', 'বিজ্ঞান'],
    ['shikkha', 'শিক্ষা'],
    ['mukti', 'মুক্তি'],
    ['bortoman', 'বর্তমান'],
    ['poriborton', 'পরিবর্তন'],
    ['sondhya', 'সন্ধ্যা'],
    ['coTTogram', 'চট্টগ্রাম'],
    ['ghOShoNa', 'ঘোষণা'],
    ['kOUshol', 'কৌশল'],
    ['OIkko', 'ঐক্ক'],
    ['bangali', 'বাঙালি'],
    ['soNgkhya', 'সঙ্খ্যা'],
    ['songkhya', 'সংখ্যা'],
    ['karzo', 'কার্য'],
    ['rZab', 'র‍্যাব'],
    ['ca^d', 'চাঁদ'],
    ['du:kho', 'দুঃখ'],
    ['bidyut``', 'বিদ্যুৎ'],
    ['khao', 'খাও'],
    ['boi', 'বই'],
    ['bhoy', 'ভয়'],
    ['rri', 'ঋ'],
  ])('%s → %s', (latin, bangla) => {
    expect(t(latin)).toBe(nfc(bangla));
  });

  it('joins consonants into conjuncts automatically; a backtick breaks them', () => {
    expect(t('ekTa')).toBe('এক্টা');
    expect(t('ek`Ta')).toBe('একটা');
    expect(t('jonmo')).toBe('জন্ম');
  });

  it('converts sentences, digits and punctuation', () => {
    expect(t('ami banglay gan gai.')).toBe('আমি বাংলায় গান গাই।');
    expect(t('2025 sale 3.`5 shotangsho')).toBe('২০২৫ সালে ৩.৫ শতাংশ');
    expect(t('Dhaka: prothom khobor')).toBe('ঢাকা: প্রথম খবর');
    expect(t('sorokar, nirbacon komishon O raShTro')).toBe('সরকার, নির্বাচন কমিশন ও রাষ্ট্র');
  });
});

/** Simulates typing into a plain text field the way the editor integration drives phoneticKey. */
function typeInto(keys: string[], initial = '') {
  let value = initial;
  let caret = value.length;
  let buffer: PhoneticBuffer = null;
  for (const key of keys) {
    const edit = phoneticKey(key, caret, caret, buffer, (a, b) => value.slice(a, b));
    if (edit) {
      value = value.slice(0, edit.from) + edit.text + value.slice(edit.to);
      caret = edit.from + edit.text.length;
      buffer = edit.buffer;
    } else {
      buffer = null;
      if (key === 'Backspace') {
        value = value.slice(0, caret - 1) + value.slice(caret);
        caret--;
      } else {
        value = value.slice(0, caret) + key + value.slice(caret);
        caret += key.length;
      }
    }
  }
  return nfc(value);
}
const keys = (s: string) => [...s];

describe('live phonetic typing', () => {
  it('shows the converted word while typing and commits on space and punctuation', () => {
    expect(typeInto(keys('am'))).toBe('আম');
    expect(typeInto(keys('ami'))).toBe('আমি');
    expect(typeInto(keys('ami banglay gan gai.'))).toBe('আমি বাংলায় গান গাই।');
  });

  it('re-renders conjuncts as later keys arrive', () => {
    expect(typeInto(keys('kkh'))).toBe('ক্ষ');
    expect(typeInto(keys('montrI'))).toBe(nfc('মন্ত্রী'));
  });

  it('backspace removes the last romanized key, then behaves normally', () => {
    expect(typeInto([...keys('bangla'), 'Backspace'])).toBe('বাংল');
    expect(typeInto([...keys('kh'), 'Backspace'])).toBe('ক');
    expect(typeInto([...keys('ami '), 'Backspace'])).toBe('আমি');
    expect(typeInto([...keys('ami '), 'Backspace', 'Backspace'])).toBe('আম');
  });

  it('starts a fresh word after a commit and keeps existing text', () => {
    expect(typeInto(keys(' khobor'), 'আজকের')).toBe('আজকের খবর');
  });

  it('turns an auto dari back into a full stop with a backtick', () => {
    expect(typeInto(keys('3.`5'))).toBe('৩.৫');
  });

  it('keeps a colon at the end of a word', () => {
    expect(typeInto(keys('Dhaka: '))).toBe('ঢাকা: ');
  });
});
